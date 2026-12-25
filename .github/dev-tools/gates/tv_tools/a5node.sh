#!/bin/bash
# A5, Node programs of the reviewers and fixers on the merged code, one after the other
. /tmp/claude-0/s/543019230490/scratchpad/tv/tools/env.sh
export NODE_OPTIONS="--require $TV/ver.cjs" ROOT=/home/user/tokyocity
T="nakameguro:35.64235,139.70108 kojimachi:35.67842,139.73705 ueno:35.72260,139.77920 shibuya:35.67392,139.68766 akihabara:35.69952,139.77316 shinjuku:35.68282,139.68897 azabu:35.64067,139.73304 tamacenter:35.62941,139.42333 okutamako:35.79381,139.05761 ichigaya:35.70800,139.74206 sumida:35.70060,139.79427 nihonbashi:35.68981,139.77559 meguro:35.63252,139.70836"
O=$TV/out
cd $S/fg/tools
nice -n 8 timeout 2400 node cross.mjs $T > $O/n_cross.log 2>&1; echo "cross $?"
nice -n 8 timeout 2400 node wave.mjs $T > $O/n_wave.log 2>&1; echo "wave $?"
nice -n 8 timeout 1800 node spikes.mjs ueno:35.71170,139.77440 azabu:35.65480,139.73400 kudan:35.69480,139.74760 shibuya:35.65880,139.70020 kojimachi:35.67842,139.73705 ichigaya:35.69624,139.73935 tamacenter:35.62941,139.42333 > $O/n_spikes.log 2>&1; echo "spikes $?"
nice -n 8 timeout 600 node xs.mjs -7022,3183 26 2 > $O/n_xs_osaka.log 2>&1; echo "osaka $?"
nice -n 8 timeout 600 node xs.mjs -6080,-1867.2 24 2 > $O/n_xs_shokuan.log 2>&1; echo "shokuan $?"
cd $S/fxt/tools
nice -n 8 timeout 600 node clear.mjs -5873.7,2609.6 719.7,-3073.7 -5765.1,2432.6 1172.5,5503.7 -5837.3,2466.4 692.7,-3369.6 > $O/n_clear.log 2>&1; echo "clear $?"
nice -n 8 timeout 2400 node piers.mjs tv > $O/n_piers.log 2>&1; echo "piers $?"
cd $S/fl/tools
RULE=2 nice -n 8 timeout 1800 node bridgefall_fix.mjs 14554/6451 14552/6450 > $O/n_bridgefall.log 2>&1; echo "bridgefall $?"
nice -n 8 timeout 1800 node carried.mjs 14554/6456 14552/6451 > $O/n_carried.log 2>&1; echo "carried $?"
echo NODE1 done
