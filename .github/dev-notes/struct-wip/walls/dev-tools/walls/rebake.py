# wall lines (WL1, the extractor of st-levels) again for the tiles with cut survey sheets (work/crop_tiles.json, from grids.py), which st-levels had put in the wrong place -> work/wl1/<x>_<y>.bin (geo.mjs readWL1 takes them first)
import sys; sys.path.insert(0,__file__.rsplit('/',1)[0]); from where import ST,WD,HERE
import sys; sys.path.insert(0,(ST+'/st-levels/tools')); sys.path.insert(1,HERE)
from lib import *; import walls as W, bake as B, subprocess, json, time, os; from area import rast; from scipy import ndimage as ndi; from grids import read,ME2
HMIN,LMIN=0.8,5.0; OUT=ME2+'/work/wl1/'; os.makedirs(OUT,exist_ok=True)
def tile(t):
    x,y=[int(v) for v in t.split('_')]; t0=time.time(); hd,a=read(ME2+'/work/grid/'+t+'.g'); h=np.where(a==-32768,np.nan,a*hd['unit']+hd['off']).astype(np.float32); E0,N1=hd['E0'],hd['N1']; ox,oz,ex,ez=hd['x0'],hd['z0'],hd['x1'],hd['z1']; a=None
    f=ME2+'/work/tilebld_tmp.json'; subprocess.run(['node',ME+'/tools/tilebld.mjs',str(x),str(y),f],check=True,env=dict(os.environ,NODE_NO_WARNINGS='1')); bl=json.load(open(f)); os.remove(f)
    rc=lambda X,Z:(lambda q:((N1-0.25-np.asarray(q[1]))*2,(np.asarray(q[0])-E0-0.25)*2))(w2p(np.asarray(X,float),np.asarray(Z,float)))
    m=rast(bl,rc,h.shape); d=np.where(m,-ndi.distance_transform_edt(m),ndi.distance_transform_edt(~m))*0.5 if m.any() else np.full(h.shape,99.,np.float32); d=d.astype(np.float32); m=None; S=1000; P=24; parts=[]
    for r in range(0,h.shape[0],S):
        for c in range(0,h.shape[1],S):
            a0=max(0,r-P); b0=max(0,c-P); s=h[a0:r+S+P,b0:c+S+P]
            if np.isfinite(s).mean()<0.02: continue
            q=W.edges(s)
            if q is None or not len(q['r']): continue
            pr=q['pr']+a0; pc=q['pc']+b0; k=(pr>=r)&(pr<r+S)&(pc>=c)&(pc<c+S); q={u:v[k] for u,v in q.items()}; q['r']=q['r']+a0; q['c']=q['c']+b0
            X,Z=p2w(E0+0.25+q['c']/2,N1-0.25-q['r']/2); k=(X>=ox)&(X<ex)&(Z>=oz)&(Z<ez)&np.isfinite(q['foot'])&np.isfinite(q['top']); parts.append({u:v[k] for u,v in q.items()})
    L=[]
    if parts: e={u:np.concatenate([p[u] for p in parts]) for u in parts[0]}; L=W.lines(e,W.link(e)) if len(e['r']) else []
    near=lambda r,c:d[np.clip(np.round(r).astype(int),0,h.shape[0]-1),np.clip(np.round(c).astype(int),0,h.shape[1]-1)]
    K=B.select(L,near,hmin=HMIN,lmin=LMIN); ls=[(np.column_stack(p2w(E0+0.25+l['rc'][:,1]/2,N1-0.25-l['rc'][:,0]/2)),l['foot'],l['top']) for l in K]; b=B.write(ls,ox,oz); open(OUT+t+'.tmp','wb').write(b); os.replace(OUT+t+'.tmp',OUT+t+'.bin')
    print(t,'lines',len(ls),'km',round(sum(l['len'] for l in K)/1000,2),'bytes',len(b),round(time.time()-t0,1),'s',flush=True)
if __name__=='__main__':
    for t in sys.argv[1:] or json.load(open(ME2+'/work/crop_tiles.json')):
        if os.path.exists(OUT+t+'.bin') and not sys.argv[1:]: continue
        try: tile(t)
        except Exception as e: print('failed',t,repr(e)[:300],flush=True)
    print('done',flush=True)
