"""v15 approved native mesh, protected junctions and connected sizing. Isolated offline output only."""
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
P.A.SPEC=0
MODEL_ID='studio-neutral-v15'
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
# Area-weighted implicit curvature flow: physical smoothing radius is independent of
# the irregular triangle density. No Taubin inflation or replacement limb surfaces.
from scipy.sparse import diags
from scipy.sparse.linalg import spsolve
tri=V[F];cross=np.cross(tri[:,1]-tri[:,0],tri[:,2]-tri[:,0]);twice_area=np.linalg.norm(cross,axis=1)
mass=np.bincount(F.ravel(),weights=np.repeat(twice_area/6,3),minlength=N)
r=[];c=[];w=[]
for k,i,j in [(0,1,2),(1,2,0),(2,0,1)]:
 u=tri[:,i]-tri[:,k];v=tri[:,j]-tri[:,k]
 cot=np.einsum('ij,ij->i',u,v)/np.maximum(twice_area,1e-15)*.5
 r.extend([F[:,i],F[:,j]]);c.extend([F[:,j],F[:,i]]);w.extend([cot,cot])
W=coo_matrix((np.concatenate(w),(np.concatenate(r),np.concatenate(c))),shape=(N,N)).tocsr()
L=diags(np.asarray(W.sum(axis=1)).ravel())-W
Mmass=diags(mass)
fixed=hand|(h<.055)|(h>.86)
free=np.flatnonzero(~fixed);locked=np.flatnonzero(fixed)
A=(Mmass+1.6e-5*L).tocsr()
for _ in range(3):
 rhs=Mmass@V
 V[free]=spsolve(A[free][:,free],rhs[free]-A[free][:,locked]@V[locked])
assert np.max(np.abs(V[hand]-source[hand]))<1e-10
h=V[:,2]/1.75
joints=np.array([[-.18,-.025,1.75*.82],[.18,-.025,1.75*.82]])
BASE=np.vstack([V,joints]);FIELDS={k:np.zeros_like(BASE) for k in ['shoulders','waist','hips','chest']}
upper=smooth(.67,.79,h)*(1-smooth(.84,.90,h))
field=.020*np.tanh(V[:,0]/.08)*upper*(1-arm)+np.sign(V[:,0])*.020*arm
# Fair the displacement itself across the shoulder bridge rather than moving hard masks.
fixed_field=(arm>.99)&(h<.73)|(np.abs(V[:,0])<.04)|(h>.89)|(h<.40)
free_field=np.flatnonzero(~fixed_field);lock_field=np.flatnonzero(fixed_field)
Af=(Mmass+.0005*L).tocsr();rhs=Mmass@field
field[free_field]=spsolve(Af[free_field][:,free_field],rhs[free_field]-Af[free_field][:,lock_field]@field[lock_field])
FIELDS['shoulders'][:N,0]=field;FIELDS['shoulders'][N:,0]=np.sign(joints[:,0])*.020
# Source ratios are one everywhere at the reference: the default cannot be rebased
# into cylinders or flattened hip plateaus. Tape anchors affect ratios, not target rings.
heights=[.10,.25,.40,.555,.68,.79,.835,.90]
base_cm={name:B.section(V,F[labels==P.BODY],z*1.75) for name,z in [('hips',.555),('waist',.68),('chest',.79)]}
config={'mode':'native','relative':True,'roundTrunk':False,'heights':heights,'sourceCm':[1.]*8,'baseCm':base_cm,'gainCm':{k:v*.30 for k,v in base_cm.items()},'centerY':-.015,'pelvisBackShift':0.,'unitRadiusX':.002,'poseGap':.015}
# Add smooth circumference changes to the source curve instead of multiplying its
# narrow waist into new bulges. All changes still vanish exactly at the reference.
from scipy.interpolate import PchipInterpolator
sample_h=np.linspace(.10,.90,120)
source_perimeters=np.array([B.section(V,F[labels==P.BODY],z*1.75) for z in sample_h])
source_at=PchipInterpolator(sample_h,source_perimeters)
config['offsetCurve']=True;config['relative']=False
config['sourceCm']=[float(source_at(z)) for z in heights]
source_denominator=np.maximum(source_at(np.clip(h,sample_h[0],sample_h[-1])),1.)
axis=np.sign(V[:,0])*.065*(1-smooth(.40,.535,h))
SURFACE={'surface-unit':np.column_stack([source_denominator,np.zeros(N)]).astype(np.float32),'surface-blend':((1-arm)*(1-smooth(.84,.875,h))).astype(np.float32),'arm-weight':arm.astype(np.float32),'pose-factor':np.ones(N,dtype=np.float32),
 'lower-alpha':np.zeros((N,2),np.float32),'lower-beta':np.column_stack([axis,np.full(N,-.015)]).astype(np.float32)}
