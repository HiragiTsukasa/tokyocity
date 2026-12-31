#!/bin/bash
# Smoke of the release candidate before the push: boots rc/ (query v=12) with the controls suite and the travel-list suite, each through the browser queue.
S=/tmp/claude-0/s/543019230490/scratchpad; O=$S/rel/v12; export NODE_NO_WARNINGS=1 NODE_PATH=$(npm root -g) NODE_USE_ENV_PROXY=1
cd $S/rally/land2/suite || exit 2
for t in t_ctl t_list; do
  echo "$(date -u +%T) queue $t" >> $O/smoke.log
  $S/perffix/run.sh dense env ROOT=$O/rc VQ=v=12 node $t.js mobile > $O/smoke_$t.out 2>&1; echo "$(date -u +%T) $t rc=$?" >> $O/smoke.log
done
echo "$(date -u +%T) smoke finished" >> $O/smoke.log
