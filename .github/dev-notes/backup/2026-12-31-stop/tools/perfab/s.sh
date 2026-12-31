cd /tmp/claude-0/s/543019230490/scratchpad/perfab/tools
export NODE_USE_ENV_PROXY=1 NODE_NO_WARNINGS=1 NODE_PATH=$(npm root -g)
until grep -q rdone r.log; do sleep 1; done
for p in okutama shinjuku; do for v in pub now; do timeout 200 node attr.js $v $p mid attr3; sleep 3; done; done
cp -r ../nowF ../nowX; sed -i 's/^export function keepOff(builder, cell) {/&\n  return;/' ../nowX/js/housetops.js
ROOT=/tmp/claude-0/s/543019230490/scratchpad/perfab/nowX timeout 200 node ../../fo/tools/sums.mjs cells > sums_nowX.txt 2>&1; echo sdone
