# step 4b: heights for the open railway and expressway stretches that have none (mostly outside Tokyo; the Ome line above Ome), all marked as assumed (q = 11):
# ground of the elevation tiles smoothed like a track, bridges from end to end, long viaducts at a usual height; two raised lines that are newer than the scan; the first 100 m of tunnels without a height.
#   work/rail0.npz -> work/rail.npz (same columns)
import sys; sys.path.insert(0, __file__.rsplit('/', 1)[0])
from common import *
import pickle, scipy.sparse as sp, scipy.sparse.linalg as sla
from scipy.spatial import cKDTree
t0 = time.time(); R = dict(np.load(WK + 'rail0.npz')); RW = pickle.load(open(WK + 'rail_ways.pkl', 'rb')); on = lambda v: v not in (None, 'no'); n = len(R['x']); w = R['w']; ch = R['ch']
cls = np.array([q['cls'] for q in RW]); mot = np.array([q['kind'] == 'motorway' for q in RW]); lnk = cls == 'motorway_link'; br = np.array([on(q['t'].get('bridge')) for q in RW]); tu = np.array([on(q['t'].get('tunnel')) for q in RW]); y = R['y'].astype(float); g = R['g15'].astype(float); hh = np.where(mot, np.where(lnk, 8., 10.), np.where(cls == 'monorail', 10., 7.5))
q0 = R['q'].copy(); import follow, mouths; flw = follow.fix(R, RW, y, R['q'], R['t'], tu, br, mot); fixed = mouths.fix(R, RW, y, R['q'], R['t'], tu, br, mot) | flw
# ---- long gaps of the scan above a road: the interpolated track has to leave the road its headroom (assumed): x, z, height of the road (measured on both sides)
OVER = [(-1436., 7717., 6.45)]   # Katsushima canal: expressway 1 and the monorail pass over the road bridge
from scipy.interpolate import PchipInterpolator
for x0, z0, yr in OVER:
    d = np.hypot(R['x'] - x0, R['z'] - z0); m = (d < 40) & np.isin(R['q'], (3, 4, 5, 8, 9)) & (mot[w] | (cls[w] == 'monorail'))
    for c in np.unique(ch[m]):
        k = np.nonzero(m & (ch == c))[0]; k = int(k[np.argmin(d[k])]); a = b = k; H = yr + 4.5 + (1.4 if cls[w[k]] == 'monorail' else 2.0); io = np.isin(R['q'], (3, 4, 5, 8, 9))
        while a > 0 and ch[a - 1] == c and io[a - 1]: a -= 1
        while b < n - 1 and ch[b + 1] == c and io[b + 1]: b += 1
        if y[k] >= H - .1: continue
        kn = [i for i in (a - 31, a - 16, a - 1) if i >= 0 and ch[i] == c] + [k - 8, k + 8] + [i for i in (b + 1, b + 16, b + 31) if i < n and ch[i] == c]; f = PchipInterpolator(kn, [H if abs(i - k) <= 8 else y[i] for i in kn]); j = np.arange(a, b + 1); old = y[k]; y[j] = f(j); R['q'][j] = 5
        print('track over a road in a gap of the scan: chain %d %s at %.0f %.0f %.1f -> %.1f, %d m, steepest %.1f %%' % (c, cls[w[k]], R['x'][k], R['z'][k], old, H, 2 * len(j), 50 * np.abs(np.diff(y[j])).max()))
# ---- raised since the scan: Keio line Chitose-Karasuyama - Sengawa
RAISE = {93328187: 8.0, 777012690: 8.0}; rs = np.zeros(n, bool)
for a, q in enumerate(RW):
    if q['id'] in RAISE:
        i = np.nonzero(w == a)[0]; rs[i] = True; c = ch[i[0]]
        for d in (1, -1):   # on to the old viaduct (its ramp has gone)
            j = i[-1] + 1 if d > 0 else i[0] - 1; k = 0
            while 0 <= j < n and ch[j] == c and k < 200: k += 1; j += d
            r = np.arange(i[-1] + 1, j) if d > 0 else np.arange(i[0] - 1, j, -1); hi = r[R['t'][r] == 4]
            if len(hi) > 60: top = np.nanmax(y[r]); q_ = r[: int(np.argmax(y[r] > top - .15))]; rs[q_] = True
