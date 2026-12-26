#!/bin/bash
# mksnap.sh <name>: the shipped files of my checkout, as they are now
S=/tmp/claude-0/s/543019230490/scratchpad/slv/$1; rm -rf $S; mkdir -p $S; cd /tmp/claude-0/s/543019230490/scratchpad/wt/struct-levels; (git ls-files; git ls-files -o --exclude-standard) | grep -v '^\.github' | tar cf - -T - | tar xf - -C $S; echo $S
