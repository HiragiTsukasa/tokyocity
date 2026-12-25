# step 3b: ramps that go on beyond the 25 m of plain way in the station graph. From every open end whose scan points show a surface clear of the ground, walk on along the
# straightest way (up to 420 m) until that surface has come down.  -> work/ext.npz  pairs of map nodes (a, b) that have to be in the graph completely, and the ends on the ground
import sys; sys.path.insert(0, __file__.rsplit('/', 1)[0])
from common import *
import pickle, ctypes as C, ground, columns
t0 = time.time(); s = np.load(WK + 'st0.npz'); c = np.load(WK + 'col0.npz'); N = pickle.load(open(WK + 'net.pkl', 'rb')); W, X, Z = N['ways'], N['X'], N['Z']; CL = s['CL']; ea, eb, ew, ed = s['ea'], s['eb'], s['ew'], s['ed']; x, z = s['x'], s['z']; g = c['g']; ps, pn = c['start'], c['n']; pz = np.load(WK + 'col0_z.npy', mmap_mode='r'); pd = np.load(WK + 'col0_d.npy', mmap_mode='r'); wf = s['wflag']
def surf(zc, dc):
    """surfaces of a column: (height above the ground in m, share of the points) of the strongest peak above 0.45 m, and the share of points near the ground"""
    k = dc <= 75; q = zc[k] / 100.
    if len(q) < 5: q = zc / 100.
    if len(q) < 5: return None
    q = np.sort(q); lo = np.searchsorted(q, q - .2); hi = np.searchsorted(q, q + .2, 'right'); sh = (hi - lo) / len(q); sh = np.where((q > .45) & (q < 22), sh, 0); i = int(np.argmax(sh)); m = q[lo[i]:hi[i]]; return float(np.median(m)), float(sh[i]), float((np.abs(q) < .3).mean())
deg = np.bincount(np.r_[ea, eb], minlength=len(x)); end = np.nonzero((s['end'] == 1) & (deg == 1))[0]; inc = {}
ov = np.full(len(x), -1, np.int64); ov[ea] = np.arange(len(ea)); ov2 = np.full(len(x), -1, np.int64); ov2[eb] = np.arange(len(eb))
cand = []
for v in end:
    e = ov[v] if ov[v] >= 0 else ov2[v]; w = int(ew[e])
    if wf[w] or CL[w] in (47, 48, 30): continue
    if pn[v] < 5 or not np.isfinite(g[v]): continue
    q = surf(np.asarray(pz[ps[v]:ps[v] + pn[v]]), np.asarray(pd[ps[v]:ps[v] + pn[v]]))
    if q and q[1] >= .45 and q[2] < .25: u = int(eb[e] if ea[e] == v else ea[e]); cand.append((int(v), u, w, q[0]))
print('open ends', len(end), 'with a surface clear of the ground', len(cand), '%.0f s' % (time.time() - t0), flush=True)
# ---- ways at the nodes
at = {}
for i, w in enumerate(W):
    if w['c'] < 20 or w['c'] in (47, 48) or wf[i]: continue
    for j, k in enumerate(w['n']): at.setdefault(int(k), []).append((i, j))
paths = []
for v, u, w, r in cand:
    road = CL[w] < 40; dx, dz = x[v] - x[u], z[v] - z[u]; q = W[w]['n']; best = None   # the segment of the way that holds the open end
    for j in range(len(q) - 1):
        a, b = q[j], q[j + 1]; ax, az, bx, bz = X[a], Z[a], X[b], Z[b]; L2 = max(1e-9, (bx - ax) ** 2 + (bz - az) ** 2); t = min(1, max(0, ((x[v] - ax) * (bx - ax) + (z[v] - az) * (bz - az)) / L2)); d = math.hypot(ax + t * (bx - ax) - x[v], az + t * (bz - az) - z[v])
        if best is None or d < best[0]: best = (d, j, t)
    j = best[1]; a, b = int(q[j]), int(q[j + 1]); f = (X[b] - X[a]) * dx + (Z[b] - Z[a]) * dz > 0; cur, nxt = (a, b) if f else (b, a); wi, pj, st = w, (j + 1 if f else j), (1 if f else -1); P = [(x[v], z[v])]; E = [(a, b)]; L_ = 0
    while L_ < 420:
        P.append((X[nxt], Z[nxt])); L_ += math.hypot(P[-1][0] - P[-2][0], P[-1][1] - P[-2][1]); hx, hz = X[nxt] - X[cur], Z[nxt] - Z[cur]; opt = []
        for i, k in at.get(nxt, []):
            if (CL[i] < 40) != road: continue
            for d in (1, -1):
                if 0 <= k + d < len(W[i]['n']):
                    m = int(W[i]['n'][k + d])
                    if m == cur: continue
                    gx, gz = X[m] - X[nxt], Z[m] - Z[nxt]; co = (hx * gx + hz * gz) / max(1e-9, math.hypot(hx, hz) * math.hypot(gx, gz)); opt.append((co + (.05 if i == wi else 0) + (.1 if CL[i] == CL[w] else 0), i, m))
        if not opt: break
        co, i, m = max(opt)
        if co < .5: break
        wi = i; cur, nxt = nxt, m; E.append((cur, nxt))
    paths.append((v, r, np.array(P), E))
