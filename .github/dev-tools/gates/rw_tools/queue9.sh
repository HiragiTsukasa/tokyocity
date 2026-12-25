#!/bin/bash
S=/tmp/claude-0/s/543019230490/scratchpad; cd $S/rw/tools; export NODE_PATH=$(npm root -g) NODE_USE_ENV_PROXY=1 NODE_NO_WARNINGS=1; O=$S/rw/out
while pgrep -f "^node route.js c r_c.json" > /dev/null; do sleep 1; done; date >> $O/route_c.log
timeout 420 node p.js s_cv.js 35.67553,139.76393 > $O/cv.log 2>&1; date >> $O/cv.log
(cd $S/td/tools; timeout 240 node t_traffic.js takaosanguchi --secs 30 --seed 7 --plateau 1 --list > $O/traffic_takao.log 2>&1; timeout 240 node t_traffic.js dogenzaka --secs 30 --seed 7 --plateau 1 --list > $O/traffic_dogenzaka.log 2>&1)
timeout 300 node route.js m r_a.json --mobile --only miyamasu --speed 1 --pics 2 --views 1 > $O/route_m.log 2>&1; date >> $O/route_m.log
timeout 280 node p.js s_scan.js 35.69990,139.76420 --r 260 --tag scocha > $O/scan_ocha.log 2>&1; date >> $O/scan_ocha.log
touch $O/queue9.done
