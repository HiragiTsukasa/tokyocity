#!/bin/bash
# boots.sh <snap> x:z… : boots at each place, prints console errors → ../out/boots_<snap>.txt
. /tmp/claude-0/s/543019230490/scratchpad/sfl/tools/env.sh; export ROOT=/tmp/claude-0/s/543019230490/scratchpad/sfl/snap/$1; o=../out/boots_$1.txt; shift; : > $o; k=0
for p in "$@"; do k=$((k+1)); echo "== $p" >> $o; timeout 400 node pp.js cams.js $p v:boot$k:$p:1 >> $o 2>&1; done; echo done >> $o
