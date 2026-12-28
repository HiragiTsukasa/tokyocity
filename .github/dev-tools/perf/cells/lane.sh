# alternating runs at one place: lane.sh place (pub once, then now and mine in turn, 3 pairs), each under the lock
cd /tmp/claude-0/s/543019230490/scratchpad/perfab/tools; export NODE_USE_ENV_PROXY=1 NODE_NO_WARNINGS=1 NODE_PATH=$(npm root -g); p=$1
r() { flock -w 3400 /tmp/claude-0/s/543019230490/scratchpad/perffix/browser.lock timeout 235 node run.js $1 $p mid cells_$2 $3 --start 1 > /dev/null 2>> /tmp/claude-0/s/543019230490/scratchpad/perffix/perf-cells/pairs.err; }
if [ -n "$2" ]; then r now mine "--root perfcellsA"; exit; fi
r now mine "--root perfcellsA"; r now now; r pub pub; r now now; r now mine "--root perfcellsA"; r now mine "--root perfcellsA"; r now now; echo done $p >> /tmp/claude-0/s/543019230490/scratchpad/perffix/perf-cells/pairs.err
