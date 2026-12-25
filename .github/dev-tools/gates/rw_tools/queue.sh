#!/bin/bash
# runs the remaining checks one after the other (one browser at a time)
S=/tmp/claude-0/s/543019230490/scratchpad; cd $S/rw/tools; export NODE_PATH=$(npm root -g) NODE_USE_ENV_PROXY=1 NODE_NO_WARNINGS=1; O=$S/rw/out
while [ ! -f $O/route_a.done ]; do sleep 2; done
timeout 500 node route.js s r_s.json --speed 3 --pics 4 --views 0 > $O/route_s.log 2>&1; date >> $O/route_s.log
timeout 500 node route.js s2 r_s2.json --speed 3 --pics 4 --views 0 > $O/route_s2.log 2>&1; date >> $O/route_s2.log
timeout 1500 node arrive.js > $O/arrive.log 2>&1; date >> $O/arrive.log
timeout 1500 node route.js b r_b.json --speed 3 --pics 4 --views 1 > $O/route_b.log 2>&1; date >> $O/route_b.log
timeout 1500 node route.js c r_c.json --speed 3 --pics 4 --views 1 > $O/route_c.log 2>&1; date >> $O/route_c.log
touch $O/queue.done
