#!/bin/bash
# pass_all.sh <tag> [area:lat:lon …]: the street-passability bot at the 8 areas; exit 1 when one has more stalled streets than allowed
export NODE_PATH=$(npm root -g) NODE_USE_ENV_PROXY=1 NODE_NO_WARNINGS=1 TAG=$1; shift
cd /tmp/claude-0/s/543019230490/scratchpad/fxt/tools; bad=0
for P in ${@:-marunouchi:35.68140:139.76555 ginza:35.6717:139.7650 nishishinjuku:35.6896:139.7006 kabukicho:35.6938:139.7016 shibuya:35.6595:139.7005 setagaya:35.6465:139.6530 hachioji:35.6557:139.3390 okutama:35.8094:139.0966}; do
  IFS=: read N LAT LON <<< "$P"
  timeout 900 node pass3.js $N $LAT $LON mid > ../out/pass_${N}_$TAG.log 2>&1 || bad=1
  grep -h "PASS\|FAIL\|EXC" ../out/pass_${N}_$TAG.log || echo "$N no result"
done
[ $bad = 0 ] && echo "ALL PASS" || echo "SOME FAIL"; exit $bad
