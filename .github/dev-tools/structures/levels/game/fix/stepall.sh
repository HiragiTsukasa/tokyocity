#!/bin/bash
. /tmp/claude-0/s/543019230490/scratchpad/sfl/tools/env.sh
for r in "$@"; do export ROOT=${r#*=}; V=1 R=160 nice -n 5 node step.mjs $(cat ../places.txt) > ../out/step_${r%%=*}.txt 2>&1; done
