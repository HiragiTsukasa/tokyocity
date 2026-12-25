#!/bin/bash
export NODE_PATH=$(npm root -g) NODE_USE_ENV_PROXY=1 NODE_NO_WARNINGS=1
cd /tmp/claude-0/s/543019230490/scratchpad/gate/tools
timeout 1500 node x_walkbytes.js ginza 35.6717 139.7650 35.67584 139.76927 mid > ../out/walk_ginza.log 2>&1
timeout 1500 node x_walkbytes.js kabukicho 35.6938 139.7016 35.6938 139.70824 mid > ../out/walk_kabukicho.log 2>&1
timeout 1500 node x_walkbytes.js shibuya 35.6595 139.7005 35.65765 139.69427 mid > ../out/walk_shibuya.log 2>&1
echo "q4 done" > ../out/q4.done
