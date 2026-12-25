#!/bin/bash
# run_matrix.sh <out prefix> <root> <places> [plateau] : every preset on both kinds of device, the devices in parallel
export NODE_USE_ENV_PROXY=1 NODE_PATH=$(npm root -g) ROOT=$2
cd /tmp/claude-0/s/543019230490/scratchpad/td/tools
for d in desktop mobile; do (timeout 3400 node t_matrix.js --dev $d --q low,mid,high --places $3 --plateau ${4:-0} > $1_$d.txt 2>&1) & done; wait
cat $1_desktop.txt $1_mobile.txt | grep -v "UNDICI\|trace-warn" | python3 -I mxsum.py
