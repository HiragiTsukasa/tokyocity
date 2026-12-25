# outlines of platforms made simple: no doubles, no spikes without width, no line that crosses itself; marks of the edges and levels stay with their pieces
import numpy as np, shapely
from shapely.geometry import Polygon,LinearRing,Point
from shapely.ops import polygonize
def off(p,a,b): # distance of p from the piece a-b
    d=b-a; l=(d*d).sum(); t=0.0 if l<1e-12 else min(1.0,max(0.0,((p-a)*d).sum()/l)); return float(np.hypot(*(p-a-d*t)))
def slim(p,e,near=0.06): # p points (x, z, level), e[i] mark of the piece i -> i+1
    p=[np.asarray(v,float) for v in p]; e=list(e); n=0; go=True
    while go and len(p)>3:
        go=False
        for i in range(len(p)):
            m=len(p); u,v,w=p[i-1],p[i],p[(i+1)%m]
            if np.hypot(*(w-v)[:2])<near: # double: the shorter piece goes
                k=(i+1)%m; e[i]=e[k]; del p[k],e[k]; n+=1; go=True; break
            a,b=v-u,w-v
            if (a[:2]*b[:2]).sum()<-0.9*np.hypot(*a[:2])*np.hypot(*b[:2]):
                if off(w[:2],u[:2],v[:2])<near: del p[i],e[i]; n+=1; go=True; break          # u -> v goes on as u -> w with its mark
                if off(u[:2],v[:2],w[:2])<near: e[i-1]=e[i]; del p[i],e[i]; n+=1; go=True; break
    return p,e,n
def nicks(p,e): # a notch or tooth narrower than 0.6 m that begins and ends at the same edge: straight across
    p=[np.asarray(v,float) for v in p]; e=list(e); n=0; go=True
    while go and len(p)>5:
        go=False; m=len(p)
        for i in range(m):
            for s in (5,4,3,2):
                k=[(i+j)%m for j in range(s+1)]; q=np.array([p[j][:2] for j in k]); d=np.hypot(*(q[-1]-q[0])); per=np.hypot(*np.diff(q,axis=0).T).sum(); x,z=q.T; a=abs((x*np.roll(z,-1)).sum()-(z*np.roll(x,-1)).sum())/2
                if d<0.6 and 2*d+0.8<per<12 and a<0.5:
                    e[i]=max(e[j] for j in k[:-1]); [p.__setitem__(j,None) for j in k[1:-1]]; e=[v for v,u in zip(e,p) if u is not None]; p=[u for u in p if u is not None]; n+=1; go=True; break
            if go: break
    return p,e,n
def turns(q,r): # how often the ring r goes round the point q
    a=r-q; t=np.arctan2(a[:,1],a[:,0]); d=np.diff(np.concatenate([t,t[:1]])); d=(d+np.pi)%(2*np.pi)-np.pi; return int(round(d.sum()/(2*np.pi)))
def faces(p):
    r=np.array([v[:2] for v in p]); F=[f for f in polygonize(shapely.unary_union(LinearRing(r))) if f.area>1e-4 and turns(np.array(f.representative_point().coords[0]),r)!=0]; return shapely.union_all(F) if F else None
