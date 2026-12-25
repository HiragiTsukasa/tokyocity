#!/bin/bash
. /tmp/claude-0/s/543019230490/scratchpad/tv/tools/env.sh
cd $S/tg/tools
timeout 700 node t_dem.js shibuya abort 25000 > $TV/out/a6_dem_abort.log 2>&1; echo "dem abort $?"
timeout 700 node t_dem.js okutama 500 25000 > $TV/out/a6_dem_500.log 2>&1; echo "dem 500 $?"
cd $S/fl/tools
timeout 500 node bridge_save.js tv_eitai 35.67640,139.78760 abort 4 > $TV/out/a6_bridge_eitai.log 2>&1; echo "bridge_save $?"
timeout 300 node credits.js > $TV/out/a6_credits.log 2>&1; echo "credits $?"
cd $TV/tools
timeout 1500 node t_walk3.js keys > $TV/out/a6_walk_keys.log 2>&1; echo "walk keys $?"
timeout 900 node pics.js chidori3,hijiri_top,jimbo > $TV/out/pics_c.log 2>&1; echo "pics c $?"
cd $S/gate/tools; timeout 700 node t_fail.js mobile only=boot > $TV/out/a6_fail_boot2.log 2>&1; echo "fail boot again $? $(grep '^==' $TV/out/a6_fail_boot2.log | tail -1)"
echo A6b done
