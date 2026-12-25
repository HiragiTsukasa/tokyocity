# fcmp.py base.json new.json: fence points of base without a fence of new within 1.2 m, and how far they are from the nearest way (edge)
import json,sys,math
R=float(sys.argv[3]); U=range(-int(R//2)-1,int(R//2)+2)
A,B=[json.load(open(f)) for f in sys.argv[1:3]]
def grid(P,c=2):
    g={}
    for x,z in P: g.setdefault((int(x//c),int(z//c)),[]).append((x,z))
    return g
for nm in A:
    g=grid(B[nm]['a']); miss=[]
    for x,z in A[nm]['a']:
        i,j=int(x//2),int(z//2)
        if not any(math.hypot(a-x,b-z)<R for u in U for v in U for a,b in g.get((i+u,j+v),[])): miss.append((x,z))
    segs=[]
    for w in A[nm]['ways']+B[nm]['ways']:
        h=w[0];p=w[1:]
        for i in range(0,len(p)-3,2): segs.append((p[i],p[i+1],p[i+2],p[i+3],h))
    far=[]
    for x,z in miss:
        d=1e9
        for x0,z0,x1,z1,h in segs:
            if min(x0,x1)-30>x or max(x0,x1)+30<x or min(z0,z1)-30>z or max(z0,z1)+30<z: continue
            l=(x1-x0)**2+(z1-z0)**2 or 1; t=max(0,min(1,((x-x0)*(x1-x0)+(z-z0)*(z1-z0))/l)); d=min(d,math.hypot(x0+(x1-x0)*t-x,z0+(z1-z0)*t-z)-h)
        if d>3: far.append((round(d,1) if d<1e8 else 99,x,z))
    print(nm,'base points',len(A[nm]['a']),'new',len(B[nm]['a']),'gone',len(miss),'of these further than 3 m from any way',len(far),far[:6])
