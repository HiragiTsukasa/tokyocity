#!/bin/bash
# run_pops.sh <out> <root> place … : visibility test of what appears and goes away, two at a time
export NODE_USE_ENV_PROXY=1 NODE_PATH=$(npm root -g) ROOT=$2 OUT=$1; cd /tmp/claude-0/s/543019230490/scratchpad/td/tools; shift 2; : > $OUT
printf '%s\n' "$@" | xargs -P 2 -I{} sh -c 'timeout 420 node probe.js {} ../probes/pops.js --q high > $OUT.{} 2>&1'
for p in "$@"; do grep -v "UNDICI\|trace-warn" "$OUT.$p" | cut -c1-520 >> $OUT; rm -f "$OUT.$p"; done
