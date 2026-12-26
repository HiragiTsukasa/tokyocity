import json,sys
T={};E=0;n=0;w=[]
for l in open(sys.argv[1]):
    d=json.loads(l); n+=1; E+=d['errs']
    for k,v in d.get('T',{}).items(): T[k]=T.get(k,0)+v
    f=sum(v for k,v in d.get('T',{}).items() if 'FAIL' in k)
    if f>3: w.append((f,d['id'],d['name']))
print(n,'places, page errors',E); 
for k in sorted(T): print('  ',k,T[k])
for x in sorted(w,reverse=True)[:20]: print(x)
