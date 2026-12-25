#!/bin/bash
# run_probe.sh <out> <probe.js> <root[,root…]> <parallel> "<extra options>" place … : a probe for several copies of the game and places
export NODE_USE_ENV_PROXY=1 NODE_PATH=$(npm root -g); D=/tmp/claude-0/s/543019230490/scratchpad/td; OUT=$1; PR=$2; ROOTS=$3; N=$4; EX=$5; shift 5; cd $D/tools; rm -f $OUT.part.*; : > $OUT
for p in "$@"; do for r in ${ROOTS//,/ }; do echo "$r $p"; done; done | EX="$EX" OUT=$OUT PR=$PR D=$D xargs -P $N -L 1 sh -c 'ROOT=$D/$0 timeout 1500 node probe.js $1 ../probes/$PR $EX > $OUT.part.$0.$1 2>&1'
for p in "$@"; do for r in ${ROOTS//,/ }; do echo "== $r"; grep -v "UNDICI\|trace-warn" "$OUT.part.$r.$p" | cut -c1-900; done; done > $OUT.tmp; mv $OUT.tmp $OUT; rm -f $OUT.part.*; echo "(end)" >> $OUT
