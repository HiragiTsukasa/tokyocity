#!/bin/bash
# xpall.sh <prefix> [root]: crossing test over the 110 tiles, 3 processes → ../out/<prefix>_k.log
. /tmp/claude-0/s/543019230490/scratchpad/slv/env.sh; [ -n "$2" ] && export ROOT=$2; mkdir -p ../out
for k in 0 1 2; do nice -n 10 timeout 7000 node xpass.mjs $(awk "NR%3==$k" ../../tw/names.txt) --list > ../out/$1_$k.log 2>&1 & done; wait; echo done
