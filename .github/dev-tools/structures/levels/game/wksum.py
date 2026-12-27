import json,sys,collections
T=collections.Counter();E=[]
for f in sys.argv[1:]:
  for l in open(f):
    d=json.loads(l)
    for k,v in d['T'].items():
      if isinstance(v,(int,float)):T[k]+=v
    if d['errs']:print('ERR',d['name'],d['errs'])
    for e in d['ev']:
      if e[0] in('stuck','fall','climb','stops','no arrive','blocked','ends early','jump','on motorway','on rail'):E.append((d['name'],e))
print(dict(T))
for e in E:print(*e)
