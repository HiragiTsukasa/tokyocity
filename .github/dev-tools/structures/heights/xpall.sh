#!/bin/bash
# xpall.sh <prefix>: crossing test over the 110 tiles with the structure data, three processes → ../out/<prefix>_k.log
cd /tmp/claude-0/s/543019230490/scratchpad/sh/tools; . ../../tv/tools/env.sh; export NODE_OPTIONS="--require $TV/ver.cjs" TWROOT=/home/user/tokyocity
for k in 0 1 2; do nice -n 10 timeout 5400 node xpass.mjs $(awk "NR%3==$k" ../../tw/names.txt) --list > ../out/$1_$k.log 2>&1 & done; wait; echo done
