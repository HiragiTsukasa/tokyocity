cd /tmp/claude-0/s/543019230490/scratchpad/perfab/tools
export NODE_USE_ENV_PROXY=1 NODE_NO_WARNINGS=1 NODE_PATH=$(npm root -g)
for v in now nowF nowP; do ROOT=/tmp/claude-0/s/543019230490/scratchpad/perfab/$v timeout 200 node ../../fo/tools/sums.mjs cells > sums_$v.txt 2>&1; done
for r in 1 2 3; do for v in now nowF nowP; do timeout 200 node run.js now tokyo mid fix_$v --root $v --walk 0 --draws 0; sleep 4; done; done
for v in pub now pub now; do timeout 200 node exp.js $v tokyo; done; echo fixdone
