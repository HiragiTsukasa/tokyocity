#!/bin/bash
# A5, Node programs for the real buildings, the camera, invented heights and the railway survey
. /tmp/claude-0/s/543019230490/scratchpad/tv/tools/env.sh
export NODE_OPTIONS="--require $TV/ver.cjs" ROOT=/home/user/tokyocity TAG=tv GATE_CONC=2
O=$TV/out
cd $S/fl/tools; nice -n 8 timeout 600 node carried.mjs 14553/6454 > $O/n_carried_yume.log 2>&1; echo "carried $?"
cd $S/fm/tools
for g in shibuya,miyashita,yurakucho shinbashi,akihabara,tokyo tamacenter,iidabashi,ochanomizu odaiba,takao,okutama,higashiojima shinjuku,ueno,ikebukuro; do
  nice -n 8 timeout 900 node meas.mjs $g > $O/n_meas_${g%%,*}.log 2>&1; echo "meas $g $?"; done
nice -n 8 timeout 900 node cam.mjs miyashita,ochanomizu > $O/n_cam.log 2>&1; echo "cam $?"
nice -n 8 timeout 1200 node ram.mjs miyashita,shibuya,yurakucho,shinjuku 1500 > $O/n_ram.log 2>&1; echo "ram $?"
nice -n 8 timeout 900 node ram.mjs dogenzaka 2500 --slope > $O/n_ram_slope.log 2>&1; echo "ram slope $?"
nice -n 8 timeout 900 node est.mjs kokyo,akasaka,machida,ginza > $O/n_est.log 2>&1; echo "est $?"
cd $S/fxt/tools
nice -n 8 ./crossall.sh $ROOT tv 1; echo "crossall $?"
nice -n 8 ./xall.sh $ROOT tv; echo "xall $?"
echo NODE2 done
