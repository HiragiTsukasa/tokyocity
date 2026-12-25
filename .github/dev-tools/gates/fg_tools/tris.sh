#!/bin/bash
# tris.sh: triangles of the scene, before and after, at four places (medium quality, phone screen)
export NODE_USE_ENV_PROXY=1 NODE_PATH=$(npm root -g)
cd /tmp/claude-0/s/543019230490/scratchpad/fg/tools
for r in $@; do ROOT=/tmp/claude-0/s/543019230490/scratchpad/fg/$r timeout 1000 node boot3.js 35.681236,139.767125 35.6595,139.7005 35.62941,139.42333 35.8093,139.0966 --mobile > ../out/tris_$(basename $r).log 2>&1; done
