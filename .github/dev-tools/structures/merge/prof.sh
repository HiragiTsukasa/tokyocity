S=/tmp/claude-0/s/543019230490/scratchpad; export NODE_PATH=$(npm root -g) NODE_USE_ENV_PROXY=1 NODE_NO_WARNINGS=1; cd $S/cw/tools
for r in ${RUNS:-1 2 3}; do for v in ${VS:-cw new}; do ROOT=$S/sm/snap/$v timeout 300 node startcost.js ${v}_shibuya --place shibuya --runs 1 --prof $S/sm/out/p_${v}_$r; done; done
