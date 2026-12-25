import json,glob,sys
A={}
for f in sorted(glob.glob(f'../out/cross_{sys.argv[1]}_?of?.json')) or [f'../out/cross_{sys.argv[1]}.json']: A.update(json.load(open(f)))
st=lambda e:e['cls'] not in('path','service')
for k,v in A.items():
    for e in v['F']:
        print('F',k,json.dumps(e,ensure_ascii=False))
for k,v in A.items():
    for e in v['B']:
        if e['why']=='FENCE' or (st(e) and e['why'] not in('BLD','FENCE')): print('B',k,json.dumps(e,ensure_ascii=False))
