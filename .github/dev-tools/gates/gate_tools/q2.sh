#!/bin/bash
# sequential queue 2: the UI flows on a desktop browser
export NODE_PATH=$(npm root -g) NODE_USE_ENV_PROXY=1 NODE_NO_WARNINGS=1
cd /tmp/claude-0/s/543019230490/scratchpad/gate/tools
timeout 900 node t_list.js desktop > ../out/list_desktop.log 2>&1
timeout 900 node t_ride.js desktop > ../out/ride_desktop.log 2>&1
timeout 1500 node t_map.js desktop > ../out/map_desktop.log 2>&1
echo "q2 done"
