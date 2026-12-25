#!/bin/bash
# a4.sh <tag> area:lat:lon …: the street bot (copy of the reviewer's, fails above the baseline), two at a time
. /tmp/claude-0/s/543019230490/scratchpad/tv/tools/env.sh; export TAG=$1; shift
cd $S/fxt/tools
run() { IFS=: read N LAT LON <<< "$1"; timeout 1500 node pass3.js $N $LAT $LON mid > $TV/out/pass_${N}_$TAG.log 2>&1; echo "$N exit $?"; grep -h "PASS\|FAIL\|EXC" $TV/out/pass_${N}_$TAG.log | cut -c1-420; }
export -f run
printf '%s\n' "$@" | xargs -P 2 -I{} bash -c 'run "$@"' _ {}
echo "A4 $TAG done"
