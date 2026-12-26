import json,sys
for l in open(sys.argv[1]):
    r=json.loads(l); print('=====',r['name'],r['x'],r['z'],'n',r['n'],'steps',r['steps']['n'],r['steps']['at'][:3],'gap',r['gap'],'holes',r['holes'],'low',r['nLow'],[ (v['on'],v['by'],v['m'],v['clr'],v['x'],v['z']) for v in r['low'][:4]])
    for p in r['plates'][:7]:
        if p['own']==0: print('  P',p['by'],p['id'],p['m2'],(p['x'],p['z']),p['box'],'h',p['h'],'th',p['th'],'oth',p['oth'],p['far'])
    for f in r['floating'][:3]: print('  F',f)
    for f in r['sunk'][:3]: print('  S',f)
    for f in r['block'][:4]: print('  B',f)
    for k,v in r['props'].items(): print('  X',k,v['n'],v['at'][:4])
    for k,v in r['traffic'].items():
        if k!='checked' and k!='ped-in-building': print('  T',k,v['n'],v['at'][:3])
