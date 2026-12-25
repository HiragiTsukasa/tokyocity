#!/bin/bash
export NODE_PATH=$(npm root -g) NODE_USE_ENV_PROXY=1 NODE_NO_WARNINGS=1
cd /tmp/claude-0/s/543019230490/scratchpad/gate/tools
until grep -q "q5 done" ../out/q5.log 2>/dev/null; do sleep 5; done
ONLY=1 timeout 900 node x_walkbytes.js kabukicho_eseA 35.6938 139.7016 35.691817 139.707794 mid mobile > ../out/walk_kabukicho_eseA.log 2>&1
ONLY=1 STEP_M=15.04 STEP_MS=2200 timeout 900 node x_walkbytes.js kabukicho_eseB 35.6938 139.7016 35.691817 139.707794 mid mobile > ../out/walk_kabukicho_eseB.log 2>&1
ONLY=1 STEP_M=15.04 STEP_MS=2200 timeout 900 node x_walkbytes.js kabukicho_eseC 35.6938 139.7016 35.691817 139.707794 mid desktop > ../out/walk_kabukicho_eseC.log 2>&1
echo "q6 done" > ../out/q6.done
