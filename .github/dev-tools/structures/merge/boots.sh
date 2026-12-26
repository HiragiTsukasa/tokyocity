# boots.sh <snap> <tag> name:lat:lon … : phone and desktop
. /tmp/claude-0/s/543019230490/scratchpad/tv/tools/env.sh; export ROOT=$S/sm/snap/$1 T=$2 O=$S/sm/out; shift 2; rm -f $O/boots_$T.done; cd $S/gate/tools; J=()
for p in "$@"; do IFS=: read N A B <<< $p
 J+=("${T}_${N}_m|autostart=1&nosave=1&q=mid&plateau=1&lite=0&lat=$A&lon=$B|--mobile"); J+=("${T}_${N}_d|autostart=1&nosave=1&q=high&plateau=1&lite=0&lat=$A&lon=$B|"); done
run() { IFS='|' read NAME QUERY EXTRA <<< "$1"; timeout 700 node t_boot.js "$NAME" "$QUERY" $EXTRA --yaws --shot --wait 420000 > $O/boot_$NAME.log 2>&1 || echo "FATAL $NAME" >> $O/boot_$NAME.log; }
export -f run; printf '%s\n' "${J[@]}" | xargs -P 2 -I{} bash -c 'run "$@"' _ {}; echo done > $O/boots_$T.done
