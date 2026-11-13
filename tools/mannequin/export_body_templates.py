"""Bake additive body-type targets around the retained v15 model, to isolated output only."""
from pathlib import Path
import argparse, copy, json, struct, sys
import numpy as np
from scipy.interpolate import PchipInterpolator
from scipy.ndimage import gaussian_filter1d
from scipy.sparse import coo_matrix, diags
from scipy.sparse.linalg import spsolve
from PIL import Image
from surface_reference import apply_surface

parser=argparse.ArgumentParser(description=__doc__)
parser.add_argument('--helpers',type=Path,required=True)
parser.add_argument('--output',type=Path,required=True)
args=parser.parse_args();out=args.output.resolve();out.mkdir(parents=True,exist_ok=True)
repo=Path(__file__).resolve().parents[2]
sys.path.insert(0,str(args.helpers.resolve()))
import body_basis as B
import mannequin_profile as P
P.SCALE=450.;P.A.SPEC=0
catalog=json.loads((Path(__file__).resolve().parent/'body-templates-v1.json').read_text())
buf=(repo/'public/body/studio-neutral-v15.bin').read_bytes();size=struct.unpack('<I',buf[:4])[0]
root=json.loads(buf[4:4+size]);arrays={k:np.frombuffer(buf,dtype=d['type'],count=d['length'],offset=4+size+d['offset']).copy() for k,d in root['arrays'].items()}
base=arrays['base'].reshape(-1,3).astype(float);F=arrays['faces'].reshape(-1,3);labels=arrays['labels'];N=root['jointsStart'];h=base[:N,2]/1.75;arm=arrays['arm-weight']
keys=['shoulders','waist','hips','chest'];body_faces=F[labels==P.BODY]

def smooth(a,b,x):
 t=np.clip((x-a)/(b-a),0,1);return t*t*t*(10+t*(-15+6*t))

def band(a,b,c,d):return smooth(a,b,h)*(1-smooth(c,d,h))

def metrics(v):
 heights=v[:N,2];floor=heights.min();height=np.ptp(heights)
 return [abs(v[N,0]-v[N+1,0])*100]+[B.section(v,body_faces,floor+height*root['bands'][k][0]) for k in ['waist','hips','chest']]

def build(model, data, s):
 v=data['base'].reshape(-1,3).astype(float).copy()
 for k in keys:
  p=model['params'][k];v+=data['basis-'+k].reshape(-1,3)*p['scale']*s[k]
 return apply_surface(v,s,model['surface'],data)

def fit(model,data,want):
 s=dict.fromkeys(keys,0.)
 for _ in range(12):
  v=build(model,data,s);got=metrics(v)
  if max(abs(got[i]-want[k]) for i,k in enumerate(keys))<.0001:break
  for i,k in enumerate(keys):
   p=model['params'][k];j=int(np.clip(np.searchsorted(p['knots'],s[k],side='right')-1,0,len(p['knots'])-2))
   slope=(p['girths'][j+1][i]-p['girths'][j][i])/(p['knots'][j+1]-p['knots'][j])
   s[k]=float(np.clip(s[k]+(want[k]-got[i])/slope,p['knots'][0],p['knots'][-1]))
 return build(model,data,s),s

# Same physical fairing as v15, with a small radius after template authoring.
tri=base[:N][F];cross=np.cross(tri[:,1]-tri[:,0],tri[:,2]-tri[:,0]);twice_area=np.linalg.norm(cross,axis=1)
mass=np.bincount(F.ravel(),weights=np.repeat(twice_area/6,3),minlength=N)
rows=[];cols=[];weights=[]
for k,i,j in [(0,1,2),(1,2,0),(2,0,1)]:
 cot=np.einsum('ij,ij->i',tri[:,i]-tri[:,k],tri[:,j]-tri[:,k])/np.maximum(twice_area,1e-15)*.5
 rows.extend([F[:,i],F[:,j]]);cols.extend([F[:,j],F[:,i]]);weights.extend([cot,cot])
W=coo_matrix((np.concatenate(weights),(np.concatenate(rows),np.concatenate(cols))),shape=(N,N)).tocsr()
L=diags(np.asarray(W.sum(axis=1)).ravel())-W;mass_matrix=diags(mass);A=(mass_matrix+1.e-5*L).tocsr()
hand=(arm>.99)&(h<.535);fixed=hand|(h<.055)|(h>.86);free=np.flatnonzero(~fixed);locked=np.flatnonzero(fixed)
new_shoulder=arrays['basis-shoulders'].reshape(-1,3).copy()
new_shoulder[:N]=np.round(new_shoulder[:N]*(1-smooth(.84,.875,h))[:,None]).astype(np.int16)
arrays['basis-template-shoulders']=new_shoulder.ravel()

