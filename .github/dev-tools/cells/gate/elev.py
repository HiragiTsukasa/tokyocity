import json,sys
for p in sys.argv[3:]:
    a,b=(json.load(open(f'{d}/{p}.json')) for d in sys.argv[1:3])
    for k in a['pos']:
        if k in b['pos'] and a['pos'][k]!=b['pos'][k]:
            x,y=a['pos'][k],b['pos'][k]
            if len(x)!=len(y): print(p,k,'length',len(x),len(y)); continue
            d=[(abs(u-v),i) for i,(u,v) in enumerate(zip(x,y))]; m=max(d); n=sum(v>1e-4 for v,_ in d); print(p,k,'verts',len(x)//3,'values differing',n,'max',m[0],'axis','xyz'[m[1]%3],'at',x[m[1]//3*3:m[1]//3*3+3])
