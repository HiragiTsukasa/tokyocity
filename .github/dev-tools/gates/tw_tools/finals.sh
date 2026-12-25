#!/bin/bash
# finals.sh: the runs over all 110 tiles with the code as it is now, one after the other (logs ../fin_*.log)
export NODE_USE_ENV_PROXY=1 NODE_PATH=$(npm root -g)
cd /tmp/claude-0/s/543019230490/scratchpad/tw/tools
timeout 1500 node fill.mjs > ../fin_fill.log 2>&1
timeout 1500 node decks.mjs > ../fin_decks.log 2>&1
timeout 1500 node cuts.mjs > ../fin_cuts.log 2>&1
timeout 1500 node touch.mjs > ../fin_touch.log 2>&1
timeout 1500 node levels.mjs > ../fin_levels.log 2>&1
echo done > ../fin_done
