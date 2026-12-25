#!/bin/bash
# the gate's regression programs one after another against a snapshot: lane.sh <snapshot> <tag> "name|command" …
S=/tmp/claude-0/s/543019230490/scratchpad; export ROOT=$S/cw/snap/$1 T=$2; shift 2; . $S/tv/tools/env.sh; cd $S/gate/tools; mkdir -p $S/cw/out/$T
for j in "$@"; do IFS='|' read N C <<< "$j"; timeout ${LIM:-1500} node $C > $S/cw/out/$T/$N.log 2>&1; echo "$N exit $? | $(grep -c '^PASS' $S/cw/out/$T/$N.log) PASS $(grep -c '^FAIL' $S/cw/out/$T/$N.log) FAIL | $(grep '^==' $S/cw/out/$T/$N.log | tail -1 | cut -c1-200)"; done
echo lane done
