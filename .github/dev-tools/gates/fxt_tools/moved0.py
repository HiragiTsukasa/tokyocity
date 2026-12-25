# moved0.py a b: crossings whose track the map has on no bridge and whose track moved: against the measured height
import json,sys
A={(e['nm'],e['x'],e['z'],e['di'],e['sub']):e for e in json.load(open(f'../out/xreal_{sys.argv[1]}.json'))}
B=json.load(open(f'../out/xreal_{sys.argv[2]}.json')); seen=set(); R=[]
for e in B:
    k=(e['nm'],e['x'],e['z'],e['di'],e['sub']); o=A.get(k)
    if e['tb'] or e['up'] or not o or abs(e['track']-o['track'])<0.3 or (e['x'],e['z'],round(e['track'],1)) in seen: continue
    seen.add((e['x'],e['z'],round(e['track'],1))); R.append((o,e))
print(len(R),'moved;',len([1 for o,e in R if e['real'] is not None]),'with a measured height')
S=[(o,e) for o,e in R if e['real'] is not None]
print('error before %.2f after %.2f'%(sum(abs(o['track']-e['real']) for o,e in S)/max(1,len(S)),sum(abs(e['track']-e['real']) for o,e in S)/max(1,len(S))))
for o,e in sorted(R,key=lambda q:(q[1]['nm'],q[1]['x'])):
    print(e['nm'],e['x'],e['z'],e['cls'],e['name'],'way',o['way'],'->',e['way'],'track',o['track'],'->',e['track'],'real',e['real'],'' if e['real'] is None else 'WORSE' if abs(e['track']-e['real'])>abs(o['track']-e['real'])+0.3 else 'better' if abs(e['track']-e['real'])<abs(o['track']-e['real'])-0.3 else '=')
