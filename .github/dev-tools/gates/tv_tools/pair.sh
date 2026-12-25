#!/bin/bash
# the same places with the code before and after, one after the other: pair.sh <out> <dev> place …
. /tmp/claude-0/s/543019230490/scratchpad/tv/tools/env.sh; OUT=$1; DEV=$2; shift 2; cd $S/fl/prof; rm -f $OUT.old $OUT.new
for r in 1 2; do for p in "$@"; do ROOT=$S/tv/oldfull timeout 300 node boot8.js --dev $DEV --q mid --plateau 0 --places $p >> $OUT.old 2>&1; ROOT=/home/user/tokyocity timeout 300 node boot8.js --dev $DEV --q mid --plateau 0 --places $p >> $OUT.new 2>&1; done; done; echo done >> $OUT.new
