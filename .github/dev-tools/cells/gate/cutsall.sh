#!/bin/bash
# cutsall.sh <root> <tag>  → cwg/dump/<tag>/<place>.json: openings at stations, arcades and streets
. /tmp/claude-0/s/543019230490/scratchpad/tv/tools/env.sh; export ROOT=$1 D=$S/cwg/dump/$2; mkdir -p $D
P="${PLACES:-kugayama:35.6881:139.5994 nakano:35.7058:139.6658 omori:35.5885:139.7280 hachioji:35.6557:139.3390 mitaka:35.7027:139.5607 tokyo:35.6814:139.7656 shibuya:35.6595:139.7005 asakusa:35.7118:139.7945 kitasenju:35.7497:139.8049 akabane:35.7780:139.7209}"
echo $P | tr ' ' '\n' | xargs -P ${PAR:-2} -I{} bash -c 'IFS=: read N A O <<< "$1"; timeout 400 node $S/cwg/tools/cuts.js $D/$N.json $A $O' _ {}
