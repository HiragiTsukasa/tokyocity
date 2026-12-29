#!/bin/bash
# run.sh <dense|rally> <command and its arguments…>
# One browser at a time on this machine. Runs of the prototype (dense) go first; a rally run starts only when no dense run is waiting.
# The command gets at most 235 s. Exit code = the command's (124 = it ran out of time).
P=/tmp/claude-0/s/543019230490/scratchpad/perffix; who=$1; shift
[ $# -gt 0 ] || { echo "usage: run.sh <dense|rally> <command…>" >&2; exit 2; }
measuring() { awk '/^[0-9:]+ coordinator: MEASURING DONE/{m=0} /^[0-9:]+ coordinator: MEASURING \(/{m=1} END{exit !m}' $P/COORD.md; }
while measuring; do sleep 10; done
if [ "$who" = dense ]; then
  w=$P/wants/dense.$$; : > $w; trap 'rm -f $w' EXIT INT TERM
  flock -w 7000 $P/browser.lock timeout 235 "$@"; rc=$?; rm -f $w; exit $rc
fi
waiting() { for f in $P/wants/dense.*; do [ -e "$f" ] || continue; kill -0 "${f##*.}" 2>/dev/null && return 0; rm -f "$f"; done; return 1; }
while :; do
  while waiting || measuring; do sleep 5; done
  flock -w 7000 $P/browser.lock bash -c 'P=$1; shift; for f in $P/wants/dense.*; do [ -e "$f" ] && kill -0 "${f##*.}" 2>/dev/null && exit 99; done; exec timeout 235 "$@"' _ $P "$@"; rc=$?
  [ $rc = 99 ] || exit $rc
  sleep 3
done
