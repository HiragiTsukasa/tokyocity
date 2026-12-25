# stations, step 2: the shape of every platform beside open tracks: edges at the right distance from the track, heights from the track bed -> work/st2.pkl
import sys; sys.path.insert(0,__file__.rsplit('/',1)[0]); from where import ST,WD,HERE
import sys, json, math, collections, pickle, numpy as np, shapely
sys.path.insert(0,HERE); sys.path.insert(0,VI:=(ST+'/st-viaducts/scripts'))
from st1 import *; import pl, tokyo
from shapely.geometry import Polygon, LineString, MultiPolygon, Point
from scipy.spatial import cKDTree
# distance of the platform edge from the track centre (m) and height of the platform over the track bed (m), by the kind of train. measured: heights (medians of st-viaducts platforms.json); assumed: distances (half a car + about 0.08 m), Shinkansen height
def kindof(t):
    n=t['n'] or ''
    if '新幹線' in n or t.get('hs'): return 'shinkansen'
    if t['c']=='monorail': return 'tamamono' if '多摩' in n else 'monorail'
    if t['c']=='light_rail': return 'setagaya' if '世田谷' in n or (not n and abs(t['X'].mean()+10500)<2500 and abs(t['Z'].mean()-3000)<2500) else 'agt'      # the only three light railways: Setagaya line, Yurikamome, Nippori-Toneri Liner; sidings have no name
    if t['c']=='tram' or '荒川線' in n or '世田谷線' in n: return 'setagaya' if '世田谷' in n else 'tram'
    if t['c']=='funicular': return 'funicular'
    return 'rail'
D0=dict(rail=1.56,shinkansen=1.76,monorail=1.58,tamamono=1.58,agt=1.32,tram=1.20,setagaya=1.35,funicular=1.4); H0=dict(rail=1.26,shinkansen=1.42,monorail=1.55,tamamono=1.14,agt=1.08,tram=0.86,setagaya=0.86,funicular=0.9)
KN=['rail','shinkansen','monorail','tamamono','agt','tram','setagaya','funicular']
class Tr: # tracks with a fast nearest point
    def __init__(s,T):
        s.T=T; s.P=np.concatenate([np.stack([t['X'],t['Z']],1) for t in T]); s.own=np.concatenate([np.full(len(t['X']),i) for i,t in enumerate(T)]); s.idx=np.concatenate([np.arange(len(t['X'])) for t in T]); s.K=cKDTree(s.P)
    def near(s,b,r): # tracks with a station within r of a box
        c=((b[0]+b[2])/2,(b[1]+b[3])/2); q=np.array(s.K.query_ball_point(c,math.hypot(b[2]-b[0],b[3]-b[1])/2+r),int); return {int(k):np.sort(s.idx[q[s.own[q]==k]]) for k in np.unique(s.own[q])} if len(q) else {}
def foot(t,x,z,lo=0,hi=None): # nearest point of a track to places: index (float), signed distance (+ = left of travel seen from above: (uz,-ux)), distance, beyond the ends?
    X=t['X'];Z=t['Z']; hi=len(X)-1 if hi is None else min(hi,len(X)-1); lo=max(0,lo); A=np.stack([X[lo:hi+1],Z[lo:hi+1]],1); K=cKDTree(A); _,i=K.query(np.stack([x,z],1)); i=i+lo; best=None
    for j in (i-1,i):
        j=np.clip(j,lo,max(lo,hi-1)); ex=X[j+1]-X[j]; ez=Z[j+1]-Z[j]; L=ex*ex+ez*ez+1e-12; u=((x-X[j])*ex+(z-Z[j])*ez)/L; uc=np.clip(u,0,1); px=X[j]+ex*uc; pz=Z[j]+ez*uc; d=np.hypot(x-px,z-pz); sg=np.sign((x-px)*ez-(z-pz)*ex); over=((u<-0.02)&(j==lo))|((u>1.02)&(j==hi-1)); r=(j+uc,sg*d,d,over)
        if best is None: best=r
        else: m=r[2]<best[2]; best=tuple(np.where(m,a,b) for a,b in zip(r,best))
    return best
