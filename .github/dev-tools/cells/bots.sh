#!/bin/bash
# street bot of the gate against a snapshot, one after another: bots.sh <snapshot> <tag> area:lat:lon …
SS=/tmp/claude-0/s/543019230490/scratchpad; export ROOT=$SS/cw/snap/$1 TAG=$2; T=$2; shift 2; . $SS/tv/tools/env.sh; mkdir -p $SS/cw/out/$T; cd $SS/fxt/tools
for P in "$@"; do IFS=: read N LAT LON <<< "$P"; timeout 1500 node pass3.js $N $LAT $LON mid > $SS/cw/out/$T/pass_$N.log 2>&1; echo "$N exit $? $(grep -h 'PASS\|FAIL\|EXC' $SS/cw/out/$T/pass_$N.log | cut -c1-300)"; done; echo bots done
