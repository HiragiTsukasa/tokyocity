#!/bin/bash
# final checks on tw/freeze2; results in tw/last2
S=/tmp/claude-0/s/543019230490/scratchpad; O=$S/tw/last2; export ROOT=$S/tw/freeze2 NODE_USE_ENV_PROXY=1 NODE_PATH=$(npm root -g); F="Warn\|trace-w"
cd $S/tw/tools
timeout 500 node boots.js desktop setagaya,tokyo,hijiri,ichigaya,nakameguro,shinobazu,odaiba,okutamako mid "&plateau=0" 2>/dev/null | grep '^{' > $O/boot_d.log; touch $O/D_done
timeout 500 node boots.js mobile tokyo,hijiri,nihonbashi,ichigaya,nakameguro,shinobazu,odaiba,okutamako 2>/dev/null | grep '^{' > $O/boot_m.log; touch $O/M_done
( cd $S/tg/tools; timeout 280 node t_dem.js ochanomizu abort 30000 2>&1 | grep -v "$F" > $O/dem_abort.log ) &
( for p in hijiri nakameguro; do timeout 200 node roam.js l2_$p $p --walks 40 2>&1 | grep -v "$F" > $O/roam_$p.log; done ) &
( for p in azuma okutamako; do timeout 200 node roam.js l2_$p $p --walks 40 2>&1 | grep -v "$F" > $O/roam_$p.log; done ) &
wait; touch $O/all_done
