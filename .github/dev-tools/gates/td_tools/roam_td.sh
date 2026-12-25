#!/bin/bash
# roam_td.sh <tag> <root> <walks> place … : random walks of the real player (tw/tools/roam.js) for a given copy of the game, two at a time
export NODE_USE_ENV_PROXY=1 NODE_PATH=$(npm root -g) ROOT=$2 TAG=$1 WALKS=$3
cd /tmp/claude-0/s/543019230490/scratchpad/tw/tools; shift 3
printf '%s\n' "$@" | xargs -P 2 -I{} sh -c 'timeout 900 node roam.js $TAG"_"{} {} --walks $WALKS > /tmp/claude-0/s/543019230490/scratchpad/td/out/roam_$TAG"_"{}.txt 2>&1'
grep -h -v "UNDICI\|trace-warn\|^    " /tmp/claude-0/s/543019230490/scratchpad/td/out/roam_${TAG}_*.txt | cut -c1-520
