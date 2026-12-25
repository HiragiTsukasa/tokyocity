#!/bin/bash
# B: load numbers per preset, the profiles A3 did not have (one browser at a time)
. /tmp/claude-0/s/543019230490/scratchpad/tv/tools/env.sh; cd $S/gate/tools
P="tokyo:35.68140:139.76555 shibuya:35.6595:139.7005 setagaya:35.6465:139.6530 okutama:35.8093:139.0967"
JOBS=()
for p in $P; do IFS=: read N LAT LON <<< "$p"
  Q="autostart=1&nosave=1&plateau=1&lite=0&lat=$LAT&lon=$LON"
  JOBS+=("tv_${N}_high_m|$Q&q=high|--mobile" "tv_${N}_mid_d|$Q&q=mid|" "tv_${N}_low_d|$Q&q=low|")
  [ $N = setagaya ] && JOBS+=("tv_${N}_low_m|$Q&q=low|--mobile")
done
run() { IFS='|' read NAME QUERY EXTRA <<< "$1"; timeout 700 node t_boot.js "$NAME" "$QUERY" $EXTRA --yaws --shot --wait 420000 > $TV/out/$NAME.log 2>&1 || echo "FATAL $NAME" >> $TV/out/$NAME.log; tail -5 $TV/out/$NAME.log | cut -c1-400; }
export -f run
printf '%s\n' "${JOBS[@]}" | xargs -P ${1:-1} -I{} bash -c 'run "$@"' _ {}
echo "b_load done ${#JOBS[@]}"
