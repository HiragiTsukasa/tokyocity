#!/bin/bash
# the river at 御茶ノ水 after the change of the seats, the start after a failed boot
. /tmp/claude-0/s/543019230490/scratchpad/tv/tools/env.sh
until ! pgrep -f "node wetseat.js" > /dev/null; do sleep 3; done
cd $TV/tools; timeout 900 node wetseat.js ochanomizu:35.70010:139.76420 odaiba:35.6296:139.7756 kachidoki:35.6610:139.7740 nakameguro:35.6440:139.6990 tennozu:35.6225:139.7490 nihonbashi:35.68405:139.77445 > $TV/out/wetseat_after.log 2>&1; echo "wetseat after $?"
timeout 900 node pics.js hijiri_w,hijiri_e,ochabashi_e,jimbo > $TV/out/pics_d.log 2>&1; echo "pics d $?"
cd $S/gate/tools; timeout 700 node t_fail.js mobile only=boot > $TV/out/a6_fail_boot3.log 2>&1; echo "fail boot $? $(grep '^==' $TV/out/a6_fail_boot3.log | tail -1)"
echo lane3a done
