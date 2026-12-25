# step 3e: which vertices of the station graph lie on water (the ground grid shows the river bed or the water there, never a road)  -> work/wet.npz w
import sys; sys.path.insert(0, __file__.rsplit('/', 1)[0])
from common import *
from PIL import Image, ImageDraw
t0 = time.time(); s = np.load(WK + 'st.npz'); x, z = s['x'], s['z']; tx, ty = tile_of(x, z); tx = np.floor(tx).astype(int); ty = np.floor(ty).astype(int); key = tx * 100000 + ty; o = np.argsort(key, kind='stable'); u, a = np.unique(key[o], return_index=True); b = np.r_[a[1:], len(o)]; at = {int(k): (int(p), int(q)) for k, p, q in zip(u, a, b)}; P = {}; wet = np.zeros(len(x), bool)
for l in open(WK + 'water.ndjson'): r = json.loads(l); P.setdefault(r['t'][0] * 100000 + r['t'][1], []).append(r['rings'])
for k, L_ in P.items():
    if k not in at: continue
    i = o[at[k][0]:at[k][1]]; x0, z0, x1, z1 = tile_box(k // 100000, k % 100000); W, H = int((x1 - x0) * 2) + 2, int((z1 - z0) * 2) + 2; im = Image.new('1', (W, H)); d = ImageDraw.Draw(im)
    for rings in L_:
        for j, r in enumerate(rings): d.polygon([((r[n] - x0) * 2, (r[n + 1] - z0) * 2) for n in range(0, len(r), 2)], fill=0 if j else 1)
    m = np.asarray(im); wet[i] = m[np.clip(((z[i] - z0) * 2).astype(int), 0, H - 1), np.clip(((x[i] - x0) * 2).astype(int), 0, W - 1)]
# piers, quays and solid decks inside a water area: both ground models show a surface there more than 1.5 m above the water around (lowest tenth of the wet places within 150 m) -> dry
from scipy.spatial import cKDTree
c = np.load(WK + 'col.npz'); g, h = c['g'].astype(float), c['g15'].astype(float); i = np.nonzero(wet)[0]; T = cKDTree(np.column_stack([x[i], z[i]])); lo = np.fmin(g[i], h[i]); hi = np.fmin(np.where(np.isfinite(g[i]), g[i], -99), np.where(np.isfinite(h[i]), h[i], -99)); q = np.nonzero(hi > -90)[0]; dry = 0
for k in q:
    n = T.query_ball_point([x[i[k]], z[i[k]]], 150.); v = lo[n]; v = v[np.isfinite(v)]
    if len(v) >= 5 and hi[k] > np.percentile(v, 10) + 1.5: wet[i[k]] = False; dry += 1
print('solid ground inside water areas', dry)
np.savez(WK + 'wet.npz', w=wet); print('vertices on water', int(wet.sum()), 'of', len(wet), 'on plain ways', int(np.unique(np.r_[s['ea'][~s['wflag'][s['ew']]], s['eb'][~s['wflag'][s['ew']]]])[wet[np.unique(np.r_[s['ea'][~s['wflag'][s['ew']]], s['eb'][~s['wflag'][s['ew']]]])]].size), '%.0f s' % (time.time() - t0))
