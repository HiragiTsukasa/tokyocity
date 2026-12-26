# python3 -I j07.py <sweep.ndjson> [ids.json] : the plates of the game's decks ('elevated') that nobody carries, by the rules of audit/air/agg.py
import json,sys,collections
ids=set(json.load(open(sys.argv[2]))) if len(sys.argv)>2 and not sys.argv[2].startswith('--') else None
cases=collections.Counter(); m2=collections.Counter(); places=collections.defaultdict(set); rows=0; worst=[]
for l in open(sys.argv[1]):
    r=json.loads(l)
    if ids is not None and r['place'] not in ids: continue
    rows+=1; by=collections.defaultdict(list)
    for p in r.get('plates',[]):
        n=p['own']+p['oth']; per=2*(p['box'][0]+p['box'][1])
        if n==0: c='nobody'
        elif p['own']==0 and p['far']>15 and p['oth']<0.12*per+2: c='touch'
        elif p['far']>25 and n<0.1*per+2: c='weak'
        elif p['by']=='real2': c='leans'
        else: continue
        p['c']=c; k=p['id'] if p['by'].startswith('real') or p['by']=='gen' else 'el%d,%d'%(round(p['x']/15),round(p['z']/15)); by[(p['by'],k)].append(p)
    for (b,k),ps in by.items():
        c=min((p['c'] for p in ps),key=['nobody','touch','weak','leans'].index)
        if c=='leans': continue
        cc=[p for p in ps if p['c'] in('nobody','touch','weak')]; m=sum(p['m2'] for p in cc)
        if m<6: continue
        kind=b+(' nobody' if c!='weak' else ' weak'); cases[kind]+=1; m2[kind]+=m; places[kind].add(r['place'])
        if b=='elevated': worst.append((round(m),r['place'],round(cc[0]['x']),round(cc[0]['z']),c))
print('rows',rows)
for k in sorted(cases): print(k,'cases',cases[k],'places',len(places[k]),'m2',round(m2[k]))
worst.sort(reverse=True); print('worst elevated',worst[:8])
if '--ids' in sys.argv: json.dump(sorted(places['elevated nobody']|places['elevated weak']),open('ids_j07.json','w'))
