# picture from above: scan points of the caches coloured by height (highest on top) and the lines with their heights:  planview.py out.png x,z,r[,lowest,highest] ...
import sys; sys.path.insert(0, __file__.rsplit('/', 1)[0])
from common import *
import columns, pickle
import matplotlib; matplotlib.use('Agg'); import matplotlib.pyplot as plt
O = pickle.load(open(WK + ('lines3.pkl' if os.path.exists(WK + 'lines3.pkl') else 'lines.pkl'), 'rb')); P = [[float(t) for t in a.split(',')] for a in sys.argv[2:]]; nc = min(2, len(P)); nr = -(-len(P) // nc); fig, ax = plt.subplots(nr, nc, figsize=(11.5 * nc, 10 * nr), squeeze=False)
for q, a in zip(P, ax.ravel()):
    x0, z0, r = q[:3]; X = x0 + np.array([-r, r, -r, r]); Z = z0 + np.array([-r, -r, r, r]); E, N = w2p(X, Z); C = set(sheet_code(E, N).tolist()); XX = []
    for c in C:
        p = columns.points(int(c))
        if p is None: continue
        E0, N0 = sheet_corner(c); x, z = p2w(p[0] + E0, p[1] + N0); m = (np.abs(x - x0) < r) & (np.abs(z - z0) < r); XX.append(np.column_stack([x[m], z[m], np.asarray(p[2])[m]]))
    XX = np.concatenate(XX) if XX else np.zeros((0, 3)); XX = XX[np.argsort(XX[:, 2])]; lo, hi = q[3:5] if len(q) > 4 else (np.percentile(XX[:, 2], [2, 98]) if len(XX) else (0, 1)); im = a.scatter(XX[:, 0], XX[:, 1], c=XX[:, 2], s=2.2 * (60 / r) ** 1, cmap='turbo', vmin=lo, vmax=hi, lw=0); plt.colorbar(im, ax=a, fraction=.035)
    for o in O:
        k = (np.abs(o['x'] - x0) < r) & (np.abs(o['z'] - z0) < r)
        if not k.any(): continue
        a.plot(o['x'], o['z'], '-' if o['br'] == 1 else ':' if o['br'] == 2 else '--', color='k' if o['g'] in (0, 4) else '#a0a', lw=.9); i = np.nonzero(k)[0]; i = i[len(i) // 2]; a.text(o['x'][i], o['z'][i], '%d L%d %s' % (o['id'], o['lay'], '-' if not np.isfinite(o['y'][i]) else '%.1f' % o['y'][i]), fontsize=6, color='k', bbox=dict(fc='w', alpha=.6, lw=0, pad=.4))
        for j in np.nonzero(k)[0][::12]:
            if np.isfinite(o['y'][j]): a.text(o['x'][j], o['z'][j], '%.0f' % o['y'][j], fontsize=5, color='#c00')
    a.set_xlim(x0 - r, x0 + r); a.set_ylim(z0 + r, z0 - r); a.set_aspect('equal'); a.set_title('%.0f %.0f' % (x0, z0))
plt.tight_layout(); plt.savefig(sys.argv[1], dpi=80)
