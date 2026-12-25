S=/tmp/claude-0/s/543019230490/scratchpad; export NODE_PATH=$(npm root -g) NODE_USE_ENV_PROXY=1 NODE_NO_WARNINGS=1; cd $S/cw3
for c in 4 1; do for r in s21 s14 s14 s21 s21 s14; do echo "load $(cut -d' ' -f1 /proc/loadavg)"; ROOT=$S/cw/snap/$r timeout 280 node steps.js $c 2>&1 | cut -c1-400; done; done; echo ab done
