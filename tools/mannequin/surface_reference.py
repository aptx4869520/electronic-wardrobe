"""Independent offline reference for retained and source-relative torso models."""
import numpy as np
from scipy.interpolate import PchipInterpolator

def surface_circumferences(config, parameters):
    c = {name: config['baseCm'][name] + config['gainCm'][name] * parameters[name] for name in ('hips','waist','chest')}
    return [c['hips'], c['hips'], c['hips'], c['waist'], c['chest'], c['chest'] * .90, 36.0]

def apply_surface(vertices, parameters, config, arrays):
    out = vertices.copy()
    n = len(arrays['surface-blend'])
    h = out[:n, 2] / 1.75
    if config.get('mode') == 'native':
        c={k:config['baseCm'][k]+config['gainCm'][k]*parameters[k] for k in ('hips','waist','chest')}
        ref=config['sourceCm']
        if config.get('offsetCurve'):
            dh=c['hips']-config['baseCm']['hips'];dw=c['waist']-config['baseCm']['waist'];dc=c['chest']-config['baseCm']['chest']
            values=np.array(ref)+np.array([0.,.20*dh,.55*dh,dh,dw,dc,.35*dc,0.])
        elif config.get('relative'):
            hip=c['hips']/config['baseCm']['hips'];waist=c['waist']/config['baseCm']['waist'];chest=c['chest']/config['baseCm']['chest']
            values=[1.,1.+.20*(hip-1),1.+.55*(hip-1),hip,waist,chest,1.+.35*(chest-1),1.]
        else:
            values=[ref[0],ref[1]+.30*(c['hips']-ref[2]),c['hips'],c['hips'],c['waist'],c['chest'],c['chest']*.94,ref[-1]]
        cm=PchipInterpolator(config['heights'],values)(np.clip(h,config['heights'][0],config['heights'][-1]))
        if config.get('offsetCurve'):
            reference=PchipInterpolator(config['heights'],ref)(np.clip(h,config['heights'][0],config['heights'][-1]))
            cm=arrays['surface-unit'].reshape(-1,2)[:,0]+cm-reference
        scale=1+arrays['surface-blend']*(cm/arrays['surface-unit'].reshape(-1,2)[:,0]-1)
        axes=arrays['lower-beta'].reshape(-1,2)
        out[:n,:2]=axes+(out[:n,:2]-axes)*scale[:,None]
        if config.get('roundTrunk'):
            def smooth(a,b,v):
                t=np.clip((v-a)/(b-a),0,1);return t*t*t*(10+t*(-15+6*t))
            weight=smooth(.56,.63,h)*(1-smooth(.75,.85,h))*(1-arrays['arm-weight'])
            target=arrays['lower-alpha'].reshape(-1,2)*cm[:,None];target[:,1]+=-.015+(arrays['surface-unit'].reshape(-1,2)[:,1]+.015)*scale
            out[:n,:2]+=weight[:,None]*(target-out[:n,:2])
        # Sample actual trunk bounds instead of an assumed ellipse.
        arms=arrays['arm-weight'];needed=0.
        for lo in np.arange(.54,.75,.02):
            body=(arms<.01)&(h>=lo)&(h<lo+.02)
            limb=(arms>.99)&(h>=lo)&(h<lo+.02)
            if np.any(body) and np.any(limb):needed=max(needed,float(np.max(np.abs(out[:n,0][body]))+config['poseGap']-np.min(np.abs(out[:n,0][limb]))))
        out[:n,0]+=np.sign(out[:n,0])*arms*max(0.,needed-config.get('referenceClearance',0.))
        return out
    circumference = PchipInterpolator(config['heights'], surface_circumferences(config, parameters))(np.clip(h, config['heights'][0],config['heights'][-1]))
    lower_a=arrays['lower-alpha'].reshape(-1,2);lower_b=arrays['lower-beta'].reshape(-1,2)
    hip_cm=config['baseCm']['hips']+config['gainCm']['hips']*parameters['hips']
    out[:n,:2] += lower_a*hip_cm+lower_b
    units = arrays['surface-unit'].reshape(-1, 2)
    blend = arrays['surface-blend']
    out[:n, 0] += blend * (units[:,0] * circumference - out[:n,0])
    t=np.clip((h-.575)/(.645-.575),0,1);transition=t*t*t*(10+t*(-15+6*t))
    center_y=config['centerY']+config['pelvisBackShift']*(1-transition)
    out[:n, 1] += blend * (center_y + units[:,1] * circumference - out[:n,1])
    arms = arrays['arm-weight']
    sample = (arms > .99) & (h >= .53) & (h <= .74)
    # Keep a visible gap below the axilla by moving the arm pose, not shoulder landmarks.
    needed = max(0., float(np.max(circumference[sample] * config['unitRadiusX'] + config['poseGap'] - np.abs(out[:n,0][sample]))))
    out[:n,0] += np.sign(out[:n,0]) * arms * arrays['pose-factor'] * needed
    return out
