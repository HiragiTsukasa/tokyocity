#!/bin/bash
# base-minus-ground statistics at the eight places of the task (and extra ones given as arguments)
cd /tmp/claude-0/s/543019230490/scratchpad/tb/tools
OUT=../out/${TAG:-seat}
mkdir -p $OUT
for p in ${@:-tokyo ginza kabukicho shibuya ochanomizu setagaya tamacenter hachioji}; do
  NODE_USE_ENV_PROXY=1 NODE_PATH=$(npm root -g) timeout 900 node seat.js $p --q high --r ${R:-320} --json $OUT/$p.json 2>&1 | grep -v "UNDICI\|trace-warnings" > $OUT/$p.log
done
echo done
