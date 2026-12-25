# pictures of long sections: section.py out.png way [way ...]   (index into net.pkl, or w<map id>); 24 panels per picture. Dots: scan points (dark = near the line), brown: ground, red: chosen level, blue: final height, green +: samples of st-bridges
import sys; sys.path.insert(0, __file__.rsplit('/', 1)[0])
from common import *
import pickle, matplotlib; matplotlib.use('Agg'); import matplotlib.pyplot as plt
from scipy.spatial import cKDTree
s = np.load(WK + 'st.npz'); V_ = np.load(WK + 'lev.npz'); c = np.load(WK + 'col.npz'); cz = np.load(WK + 'col_z.npy', mmap_mode='r'); cd = np.load(WK + 'col_d.npy', mmap_mode='r'); W = pickle.load(open(WK + 'net.pkl', 'rb'))['ways']; x, z = s['x'], s['z']; ea, eb, ew, ed = s['ea'], s['eb'], s['ew'], s['ed']; Y = np.load(WK + 'y.npz')['y'] if os.path.exists(WK + 'y.npz') else None; O = np.load(WK + 'over.npz')['y']; o = np.argsort(ew, kind='stable'); wb = np.searchsorted(ew[o], np.arange(len(W) + 1)); Bq = np.load(WK + 'br.npz'); BT = cKDTree(np.column_stack([Bq['x'], Bq['z']]))
import matplotlib.font_manager as fm
for f in fm.findSystemFonts():
    if 'gothic' in f.lower() or 'cjk' in f.lower() or 'ipa' in f.lower():
        try: fm.fontManager.addfont(f); plt.rcParams['font.family'] = fm.FontProperties(fname=f).get_name(); break
        except Exception: pass
def panel(ax, i):
    e = o[wb[i]:wb[i + 1]]
    if not len(e): ax.set_title('way %d not in the graph' % i, fontsize=6); return
    vs = np.r_[ea[e], eb[e[-1]]]; q = np.r_[0, np.cumsum(ed[e])]; g = c['g'][vs]
    for k, v in enumerate(vs):
        a, n = int(c['start'][v]), int(c['n'][v])
        if n: r = cz[a:a + n] / 100 + (g[k] if g[k] == g[k] else 0); d = cd[a:a + n] / 50; ax.scatter(np.full(n, q[k]) + np.random.uniform(-.8, .8, n), r, s=1.2, c=np.where(d < 1, .15, np.where(d < 1.6, .5, .78)), cmap='gray', vmin=0, vmax=1, linewidths=0)
    ax.plot(q, g, color='#9a5b20', lw=1); ax.plot(q, V_['h'][vs], color='red', lw=.7, drawstyle='steps-mid'); y1 = V_['h'][vs]
    if Y is not None: ax.plot(q, Y[vs], color='blue', lw=1.1); y1 = Y[vs]
    for k in range(3): ax.plot(q, O[vs, k], color='#d28a00', lw=.8, ls=':')
    d, j = BT.query(np.column_stack([x[vs], z[vs]])); m = d < 1.6; ax.plot(q[m], Bq['y'][j[m]], '+', color='green', ms=5, mew=.8); lo = min(np.nanmin(g) if np.isfinite(g).any() else 1e9, y1.min()) - 2.5; hi = max(np.nanmax(g) if np.isfinite(g).any() else -1e9, y1.max()) + 7; ax.set_ylim(lo, hi); t = W[i]['t']
    ax.set_title('%d %s c%d %s %s L%s lv%s %s (%.0f %.0f)' % (i, W[i]['id'], W[i]['c'], 'B' if t.get('bridge') not in (None, 'no') else '', 'T' if t.get('tunnel') not in (None, 'no') else '', t.get('layer', '-'), t.get('level', '-'), t.get('name', '')[:14], x[vs[len(vs) // 2]], z[vs[len(vs) // 2]]), fontsize=6); ax.tick_params(labelsize=5); ax.grid(alpha=.25, lw=.4)
def sheet(out, ids, cols=4, rows=6):
    F, A = plt.subplots(rows, cols, figsize=(cols * 4.7, rows * 2.1)); A = A.ravel()
    for a, i in zip(A, ids): panel(a, i)
    for a in A[len(ids):]: a.axis('off')
    F.tight_layout(pad=.5); F.savefig(out, dpi=105); plt.close(F)
if __name__ == '__main__':
    idx = {w['id']: i for i, w in enumerate(W)}; ids = [idx[int(a[1:])] if a[0] == 'w' else int(a) for a in sys.argv[2:]]
    for k in range(0, len(ids), 24): sheet(sys.argv[1].replace('.png', '_%d.png' % (k // 24)) if len(ids) > 24 else sys.argv[1], ids[k:k + 24])
