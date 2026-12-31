cd /tmp/claude-0/s/543019230490/scratchpad/perfab/tools
export NODE_USE_ENV_PROXY=1 NODE_NO_WARNINGS=1 NODE_PATH=$(npm root -g)
until grep -q finished drv2.log; do sleep 1; done
for r in 1 2; do for p in tokyo shibuya; do for v in pub now; do SAVE=boot_${v}_${p}_$r timeout 200 node attr.js $v $p mid attr2; sleep 3; done; done; done; echo attr2done
cp queue_rest.txt queue.txt; bash drv.sh > drv3.log 2>&1; echo alldone
