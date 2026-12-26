import json,sys,collections
S=collections.Counter();spots={}
for l in open(sys.argv[1]):
    r=json.loads(l)
    for k,v in (r.get('T') or {}).items():
        S[k]+=v
        if k.endswith('FAIL'): S['FAILS']+=v
        elif not (' ok' in k or 'shaft' in k or 'jump' in k or 'up and' in k or 'feet' in k or 'start' in k or 'loaded' in k): S['WALKS']+=v
    if r.get('err'): print('ERR',r['id'],r['err'])
    for b in r.get('bad') or []:
        if b.startswith('jump'): continue
        w=b.split(' ');i=w.index('y');key=(r['id'],round(float(w[i-2])/2),round(float(w[i-1])/2))
        s=spots.setdefault(key,[0,b,r['name']]);s[0]+=1
print(dict(S)); 
for k,v in sorted(spots.items()): print(k[0],v[0],v[1])
