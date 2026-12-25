# usage: run.sh <name> <query> <waitMs> [--mobile] [--eval js]   (new code; ROOT=… for another checkout)
export ROOT=${ROOT:-/tmp/claude-0/s/543019230490/scratchpad/wt/cell-worker} NODE_USE_ENV_PROXY=1 NODE_PATH=$(npm root -g)
cd /tmp/claude-0/s/543019230490/scratchpad/tools
n=$1; shift
timeout ${T:-110} node shot.js ../cw/shots/$n "$@" 2>&1 | grep -v "GPU stall" | cut -c1-${W:-1800}
