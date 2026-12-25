#!/bin/bash
. ./env.sh; cd rw; export NODE_NO_WARNINGS=1
for t in ${1:-base new}; do [ $t = base ] && export ROOT=$BASE || export ROOT=$WT; timeout 580 node p.js s_arr.js 35.7770,139.0180 --tag arr_$t --mobile > ../../out/arr_$t.log 2>&1; done; echo arr done
