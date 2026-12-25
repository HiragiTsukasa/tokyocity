#!/bin/bash
S=/tmp/claude-0/s/543019230490/scratchpad; cd $S/rw/tools; export NODE_PATH=$(npm root -g) NODE_USE_ENV_PROXY=1 NODE_NO_WARNINGS=1; O=$S/rw/out
timeout 300 node p.js s_open1.js 35.69973,139.76370 > $O/open1.log 2>&1; date >> $O/open1.log
timeout 400 node p.js s_steps.js -5930:2122 -5934,2122.4,1.75 -5933,2126,1.75 --tag miya > $O/miya.log 2>&1; date >> $O/miya.log
timeout 400 node p.js s_steps.js -5812:2467 -5812.5,2468.6,2.2 -5809,2466,2.6 --tag hika --n 8 > $O/hika.log 2>&1; date >> $O/hika.log
timeout 300 node p.js s_layers.js -5880:2608 -5873.7,2609.63 -5876,2608.5 -5878.7,2607.3 -5882,2608.9 -5887.7,2610.6 -5891,2611.7 -5899.1,2614 -5912.4,2627.8 -6007,2641 > $O/layers_shibuya.log 2>&1
touch $O/probes1.done
timeout 1200 node arrive.js --only=3,4,5,6,7,9,10,11,12,14,15,16,17,18,19,20,21,22,23,24 > $O/arrive.log 2>&1; date >> $O/arrive.log
timeout 300 node p.js s_cross.js -6080:-1866 -6080,-1866 -6080,-1861 -6056,-1868 -6377,-2278 --tag shokuan > $O/cross_shokuan.log 2>&1
timeout 300 node p.js s_cross.js -1945:-2310 -1944,-2310 -1951,-2305.6 -1176,-2291 -1061.6,-2299 --tag iida > $O/cross_iida.log 2>&1
touch $O/probes.done
timeout 1200 node route.js b r_b.json --speed 3 --pics 4 --views 1 > $O/route_b.log 2>&1; date >> $O/route_b.log
timeout 1200 node route.js c r_c.json --speed 3 --pics 4 --views 1 > $O/route_c.log 2>&1; date >> $O/route_c.log
touch $O/queue3.done
