#!/bin/bash
# profiles (prof.js) at the places of requirement 1 and 5 → ../out/<tag>/<place>.json + .log ; two at a time
TAG=$1; shift
export NODE_PATH=$(npm root -g) NODE_USE_ENV_PROXY=1 NODE_NO_WARNINGS=1
cd "$(dirname "$0")"; mkdir -p ../out/$TAG
run() { IFS=: read N R <<< "$1"; timeout 900 node prof.js $N ../out/$2/$N.json --q high --r ${R:-320} > ../out/$2/$N.log 2>&1; }
export -f run
printf '%s\n' "$@" | xargs -P 1 -I{} bash -c 'run "$@"' _ {} $TAG
echo "prof $TAG done"
