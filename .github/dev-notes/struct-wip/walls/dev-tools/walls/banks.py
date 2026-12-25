# Steps of the ground that the rule for steep walls of st-levels leaves out: built banks (法面) and walls the survey shows smeared (between houses the ground is only interpolated).
# Extractor of st-levels (walls.py), here only within 12 m of a street, 8 m of a building or in a public place, where no wall line lies within 2 m. A line counts from 1.5 m of height with a slope
# of 0.6 or more, from 1.2 m with 0.8 or more, 6 m long. -> work/wl3/<x>_<y>.bin (WL1; geo.mjs readWL1 adds them, flag soft)
#   banks.py [x_y ...]     (all tiles without arguments; files that exist are skipped)
import sys; sys.path.insert(0,__file__.rsplit('/',1)[0]); from where import ST,WD,HERE
import sys; sys.path.insert(0,(ST+'/st-levels/tools')); sys.path.insert(1,HERE)
from lib import *; import walls as W, bake as B, json, time, os; from scipy import ndimage as ndi; from PIL import Image, ImageDraw; from grids import read,ME2
OUT=ME2+'/work/wl3/'; os.makedirs(OUT,exist_ok=True)
ROAD=dict(motorway=9,motorway_link=4,trunk=9,trunk_link=4,primary=8,primary_link=4,secondary=6.5,secondary_link=4,tertiary=4.5,tertiary_link=4,unclassified=2.7,residential=2.5,living_street=2.3,service=2,road=2.5,pedestrian=2.5,busway=3.5); PUBLIC={'castle','temple','church','cemetery','historic','school','hospital','sport','park','parking','square','tourism'}
def masks(t,shape,rc,ox,oz):      # where to look; inside a building (more than 1 m from its edge)
    a=Image.new('L',shape[::-1],0); d=ImageDraw.Draw(a); b=Image.new('L',shape[::-1],0); e=ImageDraw.Draw(b)
    def P(g): r,c=rc(g[0::2],g[1::2]); return list(zip(c.tolist(),r.tolist()))
    def line(q,w): d.line(q,fill=1,width=int(w)); r=w/2; [d.ellipse([x-r,y-r,x+r,y+r],fill=1) for x,y in q]
    for l in open(ME2+'/work/map/'+t+'.nd'):
        k=l[6:8]
        if k=='w"':
            o=json.loads(l); hw=ROAD.get(o['h'])
            if not hw or o.get('i') or o.get('a') or o.get('u'): continue
            line(P(o['g'][0]),4*(hw+12))
        elif k=='b"':
            o=json.loads(l)
            for g in o['g']:
                if len(g)<6: continue
                q=P(g); q=q if q[0]==q[-1] else q+q[:1]; d.polygon(q,fill=1); line(q,32); e.polygon(q,fill=1); e.line(q,fill=0,width=4)
        elif k=='a"':
            o=json.loads(l)
            if o['h'] in PUBLIC:
                for g in o['g']:
                    if len(g)>=6: d.polygon(P(g),fill=1)
    f=ME2+'/work/wl1/'+t+'.bin'; f=f if os.path.exists(f) else ME+'/walls_all/'+t+'.bin'
    if os.path.exists(f):
        for p,_,_ in B.read(open(f,'rb').read(),ox,oz): d.line(P(p.reshape(-1)),fill=0,width=8,joint='curve')
    return np.asarray(a,bool),np.asarray(b,bool)
