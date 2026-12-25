# test 5: random stretches of the shipped lines (work/joined.pkl) with the scan points beside them:  plots.py <out prefix> <seed> <pages>
#   colour of the line = kind, dotted = not measured; grey = scan points within 1.5 m, brown = ground, thin lines = deck edges +- (walls: small ticks)
import sys; sys.path.insert(0, __file__.rsplit('/', 1)[0])
from common import *
import pickle, wards, columns, ground
import matplotlib; matplotlib.use('Agg'); import matplotlib.pyplot as plt
from matplotlib import font_manager
from scipy.spatial import cKDTree
from shapely import contains_xy, prepare
for f in ('/usr/share/fonts/opentype/ipafont-gothic/ipag.ttf', '/usr/share/fonts/truetype/fonts-japanese-gothic.ttf', '/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc'):
    if os.path.exists(f): font_manager.fontManager.addfont(f); plt.rcParams['font.family'] = font_manager.FontProperties(fname=f).get_name(); break
pre, seed, pages = sys.argv[1], int(sys.argv[2]), int(sys.argv[3]); rng = np.random.default_rng(seed); L_ = pickle.load(open(WK + 'joined.pkl', 'rb')); G = wards.load(); prepare(G); s = np.load(WK + 'st.npz'); c = np.load(WK + 'col.npz'); T = cKDTree(np.column_stack([s['x'], s['z']])); ps, pn, g = c['start'], c['n'], c['g']; pz, pd = np.load(WK + 'col_z.npy', mmap_mode='r'), np.load(WK + 'col_d.npy', mmap_mode='r')
NM = {o['id']: o['nm'] for o in pickle.load(open(WK + 'lines3.pkl', 'rb')) if o['nm']}
COLK = ['#888888', '#1f4fd8', '#1f9ad8', '#d88a1f', '#7a5a2a', '#8a2ad8', '#d81f6a', '#111111', '#1fa84a', '#0c7a5a', '#b0b01f']; KN = ['ground', 'viaduct', 'bridge', 'ramp', 'embankm.', 'cutting', 'underpass', 'tunnel', 'footbridge', 'deck', 'indoor']; GN = ['rail', 'road', 'foot', 'steps', 'expressway']
from physics_h import slopes, cubic
def scan(X, Z, S):
    """railways and expressways have no columns in col.npz: their points (within 1.5 m) and the ground straight from the sheets"""
    E, N = w2p(X, Z); te, tn = np.gradient(E), np.gradient(N); l = np.maximum(np.hypot(te, tn), 1e-9); te, tn = te / l, tn / l; K = cKDTree(np.column_stack([E, N])); g = np.full(len(S), np.nan); A = []; H = []
    for c in np.unique(np.concatenate([sheet_code(E + a, N + b) for a in (-2, 2) for b in (-2, 2)])):
        E0, N0 = sheet_corner(c); m = np.nonzero(sheet_code(E, N) == c)[0]; a = ground.grid(c) if len(m) else None
        if a is not None: g[m] = ground.med3(a, (300 - (N[m] - N0)) * 2, (E[m] - E0) * 2)
        q = columns.points(int(c))
        if q is None: continue
        px, py = q[0] + E0, q[1] + N0; m = (px > E.min() - 2) & (px < E.max() + 2) & (py > N.min() - 2) & (py < N.max() + 2)
        if not m.any(): continue
        px, py, pz_ = px[m], py[m], q[2][m]; d, k = K.query(np.column_stack([px, py])); ok = d < 1.5; k = k[ok]; A.append(S[k] + (px[ok] - E[k]) * te[k] + (py[ok] - N[k]) * tn[k]); H.append(pz_[ok])
    return g, np.concatenate(A) if A else np.zeros(0), np.concatenate(H) if H else np.zeros(0)
