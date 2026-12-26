#!/bin/bash
# humpall.sh <prefix> <root> [every n-th]: one process per tile (a second decode of a tile would fit its walls twice)
. /tmp/claude-0/s/543019230490/scratchpad/slv/env.sh; [ -n "$2" ] && export ROOT=$2; rm -f ../out/$1_?.log
for k in 0 1; do ( for t in $(awk "NR%2==$k" ../../tw/names.txt); do nice -n 10 timeout 600 node humps.mjs $t >> ../out/$1_$k.log 2>&1; done ) & done; wait; echo done >> ../out/$1_0.log
