#!/bin/bash
# run_where.sh <outfile> <root> [places…] : road test with the misfits grouped by place, two at a time
export NODE_USE_ENV_PROXY=1 NODE_PATH=$(npm root -g) ROOT=$2 OUT=$1
cd /tmp/claude-0/s/543019230490/scratchpad/td/tools; : > "$1"; shift 2
P=("$@"); [ ${#P[@]} -eq 0 ] && P=(dogenzaka okutamaeki kudan takaosanguchi kagurazaka nihonbashi mejirodai sumida tamacenter ichigaya nakameguro)
printf '%s\n' "${P[@]}" | xargs -P 3 -I{} sh -c 'timeout 900 node t_traffic.js {} --secs 60 --only road --where 14 > '"$OUT"'.{} 2>&1; grep -v "UNDICI\|trace-warn" '"$OUT"'.{} >> '"$OUT"'; rm '"$OUT"'.{}'
echo finished >> "$OUT"
