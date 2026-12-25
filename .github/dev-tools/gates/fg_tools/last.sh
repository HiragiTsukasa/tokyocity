#!/bin/bash
export NODE_USE_ENV_PROXY=1 NODE_PATH=$(npm root -g)
F=/tmp/claude-0/s/543019230490/scratchpad/fg; cd $F/tools
ROOT=$F/snap/v10 timeout 900 node boot3.js 35.681236,139.767125 35.69816,139.69990 35.64236,139.70107 --mobile > ../out/boot3_v10.log 2>&1
