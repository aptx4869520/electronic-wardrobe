"""Adapt the approved Blender v10 mesh to the site's existing binary body/profile contract.

Uses the existing offline rasteriser and export/check routines; never writes into the checkout.
Run with electronic-wardrobe-assets/.venv-anny/bin/python. No downloads or cloud calls.
"""
from pathlib import Path
import json
import sys
import argparse

import numpy as np
from PIL import Image
from scipy.sparse import coo_matrix, diags
from scipy.sparse.linalg import spsolve

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('--helpers', type=Path, required=True, help='electronic-wardrobe-assets/scripts directory')
parser.add_argument('--output', type=Path, required=True, help='Isolated generation directory; never the website checkout')
parser.add_argument('--preview-only', action='store_true')
args = parser.parse_args()
ROOT = args.output.resolve()
ROOT.mkdir(parents=True, exist_ok=True)
STAGE = ROOT / 'staged'
(STAGE / 'public/body').mkdir(parents=True, exist_ok=True)
(STAGE / 'src/features/try-on/body/__fixtures__').mkdir(parents=True, exist_ok=True)
(STAGE / 'src/features/try-on/mannequins').mkdir(parents=True, exist_ok=True)
ASSETS = args.helpers.resolve()
sys.path.insert(0, str(ASSETS))
import body_basis as B
import mannequin_profile as P
import mannequins as M

MODEL_ID = 'studio-neutral-v12'
P.SCALE = 450.0  # Entire 140–205 cm range fits the shared 768x1024 frame.
OUT = ROOT / 'generated'
OUT.mkdir(exist_ok=True)

vertices, triangles = [], []
for line in (Path(__file__).resolve().parent / 'studio-neutral-v10.obj').read_text().splitlines():
    cells = line.split()
    if cells and cells[0] == 'v':
        vertices.append([float(x) for x in cells[1:4]])
    elif cells and cells[0] == 'f':
        ids = [int(x.split('/')[0]) - 1 for x in cells[1:]]
        assert len(ids) == 3
        triangles.append(ids)
V = np.asarray(vertices, dtype=float)
F = np.asarray(triangles, dtype=np.int64)
assert len(V) < 65534
V[:, 2] -= V[:, 2].min()
V *= 1.75 / np.ptp(V[:, 2])
N = len(V)
h = V[:, 2] / 1.75

