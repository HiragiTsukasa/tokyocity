#!/bin/bash
# usage: open_same.sh "name lat lon" …   → on one and the same state of the game: what the old code says of every model, the new code on this thread, and the new code in the worker
cd /tmp/claude-0/s/543019230490/scratchpad/cw; export W=60000 T=${T:-260} ROOT=${NEW:-/tmp/claude-0/s/543019230490/scratchpad/cw/snap/s3}
E="$(cat tools/open_same.txt)"
for a in "$@"; do set -- $a
  tools/run.sh os_$1 "autostart=1&nosave=1&q=${Q:-low}&lat=$2&lon=$3" 9000 --mobile --eval "$E" > out/os_$1.txt 2>&1
  echo "$1 $(grep -h "\[eval" out/os_$1.txt | cut -c1-900) $(grep -h -i "error" out/os_$1.txt | grep -v "\[eval" | head -3)"
done
