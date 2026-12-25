#!/bin/bash
tag=$1; root=$2; q=$3; w=${4:-60000}
cd /tmp/claude-0/s/543019230490/scratchpad/tools
export NODE_PATH=$(npm root -g)
EV="$(cat walk_eval.js)"
for loc in "ginza:&lon=139.7650&lat=35.6717" "shinjuku:&lon=139.7030&lat=35.6950" "shibuya:&lon=139.7005&lat=35.6590" "setagaya:&lon=139.6500&lat=35.6600"; do
  n=${loc%%:*}; qq=${loc#*:}
  node stat.js ../shots/${tag}_${n}_$q "autostart=1&nosave=1&q=$q$qq" $w --root $root --eval "$EV" 2>&1 | grep -v "GPU stall" | sed "s/^/[$tag $n $q] /" &
done
wait
