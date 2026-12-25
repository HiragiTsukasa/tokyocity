S=/tmp/claude-0/s/543019230490/scratchpad; export NODE_PATH=$(npm root -g) NODE_USE_ENV_PROXY=1 NODE_NO_WARNINGS=1; cd $S/cw/tools
for r in ${ORD:-base new base new}; do R=$S/cw/base; [ $r = new ] && R=$S/cw/snap/${SN:-s22}; n=$((n+1)); echo "=== $r load $(cut -d' ' -f1 /proc/loadavg)"
ROOT=$R timeout 500 node walkprof.js --path shibuya --dist 300 --speed 4.2 --cpu 4 --out $S/cw3/${PFX:-w5}_${n}_$r 2>&1 | cut -c1-500
for f in update@world.js update@props.js update@plateau.js update@traffic.js update@ui.js; do node longsteps.mjs $S/cw3/${PFX:-w5}_${n}_${r}_shibuya.cpuprofile $f 1 2>&1 | cut -c1-260 | head -2; done; done; echo walk4 done
