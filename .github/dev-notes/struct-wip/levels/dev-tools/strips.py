# step 11: deck edges and side walls along every raised line; lines that share a deck meet in the middle between them; footways that run on the deck of a road bridge get its kind (2)
#   work/lines.pkl + work/edges.npz -> work/lines2.pkl (same list; l r wl wr per point: metres, NaN unknown; hl hr = 1: the deck goes on to the neighbour on that side, no edge there)
import sys; sys.path.insert(0, __file__.rsplit('/', 1)[0])
from common import *
import pickle, warnings
from scipy.spatial import cKDTree
warnings.filterwarnings('ignore'); t0 = time.time(); OUT = pickle.load(open(WK + 'lines.pkl', 'rb')); Ed = dict(np.load(WK + 'edges.npz')); row = {int(v): i for i, v in enumerate(Ed['v'])}; e_, etx, etz = Ed['e'], Ed['tx'], Ed['tz']
def med(s, v, w):   # running median over +- w metres, NaN where fewer than 2 values
    n = len(s); o = np.full(n, np.nan)
    if not np.isfinite(v).any(): return o
    a = np.searchsorted(s, s - w); b = np.searchsorted(s, s + w, side='right')
    for i in range(n):
        q = v[a[i]:b[i]]; q = q[np.isfinite(q)]
        if len(q) >= 2 or (len(q) and n < 6): o[i] = np.median(q)
    return o
def fill(s, v, gap):   # gaps up to gap metres straight across, ends held for 12 m
    k = np.isfinite(v)
    if not k.any() or k.all(): return v
    i = np.nonzero(k)[0]; o = np.interp(s, s[i], v[i]); a, b = runs(~k)
    for p, q in zip(a, b):
        L = (s[q] if q < len(s) else s[-1]) - (s[p - 1] if p else s[0]); lim = gap if p and q < len(s) else 12
        if L > lim: o[p:q] = np.nan
    return o
RAISED = (1, 2, 3, 8, 9); nst = nk = 0
for o in OUT:
    n = len(o['x']); k = np.isin(o['k'], RAISED)
    if o['g'] in (0, 4):
        for c in ('l', 'r', 'wl', 'wr'): v = o[c].astype(float); v[~k] = np.nan; o[c] = v
        continue
    q = np.full((n, 4), np.nan)
    if k.any():
        tx, tz = np.gradient(o['x']), np.gradient(o['z']); r = np.array([row.get(int(v), -1) for v in o['v']]); h = (r >= 0) & k
        if h.any():
            w = 14. if o['g'] == 1 else 7. if o['g'] == 2 else 4.; rr = r[h]; sg = tx[h] * etx[rr] + tz[h] * etz[rr] >= 0; a = e_[rr][:, :4].astype(float); a = np.where(sg[:, None], a, a[:, [1, 0, 3, 2]]); q[h] = a
            for c in range(4): q[:, c] = fill(o['s'], med(o['s'], q[:, c], w), 40 if o['g'] == 1 else 20)
            q[~k] = np.nan; q[:, :2] = np.where(q[:, :2] < .35, .35, q[:, :2]); nst += int(k.sum()); nk += int((np.isfinite(q[:, :2]).all(1) & k).sum())
    o['l'], o['r'], o['wl'], o['wr'] = q.T
