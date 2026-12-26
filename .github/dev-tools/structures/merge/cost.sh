#!/bin/bash
# start cost, alternating cell worker (739ee82) / merged (e12e6fe)
export NODE_PATH=$(npm root -g) NODE_USE_ENV_PROXY=1 NODE_NO_WARNINGS=1; cd /tmp/claude-0/s/543019230490/scratchpad/cw/tools
for r in 1 2 3 4 5; do for p in ${PLS:-tokyo shibuya}; do for v in ${VS:-cw new}; do echo "load $(cut -d' ' -f1 /proc/loadavg)"; ROOT=/tmp/claude-0/s/543019230490/scratchpad/sm/snap/$v timeout 300 node startcost.js ${v}_$p --place $p --runs 1 $ARGS; done; done; done >> /tmp/claude-0/s/543019230490/scratchpad/sm/out/cost$TAG.log 2>&1; echo done > /tmp/claude-0/s/543019230490/scratchpad/sm/out/cost$TAG.done
