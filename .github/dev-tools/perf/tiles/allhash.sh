#!/bin/bash
# allhash.sh <root>: checksums of all tile messages at the ten places
for p in tokyo shibuya shinjuku akihabara setagaya okutama nihombashi ueno nakameguro tachikawa mejirodai; do node $(dirname $0)/w.cjs $1 $p hash; done
