#!/bin/bash
# before / after, one boot at a time: basecopy (before the stage) and the working copy
cd /tmp/claude-0/s/543019230490/scratchpad/tw/tools; export NODE_USE_ENV_PROXY=1 NODE_PATH=$(npm root -g)
rm -f ../ba_done; : > ../ba.log
for p in setagaya tokyo hijiri ichigaya nakameguro shinobazu odaiba okutamako; do
  for d in desktop; do
    ROOT=/tmp/claude-0/s/543019230490/scratchpad/tw/basecopy timeout 200 node boots.js $d $p mid "&plateau=0" 2>/dev/null | grep '^{' | sed 's/^/before /' >> ../ba.log
    timeout 200 node boots.js $d $p mid "&plateau=0" 2>/dev/null | grep '^{' | sed 's/^/after  /' >> ../ba.log
  done
done
date -u >> ../ba.log; touch ../ba_done
