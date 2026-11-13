"""Style-first physical mesh authoring; never starts from the size-slider solver."""
from pathlib import Path
import argparse
import json,struct,sys
import numpy as np
from scipy.interpolate import PchipInterpolator
from scipy.ndimage import gaussian_filter1d
from scipy.sparse import coo_matrix,diags
from scipy.sparse.linalg import spsolve
from PIL import Image,ImageDraw,ImageFont
parser=argparse.ArgumentParser(description="Author four style-first meshes directly from the approved source, before any measurement fitting.")
parser.add_argument('--helpers',type=Path,required=True)
parser.add_argument('--output',type=Path,required=True)
args=parser.parse_args()
repo=Path(__file__).resolve().parents[2];out=args.output.resolve();out.mkdir(parents=True,exist_ok=True)
sys.path.insert(0,str(args.helpers.resolve()))
source=json.loads((Path(__file__).resolve().parent/'body-type-sculptures-v2.json').read_text())

import body_basis as B
import mannequin_profile as P
P.SCALE=450.;P.A.SPEC=0
buf=(repo/'public/body/studio-neutral-v15.bin').read_bytes();size=struct.unpack('<I',buf[:4])[0];root=json.loads(buf[4:4+size]);data={k:np.frombuffer(buf,dtype=d['type'],count=d['length'],offset=4+size+d['offset']) for k,d in root['arrays'].items()}
base=data['base'].reshape(-1,3).astype(float);N=root['jointsStart'];F=data['faces'].reshape(-1,3);labels=data['labels'];arm=data['arm-weight'];h=base[:N,2]/1.75

def smooth(a,b,x):
 t=np.clip((x-a)/(b-a),0,1);return t*t*t*(10+t*(-15+6*t))
def curve(nodes):return PchipInterpolator([a for a,b in nodes],[b for a,b in nodes])(np.clip(h,nodes[0][0],nodes[-1][0]))
# A physical fairing operator, independent of template sizing and presets.
tri=base[:N][F];twice=np.linalg.norm(np.cross(tri[:,1]-tri[:,0],tri[:,2]-tri[:,0]),axis=1);mass=np.bincount(F.ravel(),weights=np.repeat(twice/6,3),minlength=N);rs=[];cs=[];ws=[]
for k,i,j in [(0,1,2),(1,2,0),(2,0,1)]:
 cot=np.einsum('ij,ij->i',tri[:,i]-tri[:,k],tri[:,j]-tri[:,k])/np.maximum(twice,1e-15)*.5
 rs.extend([F[:,i],F[:,j]]);cs.extend([F[:,j],F[:,i]]);ws.extend([cot,cot])
W=coo_matrix((np.concatenate(ws),(np.concatenate(rs),np.concatenate(cs))),shape=(N,N)).tocsr();L=diags(np.asarray(W.sum(axis=1)).ravel())-W;M=diags(mass);A=(M+1.2e-5*L).tocsr();hands=(arm>.99)&(h<.535);fixed=hands|(h<.055)|(h>.86);free=np.flatnonzero(~fixed);locked=np.flatnonzero(fixed)
# Original cross-section coordinates are only a cage for direct sculpt offsets.
zs=np.linspace(.25,.87,100);rx=[];ry=[];cy=[]
for z in zs:
 pts=B.cut(base,F[labels==P.BODY],z*1.75);rx.append(np.max(np.abs(pts[:,0])));ry.append(np.ptp(pts[:,1])*.5);cy.append((pts[:,1].max()+pts[:,1].min())*.5)
get=lambda v:PchipInterpolator(zs,gaussian_filter1d(v,2))(np.clip(h,zs[0],zs[-1]))
srx=np.maximum(get(rx),.025);sry=np.maximum(get(ry),.025);scy=get(cy)
source_x=base[:N,0];source_y=base[:N,1];side=np.sign(source_x);axis=side*.065*(1-smooth(.40,.555,h));inner=np.ones(N);take=(np.abs(axis)>.001)&(np.abs(source_x)<np.abs(axis));inner[take]=(np.abs(source_x[take])/np.abs(axis[take]))**1.3
profile_h=source['profileHeights']
blueprints={k:v['sculpt'] for k,v in source['entries'].items()}
# Arm centrelines taken from the original pose; hands receive translation only.
armh=np.linspace(.54,.79,35);ax=[];ay=[];valid=[]
for z in armh:
 take=(arm>.99)&(source_x>0)&(np.abs(h-z)<.007)
 if take.any():valid.append(z);ax.append((source_x[take].min()+source_x[take].max())*.5);ay.append((source_y[take].min()+source_y[take].max())*.5)
