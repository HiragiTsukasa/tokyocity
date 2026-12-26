import json,sys
K=json.load(open(sys.argv[1])); n=int(sys.argv[3])
for k in K:
    if any(s in k for s in sys.argv[2].split('|')):
        print('##',k,K[k]['cases'],round(K[k]['total']))
        for o in K[k]['worst'][:n]: print('  ',o['size'],'h',o['h'],o['place'],round(o['x']),round(o['z']),o['obj'],json.dumps(o['extra'],ensure_ascii=False)[:130])
