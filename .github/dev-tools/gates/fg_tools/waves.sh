#!/bin/bash
# waves.sh <root> <tag>: pavements (wave), mounds beside streets (spikes) and scarps by direction (sawdir) with the reviewer's programs
export NODE_USE_ENV_PROXY=1 NODE_PATH=$(npm root -g)
cd /tmp/claude-0/s/543019230490/scratchpad/fg/tools
T="nakameguro:35.64235,139.70108 kojimachi:35.67842,139.73705 ueno:35.72260,139.77920 shibuya:35.67392,139.68766 akihabara:35.69952,139.77316 shinjuku:35.68282,139.68897 azabu:35.64067,139.73304 tamacenter:35.62941,139.42333 okutamako:35.79381,139.05761 ichigaya:35.70800,139.74206 sumida:35.70060,139.79427 nihonbashi:35.68981,139.77559 meguro:35.63252,139.70836"
ROOT=$1 nice -n 5 node wave.mjs $T > ../out/wave_$2.log 2>&1
ROOT=$1 nice -n 5 node sawdir.mjs ueno:35.71170,139.77440 azabu:35.65480,139.73400 kudan:35.69480,139.74760 tamacenter:35.62941,139.42333 > ../out/sawdir_$2.log 2>&1
ROOT=$1 nice -n 5 node spikes.mjs ueno:35.71170,139.77440 azabu:35.65480,139.73400 kudan:35.69480,139.74760 shibuya:35.65880,139.70020 kojimachi:35.67842,139.73705 ichigaya:35.69624,139.73935 tamacenter:35.62941,139.42333 > ../out/spikes_$2.log 2>&1
