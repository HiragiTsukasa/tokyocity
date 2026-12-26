#!/bin/bash
cd "$(dirname "$(readlink -f "$0")")"; . ./env.sh; rm -f ../out/cost.done; : > ../out/cost.txt
for r in 1 2 3; do for v in base n20; do echo "== $v $r load $(cut -d' ' -f1 /proc/loadavg)"; ROOT=/tmp/claude-0/s/543019230490/scratchpad/sr/snap/$v node cost5.js points_geo.json 久我山,東京,葛西,北千住,神田 cost5p.js; done; done >> ../out/cost.txt 2>&1; echo done > ../out/cost.done
