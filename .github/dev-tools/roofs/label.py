# What OpenStreetMap has under every model of the survey: python3 -I label.py survey.ndjson osm.ndjson out.json
# Per model: the shares of its cells (1 m) inside OSM buildings by building=*, inside platforms, and what covered ways,
# bridges and railway lines (with layer / bridge) pass it. From this a first label; the final one is set by eye (labels.json).
import json, sys, math, collections
sv, osmf, outf = sys.argv[1:4]
LAT0, LON0, MZ, MX = 35.6812, 139.7671, 110946.0, 90425.0
def w2ll(x, z): return (LON0 + x / MX, LAT0 - z / MZ)
def ll2w(lon, lat): return ((lon - LON0) * MX, (LAT0 - lat) * MZ)
G = 200.0
polys = collections.defaultdict(list); lines = collections.defaultdict(list)
def add(idx, pts, rec):
    xs = [p[0] for p in pts]; zs = [p[1] for p in pts]
    for gx in range(int(min(xs) // G), int(max(xs) // G) + 1):
        for gz in range(int(min(zs) // G), int(max(zs) // G) + 1): idx[(gx, gz)].append(rec)
for l in open(osmf):
    r = json.loads(l); t = r['tags']
    rings = [r['ll']] if r['t'] == 'w' else [x['ll'] for x in r['rings'] if x.get('role') != 'inner']
    for ll in rings:
        if len(ll) < 2: continue
        pts = [ll2w(a, b) for a, b in ll]
        closed = len(pts) > 3 and pts[0] == pts[-1]
        if r['k'] in ('b', 'p') and closed: add(polys, pts, (r['k'], t, pts))
        elif r['k'] in ('p', 'h', 'r', 'c'): add(lines, pts, (r['k'], t, pts))
def inside(pts, x, z):
    c = False; n = len(pts); j = n - 1
    for i in range(n):
        xi, zi = pts[i]; xj, zj = pts[j]
        if (zi > z) != (zj > z) and x < (xj - xi) * (z - zi) / (zj - zi) + xi: c = not c
        j = i
    return c
def segd(px, pz, ax, az, bx, bz):
    dx, dz = bx - ax, bz - az; l2 = dx * dx + dz * dz
    t = 0 if l2 == 0 else max(0, min(1, ((px - ax) * dx + (pz - az) * dz) / l2))
    return math.hypot(px - ax - dx * t, pz - az - dz * t)
out = []
for l in open(sv):
    r = json.loads(l)
    if 'done' in r: continue
    x0, z0, nx, nz = r['win']; runs = r['runs']; cells = []
    for k in range(0, len(runs), 3):
        for c in range(runs[k + 1], runs[k + 2] + 1): cells.append((x0 + c + 0.5, z0 + runs[k] + 0.5))
    step = max(1, len(cells) // 60); smp = cells[::step]
    tb = collections.Counter(); npl = 0; names = collections.Counter(); cov = 0; rails = collections.Counter(); brd = 0
    for (x, z) in smp:
        key = (int(x // G), int(z // G)); hit = None; pl = False
        for (k, t, pts) in polys.get(key, ()):
            if not inside(pts, x, z): continue
            if k == 'p': pl = True
            else:
                b = t.get('building') or 'part'
                if hit is None or b in ('roof', 'train_station', 'transportation') : hit = b
                if t.get('name'): names[t['name']] += 1
        tb[hit or '-'] += 1; npl += pl
        c1 = False; b1 = False
        for (k, t, pts) in lines.get(key, ()):
            d = min(segd(x, z, pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1]) for i in range(len(pts) - 1))
            if k == 'h' and t.get('covered') and d < 4: c1 = True
            if k == 'h' and t.get('bridge') and d < 3: b1 = True
            if k == 'p' and d < 2.5: pl = True
            if k == 'r' and t.get('railway') in ('rail', 'light_rail', 'tram', 'subway', 'monorail', 'narrow_gauge') and d < 3 and not t.get('tunnel'):
                rails['el' if (t.get('bridge') or (t.get('layer') or '0') not in ('0', '-1', '-2')) else 'gr'] += 1
        cov += c1; brd += b1
    n = len(smp)
    out.append({'place': r['place'], 'key': r['key'], 'i': r['i'], 'osm': {k: round(v / n, 2) for k, v in tb.most_common(4)}, 'plat': round(npl / n, 2), 'cov': round(cov / n, 2), 'brd': round(brd / n, 2),
                'rail': dict(rails), 'names': [k for k, v in names.most_common(2)]})
json.dump(out, open(outf, 'w'), ensure_ascii=False)
print(len(out), 'models labelled')
