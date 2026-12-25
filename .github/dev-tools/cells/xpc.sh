#!/bin/bash
# crossing test of the gate over its 110 map tiles, old and new code side by side: xpc.sh <old root> <new root> <out dir>
S=/tmp/claude-0/s/543019230490/scratchpad; cd $S/cw/tools
(SIDE=old CR=$1 nice -n 19 node xpassc.mjs $(cat $S/tw/names.txt) --list > $3/xall_old.txt 2>&1) & (SIDE=new CR=$2 nice -n 19 node xpassc.mjs $(cat $S/tw/names.txt) --list > $3/xall_new.txt 2>&1) & wait
diff $3/xall_old.txt $3/xall_new.txt > $3/xall.diff && echo SAME || echo DIFFERENT
