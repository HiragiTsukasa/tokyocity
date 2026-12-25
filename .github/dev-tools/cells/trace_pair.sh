#!/bin/bash
# usage: trace_pair.sh <root> "<place> <path> <dist>" …   main-thread tasks by CPU time, boot and run
export ROOT=$1 NODE_PATH=$(npm root -g) NODE_USE_ENV_PROXY=1 NODE_NO_WARNINGS=1; shift
cd /tmp/claude-0/s/543019230490/scratchpad/fl/prof
for a in "$@"; do set -- $a; VQ=v=5 timeout 900 node trace.js --place $1 --path $2 --dist $3 --q ${Q:-mid} --dev ${DEV:-iphone} --n ${N:-8} 2>&1 | cut -c1-600; done