# ---- scan points along the paths, every 3 m
S_ = []; own = []
for k, (v, r, P, E) in enumerate(paths): d = np.hypot(*np.diff(P, axis=0).T); q = np.r_[0, np.cumsum(d)]; m = np.arange(0, q[-1], 3.); S_.append(np.column_stack([np.interp(m, q, P[:, 0]), np.interp(m, q, P[:, 1]), m])); own += [k] * len(m)
S_ = np.concatenate(S_); own = np.array(own); n = len(S_); E_, N_ = w2p(S_[:, 0], S_[:, 1]); code = sheet_code(E_, N_); o = np.argsort(code, kind='stable'); u, a = np.unique(code[o], return_index=True); b = np.r_[a[1:], n]; res = np.full((n, 3), np.nan); lib = C.CDLL(WK + 'libscan.so'); lib.gather.restype = C.c_int64; PT = lambda q: q.ctypes.data_as(C.c_void_p); print('samples', n, 'sheets', len(u), flush=True)
for k, cc in enumerate(u):
    i = o[a[k]:b[k]]; E0, N0 = sheet_corner(cc); G = ground.grid(cc); gg = np.full(len(i), np.nan)
    if G is not None: gg = ground.med3(G, (300 - (N_[i] - N0)) * 2, (E_[i] - E0) * 2).astype(float)
    m = np.isnan(gg); gg[m] = ground.z15(S_[i[m], 0], S_[i[m], 1]) if m.any() else gg[m]; p = columns.points(cc)
    if p is None: continue
    q = [np.ascontiguousarray(t, np.float32) for t in (E_[i] - E0, N_[i] - N0, np.nan_to_num(gg, nan=0.))]; oz = np.zeros(len(i) * 90, np.int16); od = np.zeros(len(i) * 90, np.uint8); oc = np.zeros(len(i) * 90, np.uint8); on = np.zeros(len(i), np.int32); ot = np.zeros(len(i), np.int32); lib.gather(len(p[0]), PT(p[0]), PT(p[1]), PT(p[2]), PT(p[3]), len(i), PT(q[0]), PT(q[1]), PT(q[2]), C.c_float(2.2), 90, PT(oz), PT(od), PT(oc), PT(on), PT(ot), int(cc) & 0x7fffffff); t = 0
    for j, nn in zip(i, on):
        r = surf(oz[t:t + nn], od[t:t + nn]); t += nn
        if r: res[j] = r
    for j, v in zip(i, gg): S_[j, 2] = v if np.isfinite(v) else 0   # the ground takes the place of the distance (3 m apart)
    if k % 200 == 0: print(k, '%.0f s' % (time.time() - t0), flush=True)
keep = []; gend = []; L_ = []
for k, (v, r, P, E) in enumerate(paths):
    j = np.nonzero(own == k)[0]
    if not len(j): continue
    y = S_[j[0], 2] + r; miss = 0; last = 0; down = 0
    for q, i in enumerate(j):
        G = S_[i, 2]; rr, sh, gs = res[i]
        if sh == sh and sh >= .3 and abs(G + rr - y) < .55 + .1 * 3 * (miss + 1): y = G + rr; miss = 0; last = q; down = 0
        elif abs(y - G) < .6 + .1 * miss: down += 1; last = q; y = G; miss = 0
        else: miss += 1
        if down >= 3 or miss > 6: break
    m = last * 3.
    if m < 3: continue
    d = np.r_[0, np.cumsum(np.hypot(*np.diff(P, axis=0).T))]; L_.append(m); c_ = int(np.searchsorted(d, m + 1)); keep += E[:c_]; 
    if down >= 3 and c_ < len(P): gend.append((E[c_ - 1][1]))
keep = np.array(sorted({(min(a, b), max(a, b)) for a, b in keep}), np.int64); np.savez(WK + 'ext.npz', pairs=keep, ground=np.array(sorted(set(gend)), np.int64)); print('ramps that go on', len(L_), 'length p50 p90 max', np.percentile(L_, [50, 90, 100]), 'segments', len(keep), 'km %.0f' % (np.hypot(X[keep[:, 0]] - X[keep[:, 1]], Z[keep[:, 0]] - Z[keep[:, 1]]).sum() / 1000), '%.0f s' % (time.time() - t0))
