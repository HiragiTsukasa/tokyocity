#!/bin/bash
# sequential queue 3: re-verification on the final code
export NODE_PATH=$(npm root -g) NODE_USE_ENV_PROXY=1 NODE_NO_WARNINGS=1
cd /tmp/claude-0/s/543019230490/scratchpad/gate/tools
while pgrep -f "node t_mem.js" > /dev/null; do sleep 5; done
step() { echo "$(date -u +%T) start $1" >> ../out/q3.log; shift; "$@"; echo "$(date -u +%T) done (exit $?)" >> ../out/q3.log; }
step map_mobile   bash -c 'timeout 1800 node t_map.js mobile > ../out/map_mobile2.log 2>&1'
step save_mobile  bash -c 'timeout 1200 node t_save.js mobile > ../out/save_mobile2.log 2>&1'
step save_desktop bash -c 'timeout 1200 node t_save.js desktop > ../out/save_desktop2.log 2>&1'
step pass_shinjuku  bash -c 'timeout 1500 node t_pass.js shinjuku2 35.6896 139.7006 mid > ../out/pass_shinjuku2.log 2>&1'
step pass_kabukicho bash -c 'timeout 1500 node t_pass.js kabukicho2 35.6938 139.7016 mid > ../out/pass_kabukicho2.log 2>&1'
step col_kabukicho  bash -c 'timeout 1200 node t_col.js kabukicho2 "autostart=1&nosave=1&q=low&lat=35.6938&lon=139.7016&lite=0" 10 > ../out/col_kabukicho2.log 2>&1'
step live bash -c 'timeout 600 node t_boot.js live_tokyo_low "autostart=1&nosave=1&q=low&lat=35.68140&lon=139.76555" --live --wait 300000 > ../out/live_tokyo_low.log 2>&1'
step mapbytes bash -c 'timeout 900 node x_mapbytes.js > ../out/mapbytes.log 2>&1'
step matrix bash -c './matrix_main.sh m2 2 > ../out/m2.log 2>&1'
step shots bash -c 'timeout 2400 node final_shots.js > ../out/final_shots.log 2>&1'
echo "q3 done" >> ../out/q3.log
