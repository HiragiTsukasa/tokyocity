# checksums of the worktree against the reference: chk.sh [places]
cd /tmp/claude-0/s/543019230490/scratchpad/perffix/perf-cells; P=${1:-tokyo,shibuya,setagaya,shinjuku,akihabara,okutama,nihombashi,ueno,nakameguro,tachikawa,mejirodai}
node cells.mjs sum $P > new.txt 2> new.err; head -c 600 new.err; grep -E "^(${P//,/|}) " ref.txt | sort > r.tmp; sort -o new.txt new.txt; echo "cells $(wc -l < new.txt) of $(wc -l < r.tmp), different: $(diff r.tmp new.txt | grep -c '^>')"; diff r.tmp new.txt | grep '^>' | head -5
