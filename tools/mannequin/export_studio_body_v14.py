"""v14 approved native mesh, protected junctions and connected sizing. Isolated offline output only."""
import argparse,json,sys,struct,subprocess
from pathlib import Path
import numpy as np
from scipy.sparse import coo_matrix
from PIL import Image
from surface_reference import apply_surface

parser=argparse.ArgumentParser(description=__doc__)
parser.add_argument('--helpers',type=Path,required=True)
parser.add_argument('--output',type=Path,required=True)
parser.add_argument('--prepared',type=Path)
parser.add_argument('--preview-only',action='store_true')
args=parser.parse_args(); ROOT=args.output.resolve();ROOT.mkdir(parents=True,exist_ok=True)
STAGE=ROOT/'staged';OUT=ROOT/'generated';OUT.mkdir(exist_ok=True)
for d in ['public/body','src/features/try-on/body/__fixtures__','src/features/try-on/mannequins']:(STAGE/d).mkdir(parents=True,exist_ok=True)
sys.path.insert(0,str(args.helpers.resolve()))
import body_basis as B
import mannequin_profile as P
import mannequins as M
P.SCALE=450.
MODEL_ID='studio-neutral-v14'
if args.prepared:
    prepared=args.prepared
else:
    previous=Path(__file__).resolve().parent/'export_studio_body_v12.py'
    subprocess.run([sys.executable,str(previous),'--helpers',str(args.helpers.resolve()),'--output',str(ROOT/'v12-preparation'),'--preview-only'],check=True)
    prepared=ROOT/'v12-preparation/generated/preview-mesh.npz'
cache=np.load(prepared)
V=cache['source'].copy();F=cache['faces'].copy();labels=cache['labels'];arm=cache['arm_weight'];source=V.copy();hand=cache['hand'];N=len(V)
h=V[:,2]/1.75

def smooth(a,b,x):
 t=np.clip((x-a)/(b-a),0,1);return t*t*t*(10+t*(-15+6*t))
edges=np.vstack([F[:,[0,1]],F[:,[1,2]],F[:,[2,0]]]);edges=np.vstack([edges,edges[:,::-1]])
adj=coo_matrix((np.ones(len(edges)),(edges[:,0],edges[:,1])),shape=(N,N)).tocsr();degree=np.asarray(adj.sum(axis=1)).ravel();diffuse=adj.multiply((1/degree)[:,None]).tocsr()
# Fair the approved mesh in place. There is no replacement head, pelvis or shoulder patch.
head=.25*smooth(.86,.90,h)
trunk=smooth(.38,.46,h)*(1-smooth(.80,.88,h))*(1-arm)
knees=smooth(.20,.26,h)*(1-smooth(.34,.41,h))*(1-arm)
support=np.maximum.reduce([head,trunk,knees]);support[hand]=0
for _ in range(95):V+=.3*knees[:,None]*(diffuse@V-V)
for _ in range(75):
 for step in [.5,-.53]:V+=step*support[:,None]*(diffuse@V-V)
# Remove small front torso creases without moving the silhouette, head/neck or arms.
front=1-smooth(-.035,.015,V[:,1]);center=1-smooth(.095,.14,np.abs(V[:,0]))
for _ in range(1200):V[:,1]+=.35*trunk*front*center*(diffuse@V[:,1]-V[:,1])
assert np.max(np.abs(V[hand]-source[hand]))<1e-10
h=V[:,2]/1.75
joints=np.array([[-.18,-.025,1.75*.82],[.18,-.025,1.75*.82]])
BASE=np.vstack([V,joints]);FIELDS={k:np.zeros_like(BASE) for k in ['shoulders','waist','hips','chest']}
upper=smooth(.67,.79,h)*(1-smooth(.84,.90,h))
FIELDS['shoulders'][:N,0]=.020*np.tanh(V[:,0]/.08)*upper*(1-arm)+np.sign(V[:,0])*.020*arm
FIELDS['shoulders'][N:,0]=np.sign(joints[:,0])*.020
# Preserve every source cross-section and the branching groin. Only scale its radius.
from scipy.interpolate import PchipInterpolator
zs=np.linspace(.28,.87,100)
cs=np.array([B.section(V,F[labels==P.BODY],z*1.75) for z in zs])
source_cm=PchipInterpolator(zs,cs)(np.clip(h,zs[0],zs[-1]))
heights=[.28,.40,.53,.575,.645,.735,.805,.87]
source_knots=PchipInterpolator(zs,cs)(heights).tolist()
config={'mode':'native','roundTrunk':True,'heights':heights,'sourceCm':source_knots,'baseCm':{'hips':86.,'waist':60.,'chest':82.},'gainCm':{'hips':25.8,'waist':18.,'chest':24.6},'centerY':-.015,'pelvisBackShift':0.,'unitRadiusX':.002,'poseGap':.015}
from scipy.ndimage import gaussian_filter1d
center_samples=[]
for z in zs:
 points=B.cut(V,F[labels==P.BODY],z*1.75)
 center_samples.append((points[:,1].min()+points[:,1].max())*.5)
