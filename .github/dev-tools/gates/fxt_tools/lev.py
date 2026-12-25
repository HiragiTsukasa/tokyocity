# lev.py <tag>: crossings at grade with neither on a bridge that lie close to a raised crossing of a bridge: is the track there really at street level?
import json,sys,math
X=json.load(open(f'../out/xreal_{sys.argv[1]}.json'))
S=[e for e in X if e['real'] is not None]
A=[e for e in S if e['tb'] and not e['wb'] and e['d']>2]
B=[e for e in S if not e['tb'] and not e['wb'] and abs(e['d'])<0.35]
import collections
def near(b,r): return any(a['nm']==b['nm'] and math.hypot(a['x']-b['x'],a['z']-b['z'])<r for a in A)
for r0,r1 in((0,40),(40,70),(70,110),(110,200),(200,9999)):
    L=[b for b in B if near(b,r1) and not near(b,r0)] if r1<9999 else [b for b in B if not near(b,r0)]
    h=[b['real']-b['way'] for b in L]
    print(f'{r0}..{r1} m from a raised crossing:',len(L),'really at grade (<1 m)',len([v for v in h if abs(v)<1]),'track above by >3 m',len([v for v in h if v>3]),'streets only:',len([1 for b in L if b['cls']!='path']),len([1 for b in L if b['cls']!='path' and abs(b['real']-b['way'])<1]),len([1 for b in L if b['cls']!='path' and b['real']-b['way']>3]))
L=[b for b in B if near(b,110)]
seen=set()
for b in L:
    k=(round(b['x']/25),round(b['z']/25))
    if k in seen: continue
    seen.add(k); print(b['nm'],b['x'],b['z'],b['cls'],b['name'],'way',b['way'],'track',b['track'],'real',b['real'])
