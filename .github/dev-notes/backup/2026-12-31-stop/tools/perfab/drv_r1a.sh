#!/bin/bash
cd /tmp/claude-0/s/543019230490/scratchpad/perfab/tools; export NODE_USE_ENV_PROXY=1 NODE_NO_WARNINGS=1 NODE_PATH=$(npm root -g)
while read -r line; do [ -f stop_r1a ] && break; [ -z "$line" ] && continue
  echo "$(date -u +%T) $(cut -d' ' -f1-3 /proc/loadavg) :: $line" >> r1a.log
  timeout 420 node run.js $line >> r1a.out 2>&1
done < queue_r1a.txt
echo "finished $(date -u +%T)" >> r1a.log
