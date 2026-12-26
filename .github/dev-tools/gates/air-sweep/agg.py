# python3 -I agg.py [sweep.ndjson] -> tables, plates.json, res/kinds.json
import os,json,sys,collections,math
A=os.path.dirname(os.path.abspath(__file__))+'/'
f=sys.argv[1] if len(sys.argv)>1 else A+'res/sweep.ndjson'
R=[json.loads(l) for l in open(f)]
kinds=collections.OrderedDict()
def add(kind,key,r,size,h,x,z,obj,extra=None):
    K=kinds.setdefault(kind,dict(items={},places=set()))
    K['places'].add(r['place'])
    d=math.hypot(x-r['x'],z-r['z'])
    o=K['items'].get(key)
    if o is None or size>o['size'] or (size==o['size'] and d<o['d']): K['items'][key]=dict(size=size,h=h,x=x,z=z,obj=obj,place=r['name'],pid=r['place'],lat=r['lat'],lon=r['lon'],d=round(d),extra=extra)
ROW={'real2':'plate: real model opened as a whole','real3':'plate: part of a real model cut along a street or tracks','real4':'plate: part of a real model a street passes through','real1':'plate: underside of an uncut real model','real0':'plate: underside of an uncut real model','elevated':'plate: deck, viaduct or bridge drawn by the game','gen':'plate: generated building','landmark':'plate: landmark bridge','liner':'plate: lining of an opened model'}
plates=[]
for r in R:
    by=collections.defaultdict(list)
    for p in r['plates']:
        n=p['own']+p['oth']; per=2*(p['box'][0]+p['box'][1])
        if n==0: c='nobody'
        elif p['own']==0 and p['far']>15 and p['oth']<0.12*per+2: c='touch'
        elif p['far']>25 and n<0.1*per+2: c='weak'
        elif p['by']=='real2': c='leans'
        else: continue
        p['c']=c; k=p['id'] if p['by'].startswith('real') or p['by']=='gen' else 'el%d,%d'%(round(p['x']/15),round(p['z']/15)); by[(p['by'],k)].append(p)
    lst=[]
    for (b,k),ps in by.items():
        ps.sort(key=lambda p:-p['m2']); m=sum(p['m2'] for p in ps); q=ps[0]; c=min((p['c'] for p in ps),key=['nobody','touch','weak','leans'].index)
        cc=[p for p in ps if p['c'] in('nobody','touch','weak')]
        lst.append(dict(rule=b,id=k,m2=m,h=q['h'][1],hmin=min(p['h'][0] for p in ps),hmax=max(p['h'][2] for p in ps),thick=q['th'],x=q['x'],z=q['z'],box=q['box'],carried=c,edge=any(p['cut'] for p in ps)))
        if c=='leans': continue
        m=sum(p['m2'] for p in cc); q=cc[0]
        if m<6: continue
        add(ROW[b]+(' — nobody carries it' if c!='weak' else ' — hardly carried'),k,r,m,q['h'][1],q['x'],q['z'],b+' '+k,dict(c=c,th=q['th'],box=q['box'],h=q['h']))
    lst.sort(key=lambda p:-p['m2'])
    real=[p for p in lst if p['carried']!='leans' and p['rule']!='elevated' and p['m2']>=6]
    el=[p for p in lst if p['carried']!='leans' and p['rule']=='elevated' and p['m2']>=20]
    whole=[p for p in lst if p['rule']=='real2']
    if real or whole: plates.append(dict(id=r['place'],name=r['name'],kind=r['kind'],lat=r['lat'],lon=r['lon'],x=r['x'],z=r['z'],nobody_m2=sum(p['m2'] for p in real),height=real[0]['h'] if real else None,opened_whole_m2=sum(p['m2'] for p in whole),plates=real,opened_whole=whole,decks_m2=sum(p['m2'] for p in el)))
    for w in r['floating']:
        if w['max']>=0.8 and w['fl']>=4: add('floating: '+('real' if w['by'].startswith('real') else 'generated')+' building whose walls end above the ground',w['id'],r,w['fl'],w['max'],w['x'],w['z'],w['by']+' '+w['id'],dict(share=round(w['fl']/w['n'],2),own=w['own']))
    for s in r['sunk']:
        add('sunk: '+('real' if s['by'].startswith('real') else 'generated')+' building with its roof '+('under' if s['top']<0.2 else 'less than 1.7 m above')+' the ground',s['id'],r,s['m2'],s['top'],s['x'],s['z'],s['by']+' '+s['id'],dict(own=s['own']))
    for b in r['block']:
        t='elevated track' if b['on']=='rail' and b['el'] else 'track on the ground' if b['on']=='rail' else 'service road' if b['cls']=='service' else 'elevated road' if b['el'] else 'public street'
        add('blocked: '+t+' runs into a closed '+('real' if b['by'].startswith('real') else 'generated')+' building'+(' (covered way of the map)' if b['cov'] else ''),b['id']+t,r,b['m'],b['clr'],b['x'],b['z'],b['by']+' '+b['id'],dict(cls=b['cls'],sub=b['sub'],layer=b['layer']))
    for b in r['low']:
        t='track' if b['on']=='rail' else 'street'
        add('low: underside of an opened model too low over a '+t,b['id']+t,r,b['m'],b['clr'],b['x'],b['z'],b['by']+' '+b['id'],dict(cls=b['cls'],el=b['el']))
    for k,v in r['props'].items():
        for q in v['at']: add('prop %s: %s'%(k,q[0]),'%s%d,%d'%(q[0],round(q[1]),round(q[2])),r,abs(q[3]),q[3],q[1],q[2],'props '+q[0])
    for k,v in r['traffic'].items():
        if k in('checked','err','ped-in-building'): continue
        for q in v['at']: add('traffic '+k,'%d,%d'%(round(q[1]/20),round(q[2]/20)),r,abs(q[3]),q[3],q[1],q[2],'traffic '+str(q[0]))
    for n,x,z in r['holes']['at']: add('hole: nothing drawn',(round(x/5),round(z/5)),r,n,0,x,z,'ground')
    for n,x,z in r['gap']['at']: add('gap: drawn ground and walking ground differ > 0.5 m',(round(x/10),round(z/10)),r,n,0,x,z,'ground')
    for n,x,z,h,w in r['steps']['at']:
        if n>=6: add('step: drop of the ground without a drawn wall'+(' beside a street (< 3 m)' if w<3 else ' away from streets'),(round(x/10),round(z/10)),r,n,h,x,z,'ground')
