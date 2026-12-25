#!/bin/bash
. /tmp/claude-0/s/543019230490/scratchpad/tv/tools/env.sh
export NODE_OPTIONS="--require $TV/ver.cjs" ROOT=/home/user/tokyocity
cd $S/rf/tools
nice -n 8 timeout 1200 node pts.mjs > $TV/out/n_pts.log 2>&1; echo "pts $?"
nice -n 8 timeout 1200 node wl.mjs > $TV/out/n_wl.log 2>&1; echo "wl $?"
echo pts done
