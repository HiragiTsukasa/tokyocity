# upx.py tag…: tracks below a lifted bridge of a way: how far the deck's top lies above the track
import json,glob,sys
def load(t):
    X=[]
    for f in sorted(glob.glob(f'../out/xing_{t}_*of*.json')) or [f'../out/xing_{t}.json']: X+=json.load(open(f))
    return X
A=[load(t) for t in sys.argv[1:]]
ed=[-99,-9,-7.5,-6.5,-5.5,-4.5,-3.5,-2.5,-1.5,0,1.5,99]
for a,b in zip(ed,ed[1:]): print(f'{a:6}..{b:<6}',*[str(len([e for e in L if e['up'] and a<=e['d']<b])).rjust(6) for L in A])
K={(e['nm'],e['x'],e['z'],e['di'],e['sub']):e for e in A[0]}
seen=set()
for e in A[-1]:
    k=(e['nm'],e['x'],e['z'],e['di'],e['sub'])
    if e['up'] and e['d']>-4.5 and k in K and K[k]['d']<e['d']-0.3:
        q=(round(e['x']/25),round(e['z']/25))
        if q in seen: continue
        seen.add(q); print(e['nm'],e['x'],e['z'],e['cls'],e['name'],'deck',K[k]['way'],'->',e['way'],'track',K[k]['track'],'->',e['track'],'di',e['di'],'tb',int(e['tb']))
