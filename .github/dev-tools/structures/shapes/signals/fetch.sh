#!/bin/sh
# The input of mk_signals.py: the railway signals of OpenStreetMap in and around Tokyo, and the railway lines within 13 m of each.
#   sh fetch.sh <folder>     ->  <folder>/signals.geojson, <folder>/sigways_full.geojson, <folder>/sigways.geojson (the lines cut down by slim.py)
# Asked from Postpass (https://postpass.geofabrik.de, SQL on the OpenStreetMap database; © OpenStreetMap contributors, ODbL 1.0):
# two requests, one after the other, with a client name that says nothing about who asks. The Overpass servers refused the address
# this was written from (26 Dec 2026); the same two questions can be put to them as  node[railway=signal](35.5,138.9,35.9,139.95);
# way(around:13)[railway~"^(rail|light_rail|subway|tram|monorail|narrow_gauge)$"];
set -e
OUT=${1:?folder}; mkdir -p "$OUT"
UA="Mozilla/5.0 (compatible; static-map-research/1.0)"
BB="ST_MakeEnvelope(138.9,35.5,139.95,35.9,4326)"
ask() { curl -sS -m 150 -A "$UA" -L --data-urlencode "data=$2" -o "$OUT/$1" -w "$1 %{http_code} %{size_download}B %{time_total}s\n" https://postpass.geofabrik.de/api/0.2/interpreter; sleep 2; }
ask signals.geojson "SELECT osm_id, tags, geom FROM postpass_point WHERE tags->>'railway'='signal' AND geom && $BB"
ask sigways_full.geojson "SELECT p.osm_id AS sid, l.osm_id AS wid, l.tags->>'railway' AS rw, l.tags->>'name' AS name, l.tags->>'service' AS service, l.tags->>'bridge' AS bridge, l.tags->>'tunnel' AS tunnel, l.tags->>'layer' AS layer, l.tags->>'railway:preferred_direction' AS pd, l.tags->>'usage' AS usage, l.geom FROM postpass_point p JOIN postpass_line l ON ST_DWithin(l.geom, p.geom, 0.00012) WHERE p.tags->>'railway'='signal' AND p.geom && $BB AND l.geom && $BB AND l.tags->>'railway' IN ('rail','light_rail','subway','tram','monorail','narrow_gauge')"
python3 -I "$(dirname "$0")/slim.py" "$OUT/signals.geojson" "$OUT/sigways_full.geojson" > "$OUT/sigways.geojson"
