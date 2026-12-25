#!/bin/bash
# Load-number matrix. usage: ./matrix.sh <tag> [parallel]  → ../out/<tag>_<place>_<q>_<dev>.json
TAG=$1; PAR=${2:-2}
export NODE_PATH=$(npm root -g) NODE_USE_ENV_PROXY=1 NODE_NO_WARNINGS=1
cd "$(dirname "$0")"
MAIN="tokyo:35.68140:139.76555 shinjuku:35.6938:139.7016 shibuya:35.6595:139.7005 setagaya:35.6465:139.6530"
EXTRA="ginza:35.6717:139.7650 hachioji:35.6557:139.3390"
JOBS=()
for P in $MAIN; do IFS=: read N LAT LON <<< "$P"
  for Q in low mid high; do
    JOBS+=("${TAG}_${N}_${Q}_d|autostart=1&nosave=1&q=$Q&lat=$LAT&lon=$LON|")
    JOBS+=("${TAG}_${N}_${Q}_m|autostart=1&nosave=1&q=$Q&lat=$LAT&lon=$LON&lite=0|--mobile")
    JOBS+=("${TAG}_${N}_${Q}_ml|autostart=1&nosave=1&q=$Q&lat=$LAT&lon=$LON|--mobile")
  done
done
for P in $EXTRA; do IFS=: read N LAT LON <<< "$P"
  for Q in low mid high; do
    JOBS+=("${TAG}_${N}_${Q}_d|autostart=1&nosave=1&q=$Q&lat=$LAT&lon=$LON|")
    JOBS+=("${TAG}_${N}_${Q}_ml|autostart=1&nosave=1&q=$Q&lat=$LAT&lon=$LON|--mobile")
  done
done
run() { IFS='|' read NAME QUERY EXTRA <<< "$1"; [ -s ../out/$NAME.json ] && grep -q '"stat":{' ../out/$NAME.json && return 0
  timeout 560 node t_boot.js "$NAME" "$QUERY" $EXTRA --yaws --shot --wait 400000 > ../out/$NAME.log 2>&1 || echo "{\"name\":\"$NAME\",\"fatal\":\"timeout or crash\"}" > ../out/$NAME.json; }
export -f run
printf '%s\n' "${JOBS[@]}" | xargs -P "$PAR" -I{} bash -c 'run "$@"' _ {}
echo "matrix $TAG done: ${#JOBS[@]} runs"
