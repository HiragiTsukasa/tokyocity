# step 7: smooth heights of the whole network (sparse least squares, reweighted): readings by their accuracy, little curvature, slope limits, headroom, order of the levels
#   -> work/y.npz  y, src (0 none 1 scan 2 ground grid 3 ground z15 4 rail node 5 bridge model/st-levels 6 filled), w
import sys; sys.path.insert(0, __file__.rsplit('/', 1)[0])
from common import *
import scipy.sparse as sp, scipy.sparse.linalg as sla
t0 = time.time(); s_ = np.load(WK + 'st.npz'); c_ = np.load(WK + 'col.npz'); L_ = np.load(WK + 'lev.npz'); x, z = s_['x'], s_['z']; ea, eb, ew, ed = s_['ea'], s_['eb'], s_['ew'], np.maximum(s_['ed'].astype(float), .05); CL = s_['CL']; wf = s_['wflag']; vend = s_['end']; g = c_['g'].astype(float); gq = c_['gq']; gf = L_['gf'].astype(float); h = L_['h'].astype(float); m = L_['m'].astype(float); cnt = L_['cnt']; sd = L_['sd']; ev = L_['ev']; K = L_['K']; st = L_['st'].astype(bool); mg = L_['mg']; nv = len(x)
# ---- readings
tgt = np.full(nv, np.nan); sig = np.full(nv, np.inf); src = np.zeros(nv, np.uint8)
def put(k, t, s, c): tgt[k] = t[k] if hasattr(t, '__len__') else t; sig[k] = s[k] if hasattr(s, '__len__') else s; src[k] = c   # k: mask or indices
near = np.isfinite(g) & (np.abs(h - g) < .62)
scan = np.isin(K, (1, 4, 0, 9)) & np.isfinite(m) & (cnt >= 4) & (ev >= .3) & (np.abs(m - h) < .7)
k = near & ((K != 1) | ~scan) & ~np.isin(K, (3, 5, 7)); put(k & (gq == 2), g, .08, 2); put(k & (gq == 1), g, .35, 3)
k = scan & ~(near & np.isin(K, (0, 2, 9, 6))); put(k, m, np.clip(.05 + .5 * np.nan_to_num(sd, nan=.3) + .25 * (1 - np.minimum(ev, 1)) + .3 / np.maximum(cnt, 1), .05, .6), 1)
# samples of st-bridges where the scan points are silent
from scipy.spatial import cKDTree
Bq = dict(np.load(WK + 'br.npz')); isr = np.zeros(nv, bool); isr[ea[CL[ew] < 40]] = True; isr[eb[CL[ew] < 40]] = True; isf = np.zeros(nv, bool); isf[ea[CL[ew] >= 40]] = True; isf[eb[CL[ew] >= 40]] = True; nb_ = 0
for c, sel in ((0, isr & ~st), (1, isf & ~st), (2, st)):
    j = np.nonzero(sel & np.isin(K, (1, 7, 4, 9)))[0]; T_ = cKDTree(np.column_stack([x[j], z[j]])); q = np.nonzero(Bq['c'] == c)[0]; d, i = T_.query(np.column_stack([Bq['x'][q], Bq['z'][q]]))
    for a, b, u in zip(d, i, q):
        v = j[b]
        if a <= 1.6 and src[v] == 0 and abs(h[v] - Bq['y'][u]) < .8 and not (Bq['s'][u] == 1 and c > 0): put(np.array([v]), np.full(nv, 0.) if False else float(Bq['y'][u]), .2 if Bq['s'][u] == 0 else .3, 5); nb_ += 1
