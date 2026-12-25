# stations, step 1: platforms of the map and the tracks beside them -> work/st1.json
import sys; sys.path.insert(0,__file__.rsplit('/',1)[0]); from where import ST,WD,HERE
import sys, json, math, collections, pickle, numpy as np
from shapely.geometry import Polygon, LineString, Point, MultiPolygon
from shapely.ops import polygonize, unary_union
from shapely.strtree import STRtree
from shapely.validation import make_valid
ME=(WD+'/'); VI=(ST+'/st-viaducts/')
LON0,LAT0=139.7671,35.6812; D2R=math.pi/180; E2=0.00669438002290; _s=math.sin(LAT0*D2R); _w=math.sqrt(1-E2*_s*_s); MX=6378137/_w*math.cos(LAT0*D2R)*D2R; MZ=6378137*(1-E2)/(_w**3)*D2R
def W(ll): a=np.asarray(ll,float).reshape(-1,2); return np.stack([(a[:,0]-LON0)*MX,-(a[:,1]-LAT0)*MZ],1)
def tracks():
    D=json.load(open(VI+'tracks.json')); nm=D['names']; out=[]
    for i,t in enumerate(D['tracks']):
        if t['k']!='r': continue
        x=np.cumsum(np.array(t['x'],float))/10; z=np.cumsum(np.array(t['z'],float))/10; y=np.array([np.nan if v is None else v for v in t['y']],float); y=np.cumsum(np.nan_to_num(y))/100; ty=np.array(t['t']); n=len(x)
        if n<2: continue
        s=np.concatenate([[0],np.cumsum(np.hypot(np.diff(x),np.diff(z)))]); m=max(2,int(round(s[-1]/2))+1); q=np.linspace(0,s[-1],m); k=np.clip(np.searchsorted(s,q,side='right')-1,0,n-2)
        X=np.interp(q,s,x); Z=np.interp(q,s,z); Y=np.interp(q,s,y); dx=np.gradient(X); dz=np.gradient(Z); L=np.hypot(dx,dz)+1e-9
        def num(a): return np.array([np.nan if v is None else v for v in t[a]],float)/10
        out.append(dict(i=i,id=t['id'],s0=t['s'],c=t['c'],n=nm[t['n']] if isinstance(t['n'],int) else t['n'],v=t.get('v'),X=X,Z=Z,Y=Y,s=q,ux=dx/L,uz=dz/L,t=ty[k],q=np.array(t['q'])[k],l=num('l')[k],r=num('r')[k],a=num('a')[k],b=num('b')[k]))
    out=close_gaps(out); high_speed(out); return out
def close_gaps(T,lim=130): # pieces of one chain with a short stretch without a height between them (a building over the station) become one: plan by a smooth curve, height straight
    g=collections.defaultdict(list); drop=set()
    for i,t in enumerate(T): g[t['id']].append(i)
    for l in g.values():
        l.sort(key=lambda i:T[i]['s0'])
        for a,b in zip(l[:-1],l[1:]):
            A,B=T[a],T[b]; d=math.hypot(A['X'][-1]-B['X'][0],A['Z'][-1]-B['Z'][0])
            if d>lim or abs(B['s0']-A['s0']-A['s'][-1]-d)>15 or A['ux'][-1]*B['ux'][0]+A['uz'][-1]*B['uz'][0]<0.8: continue
            m=max(2,int(round(d/2))); u=np.arange(1,m)/m; h=(2*u**3-3*u**2+1,(u**3-2*u**2+u)*d,-2*u**3+3*u**2,(u**3-u**2)*d); X=h[0]*A['X'][-1]+h[1]*A['ux'][-1]+h[2]*B['X'][0]+h[3]*B['ux'][0]; Z=h[0]*A['Z'][-1]+h[1]*A['uz'][-1]+h[2]*B['Z'][0]+h[3]*B['uz'][0]; C=dict(A)
            for k,v in (('X',X),('Z',Z),('Y',A['Y'][-1]+(B['Y'][0]-A['Y'][-1])*u),('t',np.full(m-1,A['t'][-1])),('q',np.full(m-1,0)),*((c,np.full(m-1,np.nan)) for c in 'lrab')): C[k]=np.concatenate([A[k],v,B[k]])
            n=len(C['X']); C['s']=np.arange(n)*2.0; dx=np.gradient(C['X']); dz=np.gradient(C['Z']); L=np.hypot(dx,dz)+1e-9; C['ux']=dx/L; C['uz']=dz/L; T[b]=C; drop.add(a)
    if drop: print('short gaps in chains closed',len(drop))
    return [t for i,t in enumerate(T) if i not in drop]
