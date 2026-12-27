# footprints without a mapped height, a >= 60 m2, with the tops of the scan at a 2 m grid
import json,glob,numpy as np
from g import *
from matplotlib.path import Path
out=open(F+'samp.ndjson','w');n=0
for f in sorted(glob.glob(F+'est_?.ndjson')):
    for l in open(f):
        t=json.loads(l)
        for b in t['B']:
            if not b['e'] or b['a']<60:continue
            r=np.array(b['r']).reshape(-1,2);x0,z0=r.min(0);x1,z1=r.max(0);st=2 if b['a']>=400 else 1
            X,Z=np.meshgrid(np.arange(np.floor(x0/st)*st+st/2,x1,st),np.arange(np.floor(z0/st)*st+st/2,z1,st));P=np.c_[X.ravel(),Z.ravel()];m=Path(r).contains_points(P)
            if m.sum()<8:continue
            P=P[m]
            # (quick look first)
            T0=at(P[::7,0],P[::7,1])
            if (T0==T0).mean()<.3:continue
            if st==1:T=at(P[:,0],P[:,1])
            else:
                S=np.stack([at(P[:,0]+dx,P[:,1]+dz) for dx in(-.5,.5) for dz in(-.5,.5)]);
                with np.errstate(all='ignore'):T=np.nanmedian(S,0)
            G=at(P[:,0],P[:,1],1);n+=1
            out.write(json.dumps({'t':t['t'],'x':b['x'],'z':b['z'],'a':b['a'],'h':b['h'],'m':b['m'],'st':st,'r':b['r'],'P':[round(v*2) for v in P.ravel().tolist()],'T':[None if v!=v else round(v,1) for v in T.tolist()],'L':[None if v!=v else round(v,1) for v in G.tolist()]})+'\n')
print('done',n)
