#!/bin/bash
# humplist.sh <prefix> <root> <file with tile names>
. /tmp/claude-0/s/543019230490/scratchpad/slv/env.sh; export ROOT=$2; rm -f ../out/$1_?.log
for k in 0 1; do ( for t in $(awk "NR%2==$k" $3); do timeout 600 node humps.mjs $t >> ../out/$1_$k.log 2>&1; done ) & done; wait; echo done >> ../out/$1_0.log