C = []; W = []
for i, M in enumerate(L_):
    r = M['Rs'] + [M['S'][-1]]
    for j, (_, v) in enumerate(M['R']):
        l = r[j + 1] - r[j]
        if (v & 15) in (0, 7) or l < 12: continue
        x = float(np.interp((r[j] + r[j + 1]) / 2, M['S'], M['X'])) / 10; z = float(np.interp((r[j] + r[j + 1]) / 2, M['S'], M['Z'])) / 10; C.append((i, j, x, z, l)); W.append(min(l, 300) * {0: .35, 1: 1, 2: 1.2, 3: 2, 4: .35}[M['key'][0]])
C = np.array(C); ins = contains_xy(G, C[:, 2], C[:, 3]); C = C[ins]; W = np.array(W)[ins]; pick = rng.choice(len(C), pages * 25, replace=False, p=W / W.sum())
for pg in range(pages):
    fig, ax = plt.subplots(5, 5, figsize=(23, 15))
    for a, q in zip(ax.ravel(), pick[pg * 25:pg * 25 + 25]):
        M = L_[int(C[q, 0])]; j = int(C[q, 1]); r = M['Rs'] + [M['S'][-1]]; m = (r[j] + r[j + 1]) / 2; h = max(40, min(200, (r[j + 1] - r[j]) / 2 + 30)); lo, hi = max(0, m - h), min(M['S'][-1], m + h); S = np.arange(lo, hi, 1.); X = np.interp(S, M['S'], M['X']) / 10; Z = np.interp(S, M['S'], M['Z']) / 10; Y = np.full(len(S), np.nan)
        for hs, hy in M['H']: k = (S >= hs[0]) & (S <= hs[-1]); Y[k] = cubic(hs, hy, slopes(hs, hy), S[k])
        kd = np.array([v for _, v in M['R']])[np.clip(np.searchsorted(np.array(M['Rs']), S, side='right') - 1, 0, len(M['R']) - 1)]; d, n = T.query(np.column_stack([X, Z])); near = d < 1.6; gy = np.where(near, g[n], np.nan)
        if M['key'][0] in (0, 4): near[:] = False; gy, sa, sh = scan(X, Z, S); a.plot(sa, sh, ',', color='#777777')
        a.plot(S, gy, color='#a0622d', lw=1)
        for t in range(len(S)):
            if not near[t]: continue
            v = n[t]; p = slice(int(ps[v]), int(ps[v] + pn[v])); zz = np.asarray(pz[p]) / 100. + (g[v] if g[v] == g[v] else 0); dd = np.asarray(pd[p]) / 50.; zz = zz[dd < 1.6]; a.plot(np.full(len(zz), S[t]), zz, ',', color='#777777')
        for u, w in zip(*[np.r_[0, np.nonzero(kd[1:] != kd[:-1])[0] + 1], np.r_[np.nonzero(kd[1:] != kd[:-1])[0] + 1, len(kd)]]): a.plot(S[u:min(w + 1, len(S))], Y[u:min(w + 1, len(S))], '-' if (kd[u] >> 4 & 3) == 0 else ':' if (kd[u] >> 4 & 3) == 3 else '--', color=COLK[kd[u] & 15], lw=2)
        fin = np.r_[Y[np.isfinite(Y)], gy[np.isfinite(gy)]]
        if len(fin): a.set_ylim(fin.min() - 2, fin.max() + 5)
        i0 = M['ids'][0][0]; a.set_title('%s c%d L%d %s %s\n%s (%.0f %.0f)' % (GN[M['key'][0]], M['key'][1], M['key'][3], i0, (NM.get(i0) or '')[:14], ' '.join(sorted({KN[v & 15] for v in kd})), C[q, 2], C[q, 3]), fontsize=7); a.tick_params(labelsize=6); a.grid(alpha=.25)
    plt.tight_layout(); plt.savefig('%s%d.png' % (pre, pg + 1), dpi=85); plt.close(); print(pg + 1, flush=True)
