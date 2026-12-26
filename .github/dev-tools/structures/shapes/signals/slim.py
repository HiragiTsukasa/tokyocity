#!/usr/bin/env python3
# python3 -I slim.py <signals.geojson> <sigways_full.geojson> > sigways.geojson
# Of every railway line near a signal only the stretch around the signal is kept (the two points on each side of the place nearest to it),
# and of its properties those that are set: the heading of the track at the signal is all that mk_signals.py reads from the line.
import json, math, sys
sig = {f['properties']['osm_id']: f['geometry']['coordinates'] for f in json.load(open(sys.argv[1], encoding='utf-8'))['features']}
out = []
for f in json.load(open(sys.argv[2], encoding='utf-8'))['features']:
    p = {k: v for k, v in f['properties'].items() if v is not None}; s = sig.get(p['sid']); g = f['geometry']
    lines = g['coordinates'] if g['type'] == 'MultiLineString' else [g['coordinates']]
    kept = []
    for l in lines:
        if s is None or len(l) < 2: kept.append(l); continue
        best = (1e18, 0)
        for i in range(len(l) - 1):
            ax, ay = l[i]; bx, by = l[i + 1]; k = math.cos(math.radians(ay)); dx = (bx - ax) * k; dy = by - ay; L = dx * dx + dy * dy
            t = max(0.0, min(1.0, (((s[0] - ax) * k) * dx + (s[1] - ay) * dy) / L)) if L else 0.0
            d = math.hypot((s[0] - ax) * k - dx * t, s[1] - ay - dy * t)
            if d < best[0]: best = (d, i)
        i = best[1]; kept.append(l[max(0, i - 2):i + 4])
    out.append({'type': 'Feature', 'properties': p, 'geometry': {'type': 'MultiLineString', 'coordinates': kept}})
json.dump({'type': 'FeatureCollection', 'features': out}, sys.stdout, ensure_ascii=False)
