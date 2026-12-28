#!/bin/bash
# allhash.sh <root>: checksums of all tile messages at 11 places and of one more tile (14549/6448: a small house over both a lift and a stair to the underground)
for p in tokyo shibuya shinjuku akihabara setagaya okutama nihombashi ueno nakameguro tachikawa mejirodai 14549,6448; do node $(dirname $0)/w.cjs $1 $p hash; done
