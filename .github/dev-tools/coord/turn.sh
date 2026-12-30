#!/bin/bash
# turn.sh <command…>: started by run.sh while it HOLDS the browser lock. Decides whether this run may go now
# (exit 213 = not this run's turn, run.sh tries again), counts the turns, then runs the command with at most 235 s.
P=$RUNSH_P; who=$RUNSH_WHO
[ -n "$P" ] && [ -n "$who" ] || { echo "turn.sh is started by run.sh only" >&2; exit 2; }
awk '/^[0-9:]+ coordinator: MEASURING DONE/{m=0} /^[0-9:]+ coordinator: MEASURING \(/{m=1} END{exit !m}' "$P/COORD.md" && exit 213
n=$(cat "$P/turn" 2>/dev/null); case "$n" in ''|*[!0-9]*) n=0;; esac   # dense runs started since the last rally run
# Is a run of class $1 waiting? This run holds the lock, so every marker of a living run.sh of that class belongs to a waiting one.
waits() {
  local f pid
  for f in "$P"/wants/v2."$1".*; do
    [ -e "$f" ] || continue; pid=${f##*.}
    if [ -r "/proc/$pid/cmdline" ] && tr '\0' ' ' < "/proc/$pid/cmdline" 2>/dev/null | grep -q "run[.a-z]*\.sh $1 "; then return 0; fi
    [ -d "/proc/$pid" ] || rm -f "$f"
  done
  return 1
}
if [ "$who" = dense ]; then
  if [ "$n" -ge 2 ] && waits rally; then exit 213; fi
  echo $((n + 1)) > "$P/turn"
else
  if [ "$n" -lt 2 ] && waits dense; then exit 213; fi
  echo 0 > "$P/turn"
fi
echo "$(date -u +%T) start $who pid=$RUNSH_PID waited=$(( $(date +%s) - RUNSH_T0 ))s :: $(echo "$*" | sed -E 's#/tmp/claude-0/s/[0-9]+/scratchpad#S#g' | cut -c1-150)" >> "$P/runs.log"
exec timeout 235 "$@"
