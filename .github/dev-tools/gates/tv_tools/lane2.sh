#!/bin/bash
# after a5b.sh: slow link, then the load numbers of the other presets
. /tmp/claude-0/s/543019230490/scratchpad/tv/tools/env.sh
until grep -q "A5b done" $TV/out/a5b.log; do sleep 5; done
cd $S/fl/tools; timeout 1200 node trip.js tv300 --kbps 300 --to shibuya > $TV/out/a5_trip300.log 2>&1; echo "trip $?"
$TV/tools/b_load.sh 1 > $TV/out/b_load.log 2>&1; echo "load $?"
echo lane2 done