print('readings taken over from st-bridges', nb_)
PLv = np.load(WK + 'plat.npz'); k = np.zeros(nv, bool); py = np.zeros(nv); k[PLv['v']] = True; py[PLv['v']] = PLv['y']; k &= (np.abs(h - py) < .9) & (src != 1); put(k, py, .12, 5)
# stairs without readings that have both ends on the ground lie on the ground (a slope with steps), whatever their layer says
o_ = np.argsort(ew, kind='stable'); wb0 = np.searchsorted(ew[o_], np.arange(len(CL) + 1)); ns_ = 0
for w_ in np.nonzero((CL == 48) & ((s_['FL'] & 3) == 0))[0]:
    es = o_[wb0[w_]:wb0[w_ + 1]]
    if len(es) < 3: continue
    vs = np.r_[ea[es], eb[es[-1]]]
    if (src[vs] == 1).any() or not (abs(h[vs[0]] - g[vs[0]]) < .9 and abs(h[vs[-1]] - g[vs[-1]]) < .9) or np.ptp(g[vs]) < 1: continue
    q = vs[(src[vs] == 0) & (gq[vs] == 2)]; k = np.zeros(nv, bool); k[q] = True; h[q] = g[q]; put(k, g, .15, 2); ns_ += 1
print('stairs on a slope', ns_)
by_ = L_['bes'].astype(float) + .15; k = np.isfinite(by_) & (np.abs(h - by_) < .9) & (src == 0); put(k, by_, .3, 5); print('beside a road deck', int(k.sum())); by_ = L_['twin'].astype(float); k = np.isfinite(by_) & (np.abs(h - by_) < .9); put(k, by_, .3, 5)
by_ = L_['hand'].astype(float); k = np.isfinite(by_) & (np.abs(h - by_) < .9); put(k, by_, .1, 5); k = np.isfinite(L_['mouth']); put(k, L_['mouth'].astype(float), .15, 5); k = np.isfinite(L_['pin']) & (np.abs(L_['pin'] - h) < 1.2); print('nodes of tracks that the way does not touch', int((np.isfinite(L_['pin']) & ~k).sum())); put(k, L_['pin'].astype(float), .02, 4)
k = near & (K == 3) & (gq == 2); put(k, g, .12, 2)      # tunnel on the map, but the ground is the floor
print('readings', np.bincount(src, minlength=6).tolist(), 'of', nv, '%.0f s' % (time.time() - t0), flush=True)
# ---- test (solve.py hide): readings of random stretches of measured bridges are hidden; how well are they filled?
HID = None
if 'hide' in sys.argv:
    from scipy.sparse.csgraph import dijkstra
    rng = np.random.default_rng(11); e = wf[ew]; Gw = sp.coo_matrix((ed[e], (ea[e], eb[e])), shape=(nv, nv)).tocsr(); c = np.nonzero((K == 1) & (src == 1) & (sig < .25) & L_['brv'] & (np.abs(h - gf) > 3))[0]; HID = []
    for LEN in (10, 20, 40, 80, 160):
        for v in rng.choice(c, 420, replace=False):
            d = dijkstra(Gw, directed=False, indices=int(v), limit=LEN / 2); q = np.nonzero(np.isfinite(d) & (K == 1) & (src == 1))[0]
            if d[np.isfinite(d)].max() < LEN * .45: continue
            HID += [(int(a), LEN, float(tgt[a]), float(d[a])) for a in q]
    hv = np.array([a[0] for a in HID]); sig[hv] = np.inf; tgt[hv] = np.nan; src[hv] = 0; print('hidden', len(HID))
