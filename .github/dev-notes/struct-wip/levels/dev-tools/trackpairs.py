# tracks beside each other: how far apart in height are they?     trackpairs.py [rail file in work/]
# Two tracks of the same marks (bridge, layer) 2.4 to 6 m apart lie at the same height or drift apart slowly (flyovers, other lines, cant).
# A track that leaves the height of the other one and comes back to it within some hundred metres is mostly wrong: the roof of a parked train,
# a pit of road works, a gap of the scan that was filled for each track by itself. What was found is repaired in twintracks.py.
import sys; sys.path.insert(0, __file__.rsplit('/', 1)[0])
from common import *
import pickle, collections, wards
from scipy.spatial import cKDTree
R = dict(np.load(WK + (sys.argv[1] if len(sys.argv) > 1 else 'rail.npz'))); RW = pickle.load(open(WK + 'rail_ways.pkl', 'rb')); on = lambda v: v not in (None, 'no')
w, ch, x, z, q, t = R['w'], R['ch'], R['x'], R['z'], R['q'], R['t']; y = R['y'].astype(float); g = R['g15'].astype(float); n = len(x)
def layer(v):
    try: return int(float(str(v or 0).split(';')[0]))
    except ValueError: return 0
mot = np.array([a['kind'] == 'motorway' for a in RW]); br = np.array([on(a['t'].get('bridge')) for a in RW]); tu = np.array([on(a['t'].get('tunnel')) for a in RW]); lay = np.array([layer(a['t'].get('layer')) for a in RW]); nm = [a['t'].get('name') or a['cls'] for a in RW]
i = np.nonzero(np.isfinite(y) & ~tu[w] & ~mot[w])[0]; dx = np.gradient(x.astype(float)); dz = np.gradient(z.astype(float)); l = np.maximum(np.hypot(dx, dz), 1e-6); dx /= l; dz /= l
P = np.column_stack([x[i], z[i]]); d, k = cKDTree(P).query(P, k=24, distance_upper_bound=6.5); N = np.full(n, -1); bd = np.full(n, 99.)
for c in range(24):
    f = np.nonzero(np.isfinite(d[:, c]))[0]; a = i[f]; b = i[k[f, c]]; lat = np.abs((x[a] - x[b]) * dz[a] - (z[a] - z[b]) * dx[a])
    m = (ch[a] != ch[b]) & (np.abs(dx[a] * dx[b] + dz[a] * dz[b]) > .98) & (lat > 2.4) & (lat < 6) & (br[w[a]] == br[w[b]]) & (lay[w[a]] == lay[w[b]]) & (lat < bd[a] - .05); N[a[m]] = b[m]; bd[a[m]] = lat[m]
a = np.nonzero(N >= 0)[0]; b = N[a]; dy = np.full(n, np.nan); dy[a] = y[a] - y[b]; M = np.isin(q, (1, 2, 10)); up = (t[a] == 4) | (y[a] - g[a] > 3); print('stations', len(i), 'with a track beside them', len(a))
for name, u in (('both measured', M[a] & M[b]), ('this one not measured, the other one is', ~M[a] & M[b]), ('neither measured', ~M[a] & ~M[b])):
    for where, v in (('raised', up), ('on the ground', ~up)):
        e = np.abs(dy[a[u & v]])
        if len(e): print('%-40s %-14s %7.1f km  difference p50 %.2f p90 %.2f p95 %.2f p99 %.2f  over 0.5 m %.1f %% (%.1f km)' % (name, where, len(e) * .002, *np.percentile(e, [50, 90, 95, 99]), 100 * (e > .5).mean(), (e > .5).sum() * .002))
# ---- leaves the height of the other one and comes back
def runs_of(m, gap):
    J = []
    for p, e in zip(*runs(m)):
        if J and ch[J[-1][0]] == ch[p] and p - J[-1][1] <= gap: J[-1][1] = e
        else: J.append([p, e])
    return J
def near(j, s, c):      # the next place outwards with a difference under 0.3 m, within 80 m
    for u in range(1, 41):
        v = j + s * u
        if v < 0 or v >= n or ch[v] != c: return None
        if np.isfinite(dy[v]) and abs(dy[v]) < .3: return v
def show(L, title):
    ins = wards.inside(x[[o[1] for o in L]], z[[o[1] for o in L]]) if L else []; L = [o for o, v in zip(L, ins) if v]; print('\n' + title, len(L), 'inside Tokyo')
    for o in sorted(L, key=lambda o: -o[0] * min(abs(o[2]), 4)):
        m = o[1]; j = N[m]; print('%5d m  mean %5.2f max %5.2f  own bend %5.2f  at %6.0f %6.0f  %-12s %d y %.2f %s | %d %s y %.2f | ground %.1f' % (o[0] * 2, o[2], dy[m], o[3], x[m], z[m], nm[w[m]][:12], RW[w[m]]['id'], y[m], dict(collections.Counter(q[o[4]:o[5]].tolist()).most_common(2)), RW[w[j]]['id'], nm[w[j]][:10], y[j], g[m]))
O = []
for p, e in runs_of(np.abs(dy) > .45, 8):
    if e - p < 6: continue
    A, B = near(p, -1, ch[p]), near(e - 1, 1, ch[p])
    if A is None or B is None: continue
    m = p + int(np.nanargmax(np.abs(dy[p:e]))); f = (np.arange(A, B + 1) - A) / (B - A); v = y[A:B + 1] - (y[A] + (y[B] - y[A]) * f); O.append((e - p, m, np.nanmean(dy[p:e]), v[np.argmax(np.abs(v))], p, e))
show(O, 'tracks that leave the height of the one beside them and come back:')
# ---- 2.3 to 4.6 m above the other track and well above the ground measured there: a train?
O = []; gf = R['g'].astype(float)
for p, e in runs_of((dy > 2.3) & (dy < 4.6) & ~(np.abs(y - gf) < .5), 10):
    if e - p >= 7: m = p + int(np.nanargmax(dy[p:e])); O.append((e - p, m, np.nanmean(dy[p:e]), 0, p, e))
show(O, 'tracks 2.3 to 4.6 m above the one beside them (parked trains, or a real flyover):')
