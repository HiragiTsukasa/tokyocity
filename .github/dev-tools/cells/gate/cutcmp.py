import json,sys,os
A,B,*P=sys.argv[1:]
tot=0;bad=0
def near(a,b,e):
    if a is None or b is None: return a is b
    if isinstance(a,list): return len(a)==len(b) and all(near(x,y,e) for x,y in zip(a,b))
    if isinstance(a,(int,float)): return abs(a-b)<=e
    return a==b
for p in P or sorted(f[:-5] for f in os.listdir(B)):
    try: a=json.load(open(f'{A}/{p}.json'));b=json.load(open(f'{B}/{p}.json'))
    except Exception as x: print(p,x);continue
    ta,tb=a['tiles'],b['tiles']; k=set(ta)&set(tb); n=0;miss=[];d={};pp=0;kinds={}
    for t in sorted(k):
        x,y=ta[t]['cut'],tb[t]['cut']
        if ta[t]['n']!=tb[t]['n']: miss.append((t,'other edition'));continue
        for i in sorted(set(x)|set(y),key=int):
            n+=1
            if (i in x)!=(i in y): miss.append((t,i,'only '+('old' if i in x else 'new'),(x.get(i) or y.get(i))['kind']));continue
            u,v=x[i],y[i]; pp+=len(v['posts'] or [])//2; kinds[v['kind']]=kinds.get(v['kind'],0)+1
            w=[f for f in u if not near(u[f],v[f],0 if f in('kind','lim','nc','cells','bed') else 0.021)]
            if w: d.setdefault(','.join(w),[]).append((t,i,{f:(u[f],v[f]) for f in w if not isinstance(u[f],list) or len(u[f])<4}))
    print(p,'tiles',len(k),'of',len(ta),len(tb),'openings',n,kinds,'posts',pp,'missing',miss[:6],'different',{f:len(v) for f,v in d.items()})
    for f,v in d.items():
        for z in v[:3]: print('    ',f[:60],str(z)[:260])
