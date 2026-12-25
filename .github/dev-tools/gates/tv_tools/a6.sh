#!/bin/bash
# A6: the gate's regression programs, two at a time
. /tmp/claude-0/s/543019230490/scratchpad/tv/tools/env.sh; cd $S/gate/tools
JOBS=("ctl_m|t_ctl.js mobile" "ctl_d|t_ctl.js desktop" "col_kabuki|t_col.js tv_kabukicho autostart=1&nosave=1&q=mid&lite=0&lat=35.6938&lon=139.7016 10" "col_dogen|t_col.js tv_dogenzaka autostart=1&nosave=1&q=mid&lite=0&lat=35.65790&lon=139.69720 10" "list_m|t_list.js mobile" "map_m|t_map.js mobile" "ride_m|t_ride.js mobile" "save_m|t_save.js mobile" "fail_m|t_fail.js mobile")
run() { IFS='|' read N C <<< "$1"; timeout 2400 node $C > $TV/out/a6_$N.log 2>&1; echo "$N exit $? | $(grep -c '^PASS' $TV/out/a6_$N.log) PASS $(grep -c '^FAIL' $TV/out/a6_$N.log) FAIL | $(grep '^==' $TV/out/a6_$N.log | tail -1 | cut -c1-160)"; }
export -f run
printf '%s\n' "${JOBS[@]}" | xargs -P 2 -I{} bash -c 'run "$@"' _ {}
echo A6 done
