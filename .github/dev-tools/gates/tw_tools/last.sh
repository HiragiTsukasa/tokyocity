#!/bin/bash
# the last checks on the final code, three lanes at a time
export ROOT=/tmp/claude-0/s/543019230490/scratchpad/tw/freeze TWROOT=/tmp/claude-0/s/543019230490/scratchpad/tw/freeze NODE_USE_ENV_PROXY=1 NODE_PATH=$(npm root -g)
S=/tmp/claude-0/s/543019230490/scratchpad; O=$S/tw/last; mkdir -p $O; rm -f $O/*
F="Warn\|trace-w"
A() { cd $S/tg/tools; timeout 200 node t_dem.js ochanomizu abort 10000 2>&1 | grep -v "$F" > $O/dem_abort.log; timeout 200 node t_dem.js ochanomizu 500 10000 2>&1 | grep -v "$F" > $O/dem_500.log; timeout 200 node t_dem.js kudan hang 15000 2>&1 | grep -v "$F" > $O/dem_hang.log
  cd $S/tw/tools; timeout 900 node boots.js mobile tokyo,hijiri,nihonbashi,ichigaya,nakameguro,shinobazu,odaiba,okutamako 2>/dev/null | grep '^{' > $O/boot_m.log; touch $O/A_done; }
B() { cd $S/tg/tools; for p in ochanomizu shibuya okutama; do timeout 240 node t_ground.js $p 2>&1 | grep -v "$F" > $O/ground_$p.log; done
  cd $S/tw/tools; for p in hijiri futako keiryu; do timeout 280 node roam.js last_$p $p --walks 40 2>&1 | grep -v "$F" > $O/roam_$p.log; done; touch $O/B_done; }
C() { cd $S/tg/tools; timeout 110 node t_lat2.mjs 2>&1 | grep -v "$F" > $O/lat.log; timeout 110 node t_drape.mjs 2>&1 | grep -v "$F" > $O/drape.log
  cd $S/tw/tools; for i in 1 24 47 70 93; do timeout 280 node tileseamf.mjs $(sed -n "${i},$((i+22))p" ../names.txt) 2>&1 | grep -v "$F" >> $O/seam.log; done; touch $O/C_done; }
A & B & C & wait; date -u > $O/all_done
