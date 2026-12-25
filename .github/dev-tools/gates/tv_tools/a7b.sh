#!/bin/bash
. /tmp/claude-0/s/543019230490/scratchpad/tv/tools/env.sh; cd $TV/tools
for g in tokyo,nihonb,nihonb_bank,hijiri2,hijiri_br dogen_dn,dogen_up,tamagawa2,yamate2,ogado2 kudan_up,kudan_dn,chidori2,sumida2,azuma_on ueno2; do timeout 1500 node pics.js "$g" > $TV/out/pics_b_${g%%,*}.log 2>&1; echo "pics $g $?"; done
echo A7b done
