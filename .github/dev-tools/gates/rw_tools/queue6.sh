#!/bin/bash
# after route b: scans, mountain roads, traffic on slopes, phone walk
S=/tmp/claude-0/s/543019230490/scratchpad; cd $S/rw/tools; export NODE_PATH=$(npm root -g) NODE_USE_ENV_PROXY=1 NODE_NO_WARNINGS=1; O=$S/rw/out
while pgrep -f "^node route.js b r_b.json" > /dev/null; do sleep 1; done; date >> $O/route_b.log
timeout 280 node p.js s_scan.js 35.66200,139.70130 --r 260 --tag scmiya > $O/scan_miya.log 2>&1; date >> $O/scan_miya.log
timeout 280 node p.js s_scan.js 35.69990,139.76420 --r 260 --tag scocha > $O/scan_ocha.log 2>&1; date >> $O/scan_ocha.log
timeout 700 node route.js c r_c.json --only takaosanguchi,okutama,hatonosu,todoroki,asukayama,gyoninzaka --speed 3 --pics 3 --views 1 > $O/route_c.log 2>&1; date >> $O/route_c.log
(cd $S/td/tools; timeout 300 node t_traffic.js takaosanguchi --secs 30 --seed 7 --plateau 1 --list > $O/traffic_takao.log 2>&1; timeout 300 node t_traffic.js dogenzaka --secs 30 --seed 7 --plateau 1 --list > $O/traffic_dogenzaka.log 2>&1)
timeout 400 node route.js m r_a.json --mobile --only miyamasu,sotobori2 --speed 1 --pics 2 --views 1 > $O/route_m.log 2>&1; date >> $O/route_m.log
(cd $S/tw/tools; timeout 400 node roam.js rw_azuma azuma --plateau 1 --walks 160 --seed 11 > $O/roam_azuma.log 2>&1)
timeout 900 node survey.js 神田,有楽町,新橋,目黒,恵比寿,高田馬場,池袋,錦糸町,中野,蒲田 > $O/survey.log 2>&1; date >> $O/survey.log
touch $O/queue6.done