armx=side*np.interp(h,valid,ax);army=np.interp(h,valid,ay)
report={}
for name,bp in blueprints.items():
 v=base.copy();body=1-arm
 width=curve(list(zip(profile_h,bp['width'])))*body;depth=curve(list(zip(profile_h,bp['depth'])))*body
 v[:N,0]+=(source_x-axis)/srx*width*inner
 v[:N,1]+=(source_y-scy)/sry*depth
 front=1-smooth(-.015,.025,source_y-scy);back=1-front
 belly=np.exp(-.5*((h-.635)/.065)**2)*smooth(.46,.54,h)*(1-smooth(.73,.82,h))*body
 seat=np.exp(-.5*((h-.535)/.050)**2)*smooth(.39,.46,h)*(1-smooth(.60,.67,h))*body
 v[:N,1]+=-bp['belly']*front*belly+bp['seat']*back*seat
 # Sculpt limb volumes as part of the whole person's build, with rounded taper at joints.
 ar=bp['arm']*smooth(.535,.60,h)*(1-smooth(.79,.855,h))*arm
 v[:N,0]+=(source_x-armx)*ar;v[:N,1]+=(source_y-army)*ar
 leg_axis=side*np.interp(h,[.08,.30,.46,.555],[.055,.06,.075,.08])
 thigh=bp['thigh']*smooth(.27,.36,h)*(1-smooth(.49,.565,h))*body
 calf=bp['calf']*smooth(.06,.14,h)*(1-smooth(.22,.31,h))*body
 innerleg=np.minimum(1,np.maximum(np.abs(source_x)/np.maximum(np.abs(leg_axis),.005),0))**1.3
 v[:N,0]+=(source_x-leg_axis)*(thigh+calf)*innerleg;v[:N,1]+=(source_y+.015)*(thigh+calf)
 # Shoulder/arm placement is authored once, before any circumference calibration.
 v+=data['basis-shoulders'].reshape(-1,3)*root['params']['shoulders']['scale']*((bp['shoulders']-36)/4)
 v[N:,0]=np.array([-1,1])*bp['shoulders']/200
 for _ in range(3):v[free]=spsolve(A[free][:,free],(M@v[:N])[free]-A[free][:,locked]@v[locked])
 v[:N][h>.86]=base[:N][h>.86];v[:N][h<.055]=base[:N][h<.055]
 np.save(out/(name+'.npy'),v)
 with (out/(name+'.obj')).open('w') as f:
  for x,y,z in v[:N]:f.write(f'v {x:.9f} {y:.9f} {z:.9f}\n')
  for a,b,c in F:f.write(f'f {a+1} {b+1} {c+1}\n')
 drawn=P.render_body(v[:N],F,labels,N,v[N:],'sculpt-'+name)
 for field in ['front','back']:Image.fromarray(drawn[field]).save(out/(name+'-'+field+'.png'))
 # Side view uses the same physical sculpture, rotated about its own vertical axis.
 sidev=v.copy();sidev[:,0]=v[:,1];sidev[:,1]=-v[:,0]
 Image.fromarray(P.A.draw(sidev[:N],F,P.SCALE,0.,ss=P.SS)[0]).save(out/(name+'-side.png'))
 measures={'height':175,'shoulders':bp['shoulders'],'waist':B.section(v,F[labels==P.BODY],1.75*.68),'hips':B.section(v,F[labels==P.BODY],1.75*.555),'chest':B.section(v,F[labels==P.BODY],1.75*.79)}
 report[name]={'measurements':{k:round(float(z)) for k,z in measures.items()},'actual':measures,'authoring':bp}
 print(name,measures,flush=True)
(out/'sculpt-report.json').write_text(json.dumps(report,indent=2))
font=ImageFont.truetype('/System/Library/Fonts/Supplemental/Arial.ttf',18)
sheet=Image.new('RGB',(1000,620),'#dcdcdc');draw=ImageDraw.Draw(sheet)
for i,name in enumerate(blueprints):
 im=Image.open(out/(name+'-front.png')).crop((205,175,565,985)).resize((240,540));sheet.paste(im,(i*250+5,55));draw.text((i*250+125,25),name,fill='#333333',font=font,anchor='mm')
sheet.save(out/'sculpt-front-comparison.png');print('SCULPT_PREVIEW_COMPLETE',flush=True)
