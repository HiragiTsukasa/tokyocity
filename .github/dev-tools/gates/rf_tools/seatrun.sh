#!/bin/bash
# seatrun.sh name [r]
S=/tmp/claude-0/s/543019230490/scratchpad/rf
$S/tools/rc.sh "{\"op\":\"evalfile\",\"file\":\"$S/tools/seat.js\",\"arg\":{\"r\":${2:-300}}}" > $S/out/seat_$1.json; python3 $S/tools/seatsum.py $S/out/seat_$1.json
