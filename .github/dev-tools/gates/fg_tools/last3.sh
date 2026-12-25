#!/bin/bash
export NODE_USE_ENV_PROXY=1 NODE_PATH=$(npm root -g)
F=/tmp/claude-0/s/543019230490/scratchpad/fg; cd $F/tools
ROOT=$F/snap/v12 timeout 900 node boot3.js 35.681236,139.767125 35.65251,139.68953 35.67462,139.74304 --mobile > ../out/boot3_v12.log 2>&1
