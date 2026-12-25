#!/bin/bash
# push.sh: merge the shared branch, check, boot at three places, push (fast-forward only)
export NODE_USE_ENV_PROXY=1 NODE_PATH=$(npm root -g) NODE_NO_WARNINGS=1
W=/tmp/claude-0/s/543019230490/scratchpad/wt/fix-tracks; B=claude/dazzling-albattani-mkq9ta; cd $W || exit 1
[ -z "$(git status --porcelain)" ] || { echo "not committed"; exit 1; }
for i in 1 2 3 4; do git fetch -q origin $B && break; sleep $((2**i)); done
git merge --no-edit FETCH_HEAD || { echo CONFLICT; git status --short | grep '^[AU][AU]'; exit 2; }
for f in js/*.js; do node --check $f || exit 3; done
grep -rn "from '\./[^']*'" js | grep -v "?v=4'" && { echo "import without ?v=4"; exit 3; }
[ "$1" = noboot ] || timeout 520 node /tmp/claude-0/s/543019230490/scratchpad/fxt/tools/br/boot3.js ${@} || { echo "BOOT FAILED"; exit 4; }
[ "$1" = nopush ] && exit 0
for i in 1 2 3 4; do git push origin HEAD:$B && { echo "pushed $(git rev-parse --short HEAD)"; exit 0; }; sleep $((2**i)); done
echo "PUSH FAILED"; exit 5