source_center=PchipInterpolator(zs,gaussian_filter1d(center_samples,3))(np.clip(h,zs[0],zs[-1]))
units=np.column_stack([source_cm,source_center])
blend=smooth(.28,.40,h)*(1-smooth(.79,.87,h))*(1-arm)
# Per-leg centres smoothly meet at the pelvis. No fitted seam or height threshold.
axis=np.sign(V[:,0])*.065*(1-smooth(.40,.53,h))
ratio=1.35;ecc=((ratio-1)/(ratio+1))**2;perimeter=np.pi*(ratio+1)*(1+3*ecc/(10+np.sqrt(4-3*ecc)))
theta=np.arctan2((V[:,1]+.015)*ratio,V[:,0]);round_unit=np.column_stack([ratio*np.cos(theta),np.sin(theta)])/perimeter/100
SURFACE={'surface-unit':units.astype(np.float32),'surface-blend':blend.astype(np.float32),'arm-weight':arm.astype(np.float32),'pose-factor':np.ones(N,dtype=np.float32),
 'lower-alpha':round_unit.astype(np.float32),'lower-beta':np.column_stack([axis,np.full(N,-.015)]).astype(np.float32)}
KEYS={n:f'measure-{n}' for n in FIELDS}
PARAMS={n:(KEYS[n],[-2,-1,0,1,2,3,4,6]) for n in FIELDS}
B.BANDS={'waist':(.645,.645),'hips':(.56,.56),'chest':(.735,.735)}
B.SHOULDER_TAPE_CM=0.
B.RANGES={'height':(145,200),'shoulders':(32,46),'waist':(56,112),'hips':(78,126),'chest':(72,124)}
B.REFINE_ROUNDS=6;B.PARAMS=PARAMS

def sample(local=None):
 s={n:(local or {}).get(key,0.) for n,key in KEYS.items()};raw=BASE.copy()
 for n in FIELDS:raw+=FIELDS[n]*s[n]
 return apply_surface(raw,s,config,SURFACE),F,N,None

def girths(v,faces,egg,joint):
 floor=v[:egg,2].min();height=np.ptp(v[:egg,2]);at=lambda key:B.section(v,faces,floor+height*B.BANDS[key][0])
 return [abs(v[joint,0]-v[joint+1,0])*100,at('waist'),at('hips'),at('chest')]

def build(model,arrays,s):
 raw=arrays['base'].astype(float).copy()
 for name,p in model['params'].items():
  weights=B.interp(p['knots'],p['coeffs'],s[name]);basis=arrays[f'basis-{name}'].astype(float).reshape(len(weights),-1)*p['scale'];raw+=(weights@basis).reshape(-1,3)
 return apply_surface(raw,s,model['surface'],arrays)
B.sample=sample;B.girths=girths;B.build=build
B.MODEL_FILE=str(STAGE/f'public/body/{MODEL_ID}.bin');B.SITE=str(STAGE);B.FIXTURES=str(STAGE/'src/features/try-on/body/__fixtures__');B.OUT=str(OUT/'body')
P.face_labels=lambda _:labels
P.out_dir=lambda _:str(OUT)
P.SITE=str(STAGE/'src/features/try-on');M.MANNEQUINS['neutral']['id']=MODEL_ID
base=sample()[0];base_girths=girths(base,F[labels==P.BODY],N,N)
print('V14_BASE',base_girths,flush=True)
if args.preview_only:
 drawn=P.render_body(base[:N],F,labels,N,base[N:],MODEL_ID);Image.fromarray(drawn['front']).save(OUT/'preview.png');full=sample({KEYS['hips']:(120-86)/25.8,KEYS['waist']:(108-60)/18,KEYS['chest']:(116-82)/24.6})[0];Image.fromarray(P.render_body(full[:N],F,labels,N,full[N:],MODEL_ID)['front']).save(OUT/'fuller-preview.png');np.savez(OUT/'preview-mesh.npz',vertices=base[:N],faces=F);sys.exit(0)
