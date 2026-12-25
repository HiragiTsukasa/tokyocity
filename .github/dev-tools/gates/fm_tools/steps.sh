#!/bin/bash
. ./env.sh; cd rw; export ROOT=${1:-$WT} NODE_NO_WARNINGS=1
timeout 400 node p.js s_miya2.js -5930:2122 -5934,2122.4,1.75 -5933,2126,1.75 --tag n_miya > ../../out/n_miya.log 2>&1
timeout 400 node p.js s_steps.js 35.65820,139.70060 -6016.6,2572,-0.102 -5818.5,2464.3,-2.72 -5812.5,2468.6,2.2 -5809,2466,2.6 --tag n_shibu --n 8 --run > ../../out/n_shibu.log 2>&1
timeout 300 node p.js s_steps.js 35.67553,139.76393 -295,626.5,1.853 -280,630.8,-1.289 --tag n_yura --n 6 > ../../out/n_yura.log 2>&1
echo steps done