# ---- places where the chosen levels jump: the map lacks a lift, stairs or a ramp there. No link across them
hb = L_['hb'].astype(float); jump = np.abs(hb[ea] - hb[eb]) > np.where(CL[ew] == 48, 1.0, np.where(np.isin(CL[ew], (41, 30)), .5, .3)) * ed + np.where(CL[ew] == 48, .8, .9); print('jumps', int(jump.sum()), 'on flagged ways', int((jump & wf[ew]).sum()))
# ---- approaches: a plain way leaves a deck with a possible slope; ground beside the deck that lies lower than that is the bank or the valley below the ramp, not the way
c = CL[ew]; sa = np.where(c == 48, .8, np.where(np.isin(c, (41, 30)), .3, np.where(c == 29, .16, np.where(c >= 40, .12, .10)))); b_ = np.where(np.isin(K, (1, 9)) & (src == 1) & (sig < .2) & np.isfinite(tgt), tgt, -1e9); ok = ~jump
for it in range(16): q = b_.copy(); np.maximum.at(q, eb[ok], b_[ea[ok]] - sa[ok] * ed[ok]); np.maximum.at(q, ea[ok], b_[eb[ok]] - sa[ok] * ed[ok]); b_ = q
k = (K == 0) & np.isin(src, (2, 3)) & (tgt < b_ - .3); tgt[k] = np.nan; sig[k] = np.inf; src[k] = 0; print('ground below the ramp of a deck', int(k.sum()))
# ---- curvature: pairs of edges that go on more or less straight
o = np.argsort(np.r_[ea, eb], kind='stable'); vv = np.r_[ea, eb][o]; oe = np.r_[np.arange(len(ea)), np.arange(len(ea))][o]; ot = np.r_[eb, ea][o]; b0 = np.searchsorted(vv, np.arange(nv)); deg = np.bincount(vv, minlength=nv); T = []
d2 = np.nonzero(deg == 2)[0]; T.append(np.column_stack([d2, oe[b0[d2]], ot[b0[d2]], oe[b0[d2] + 1], ot[b0[d2] + 1]]))
extra = []
for v in np.nonzero(deg > 2)[0]:
    b = b0[v]; n = deg[v]; q = []
    for i in range(n):
        for j in range(i + 1, n):
            p, r = ot[b + i], ot[b + j]; ax, az, bx, bz = x[p] - x[v], z[p] - z[v], x[r] - x[v], z[r] - z[v]; c = (ax * bx + az * bz) / max(1e-6, math.hypot(ax, az) * math.hypot(bx, bz)); q.append((c, i, j))
    q.sort(); used = set()
    for c, i, j in q:
        if c > -.8 or i in used or j in used: continue
        used |= {i, j}; extra.append((v, oe[b + i], ot[b + i], oe[b + j], ot[b + j]))
T.append(np.array(extra, np.int64).reshape(-1, 5)); T = np.concatenate(T); iss = CL[ew] == 48; a = iss[T[:, 1]]; b = iss[T[:, 3]]; T = T[(a == b) & ~jump[T[:, 1]] & ~jump[T[:, 3]]]; stp = iss[T[:, 1]]; dA = ed[T[:, 1]]; dB = ed[T[:, 3]]; road = CL[ew[T[:, 1]]] < 40; drive = np.isin(CL[ew[T[:, 1]]], (29, 30))
Lc = np.where(stp, 1.2, np.where(drive, 4., np.where(road, 7., 2.6))); lam = Lc ** 4 / (.07 ** 2 * 2.5) * (dA + dB) / 2
# rows: curvature = ((yB - yv)/dB - (yv - yA)/dA) / ((dA + dB)/2)
hm = (dA + dB) / 2; n = len(T); r = np.arange(n); CU = sp.csr_matrix((np.r_[1 / dB / hm, -(1 / dA + 1 / dB) / hm, 1 / dA / hm], (np.r_[r, r, r], np.r_[T[:, 4], T[:, 0], T[:, 2]])), shape=(n, nv)); print('curvature rows', n, '%.0f s' % (time.time() - t0), flush=True)
ne = len(ea); r = np.arange(ne); SL = sp.csr_matrix((np.r_[1 / ed, -1 / ed], (np.r_[r, r], np.r_[eb, ea])), shape=(ne, nv)); c = CL[ew]; smax = np.where(c == 48, .75, np.where(np.isin(c, (41, 30)), .3, np.where(c >= 40, .10, np.where(c == 29, .155, .085))))
# where the scan reads a steeper slope over 14 m, that slope is allowed (short bridges with steep ends, ramps of a side road)
rd_ = np.isfinite(sig) & (sig < .14) & (src == 1); o_ = np.argsort(ew, kind='stable'); wb1 = np.searchsorted(ew[o_], np.arange(len(CL) + 1)); nst = 0
for w_ in np.unique(ew[rd_[ea] & rd_[eb] & (c != 48) & wf[ew]]):
    e = o_[wb1[w_]:wb1[w_ + 1]]; vs = np.r_[ea[e], eb[e[-1]]]; k = rd_[vs]
    if k.sum() < 4: continue
    q = np.r_[0, np.cumsum(ed[e])]; sm = (q[1:] + q[:-1]) / 2; a = np.maximum(sm - 7, q[k][0]); b = np.minimum(sm + 7, q[k][-1]); ta = np.interp(a, q[k], tgt[vs][k]); tb = np.interp(b, q[k], tgt[vs][k]); f = (b - a > 7) & (np.abs(np.interp(a, q[k], q[k]) - a) < 1e6); gp = np.array([np.min(np.abs(q[k] - t)) for t in sm]); f &= gp < 4; sl_ = np.abs(tb - ta) / np.maximum(b - a, 1) + .012; f &= (sl_ > smax[e]) & (sl_ < .24); smax[e[f]] = sl_[f]; nst += int(f.sum())
