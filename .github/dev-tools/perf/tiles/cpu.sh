#!/bin/bash
# cpu.sh <n> <root>...: CPU ms (median of n fresh processes, alternating) of the tile worker at the six places
n=$1; shift; T=$(dirname $0)
for p in ${PLACES:-tokyo shibuya shinjuku akihabara setagaya okutama}; do for i in $(seq $n); do for r in "$@"; do echo "$r $(node $T/w.cjs $r $p)"; done; done; done | python3 -c "
import sys,json,statistics as s
R={};O=[];P=[]
for l in sys.stdin:
    r,j=l.split(' ',1);d=json.loads(j);r=r.rstrip('/').split('/')[-1]
    if r not in O:O.append(r)
    if d['place'] not in P:P.append(d['place'])
    R.setdefault((d['place'],r),[]).append(d['tiles'])
for p in P:
    b=s.median(R[p,O[0]]);print(p.ljust(10),' | '.join('%s %.0f (%.0f-%.0f) %+.0f%%'%(r,s.median(R[p,r]),min(R[p,r]),max(R[p,r]),100*(s.median(R[p,r])/b-1)) for r in O))"
