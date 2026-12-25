#!/bin/bash
# run.sh area [args…]: one area after another, log per area
S=/tmp/claude-0/s/543019230490/scratchpad
export ROOT=$S/rf/stage NODE_USE_ENV_PROXY=1 NODE_PATH=$(npm root -g)
cd $S/rf/tools
IFS=',' read -ra L <<< "$1"; shift
for a in "${L[@]}"; do timeout 900 node rv.js $a "$@" 2>&1 | grep -v -i warning | grep -v trace-warn > $S/rf/out/$a$SUF.log; done
