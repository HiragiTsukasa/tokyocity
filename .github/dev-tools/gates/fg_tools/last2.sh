#!/bin/bash
export NODE_USE_ENV_PROXY=1 NODE_PATH=$(npm root -g)
F=/tmp/claude-0/s/543019230490/scratchpad/fg; cd $F/tools
ROOT=$F/snap/v11 timeout 900 node boot3.js 35.681236,139.767125 35.65081,139.69690 35.67462,139.74304 --mobile > ../out/boot3_v11.log 2>&1
