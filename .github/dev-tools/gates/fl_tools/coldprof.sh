#!/bin/bash
# cold profiles (one pass per process), summed. usage: coldprof.sh place runs lines [root function]
rm -rf ../out/cpuprof_$1; mkdir -p ../out/cpuprof_$1
for i in $(seq $2); do HASH=0 REP=1 node --cpu-prof --cpu-prof-interval 500 --cpu-prof-dir=../out/cpuprof_$1 bench.mjs $1 2>&1 | grep cells | sed 's/each [0-9 ]*//' | cut -c1-160; done
node profsum.mjs $(ls ../out/cpuprof_$1/*.cpuprofile | paste -sd,) $3 ${4:-_buildGen}
