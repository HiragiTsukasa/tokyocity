# step 9b: deck edges and side walls of raised roads, footways and stairs from the scan points  -> work/edges.npz  v (vertex), e (n x 8: edge left right, wall left right, level beyond left right, density, width seen)
#   left / right of the direction side.npz gives for the vertex
import sys; sys.path.insert(0, __file__.rsplit('/', 1)[0])
from common import *
import ctypes as Ct, columns, collections, pickle
t0 = time.time(); lib = Ct.CDLL(WK + 'libedges.so'); P = lambda a: a.ctypes.data_as(Ct.c_void_p); s = dict(np.load(WK + 'st.npz')); x, z, ea, eb, ew, ed = s['x'], s['z'], s['ea'], s['eb'], s['ew'], s['ed']; CL = s['CL']; Sd = dict(np.load(WK + 'side.npz')); KP = pickle.load(open(WK + 'prof.pkl', 'rb')); nv = len(x); c_ = np.load(WK + 'col.npz'); g = c_['g']; pn = c_['n']
use = np.zeros(nv, bool); y = np.full(nv, np.nan); road = np.zeros(nv, bool); stp = np.ones(nv, bool); sl = np.zeros(nv); tx, tz = Sd['tx'].astype(float), Sd['tz'].astype(float)
for (w, vs, Y, L, cf), k in zip(KP['P'], KP['K']):
    c = CL[w]; m = np.isin(k, (1, 2, 3, 8, 9)) & ((c == 48) | (Y - np.nan_to_num(g[vs], nan=-9) > 1.0)); y[vs] = np.where(np.isnan(y[vs]) | m, Y, y[vs]); use[vs[m]] = True; road[vs] |= c < 40; stp[vs] &= c == 48
    if len(vs) > 1:   # slope along the vertex direction
        d = np.gradient(Y.astype(float), np.maximum.accumulate(L + np.arange(len(L)) * 1e-4)); X, Z = np.gradient(x[vs]), np.gradient(z[vs]); sg = np.sign(X * tx[vs] + Z * tz[vs]); sl[vs] = np.where(m, d * np.where(sg == 0, 1, sg), sl[vs])
use &= pn > 0; v = np.nonzero(use)[0]; E, N = w2p(x[v], z[v]); E1, N1 = w2p(x[v] + tx[v] * 10, z[v] + tz[v] * 10); te, tn = E1 - E, N1 - N; l = np.maximum(np.hypot(te, tn), 1e-9); te /= l; tn /= l; co = sheet_code(E, N); print('places', len(v), 'sheets', len(np.unique(co)), '%.0f s' % (time.time() - t0), flush=True)
C = collections.OrderedDict()
def pts(c):
    if c in C: C.move_to_end(c); return C[c]
    q = columns.points(c); C[c] = q
    while len(C) > 40: C.popitem(last=False)
    return q
out = np.full((len(v), 8), np.nan, np.float32); o = np.argsort(co, kind='stable'); cs = co[o]; b = np.r_[np.nonzero(np.r_[True, cs[1:] != cs[:-1]])[0], len(cs)]; al = np.where(road[v], 4., np.where(stp[v], 1.3, 2.5)).astype(np.float32); rc = np.where(road[v], 24., np.where(stp[v], 6., 12.)).astype(np.float32); M = 29.
for i in range(len(b) - 1):
    j = o[b[i]:b[i + 1]]; c = int(cs[b[i]]); E0, N0 = sheet_corner(c); PX = []; ex = E[j] - E0; ny_ = N[j] - N0
    for a in (-1, 0, 1):
        for d in (-1, 0, 1):
            if a == -1 and ex.min() > M or a == 1 and ex.max() < 400 - M or d == -1 and ny_.max() < 300 - M or d == 1 and ny_.min() > M: continue
            q = pts(c + a * 100000 + d)      # d = 1: the sheet to the south
            if q is None: continue
            px, py = q[0] + a * 400, q[1] - d * 300; m = (px > ex.min() - M) & (px < ex.max() + M) & (py > ny_.min() - M) & (py < ny_.max() + M); PX.append([px[m], py[m], q[2][m]])
    if not PX: continue
    p = [np.ascontiguousarray(np.concatenate([q[k] for q in PX]), np.float32) for k in range(3)]
    if len(p[0]) < 20: continue
    a = [np.ascontiguousarray(q, np.float32) for q in (ex, ny_, te[j], tn[j], y[v[j]], sl[v[j]], al[j], rc[j])]; r = np.zeros((len(j), 8), np.float32); lib.edges(Ct.c_int64(len(p[0])), P(p[0]), P(p[1]), P(p[2]), len(j), *[P(q) for q in a], P(r)); out[j] = r
    if i % 300 == 0: print(i, len(b), 'edges found %.2f' % np.isfinite(out[o[:b[i + 1]], 0]).mean(), '%.0f s' % (time.time() - t0), flush=True)
np.savez(WK + 'edges.npz', v=v, e=out, tx=tx[v].astype(np.float32), tz=tz[v].astype(np.float32)); r = road[v]; print('found both edges: roads %.2f, others %.2f' % (np.isfinite(out[r][:, :2]).all(1).mean(), np.isfinite(out[~r][:, :2]).all(1).mean()), 'width p10 p50 p90 roads', np.nanpercentile(out[r, 0] + out[r, 1], [10, 50, 90]).round(1), 'others', np.nanpercentile(out[~r, 0] + out[~r, 1], [10, 50, 90]).round(1), 'walls roads', np.nanpercentile(out[r, 2:4], [10, 50, 90]).round(2), 'others', np.nanpercentile(out[~r, 2:4], [10, 50, 90]).round(2), '%.0f s' % (time.time() - t0))
