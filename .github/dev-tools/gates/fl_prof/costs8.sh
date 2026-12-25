#!/bin/bash
# the eight places of the cost table in README / terrain-water.md: desktop, preset mid, real buildings off. usage: costs8.sh <out>   (env ROOT)
cd /tmp/claude-0/s/543019230490/scratchpad/fl/prof
sed "s#P = require('./places.js')#P = Object.assign({}, require('./places.js'), require('/tmp/claude-0/s/543019230490/scratchpad/tw/tools/places.js'))#" boot.js > boot8.js
for p in setagaya tokyo hijiri ichigaya nakameguro shinobazu odaiba okutamako; do timeout 300 node boot8.js --dev ${DEV:-desktop} --q mid --plateau 0 --places $p >> $1 2>&1; done
