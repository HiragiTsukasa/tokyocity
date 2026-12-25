#!/bin/bash
# frozen copy of the working tree for long tests: snap.sh <name> → cw/snap/<name>
S=/tmp/claude-0/s/543019230490/scratchpad; mkdir -p $S/cw/snap; rm -rf $S/cw/snap/$1; mkdir $S/cw/snap/$1; cd $S/wt/cell-worker && cp -r index.html js css data lib $S/cw/snap/$1/ && (ls *.png *.svg *.ico *.webmanifest 2>/dev/null | xargs -r -I{} cp {} $S/cw/snap/$1/); echo $S/cw/snap/$1
