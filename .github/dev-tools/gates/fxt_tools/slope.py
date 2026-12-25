# slope.py tag…: metres of track by steepness; the steepest places of the last tag that are not in the first
import json,glob,sys
def load(t):
    T={'total':0,'list':[]}
    for f in sorted(glob.glob(f'../out/slope_{t}_*of*.json')):
        d=json.load(open(f))
        for k,v in d.items():
            if k=='list': T['list']+=v
            else: T[k]=T.get(k,0)+v
    return T
A=[load(t) for t in sys.argv[1:]]
for k in ['total','0.03','0.05','0.08','0.12','0.2']: print(k.ljust(8),*[str(round(a.get(k,0))).rjust(9) for a in A])
old={(e[0],round(e[1]/20),round(e[2]/20)) for e in A[0]['list']}
P={}
for e in A[-1]['list']:
    k=(e[0],round(e[1]/40),round(e[2]/40)); 
    if (e[0],round(e[1]/20),round(e[2]/20)) in old: continue
    P.setdefault(k,[]).append(e)
for k,v in sorted(P.items(),key=lambda kv:-max(e[3] for e in kv[1]))[:40]:
    m=max(v,key=lambda e:e[3]); print(k[0],m[1],m[2],'%.0f %%'%(m[3]*100),'len',round(sum(e[4] for e in v)),'y',m[5],'di',m[6])
