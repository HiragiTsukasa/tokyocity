#!/bin/bash
# run.sh <dense|rally> <command and its arguments…>
# One browser at a time on this machine. The command gets at most 235 s. Exit code = the command's (124 = it ran out of time).
# Sharing (since 12/30 02:40 UTC): after TWO runs of the class "dense" in a row ONE waiting "rally" run gets its turn, so nobody waits for
# ever; with nobody of the other class waiting a run starts as soon as the browser is free. While the coordinator measures
# (COORD.md: "MEASURING (" … "MEASURING DONE") every run waits. Every start and end is noted in runs.log (same folder).
P=${RUNSH_P:-/tmp/claude-0/s/543019230490/scratchpad/perffix}; who=$1; shift
case "$who" in dense|rally) ;; *) echo "usage: run.sh <dense|rally> <command…>" >&2; exit 2;; esac
[ $# -gt 0 ] || { echo "usage: run.sh <dense|rally> <command…>" >&2; exit 2; }
measuring() { awk '/^[0-9:]+ coordinator: MEASURING DONE/{m=0} /^[0-9:]+ coordinator: MEASURING \(/{m=1} END{exit !m}' "$P/COORD.md"; }
# the marker says "a run of this class waits or runs"; it lives as long as this script
w="$P/wants/v2.$who.$$"; : > "$w"
trap 'rm -f "$w"' EXIT; trap 'exit 143' TERM; trap 'exit 130' INT; trap 'exit 129' HUP
export RUNSH_P=$P RUNSH_WHO=$who RUNSH_PID=$$ RUNSH_T0=$(date +%s)
while :; do
  while measuring; do sleep 10; done
  # turn.sh decides inside the lock whether it is this run's turn (213 = not yet) and runs the command
  flock -w 7000 "$P/browser.lock" "$P/turn.sh" "$@"; rc=$?
  if [ $rc != 213 ]; then
    echo "$(date -u +%T) end   $who pid=$$ rc=$rc total=$(( $(date +%s) - RUNSH_T0 ))s" >> "$P/runs.log"; exit $rc
  fi
  sleep 3
done
