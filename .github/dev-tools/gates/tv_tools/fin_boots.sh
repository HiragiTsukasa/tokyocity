#!/bin/bash
# the last boots on the final code: iPhone mid at six places, desktop high at three, low and saver once
. /tmp/claude-0/s/543019230490/scratchpad/tv/tools/env.sh; cd $S/gate/tools
P="tokyo:35.68140:139.76555 shibuya:35.6595:139.7005 ochanomizu:35.70030:139.76530 setagaya:35.6465:139.6530 hachioji:35.6557:139.3390 okutama:35.8093:139.0967"
JOBS=()
for p in $P; do IFS=: read N LAT LON <<< "$p"; Q="autostart=1&nosave=1&plateau=1&lat=$LAT&lon=$LON"
  JOBS+=("tz_${N}_mid_m|$Q&lite=0&q=mid|--mobile")
  case $N in tokyo|shibuya|okutama) JOBS+=("tz_${N}_high_d|$Q&lite=0&q=high|");; esac
  case $N in tokyo) JOBS+=("tz_${N}_low_m|$Q&lite=0&q=low|--mobile" "tz_${N}_mid_lite|$Q&lite=1&q=mid|--mobile" "tz_${N}_mid_d|$Q&lite=0&q=mid|");; esac
done
run() { IFS='|' read NAME QUERY EXTRA <<< "$1"; timeout 700 node t_boot.js "$NAME" "$QUERY" $EXTRA --yaws --shot --wait 420000 > $TV/out/$NAME.log 2>&1 || echo "FATAL $NAME" >> $TV/out/$NAME.log; tail -5 $TV/out/$NAME.log | cut -c1-400; }
export -f run
printf '%s\n' "${JOBS[@]}" | xargs -P 2 -I{} bash -c 'run "$@"' _ {}
echo "fin_boots done ${#JOBS[@]}"
