#!/bin/bash
# holes_all.sh <prefix> <options> -- place|name=lat,lon …   : holes.js at many places, two at a time
cd /tmp/claude-0/s/543019230490/scratchpad/tw/tools; export NODE_USE_ENV_PROXY=1 NODE_PATH=$(npm root -g)
pre=$1; opts=$2; shift 2
one() { local n=${1%%=*} p=${1##*=}; timeout 400 nice -n 5 node holes.js $2_$n $p $3 > ../shots/$2_$n.log 2>&1; }
export -f one
for a in "$@"; do printf '%s\0' "$a"; done | xargs -0 -P 2 -I{} bash -c 'one "$0" "$1" "$2"' {} "$pre" "$opts"
echo finished >> ../shots/${pre}_all.done
