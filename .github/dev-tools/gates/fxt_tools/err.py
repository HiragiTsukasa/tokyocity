# err.py tag…: error of the drawn level of the tracks at the crossings of streets against the measured one (needs real.py run before)
import json,sys
q=lambda A,p:A[min(len(A)-1,int(p*len(A)))]
for t in sys.argv[1:]:
    X=[e for e in json.load(open(f'../out/xreal_{t}.json')) if e['cls'] not in('path','service') and e['real'] is not None]
    for nm,L in (('all',X),('map: bridge',[e for e in X if e['tb'] and not e['wb']]),('map: both on the ground',[e for e in X if not e['tb'] and not e['wb']]),('map: street on a bridge',[e for e in X if e['wb']])):
        er=sorted(e['track']-e['real'] for e in L); ab=sorted(abs(v) for v in er)
        print(t,nm.ljust(26),str(len(L)).rjust(5),'track - measured p5/25/50/75/95: %.2f %.2f %.2f %.2f %.2f'%tuple(q(er,p) for p in(.05,.25,.5,.75,.95)),'| abs mean %.2f'%(sum(ab)/len(ab)),'| >1 m too high',len([v for v in er if v>1]),'>2:',len([v for v in er if v>2]))
X=[e for e in json.load(open(f'../out/xreal_{sys.argv[-1]}.json')) if e['real'] is not None and e['cls'] not in('path',) and e['track']-e['real']>1.2]
seen=set()
for e in sorted(X,key=lambda e:e['real']-e['track']):
    k=(round(e['x']/30),round(e['z']/30))
    if k in seen: continue
    seen.add(k); print(e['nm'],e['x'],e['z'],e['cls'],e['name'],'way',e['way'],'track',e['track'],'measured',e['real'],'tb',int(e['tb']),'wb',int(e['wb']),'di',e['di'])