print('pieces steeper than usual by the scan', nst)
ten = np.where(c == 48, .1, np.where(c >= 40, .26, .78))   # tension: gaps longer than about 50 m (roads), 12 m (footways) become straight
# ---- order of crossing levels and headroom
fa, fb, f1 = L_['fa'], L_['fb'], L_['f1'].astype(float); C = np.load(WK + 'cross.npz'); R = np.load(WK + 'rail.npz'); vq = np.where(C['te'] < .5, ea[C['e']], eb[C['e']]); o = np.sign(C['le'].astype(int) - C['lo'])
kp = (C['kind'] == 1) & (o != 0) & np.isfinite(g[vq]); ry = R['y'][C['j']]; rt = R['t'][C['j']]; kr = (C['kind'] == 2) & (o != 0) & np.isfinite(ry) & (rt != 5); B_ = []; up_road = CL[C['we']] < 40; co = C['co']
B_.append(np.column_stack([vq[kp], o[kp], np.where(o[kp] > 0, g[vq[kp]] + np.where(co[kp] < 40, np.where(up_road[kp], 5.6, 5.2), np.where(up_road[kp], 3.5, 3.1)), g[vq[kp]] - np.where(up_road[kp], 5.4, 3.1))])); B_.append(np.column_stack([vq[kr], o[kr], np.where(o[kr] > 0, ry[kr] + np.where(up_road[kr], 6.2, 5.9), ry[kr] - np.where(up_road[kr], 5.6, 3.3))])); k = (K == 3) & ((L_['endv'] & 2) == 0) & np.isfinite(g) & (h < g - 1.5); B_.append(np.column_stack([np.nonzero(k)[0], np.full(int(k.sum()), -1.), g[k] - 2.5])); O_ = np.load(WK + 'over.npz'); oy, dl = O_['y'].astype(float), O_['dl']
for q in range(3):
    ok = np.isfinite(oy[:, q]) & np.isin(K, (1, 7, 9, 4)) & ~L_['plat'] & (O_['mi'][:, q] >= 1); H1 = np.where(isr, 5.5, 3.2); k = ok & (dl[:, q] > 0) & (h < oy[:, q] - 1.5); B_.append(np.column_stack([np.nonzero(k)[0], np.full(int(k.sum()), -1.), oy[k, q] - H1[k]])); k = ok & (dl[:, q] < 0) & (h > oy[:, q] + 1.5); B_.append(np.column_stack([np.nonzero(k)[0], np.full(int(k.sum()), 1.), oy[k, q] + 4.4]))