y[rs] = np.nan; print('raised since the scan: stations', int(rs.sum()))
# single readings between two gaps (grids end at the border of Tokyo): not to be trusted
a, b = runs(np.isfinite(y)); nd = 0
for p, q in zip(a, b):
    c = np.nonzero(np.diff(ch[p:q]))[0] + p + 1; e = np.r_[p, c, q]
    for u, v in zip(e[:-1], e[1:]):
        gu = u > 0 and ch[u - 1] == ch[u] and np.isnan(y[u - 1]) and not tu[w[u - 1]]; gv = v < n and ch[v] == ch[v - 1] and np.isnan(y[v]) and not tu[w[v]]
        if v - u < 15 and (gu or gv) and not tu[w[u:v]].any() and not fixed[u:v].any(): nd += v - u; y[u:v] = np.nan
print('stations between gaps dropped', nd)
B = br[w] | (rs & (R['t'] == 4)); U = tu[w]; free = np.isnan(y) & ~U; tf = np.zeros(n, bool); a, b = runs(np.isnan(y) & U)   # tunnels up to 3.5 km that come out again: part of the same solution
for p, q in zip(a, b):
    c = np.nonzero(np.diff(ch[p:q]))[0] + p + 1; e = np.r_[p, c, q]
    for u, v in zip(e[:-1], e[1:]):
        if u > 0 and v < n and ch[u - 1] == ch[u] and ch[v] == ch[v - 1] and v - u < 1750 and not U[u - 1] and not U[v]: tf[u:v] = True
free |= tf; a, b = runs(free); cut = []   # runs do not cross chains
for p, q in zip(a, b): c = np.nonzero(np.diff(ch[p:q]))[0] + p + 1; e = np.r_[p, c, q]; cut += list(zip(e[:-1], e[1:]))
print('open runs without a height', len(cut), 'km %.0f' % (free.sum() * .002))
# ---- ground without holes, smoothed over 120 m
gs = g.copy()
for p, q in zip(*[np.nonzero(np.r_[True, np.diff(ch) != 0])[0], np.r_[np.nonzero(np.diff(ch) != 0)[0] + 1, n]]):
    if not free[p:q].any(): continue
    v = gs[p:q]; k = np.isfinite(v)
    if not k.any(): v[:] = 3
    elif not k.all(): v[~k] = np.interp(np.nonzero(~k)[0], np.nonzero(k)[0], v[k])
    f = np.convolve(np.pad(v, 30, mode='edge'), np.ones(61) / 61, 'valid'); gs[p:q] = f
var = np.full(n, -1, np.int64); knots = []; ns = 0
for p, q in cut:
    k = np.r_[np.arange(p, q - 1, 5), q - 1] if q - p > 1 else np.array([p]); var[k] = np.arange(ns, ns + len(k)); ns += len(k); knots.append(k)
rows = []; cols = []; vals = []; rhs = []; wt = []; rb_ = []; nr = 0
def eq(ix, co, r, s, rob=0):
    global nr
    for i, c in zip(ix, co): rows.append(nr); cols.append(i); vals.append(c)
    rhs.append(r); wt.append(1 / s ** 2); rb_.append(rob); nr += 1
