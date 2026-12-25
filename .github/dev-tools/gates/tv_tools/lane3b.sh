#!/bin/bash
# README numbers: generated buildings, props, traffic, trains; the banks with keys
. /tmp/claude-0/s/543019230490/scratchpad/tv/tools/env.sh
cd $S/tg/tools; timeout 1200 node t_misc.js buildings shibuya,kagurazaka,setagaya,tamacenter,okutamaeki > $TV/out/b_buildings.log 2>&1; echo "buildings $?"
cd $TV/tools; timeout 1200 node t_walk3.js keys shore > $TV/out/a6_walk_shore_keys.log 2>&1; echo "walk shore keys $?"
cd $S/td/tools; export ROOT=/home/user/tokyocity; ./run_props_all.sh $TV/out/b_props.txt $ROOT > /dev/null 2>&1; echo "props $?"
echo lane3b done
