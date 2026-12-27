#!/bin/bash
D=/tmp/claude-0/s/543019230490/scratchpad/sfl; PY=/tmp/claude-0/s/543019230490/scratchpad/st/st-levels/venv/bin/python; : > $D/out/terr.jsonl
for t in $(cat $D/tiles.txt); do for k in $(seq 400); do [ -s $D/rast/$t.bin ] && break; grep -q "^$t \(none\|ERR\)" $D/out/rast.log && break; grep -q ^END $D/out/rast.log && break; sleep 5; done; sleep 0.3; nice -n 5 $PY terr.py $t >> $D/out/terr.jsonl 2>> $D/out/terr.err; echo $t >> $D/out/terr.log; done; echo END >> $D/out/terr.log