KEYS={n:f'measure-{n}' for n in FIELDS}
PARAMS={n:(KEYS[n],[-3,-2,-1,0,1,2,4,6,9]) for n in FIELDS}
B.BANDS={'waist':(.68,.68),'hips':(.555,.555),'chest':(.79,.79)}
B.SHOULDER_TAPE_CM=0.
B.RANGES={'height':(145,200),'shoulders':(32,46),'waist':(int(np.floor(base_cm['waist'])),112),'hips':(int(np.floor(base_cm['hips'])),126),'chest':(72,124)}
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
print('V15_BASE',base_girths,flush=True)
if args.preview_only:
 drawn=P.render_body(base[:N],F,labels,N,base[N:],MODEL_ID);Image.fromarray(drawn['front']).save(OUT/'preview.png');full=sample({KEYS['hips']:(120-base_cm['hips'])/(base_cm['hips']*.3),KEYS['waist']:(108-base_cm['waist'])/(base_cm['waist']*.3),KEYS['chest']:(116-base_cm['chest'])/(base_cm['chest']*.3)})[0];Image.fromarray(P.render_body(full[:N],F,labels,N,full[N:],MODEL_ID)['front']).save(OUT/'fuller-preview.png');np.savez(OUT/'preview-mesh.npz',vertices=base[:N],faces=F);sys.exit(0)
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
(STAGE/'src/features/try-on/body/body-defaults.ts').write_text('// Generated by tools/mannequin/export_studio_body_v15.py (ADR 0063). Measurements in cm.\n'+f'export const DEFAULT_BODY = {json.dumps(defaults)} as const;\n'+f'export const BODY_RANGES = {json.dumps(B.RANGES)} as const;\n')
drawn=P.render_body(base[:N],F,labels,N,base[N:],MODEL_ID)
drawn['profile']['phenotypes']={'source':'approved v10 native mesh; continuous radial sizing without replacement seams'}
for k,f in [('front','front.png'),('back','back.png'),('classic','front-classic.png')]:Image.fromarray(drawn[k]).save(OUT/f)
Image.fromarray(drawn['packed']*32).save(OUT/'masks.png');(OUT/'profile.json').write_text(json.dumps(drawn['profile'],indent=2));P.region_masks('neutral');P.export('neutral')
B.REFERENCE_BODIES={'default':{k:defaults[k] for k in ['height',*FIELDS]},'short-broad':dict(height=160,shoulders=36,waist=80,hips=106,chest=98),'tall-slim':dict(height=190,shoulders=42,waist=76,hips=96,chest=94),'fuller':dict(height=170,shoulders=40,waist=108,hips=120,chest=116)}
B.check()
import export_layering_fixtures as L
R=L.R;R.PROFILE_DIR=str(OUT);R.PROFILE=drawn['profile'];R.MANNEQUIN=str(OUT/'front.png');R.PX_PER_CM=R.PROFILE['pxPerCm'];R.MID_X,R.CROTCH_Y=R.PROFILE['midX'],R.PROFILE['crotchY'];R.SHOULDER_Y,R.SHOULDER_X=R.PROFILE['shoulderY'],tuple(R.PROFILE['shoulderX']);R.NECK_TOP=R.PROFILE['neckTop'];R.COLLAR=np.array(R.PROFILE['collar']);R.HEM_LIMIT_Y,R.LEG_STOP_Y=R.PROFILE['hemLimitY'],R.PROFILE['legStopY'];L.FIXTURES=str(STAGE/'src/features/try-on/layering/__fixtures__');L.main()
(ROOT/'generation-report.json').write_text(json.dumps({'id':MODEL_ID,'vertices':N,'faces':len(F),'girths':base_girths,'ranges':B.RANGES,'binaryBytes':Path(B.MODEL_FILE).stat().st_size},indent=2));print('V15_GENERATION_COMPLETE',flush=True)