def smooth(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * t * (10 + t * (-15 + 6 * t))

# Semantic regions are generated from this mesh, not copied from old vertex indices.
adj = [[] for _ in range(N)]
for a, b, c in F:
    for i, j in ((a, b), (b, c), (c, a)):
        adj[i].append(j)
        adj[j].append(i)
arm = np.zeros(N, dtype=bool)
stack = list(np.nonzero((np.abs(V[:, 0]) > .175) & (h < .65))[0])
while stack:
    i = stack.pop()
    if arm[i] or h[i] >= .77:
        continue
    arm[i] = True
    stack.extend(j for j in adj[i] if not arm[j])
arm |= ((h >= .77) & (h < .86) &
        (np.abs(V[:, 0]) > np.interp(h, [.77, .80, .835, .86], [.12, .125, .125, .10])))
vertex_labels = np.where(arm, P.ARM, P.BODY)
vertex_labels[h > .878] = P.HEAD
labels = np.asarray([np.bincount(row, minlength=3).argmax() for row in vertex_labels[F]], dtype=np.uint8)
assert np.count_nonzero(labels == P.ARM) > 500
assert np.count_nonzero(labels == P.HEAD) > 100

# Soft body-only displacement near shoulder connections, no discontinuity at the arm label.
rows = np.repeat(np.arange(N), [len(ns) for ns in adj])
cols = np.asarray([j for ns in adj for j in ns])
weights = np.repeat(1 / np.maximum([len(ns) for ns in adj], 1), [len(ns) for ns in adj])
diffuse = coo_matrix((weights, (rows, cols)), shape=(N, N)).tocsr()
# A connected shoulder blend, not a threshold-labelled translation. Dirichlet seeds
# fix the forearms/hands at 1 and the trunk/head/legs at 0; only the shoulder bridge is free.
adjacency = coo_matrix((np.ones(len(rows)), (rows, cols)), shape=(N, N)).tocsr()
laplacian = diags(np.asarray(adjacency.sum(axis=1)).ravel()) - adjacency
arm_seed = arm & (h < .765)
body_seed = (~arm) & ((np.abs(V[:, 0]) < .095) | (h < .70) | (h > .875))
fixed = arm_seed | body_seed
unknown = np.flatnonzero(~fixed)
arm_weight = arm_seed.astype(float)
arm_weight[unknown] = spsolve(laplacian[unknown][:, unknown], -(laplacian @ arm_weight)[unknown])
arm_weight = np.clip(arm_weight, 0, 1)
torso_weight = 1 - arm_weight
# Explicit protected hand region: no smoothing, no scaling, only rigid side translations.
hand = arm_seed & (h < .535)
source_vertices = V.copy()

# Repair surface geometry, not lighting: diffuse the front chest's fine creases and the
# proximal thighs with a broad smooth support. Keep neck, arms, hands and feet unchanged.
chest_support = smooth(.66, .72, h) * (1 - smooth(.80, .86, h)) * (1 - smooth(.105, .15, np.abs(V[:, 0])))
front = 1 - smooth(-.025, .015, V[:, 1])
# Fit a symmetric gently curved neutral chest surface, removing the old under-chest trough.
fit = (chest_support > .2) & (front > .95)
xfit, zfit = V[:, 0] / .13, (h - .76) / .10
Afit = np.column_stack([np.ones(N), xfit**2, zfit, zfit**2, xfit**2 * zfit])
coeff, *_ = np.linalg.lstsq(Afit[fit], V[fit, 1], rcond=None)
target = Afit @ coeff
V[:, 1] += .94 * chest_support * front * (target - V[:, 1])
# Smooth the groin/thigh transition while fixing its support's outer boundary.
groin = smooth(.39, .46, h) * (1 - smooth(.55, .61, h)) * torso_weight
# Laplacian removes broad ring creases; Taubin passes then even the triangle-scale normals.
for _ in range(55):
    V += .40 * groin[:, None] * (diffuse @ V - V)
for _ in range(100):
    for step in (.5, -.52):
        weight = np.maximum(groin, chest_support * front)
        V += step * weight[:, None] * (diffuse @ V - V)

# Broad C2 bands have plateaus over the actual tape locations. Unlike Gaussian bulges,
# changing waist size cannot create a narrow lump under the chest or a ring at the thigh.
h = V[:, 2] / 1.75
def band(a, b, c, d):
    return smooth(a, b, h) * (1 - smooth(c, d, h))
radial = {
    'hips': band(.30, .48, .56, .625) * torso_weight,
    'waist': band(.57, .635, .67, .745) * torso_weight,
    'chest': band(.67, .745, .79, .865) * torso_weight,
}
B.BANDS = {'waist': (.635, .65), 'hips': (.515, .54), 'chest': (.755, .775)}

def measured_girths(v, faces, egg_start, joints_start):
    body = v[:egg_start]
    floor = body[:, 2].min()
    height = np.ptp(body[:, 2])
    def at(name):
        return [B.section(v, faces, z) for z in floor + height * np.linspace(*B.BANDS[name], 30)]
    joints_ = v[joints_start:joints_start+2]
    return [abs(joints_[0, 0] - joints_[1, 0]) * 100 + B.SHOULDER_TAPE_CM,
            min(at('waist')), max(at('hips')), max(at('chest'))]
B.girths = measured_girths

# A wearable-proportion neutral default, still with no sculpted breasts. This is a
# starting mannequin, not population statistics or a reconstruction of a real person.
center_y = -.015
for _ in range(4):
    for name, target_cm in [('hips', 94), ('waist', 70), ('chest', 86)]:
        vals = [B.section(V, F[labels == P.BODY], z) for z in 1.75 * np.linspace(*B.BANDS[name], 30)]
        got = min(vals) if name == 'waist' else max(vals)
        scale = 1 + radial[name] * (target_cm / got - 1)
        V[:, 0] *= scale
        V[:, 1] = center_y + (V[:, 1] - center_y) * scale

# Rebased torso volume must also be smooth at the thigh transition, not only at source size.
# The wider support erases the old hip/thigh normal ring without touching arms or feet.
rebased_support = band(.33, .45, .61, .70) * torso_weight
for _ in range(260):
    V += .36 * rebased_support[:, None] * (diffuse @ V - V)
for _ in range(100):
    for step in (.5, -.52):
        V += step * rebased_support[:, None] * (diffuse @ V - V)
# Smooth front-depth curvature after volume calibration, across the old under-chest seam.
front_support = band(.55, .66, .80, .875) * (1 - smooth(.11, .17, np.abs(V[:, 0]))) * front * torso_weight
for _ in range(350):
    V[:, 1] += .4 * front_support * (diffuse @ V[:, 1] - V[:, 1])
# Knee surface: remove the inherited circumferential normal crease without affecting feet.
knee_support = band(.20, .265, .335, .40) * torso_weight
for _ in range(95):
    V += .3 * knee_support[:, None] * (diffuse @ V - V)
for _ in range(65):
    for step in (.5, -.52):
        V += step * knee_support[:, None] * (diffuse @ V - V)
# A fixed hand is an invariant, not an appearance preference.
assert np.max(np.abs(V[hand] - source_vertices[hand])) < 1e-10
shoulder_width = np.ptp(V[np.abs(h - .82) < .006, 0])
half_joint = (shoulder_width - .10) / 2
joints = np.asarray([[-half_joint, -.025, 1.75 * .82], [half_joint, -.025, 1.75 * .82]])
BASE = np.vstack([V, joints])
# Recompute support from the final mesh, not pre-smoothing vertex heights.
h = V[:, 2] / 1.75
# A partition of unity from seat to chest: common expansion stays uniform instead of
# leaving fixed narrow rings between independent bulges. Tape plateaus remain disjoint.
seat_to_waist = smooth(.55, .635, h)
waist_to_chest = smooth(.67, .755, h)
radial['hips'] = smooth(.28, .48, h) * (1 - seat_to_waist) * torso_weight
radial['waist'] = seat_to_waist * (1 - waist_to_chest) * torso_weight
radial['chest'] = waist_to_chest * (1 - smooth(.79, .875, h)) * torso_weight
FIELDS = {}
upper = band(.68, .81, .84, .90)
shoulder = np.zeros_like(BASE)
shoulder[:N, 0] = .022 * np.tanh(V[:, 0] / .08) * upper * torso_weight
# Move entire arm smoothly, including hands, rather than pinching the wrist as width changes.
shoulder[:N, 0] += np.sign(V[:, 0]) * .022 * arm_weight
shoulder[N:, 0] = .022 * np.tanh(joints[:, 0] / .08)
FIELDS['shoulders'] = shoulder
# Chest flows down through the upper abdomen rather than becoming a local sphere.
# Chest/waist/seat weights above share their transitions; do not replace one in isolation.
for name in ['waist', 'hips', 'chest']:
    field = np.zeros_like(BASE)
    weight = radial[name] * .30
    if name == 'hips':
        # Below the crotch expand each thigh around its own axis; whole-body scaling
        # would push the legs apart and produce a kink above the fixed knees.
        leg_axis = np.sign(V[:, 0]) * np.interp(h, [.2, .3, .4, .47, .515], [.055, .06, .075, .078, .08])
        leg_axis *= .8 * (1 - smooth(.46, .515, h))
        field[:N, 0] = (V[:, 0] - leg_axis) * weight
    else:
        field[:N, 0] = V[:, 0] * weight
    field[:N, 1] = (V[:, 1] - center_y) * weight
    if name == 'chest':
        field[:N, 0] += np.sign(V[:, 0]) * .025 * arm_weight
    FIELDS[name] = field
PARAM_KEYS = {'shoulders': 'measure-shoulder-dist-incr', 'waist': 'measure-waist-circ-incr',
              'hips': 'measure-hips-circ-incr', 'chest': 'measure-chest-circ-incr'}

def sample(local=None):
    x = BASE.copy()
    for name, key in PARAM_KEYS.items():
        x += FIELDS[name] * (local or {}).get(key, 0)
    return x, F, N, None

def face_labels(_faces):
    return labels

def output_dir(_kind):
    return str(OUT)

# Preserve the runtime contract and reuse the independently mirrored TS/Python solver/rasteriser.
B.sample = sample
P.face_labels = face_labels
P.out_dir = output_dir
P.SITE = str(STAGE / 'src/features/try-on')
M.MANNEQUINS['neutral']['id'] = MODEL_ID
B.SITE = str(STAGE)
B.FIXTURES = str(STAGE / 'src/features/try-on/body/__fixtures__')
B.MODEL_FILE = str(STAGE / f'public/body/{MODEL_ID}.bin')
B.OUT = str(OUT / 'body')
B.PARAMS = {name: (key, ([-4.2, -3.3, -2, -1, 0, 1, 2, 4, 6, 9] if name == 'shoulders' else [-3.3, -2, -1, 0, 1, 2, 4, 6, 9])) for name, key in PARAM_KEYS.items()}
# Public engineering limits, independent of height: girth is not inferred from stature.
B.RANGES = {'height': (140, 205), 'shoulders': (30, 55), 'waist': (50, 130),
            'hips': (70, 145), 'chest': (65, 140)}
B.REFINE_ROUNDS = 6
base_girths = B.girths(BASE, F[labels == P.BODY], N, N)
print('STUDIO_BASE', {'vertices': N, 'faces': len(F), 'girths': base_girths, 'ranges': B.RANGES}, flush=True)
if args.preview_only:
    preview = P.render_body(V, F, labels, N, joints, MODEL_ID)
    Image.fromarray(preview['front']).save(OUT / 'preview.png')
    np.savez(OUT / 'preview-mesh.npz', vertices=V, faces=F, labels=labels, joints=joints, arm_weight=arm_weight, hand=hand, source=source_vertices, **FIELDS)
    print('PREVIEW_COMPLETE', flush=True)
    sys.exit(0)
np.savez(OUT / 'deformation-checks.npz', vertices=V, faces=F, labels=labels, joints=joints,
         arm_weight=arm_weight, hand=hand, source=source_vertices, **FIELDS)
B.export()
defaults = dict(id=MODEL_ID, height=175, **{name: round(base_girths[k]) for k, name in enumerate(PARAM_KEYS)})
(STAGE / 'src/features/try-on/body/body-defaults.ts').write_text(
    '// Generated by tools/mannequin/export_studio_body_v12.py (ADR 0060). Measurements in cm.\n'
    + f'export const DEFAULT_BODY = {json.dumps(defaults)} as const;\n'
    + f'export const BODY_RANGES = {json.dumps(B.RANGES)} as const;\n')
# Shape references include chest and carry actual dimensions, without proportional height limits.
B.REFERENCE_BODIES = {
    'default': {k: defaults[k] for k in ['height', *PARAM_KEYS]},
    'short-broad': dict(height=160, shoulders=39, waist=80, hips=106, chest=98),
    'tall-slim': dict(height=190, shoulders=44, waist=76, hips=96, chest=94),
    'fuller': dict(height=170, shoulders=43, waist=112, hips=128, chest=120),
}
model, arrays = B.load()
drawn = P.render_body(V, F, labels, N, joints, MODEL_ID)
drawn['profile']['phenotypes'] = {'source': 'v10 repaired with harmonic arm weights and protected hands/knees', 'mesh': 'web reduction v12'}
for key, filename in [('front', 'front.png'), ('back', 'back.png'), ('classic', 'front-classic.png')]:
    Image.fromarray(drawn[key]).save(OUT / filename)
Image.fromarray(drawn['packed'] * 32).save(OUT / 'masks.png')
(OUT / 'profile.json').write_text(json.dumps(drawn['profile'], indent=2))
P.region_masks('neutral')
P.export('neutral')
B.check()

# Rebuild the independent Python placement references against this exact profile.
import export_layering_fixtures as L
R = L.R
R.PROFILE_DIR = str(OUT)
R.PROFILE = drawn['profile']
R.MANNEQUIN = str(OUT / 'front.png')
R.PX_PER_CM = R.PROFILE['pxPerCm']
R.MID_X, R.CROTCH_Y = R.PROFILE['midX'], R.PROFILE['crotchY']
R.SHOULDER_Y, R.SHOULDER_X = R.PROFILE['shoulderY'], tuple(R.PROFILE['shoulderX'])
R.NECK_TOP = R.PROFILE['neckTop']
R.COLLAR = np.array(R.PROFILE['collar'])
R.HEM_LIMIT_Y, R.LEG_STOP_Y = R.PROFILE['hemLimitY'], R.PROFILE['legStopY']
L.FIXTURES = str(STAGE / 'src/features/try-on/layering/__fixtures__')
L.main()
(ROOT / 'generation-report.json').write_text(json.dumps({
    'id': MODEL_ID, 'vertices': N, 'faces': len(F), 'girths': base_girths,
    'ranges': B.RANGES, 'binaryBytes': Path(B.MODEL_FILE).stat().st_size,
    'source': 'approved mannequin-v10.blend; see README provenance',
}, indent=2))
print('STUDIO_V12_GENERATION_COMPLETE', flush=True)
