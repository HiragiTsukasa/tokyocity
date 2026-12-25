#!/bin/bash
# vw.sh <prefix> "<name> <x> <z> <opts…>" …  : view.js at world coordinates (player there), two at a time
cd /tmp/claude-0/s/543019230490/scratchpad/tw/tools; export NODE_USE_ENV_PROXY=1 NODE_PATH=$(npm root -g)
pre=$1; shift
one() { set -- $2 $1; local pre=$1 n=$2 x=$3 z=$4; shift 4; local ll=$(node -e 'const x=+process.argv[1],z=+process.argv[2];console.log((35.6812-z/110946).toFixed(6)+","+(139.7671+x/90425).toFixed(6))' -- "$x" "$z"); timeout 175 node view.js ${pre}_$n $ll "$@" > ../shots/${pre}_$n.log 2>&1; }
export -f one
for a in "$@"; do printf '%s\0' "$a"; done | xargs -0 -P 2 -I{} bash -c 'one "$1" "$0"' $pre "{}"
for a in "$@"; do set -- $a; grep -v 'Warn\|trace-warn' ../shots/${pre}_$1.log | cut -c1-300; done
