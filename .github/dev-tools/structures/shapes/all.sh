#!/bin/bash
# Everything that depends on the level lines, one step after the other (about 100 minutes on one core of a busy machine, in the background):
#   nohup nice -n 15 ./all.sh [first step] > all.out 2>&1 &
# SKIP="rail" leaves steps out (rail or road: their supports of the run before stay, shapes.mjs ties their heads to the new lines)
# steps: edges chains ctx land own rail road foot names stairs shapes test check columns contradictions; a step that fails stops the run. Logs: work/<step>.log
# (NODE_OPTIONS keep node to one core)
# PY = python with numpy, scipy, pyproj; NODE_USE_ENV_PROXY=1 lets node ask for elevation tiles through a proxy
set -u; D=$(cd "$(dirname "$0")" && pwd); W=${SHAPES_WORK:-$D/../../work}; PY=${PY:-python3}; export NODE_USE_ENV_PROXY=1 NODE_OPTIONS="--max-semi-space-size=64 --v8-pool-size=1"; on=${1:-edges}; go=0
step() { local n=$1; shift; [ "$n" = "$on" ] && go=1; [ $go = 1 ] || return 0; case " ${SKIP:-} " in *" $n "*) echo "$n left out"; return 0;; esac; local t=$SECONDS; echo "$(date -u +%H:%M:%S) $n"; "$@" > "$W/$n.log" 2>&1 || { echo "$n FAILED, see $W/$n.log"; tail -5 "$W/$n.log"; exit 1; }; echo "  done in $((SECONDS - t)) s"; }
foot() { node "$D/footscan.mjs" && "$PY" -I -B "$D/footscan.py"; }
step edges "$PY" -I -B "$D/edges.py"; step chains node "$D/chains.mjs"; case "$go ${SKIP:-} " in 1*" rail "*|1*" road "*) echo older > "$W/lines_used.txt";; esac; step ctx node "$D/ctx.mjs"; step land bash "$D/build_land.sh"; step own node "$D/own.mjs"
step rail node "$D/bents.mjs" rail; step road node "$D/bents.mjs" road; step foot foot; step names node "$D/names.mjs"; step stairs node "$D/stairs.mjs"
step shapes node "$D/shapes.mjs"; step test node "$D/test_shapes.mjs"; step check node "$D/check_lines.mjs"; step columns node "$D/columns.mjs"; step contradictions node "$D/contradictions.mjs"; echo "$(date -u +%H:%M:%S) all done"
