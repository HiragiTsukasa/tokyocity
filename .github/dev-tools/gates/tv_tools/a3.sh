#!/bin/bash
# A3: boots with real buildings
. /tmp/claude-0/s/543019230490/scratchpad/tv/tools/env.sh; cd $S/gate/tools
P="tokyo:35.68140:139.76555 shibuya:35.6595:139.7005 ochanomizu:35.70030:139.76530 setagaya:35.6465:139.6530 hachioji:35.6557:139.3390 okutama:35.8093:139.0967"
JOBS=()
for p in $P; do IFS=: read N LAT LON <<< "$p"
  JOBS+=("tv_${N}_mid_m|autostart=1&nosave=1&q=mid&plateau=1&lite=0&lat=$LAT&lon=$LON|--mobile")
  JOBS+=("tv_${N}_high_d|autostart=1&nosave=1&q=high&plateau=1&lite=0&lat=$LAT&lon=$LON|")
  case $N in tokyo|shibuya|okutama) JOBS+=("tv_${N}_low_m|autostart=1&nosave=1&q=low&plateau=1&lite=0&lat=$LAT&lon=$LON|--mobile");; esac
done
JOBS+=("tv_tokyo_mid_lite|autostart=1&nosave=1&q=mid&plateau=1&lite=1&lat=35.68140&lon=139.76555|--mobile")
JOBS+=("tv_shibuya_mid_lite|autostart=1&nosave=1&q=mid&plateau=1&lite=1&lat=35.6595&lon=139.7005|--mobile")
run() { IFS='|' read NAME QUERY EXTRA <<< "$1"; timeout 700 node t_boot.js "$NAME" "$QUERY" $EXTRA --yaws --shot --wait 420000 > $TV/out/$NAME.log 2>&1 || echo "FATAL $NAME" >> $TV/out/$NAME.log; tail -5 $TV/out/$NAME.log | cut -c1-400; }
export -f run
printf '%s\n' "${JOBS[@]}" | xargs -P 2 -I{} bash -c 'run "$@"' _ {}
echo "A3 done ${#JOBS[@]}"
