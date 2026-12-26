import json,sys
sys.path.insert(0,'.')
def K(f):
    import subprocess
    subprocess.run(['python3','-I','agg.py',f],capture_output=True); return json.load(open('res/kinds.json'))
a,b=K(sys.argv[1]),K(sys.argv[2])
for k in b:
    if not any(s in k for s in ('plate:','low:','blocked: el','blocked: tr','blocked: pub')) : continue
    A={}
    for o in a.get(k,{}).get('worst',[]): A[o['obj'],round(o['x']/8)]=o['size']
    ids={o['obj'] for o in a.get(k,{}).get('worst',[])}
    for o in b[k]['worst']:
        if o['obj'] not in ids and o['size']>=8: print(k[:75],'|',o['size'],'h',o['h'],o['place'],round(o['x']),round(o['z']),o['obj'],json.dumps(o['extra'],ensure_ascii=False)[:90])
