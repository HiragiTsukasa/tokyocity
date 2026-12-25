#!/bin/bash
# README: the crossing test of the bridge step (tw/tools/xpass.mjs) over its 110 map tiles on the merged code, two processes at low priority
. /tmp/claude-0/s/543019230490/scratchpad/tv/tools/env.sh
export NODE_OPTIONS="--require $TV/ver.cjs" TWROOT=/home/user/tokyocity
cd $S/tw/tools
for k in 0 1; do
  (nice -n 19 timeout 5400 node xpass.mjs $(awk "NR%2==$k" ../names.txt) --list > $TV/out/xp_tv_$k.log 2>&1; echo done >> $TV/out/xp_tv_$k.log) &
done
wait; echo xp done
