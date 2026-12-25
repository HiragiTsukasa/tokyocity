#!/bin/bash
# takes over from queue3.sh once the probes are done
S=/tmp/claude-0/s/543019230490/scratchpad; cd $S/rw/tools; export NODE_PATH=$(npm root -g) NODE_USE_ENV_PROXY=1 NODE_NO_WARNINGS=1; O=$S/rw/out
while [ ! -f $O/probes.done ]; do sleep 1; done
for n in $(pgrep -f "rw/tools/queue3.sh"); do tr '\0' ' ' < /proc/$n/cmdline | grep -q "bash.*rw/tools/queue3.sh" && kill $n; done
sleep 1; for n in $(pgrep -x node); do tr '\0' ' ' < /proc/$n/cmdline | grep -q "^node route.js b r_b.json" && kill $n; done; sleep 2
timeout 300 node route.js s3 r_s2.json --only miyashita,tamagawadori --speed 2 --pics 2 --views 0 > $O/route_s3.log 2>&1; date >> $O/route_s3.log
timeout 1000 node route.js b r_b.json --speed 3 --pics 3 --views 1 > $O/route_b.log 2>&1; date >> $O/route_b.log
timeout 1000 node route.js c r_c.json --speed 3 --pics 3 --views 1 > $O/route_c.log 2>&1; date >> $O/route_c.log
(cd $S/td/tools; timeout 420 node t_traffic.js hijiri --secs 40 --seed 7 --plateau 1 --list > $O/traffic_hijiri.log 2>&1; timeout 420 node t_traffic.js takaosanguchi --secs 40 --seed 7 --plateau 1 --list > $O/traffic_takao.log 2>&1)
(cd $S/tw/tools; timeout 420 node roam.js rw_azuma azuma --plateau 1 --mobile --walks 160 --seed 11 > $O/roam_azuma.log 2>&1; timeout 420 node roam.js rw_chidori chidori --plateau 1 --walks 160 --seed 12 > $O/roam_chidori.log 2>&1)
timeout 1200 node survey.js 神田,有楽町,新橋,目黒,恵比寿,新大久保,高田馬場,池袋,大塚,両国,錦糸町,飯田橋,中野,高円寺,蒲田,中目黒 > $O/survey.log 2>&1; date >> $O/survey.log
touch $O/queue5.done
