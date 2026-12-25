#!/bin/bash
# all.sh tag root "group group …"   (one Node process per group of places)
. ./env.sh
for g in $3; do ROOT=$2 TAG=$1 timeout 560 node meas.mjs $g --dump > ../out/all_$1_${g%%,*}.log 2>&1; echo "$1 $g done $?"; done
