#!/bin/bash
# Release gate of the rally candidate (wt-rally-12 at 362b16f) against published (ref11 = c0641a2): cost readings.
# Every run goes through the queue as class rally, no MEASURING announcement; it keeps out of the way of the
# prototype's verification (class dense): a run is asked for only when no dense run waits or runs and the last
# dense run ended at least 90 s ago (after 40 minutes of waiting it goes on anyway; the queue stays fair).
# Alternating order (ref, me, me, ref, ...). Time and load before every run in cost.log.
S=/tmp/claude-0/s/543019230490/scratchpad; O=$S/rally/gate12; L=$S/wt/rally-12/.github/dev-tools/rally/land.js; Q=$S/perffix/run.sh
export NODE_NO_WARNINGS=1 NODE_PATH=$(npm root -g) NODE_USE_ENV_PROXY=1
log(){ echo "$(date -u +%T) $(cut -d' ' -f1-3 /proc/loadavg) :: $*" >> $O/cost.log; }
densebusy(){ local f; for f in $S/perffix/wants/v2.dense.*; do [ -e "$f" ] || continue; [ -d "/proc/${f##*.}" ] && return 0; done; return 1; }
polite(){ local t0 now last ts age; t0=$(date +%s)
  while :; do
    now=$(date +%s); if [ $((now-t0)) -gt 2400 ]; then log "  waited 40 min for the other job, going on"; return; fi
    if densebusy; then sleep 15; continue; fi
    last=$(grep -E '^[0-9:]+ end +dense ' $S/perffix/runs.log | tail -1 | cut -c1-8)
    ts=$(date -u -d "$(date -u +%F) $last" +%s 2>/dev/null) || ts=0
    age=$((now-ts)); [ $age -lt 0 ] && age=$((age+86400))
    [ $age -ge 90 ] && return
    sleep 15
  done; }
quiet(){ local i l; for i in $(seq 1 18); do l=$(cut -d' ' -f1 /proc/loadavg); awk -v l=$l 'BEGIN{exit !(l<1.2)}' && return; sleep 10; done; }
before(){ polite; quiet; polite; }
order(){ [ $(($1%2)) = 1 ] && echo "ref me" || echo "me ref"; }
root(){ [ $1 = ref ] && echo ref11 || echo j12; }
cd $S/perfab/tools || exit 1
part=${1:-all}
if [ $part = all ] || [ $part = starts ]; then
  for k in 1 2 3 4; do for p in tokyo shinjuku; do for r in $(order $k); do
    before; log start mid $p $r $k; $Q rally timeout 232 node run.js now $p mid g12_$r --root $(root $r) --start 1 >> $O/c_start.out 2>&1; log "  exit $?"
  done; done; done
  for k in 1 2 3; do for p in tokyo setagaya; do for r in $(order $k); do
    before; log start low $p $r $k; $Q rally timeout 232 node run.js now $p low g12l_$r --root $(root $r) --start 1 >> $O/c_start.out 2>&1; log "  exit $?"
  done; done; done
  log "finished starts"
fi
if [ $part = all ] || [ $part = land ]; then
  for k in 1 2 3 4 5; do for r in $(order $k); do
    before; log land $r $k; PERFAB=$O/perfab/ $Q rally timeout 233 node $L $r low shibuya,tokyo,ebisu,soshigaya-okura --cpu 4 > $O/c_land_${r}_$k.log 2>&1; log "  exit $?"
  done; done
  log "finished land"
fi
if [ $part = all ] || [ $part = walks ]; then
  for k in 1 2 3; do for p in tokyo shibuya setagaya; do for r in $(order $k); do
    before; log walk $p $r $k; $Q rally timeout 233 node run.js now $p mid g12w_$r --root $(root $r) --walk 60 --draws 0 >> $O/c_walk.out 2>&1; log "  exit $?"
  done; done; done
  log "finished walks"
fi
log "finished all ($part)"
