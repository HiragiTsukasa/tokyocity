import json,sys,math
X=json.load(open(f'../out/xreal_{sys.argv[1]}.json'))
S=[e for e in X if e['real'] is not None]
A=[e for e in S if e['tb'] and not e['wb'] and e['d']>2]
B=[e for e in S if not e['tb'] and not e['wb'] and abs(e['d'])<0.35]
R=[]
for b in B:
    m=0; best=None
    for a in A:
        if a['nm']!=b['nm']: continue
        d=math.hypot(a['x']-b['x'],a['z']-b['z'])
        if d>110: continue
        need=a['way']+(2.8 if a['cls']=='path' else 4.1)
        s=(need-b['way'])/max(1,d-4)
        if s>m: m=s; best=(a,d)
    if best: R.append((m,b,best))
for cls in('path','street'):
    L=[r for r in R if (r[1]['cls']=='path')==(cls=='path')]
    print(cls,len(L))
    for lo,hi in((0,.02),(.02,.04),(.04,.06),(.06,.08),(.08,.1),(.1,.15),(.15,.2),(.2,.3),(.3,.5),(.5,9)):
        q=[r for r in L if lo<=r[0]<hi]; print('  slope needed %.2f..%.2f'%(lo,hi),len(q),'at grade in truth',len([r for r in q if abs(r[1]['real']-r[1]['way'])<1]),'track above',len([r for r in q if r[1]['real']-r[1]['way']>2.5]))
for r in sorted(R,key=lambda r:-r[0]):
    if r[0]>.1 and abs(r[1]['real']-r[1]['way'])<1: print('%.2f'%r[0],r[1]['nm'],r[1]['x'],r[1]['z'],r[1]['cls'],r[1]['name'],'way',r[1]['way'],'| A',r[2][0]['x'],r[2][0]['z'],r[2][0]['cls'],r[2][0]['name'],'way',r[2][0]['way'],'real',r[2][0]['real'],'dist %.0f'%r[2][1])
