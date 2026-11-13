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
from scipy.sparse import coo_matrix

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('--helpers', type=Path, required=True, help='electronic-wardrobe-assets/scripts directory')
parser.add_argument('--output', type=Path, required=True, help='Isolated generation directory; never the website checkout')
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

MODEL_ID = 'studio-neutral-v10'
OUT = ROOT / 'generated'
OUT.mkdir(exist_ok=True)

vertices, triangles = [], []
for line in (Path(__file__).resolve().parent / f'{MODEL_ID}.obj').read_text().splitlines():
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
    return t * t * (3 - 2 * t)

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
torso_weight = (~arm).astype(float)
for _ in range(12):
    torso_weight = diffuse @ torso_weight

# Shoulder points follow the established shoulder-joint-plus-tape contract.
shoulder_width = np.ptp(V[np.abs(h - .82) < .006, 0])
half_joint = (shoulder_width - .10) / 2
joints = np.asarray([[-half_joint, -.025, 1.75 * .82], [half_joint, -.025, 1.75 * .82]])
BASE = np.vstack([V, joints])
FIELDS = {}
upper = smooth(.67, .79, h) * (1 - smooth(.84, .90, h))
shoulder = np.zeros_like(BASE)
shoulder[:N, 0] = V[:, 0] * .12 * upper
shoulder[:N, 0] = np.where(arm, np.sign(V[:, 0]) * .018 * smooth(.40, .79, h), shoulder[:N, 0])
shoulder[N:, 0] = joints[:, 0] * .12
FIELDS['shoulders'] = shoulder
for name, at, spread, gain in [('waist', .65, .075, .24), ('hips', .535, .085, .22)]:
    field = np.zeros_like(BASE)
    weight = np.exp(-.5 * ((h - at) / spread) ** 2) * torso_weight
    field[:N, 0] = V[:, 0] * gain * weight
    field[:N, 1] = (V[:, 1] + .03) * gain * weight
    FIELDS[name] = field

PARAM_KEYS = {'shoulders': 'measure-shoulder-dist-incr', 'waist': 'measure-waist-circ-incr', 'hips': 'measure-hips-circ-incr'}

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
B.PARAMS = {
    'shoulders': (PARAM_KEYS['shoulders'], [-1.5, -1, -.5, 0, .5, 1, 1.5, 2.5]),
    'waist': (PARAM_KEYS['waist'], [-.5, 0, .5, 1, 1.5, 2, 2.5, 3.5]),
    'hips': (PARAM_KEYS['hips'], [-.5, 0, .5, 1, 1.5, 2, 2.5, 3]),
}
base_girths = B.girths(BASE, F[labels == P.BODY], N, N)
B.RANGES = {'height': (150, 185), 'shoulders': (35, 46),
            'waist': (int(np.floor(base_girths[1] * .90)), 82),
            'hips': (int(np.floor(base_girths[2] * .90)), 108)}
print('STUDIO_BASE', {'vertices': N, 'faces': len(F), 'girths': base_girths, 'ranges': B.RANGES}, flush=True)
B.export()
model, arrays = B.load()
drawn = P.render_body(V, F, labels, N, joints, MODEL_ID)
drawn['profile']['phenotypes'] = {'source': 'approved Blender mannequin-v10', 'mesh': 'web reduction'}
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
print('STUDIO_GENERATION_COMPLETE', flush=True)
