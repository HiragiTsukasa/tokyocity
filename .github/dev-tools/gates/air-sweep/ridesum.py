# ridesum.py <sweep.ndjson …>: the train through all places: samples touched, by what; posts that stand wrong
import json,sys
for f in sys.argv[1:]:
    up={};g={};n=0;P=dict(n=0,gauge=0,road=0,onPlat=0,below=0);pl={}
    for l in open(f):
        r=json.loads(l); nm=r['name']; q=r['ride']; n+=q['pts']
        for k,v in q['touch']['up'].items(): up[k]=up.get(k,0)+v; pl[nm+' up '+k]=v
        for k,v in q['touch']['ground'].items(): g[k]=g.get(k,0)+v; pl[nm+' gr '+k]=v
        for k in P: P[k]+=q['posts'][k]
    print(f,n,'up',up,'ground',g,'posts',P); print('  ',sorted(pl.items(),key=lambda a:-a[1])[:26])
