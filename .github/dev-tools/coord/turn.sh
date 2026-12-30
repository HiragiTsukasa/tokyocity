#!/bin/bash
# turn.sh <command…>: started by run.sh while it HOLDS the browser lock. Decides whether this run may go now
# (exit 213 = not this run's turn, run.sh tries again), counts the turns, then runs the command with at most 235 s.
# Rules: nothing while the coordinator measures; after TWO dense runs in a row ONE waiting rally run goes;
# among the waiting runs of one class the one that was queued FIRST goes (queue time = the time its marker was made).
P=$RUNSH_P; who=$RUNSH_WHO; me=$RUNSH_PID
[ -n "$P" ] && [ -n "$who" ] && [ -n "$me" ] || { echo "turn.sh is started by run.sh only" >&2; exit 2; }
awk '/^[0-9:]+ coordinator: MEASURING DONE/{m=0} /^[0-9:]+ coordinator: MEASURING \(/{m=1} END{exit !m}' "$P/COORD.md" && exit 213
n=$(cat "$P/turn" 2>/dev/null); case "$n" in ''|*[!0-9]*) n=0;; esac   # dense runs started since the last rally run
# a marker counts while its process lives and is a run.sh of that class (this run holds the lock, so every other one is waiting)
live() { [ -r "/proc/$2/cmdline" ] && tr '\0' ' ' < "/proc/$2/cmdline" 2>/dev/null | grep -q "run[.a-z]*\.sh $1 "; }
waits() {
  local f pid
  for f in "$P"/wants/v2."$1".*; do
    [ -e "$f" ] || continue; pid=${f##*.}
    live "$1" "$pid" && return 0
    [ -d "/proc/$pid" ] || rm -f "$f"
  done
  return 1
}
made() { local s; s=$(stat -c '%.9Y' "$1" 2>/dev/null) || return 1; echo "${s/./}"; }   # when a marker was made, in nanoseconds
# Is a run of my own class waiting longer than this one?
older() {
  local f pid t mine
  mine=$(made "$P/wants/v2.$who.$me") || return 1
  for f in "$P"/wants/v2."$who".*; do
    [ -e "$f" ] || continue; pid=${f##*.}; [ "$pid" = "$me" ] && continue
    live "$who" "$pid" || continue
    t=$(made "$f") || continue
    if [ "$t" -lt "$mine" ] || { [ "$t" -eq "$mine" ] && [ "$pid" -lt "$me" ]; }; then return 0; fi
  done
  return 1
}
if [ "$who" = dense ]; then
  if [ "$n" -ge 2 ] && waits rally; then exit 213; fi
  older && exit 213
  echo $((n + 1)) > "$P/turn"
else
  if [ "$n" -lt 2 ] && waits dense; then exit 213; fi
  older && exit 213
  echo 0 > "$P/turn"
fi
echo "$(date -u +%T) start $who pid=$me waited=$(( $(date +%s) - RUNSH_T0 ))s :: $(echo "$*" | sed -E 's#/tmp/claude-0/s/[0-9]+/scratchpad#S#g' | cut -c1-150)" >> "$P/runs.log"
exec timeout 235 "$@"
