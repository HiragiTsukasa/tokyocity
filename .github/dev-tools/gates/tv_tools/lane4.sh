#!/bin/bash
# after lane2.sh: how the real buildings stand at the street fronts on slopes (README, PLATEAU section)
. /tmp/claude-0/s/543019230490/scratchpad/tv/tools/env.sh
until grep -q "lane2 done" $TV/out/lane2.log; do sleep 5; done
cd $S/tb/tools; sed 's/-P 2/-P 1/' prof_all.sh > $TV/tools/prof_all1.sh; cp $TV/tools/prof_all1.sh ./prof_all_tv.sh; chmod +x prof_all_tv.sh
./prof_all_tv.sh tv dogenzaka miyamasu kudan kagurazaka mejirodai tokyo shibuya ochanomizu > $TV/out/b_prof.log 2>&1; echo "prof $?"
python3 report.py ../out/tv/*.json > $TV/out/b_seat_report.txt 2>&1; echo "report $?"
echo lane4 done
