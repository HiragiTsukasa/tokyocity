#!/bin/bash
# commit the worktree: ci.sh "<subject after WIP: >"; pushes as long as that is a fast-forward
cd /tmp/claude-0/s/543019230490/scratchpad/wt/cell-worker && git add -A && git commit -q -m "WIP: $1

Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_01UoCaNNR8v9dCNNF7xufmcL"
git fetch -q origin claude/dazzling-albattani-mkq9ta && if git merge-base --is-ancestor FETCH_HEAD HEAD; then git push -q origin HEAD:claude/dazzling-albattani-mkq9ta 2>&1 | tail -2; else echo "shared branch has moved: not pushed"; fi; git log --oneline -1; git status --short | head
