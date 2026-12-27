#!/bin/bash
# xpall.sh <prefix> <root> [procs]
. /tmp/claude-0/s/543019230490/scratchpad/sfl/tools/env.sh; export ROOT=$2; N=${3:-2}
for ((k=0;k<N;k++)); do nice -n 5 timeout 7000 node xpass.mjs $(awk "NR%$N==$k" /tmp/claude-0/s/543019230490/scratchpad/tw/names.txt) --list > ../out/$1_$k.log 2>&1 & done; wait; echo done > ../out/$1.done
