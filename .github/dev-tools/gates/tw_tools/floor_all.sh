#!/bin/bash
cd /tmp/claude-0/s/543019230490/scratchpad/tw/tools; export NODE_USE_ENV_PROXY=1 NODE_PATH=$(npm root -g)
for a in "$@"; do n=${a%%=*}; p=${a##*=}; timeout 300 nice -n 5 node floor.js fl_$n $p --list > ../shots/fl_$n.log 2>&1; done
echo finished > ../shots/fl_all.done
