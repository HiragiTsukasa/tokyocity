#!/bin/bash
# A5, browser part: map taps on the bridges, keyboard walks at openings (one browser)
. /tmp/claude-0/s/543019230490/scratchpad/tv/tools/env.sh
cd $TV/tools; timeout 900 node t_yume.js > $TV/out/b_yume.log 2>&1; echo "yume $?"
cd $S/fm/tools/rw
timeout 600 node p.js s_miya2.js -5930:2122 -5934,2122.4,1.75 -5933,2126,1.75 --tag tv_miya > $TV/out/b_miya.log 2>&1; echo "miya $?"
timeout 600 node p.js s_steps.js 35.65820,139.70060 -6016.6,2572,-0.102 -5818.5,2464.3,-2.72 -5812.5,2468.6,2.2 -5809,2466,2.6 --tag tv_shibu --n 8 --run > $TV/out/b_shibu.log 2>&1; echo "shibu $?"
timeout 400 node p.js s_steps.js 35.67553,139.76393 -295,626.5,1.853 -280,630.8,-1.289 --tag tv_yura --n 6 > $TV/out/b_yura.log 2>&1; echo "yura $?"
timeout 400 node p.js s_scan.js 35.6620,139.7013 --tag tv_sc > $TV/out/b_scan.log 2>&1; echo "scan $?"
echo A5b done
