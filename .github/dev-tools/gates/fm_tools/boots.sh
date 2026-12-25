#!/bin/bash
# boots.sh "lat,lon lat,lon …" [root]: fresh boots, one after the other; prints time to ready, page errors and warnings
. ./env.sh; export ROOT=${2:-$WT}
for at in $1; do
  node srv.js --at $at --port 7492 --q mid --w 900 --h 560 $3 > ../out/boot.log 2>&1 & P=$!
  for k in $(seq 1 140); do grep -q booted ../out/boot.log && break; kill -0 $P 2>/dev/null || break; sleep 1; done
  echo "$at $(cat ../out/boot.log | head -3 | cut -c1-300) $(./rc.sh '{"op":"settle"}' 7492) $(./rc.sh '{"op":"errs"}' 7492 | cut -c1-600)"
  ./rc.sh '{"op":"quit"}' 7492 > /dev/null; wait $P 2>/dev/null
done