def clean(R,small=0.4,minus=None):
    """R: list of dict(p=[[x,z,level]..], e=[mark..], hole). Returns the list made simple and what was done; minus = area to be cut off"""
    done=dict(slim=0,cross=0); Q=[]
    for r in R:
        p,e,n=slim(r['p'],r['e']); done['slim']+=n
        p,e,n=nicks(p,e); done['slim']+=n
        if len(p)>=3: Q.append(dict(r,p=p,e=e))
    ok=all(Polygon([v[:2] for v in r['p']]).is_valid for r in Q)
    if ok:
        O=[Polygon([v[:2] for v in r['p']]) for r in Q if not r['hole']]; H=[Polygon([v[:2] for v in r['p']]) for r in Q if r['hole']]
        ok=all(any(o.contains(h) for o in O) for h in H) and all(O[i].intersection(O[j]).area<0.01 for i in range(len(O)) for j in range(i)) and all(h.area>small for h in H) and all(o.area>2 for o in O)
    if ok and minus is None: return [dict(r,p=[[round(float(c),3) for c in v] for v in r['p']],e=[int(k) for k in r['e']]) for r in Q],done
    done['cross']=1; O=[f for f in (faces(r['p']) for r in Q if not r['hole']) if f is not None]; H=[f for f in (faces(r['p']) for r in Q if r['hole']) if f is not None]
    g=shapely.union_all(O)
    if H: g=g.difference(shapely.union_all(H))
    if minus is not None: g=g.difference(minus)
    g=g.buffer(0); G=[q for q in (g.geoms if g.geom_type in('MultiPolygon','GeometryCollection') else [g]) if q.geom_type=='Polygon']; G=[q for q in G if q.area>2 or q is max(G,key=lambda z:z.area)]
    if minus is not None: G=[q for q in G if q.area>0.05*max(z.area for z in G)] # no crumbs behind the cut
    A=np.array([v for r in Q for v in r['p']]); B=np.array([v for r in Q for v in r['p'][1:]+r['p'][:1]]); E=np.array([k for r in Q for k in r['e']]); D=(B-A)[:,:2]; LL=(D**2).sum(1)+1e-12
    def on(x): # the piece of the old outlines under a place: distance to each
        t=np.clip(((x-A[:,:2])*D).sum(1)/LL,0,1); return np.hypot(*(x-A[:,:2]-D*t[:,None]).T),t
    out=[]
    for q in G:
        for c,hole in [(q.exterior,0)]+[(h,1) for h in q.interiors]:
            c=np.array(c.coords)[:-1]
            if len(c)<3 or abs(Polygon(c).area)<small: continue
            p=[]; e=[]
            for i in range(len(c)):
                d,t=on(c[i]); k=int(d.argmin()); near=np.nonzero(d<d[k]+0.02)[0]; p.append([c[i][0],c[i][1],float(np.mean([A[j,2]+(B[j,2]-A[j,2])*t[j] for j in near]))])
                m=(c[i]+c[(i+1)%len(c)])/2; w=c[(i+1)%len(c)]-c[i]; d,t=on(m); par=np.abs((D*w).sum(1))>0.99*np.sqrt(LL)*np.hypot(*w); z=np.nonzero((d<0.03)&par)[0]; z=[j for j in z if E[j]>=0] or list(z); e.append(int(E[z[0]]) if len(z) else -1)
            p,e,n=slim(p,e); done['slim']+=n
            if len(p)>=3: out.append(dict(p=[[round(float(v),3) for v in a] for a in p],e=[int(k) for k in e],hole=hole))
    return out,done
if __name__=='__main__': # try it on the finished file: how much changes?
    import json,sys,collections
    L=json.load(open(sys.argv[1])); st=collections.Counter(); worst=[]
    area=lambda R:sum((-1 if r['hole'] else 1)*abs(Polygon([v[:2] for v in r['p']]).area) for r in R); edge=lambda R:sum(np.hypot(r['p'][i][0]-r['p'][(i+1)%len(r['p'])][0],r['p'][i][1]-r['p'][(i+1)%len(r['p'])][1]) for r in R for i in range(len(r['p'])) if r['e'][i]>=0)
    for o in L:
        N,d=clean(o['R']); st['rings before']+=len(o['R']); st['rings after']+=len(N); st['points before']+=sum(len(r['p']) for r in o['R']); st['points after']+=sum(len(r['p']) for r in N); st['touched']+=d['slim']>0; st['crossing']+=d['cross']; st['still not simple']+=sum(not Polygon([v[:2] for v in r['p']]).is_valid for r in N)
        a,b,c,e=area(o['R']),area(N),edge(o['R']),edge(N)
        if abs(a-b)>1.5 or abs(c-e)>1.5: worst.append((round(b-a,1),round(e-c,1),o['name'],o['ref'],o['id'],len(o['R']),len(N)))
    print(dict(st)); print(len(worst),'changed by more than 1.5 m2 or 1.5 m of edge'); [print('  ',w) for w in sorted(worst,key=lambda w:-abs(w[0])-abs(w[1]))[:30]]
