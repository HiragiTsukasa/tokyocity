#!/bin/bash
# jall2.sh <prefix> <root>: joints.mjs over tiles.txt, 3 processes, resumable (tiles with a SUM line are kept); result <prefix>_<tile>.nd
cd /tmp/claude-0/s/543019230490/scratchpad/sd2; export ROOT=$2 PX=$1
one(){ f=${PX}_$1.nd; grep -q '"SUM"' $f 2>/dev/null && return; timeout 500 node joints.mjs "$2" 1000 2>/dev/null | sed "s/\"nm\":\"[^\"]*\"/\"nm\":\"$1\"/" > $f; }; export -f one
xargs -P ${NP:-3} -L 1 bash -c 'one $0 $1' < tiles.txt; echo done $PX
