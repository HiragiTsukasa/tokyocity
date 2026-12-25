#!/bin/bash
. /tmp/claude-0/s/543019230490/scratchpad/tv/tools/env.sh
cd $S/td/tools; export ROOT=/home/user/tokyocity; rm -f $TV/out/b_traffic.txt
for p in dogenzaka takaosanguchi sumida tokyo; do timeout 900 node t_traffic.js $p --secs 60 --only road 2>&1 | grep -v -i warning >> $TV/out/b_traffic.txt; done
for p in ochanomizu ichigayaeki; do timeout 900 node t_traffic.js $p --secs 60 --only train 2>&1 | grep -v -i warning >> $TV/out/b_traffic.txt; done; echo "traffic $?"
echo lane3c done
