#!/bin/bash
export NODE_USE_ENV_PROXY=1 NODE_PATH=$(npm root -g)
F=/tmp/claude-0/s/543019230490/scratchpad/fg; cd $F/tools
while kill -0 $1 2>/dev/null; do sleep 2; done
ROOT=$F/snap/v9 timeout 900 node boot3.js 35.681236,139.767125 35.69624,139.73935 35.64236,139.70107 --mobile > ../out/boot3_v9.log 2>&1
ROOT=$F/base timeout 900 node pv.js base ueno_p,osaka > ../out/pv_base.log 2>&1
for a in okutamako odaiba; do ROOT=$F/snap/v9 timeout 600 node rv.js $a --noshots --probe veh.js --tag v9 > ../out/veh_$a.log 2>&1; done
