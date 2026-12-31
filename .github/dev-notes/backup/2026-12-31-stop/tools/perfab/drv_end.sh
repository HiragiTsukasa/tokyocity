cd /tmp/claude-0/s/543019230490/scratchpad/perfab/tools
export NODE_USE_ENV_PROXY=1 NODE_NO_WARNINGS=1 NODE_PATH=$(npm root -g)
while [ ! -e stop_end ] && [ -s queue_end.txt ]; do l=$(head -1 queue_end.txt); sed -i 1d queue_end.txt; echo "$(date -u +%T) $(cut -d' ' -f1-3 /proc/loadavg) $(ps -eo pcpu,comm --sort=-pcpu | sed -n 2p) :: $l"; timeout 420 node run.js $l; sleep 6; done; echo finished
