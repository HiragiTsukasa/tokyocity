# mkterr.py regs.json touch.jsonl out.js: which regions are terraces (they meet a walking surface at its height, or one that does), cut by the decks and stairs of the game
import sys,json,math
from shapely.geometry import Polygon,LineString,box
from shapely.ops import unary_union
from shapely.strtree import STRtree
R=json.load(open(sys.argv[1]));T={}
for l in open(sys.argv[2]):
    o=json.loads(l);T[o['t'],o['id']]=o
R=[r for r in R if (r['t'],r['id']) in T];P=[Polygon(list(zip(r['ring'][::2],r['ring'][1::2]))).buffer(0) for r in R]
def hy(r,x,z):
    u=max(0,min(r['nx']-1.001,(x-r['gx'])/6));v=max(0,min(r['nz']-1.001,(z-r['gz'])/6));i=int(u);j=int(v);a=u-i;b=v-j;k=j*r['nx']+i;h=r['h'];n=r['nx'];return((h[k]*(1-a)+h[k+1]*a)*(1-b)+(h[k+n]*(1-a)+h[k+n+1]*a)*b)/100
ok=[]
for r in R:
    t=T[r['t'],r['id']];ok.append(r['area']>=110 and (t.get('fo',0)>=4 or t['st']>=2))
why=['deck' if o else '' for o in ok]
tr=STRtree(P);ch=True
while ch:
    ch=False
    for i,r in enumerate(R):
        if ok[i]:continue
        for j in tr.query(P[i].buffer(3)):
            j=int(j)
            if not ok[j]:continue
            c=[p for p in r['rim'] if P[j].distance(__import__('shapely').Point(p[0],p[1]))<3 and abs(hy(R[j],p[0],p[1])-p[2])<.5]
            if len(c)>=5 and r['area']>=110:ok[i]=True;why[i]='next';ch=True;break
json.dump([str(r['t'])+'/'+str(r['id']) for i,r in enumerate(R) if ok[i]],open('../out/ok2.json','w'))
out=[];A=0;rows=[]
def corners(p,r):  # dm deltas
    c=list(p.exterior.coords)[:-1];o=[];x=z=0
    for a,b in c:
        u=round((a-r['gx'])*10);v=round((b-r['gz'])*10)
        if o and u==x and v==z:continue
        o+=[u-x,v-z];x,z=u,v
    return o
for i,r in enumerate(R):
    if not ok[i]:continue
    cut=[]
    for a in T[r['t'],r['id']].get('cut',[]):
        L=LineString([(a[0],a[1]),(a[2],a[3])]);dx,dz=a[2]-a[0],a[3]-a[1];l=math.hypot(dx,dz) or 1;nx,nz=dz/l,-dx/l;m=.1 if a[6]=='s' else -.3
        e=.06;q=Polygon([(a[0]-dx/l*e+nx*(a[4]+m),a[1]-dz/l*e+nz*(a[4]+m)),(a[2]+dx/l*e+nx*(a[4]+m),a[3]+dz/l*e+nz*(a[4]+m)),(a[2]+dx/l*e-nx*(a[5]+m),a[3]+dz/l*e-nz*(a[5]+m)),(a[0]-dx/l*e-nx*(a[5]+m),a[1]-dz/l*e-nz*(a[5]+m))])
        if q.is_valid:cut.append(q)
    p=P[i]
    for h in r['holes']:p=p.difference(Polygon(list(zip(h[::2],h[1::2]))).buffer(0))
    if cut:p=p.difference(unary_union(cut).buffer(.05))
    p=p.buffer(-.15).buffer(.15).simplify(.2)
    for g in (p.geoms if hasattr(p,'geoms') else [p]):
        if g.area<30:continue
        # an outline with holes is cut open along lines through them
        S=[g];done=[]
        while S:
            g=S.pop()
            if g.geom_type!='Polygon':S+=list(getattr(g,'geoms',[]));continue
            if g.area<8:continue
            hs=[h for h in g.interiors if Polygon(h).area>1.5]
            if not hs:done.append(Polygon(g.exterior));continue
            c=Polygon(hs[0]).centroid;b=g.bounds;S+=[g.intersection(box(b[0]-1,b[1]-1,c.x,b[3]+1)),g.intersection(box(c.x,b[1]-1,b[2]+1,b[3]+1))]
        for g in done:
            x0,z0,x1,z1=g.bounds;i0=max(0,int((x0-r['gx'])//6));j0=max(0,int((z0-r['gz'])//6));i1=min(r['nx']-1,int((x1-r['gx'])//6)+1);j1=min(r['nz']-1,int((z1-r['gz'])//6)+1)
            if i1-i0<1 or j1-j0<1:continue
            sub=dict(gx=r['gx']+6*i0,gz=r['gz']+6*j0);H=[r['h'][j*r['nx']+k] for j in range(j0,j1+1) for k in range(i0,i1+1)];D=[];s=0
            for v in H:D.append(v-s);s=v
            rows.append([sub['gx'],sub['gz'],i1-i0+1,j1-j0+1,D,corners(g,sub)]);A+=g.area
    out.append((r['area'],r['x'],r['z'],r['up'],why[i]))
rows.sort(key=lambda r:(r[0],r[1]))
fmt=lambda v:str(int(v)) if v==int(v) else str(v)
open(sys.argv[3],'w').write("""// Terraces measured from the laser survey (© 東京都デジタルツイン実現プロジェクト, point cloud of 東京都): made by .github/dev-tools/structures/levels/terraces/, not by hand.
// [corner x, z of the grid of heights (6 m squares), columns, rows, [heights in cm, each as the difference from the one before], [outline in dm from the corner, likewise]]
export const TERRACES = [
"""+''.join('  ['+','.join('['+','.join(map(fmt,v))+']' if isinstance(v,list) else fmt(v) for v in r)+'],\n' for r in rows)+'];\n')
print(len(R),'regions, terraces',len(out),'pieces',len(rows),'m2',round(A))
for o in sorted(out,reverse=True)[:int(sys.argv[4]) if len(sys.argv)>4 else 40]:print('  ',*o)
