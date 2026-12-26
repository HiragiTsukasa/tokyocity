. /tmp/claude-0/s/543019230490/scratchpad/tv/tools/env.sh; export ROOT=$S/sm/snap/${SN:-new4}; O=$S/sm/out; export O; rm -f $O/final.done; cd $S/gate/tools; J=()
for p in tokyo:35.68140:139.76555 shibuya:35.6595:139.7005 ueno:35.7120:139.7765 ginza:35.6717:139.7650 hachioji:35.6557:139.3390 okutama:35.8093:139.0967; do IFS=: read N A B <<< $p
 J+=("sm_${N}_m|autostart=1&nosave=1&q=mid&plateau=1&lite=0&lat=$A&lon=$B|--mobile"); J+=("sm_${N}_d|autostart=1&nosave=1&q=high&plateau=1&lite=0&lat=$A&lon=$B|"); done
run() { IFS='|' read NAME QUERY EXTRA <<< "$1"; timeout 700 node t_boot.js "$NAME" "$QUERY" $EXTRA --yaws --shot --wait 420000 > $O/boot_$NAME.log 2>&1 || echo "FATAL $NAME" >> $O/boot_$NAME.log; }
export -f run; printf '%s\n' "${J[@]}" | xargs -P 2 -I{} bash -c 'run "$@"' _ {}; echo done > $O/boots.done
$TV/tools/a4.sh sm1 ginza:35.6717:139.7650 shibuya:35.6595:139.7005 hachioji:35.6557:139.3390 > $O/bot.log 2>&1
echo done > $O/final.done
