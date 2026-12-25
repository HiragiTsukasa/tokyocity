#!/bin/bash
S=/tmp/claude-0/s/543019230490/scratchpad; cd $S/rw/tools; export NODE_PATH=$(npm root -g) NODE_USE_ENV_PROXY=1 NODE_NO_WARNINGS=1; O=$S/rw/out
while pgrep -f "^node t_traffic.js dogenzaka" > /dev/null; do sleep 1; done; date >> $O/traffic_dogenzaka.log
timeout 170 node p.js s_steps.js 35.65820,139.70060 -6016.6,2572,-0.102 -5818.5,2464.3,-2.72 --tag shibu --n 8 --run > $O/shibu.log 2>&1; date >> $O/shibu.log
timeout 240 node route.js m r_a.json --mobile --only miyamasu --speed 1 --pics 2 --views 1 > $O/route_m.log 2>&1; date >> $O/route_m.log
(cd $S/tb/tools; timeout 200 node t_slope.js rw_kudan kudan 12 --free 5 --r 260 --minrise 0.8 --min 3 > $O/slope_kudan.log 2>&1); date >> $O/slope_kudan.log
(cd $S/td/tools; timeout 200 node t_traffic.js takaosanguchi --secs 25 --seed 7 --plateau 1 --list > $O/traffic_takao.log 2>&1); date >> $O/traffic_takao.log
touch $O/queue11.done
