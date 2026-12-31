cd /tmp/claude-0/s/543019230490/scratchpad/perfab/tools
export NODE_USE_ENV_PROXY=1 NODE_NO_WARNINGS=1 NODE_PATH=$(npm root -g)
for p in tokyo shibuya setagaya; do for v in pub now; do timeout 200 node attr.js $v $p mid attr; sleep 3; NOPROF=1 timeout 200 node attr.js ${v}T $p mid tri; sleep 3; done; done
for v in pub now; do timeout 300 node run.js $v tokyo mid prof --draws 0 --walk 40 --prof walk_$v; sleep 3; done; echo attrdone
