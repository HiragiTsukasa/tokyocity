# test 1b: are the answers of the reader right?  matchtest.py samples.bin
#   truth: the way of the raw map at the place of the sample with the same class, bridge/tunnel mark and layer (within 0.8 m), its full profile (work/lines3.pkl); ways that are not in it lie on the ground
import sys; sys.path.insert(0, __file__.rsplit('/', 1)[0])
from common import *
import pickle, ground
from scipy.spatial import cKDTree
t0 = time.time(); A = np.fromfile(sys.argv[1], np.float64).reshape(-1, 13); X, Z, TX, TZ, code, br, lay, y, kd, sr, ti, li, q = A.T; n = len(A)
c = os.path.exists(WK + 'truth.npz') and os.path.getmtime(WK + 'truth.npz') > os.path.getmtime(WK + 'lines3.pkl')
if not c:
    OUT = pickle.load(open(WK + 'lines3.pkl', 'rb')); N = pickle.load(open(WK + 'net.pkl', 'rb')); W, NX, NZ = N['ways'], N['X'], N['Z']; on = lambda v: v not in (None, 'no'); P = []
    def tang(x, z): return np.gradient(x), np.gradient(z)
    have = {}
    for i, o in enumerate(OUT):
        m = len(o['x']); a, b = tang(o['x'], o['z']); l = np.maximum(np.hypot(a, b), 1e-9); P.append(np.column_stack([o['x'], o['z'], a / l, b / l, np.full(m, o['c']), np.full(m, o['br']), np.full(m, o['lay']), o['y'], o['k'], np.full(m, i)]))
        if o['g'] in (1, 2, 3): have.setdefault(o['w'], []).append(i)
    def lay_(t):
        if 'layer' in t: return max(-9, min(9, intlayer(t['layer'])))
        if on(t.get('tunnel')) and t['tunnel'] not in ('building_passage', 'covered', 'passage', 'avalanche_protector'): return -1
        return 1 if on(t.get('bridge')) else 0
    for w, r in enumerate(W):
        if r['c'] < 20 or r['c'] == 47: continue
        x, z = NX[r['n']], NZ[r['n']]; d = np.hypot(np.diff(x), np.diff(z)); s = np.r_[0, np.cumsum(d)]
        if s[-1] < .5: continue
        m = np.linspace(0, s[-1], max(2, int(s[-1] / 5) + 1)); xx, zz = np.interp(m, s, x), np.interp(m, s, z); a, b = tang(xx, zz); l = np.maximum(np.hypot(a, b), 1e-9); t = r['t']; k = len(m); P.append(np.column_stack([xx, zz, a / l, b / l, np.full(k, r['c']), np.full(k, 1 if on(t.get('bridge')) else 2 if on(t.get('tunnel')) else 0), np.full(k, lay_(t)), np.full(k, np.nan), np.full(k, 100), np.full(k, -1)]))
    P = np.concatenate(P).astype(np.float32); np.savez(WK + 'truth.npz', P=P); print('truth places', len(P), '%.0f s' % (time.time() - t0), flush=True)
else: P = np.load(WK + 'truth.npz')['P']
T = cKDTree(P[:, :2]); grp = lambda c: np.where(c < 10, 0, np.where(c < 20, 4, np.where(c < 40, 1, np.where(c == 48, 3, 2))))
best = np.full(n, np.inf); bj = np.full(n, -1); by = np.full(n, np.nan); bk = np.full(n, -1.); known = np.zeros(n, bool); G = grp(code)
for a in range(0, n, 400000):
    b = min(n, a + 400000); d, i = T.query(np.column_stack([X[a:b], Z[a:b]]), k=24, distance_upper_bound=3.4)
    for k in range(24):
        ok = np.isfinite(d[:, k]); j = np.nonzero(ok)[0]; p = i[ok, k]; dx, dz = X[a + j] - P[p, 0], Z[a + j] - P[p, 1]; lat = np.abs(dx * P[p, 3] - dz * P[p, 2]); al = np.abs(dx * P[p, 2] + dz * P[p, 3]); cs = np.abs(TX[a + j] * P[p, 2] + TZ[a + j] * P[p, 3]); g = (G[a + j] == grp(P[p, 4])) & (cs > .85) & (lat < .9) & (al < np.where(P[p, 9] < 0, 3.2, 1.6)); cost = lat + .1 * al + np.where(P[p, 5] != br[a + j], 3, 0) + np.where(P[p, 6] != lay[a + j], 3, 0) + np.where(P[p, 4] != code[a + j], .6, 0) + np.where(P[p, 9] < 0, .45, 0)
        j2 = j[g]; p2 = p[g]; c2 = cost[g]; u = c2 < best[a + j2]; best[a + j2[u]] = c2[u]; bj[a + j2[u]] = p2[u]
