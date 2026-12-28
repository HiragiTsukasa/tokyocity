#!/bin/bash
# TILES=<cached map tiles> chk.sh <root>: are the messages of the tile worker the ones of the reference (246ce21, 32 tiles)?
# (without the map tiles every message is empty, and any two trees would look the same: refused)
[ -f "${TILES:-tiles}/14_14549_6448.pbf" ] || { echo "no map tiles in ${TILES:-tiles}: set TILES"; exit 2; }
T=$(cd $(dirname $0); pwd); $T/allhash.sh ${1:-$T/../../../..} | diff $T/reference-246ce21.txt - && echo same
