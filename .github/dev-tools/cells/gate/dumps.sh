#!/bin/bash
# dumps.sh <root> <tag>  → cwg/dump/<tag>/<place>.json at 12 places
. /tmp/claude-0/s/543019230490/scratchpad/tv/tools/env.sh; export ROOT=$1 D=$S/cwg/dump/$2; mkdir -p $D
P="${PLACES:-tokyo:35.6814:139.7656 shibuya:35.6595:139.7005 dogenzaka:35.6579:139.6972 ochanomizu:35.7003:139.7653 kabukicho:35.6938:139.7016 nakameguro:35.6443:139.6990 sumida:35.7106:139.7975 odaiba:35.6296:139.7756 ueno:35.7120:139.7760 ichigaya:35.6920:139.7365 hachioji:35.6557:139.3390 okutama:35.8093:139.0967}"
echo $P | tr ' ' '\n' | xargs -P ${PAR:-2} -I{} bash -c 'IFS=: read N A O <<< "$1"; timeout 500 node $S/cwg/tools/dump.js $D/$N.json $A $O' _ {}