m = bj >= 0; ty = np.full(n, np.nan); ty[m] = P[bj[m], 7]; tk = np.full(n, 100); tk[m] = P[bj[m], 8]; ind = m & (P[np.maximum(bj, 0), 9] >= 0); same = best < 2.5; print('samples', n, 'with a way of the raw map', '%.4f' % m.mean(), 'with the same marks %.4f' % same.mean(), '%.0f s' % (time.time() - t0), flush=True)
fl = (br > 0) | (lay != 0); NM = {0: 'rail', 4: 'expressway', 1: 'road', 2: 'foot', 3: 'steps'}; got = kd < 200
g15 = np.full(n, np.nan); w = same & (got ^ ind); g15[w] = ground.z15(X[w], Z[w])
for g in (0, 4, 1, 2, 3):
    for f, nm in ((True, 'marked'), (False, 'plain ')):
        k = (G == g) & (fl == f) & same; a = k & ind; r = a & got; e = np.abs(y - ty)[r & np.isfinite(ty) & np.isfinite(y)]; fb = k & ~ind & got; bad = np.abs(y - g15)[fb]; open_ = a & ~np.isin(tk, (7,))
        print('%-10s %s km in the data %7.1f found %.2f %% (open air %.2f %%) | height error p50 %.3f p95 %.3f p99 %.3f over 0.5 m %.3f %% | on the ground but answered %.1f km, of these over 0.3 m off the ground %.2f km' % (NM[g], nm, a.sum() * .008, 100 * r.sum() / max(1, a.sum()), 100 * (open_ & got).sum() / max(1, open_.sum()), *(np.percentile(e, [50, 95, 99]) if len(e) else (0, 0, 0)), 100 * (e > .5).mean() if len(e) else 0, fb.sum() * .008, (bad > .3).sum() * .008))
        ms_ = a & ~got & np.isfinite(ty); u = np.abs(ty - g15)[ms_]; ms_.sum() > 5 and print('           not found %.1f km: of these over 0.3 m off the ground %.2f km, over 1 m %.2f km' % ((a & ~got).sum() * .008, (u > .3).sum() * .008, (u > 1).sum() * .008))
# ---- the hard places one by one: another line beside it (same group and marks, 1 to 8 m, parallel), a line above or below it (within 3 m), expressway over expressway
u = np.nonzero(same & ind & got & np.isfinite(ty) & np.isfinite(y))[0]; par = np.zeros(len(u), bool); stk = np.zeros(len(u), bool); stx = np.zeros(len(u), bool); swap = np.zeros(len(u), bool); own = P[bj[u], 9]; e = np.abs(y[u] - ty[u])
for a in range(0, len(u), 300000):
    s_ = slice(a, min(len(u), a + 300000)); v = u[s_]; d, i = T.query(np.column_stack([X[v], Z[v]]), k=40, distance_upper_bound=8.)
    for k in range(40):
        ok = np.nonzero(np.isfinite(d[:, k]))[0]; p = i[ok, k]; w_ = v[ok]; ot = (P[p, 9] >= 0) & (P[p, 9] != own[s_][ok]) & np.isfinite(P[p, 7]); cs = np.abs(TX[w_] * P[p, 2] + TZ[w_] * P[p, 3]); dy = np.abs(P[p, 7] - ty[w_]); lat = np.abs((X[w_] - P[p, 0]) * P[p, 3] - (Z[w_] - P[p, 1]) * P[p, 2]); gp = grp(P[p, 4])
        q1 = ot & (cs > .97) & (gp == G[w_]) & (P[p, 5] == br[w_]) & (P[p, 6] == lay[w_]) & (lat > 1) & (d[ok, k] < 8); par[a + ok[q1]] = True; swap[a + ok[q1 & (dy > .3) & (np.abs(P[p, 7] - y[w_]) < .1)]] = True
        q2 = ot & (d[ok, k] < 3) & (dy > 3); stk[a + ok[q2]] = True; stx[a + ok[ot & (d[ok, k] < 6) & (dy > 3) & (gp == 4) & (G[w_] == 4)]] = True
for nm, k in (('parallel railways', par & (G[u] == 0)), ('parallel expressway lines', par & (G[u] == 4)), ('parallel roads', par & (G[u] == 1)), ('parallel footways', par & (G[u] == 2)), ('railway above or below another line', stk & (G[u] == 0)), ('expressway above or below another line', stk & (G[u] == 4)), ('road above or below another line', stk & (G[u] == 1)), ('footway above or below another line', stk & (G[u] == 2)), ('stairs above or below another line', stk & (G[u] == 3)), ('expressway over expressway', stx)):
    if k.sum() > 5: print('%-40s km %7.1f height error p50 %.3f p99 %.3f | off by more than 1 m %.4f %% | height of the neighbour taken %.4f %%' % (nm, k.sum() * .008, *np.percentile(e[k], [50, 99]), 100 * (e[k] > 1).mean(), 100 * (swap[k] & (e[k] > .3)).mean()))
np.savez(WK + 'mt.npz', bad=np.column_stack([X, Z, code, br, lay, y, ty, kd, tk, ind, same])[(got & same & ind & (np.abs(y - ty) > .5)) | (same & ind & ~got & ~np.isin(tk, (0, 7))) | (w & got & (np.abs(y - g15) > .3)) | (w & ~got & (np.abs(ty - g15) > .3))]); print('%.0f s' % (time.time() - t0))