# Curation changes volume distribution and limb fullness, not just preset numbers.
def curate(v, settings):
 v=v.copy();x=v[:N,0].copy();y=v[:N,1].copy();body=1-arm
 upper=band(.68,.735,.805,.86)*body;waist=band(.56,.635,.71,.79)*body;seat=band(.38,.48,.575,.65)*body
 aspect=1+settings['upperAspect']*upper+settings['waistAspect']*waist+settings['hipAspect']*seat
 v[:N,0]*=aspect;v[:N,1]=-.015+(v[:N,1]+.015)/aspect
 v[:N,1]+=settings['bellyShift']*waist+settings['seatShift']*seat
 # Arm thickness about its existing centre line. Hands stay rigid and unchanged.
 sample_h=np.linspace(.54,.79,35);cx=[];cy=[];kept=[]
 for z in sample_h:
  take=(arm>.99)&(x>0)&(np.abs(h-z)<.007)
  if take.any():
   kept.append(z);cx.append((x[take].min()+x[take].max())*.5);cy.append((y[take].min()+y[take].max())*.5)
 armx=np.sign(x)*np.interp(h,kept,cx);army=np.interp(h,kept,cy)
 limb=settings['armFullness']*band(.535,.60,.765,.845)*arm
 v[:N,0]+=(x-armx)*limb;v[:N,1]+=(y-army)*limb
 leg_axis=np.sign(x)*np.interp(h,[.08,.3,.46,.55],[.055,.06,.075,.08])
 limb=(settings['thighFullness']*band(.28,.36,.50,.555)+settings['calfFullness']*band(.06,.13,.22,.31))*body
 v[:N,0]+=(x-leg_axis)*limb;v[:N,1]+=(y+.015)*limb
 for _ in range(2):v[free]=spsolve(A[free][:,free],(mass_matrix@v[:N])[free]-A[free][:,locked]@v[locked])
 # All variants retain exactly the reference head/neck and feet.
 v[:N][h>.86]=base[:N][h>.86];v[:N][h<.055]=base[:N][h<.055]
 return v

sample_h=np.linspace(.10,.90,120)
def prepare(v):
 model=copy.deepcopy(root);model.pop('templates',None)
 data={k:a for k,a in arrays.items() if not k.startswith('template-')};data['base']=v.astype(np.float32).ravel();data['basis-shoulders']=arrays['basis-template-shoulders']
 cfg=copy.deepcopy(root['surface']);cfg['baseCm']={k:metrics(v)[i] for i,k in enumerate(keys) if k!='shoulders'};cfg['gainCm']={k:c*.30 for k,c in cfg['baseCm'].items()}
 c=np.array([B.section(v,body_faces,z*1.75) for z in sample_h]);curve=PchipInterpolator(sample_h,c)
 cfg['sourceCm']=[float(curve(z)) for z in cfg['heights']];data['surface-unit']=np.column_stack([np.maximum(curve(np.clip(h,.10,.90)),1.),np.zeros(N)]).astype(np.float32).ravel()
 model['surface']=cfg;model['girths']=metrics(v)
 for i,k in enumerate(keys):
  p=model['params'][k];knots=([-5,-3,-2,-1,0,1,2,4,6,9] if k=='shoulders' else p['knots']);p['knots']=knots;p['coeffs']=[[a] for a in knots]
  p['girths']=[metrics(build(model,data,{name:(a if name==k else 0.) for name in keys})) for a in knots]
 return model,data

root['templates']={};references={};report={}
for key,entry in catalog['entries'].items():
 print('AUTHORING',key,flush=True)
 want=entry['measurements'];v,_=fit(root,arrays,want);v=curate(v,entry['curation'])
 model,data=prepare(v);v,_=fit(model,data,want)
 delta=v-base;scale=max(float(np.abs(delta).max())/32767,1e-12);encoded=np.round(delta/scale).astype(np.int16)
 v=base+encoded*scale;model,data=prepare(v)
 root['templates'][key]={'deltaScale':scale,'girths':model['girths'],'params':model['params'],'surface':model['surface']}
 arrays['template-'+key+'-delta']=encoded.ravel();arrays['template-'+key+'-unit']=data['surface-unit']
 shaped,params=fit(model,data,want)
 drawn=P.render_body(shaped[:N],F,labels,N,shaped[N:],'template-'+key)
 for field,name in [('front','front'),('back','back')]:Image.fromarray(drawn[field]).save(out/(key+'-'+name+'.png'))
 Image.fromarray(drawn['packed']*32).save(out/(key+'-masks.png'))
 references[key]={'body':{**want,'template':key},'params':params,'profile':drawn['profile']}
 report[key]={'measured':metrics(shaped),'defaultErrorCm':max(abs(metrics(shaped)[i]-want[k]) for i,k in enumerate(keys)),'deltaScaleM':scale}
 print('READY',key,report[key],flush=True)

# The retained v15 arrays are unchanged; new targets append to the binary.
for k,d in json.loads(buf[4:4+size])['arrays'].items():
 original=np.frombuffer(buf,dtype=d['type'],count=d['length'],offset=4+size+d['offset'])
 assert np.array_equal(original,arrays[k]),k
root['arrays']={};offset=0
for k,a in arrays.items():root['arrays'][k]={'type':a.dtype.name,'offset':offset,'length':int(a.size)};offset+=(a.nbytes+3)//4*4
header=json.dumps(root,separators=(',',':')).encode();size=(len(header)+3)//4*4
with (out/catalog['asset']).open('wb') as f:
 f.write(struct.pack('<I',size));f.write(header.ljust(size,b' '))
 for a in arrays.values():f.write(a.tobytes());f.write(b'\0'*((-a.nbytes)%4))
(out/'references.json').write_text(json.dumps(references,indent=2));(out/'generation-report.json').write_text(json.dumps({'templates':report,'binaryBytes':(out/catalog['asset']).stat().st_size,'originalArraysUnchanged':True},indent=2))
print('BODY_TEMPLATE_GENERATION_COMPLETE',flush=True)
