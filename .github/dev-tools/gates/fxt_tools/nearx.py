# nearx.py tag x,z,r …: crossings near a place, with measured track height
import json,sys,math
X=json.load(open(f'../out/xreal_{sys.argv[1]}.json'))
for a in sys.argv[2:]:
    x,z,r=map(float,a.split(',')); print('==',a); seen=set()
    for e in X:
        if math.hypot(e['x']-x,e['z']-z)<r:
            k=(e['x'],e['z'],e['di'])
            if k in seen: continue
            seen.add(k); print('  ',e['x'],e['z'],e['cls'],e['name'],'way',e['way'],'track',e['track'],'d',e['d'],'real',e['real'],e['rk'],'tb',int(e['tb']),'wb',int(e['wb']),'up',int(e['up']),e['sub'],'di',e['di'])
