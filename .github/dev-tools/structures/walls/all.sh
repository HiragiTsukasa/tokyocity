#!/bin/bash
# everything in order (about 3 hours, one process at a time, everything resumable: files that exist are not made again).   PY=<python> OSM=<kanto-latest.osm.pbf> ./all.sh [walls|stations]
set -e; cd "$(dirname "$0")"; : "${PY:?python with numpy scipy shapely pyproj tifffile Pillow}"; N="nice -n 15"; P="$N $PY -I -B"; W=$(node -e "import('./geo.mjs').then((G) => console.log(G.ME))"); mkdir -p "$W/work/osm"
if [ "$1" != stations ]; then
  $P grids.py; $P rebake.py                                                                                    # ground of the survey; wall lines of the tiles with cut sheets
  [ -s "$W/work/osm/way.ndjson" ] || { (cd osmw && $N go build -o "$W/work/osmw" .); $N "$W/work/osmw" "${OSM:?raw map}" "$W/work/osm" 138.93 35.48 139.94 35.91; }
  $N node split.mjs; $N node z15.mjs                                                                          # map and elevation tiles by map tile
  $P banks.py                                                                                                 # built banks and smeared walls
  FORCE=1 $N node walls.mjs; $N node border.mjs; $N node flat.mjs; $N node pits.mjs; $N node pack.mjs
fi
if [ "$1" != walls ]; then for s in st2 st2b st2c st2d st4 st5 st6; do $P $s.py; done; $N node packst.mjs; $N node pack.mjs; fi     # the walls packed again: sides of platforms
$N node test.mjs; $N node check.mjs
