# lifted.py a b: crossings not on a mapped bridge that are at grade in a and raised in b, with the measured height
import json,sys
A={(e['nm'],e['x'],e['z'],e['di'],e['sub']):e for e in json.load(open(f'../out/xreal_{sys.argv[1]}.json'))}
B=json.load(open(f'../out/xreal_{sys.argv[2]}.json'))
n=[0,0,0]; seen=set()
for e in B:
    k=(e['nm'],e['x'],e['z'],e['di'],e['sub']); o=A.get(k)
    if e['tb'] or e['up'] or not o or abs(o['d'])>0.5 or e['d']<1 or (e['x'],e['z']) in seen: continue
    seen.add((e['x'],e['z']))
    r=e['real']; t='?' if r is None else 'GRADE' if abs(r-e['way'])<1 else 'above' if r-e['way']>2 else 'mid'
    n[0 if t=='GRADE' else 1 if t=='above' else 2]+=1
    print(t,e['nm'],e['x'],e['z'],e['cls'],e['name'],'way',e['way'],'track',o['track'],'->',e['track'],'real',r)
print('really at grade',n[0],'really above',n[1],'other/unknown',n[2])