def at(t,a,f): f=np.clip(f,0,len(t['X'])-1); return np.interp(f,np.arange(len(t['X'])),t[a])
def cross(t,i,g,reach=16): # for stations i of a track: intervals of the geometry on the left (+) and on the right (-) as [i, t0, t1] with t0 the nearer edge; list of stations whose centre lies inside
    nx=t['uz'][i]; nz=-t['ux'][i]; x=t['X'][i]; z=t['Z'][i]; out={1:[],-1:[]}; ins=[]
    segs=shapely.linestrings(np.stack([np.stack([x-nx*reach,z-nz*reach],1),np.stack([x+nx*reach,z+nz*reach],1)],1)); r=shapely.intersection(segs,g)
    for k,q in enumerate(r):
        if q.is_empty: continue
        iv=[]
        for a in (q.geoms if hasattr(q,'geoms') else [q]):
            c=np.asarray(a.coords); tt=(c[:,0]-x[k])*nx[k]+(c[:,1]-z[k])*nz[k]; iv.append((tt.min(),tt.max()))
        if any(a<-0.3 and b>0.3 for a,b in iv): ins.append(int(i[k])); continue
        for s in (1,-1):
            w=[(a,b) if s>0 else (-b,-a) for a,b in iv]; w=[v for v in w if v[0]>0]
            if w: v=min(w); out[s].append((int(i[k]),v[0],v[1]))
    return out,ins
def candidates(p,TR,far):
    g=p['g']; res=[]
    for k,ii in TR.near(g.bounds,far+2).items():
        t=TR.T[k]
        if len(ii)<2: continue
        o,ins=cross(t,ii,g)
        for s in (1,-1):
            v=[a for a in o[s] if 0.3<a[1]<far]
            if len(v)<3: continue
            iv=np.array([a[0] for a in v]); d=np.array([a[1] for a in v]); w=np.array([a[2]-a[1] for a in v]); ty=t['t'][iv]
            res.append(dict(t=k,s=s,n=len(v),ins=len(ins),d=float(np.median(d)),w=float(np.median(w)),y=float(np.median(t['Y'][iv])),ty=int(np.bincount(ty).argmax()),lo=int(iv.min()),hi=int(iv.max()),name=t['n'],v=t['v'],kind=kindof(t)))
    return res
def nearest_only(p,C): # of tracks that lie behind each other on the same side of a platform only the first one counts
    g=p['g']; keep=[]; c=g.representative_point() if g.geom_type!='LineString' else g.interpolate(0.5,normalized=True)
    for a in sorted(C,key=lambda a:a['d']):
        T_=TRK.T[a['t']]; m=(a['lo']+a['hi'])//2; ok=True
        for b in keep:
            tb=TRK.T[b['t']]; f,sd,d,ov=foot(tb,np.array([T_['X'][m]]),np.array([T_['Z'][m]]),b['lo']-3,b['hi']+3)
            # is the track b between the platform and a?
            if abs(a['y']-b['y'])<2.2 and d[0]<8 and abs(a['d']-b['d'])>1.5 and not ov[0]:
                na=(T_['uz'][m]*a['s'],-T_['ux'][m]*a['s']); fb=int(np.clip(round(float(f[0])),0,len(tb['X'])-1)); nb=(tb['uz'][fb]*b['s'],-tb['ux'][fb]*b['s'])
                if na[0]*nb[0]+na[1]*nb[1]>0.5: ok=False
        if ok: keep.append(a)
    return keep
def dens(c,step=2.0):
    o=[c[0]]
    for a,b in zip(c[:-1],c[1:]):
        L=math.hypot(b[0]-a[0],b[1]-a[1]); n=max(1,int(round(L/step)))
        for k in range(1,n+1): o.append((a[0]+(b[0]-a[0])*k/n,a[1]+(b[1]-a[1])*k/n))
    return np.array(o)
def snap_ring(c,S,lim): # boundary points beside a serving track go to the right distance; only the side that faces the track
    P=dens(c)[:-1]; n=len(P); q_=np.roll(P,-1,0); ccw=1.0 if (P[:,0]*q_[:,1]-q_[:,0]*P[:,1]).sum()>0 else -1.0; tn=np.roll(P,-1,0)-np.roll(P,1,0); f1=np.roll(P,-1,0)-P; f0=P-np.roll(P,1,0); out=P.copy(); edge=np.full(n,-1); bd=np.full(n,9e9)
    for q,a in enumerate(S):
        t=TRK.T[a['t']]; f,sd,d,ov=foot(t,P[:,0],P[:,1],a['lo']-6,a['hi']+6); i=np.clip(np.round(f).astype(int),0,len(t['X'])-1); ux=t['ux'][i]; uz=t['uz'][i]
        par=np.zeros(n,bool)
        px=at(t,'X',f); pz=at(t,'Z',f)
        for v in (tn,f1,f0): L_=np.hypot(v[:,0],v[:,1])+1e-9; o=(v[:,1]*(px-P[:,0])-v[:,0]*(pz-P[:,1]))*ccw/(L_*np.maximum(d,1e-6)); par|=(np.abs(v[:,0]*ux+v[:,1]*uz)>0.94*L_)&((o>0.7)|(d<0.5))
        m=par&~ov&(np.sign(sd)==a['s'])&(d>0.25)&(d<lim)&(d<bd); bd[m]=d[m]; L=np.maximum(d,1e-6); nx=(P[:,0]-px)/L; nz=(P[:,1]-pz)/L; e=D0[a['kind']]; out[m]=np.stack([px+nx*e,pz+nz*e],1)[m]; edge[m]=q
    return out,edge
