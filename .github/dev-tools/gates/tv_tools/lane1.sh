#!/bin/bash
# after a6b.sh: the banks by touch, then memory over 8 travels and 10 map cycles
. /tmp/claude-0/s/543019230490/scratchpad/tv/tools/env.sh
until grep -q "A6b done" $TV/out/a6b.log; do sleep 5; done
cd $TV/tools; timeout 1200 node t_walk3.js touch shore > $TV/out/a6_walk_shore.log 2>&1; echo "walk shore $?"
cd $S/gate/tools; timeout 1800 node t_mem.js mobile > $TV/out/b_mem.log 2>&1; echo "mem $?"
echo lane1 done
