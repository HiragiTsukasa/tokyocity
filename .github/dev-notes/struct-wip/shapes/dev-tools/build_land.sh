#!/bin/bash
# all landmark files (or the keys given): build_land.sh [key,key]
S=${STRUCT_SCRATCH:-/tmp/claude-0/s/543019230490/scratchpad/st}; D=$(cd "$(dirname "$0")" && pwd)
nice -n 15 node $D/landmarks.mjs $S/st-bridges/landmarks/ $S/sd-shapes/work/ctx/ $D/../data/struct/landmarks/ $1
