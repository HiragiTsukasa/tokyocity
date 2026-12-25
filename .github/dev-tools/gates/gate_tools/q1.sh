#!/bin/bash
# sequential queue 1: collision at more places, then the street passability bot
export NODE_PATH=$(npm root -g) NODE_USE_ENV_PROXY=1 NODE_NO_WARNINGS=1
cd /tmp/claude-0/s/543019230490/scratchpad/gate/tools
timeout 580 node t_col.js ginza_gen "autostart=1&nosave=1&q=low&plateau=0&lat=35.6717&lon=139.7650" 10 > ../out/col_ginza_gen.log 2>&1
timeout 580 node t_col.js setagaya "autostart=1&nosave=1&q=low&lat=35.6465&lon=139.6530" 10 > ../out/col_setagaya.log 2>&1
timeout 580 node t_col.js kabukicho "autostart=1&nosave=1&q=low&lat=35.6938&lon=139.7016" 10 > ../out/col_kabukicho.log 2>&1
for P in "marunouchi 35.68140 139.76555" "ginza 35.6717 139.7650" "shinjuku 35.6896 139.7006" "kabukicho 35.6938 139.7016" "shibuya 35.6595 139.7005" "setagaya 35.6465 139.6530" "hachioji 35.6557 139.3390"; do
  set -- $P
  timeout 900 node t_pass.js $1 $2 $3 mid > ../out/pass_$1.log 2>&1
done
echo "q1 done"
