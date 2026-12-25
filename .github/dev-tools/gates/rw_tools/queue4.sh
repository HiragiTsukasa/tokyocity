#!/bin/bash
# takes over from queue3.sh once the probes are done
S=/tmp/claude-0/s/543019230490/scratchpad; cd $S/rw/tools; export NODE_PATH=$(npm root -g) NODE_USE_ENV_PROXY=1 NODE_NO_WARNINGS=1; O=$S/rw/out
while [ ! -f $O/probes.done ]; do sleep 1; done
for n in $(pgrep -f "rw/tools/queue3.sh"); do tr '\0' ' ' < /proc/$n/cmdline | grep -q "bash.*rw/tools/queue3.sh" && kill $n; done
sleep 1; for n in $(pgrep -x node); do tr '\0' ' ' < /proc/$n/cmdline | grep -q "^node route.js b r_b.json" && kill $n; done; sleep 2
timeout 1500 node route.js b r_b.json --speed 3 --pics 3 --views 1 > $O/route_b.log 2>&1; date >> $O/route_b.log
timeout 1500 node route.js c r_c.json --speed 3 --pics 3 --views 1 > $O/route_c.log 2>&1; date >> $O/route_c.log
timeout 1200 node survey.js 神田,秋葉原,御徒町,上野,鶯谷,有楽町,新橋,浜松町,目黒,恵比寿,新大久保,高田馬場,池袋,大塚,王子,両国,錦糸町,亀戸,飯田橋,水道橋,中野,高円寺,吉祥寺,蒲田,中目黒,北千住 > $O/survey.log 2>&1; date >> $O/survey.log
touch $O/queue4.done
