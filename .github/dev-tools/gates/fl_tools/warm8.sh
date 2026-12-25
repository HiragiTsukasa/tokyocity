#!/bin/bash
# CPU time of building a cell at the eight places of the cost table, third build in the same process. usage: warm8.sh root …
P="35.6465,139.6530 35.68140,139.76555 35.69985,139.76560 35.69190,139.73600 35.64430,139.69870 35.71000,139.77020 35.62960,139.77560 35.79030,139.04780"
for r in "$@"; do echo "== $r"; for p in $P; do ROOT=$(realpath $r) HASH=0 REP=3 node bench.mjs $p 2>&1 | grep cells | awk -v p=$p 'NR==1{c=$7" "$10} {for(i=1;i<=NF;i++) if($i=="ms") t=$(i+1); for(i=1;i<=NF;i++) if($i=="per") q=$(i+2); all=all" "t"/"q; if(!m||t<m){m=t;mp=q}; line=$0} END{split(line,a,"each "); split(a[2],b," "); mx=0; for(k in b) if(b[k]+0>mx && b[k] ~ /^[0-9]+$/) mx=b[k]+0; print p, "total/per cell ms, builds 1-3:", all, "worst cell of build 3:", mx}'; done; done
