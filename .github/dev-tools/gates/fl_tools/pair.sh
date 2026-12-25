#!/bin/bash
# cold builds, two states in turn: usage: pair.sh place runs rootA rootB
for i in $(seq $2); do for r in $3 $4; do echo "$(basename $r) $(ROOT=$(realpath $r) HASH=0 REP=1 node bench.mjs $1 2>&1 | grep cells | sed 's/.*cpu ms \([0-9]*\) .*/\1/')"; done; done | sort | awk '{v[$1]=v[$1]" "$2; if(!($1 in m)||$2<m[$1])m[$1]=$2; s[$1]+=$2; n[$1]++} END{for(k in v) print k, "min", m[k], "mean", int(s[k]/n[k]), "all", v[k]}'
