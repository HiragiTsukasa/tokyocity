#!/bin/bash
# merge the shared branch, check, boot at three places, push. usage: mergepush.sh [places]
. /tmp/claude-0/s/543019230490/scratchpad/fl/tools/env.sh
B=claude/dazzling-albattani-mkq9ta; W=$ROOT; P=${1:-tokyo,kudan,okutamaeki}
for try in 1 2 3; do
  for i in 1 2 3 4; do git -C $W fetch -q origin $B && break; sleep $((i*3)); done
  git -C $W log --oneline HEAD..FETCH_HEAD
  if [ -n "$(git -C $W log --oneline HEAD..FETCH_HEAD)" ]; then git -C $W merge --no-edit FETCH_HEAD || { echo CONFLICT; exit 1; }; fi
  for f in $W/js/*.js; do case $f in *tileworker.js|*terrainworker.js|*plateauworker.js) node --check $f || exit 1;; *) node --check --input-type=module < $f || { echo $f; exit 1; };; esac; done
  timeout 500 node boots.js mobile $P > ../out/boots_last.txt 2>&1; cat ../out/boots_last.txt | cut -c1-330
  if grep -q 'FAILED\|"err"' ../out/boots_last.txt || [ $(grep -c '"errors":0' ../out/boots_last.txt) -lt 3 ]; then echo "BOOT PROBLEM"; exit 1; fi
  if git -C $W push -q origin HEAD:$B; then echo pushed $(git -C $W rev-parse --short HEAD); exit 0; fi
  sleep 3
done
exit 1