SLP = []
for (p, q), k in zip(cut, knots):
    c = ch[p]; pre = [j for j in range(p - 1, p - 17, -5) if j >= 0 and ch[j] == c and y[j] == y[j]][::-1]; post = [j for j in range(q, q + 16, 5) if j < n and ch[j] == c and y[j] == y[j]]; seq = pre + k.tolist() + post; m = mot[w[p]]; s = R['s'][seq].astype(float)
    if ch[p] == c and any(R['s'][seq[i + 1]] <= R['s'][seq[i]] for i in range(len(seq) - 1)): s = np.maximum.accumulate(s + np.arange(len(s)) * 1e-3)
    for i in range(1, len(seq) - 1):
        d1, d2 = s[i] - s[i - 1], s[i + 1] - s[i]; h = (d1 + d2) / 2; co = [1 / d1 / h, -(1 / d1 + 1 / d2) / h, 1 / d2 / h]; ix = []; cv = []; r = 0
        for j, v in zip((seq[i - 1], seq[i], seq[i + 1]), co):
            if var[j] >= 0: ix.append(var[j]); cv.append(v)
            else: r -= v * y[j]
        if ix: eq(ix, cv, r, 1 / 3000. / math.sqrt(h / 10))      # curvature of about 1 / 3,000 m
    for i in range(len(seq) - 1):
        if var[seq[i]] >= 0 and var[seq[i + 1]] >= 0: SLP.append((var[seq[i]], var[seq[i + 1]], s[i + 1] - s[i], .64 if cls[w[p]] == 'funicular' else .06 if lnk[w[p]] else .045 if m else .033))
    b_ = B[k]; ra, rb = runs(b_); long_ = np.zeros(len(k), bool)
    for u, v in zip(ra, rb):
        L_ = (v - u) * 10
        if L_ > 260: e0 = 120 if u > 0 or pre else 0; e1 = 120 if v < len(k) or post else 0; long_[u + e0 // 10: v - e1 // 10] = True
    for i, j in enumerate(k):
        if rs[j]: eq([var[j]], [1], gs[j] + 8.0, 1.5)
        elif tf[j]: eq([var[j]], [1], gs[j] - 8, 60.)
        elif not b_[i]: eq([var[j]], [1], gs[j], .5, cls[w[j]] != 'funicular')
        elif long_[i]: eq([var[j]], [1], gs[j] + hh[w[j]], 2.)
        else: eq([var[j]], [1], gs[j] + 3, 15.)
# ---- the same place in two chains: one height
ends = np.array([j for (p, q), k in zip(cut, knots) for j in (k[0], k[-1])]); st = np.nonzero((np.r_[True, np.diff(ch) != 0]) | (np.r_[np.diff(ch) != 0, True]))[0]; T = cKDTree(np.column_stack([R['x'], R['z']])); nt = 0
for j in st:
    near = [i for i in T.query_ball_point([R['x'][j], R['z'][j]], 1.05) if ch[i] != ch[j] and (not U[i] or tf[i])]
    if not near: continue
    i = min(near, key=lambda i: math.hypot(R['x'][i] - R['x'][j], R['z'][i] - R['z'][j]))
    def expr(j):   # knots around a station
        if var[j] >= 0: return [var[j]], [1.], 0.
        if y[j] == y[j]: return [], [], y[j]
        p = j; q = j
        while p >= 0 and ch[p] == ch[j] and var[p] < 0: p -= 1
        while q < n and ch[q] == ch[j] and var[q] < 0: q += 1
        if p < 0 or q >= n or ch[p] != ch[j] or ch[q] != ch[j]: return None
        t = (j - p) / (q - p); return [var[p], var[q]], [1 - t, t], 0.
    A_, B_ = expr(j), expr(i)
    if A_ is None or B_ is None or not (A_[0] or B_[0]): continue
    eq(A_[0] + B_[0], A_[1] + [-v for v in B_[1]], B_[2] - A_[2], .03); nt += 1
A = sp.csr_matrix((vals, (rows, cols)), shape=(nr, ns)); W_ = np.array(wt); r_ = np.array(rhs); SL = np.array(SLP); D = sp.csr_matrix((np.r_[-1 / SL[:, 2], 1 / SL[:, 2]], (np.r_[np.arange(len(SL)), np.arange(len(SL))], np.r_[SL[:, 0], SL[:, 1]])), shape=(len(SL), ns)); Y = None; rb_ = np.array(rb_) > 0; W0 = W_.copy()
for it in range(9):
    if Y is None: M = A.T @ sp.diags(W_) @ A; b = A.T @ (W_ * r_)
    else: re = np.abs(A @ Y - r_); W_ = np.where(rb_, W0 * np.minimum(1, 1. / np.maximum(re, 1e-6)), W0); sl = D @ Y; ov = np.abs(sl) > SL[:, 3]; ws = np.where(ov, 1 / .001 ** 2, 0); M = A.T @ sp.diags(W_) @ A + D.T @ sp.diags(ws) @ D; b = A.T @ (W_ * r_) + D.T @ (ws * np.sign(sl) * SL[:, 3])
    Y = sla.spsolve((M + sp.eye(ns) * 1e-9).tocsc(), b)
sl = np.abs(D @ Y); print('unknowns', ns, 'ties', nt, 'steeper than the limit + 0.3 %%: %d' % int((sl > SL[:, 3] + .003).sum()), 'max %.3f' % sl.max(), '%.0f s' % (time.time() - t0))
t = R['t'].copy(); q_ = R['q'].copy()
for (p, q), k in zip(cut, knots): j = np.arange(p, q); y[j] = np.interp(j, k, Y[var[k]]); t[j] = np.where(tf[j], 5, np.where(B[j] | rs[j], 4, 1)); q_[j] = 11
# ---- tunnels with both ends known: straight from mouth to mouth
a, b = runs(np.isnan(y) & U); nt2 = 0
for p, q in zip(a, b):
    c = np.nonzero(np.diff(ch[p:q]))[0] + p + 1; e = np.r_[p, c, q]
    for u, v in zip(e[:-1], e[1:]):
        if u > 0 and v < n and ch[u - 1] == ch[u] and ch[v] == ch[v - 1] and np.isfinite(y[u - 1]) and np.isfinite(y[v]):
            L_ = (v - u + 1) * 2; dy = y[v] - y[u - 1]; lim = .6 if cls[w[u]] == 'funicular' else .08 if mot[w[u]] else .06
            if L_ < 3500 and abs(dy) / L_ < lim: y[u:v] = y[u - 1] + dy * np.arange(1, v - u + 1) / (v - u + 1); q_[u:v] = 11; nt2 += 1
print('tunnels filled from mouth to mouth', nt2)
# ---- the first 100 m of tunnels without a height go on as the track comes in
un = np.isnan(y); a, b = runs(un & U); nm = 0
for p, q in zip(a, b):
    for j, d in ((p, 1), (q - 1, -1)):
        o = j - d
        if o < 0 or o >= n or ch[o] != ch[j] or y[o] != y[o]: continue
        o2 = o - d * 25; sl = 0
        if 0 <= o2 < n and ch[o2] == ch[j] and y[o2] == y[o2]: sl = max(-.04, min(.01, (y[o] - y[o2]) / 50))
        m = min(50, q - p); i = j + d * np.arange(m); i = i[(i >= p) & (i < q)]; v = y[o] + sl * 2 * np.arange(1, len(i) + 1); z_ = np.isnan(y[i]); y[i[z_]] = v[z_]; q_[i[z_]] = 11; nm += 1
import twintracks; twintracks.fix(R, RW, y, q_, t)      # parked trains, pits, two tracks filled in differently
mv = np.isfinite(R['y']) & np.isfinite(y) & (np.abs(R['y'] - y) > .3)      # walls and cross slope were measured against the old height
for k in ('wl', 'wr', 'cs'): R[k][mv] = np.nan
R['y'] = y.astype(np.float32); R['t'] = t; R['q'] = q_; np.savez(WK + 'rail_new.npz', **R); os.replace(WK + 'rail_new.npz', WK + 'rail.npz'); print('tunnel mouths carried on', nm, 'open km without a height now %.1f' % ((np.isnan(y) & ~U).sum() * .002), '%.0f s' % (time.time() - t0))
