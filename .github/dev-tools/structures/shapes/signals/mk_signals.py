#!/usr/bin/env python3
# Railway signals of the map for js/signals.js.
#   python3 -I mk_signals.py <signals.geojson> <sigways.geojson> [--table]   ->  the table for js/signals.js on stdout, a census on stderr
# Input (fetch.sh): the points railway=signal of OpenStreetMap in and around Tokyo and the railway lines within 13 m of each.
# A record: [x, z, heading, side, off, lamps, kind]
#   x, z      world metres of the game (js/geo.js): where the point of the map lies (on the line of its track, or where the mast stands)
#   heading   compass degrees of the travel that the signal governs (0 north, 90 east), -1 not known
#   side      -1 left of that travel, 1 right, 0 over the track (a signal bridge)
#   off       metres from the line of the track when the map has the point at the mast itself, 0 when it lies on the line
#   lamps     0 not known, else the lamps from the top: 3 = GYR, 4 = YRYG (with 減速), 14 = YYRG (with 警戒), 5 = YYRYG
#   kind      0 main signal, 1 repeater (中継信号機)
#   bit 8 of kind: heading and side are by the rule of running on the left, the map does not say
import json, math, sys

LON0, LAT0 = 139.7671, 35.6812
D = math.pi / 180; S0 = math.sin(LAT0 * D); E2 = 0.00669438002290; W0 = math.sqrt(1 - E2 * S0 * S0)
MX = 6378137 / W0 * math.cos(LAT0 * D) * D; MZ = 6378137 * (1 - E2) / (W0 ** 3) * D
def world(lon, lat): return ((lon - LON0) * MX, (LAT0 - lat) * MZ)

sig = json.load(open(sys.argv[1], encoding='utf-8'))['features']
ways = {}
for f in json.load(open(sys.argv[2], encoding='utf-8'))['features']:
    p = f['properties']; g = f['geometry']
    lines = g['coordinates'] if g['type'] == 'MultiLineString' else [g['coordinates']]
    ways.setdefault(p['sid'], []).append((p, [[world(c[0], c[1]) for c in l] for l in lines]))

def nearest(x, z, lines):
    best = None
    for l in lines:
        for a, b in zip(l, l[1:]):
            ex, ez = b[0] - a[0], b[1] - a[1]; ll = ex * ex + ez * ez
            if ll < 1e-9: continue
            t = max(0.0, min(1.0, ((x - a[0]) * ex + (z - a[1]) * ez) / ll)); px, pz = a[0] + ex * t, a[1] + ez * t
            d = math.hypot(x - px, z - pz)
            if best is None or d < best[0]: best = (d, ex / math.sqrt(ll), ez / math.sqrt(ll), px, pz)
    return best

out, census = [], {}
def count(k): census[k] = census.get(k, 0) + 1
for f in sig:
    t = f['properties']['tags']; lon, lat = f['geometry']['coordinates']; x, z = world(lon, lat)
    cand = []
    for p, lines in ways.get(f['properties']['osm_id'], []):
        n = nearest(x, z, lines)
        if n: cand.append((n, p))
    if not cand: count('no line'); continue
    cand.sort(key=lambda c: (c[0][0] > 1.2, c[1].get('service') is not None and c[0][0] < 1.2, c[0][0]))
    (d, ux, uz, px, pz), wp = cand[0]
    if wp.get('rw') == 'tram': count('tram (street signal of a tramway: not built)'); continue
    if wp.get('tunnel') in ('yes', 'building_passage'): count('in a tunnel'); continue
    form = t.get('railway:signal:form') or t.get('railway:signal:electricity:form')
    if form == 'sign' or 'railway:signal:speed_limit' in t or t.get('man_made:separate') == 'traffic_sign' or 'railway:signal:electricity' in t: count('sign (speed, gradient, zone: not built)'); continue
    kind = 1 if '中継' in (t.get('description', '') + t.get('ref', '')) else 0
    shape = t.get('railway:signal:combined:shape') or ''; states = t.get('railway:signal:combined:states') or ''; main = t.get('railway:signal:main') or ''
    lamps = 0
    if shape.startswith('3') or '三灯' in main: lamps = 3
    elif shape.startswith('4'): lamps = 14 if '警戒' in states else 4
    elif shape.startswith('5'): lamps = 5
    way_h = math.degrees(math.atan2(ux, -uz)) % 360                    # compass bearing of the line as the map draws it
    sd = t.get('railway:signal:direction'); pos = t.get('railway:signal:position')
    left = (x - px) * uz - (z - pz) * ux                                 # > 0: the point lies left of the line's own direction
    off = round(d, 1) if d > 1.2 else 0
    rule = 0
    if sd == 'forward': heading = way_h
    elif sd == 'backward': heading = (way_h + 180) % 360
    elif off:                                                             # the mast is mapped where it stands: it stands left of its travel
        heading = way_h if left > 0 else (way_h + 180) % 360; rule = 256
    else: heading = -1
    if pos in ('bridge', 'overhead'): side = 0
    elif off:
        fwd = heading == way_h
        side = -1 if (left > 0) == fwd else 1
    elif pos == 'right': side = 1
    elif pos == 'left': side = -1
    else: side = -1; rule = 256
    out.append([round(x, 1), round(z, 1), -1 if heading < 0 else int(round(heading)) % 360, side, off, lamps, kind | rule, lat, lon, t.get('ref', ''), wp.get('name') or ''])
    count('built: ' + ('repeater' if kind else 'main signal') + (', lamps known' if lamps else ', lamps not known') + (', mast mapped' if off else ''))
out.sort(key=lambda r: (r[7], r[8]))
if '--table' in sys.argv:
    for r in out: print(' '.join(str(v) for v in r))
else:
    print('export const SIGNALS = [')
    for r in out: print('  [' + ', '.join(str(v) for v in r[:7]) + '],')
    print('];')
for k in sorted(census): print(census[k], k, file=sys.stderr)
print(len(out), 'records', file=sys.stderr)
