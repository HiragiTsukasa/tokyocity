import re,json,collections,sys
R=collections.defaultdict(list); v=None
g=lambda T,k,i:T.get(k,[0,0,0])[i]
for l in open(sys.argv[1]):
    if l.startswith('=='): v=l.split()[1]; continue
    m=re.match(r'(\S+) (\{.*)',l)
    if m:
        d=json.loads(m[2]); T=d['T']; R[m[1],v].append((g(T,'update',1),g(T,'update',2),g(T,'_look',1),g(T,'_refreshWalls',1),g(T,'_ways',1),g(T,'_frame',1),g(T,'_decide',1)))
for k in sorted(R): print(k,*[ [n]+[x[i] for x in R[k]] for i,n in enumerate(('update','max','look','walls','ways','frame','dec'))])
