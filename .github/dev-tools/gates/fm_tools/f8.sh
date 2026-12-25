#!/bin/bash
# finding 8 with the reviewer's own programs, old and new in turn
. ./env.sh; export NODE_NO_WARNINGS=1
for k in 1 2; do for t in base new; do [ $t = base ] && export ROOT=$BASE || export ROOT=$WT; (cd ../../rp/tools; timeout 280 node prof.js --place tokyo --dev iphone --q mid) > ../out/prof_${t}_$k.log 2>&1; echo "prof $t $k $(grep -o 'WHOLE START script ms [0-9]*' ../out/prof_${t}_$k.log) $(grep -o 'plateau.js [0-9]* ([0-9]*%)' ../out/prof_${t}_$k.log | head -1) $(grep -o 'cutout.js [0-9]* ([0-9]*%)' ../out/prof_${t}_$k.log | head -1)"; done; done
for t in base new; do [ $t = base ] && export ROOT=$BASE || export ROOT=$WT; timeout 300 node survey.js --places tokyo,shibuya > ../out/survey_$t.log 2>&1; done; echo f8 done
