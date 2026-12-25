# xcmp.py <tagA> <tagB>: histogram of track - way at every crossing where the way is not a lifted bridge, and what moved
import json,glob,sys
def load(t):
    X=[]
    for f in sorted(glob.glob(f'../out/xing_{t}_*of*.json')) or [f'../out/xing_{t}.json']: X+=json.load(open(f))
    return X
A,B=[load(t) for t in sys.argv[1:3]]
S=lambda e:e['cls'] not in('path',)
edges=[-99,-6,-4,-2.6,-1.5,-1,-.35,.35,.7,1,1.5,2,2.6,3,3.5,3.8,4.0,4.2,4.5,5,6,8,99]
for nm,f in (('streets',lambda e:S(e) and not e['up']),('paths',lambda e:not S(e) and not e['up'])):
    print(nm,len([e for e in A if f(e)]),len([e for e in B if f(e)]))
    for a,b in zip(edges,edges[1:]):
        n=[len([e for e in L if f(e) and a<=e['d']<b]) for L in (A,B)]
        nd=[len([e for e in L if f(e) and a<=e['d']<b and e['di']>=0]) for L in (A,B)]
        print(f'  {a:6}..{b:<6}',str(n[0]).rjust(5),str(n[1]).rjust(5),'  of these on a mapped bridge',nd)
KA={(e['nm'],e['x'],e['z'],e['di'],e['sub']):e for e in A}
mv=[(e['track']-KA[k]['track'],e['way']-KA[k]['way'],KA[k]['d'],e) for e in B for k in [(e['nm'],e['x'],e['z'],e['di'],e['sub'])] if k in KA]
print('matched',len(mv),'track moved > 0.1:',len([1 for m in mv if abs(m[0])>.1]),'way moved > 0.1:',len([1 for m in mv if abs(m[1])>.1]))
if len(sys.argv)>3:
    lo,hi=float(sys.argv[3]),float(sys.argv[4]); seen=set()
    for m in sorted(mv,key=lambda m:m[3]['nm']):
        e=m[3]
        if not(S(e) and not e['up'] and lo<=e['d']<hi): continue
        k=(e['nm'],round(e['x']/12),round(e['z']/12))
        if k in seen: continue
        seen.add(k)
        print(e['nm'],e['x'],e['z'],e['cls'],e['name'],'way',e['way'],'(%+.2f)'%m[1],'track',e['track'],'(%+.2f)'%m[0],'d %.2f -> %.2f'%(m[2],e['d']),'di',e['di'],'tb',int(e['tb']),'wb',int(e['wb']),'th',e['th'])
