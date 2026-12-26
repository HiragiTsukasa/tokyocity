#!/bin/bash
# acc.sh: heights against data at the 62 places in 8 groups as struct-heights did, then the 11 lines; ROOT = snapshot
export ROOT=/tmp/claude-0/s/543019230490/scratchpad/sm/snap/new; cd /tmp/claude-0/s/543019230490/scratchpad/sh/tools
for i in 1 2 3 4 5 6 7 8; do timeout 900 nice -n 5 node acc.mjs $(grep decks /tmp/claude-0/s/543019230490/scratchpad/sh/out/acc60_$i.log | awk '{print $1}') > /tmp/claude-0/s/543019230490/scratchpad/sm/out/acc_$i.log 2>&1; done
nice -n 5 bash lines.sh > /tmp/claude-0/s/543019230490/scratchpad/sm/out/lines.txt 2>&1; echo done > /tmp/claude-0/s/543019230490/scratchpad/sm/out/acc.done