def high_speed(T): # t['hs']: a Shinkansen track by the map's highspeed=yes; half of the platform tracks at Tokyo and Shinagawa have no name
    from scipy.spatial import cKDTree
    A=[]
    for l in open(ME+'work/osm/rail.ndjson'):
        if '"highspeed":"yes"' not in l: continue
        o=json.loads(l)
        if 'p' not in o or o['k'].get('gauge') not in('1435',None): continue
        p=W(o['p']); d=np.hypot(*np.diff(p,axis=0).T); s=np.concatenate([[0],np.cumsum(d)]); q=np.linspace(0,s[-1],max(2,int(s[-1]/1.5)+1)); A.append(np.stack([np.interp(q,s,p[:,0]),np.interp(q,s,p[:,1])],1))
    K=cKDTree(np.concatenate(A)); n=0
    for t in T: d,_=K.query(np.stack([t['X'],t['Z']],1),distance_upper_bound=0.9); t['hs']=bool(np.mean(np.isfinite(d))>0.5); n+=t['hs'] and '新幹線' not in (t['n'] or '')
    print('Shinkansen tracks',sum(t['hs'] for t in T),'of them without the name',n,'named but not tagged',sum((not t['hs']) and '新幹線' in (t['n'] or '') for t in T))
def rings(parts):
    L=[LineString(p) for p in parts if len(p)>1]; return list(polygonize(unary_union(L)))
def load_platforms():
    P=[]
    for l in open(ME+'work/osm/platform.ndjson'):
        o=json.loads(l); k=o['k']; g=None
        if k.get('railway')=='construction' or k.get('construction')=='platform' or k.get('indoor')=='room': continue          # being built (Chuo Shinkansen), or a room that once was a platform
        if 'p' in o:
            p=W(o['p'])
            if len(p)<2: continue
            closed=len(p)>3 and np.hypot(*(p[0]-p[-1]))<0.05
            if closed: g=Polygon(p)
            else: g=LineString(p)
        else:
            out=rings([W(r['p']) for r in o['r'] if r.get('o')!='inner']); inn=rings([W(r['p']) for r in o['r'] if r.get('o')=='inner'])
            if not out: continue
            g=unary_union(out); 
            if inn: g=g.difference(unary_union(inn))
        if not g.is_valid: g=make_valid(g)
        if g.geom_type=='GeometryCollection': g=unary_union([a for a in g.geoms if a.geom_type in('Polygon','MultiPolygon')])
        if g.is_empty: continue
        P.append(dict(id=o['id'],rel=o.get('t')=='r',k=k,g=g))
    return P
if __name__=='__main__':
    T=tracks(); P=load_platforms(); print('tracks',len(T),'platform features',len(P),collections.Counter(p['g'].geom_type for p in P))
    pts=np.concatenate([np.stack([t['X'],t['Z']],1) for t in T]); own=np.concatenate([np.full(len(t['X']),i) for i,t in enumerate(T)]); idx=np.concatenate([np.arange(len(t['X'])) for t in T]); from scipy.spatial import cKDTree
    K=cKDTree(pts); res=[]; cnt=collections.Counter()
    for p in P:
        g=p['g']; b=g.bounds; c=((b[0]+b[2])/2,(b[1]+b[3])/2); r=math.hypot(b[2]-b[0],b[3]-b[1])/2+6; q=np.array(K.query_ball_point(c,r),int); cand=[]
        if len(q):
            import shapely; pp=shapely.points(pts[q]); d=shapely.distance(g if g.geom_type=='LineString' else g.boundary,pp); ins=shapely.contains(g,pp) if g.geom_type!='LineString' else np.zeros(len(q),bool)
            for t in np.unique(own[q]):
                m=own[q]==t; ok=m&(d<3.6)&(d>0.3)&~ins; nin=int((m&ins).sum()); n=int(ok.sum())
                if n<4: continue
                ii=idx[q][ok]; tt=T[t]; cand.append(dict(t=int(t),n=n,nin=nin,d=float(np.median(d[ok])),y=float(np.median(tt['Y'][ii])),ty=int(np.bincount(tt['t'][ii]).argmax()),lo=int(ii.min()),hi=int(ii.max()),name=tt['n'],c=tt['c'],v=tt['v']))
        L=g.length if g.geom_type=='LineString' else g.length/2; p['L']=L; p['cand']=cand
        good=[a for a in cand if a['n']*2>=min(0.35*L,40) and a['nin']<0.3*a['n']]
        p['good']=good; ty={a['ty'] for a in good}; kind='none' if not good else 'tunnel' if ty<={5,0} else 'open' if 5 not in ty else 'mixed'; p['kind']=kind; k=p['k']; cnt[(kind, 'ug' if (k.get('tunnel') in('yes','covered') or k.get('location')=='underground' or (k.get('layer') or '0').startswith('-') or (k.get('level') or '0').startswith('-')) else '-')]+=1
    print(cnt); pickle.dump((P,T),open(ME+'work/st1.pkl','wb'))
    no=[p for p in P if p['kind']=='none']; print('none examples:'); 
    for p in no[:400:14]: print(p['id'],p['g'].geom_type,round(p['L']),{a:b for a,b in p['k'].items() if a in('railway','public_transport','layer','level','name','ref','tunnel','highway','tram','bus')},[ (a['name'],a['n'],round(a['d'],1),a['nin']) for a in p['cand']][:3])
