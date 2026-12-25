#!/bin/bash
# usage: run_props_all.sh <outfile> <root> [extra args…]   props of 8 places, two processes at a time
OUT=$1; export ROOT=$2; shift 2
export NODE_USE_ENV_PROXY=1 NODE_PATH=$(npm root -g)
cd "$(dirname "$0")"; : > "$OUT"
printf '%s\n' dogenzaka okutamaeki kudan kagurazaka tamacenter nihonbashi chidori takaosanguchi | xargs -P 2 -I{} sh -c 'node t_props.js {} --list '"$*"' > "'"$OUT"'.{}" 2>&1; cat "'"$OUT"'.{}" >> "'"$OUT"'"; rm -f "'"$OUT"'.{}"'
echo finished >> "$OUT"
