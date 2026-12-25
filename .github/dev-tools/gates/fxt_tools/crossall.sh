#!/bin/bash
# crossall.sh <root> <tag> [procs]: cross.mjs over all places; logs ../out/cross_<tag>_<k>.log
export NODE_USE_ENV_PROXY=1 NODE_PATH=$(npm root -g) NODE_NO_WARNINGS=1 ROOT=$1
cd /tmp/claude-0/s/543019230490/scratchpad/fxt/tools; N=${3:-2}
for ((k = 0; k < N; k++)); do (timeout 1500 node cross.mjs --list --tag $2 --part $k/$N > ../out/cross_$2_$k.log 2>&1; echo done >> ../out/cross_$2_$k.log) & done
wait