def shape_poly(p,S,lim=3.4):
    g=p['g']; best=None; polys=list(g.geoms) if g.geom_type=='MultiPolygon' else [g]; res=[]
    for q in polys:
        o,e=snap_ring(np.asarray(q.exterior.coords),S,lim); H=[(np.asarray(r.coords)[:-1],np.full(len(r.coords)-1,-1)) for r in q.interiors]; res.append((o,e,H))
    return res
def shape_line(p,S,main): # a platform the map only has as a line: either its edge or its middle
    t=TRK.T[main['t']]; L=np.asarray(p['g'].coords); i0=max(0,main['lo']-2); i1=min(len(t['X'])-1,main['hi']+2); f,sd,d,ov=foot(t,np.array([L[0][0],L[-1][0]]),np.array([L[0][1],L[-1][1]]),i0-4,i1+4); a,b=sorted([float(f[0]),float(f[1])]); st=np.concatenate([[a],np.arange(math.ceil(a+0.3),b-0.3),[b]]); e=D0[main['kind']]; mid=main['d']>=2.4
    X=at(t,'X',st); Z=at(t,'Z',st); k=np.clip(np.round(st).astype(int),0,len(t['X'])-1); nx=t['uz'][k]*main['s']; nz=-t['ux'][k]*main['s']; off=np.interp(st,main['iv'],main['dv']); far=2*off-e if mid else np.full(len(st),e+3.0); other=[q for q in S if q is not main]; fe=np.full(len(st),-1)
    for q in other:
        t2=TRK.T[q['t']]; f2,sd2,d2,ov2=foot(t2,X+nx*far,Z+nz*far,q['lo']-6,q['hi']+6); px=at(t2,'X',f2); pz=at(t2,'Z',f2); T2=(px-X)*nx+(pz-Z)*nz; m=(T2>e+1.5)&~ov2; far=np.where(m,T2-D0[q['kind']],far); fe=np.where(m,S.index(q),fe)
    far=np.maximum(far,e+1.2); P=np.concatenate([np.stack([X+nx*e,Z+nz*e],1),np.stack([X+nx*far,Z+nz*far],1)[::-1]]); E=np.concatenate([np.full(len(st),S.index(main)),fe[::-1]]); return [(P,E,[])]
def heights(P,E,S): # platform level at places: bed of the served tracks + height by kind; between two tracks in proportion to the distances
    y=np.zeros(len(P)); w=np.zeros(len(P))
    for q,a in enumerate(S):
        t=TRK.T[a['t']]; f,sd,d,ov=foot(t,P[:,0],P[:,1],a['lo']-10,a['hi']+10); v=at(t,'Y',f)+H0[a['kind']]; ww=1/np.maximum(d,0.5)**2; ww=np.where(E==q,ww*1e6,ww); y+=v*ww; w+=ww
    return y/w
