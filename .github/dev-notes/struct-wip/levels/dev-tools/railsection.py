# pictures of railway / expressway profiles with the scan points beside them:  railsection.py out.png x,z[,half length[,rail file]] ...
import sys; sys.path.insert(0, __file__.rsplit('/', 1)[0])
from common import *
import columns, pickle
import matplotlib; matplotlib.use('Agg'); import matplotlib.pyplot as plt
from matplotlib import font_manager as fm
for f in fm.findSystemFonts():
    if 'ipa' in f.lower() or 'cjk' in f.lower() or 'gothic' in f.lower():
        try: fm.fontManager.addfont(f); plt.rcParams['font.family'] = fm.FontProperties(fname=f).get_name(); break
        except Exception: pass
plt.rcParams.update({'font.size': 6, 'axes.unicode_minus': False})
R = dict(np.load(WK + 'rail.npz')); RW = pickle.load(open(WK + 'rail_ways.pkl', 'rb')); on = lambda v: v not in (None, 'no'); mono = np.array([r['cls'] == 'monorail' for r in RW])
R0 = dict(np.load(WK + 'rail0.npz')); COL = {0: '#888', 1: '#00c', 2: '#00c', 3: '#08c', 4: '#08c', 5: '#0a0', 6: '#0a0', 7: '#a0a', 8: '#0a0', 9: '#a0a', 10: '#a0a', 11: '#e00'}
P = []
for a in sys.argv[2:]:
    q = [float(t) for t in a.split(',')]; d = np.hypot(R['x'] - q[0], R['z'] - q[1]); i = int(np.argmin(d)); P.append((i, int((q[2] if len(q) > 2 else 200) / 2)))
nc = 3; nr = -(-len(P) // nc); fig, ax = plt.subplots(nr, nc, figsize=(19, 3.6 * nr), squeeze=False)
for a in ax.ravel()[len(P):]: a.axis('off')
for (i, h), a in zip(P, ax.ravel()):
    j = np.arange(max(0, i - h), min(len(R['ch']), i + h + 1)); j = j[R['ch'][j] == R['ch'][i]]; X, Z = R['x'][j], R['z'][j]; s = (j - i) * 2.; E, N = w2p(X, Z); te, tn = np.gradient(E), np.gradient(N); l = np.maximum(np.hypot(te, tn), 1e-9); te /= l; tn /= l; w = RW[R['w'][i]]
    for c in np.unique(np.concatenate([sheet_code(E + de, N + dn) for de in (-3, 3) for dn in (-3, 3)])):
        q = columns.points(int(c))
        if q is None: continue
        E0, N0 = sheet_corner(c); px, py, pz = q[0] + E0, q[1] + N0, q[2]; m = (px > E.min() - 3) & (px < E.max() + 3) & (py > N.min() - 3) & (py < N.max() + 3); px, py, pz = px[m], py[m], pz[m]
        if not len(px): continue
        from scipy.spatial import cKDTree
        dd, k = cKDTree(np.column_stack([E, N])).query(np.column_stack([px, py])); ok = dd < 1.6 if not mono[R['w'][i]] else dd < 1.4; k = k[ok]; along = s[k] + (px[ok] - E[k]) * te[k] + (py[ok] - N[k]) * tn[k]; a.plot(along, pz[ok], ',', color='k', alpha=.5)
    a.plot(s, R['g'][j], color='#960', lw=.9); a.plot(s, R['g15'][j], color='#dc9', lw=.7); a.plot(s, R0['y'][j], color='#f90', lw=2.2, alpha=.5)
    for qv in np.unique(R['q'][j]): m = R['q'][j] == qv; a.plot(s[m], R['y'][j][m], '.', ms=2.2, color=COL.get(int(qv), 'k'))
    t = np.array([on(RW[u]['t'].get('tunnel')) for u in R['w'][j]]); b = np.array([on(RW[u]['t'].get('bridge')) for u in R['w'][j]]); Y = R['y'][j]; lo = np.nanmin(np.r_[Y, 0 if np.isnan(Y).all() else np.nanmin(Y)]) - 6; hi = np.nanmax(Y) + 10 if np.isfinite(Y).any() else 30
    a.fill_between(s, lo, hi, where=t, color='#ccd', alpha=.5, lw=0); a.fill_between(s, lo, lo + .5, where=b, color='#0a0', alpha=.6, lw=0); a.set_ylim(lo, hi); a.grid(lw=.2); a.set_title('%s %s %s (%.0f %.0f) chain %d' % (w['t'].get('name', '-')[:26], w['cls'], w['id'], R['x'][i], R['z'][i], R['ch'][i]))
plt.tight_layout(); plt.savefig(sys.argv[1], dpi=85)