out={}
print(len(R),'places; settled',sum(r['full'] for r in R),'; stations',sum(r['kind']=='st' for r in R))
for k,K in sorted(kinds.items()):
    it=sorted(K['items'].values(),key=lambda o:-o['size']); st=sum(1 for p in K['places'] if not p.startswith(('lm:','pt:')))
    out[k]=dict(places=len(K['places']),stations=st,cases=len(it),total=round(sum(o['size'] for o in it)),worst=it[:60]); print('%-95s places %3d (stations %3d) cases %4d total %7d'%(k,len(K['places']),st,len(it),out[k]['total']))
    if len(sys.argv)>2:
        for o in it[:int(sys.argv[2])]: print('      ',o['size'],'h',o['h'],o['place'],(o['x'],o['z']),o['obj'],o['extra'])
json.dump(out,open(A+'res/kinds.json','w'),ensure_ascii=False,indent=0)
plates.sort(key=lambda p:-p['nobody_m2']); json.dump(plates,open(A+'plates.json','w'),ensure_ascii=False,indent=1)
print('plates.json: places',len(plates),'stations with a plate nobody carries',sum(1 for p in plates if p['kind']=='st' and p['nobody_m2']),'with any model opened whole',sum(1 for p in plates if p['kind']=='st' and p['opened_whole_m2']))
