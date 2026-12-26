import json,sys,math
A,B=sys.argv[1],sys.argv[2]; bad=0; tc=tv=ts=0
for p in sys.argv[3:]:
    try: a,b=json.load(open(f'{A}/{p}.json')),json.load(open(f'{B}/{p}.json'))
    except Exception as e: print(p,'MISSING',e); bad+=1; continue
    dc=[k for k in set(a['cells'])|set(b['cells']) if a['cells'].get(k)!=b['cells'].get(k)]
    r=[]
    for k in ('terrainY','floorY','groundY','collide','misc'):
        d=[abs(x-y) if x is not None and y is not None else (0 if x==y else math.inf) for x,y in zip(a[k],b[k])]; r.append(f"{k} {sum(v>1e-9 for v in d)}/{len(d)} max {max(d):.3g}"); ts+=len(d); bad+=any(v>1e-9 for v in d)
    bad+=len(dc)>0; tc+=len(a['cells']); tv+=a['n']
    print(p,'cells',len(a['cells']),len(b['cells']),'differ',len(dc),'|',' '.join(r),'| town',a['town']==b['town'],'inst',a['inst'],b['inst'],'err',len(a['errors']),len(b['errors']),len(b['warns']))
    for k in dc[:3]:
        x,y=a['cells'].get(k),b['cells'].get(k); print('   ',k,[f for f in (x or y) if not x or not y or x[f]!=y[f]], x and y and {m:[f for f in x['m'].get(m,{}) if x['m'][m][f]!=y['m'].get(m,{}).get(f)] for m in x['m'] if x['m'][m]!=y['m'].get(m)})
print('TOTAL places',len(sys.argv)-3,'cells',tc,'mesh values',tv,'samples',ts,'BAD',bad)
