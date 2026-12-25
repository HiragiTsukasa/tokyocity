# step 11d: heights of the pedestrian decks (path polygons of the map tiles that do not lie on the ground)
#   work/polys.ndjson, work/lines3.pkl, scan points, ground -> work/areas.pkl  [dict(t, i, sub, lay, br, k kind, sc source, cf, pts n x 3 support points inside the polygon, share of measured points)]
import sys; sys.path.insert(0, __file__.rsplit('/', 1)[0])
from common import *
import pickle, ctypes as Ct, ground, columns, collections
from scipy.spatial import cKDTree
from shapely.geometry import Polygon, Point
from shapely import contains_xy, prepare
import scipy.sparse as sp, scipy.sparse.linalg as sla
t0 = time.time(); P = [json.loads(l) for l in open(WK + 'polys.ndjson')]; P = [p for p in P if p['sub'] != 'platform' and (p['lay'] or 0) >= 0 and p['br'] != 'tunnel']
OUT = pickle.load(open(WK + 'lines3.pkl', 'rb')); S_ = [o for o in OUT if o['g'] in (1, 2, 3)]
LX = np.concatenate([o['x'] for o in S_]); LZ = np.concatenate([o['z'] for o in S_]); LY = np.concatenate([o['y'] for o in S_]); LK = np.concatenate([o['k'] for o in S_]); LG = np.concatenate([np.full(len(o['x']), o['g']) for o in S_]); LL = np.concatenate([np.full(len(o['x']), o['lay']) for o in S_]); LS = np.concatenate([o['sc'] for o in S_]); LT = cKDTree(np.column_stack([LX, LZ])); print('polygons', len(P), 'line places', len(LX), '%.0f s' % (time.time() - t0), flush=True)
# ---- places inside: a world grid of 4 m (decks) or 8 m (others), small ones get their middle
GX = []; GZ = []; GP = []; POLY = []
for i, p in enumerate(P):
    r = [np.array(q).reshape(-1, 2) for q in p['rings']]
    try: g = Polygon(r[0], [q for q in r[1:] if len(q) > 3]); g = g if g.is_valid else g.buffer(0)
    except Exception: g = None
    POLY.append(g)
    if g is None or g.is_empty: continue
    raised = (p['lay'] or 0) > 0 or p['br'] == 'bridge'; st = 4. if raised else 8.
    a, b, c, d = g.bounds; X, Z = np.meshgrid(np.arange(math.ceil(a / st) * st, c + .01, st), np.arange(math.ceil(b / st) * st, d + .01, st)); X = X.ravel(); Z = Z.ravel(); m = contains_xy(g.buffer(-.3) if raised else g, X, Z) if len(X) else np.zeros(0, bool); X, Z = X[m], Z[m]
    if len(X) < 3: q = g.representative_point(); e = g.exterior; more = [(q.x, q.y)] + [(e.interpolate(t, normalized=True).x * .8 + q.x * .2, e.interpolate(t, normalized=True).y * .8 + q.y * .2) for t in (0, .25, .5, .75)]; X = np.r_[X, [v[0] for v in more]]; Z = np.r_[Z, [v[1] for v in more]]
    GX.append(X); GZ.append(Z); GP.append(np.full(len(X), i))
