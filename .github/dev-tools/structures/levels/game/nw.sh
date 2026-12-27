#!/bin/bash
# nw.sh <name> [root]: nwalk over all 40 places in 3 parts → ../out/nw_<name>.txt
. /tmp/claude-0/s/543019230490/scratchpad/sfl/tools/env.sh; export ROOT=${2:-$ROOT}
for k in 0 1 2; do (node nwalk.mjs $(awk "NR%3==$k" ../nw_places.txt) > ../out/nw_$1_$k.txt 2>&1) & done; wait; cat ../out/nw_$1_?.txt > ../out/nw_$1.txt; grep -c "STUCK\|WRONG" ../out/nw_$1.txt; grep ALL ../out/nw_$1.txt
