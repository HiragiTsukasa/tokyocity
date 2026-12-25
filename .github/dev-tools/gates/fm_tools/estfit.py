import json, glob, math, sys, re
O='/tmp/claude-0/s/543019230490/scratchpad/fm/out/'
P=sys.argv[1].split(',') if len(sys.argv)>1 else [re.search('est_base_(.*).json',f).group(1) for f in glob.glob(O+'est_base_*.json')]
G=re.compile(r'official_residence|park|garden|wood|forest|cemetery|flowerbed|recreation|village|zoo|theme|playground|meadow|grass|shrub|scrub')
def med(v): v=sorted(v); return v[len(v)//2] if v else float('nan')
tot=[]
for p in sorted(P):
    D=json.load(open(O+f'est_base_{p}.json')); T=[d for d in D if d['rh'] and d['rh']>1.5 and d['a']>=45 and 'bu' in d]
    if len(T)<8: continue
    for d in T: d['p']=p
    tot+=T
    print('%-12s n %4d real median %5.1f guess median %5.1f | log err median %.2f bias %+.2f | >2x too high %4.1f%% >2x too low %4.1f%% | built %.2f near %d' % (p,len(T),med([d['rh'] for d in T]),med([d['h'] for d in T]),med([abs(math.log(d['h']/d['rh'])) for d in T]),med([math.log(d['h']/d['rh']) for d in T]),100*sum(d['h']>2*d['rh'] for d in T)/len(T),100*sum(d['h']*2<d['rh'] for d in T)/len(T),med([d['bu'] for d in T]),med([len(d['near']) for d in T])))
print('all',len(tot))
# by built share and green
for lo,hi in((0,.08),(.08,.15),(.15,.22),(.22,.3),(.3,.4),(.4,.5),(.5,.8)):
    T=[d for d in tot if lo<=d['bu']<hi]
    if T: print('built %.2f-%.2f n %4d real median %5.1f p80 %5.1f guess %5.1f'%(lo,hi,len(T),med([d['rh'] for d in T]),sorted(d['rh'] for d in T)[int(len(T)*.8)],med([d['h'] for d in T])))
for nm,F in(('green',lambda d:any(G.search(k) for k in d['land'])),('poi<15',lambda d:d['poi'] is not None and d['poi']<15 and d['wn'] in('shinto','buddhist')),('poi 15-30',lambda d:d['poi'] is not None and 15<=d['poi']<30 and d['wn'] in('shinto','buddhist')),('poi 30-50',lambda d:d['poi'] is not None and 30<=d['poi']<50 and d['wn'] in('shinto','buddhist')),('none',lambda d:d['poi'] is None and not any(G.search(k) for k in d['land']))):
    T=[d for d in tot if F(d)]
    if T: print('%-10s n %4d real median %5.1f p20 %5.1f p80 %5.1f guess %5.1f area %d'%(nm,len(T),med([d['rh'] for d in T]),sorted(d['rh'] for d in T)[int(len(T)*.2)],sorted(d['rh'] for d in T)[int(len(T)*.8)],med([d['h'] for d in T]),med([d['a'] for d in T])))
