# sum.py <tag> [<tag2>]: totals of cross.mjs over all places (each map tile once)
import json,glob,sys
def load(tag):
    A={}
    for f in sorted(glob.glob(f'../out/cross_{tag}_?of?.json')) or [f'../out/cross_{tag}.json']: A.update(json.load(open(f)))
    seen={}; 
    for k,v in A.items():
        key=(v['cells'],v['fences'],v['fenceM'],v['walks'])
        if key in seen.values(): continue
        seen[k]=key
    return {k:A[k] for k in seen}
st=lambda L:[e for e in L if e['cls'] not in('path','service')]
def tot(A):
    o=dict(tiles=len(A),fences=sum(v['fences'] for v in A.values()),fenceM=sum(v['fenceM'] for v in A.values()),
      F_streets=sum(len(st(v['F'])) for v in A.values()),F_paths=sum(len(v['F'])-len(st(v['F'])) for v in A.values()),
      L_streets=sum(len(st(v['L'])) for v in A.values()),L_paths=sum(len(v['L'])-len(st(v['L'])) for v in A.values()),
      walks=sum(v['walks'] for v in A.values()),stuck_streets=sum(len(st(v['B'])) for v in A.values()),stuck_paths=sum(len(v['B'])-len(st(v['B'])) for v in A.values()),
      stuck_streets_fence=sum(len([e for e in st(v['B']) if e['why']=='FENCE']) for v in A.values()),
      stuck_paths_fence=sum(len([e for e in v['B'] if e['why']=='FENCE' and e['cls'] in('path','service')]) for v in A.values()),
      low_streets=sum(len(st(v['low'])) for v in A.values()),low19_streets=sum(len([e for e in st(v['low']) if e['room']<1.9]) for v in A.values()),low_paths=sum(len(v['low'])-len(st(v['low'])) for v in A.values()))
    w={}
    for v in A.values():
        for e in v['B']: k=('S:' if e['cls'] not in('path','service') else 'P:')+e['why']; w[k]=w.get(k,0)+1
    o['why']=w; return o
T=[tot(load(t)) for t in sys.argv[1:]]
for k in T[0]: print(k.ljust(20),*[str(t[k]).rjust(9) for t in T])
