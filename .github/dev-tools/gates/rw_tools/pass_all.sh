#!/bin/bash
export NODE_PATH=$(npm root -g) NODE_USE_ENV_PROXY=1 NODE_NO_WARNINGS=1
cd /tmp/claude-0/s/543019230490/scratchpad/rw/tools
for P in ${@:-marunouchi:35.68140:139.76555 ginza:35.6717:139.7650 nishishinjuku:35.6896:139.7006 kabukicho:35.6938:139.7016 shibuya:35.6595:139.7005 setagaya:35.6465:139.6530 hachioji:35.6557:139.3390 okutama:35.8094:139.0966}; do
  IFS=: read N LAT LON <<< "$P"
  timeout 900 node pass2.js $N $LAT $LON mid > ../out/pass_$N.log 2>&1
done
echo "pass done" >> ../out/pass_all.done