# Explicit raw linear arrays, followed by the nonlinear shared surface operation.
model={'id':MODEL_ID,'heightCm':175.,'eggStart':N,'jointsStart':N,'girths':base_girths,'ranges':B.RANGES,'shoulderTapeCm':0.,'bands':B.BANDS,'params':{},'surface':config,'arrays':{}}
blobs={'base':BASE.astype(np.float32),'faces':F.astype(np.uint16),'labels':labels.astype(np.uint8),**SURFACE}
for name,(key,knots) in PARAMS.items():
 field=FIELDS[name];scale=float(np.abs(field).max())/32767 or 1.
 blobs[f'basis-{name}']=np.round(field/scale).astype(np.int16)
 table=[girths(sample({key:k})[0],F[labels==P.BODY],N,N) for k in knots]
 model['params'][name]={'knots':knots,'coeffs':[[k] for k in knots],'girths':table,'scale':scale}
header_size=-1
while True:
 offset=0
 for name,a in blobs.items():model['arrays'][name]={'type':a.dtype.name,'offset':offset,'length':int(a.size)};offset+=(a.nbytes+3)//4*4
 header=json.dumps(model,separators=(',',':')).encode();padded=(len(header)+3)//4*4
 if padded==header_size:break
 header_size=padded
with open(B.MODEL_FILE,'wb') as out:
 out.write(struct.pack('<I',header_size));out.write(header.ljust(header_size,b' '))
 for a in blobs.values():out.write(a.tobytes());out.write(b'\0'*((a.nbytes+3)//4*4-a.nbytes))
defaults=dict(id=MODEL_ID,height=175,**{n:round(base_girths[i]) for i,n in enumerate(FIELDS)})
(STAGE/'src/features/try-on/body/body-defaults.ts').write_text('// Generated by tools/mannequin/export_studio_body_v14.py (ADR 0061). Measurements in cm.\n'+f'export const DEFAULT_BODY = {json.dumps(defaults)} as const;\n'+f'export const BODY_RANGES = {json.dumps(B.RANGES)} as const;\n')
drawn=P.render_body(base[:N],F,labels,N,base[N:],MODEL_ID)
drawn['profile']['phenotypes']={'source':'approved v10 native mesh; continuous radial sizing without replacement seams'}
for k,f in [('front','front.png'),('back','back.png'),('classic','front-classic.png')]:Image.fromarray(drawn[k]).save(OUT/f)
Image.fromarray(drawn['packed']*32).save(OUT/'masks.png');(OUT/'profile.json').write_text(json.dumps(drawn['profile'],indent=2));P.region_masks('neutral');P.export('neutral')
B.REFERENCE_BODIES={'default':{k:defaults[k] for k in ['height',*FIELDS]},'short-broad':dict(height=160,shoulders=36,waist=80,hips=106,chest=98),'tall-slim':dict(height=190,shoulders=42,waist=76,hips=96,chest=94),'fuller':dict(height=170,shoulders=40,waist=108,hips=120,chest=116)}
B.check()
import export_layering_fixtures as L
R=L.R;R.PROFILE_DIR=str(OUT);R.PROFILE=drawn['profile'];R.MANNEQUIN=str(OUT/'front.png');R.PX_PER_CM=R.PROFILE['pxPerCm'];R.MID_X,R.CROTCH_Y=R.PROFILE['midX'],R.PROFILE['crotchY'];R.SHOULDER_Y,R.SHOULDER_X=R.PROFILE['shoulderY'],tuple(R.PROFILE['shoulderX']);R.NECK_TOP=R.PROFILE['neckTop'];R.COLLAR=np.array(R.PROFILE['collar']);R.HEM_LIMIT_Y,R.LEG_STOP_Y=R.PROFILE['hemLimitY'],R.PROFILE['legStopY'];L.FIXTURES=str(STAGE/'src/features/try-on/layering/__fixtures__');L.main()
(ROOT/'generation-report.json').write_text(json.dumps({'id':MODEL_ID,'vertices':N,'faces':len(F),'girths':base_girths,'ranges':B.RANGES,'binaryBytes':Path(B.MODEL_FILE).stat().st_size},indent=2));print('V14_GENERATION_COMPLETE',flush=True)
