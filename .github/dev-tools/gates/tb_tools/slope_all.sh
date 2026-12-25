#!/bin/bash
# t_slope.js at the sloping places → ../out/slope_<tag>_<place>.log
TAG=${1:-a}; shift
export NODE_PATH=$(npm root -g) NODE_USE_ENV_PROXY=1 NODE_NO_WARNINGS=1
cd "$(dirname "$0")"
for P in ${@:-dogenzaka kagurazaka kudan mejirodai ochanomizu}; do
  timeout 1200 node t_slope.js ${TAG}_$P $P 10 --free 5 --r 260 --minrise 0.8 --min 3 > ../out/slope_${TAG}_$P.log 2>&1
done
echo "slope $TAG done"
