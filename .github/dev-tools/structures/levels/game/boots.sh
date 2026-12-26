#!/bin/bash
# boots.sh tag place:lat:lon[:d] …   one browser at a time
. /tmp/claude-0/s/543019230490/scratchpad/slv/env.sh; S=/tmp/claude-0/s/543019230490/scratchpad; T=$1; shift; cd $S/gate/tools
for p in "$@"; do IFS=: read N A B D <<< $p; if [ "$D" = d ]; then X="--yaws"; Q=high; else X="--mobile --yaws"; Q=mid; fi
 timeout 700 node t_boot.js "slv_${T}_$N$D" "autostart=1&nosave=1&q=$Q&plateau=1&lite=0&lat=$A&lon=$B" $X --wait 420000 2>&1 | cut -c1-700; done
