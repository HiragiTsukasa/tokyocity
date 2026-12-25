#!/bin/bash
S=/tmp/claude-0/s/543019230490/scratchpad; cd $S/rw/tools; export NODE_PATH=$(npm root -g) NODE_USE_ENV_PROXY=1 NODE_NO_WARNINGS=1; O=$S/rw/out
while pgrep -f "^node (route.js b r_b.json|p.js s_water.js)" > /dev/null; do sleep 1; done
[ -s $O/water.log ] || timeout 420 node p.js s_water.js 35.70930,139.79790 --places 隅田川,千鳥ヶ淵,御茶ノ水,お台場,目黒川,奥多摩湖 --runs 4 --secs 5 > $O/water.log 2>&1; date >> $O/water.log
timeout 280 node p.js s_scan.js 35.66200,139.70130 --r 260 --tag scmiya > $O/scan_miya.log 2>&1; date >> $O/scan_miya.log
timeout 200 node p.js s_steps.js 35.67553,139.76393 -295,626.5,1.853 -280,630.8,-1.289 --tag yura --n 6 > $O/yura.log 2>&1; date >> $O/yura.log
timeout 600 node route.js c r_c.json --only takaosanguchi,okutama,hatonosu,todoroki,asukayama,gyoninzaka --speed 3 --pics 3 --views 1 > $O/route_c.log 2>&1; date >> $O/route_c.log
(cd $S/td/tools; timeout 240 node t_traffic.js takaosanguchi --secs 30 --seed 7 --plateau 1 --list > $O/traffic_takao.log 2>&1; timeout 240 node t_traffic.js dogenzaka --secs 30 --seed 7 --plateau 1 --list > $O/traffic_dogenzaka.log 2>&1)
timeout 300 node route.js m r_a.json --mobile --only miyamasu --speed 1 --pics 2 --views 1 > $O/route_m.log 2>&1; date >> $O/route_m.log
timeout 280 node p.js s_scan.js 35.69990,139.76420 --r 260 --tag scocha > $O/scan_ocha.log 2>&1; date >> $O/scan_ocha.log
timeout 600 node survey.js 神田,有楽町,新橋,目黒,恵比寿,高田馬場,池袋,錦糸町,中野,蒲田 > $O/survey.log 2>&1; date >> $O/survey.log
touch $O/queue8.done
