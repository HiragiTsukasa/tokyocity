#!/bin/bash
# xpass_td.sh <tag> <root> : the crossing test of the bridge step (tw/tools/xpass.mjs) over its 110 map tiles, for a given copy of the game
export NODE_USE_ENV_PROXY=1 NODE_PATH=$(npm root -g) TWROOT=$2
cd /tmp/claude-0/s/543019230490/scratchpad/tw/tools
for k in 0 1 2; do
  (timeout 3300 node xpass.mjs $(awk "NR%3==$k" ../names.txt) --list > /tmp/claude-0/s/543019230490/scratchpad/td/out/xp_$1_$k.log 2>&1; echo done >> /tmp/claude-0/s/543019230490/scratchpad/td/out/xp_$1_$k.log) &
done
wait
