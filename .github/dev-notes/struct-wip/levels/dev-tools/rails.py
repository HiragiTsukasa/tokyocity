# step 4: railways and expressways. The 2 m stations of st-viaducts (heights read in the scan, smoothed), with the tags of the map ways.
#   -> work/rail0.npz  per station: ch chain, s, x, z, y (NaN = none), t type, q source, l r deck edges, wl wr wall tops, cs cross slope, w index into rail_ways.pkl, g ground (0.5 m grid), g15 ; work/rail_ways.pkl ; work/rail_nodes.npz node -> y
import sys; sys.path.insert(0, __file__.rsplit('/', 1)[0])
from common import *
import pickle, ground
t0 = time.time(); W, C = pickle.load(open(V + 'data/chains.pkl', 'rb')); T = pickle.load(open(V + 'data/t_allf.pkl', 'rb')); Y = pickle.load(open(V + 'data/out_t_all/types.pkl', 'rb')); CS = np.load(V + 'data/cs.npy')
pos = {int(c): k for k, c in enumerate(T['ci'])}; off = T['off']; cols = {k: [] for k in 'ch s x z y t q l r wl wr cs w g'.split()}; NY = {}
def fill(v, lim=30):   # linear between measured stations at most 60 m apart
    i = np.nonzero(~np.isnan(v))[0]; o = np.full(len(v), np.nan, np.float32)
    if len(i) < 2: return o
    t = np.arange(len(v)); u = np.interp(t, i, v[i]); a = np.abs(t - i[np.clip(np.searchsorted(i, t), 0, len(i) - 1)]); b = np.abs(t - i[np.clip(np.searchsorted(i, t) - 1, 0, len(i) - 1)]); u[np.minimum(a, b) > lim] = np.nan; return u.astype(np.float32)
for c, h in enumerate(C):
    n = len(h['s']); lon, lat = pl.to_lonlat(h['E'], h['N']); x, z = ll2w(lon, lat); fx, fy = tile_of(x, z); m = .16
    keep = np.zeros(n, bool)
    for a in (-m, m):
        for b in (-m, m):
            u, iv = np.unique(np.floor(fx + a).astype(np.int64) * 100000 + np.floor(fy + b).astype(np.int64), return_inverse=True); keep |= np.array([(int(q) // 100000, int(q) % 100000) in TSET for q in u])[iv]
    if not keep.any(): continue
    k = pos.get(c)
    if k is None: y = np.full(n, np.nan, np.float32); t = np.zeros(n, np.int8); q = t; e = [np.full(n, np.nan, np.float32)] * 6
    else: a, b = int(off[k]), int(off[k + 1]); y = T['y'][a:b]; t = Y['T'][a:b]; q = T['src'][a:b]; e = [Y['S'][f][a:b] for f in ('el', 'er', 'wl', 'wr')] + [fill(CS[a:b]), Y['g'][a:b]]
    # nodes
    s = 0.0; last = None
    for w, rev in h['ways']:
        E = W[w]['E']; M = W[w]['N']; nd = W[w]['nd']
        if rev: E, M, nd = E[::-1], M[::-1], nd[::-1]
        if last is not None: s += math.hypot(E[0] - last[0], M[0] - last[1])
        cs = s + np.r_[0, np.cumsum(np.hypot(np.diff(E), np.diff(M)))]; s = float(cs[-1]); last = (E[-1], M[-1]); yy = np.interp(cs, h['s'], y)
        for i, v in zip(nd, yy):
            if v == v: NY.setdefault(int(i), []).append(float(v))
    for f, v in zip(('ch', 's', 'x', 'z', 'y', 't', 'q', 'w', 'l', 'r', 'wl', 'wr', 'cs', 'g'), [np.full(n, c, np.int32), h['s'], x, z, y, t, q, h['wi']] + e): cols[f].append(np.asarray(v)[keep])
R = {k: np.concatenate(v) for k, v in cols.items()}
# a line that leaves the map tiles and comes back is two lines (else a straight piece of up to 21 km would run across the gap): the part after the gap gets a chain number of its own, c0 keeps the number of st-viaducts
R['c0'] = R['ch'].copy(); same = R['ch'][1:] == R['ch'][:-1]; gap = same & (np.hypot(np.diff(R['x']), np.diff(R['z'])) > 2.6); i0 = np.r_[0, np.nonzero(~same | gap)[0] + 1]; i1 = np.r_[i0[1:], len(R['ch'])]; k = len(C)
for a, b in zip(i0, i1):
    if a and gap[a - 1]: R['ch'][a:b] = k; k += 1
print('chains cut at gaps', k - len(C))
R['g15'] = np.zeros(len(R['x']), np.float32)
for a in range(0, len(R['x']), 200000): R['g15'][a:a + 200000] = ground.z15(R['x'][a:a + 200000], R['z'][a:a + 200000])
for k in ('s', 'l', 'r', 'wl', 'wr', 'cs', 'g'): R[k] = R[k].astype(np.float32)
np.savez(WK + 'rail0.npz', **R); ids = np.fromiter(NY, np.int64, len(NY)); np.savez(WK + 'rail_nodes.npz', id=ids, y=np.array([np.mean(NY[int(i)]) for i in ids]), sp=np.array([np.ptp(NY[int(i)]) for i in ids]))
pickle.dump([dict(id=w['id'], cls=w['cls'], kind=w['kind'], svc=w['svc'], t=w['tags']) for w in W], open(WK + 'rail_ways.pkl', 'wb'), protocol=4)
print('stations', len(R['x']), 'km %.0f' % (len(R['x']) * .002), 'nodes', len(ids), 'node spread >0.3 m', int((np.array([np.ptp(v) for v in NY.values()]) > .3).sum()), '%.0f s' % (time.time() - t0))
cl = np.array([w['cls'] for w in W])[R['w']]
for n in np.unique(cl): m = cl == n; print(n, 'km %.0f' % (m.sum() * .002), 'no height km %.1f' % (np.isnan(R['y'][m]).sum() * .002), 'by type none/tunnel %.1f %.1f' % ((np.isnan(R['y'][m]) & (R['t'][m] == 0)).sum() * .002, (np.isnan(R['y'][m]) & (R['t'][m] == 5)).sum() * .002))
