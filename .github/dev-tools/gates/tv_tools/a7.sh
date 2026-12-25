#!/bin/bash
. /tmp/claude-0/s/543019230490/scratchpad/tv/tools/env.sh; cd $TV/tools
run() { timeout 1500 node pics.js "$1" > $TV/out/pics_${1%%,*}.log 2>&1; echo "pics $1 $?"; }
export -f run
printf '%s\n' tokyo,hijiri,hijiri_on,nihonbashi,nihonbashi_side dogenzaka,dogenzaka_up,tamagawa,yamate,ogado kudan,chidori,sumida,sumida_on yume,ueno,ueno_b,okutamako | xargs -P 2 -I{} bash -c 'run "$@"' _ {}
echo A7 done
