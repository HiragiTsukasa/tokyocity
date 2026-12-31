#!/bin/bash
# q.sh <file with arguments per line>: one lock per run
S=/tmp/claude-0/s/543019230490/scratchpad; cd $S/perffix/perf-tiles/bt; export NODE_USE_ENV_PROXY=1 NODE_NO_WARNINGS=1 NODE_PATH=$(npm root -g)
while read -r l; do flock -w 7000 $S/perffix/browser.lock timeout 235 node run.js $l < /dev/null; done < $1
