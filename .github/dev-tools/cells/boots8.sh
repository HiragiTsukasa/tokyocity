#!/bin/bash
# boots at 8 places, phone and desktop, two at a time, with pictures in cw/shots. usage: ROOT=… boots8.sh <tag>
export NODE_PATH=$(npm root -g) NODE_USE_ENV_PROXY=1 NODE_NO_WARNINGS=1; cd /tmp/claude-0/s/543019230490/scratchpad/cw/tools
for d in phone desk; do for p in ${P:-tokyo shibuya ochanomizu kabukicho nakameguro shinobazu hachioji okutama}; do echo "$1_${p}_$d --place $p --dev $d"; done; done | xargs -P ${PAR:-2} -L 1 timeout 200 node boot.js 2>&1 | cut -c1-330
