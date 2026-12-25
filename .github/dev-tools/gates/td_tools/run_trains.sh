#!/bin/bash
# run_trains.sh <outfile> <root> [places…] : trains on their tracks, three at a time
export NODE_USE_ENV_PROXY=1 NODE_PATH=$(npm root -g) ROOT=$2 OUT=$1
cd /tmp/claude-0/s/543019230490/scratchpad/td/tools; : > "$1"; shift 2
P=("$@"); [ ${#P[@]} -eq 0 ] && P=(ochanomizu nippori mejiro takaosanguchi okutamaeki tamacenter ichigayaeki sumida dogenzaka)
printf '%s\n' "${P[@]}" | xargs -P 3 -I{} sh -c 'timeout 900 node t_traffic.js {} --secs 60 --only train --where 6 > '"$OUT"'.{} 2>&1; grep -v "UNDICI\|trace-warn" '"$OUT"'.{} >> '"$OUT"'; rm '"$OUT"'.{}'
echo finished >> "$OUT"
