#!/bin/bash
# Tests run.new.sh + turn.sh in a sandbox folder (never the real lock). Usage: sandbox_test.sh
S=/tmp/claude-0/s/543019230490/scratchpad; T=$(mktemp -d $S/perffix/sandbox.XXXXXX); mkdir $T/wants; : > $T/COORD.md
cp $S/perffix/turn.sh $T/turn.sh; sed "s#^P=/tmp/claude-0/s/543019230490/scratchpad/perffix;#P=$T;#" $S/perffix/run.sh > $T/old.sh; chmod +x $T/old.sh
export RUNSH_P=$T; R=$S/perffix/run.new.sh
user() { local who=$1 name=$2 n=$3; for i in $(seq 1 $n); do $R $who bash -c "echo $name$i >> $T/order.log; sleep 1"; done; }
echo "== 1 fair order (three dense users x 4 runs, two rally users x 2 runs)"
( user dense A 4 & user dense B 4 & user dense C 4 & sleep 0.5; user rally x 2 & user rally y 2 & wait )
echo "order: $(tr '\n' ' ' < $T/order.log)"; echo "runs: $(wc -l < $T/order.log) (expected 16); markers left: $(ls $T/wants | wc -l) (expected 0)"
echo "== 2 a rally run that still waits with the OLD script gets through while new dense runs queue"
: > $T/order.log
( user dense A 4 & user dense B 4 & sleep 0.3; $T/old.sh rally bash -c "echo OLDR >> $T/order.log; sleep 1" & wait )
echo "order: $(tr '\n' ' ' < $T/order.log)   (OLDR must be there, 9 runs: $(wc -l < $T/order.log))"
echo "== 3 nothing starts while MEASURING stands; a waiting run can be stopped"
: > $T/order.log; echo "01:00 coordinator: MEASURING (test)" >> $T/COORD.md
timeout 6 $R dense bash -c "echo DURING >> $T/order.log"; echo "stopped waiting run: exit $? (expected 124), ran: $(grep -c DURING $T/order.log) (expected 0), markers left: $(ls $T/wants | wc -l) (expected 0)"
( $R rally bash -c "echo AFTER >> $T/order.log" & sleep 5; echo "still waiting after 5 s: ran $(grep -c AFTER $T/order.log) (expected 0)"; echo "01:01 coordinator: MEASURING DONE (test)" >> $T/COORD.md; wait )
echo "after MEASURING DONE: ran $(grep -c AFTER $T/order.log) (expected 1)"
echo "== 4 stopping a run that is in progress"
timeout 4 $R dense sleep 60; echo "exit $? (expected 124); sleep 60 still alive: $(pgrep -fc 'sleep 60') (expected 0); markers left: $(ls $T/wants | wc -l) (expected 0)"
echo "== 5 exit codes and the log"
$R dense false; echo "false -> $? (expected 1)"; $R rally true; echo "true -> $? (expected 0)"; $R rally bash -c 'exit 7'; echo "exit 7 -> $? (expected 7)"
$R nobody true 2>/dev/null; echo "unknown class -> $? (expected 2)"
tail -4 $T/runs.log; echo "turn file: $(cat $T/turn)"; echo "sandbox: $T"