def edges(h,mask,res=0.5,gmin=0.35,hmin=0.6): # W.edges of st-levels, only for pixels of the mask
    h=W.fill(h).astype(np.float64); hs=ndi.median_filter(h,size=3); k=1/(2*res); gr=ndi.correlate1d(hs,[-k,0,k],axis=0,mode='nearest'); gc=ndi.correlate1d(hs,[-k,0,k],axis=1,mode='nearest')
    sm=[0.25,0.5,0.25]; gr=ndi.correlate1d(gr,sm,axis=1,mode='nearest'); gc=ndi.correlate1d(gc,sm,axis=0,mode='nearest'); gs=ndi.gaussian_filter(np.hypot(gr,gc),0.6); R,C=np.nonzero((gs>gmin)&mask)
    if not len(R): return None
    gg=np.maximum(np.hypot(gr[R,C],gc[R,C]),1e-6); nr=gr[R,C]/gg; nc=gc[R,C]/gg; at=lambda a,r,c:ndi.map_coordinates(a,[r,c],order=1,mode='nearest'); v=gs[R,C]; f1=at(gs,R+nr,C+nc); f2=at(gs,R-nr,C-nc); ok=(v>=f1)&(v>=f2)&((v>f1)|(v>f2)); R=R[ok]; C=C[ok]; nr=nr[ok]; nc=nc[ok]
    if not len(R): return None
    dt=0.25; nt=20; t=np.arange(-nt,nt+1)*dt; P=at(hs,R[:,None]+nr[:,None]*t[None]/res,C[:,None]+nc[:,None]*t[None]/res); n=len(R); d2=(P[:,2:]-P[:,:-2])/(2*dt); mid=nt-1; loc=d2[:,mid-3:mid+4]; pk=loc.max(1); i0=mid-3+loc.argmax(1)+1
    thr=np.maximum(0.3,0.3*pk); a=i0.copy(); b=i0.copy(); ar=np.arange(n); ga=np.ones(n,bool); gb=np.ones(n,bool)
    for q in range(12):
        ja=a-1; ga&=(ja>=1)&(d2[ar,np.clip(ja-1,0,d2.shape[1]-1)]>=thr); a=np.where(ga,ja,a); jb=b+1; gb&=(jb<=2*nt-1)&(d2[ar,np.clip(jb-1,0,d2.shape[1]-1)]>=thr); b=np.where(gb,jb,b)
    a=np.maximum(a-1,0); b=np.minimum(b+1,2*nt); foot=P[ar,a]; top=P[ar,b]; w=(b-a)*dt; H=top-foot
    def win(m): D=P[:,m:]-P[:,:-m]; idx=np.arange(D.shape[1])[None]; good=(idx>=(np.minimum(a,i0-m))[:,None])&(idx<=np.maximum(b-m,i0)[:,None]); return np.where(good,D,-1e9).max(1)
    d15=win(6); d10=win(4); sa=np.maximum(a-6,0); s1=(foot-P[ar,sa])/np.maximum((a-sa)*dt,dt); sb=np.minimum(b+6,2*nt); s2=(P[ar,sb]-top)/np.maximum((sb-b)*dt,dt); side=np.clip((np.maximum(s1,0)+np.maximum(s2,0))/2,0,None)
    ok=(d15>=hmin)&(H>=1.0)&(H>=0.55*np.maximum(w,0.5))&(H-side*w>=0.75*hmin)&(pk>=0.6); cen=(t[a]+t[b])/2; o=dict(r=R+nr*cen/res,c=C+nc*cen/res,pr=R,pc=C,nr=nr,nc=nc,foot=foot,top=top,w=w,d15=d15,d10=d10,s1=s1,s2=s2,pk=pk); return {k:x[ok] for k,x in o.items()}
def tile(t):
    x,y=[int(v) for v in t.split('_')]; t0=time.time(); hd,a=read(ME2+'/work/grid/'+t+'.g'); h=np.where(a==-32768,np.nan,a*hd['unit']+hd['off']).astype(np.float32); E0,N1=hd['E0'],hd['N1']; ox,oz,ex,ez=hd['x0'],hd['z0'],hd['x1'],hd['z1']; a=None
    rc=lambda X,Z:(lambda q:((N1-0.25-np.asarray(q[1]))*2,(np.asarray(q[0])-E0-0.25)*2))(w2p(np.asarray(X,float),np.asarray(Z,float))); m,ins=masks(t,h.shape,rc,ox,oz); S=1000; P=24; parts=[]; t1=time.time()
    for r in range(0,h.shape[0],S):
        for c in range(0,h.shape[1],S):
            if not m[r:r+S,c:c+S].any(): continue
            a0=max(0,r-P); b0=max(0,c-P); s=h[a0:r+S+P,b0:c+S+P]
            if np.isfinite(s).mean()<0.02: continue
            k=np.zeros(s.shape,bool); k[r-a0:r-a0+S,c-b0:c-b0+S]=m[r:r+S,c:c+S]; q=edges(s,k)
            if q is None or not len(q['r']): continue
            q['r']=q['r']+a0; q['c']=q['c']+b0; X,Z=p2w(E0+0.25+q['c']/2,N1-0.25-q['r']/2); k=(X>=ox)&(X<ex)&(Z>=oz)&(Z<ez)&np.isfinite(q['foot'])&np.isfinite(q['top']); parts.append({u:v[k] for u,v in q.items()})
    t2=time.time(); L=[]
    if parts: e={u:np.concatenate([p[u] for p in parts]) for u in parts[0]}; L=W.lines(e,W.link(e)) if len(e['r']) else []
    near=lambda r,c:np.where(ins[np.clip(np.round(r).astype(int),0,h.shape[0]-1),np.clip(np.round(c).astype(int),0,h.shape[1]-1)],-9.,9.)
    K=[l for l in B.select(L,near,hmin=1.2,lmin=6.0,steep=False) if (lambda s:s>=0.8 or(l['H']>=1.5 and s>=0.6))(l['H']/max(l['w'],0.5))]
    ls=[(np.column_stack(p2w(E0+0.25+l['rc'][:,1]/2,N1-0.25-l['rc'][:,0]/2)),l['foot'],l['top']) for l in K]; b=B.write(ls,ox,oz); open(OUT+t+'.tmp','wb').write(b); os.replace(OUT+t+'.tmp',OUT+t+'.bin')
    print(t,'lines',len(ls),'km',round(sum(l['len'] for l in K)/1000,2),'bytes',len(b),'looked at',round(float(m.mean()),2),'s',round(t1-t0,1),round(t2-t1,1),round(time.time()-t2,1),flush=True)
if __name__=='__main__':
    L=sys.argv[1:] or sorted((f[:-2] for f in os.listdir(ME2+'/work/grid') if f.endswith('.g')),key=lambda q:tuple(int(v) for v in q.split('_')[::-1]))
    for t in L:
        if os.path.exists(OUT+t+'.bin') and not sys.argv[1:]: continue
        try: tile(t)
        except Exception as e: print('failed',t,repr(e)[:300],flush=True)
    print('done',flush=True)
