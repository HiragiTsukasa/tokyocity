#!/bin/bash
# after the pictures: boots of the merged code, pictures of the old state, the reviewer's car probe
export NODE_USE_ENV_PROXY=1 NODE_PATH=$(npm root -g)
F=/tmp/claude-0/s/543019230490/scratchpad/fg; cd $F/tools
while kill -0 $1 2>/dev/null; do sleep 2; done
ROOT=$F/snap/v8 timeout 900 node boot3.js 35.681236,139.767125 35.65251,139.68953 35.62939,139.42345 > ../out/boot3_v8.log 2>&1
ROOT=$F/base timeout 900 node pv.js base osaka,ueno > ../out/pv_base.log 2>&1
for a in okutamako odaiba; do ROOT=$F/snap/v8 timeout 600 node rv.js $a --noshots --probe veh.js --tag v8 > ../out/veh_$a.log 2>&1; done
