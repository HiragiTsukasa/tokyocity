#!/bin/bash
# runs walk.js for several places, two at a time: pair.sh <prefix> "<extra options>" place place …
cd /tmp/claude-0/s/543019230490/scratchpad/tw/tools; export NODE_USE_ENV_PROXY=1 NODE_PATH=$(npm root -g)
pre=$1; opt=$2; shift 2
for p in "$@"; do echo "$p"; done | xargs -P 2 -I{} sh -c "timeout 170 node walk.js ${pre}_{} {} $opt > ../shots/${pre}_{}.log 2>&1"
for p in "$@"; do grep -v 'Warning\|trace-warn' ../shots/${pre}_$p.log; done
