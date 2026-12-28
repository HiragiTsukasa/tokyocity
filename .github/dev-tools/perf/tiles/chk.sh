#!/bin/bash
# chk.sh <root>: are the messages of the tile worker the ones of the reference (246ce21, 32 tiles)?
T=$(cd $(dirname $0); pwd); $T/allhash.sh ${1:-$T/../../../..} | diff $T/reference-246ce21.txt - && echo same