B_ = np.concatenate(B_); bv = B_[:, 0].astype(int); bo = B_[:, 1]; by = B_[:, 2]
f1 = f1 + np.where(f1 > 4, np.where(isr[fa], .9, .5), np.where(isr[fa], .6, .2))   # free height + depth of the structure (deck above deck: 5.6 5.2 3.5 3.1 m)
# the level search has decided against some of them (its cost paid in full): those are slips of the map or of the layers, not kept here
kq = h[fa] - h[fb] >= L_['f0'] - .3; nr = ~np.isfinite(sig) & np.isin(K, (3, 5, 7, 9)); kq |= (nr[fa] | nr[fb]) & (h[fa] - h[fb] > -2.5); print('orders not kept', int((~kq).sum()), 'of', len(fa)); fa, fb, f1 = fa[kq], fb[kq], f1[kq]; kq = (by - h[bv]) * bo < 2.4; print('bounds not kept', int((~kq).sum()), 'of', len(bv)); bv, bo, by = bv[kq], bo[kq], by[kq]
nr = ~np.isfinite(sig); wbv = np.where(nr[bv], 25., np.where(src[bv] == 1, 1., 4.)); wfv = np.where(nr[fa] | nr[fb], 25., np.where((src[fa] == 1) & (src[fb] == 1), 1., 4.))
# ---- under a roof that the scan shows the deck runs parallel to it
pz, pd = np.load(WK + 'col_z.npy', mmap_mode='r'), np.load(WK + 'col_d.npy', mmap_mode='r'); ps, pn = c_['start'], c_['n']; rf = np.full(nv, np.nan); q = np.nonzero(isf & ~isr & ~st & np.isin(K, (1, 7)) & (src == 0) & (pn >= 8) & np.isfinite(g))[0]
for v in q:
    a, n = int(ps[v]), int(pn[v]); r = pz[a:a + n][np.asarray(pd[a:a + n]) < 70] / 100. + g[v] - h[v]; r = r[(r > 2.1) & (r < 5.6)]
    if len(r) < 6: continue
    hh = np.bincount(((r - 2.1) / .1).astype(int), minlength=36); f = np.convolve(hh, np.ones(4), 'valid'); j = int(np.argmax(f))
    if f[j] >= 6 and f[j] > .45 * len(r): t_ = r[(r >= 2.1 + j * .1) & (r < 2.55 + j * .1)]; rf[v] = np.median(t_) + h[v]
for q in range(3):   # a railway or expressway above is no roof
    oyq = np.load(WK + 'over.npz')['y'][:, q]; rf[np.abs(rf - oyq) < 1.8] = np.nan
# running median along each way (+- 10 vertices): roofs of other things above it do not count
ow = np.argsort(ew, kind='stable'); wb_ = np.searchsorted(ew[ow], np.arange(int(ew.max()) + 2)); rm = rf.copy(); hw_ = np.isfinite(rf)
for w_ in np.unique(ew[hw_[ea] & hw_[eb]]):
    es = ow[wb_[w_]:wb_[w_ + 1]]; vs = np.r_[ea[es], eb[es[-1]]]; q = rf[vs]
    if np.isfinite(q).sum() < 5: continue
    for i in np.nonzero(np.isfinite(q))[0]: rm[vs[i]] = np.nanmedian(q[max(0, i - 10):i + 11])