X = np.concatenate(GX); Z = np.concatenate(GZ); I = np.concatenate(GP); n = len(X); print('places', n, '%.0f s' % (time.time() - t0), flush=True)
# ---- ground and scan points there
lib = Ct.CDLL(WK + 'libscan.so'); lib.gather.restype = Ct.c_int64; ptr = lambda a: a.ctypes.data_as(Ct.c_void_p); MX_ = 90; E, N = w2p(X, Z); co = sheet_code(E, N); g = np.full(n, np.nan, np.float32); g15 = ground.z15(X, Z).astype(np.float32); od = np.argsort(co, kind='stable'); u, s = np.unique(co[od], return_index=True); e = np.r_[s[1:], n]; col = [None] * n
for k, c in enumerate(u):
    i = od[s[k]:e[k]]; E0, N0 = sheet_corner(c); a = ground.grid(c)
    if a is not None: g[i] = ground.med3(a, (300 - (N[i] - N0)) * 2, (E[i] - E0) * 2)
    m = np.isnan(g[i]); g[i[m]] = g15[i[m]]; p = columns.points(c)
    if p is None: continue
    q = [np.ascontiguousarray(v, np.float32) for v in (E[i] - E0, N[i] - N0, np.nan_to_num(g[i], nan=0.))]; oz = np.zeros(len(i) * MX_, np.int16); od_ = np.zeros(len(i) * MX_, np.uint8); oc = np.zeros(len(i) * MX_, np.uint8); on_ = np.zeros(len(i), np.int32); ot = np.zeros(len(i), np.int32)
    lib.gather(Ct.c_int64(len(p[0])), ptr(p[0]), ptr(p[1]), ptr(p[2]), ptr(p[3]), len(i), ptr(q[0]), ptr(q[1]), ptr(q[2]), Ct.c_float(2.0), MX_, ptr(oz), ptr(od_), ptr(oc), ptr(on_), ptr(ot), int(c) & 0x7fffffff); b = np.r_[0, np.cumsum(on_)]
    for j in range(len(i)):
        if on_[j]: col[i[j]] = (oz[b[j]:b[j + 1]] / 100. + np.nan_to_num(g[i[j]]), oc[b[j]:b[j + 1]].copy())
    if k % 400 == 0: print(k, len(u), '%.0f s' % (time.time() - t0), flush=True)
def levels(c, g):   # flat surfaces in a column: (height, points, share of class 3)
    z, k = c; o = np.argsort(z); z = z[o]; k = k[o]; out = []; a = 0
    m = z > g + .5; z = z[m]; k = k[m]
    while len(z) >= 3:
        h = np.histogram(z, np.arange(z.min() - .1, z.max() + .3, .1))[0]; f = np.convolve(h, np.ones(4), 'valid') if len(h) > 4 else np.array([h.sum()]); b = int(np.argmax(f))
        if f[b] < 3: break
        lo = z.min() - .1 + b * .1; q = (z >= lo - .02) & (z <= lo + .42); out.append((float(np.median(z[q])), int(q.sum()), float((k[q] == 3).mean()))); w = (z < lo - .3) | (z > lo + .7); z = z[w]; k = k[w]
        if len(out) > 7: break
    return out
