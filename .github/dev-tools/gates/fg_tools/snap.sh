#!/bin/bash
# snap.sh <tag>: frozen copy of the work tree (all the page needs) for a measuring run
S=/tmp/claude-0/s/543019230490/scratchpad/wt/fix-ground; D=/tmp/claude-0/s/543019230490/scratchpad/fg/snap/$1
rm -rf "$D"; mkdir -p "$D" && for f in css data index.html js lib; do cp -r $S/$f $D/; done; du -sh $D | cut -f1; echo $D
