#!/bin/bash
# runs the jobs in ss/q/*.sh one after the other, lowest name first (one browser at a time); output of each in ss/q/done/<name>.out
Q=/tmp/claude-0/s/543019230490/scratchpad/ss/q
export NODE_PATH=$(npm root -g) NODE_USE_ENV_PROXY=1 NODE_NO_WARNINGS=1
export ROOT=${ROOT:-/tmp/claude-0/s/543019230490/scratchpad/wt/struct-shapes}
export T=/tmp/claude-0/s/543019230490/scratchpad/ss/tools O=/tmp/claude-0/s/543019230490/scratchpad/ss/out2
while [ ! -e $Q/STOP ]; do
  j=$(ls $Q/*.sh 2>/dev/null | sort | head -1)
  if [ -z "$j" ]; then sleep 3; continue; fi
  n=$(basename $j .sh); echo "$(date -u +%H:%M:%S) start $n" >> $Q/log
  (cd $T && bash $j) > $Q/done/$n.out 2>&1
  mv $j $Q/done/; echo "$(date -u +%H:%M:%S) end $n" >> $Q/log
done
