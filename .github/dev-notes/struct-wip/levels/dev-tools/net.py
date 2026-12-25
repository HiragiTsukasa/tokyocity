# step 1: the network. Raw map ways (with their nodes) of all railways, expressways, roads, footways and stairs in the 576 map tiles of Tokyo.
#   -> work/net.pkl  dict(ways = list of dict(id, k, cls, tags, n = node indices), nid, X, Z = node ids and world coordinates, areas = closed ways mapped as areas)
import sys; sys.path.insert(0, __file__.rsplit('/', 1)[0])
from common import *
import pickle, collections
t0 = time.time()
CODE = dict(rail=0, narrow_gauge=0, preserved=0, subway=1, light_rail=2, monorail=3, tram=4, funicular=5, motorway=10, motorway_link=11, trunk=20, trunk_link=21, primary=22, primary_link=23, secondary=24, secondary_link=25,
            tertiary=26, tertiary_link=27, residential=28, unclassified=28, living_street=28, road=28, service=29, track=30, raceway=31, busway=31, rest_area=29,
            footway=40, path=41, pedestrian=42, cycleway=43, corridor=44, bridleway=45, platform=46, elevator=47, steps=48)
xs = [tile_box(*t) for t in TILES]; BX = (min(b[0] for b in xs) - 300, min(b[1] for b in xs) - 300, max(b[2] for b in xs) + 300, max(b[3] for b in xs) + 300)
NB = {(tx + dx, ty + dy) for tx, ty in TILES for dx in (-1, 0, 1) for dy in (-1, 0, 1)}
MARG = 250  # metres around the tiles that are kept
def near_tiles(x, z):
    """does the way touch one of the map tiles (or come within about MARG of one)?"""
    fx, fy = tile_of(x, z); m = MARG / 1987.
    for a in (-m, 0, m):
        for b in (-m, 0, m):
            for k in set(zip((np.floor(fx + a)).astype(int).tolist(), (np.floor(fy + b)).astype(int).tolist())):
                if k in TSET: return True
    return False
nid = {}; XY = []; ways = []; areas = []; cnt = collections.Counter()
KEEP = ('bridge', 'tunnel', 'layer', 'level', 'covered', 'indoor', 'embankment', 'cutting', 'ramp', 'incline', 'step_count', 'conveying', 'width', 'lanes', 'oneway', 'name', 'bridge:name', 'ref', 'area', 'footway', 'service', 'location', 'maxheight', 'foot', 'access', 'crossing', 'surface', 'ford', 'bridge:structure', 'level:ref', 'highway', 'railway', 'handrail', 'motor_vehicle', 'usage')
def add(id_, tags, nd, lon, lat, src):
    x, z = ll2w(lon, lat)
    if x.max() < BX[0] or x.min() > BX[2] or z.max() < BX[1] or z.min() > BX[3] or not near_tiles(x, z): return
    k = tags.get('railway') if src == 'rail' else tags.get('highway'); c = CODE.get(k)
    if c is None: cnt['skipped ' + str(k)] += 1; return
    ix = []
    for i, q in enumerate(nd):
        if q is None: q = -(id_ * 1000 + i)   # node without id (cut at the border of the extract)
        j = nid.get(q)
        if j is None: j = nid[q] = len(XY); XY.append((float(x[i]), float(z[i])))
        if not ix or ix[-1] != j: ix.append(j)
    if len(ix) < 2: return
    w = dict(id=id_, c=c, src=src, t={a: b for a, b in tags.items() if a in KEEP}, n=np.array(ix, np.int32))
    if tags.get('area') == 'yes' and ix[0] == ix[-1] and len(ix) >= 4: areas.append(w); cnt['area'] += 1; return
    ways.append(w); cnt[k] += 1
W, _ = pickle.load(open(V + 'data/chains.pkl', 'rb'))
for w in W:
    lon, lat = pl.to_lonlat(w['E'], w['N']); add(w['id'], w['tags'], w['nd'], np.asarray(lon), np.asarray(lat), 'rail' if w['kind'] == 'rail' else 'road')
have = {w['id'] for w in ways}; print('rail and motorway ways', len(ways), '%.0f s' % (time.time() - t0))
for f in ('road', 'walk', 'steps'):
    for l in open(L + 'data/osm/%s.ndjson' % f, encoding='utf8'):
        w = json.loads(l)
        if w['id'] in have: continue
        have.add(w['id']); ll = np.array(w['ll'])
        if len(ll) < 2: continue
        nd = w['nd']
        if len(nd) != len(ll): nd = [None] * len(ll); cnt['node count differs'] += 1
        add(w['id'], w['tags'], nd, ll[:, 0], ll[:, 1], 'road')
    print(f, len(ways), '%.0f s' % (time.time() - t0))
XY = np.array(XY); ids = np.empty(len(nid), np.int64)
for q, j in nid.items(): ids[j] = q
pickle.dump(dict(ways=ways, areas=areas, nid=ids, X=XY[:, 0], Z=XY[:, 1]), open(WK + 'net.pkl', 'wb'), protocol=4)
print('ways', len(ways), 'nodes', len(XY), 'areas', len(areas), '%.0f s' % (time.time() - t0)); print(cnt.most_common(60))
