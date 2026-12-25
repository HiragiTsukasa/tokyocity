#!/bin/bash
cd /tmp/claude-0/s/543019230490/scratchpad/tw/tools; export NODE_USE_ENV_PROXY=1 NODE_PATH=$(npm root -g)
rm -f ../af_done; : > ../af.log
for p in setagaya tokyo hijiri ichigaya nakameguro shinobazu odaiba okutamako; do timeout 200 node boots.js desktop $p mid "&plateau=0" 2>/dev/null | grep '^{' | sed 's/^/after  /' >> ../af.log; done
date -u >> ../af.log; touch ../af_done
