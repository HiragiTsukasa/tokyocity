import sys,json
for f in sys.argv[1:]:
    S={}
    for l in open(f):
        d=json.loads(l)
        if 'wh' not in d or not isinstance(d['wh'],dict): print(l[:200]); continue
        w=sum(sum(v) for v in d['wh'].values()); p=d['heap']+d['backing']; S[d['label']]=(p,w,p+w); 
    for k,v in S.items(): print(f[-12:],k,*[round(x) for x in v])
    for r in '12':
        q=[v for k,v in S.items() if k.startswith('travel '+r)]
        if q: print(f[-12:],'round',r,'mean',*[round(sum(x[i] for x in q)/len(q)) for i in range(3)])
