#!/bin/bash
# the end of the gate on the final code: generated buildings, touch walk, map, save, street bot at three areas, six boots
. /tmp/claude-0/s/543019230490/scratchpad/tv/tools/env.sh
(cd $S/tg/tools; timeout 1200 node t_misc.js buildings shibuya,kagurazaka,setagaya,tamacenter,okutamaeki > $TV/out/e_buildings.log 2>&1; echo "buildings $?"; tail -1 $TV/out/e_buildings.log | cut -c1-220) &
(cd $TV/tools; ./a4_1.sh end shibuya:35.6595:139.7005 ginza:35.6717:139.765 meguro5:35.63269:139.70839) &
wait
cd $TV/tools; timeout 1200 node t_walk3.js touch > $TV/out/e_walk_touch.log 2>&1; echo "walk touch $?"; tail -2 $TV/out/e_walk_touch.log | cut -c1-200
echo lane_end done
