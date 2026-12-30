#!/bin/bash
# Tests run.sh + a turn.sh (default: turn.new.sh) in a sandbox folder (never the real lock): first come first served inside a class.
S=/tmp/claude-0/s/543019230490/scratchpad; T=$(mktemp -d $S/perffix/sandbox.XXXXXX); mkdir $T/wants; : > $T/COORD.md
cp ${TURN:-$S/perffix/turn.new.sh} $T/turn.sh; chmod +x $T/turn.sh
export RUNSH_P=$T; R=$S/perffix/run.sh
one() { $R $1 bash -c "echo $2 >> $T/order.log; sleep ${3:-1}"; }
user() { local who=$1 name=$2 n=$3; for i in $(seq 1 $n); do one $who $name$i; done; }
echo "== 1 fair order between the classes as before (three dense users x 4 runs, two rally users x 2 runs)"
( user dense A 4 & user dense B 4 & user dense C 4 & sleep 0.5; user rally x 2 & user rally y 2 & wait )
echo "order: $(tr '\n' ' ' < $T/order.log)"; echo "runs: $(wc -l < $T/order.log) (expected 16); markers left: $(ls $T/wants | wc -l) (expected 0)"
echo "== 2 inside a class the run queued first goes: rally runs r1 r2 r3 r4 queued 0.4 s apart behind a busy browser, with dense users competing"
: > $T/order.log
( one dense H 3 & sleep 0.3; one rally r1 & sleep 0.4; one rally r2 & sleep 0.4; one rally r3 & sleep 0.4; one rally r4 & user dense A 5 & user dense B 5 & wait )
echo "order: $(tr '\n' ' ' < $T/order.log)"; echo "rally order: $(grep -o 'r[0-9]' $T/order.log | tr '\n' ' ') (expected r1 r2 r3 r4)"
echo "== 3 the same among dense runs: d1 … d5 queued 0.4 s apart"
: > $T/order.log
( one dense H 3 & sleep 0.3; for k in 1 2 3 4 5; do one dense d$k & sleep 0.4; done; wait )
echo "dense order: $(grep -o 'd[0-9]' $T/order.log | tr '\n' ' ') (expected d1 d2 d3 d4 d5)"
echo "== 4 a user who queues again at once does not overtake one who waits (the complaint): rally user p queues 6 runs in a row, rally run q waits from the start"
: > $T/order.log
( one dense H 2 & sleep 0.3; one rally q & sleep 0.3; user rally p 6 & user dense A 6 & user dense B 6 & wait )
echo "order: $(tr '\n' ' ' < $T/order.log)"; echo "q is rally run number $(grep -oE '^(q|p[0-9])' $T/order.log | grep -n '^q' | cut -d: -f1) (expected 1)"
echo "== 5 measuring, stopping, exit codes"
: > $T/order.log; echo "01:00 coordinator: MEASURING (test)" >> $T/COORD.md
timeout 6 $R dense bash -c "echo DURING >> $T/order.log"; echo "stopped waiting run: exit $? (expected 124), ran: $(grep -c DURING $T/order.log) (expected 0), markers left: $(ls $T/wants | wc -l) (expected 0)"
echo "01:01 coordinator: MEASURING DONE (test)" >> $T/COORD.md
$R dense false; echo "false -> $? (expected 1)"; $R rally bash -c 'exit 7'; echo "exit 7 -> $? (expected 7)"
echo "markers left: $(ls $T/wants | wc -l) (expected 0); sandbox: $T"
