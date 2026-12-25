#!/bin/bash
# tour.js at the 13 places of the verification list → ../shots/t_<name>_{g0,g1,o}.png, log ../out/tour_<tag>.log
TAG=${1:-a}
export NODE_PATH=$(npm root -g) NODE_USE_ENV_PROXY=1 NODE_NO_WARNINGS=1
cd "$(dirname "$0")"
for P in marunouchi:35.68140,139.76555 ginza4:35.6717,139.7650 kabukicho:35.6938,139.7016 dogenzaka:35.65790,139.69720 miyamasu:35.66000,139.70400 kudan:35.69520,139.74770 kagurazaka:35.70130,139.74080 ochanomizu:35.70030,139.76530 mejirodai:35.71330,139.72330 setagaya:35.6465,139.6530 tamacenter:35.62470,139.42350 hachioji:35.6557,139.3390 okutama:35.8093,139.0967; do
  IFS=: read N LL <<< "$P"
  timeout 600 node tour.js $N $LL 2>&1
done > ../out/tour_$TAG.log 2>&1
echo "tour $TAG done"
