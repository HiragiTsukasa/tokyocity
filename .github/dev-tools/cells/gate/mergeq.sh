#!/bin/bash
# merge <theirs> into the current worktree with the query numbers made the same in all three versions of every conflicted file
T=$1; N=$2; git merge --no-commit --no-ff $T > /tmp/claude-0/s/543019230490/scratchpad/cwg/out/merge.log 2>&1
for f in $(git diff --name-only --diff-filter=U); do
  for k in 1 2 3; do git show :$k:$f 2>/dev/null | sed -E "s/\?v=[0-9]+/?v=$N/g" > /tmp/m$k; done
  git merge-file -p --diff3 -L ours -L base -L theirs /tmp/m2 /tmp/m1 /tmp/m3 > $f; n=$?
  echo "$f conflicts $n"; [ $n = 0 ] && git add $f
done