TRK=None
if __name__=='__main__':
    T=tracks(); TRK=Tr(T); P=load_platforms(); out=[]; why=collections.Counter(); meas={o['id']:o for o in json.load(open((ST+'/st-viaducts/platforms.json')))}
    # layer of the railway lines of the map, to tell stacked tracks apart
    RP=[];RL=[]
    for l in open(ME+'work/osm/rail.ndjson'):
        o=json.loads(l)
        if 'p' not in o: continue
        p=dens(W(o['p']).tolist(),4.0) if len(o['p'])>=4 else W(o['p']); RP.append(p); RL+=[(int(float(o['k'].get('layer') or 0)) if (o['k'].get('layer') or '0').lstrip('-').replace('.','').isdigit() else 0, o['k'].get('tunnel') in('yes','building_passage','covered'))]*len(p)
    RP=np.concatenate(RP); RL=np.array(RL); RK=cKDTree(RP)
    area=[p for p in P if p['g'].geom_type!='LineString']; tree=shapely.STRtree([p['g'] for p in area])
    for p in P:
        g=p['g']; r=g.representative_point(); E,N=pl.to_plane(np.array([LON0+r.x/MX]),np.array([LAT0-r.y/MZ])); w,names=tokyo.ward(E,N); p['ward']=names[w[0]]; k=p['k']; ug=k.get('tunnel') in('yes','covered') or k.get('location')=='underground' or (k.get('layer') or '0').startswith('-') or (k.get('level') or '0').startswith('-'); p['ug']=ug; line=g.geom_type=='LineString'
        if not tokyo.inside(E,N)[0]: why['outside Tokyo']+=1; continue
        if k.get('railway') not in('platform','platform_edge') and not (k.get('train')=='yes' or k.get('tram')=='yes' or k.get('monorail')=='yes' or k.get('subway')=='yes' or k.get('light_rail')=='yes'): why['not of a railway']+=1; continue
        if k.get('railway')=='platform_edge': why['edge line']+=1; continue
        if line and any(area[j]['g'].buffer(1).intersection(g).length>0.6*g.length for j in tree.query(g)): why['line on an area']+=1; continue
        C=candidates(p,TRK,8.5 if line else 3.6); L=g.length if line else max(1,shapely.minimum_rotated_rectangle(g).length/2-3)
        C=[a for a in C if a['n']*2>=min(0.3*L,36) and a['ins']<0.3*a['n']]; 
        if not C: why['no track beside, underground' if ug else 'no track beside']+=1; p['no']=1; out.append(p); continue
        # tracks at one height
        for a in C:
            t=TRK.T[a['t']]; i=np.arange(a['lo'],a['hi']+1); d,j=RK.query(np.stack([t['X'][i],t['Z'][i]],1)); ok=d<3.0; a['layer']=int(np.median(RL[j[ok],0])) if ok.any() else 0
        G=[]; 
        for a in sorted(C,key=lambda a:a['y']):
            if G and a['y']-G[-1][-1]['y']<1.8: G[-1].append(a)
            else: G.append([a])
        if len(G)>1:
            lay=k.get('layer'); lay=int(float(lay)) if lay and lay.lstrip('-').replace('.','').isdigit() else None; m=meas.get(p['id']); 
            def score(q): return (sum(a['n'] for a in q)*(1.0 if lay is None else 3.0 if any(a['layer']==lay for a in q) else 1.0)*(2.0 if m and m.get('y') and m['cells']>=6 and abs(np.median([a['y'] for a in q])-m['y'])<0.8 else 1.0))
            G.sort(key=score,reverse=True); p['levels']=[(round(q[0]['y'],1),len(q)) for q in G]
        S=G[0]
        if all(a['ty'] in(5,0) for a in S): why['tunnel']+=1; continue
        S=nearest_only(p,S); main=max(S,key=lambda a:a['n']-abs(a['d']-1.6)*3); p['S']=S
        if line:
            t=TRK.T[main['t']]; o,_=cross(t,np.arange(main['lo'],main['hi']+1),g); v=[a for a in o[main['s']] if a[1]<8.5]; main['iv']=np.array([a[0] for a in v]); main['dv']=np.array([a[1] for a in v]); R=shape_line(p,S,main)
        else: R=shape_poly(p,S)
        p['main']=S.index(main); p['shape']=[]
        for o,e,H in R:
            q=Polygon(o); 
            if q.area<8: continue
            p['shape'].append(dict(P=o,E=e,Y=heights(o,e,S),H=[(h,he,heights(h,he,S)) for h,he in H],valid=q.is_valid))
        if not p['shape']: why['too small']+=1; continue
        why['ok line' if line else 'ok area']+=1; out.append(p)
    print(why); pickle.dump((out,T),open(ME+'work/st2.pkl','wb')); ok=[p for p in out if 'S' in p]; print('platforms',len(ok),'served edges',sum(len(p['S']) for p in ok),'kinds',collections.Counter(a['kind'] for p in ok for a in p['S']),'invalid',sum(not s['valid'] for p in ok for s in p['shape']))
    d=np.array([a['d'] for p in ok if p['g'].geom_type!='LineString' for a in p['S'] if a['kind']=='rail']); print('map distance edge - track centre: median',np.median(d).round(2),'p10-p90',np.percentile(d,[10,90]).round(2)); print('several levels',sum('levels' in p for p in ok)); 
    for p in ok:
        if 'levels' in p: print(p['id'],p['ward'],p['k'].get('layer'),p['k'].get('ref'),p['levels'],p['S'][0]['name'],[a['layer'] for a in p['S']])