off = np.r_[0, np.cumsum([len(x) for x in GX])]; pid = [int(q[0]) for q in GP]; R = []; st = collections.Counter(); ares = collections.Counter()
for a, i in enumerate(pid):
    p = P[i]; G = POLY[i]; b0, b1 = off[a], off[a + 1]; x, z = X[b0:b1], Z[b0:b1]; gg = g[b0:b1].astype(float); L = p['lay'] or 0; raised = L > 0 or p['br'] == 'bridge'
    # heights of the ways on it and at its edge
    c = G.centroid; rad = max(math.hypot(c.x - q[0], c.y - q[1]) for q in G.exterior.coords) + 2; near = np.array(LT.query_ball_point([c.x, c.y], rad), int)
    if len(near): near = near[contains_xy(G.buffer(1.2), LX[near], LZ[near])]; near = near[np.isfinite(LY[near]) & ~np.isin(LK[near], (7, 10))]
    if raised and len(near): same = LL[near] == L; near = near[same | (LG[near] == 3)] if same.any() else near[np.isin(LK[near], (3, 8, 9))]
    med = np.nanmedian(gg) if np.isfinite(gg).any() else 0.
    if len(near): ln = near[LG[near] != 3] if (LG[near] != 3).sum() >= 2 else near
    else: ln = near
    Lv = [levels(col[b0 + j], gg[j] if gg[j] == gg[j] else med) if col[b0 + j] is not None else [] for j in range(len(x))]
    if not raised:   # a square without a layer: is it an artificial ground?
        if not len(ln): 
            c3 = np.mean([any(s >= .5 and h - gg[j] > 1.5 for h, m, s in v) for j, v in enumerate(Lv)]); up = c3 > .6
        else: q = LT.query(np.column_stack([LX[ln], LZ[ln]]))[0]; gl = np.interp(0, [0], [med]); dg = LY[ln] - med; up = np.median(dg) > 1.5 and np.mean([any(s >= .5 and h - gg[j] > 1.2 for h, m, s in v) for j, v in enumerate(Lv)]) > .4
        if not up: st['on the ground'] += 1; continue
    # expected height at every place
    if len(ln) >= 1:
        T = cKDTree(np.column_stack([LX[ln], LZ[ln]])); d, j = T.query(np.column_stack([x, z]), k=min(8, len(ln))); d = d.reshape(len(x), -1); j = j.reshape(len(x), -1); w = 1 / (d + .5) ** 2; ex = (w * LY[ln][j]).sum(1) / w.sum(1); dn = d[:, 0]; how = 'ways'
    else:
        ex = np.full(len(x), np.nan); dn = np.full(len(x), 99.); E_ = med + 1.5 + 4.6 * max(1, L); hs = [(h, m, s) for v in Lv for h, m, s in v if h > med + 2.2]; how = 'scan'
        if hs:
            hh = np.array([q[0] for q in hs]); best = None
            for h in np.unique(np.round(hh, 1)):
                f = sum(any(abs(q[0] - h) < .5 for q in v) for v in Lv) / len(Lv); cost = f - .05 * abs(h - E_)
                if best is None or cost > best[0]: best = (cost, h, f)
            if best[2] > .15: ex[:] = best[1]
        if np.isnan(ex).any(): ex[:] = E_; how = 'layer'
    # readings of the scan near the expected height, spreading from the known places
    y = np.full(len(x), np.nan)
    for j, v in enumerate(Lv):
        tol = .35 + .03 * dn[j] if how == 'ways' else 1.; tol = min(tol, 1.2); q = [t for t in v if abs(t[0] - ex[j]) < tol]
        if q: y[j] = max(q, key=lambda t: t[1] - 6 * abs(t[0] - ex[j]))[0]
    m = np.isfinite(y)
    # smooth surface: readings + ways, little bending (least squares on the places, robust)
    XY = np.column_stack([x, z]); k = min(9, len(x)); nn = cKDTree(XY).query(XY, k=k)[1].reshape(len(x), -1); rows = []; cols = []; vals = []
    for j in range(len(x)):
        q = nn[j][1:]
        if not len(q): continue
        rows += [j] * (len(q) + 1); cols += [j] + q.tolist(); vals += [1.] + [-1. / len(q)] * len(q)
    Lp = sp.csr_matrix((vals, (rows, cols)), shape=(len(x), len(x))); wy = np.where(m, 1 / .06 ** 2, 0.); we = np.full(len(x), 1 / 3. ** 2) if how == 'ways' else np.full(len(x), 1 / 4. ** 2); ty = np.where(m, y, 0)
    we = np.where((how == 'ways') & (dn < 4), 1 / .15 ** 2, we); Yv = None
    for it in range(4):
        A = sp.diags(wy + we) + Lp.T @ Lp * (1 / .05 ** 2); Yv = sla.spsolve(A.tocsc(), wy * ty + we * ex); Yv = np.atleast_1d(Yv); r = np.abs(Yv - ty); wy = np.where(m, 1 / .06 ** 2 * np.minimum(1, (.12 / np.maximum(r, 1e-6)) ** 2), 0)
    used = m & (np.abs(Yv - ty) < .3); share = used.mean(); sc = 0 if share > .5 else 1 if how == 'ways' else 0 if share > .3 and how == 'scan' else 3; cf = .9 if share > .5 else .6 if how == 'ways' else .5 if how == 'scan' else .25
    if np.median(Yv - np.where(np.isfinite(gg), gg, med)) < .5: st['mapped as a deck, lies on the ground'] += 1; kd = 0
    else: kd = 9; st['deck, heights from ' + how] += 1
    ares['%s|%s' % (how, 'measured' if sc == 0 else 'interpolated' if sc == 1 else 'assumed')] += p['a']
    R.append(dict(t=tuple(p['t']), bb=G.bounds, i=p['i'], sub=p['sub'], lay=L, br=int(p['br'] == 'bridge'), k=kd, sc=sc, cf=cf, x=x, z=z, y=Yv, m=used, how=how, a=p['a'], g=med))
print(dict(st)); print({k: int(v) for k, v in ares.items()}); pickle.dump(R, open(WK + 'areas.pkl', 'wb'), 4); print('decks', len(R), 'places', sum(len(r['x']) for r in R), 'with a reading %.2f' % (sum(r['m'].sum() for r in R) / max(1, sum(len(r['x']) for r in R))), '%.0f s' % (time.time() - t0))
