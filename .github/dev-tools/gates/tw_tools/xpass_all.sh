#!/bin/bash
# xpass_all.sh <tag>: xpass.mjs over all 110 tiles in 3 processes, logs ../xp_<tag>_<k>.log
export NODE_USE_ENV_PROXY=1 NODE_PATH=$(npm root -g)
cd /tmp/claude-0/s/543019230490/scratchpad/tw/tools
node --input-type=module -e "import {WT} from './wn.mjs'; console.log(WT.list.map(p=>p.name).join('\n')); process.exit(0)" 2>/dev/null > ../names.txt
for k in 0 1 2; do
  (timeout 1700 node xpass.mjs $(awk "NR%3==$k" ../names.txt) --list > ../xp_$1_$k.log 2>&1; echo done >> ../xp_$1_$k.log) &
done
wait
