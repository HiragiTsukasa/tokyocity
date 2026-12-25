#!/bin/bash
# run_traffic_all.sh <outfile> <root>  : road + rail numbers at all places (two at a time)
export NODE_USE_ENV_PROXY=1 NODE_PATH=$(npm root -g) ROOT=${2:-/home/user/tokyocity}
cd /tmp/claude-0/s/543019230490/scratchpad/td/tools
: > "$1"
run() { timeout 900 node t_traffic.js "$1" --secs 60 --only "$2" 2>&1 | grep -v -i 'warning' >> "$OUT"; }
export OUT="$1"
( for p in dogenzaka kudan kagurazaka mejirodai tamacenter; do run $p road; done ) &
( for p in okutamaeki takaosanguchi nihonbashi sumida ichigaya tokyo; do run $p road; done ) &
wait
( for p in ochanomizu nippori mejiro takaosanguchi; do run $p train; done ) &
( for p in okutamaeki tamacenter ichigayaeki sumida; do run $p train; done ) &
wait
echo finished >> "$OUT"