print('own edges: places', nst, 'with both edges %.2f' % (nk / max(1, nst)), '%.0f s' % (time.time() - t0), flush=True)
# ---- neighbours on the same deck
I = np.concatenate([np.full(len(o['x']), i) for i, o in enumerate(OUT)]); J = np.concatenate([np.arange(len(o['x'])) for o in OUT]); cat = lambda c: np.concatenate([np.asarray(o[c], float) for o in OUT]); X, Z, Y, Kd, L_, R_ = cat('x'), cat('z'), cat('y'), cat('k'), cat('l'), cat('r'); G = np.concatenate([np.full(len(o['x']), o['g']) for o in OUT]); TX = np.concatenate([np.gradient(o['x']) for o in OUT]); TZ = np.concatenate([np.gradient(o['z']) for o in OUT]); l = np.maximum(np.hypot(TX, TZ), 1e-9); TX /= l; TZ /= l
use = np.isin(Kd, RAISED) & np.isfinite(Y); u = np.nonzero(use)[0]; u = u[~((G[u] == 0) | (G[u] == 4)) | (J[u] % 2 == 0)]; T = cKDTree(np.column_stack([X[u], Z[u]])); HL = np.zeros(len(X), np.uint8); HR = np.zeros(len(X), np.uint8); onroad = np.zeros(len(X), bool); q = np.nonzero(use)[0]; hw0 = np.array([2.6, 9., 2.2, 1.6, 6.])
for a in range(0, len(q), 60000):
    i = q[a:a + 60000]; g = G[i]; dl = np.full(len(i), 1e9); dr = np.full(len(i), 1e9); el = np.where(np.isfinite(L_[i]), L_[i], hw0[g]); er = np.where(np.isfinite(R_[i]), R_[i], hw0[g]); d, n = T.query(np.column_stack([X[i], Z[i]]), k=48, distance_upper_bound=20.)
    for k in range(48):
        ok = np.isfinite(d[:, k]); m = np.nonzero(ok)[0]; j = u[n[ok, k]]; p = i[m]; dx, dz = X[j] - X[p], Z[j] - Z[p]; al = np.abs(dx * TX[p] + dz * TZ[p]); lat = dx * TZ[p] - dz * TX[p]; f = (I[j] != I[p]) & (al < 2.2) & (np.abs(TX[p] * TX[j] + TZ[p] * TZ[j]) > .8) & (np.abs(Y[p] - Y[j]) < .7 + .03 * np.abs(lat)) & (np.abs(lat) > .3); gp, gj = G[p], G[j]
        same = np.where(gp == 0, gj == 0, np.where((gp == 1) | (gp == 4), (gj == 1) | (gj == 4), True)); s1 = f & same & (lat > 0) & (lat < el[m] + .6); dl[m[s1]] = np.minimum(dl[m[s1]], lat[s1]); s2 = f & same & (lat < 0) & (-lat < er[m] + .6); dr[m[s2]] = np.minimum(dr[m[s2]], -lat[s2])
        # a footway inside the edges of a road deck
        c = f & (gp == 2) & ((gj == 1) | (gj == 4)); la = np.abs(lat); w = np.where(-(dx * TZ[j] - dz * TX[j]) > 0, np.where(np.isfinite(L_[j]), L_[j], hw0[1] + 3), np.where(np.isfinite(R_[j]), R_[j], hw0[1] + 3)); c &= la < w + .7; onroad[p[c]] = True
    b = dl < 1e8; L_[i[b]] = np.minimum(np.where(np.isfinite(L_[i[b]]), L_[i[b]], 1e9), dl[b] / 2); HL[i[b]] = 1; b = dr < 1e8; R_[i[b]] = np.minimum(np.where(np.isfinite(R_[i[b]]), R_[i[b]], 1e9), dr[b] / 2); HR[i[b]] = 1
off = np.r_[0, np.cumsum([len(o['x']) for o in OUT])]; nf = 0; nl = 0
for i, o in enumerate(OUT):
    a, b = off[i], off[i + 1]; o['l'], o['r'] = L_[a:b].copy(), R_[a:b].copy(); o['hl'], o['hr'] = HL[a:b].copy(), HR[a:b].copy(); o['wl'] = np.where(o['hl'] > 0, 0, o['wl']); o['wr'] = np.where(o['hr'] > 0, 0, o['wr'])
    if o['g'] == 2:
        m = onroad[a:b] & np.isin(o['k'], (8, 9, 3))
        if m.any():
            s = o['s']; f = np.array([m[np.abs(s - t) <= 8].mean() for t in s]) > .5; f &= np.isin(o['k'], (8, 9, 3)); nf += int(f.sum()); nl += 1; o['k'] = np.where(f, 2, o['k']).astype(np.uint8)
print('shares the deck on a side: places', int(((HL | HR) > 0).sum()), 'footway places on road decks', nf, 'in lines', nl, '%.0f s' % (time.time() - t0)); pickle.dump(OUT, open(WK + 'lines2.pkl', 'wb'), 4)
for g, nm in ((0, 'rail'), (4, 'expressway'), (1, 'road'), (2, 'foot'), (3, 'steps')):
    m = use & (G == g) & np.isin(Kd, (1, 2, 8, 9)); w = L_[m] + R_[m]; print('%-10s raised places %7d with edges %.2f width p10 p50 p90 %s' % (nm, m.sum(), np.isfinite(w).mean(), np.nanpercentile(w, [10, 50, 90]).round(1)))
print('%.0f s' % (time.time() - t0))
