#!/bin/bash
# all landmark files (or the keys given): build_land.sh [key,key]
D=$(cd "$(dirname "$0")" && pwd); S=$(node -e "import('$D/lib/geo.mjs').then(g => console.log(g.ROOT))"); M=${SHAPES_DIR:-$S/sd-shapes}
nice -n 15 node $D/landmarks.mjs $S/st-bridges/landmarks/ $M/work/ctx/ $M/out/data/struct/landmarks/ $1
