#!/bin/bash
# xall.sh <root> <tag>: xing.mjs over all places with two processes
export NODE_USE_ENV_PROXY=1 NODE_PATH=$(npm root -g) NODE_NO_WARNINGS=1 ROOT=$1
cd /tmp/claude-0/s/543019230490/scratchpad/fxt/tools
for k in 0 1; do timeout 560 node xing.mjs $2 $k/2 > ../out/xing_$2_$k.log 2>&1 & done; wait
