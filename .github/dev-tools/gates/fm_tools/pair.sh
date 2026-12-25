#!/bin/bash
# pair.sh "lat,lon" area,area [tags]: the same views with the baseline and with my checkout, one browser after the other -> ../shots/{b,a}_<area>.jpg
. ./env.sh
for t in ${3:-b a}; do
  [ $t = b ] && export ROOT=$BASE || export ROOT=$WT
  node srv.js --at $1 --port 7491 --q mid --w 1000 --h 620 > ../out/srv_$t.log 2>&1 & P=$!
  for k in $(seq 1 140); do grep -q booted ../out/srv_$t.log && break; kill -0 $P 2>/dev/null || break; sleep 1; done
  ./area.sh $2 $t; ./rc.sh '{"op":"quit"}' > /dev/null; wait $P 2>/dev/null
done; echo pair done