rf = np.where(np.abs(rf - rm) < .6, rf, np.nan)
RE = np.nonzero(np.isfinite(rf[ea]) & np.isfinite(rf[eb]) & ~jump & (np.abs(rf[ea] - rf[eb]) < .12 * ed + .15))[0]; print('under a roof', int(np.isfinite(rf).sum()), 'pairs', len(RE), '%.0f s' % (time.time() - t0), flush=True)
RF = sp.csr_matrix((np.r_[np.ones(len(RE)), -np.ones(len(RE))], (np.r_[np.arange(len(RE)), np.arange(len(RE))], np.r_[eb[RE], ea[RE]])), shape=(len(RE), nv)); rd = rf[eb[RE]] - rf[ea[RE]]; rw = np.full(len(RE), 1 / .06 ** 2); RA = RF.T @ sp.diags(rw) @ RF; RB = RF.T @ (rw * rd)
# ---- solve
w0 = np.where(np.isfinite(sig), 1 / sig ** 2, 0); t = np.where(np.isfinite(tgt), tgt, h); weak = ~np.isfinite(sig); w0[weak] = np.where(np.isin(K[weak], (5, 7)) | L_['storey'][weak], 1 / 1.5 ** 2, 1 / 20. ** 2)   # a floor number keeps its storey where nothing is measured
y = np.where(weak, h, t); w = w0.copy()
for it in range(6):
    sl = SL @ y; ov = np.abs(sl) > smax; ws = np.where(jump, 0, np.where(ov, 30. * ed, ten * ed)); ts = np.where(ov, np.sign(sl) * smax, 0)      # slope: free below the limit, 1 % more costs like a reading that is 0.05 m off
    A = sp.diags(w) + CU.T @ sp.diags(lam) @ CU + SL.T @ sp.diags(ws * 100) @ SL + RA; rhs = w * t + SL.T @ (ws * 100 * ts) + RB
    dv = y[fa] - y[fb]; k = dv < f1; one = nr[fa] ^ nr[fb]; q = k & one; ia = np.where(nr[fa], fa, fb)[q]; ty = np.where(nr[fa], y[fb] + f1, y[fa] - f1)[q]; k = k & ~one      # one side read, the other not: the other one gives way
    A = A + sp.csr_matrix((np.full(len(ia), 25.), (ia, ia)), shape=(nv, nv)); rhs = rhs + np.bincount(ia, 25. * ty, nv); wk = np.where(k, wfv, 0); F = sp.csr_matrix((np.r_[np.ones(len(fa)), -np.ones(len(fa))], (np.r_[np.arange(len(fa))] * 1 if False else np.r_[np.arange(len(fa)), np.arange(len(fa))], np.r_[fa, fb])), shape=(len(fa), nv)); A = A + F.T @ sp.diags(wk) @ F; rhs = rhs + F.T @ (wk * f1)
    k = (y[bv] - by) * bo < 0; wb = np.where(k, wbv, 0); A = A + sp.csr_matrix((wb, (bv, bv)), shape=(nv, nv)); rhs = rhs + np.bincount(bv, wb * by, nv)
    lu = sla.splu(A.tocsc(), permc_spec='MMD_AT_PLUS_A', diag_pivot_thresh=0.0, options=dict(SymmetricMode=True)); yn = lu.solve(rhs); ch = np.abs(yn - y); y = yn
    e = np.abs(y - t); sg = np.where(np.isfinite(sig), np.maximum(sig, .06), 1e9); w = np.where(weak, w0, w0 * np.minimum(1, 2.5 * sg / np.maximum(e, 1e-6)) ** np.where(it > 1, 2, 1))
    print('round', it, 'change p50 %.3f p99 %.3f max %.2f' % (np.median(ch), np.percentile(ch, 99), ch.max()), 'over the slope limit', int(ov.sum()), 'crossings too low', int((dv < f1 - .3).sum()), int(((y[bv] - by) * bo < -.3).sum()), '%.0f s' % (time.time() - t0), flush=True)
if HID is not None:
    q = np.array(HID); e = y[q[:, 0].astype(int)] - q[:, 2]; road = isr[q[:, 0].astype(int)]; stv = st[q[:, 0].astype(int)]
    for nm, k in (('road', road), ('foot', ~road & ~stv), ('stairs', stv)):
        for LEN in (10, 20, 40, 80, 160): m_ = k & (q[:, 1] == LEN) & (q[:, 3] < LEN * .3); a = e[m_]; len(a) > 30 and print(nm, 'gap of %3d m' % LEN, 'n %5d' % len(a), 'filled - true: median %+.2f  |error| p50 %.2f p90 %.2f p95 %.2f' % (np.median(a), *np.percentile(np.abs(a), [50, 90, 95])))
    sys.exit()
np.savez(WK + 'y.npz', y=y.astype(np.float32), src=src, jump=jump, t=t.astype(np.float32), w=(w / np.maximum(w0, 1e-9)).astype(np.float32)); print('readings off by more than 0.3 m', int(((np.abs(y - t) > .3) & np.isfinite(sig)).sum()), '%.0f s' % (time.time() - t0))
