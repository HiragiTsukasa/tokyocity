#!/bin/bash
# run.sh <root> <points> <out>
cd "$(dirname "$(readlink -f "$0")")"; mkdir -p res; export ROOT=$1; . ./env.sh
for k in 1 2 3 4 5 6 7 8 9 10; do nice -n 15 node sweep.js $2 $3 20 >> $3.log 2>&1; tail -1 $3.log | grep -q 'todo 0' && break; done; echo END >> $3.log
