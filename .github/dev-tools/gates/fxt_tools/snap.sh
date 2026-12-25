#!/bin/bash
# snap.sh <name>: a copy of the committed state of my checkout (for long runs while I go on editing) → fxt/snap/<name>
D=/tmp/claude-0/s/543019230490/scratchpad/fxt/snap/$1; mkdir -p $D && git -C /tmp/claude-0/s/543019230490/scratchpad/wt/fix-tracks archive HEAD | tar x -C $D && echo $D
