#!/bin/bash
# after lane1.sh: the river at 御茶ノ水 from the bridges, the start after a failed boot, README numbers for buildings, props, traffic; banks with keys
. /tmp/claude-0/s/543019230490/scratchpad/tv/tools/env.sh
until grep -q "lane1 done" $TV/out/lane1.log; do sleep 5; done
cd $TV/tools; timeout 900 node pics.js hijiri_w,hijiri_e,ochabashi_e > $TV/out/pics_d.log 2>&1; echo "pics d $?"
cd $S/gate/tools; timeout 700 node t_fail.js mobile only=boot > $TV/out/a6_fail_boot3.log 2>&1; echo "fail boot $? $(grep '^==' $TV/out/a6_fail_boot3.log | tail -1)"
cd $S/tg/tools; timeout 500 node t_misc.js heights > $TV/out/b_heights.log 2>&1; echo "heights $?"
timeout 1200 node t_misc.js buildings shibuya,kagurazaka,setagaya,tamacenter,okutamaeki > $TV/out/b_buildings.log 2>&1; echo "buildings $?"
cd $S/td/tools; export ROOT=/home/user/tokyocity; ./run_props_all.sh $TV/out/b_props.txt $ROOT > /dev/null 2>&1; echo "props $?"
for p in dogenzaka takaosanguchi sumida tokyo; do timeout 900 node t_traffic.js $p --secs 60 --only road 2>&1 | grep -v -i warning >> $TV/out/b_traffic.txt; done; for p in ochanomizu ichigayaeki; do timeout 900 node t_traffic.js $p --secs 60 --only train 2>&1 | grep -v -i warning >> $TV/out/b_traffic.txt; done; echo "traffic $?"
cd $TV/tools; timeout 1200 node t_walk3.js keys shore > $TV/out/a6_walk_shore_keys.log 2>&1; echo "walk shore keys $?"
echo lane3 done
