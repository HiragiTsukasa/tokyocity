import json,sys
for f in sys.argv[2:]:
    a=[r for r in json.load(open('../out/roll_%s.json'%f)) if sys.argv[1] in ('all',r[4])]; left=list(a); cl=[]
    while left:
        q=[left.pop()]; c=[]
        while q:
            p=q.pop(); c.append(p); n=[r for r in left if abs(r[1]-p[1])<9 and abs(r[2]-p[2])<9]
            for r in n: left.remove(r)
            q+=n
        cl.append(c)
    cl.sort(key=lambda c:-len(c)); print(f,len(a),'m in',len(cl),'places')
    for c in cl[:9]: w=max(c); print('  ',len(c),'m max',w[0],'at',w[1:3],w[3],w[4])
