#!/bin/bash
# xp.sh <tag> <root>: crossing test, 110 tiles, 2 processes
. /tmp/claude-0/s/543019230490/scratchpad/tv/tools/env.sh; export ROOT=$2; cd $2/.github/dev-tools/structures/levels/game
for k in 0 1; do nice -n 12 node xpass.mjs $(awk "NR%2==$k" $S/tw/names.txt) --list > $S/fw/out/xp_$1_$k.log 2>&1 & done; wait; echo done > $S/fw/out/xp_$1.done
