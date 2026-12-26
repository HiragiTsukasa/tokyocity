#!/bin/bash
# two.sh <root> <name>: the sweep at all 438 places in two browsers side by side → res/<name>.ndjson (starts again where it stopped)
cd "$(dirname "$(readlink -f "$0")")"; mkdir -p res; export ROOT=$1; . ./env.sh; P=${P:-pts438.json}
N=$(python3 -c "import json;print(len(json.load(open('$P'))))"); H=$((N/2))
for w in 0 1; do ( if [ $w = 0 ]; then A=0; B=$H; else A=$H; B=$N; fi
 for k in 1 2 3 4 5 6; do nice -n 10 node sweep.js $P res/$2.$w.ndjson 15 $A $B >> res/$2.$w.log 2>&1; tail -1 res/$2.$w.log | grep -q 'todo 0' && break; done ) & done
wait; cat res/$2.0.ndjson res/$2.1.ndjson > res/$2.ndjson; echo END > res/$2.done
