. /tmp/claude-0/s/543019230490/scratchpad/tv/tools/env.sh; SN=$1; O=$S/sm/out; rm -f $O/final3.done
bash $S/sm/tools/boots.sh $SN $SN tokyo:35.68140:139.76555 shibuya:35.6595:139.7005 ueno:35.7120:139.7765 ginza:35.6717:139.7650 hachioji:35.6557:139.3390 kasai:35.6636:139.8727
export ROOT=$S/sm/snap/$SN
$TV/tools/a4.sh $SN ginza:35.6717:139.7650 shibuya:35.6595:139.7005 hachioji:35.6557:139.3390 > $O/bot_$SN.log 2>&1
( cd $S/sm/sht; node isect.js tokyo,ueno,shibuya > $O/isect_$SN.log 2>&1 )
echo done > $O/final3.done
