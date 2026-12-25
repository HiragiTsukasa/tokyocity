#!/bin/bash
# final smoke on the final code: controls, list travel, train ride (mobile), map travel (desktop), remaining passability
export NODE_PATH=$(npm root -g) NODE_USE_ENV_PROXY=1 NODE_NO_WARNINGS=1
cd /tmp/claude-0/s/543019230490/scratchpad/gate/tools
while pgrep -f "node x_walkbytes.js" > /dev/null; do sleep 5; done
step() { echo "$(date -u +%T) start $1" >> ../out/q5.log; shift; "$@"; echo "$(date -u +%T) done (exit $?)" >> ../out/q5.log; }
step ctl_mobile  bash -c 'timeout 900 node t_ctl.js mobile > ../out/ctl_mobile3.log 2>&1'
step ctl_desktop bash -c 'timeout 900 node t_ctl.js desktop > ../out/ctl_desktop3.log 2>&1'
step list_mobile bash -c 'timeout 900 node t_list.js mobile > ../out/list_mobile3.log 2>&1'
step ride_mobile bash -c 'timeout 900 node t_ride.js mobile > ../out/ride_mobile3.log 2>&1'
step map_desktop bash -c 'timeout 1500 node t_map.js desktop > ../out/map_desktop3.log 2>&1'
for P in "marunouchi 35.68140 139.76555" "ginza 35.6717 139.7650" "shibuya 35.6595 139.7005" "setagaya 35.6465 139.6530" "hachioji 35.6557 139.3390"; do
  set -- $P
  step pass_$1 bash -c "timeout 900 node t_pass.js ${1}3 $2 $3 mid > ../out/pass_${1}3.log 2>&1"
done
echo "q5 done" >> ../out/q5.log
