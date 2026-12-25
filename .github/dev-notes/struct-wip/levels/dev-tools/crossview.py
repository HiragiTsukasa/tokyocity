# picture of cross sections at right angles to a way: crossview.py out.png way:metre[:halfwidth] ...   dots coloured by class (0 grey, 1 blue, 2 brown, 3 green, 9 red)
import sys; sys.path.insert(0, __file__.rsplit('/', 1)[0])
from common import *
import columns, matplotlib; matplotlib.use('Agg'); import matplotlib.pyplot as plt
s = np.load(WK + 'st.npz'); x, z = s['x'], s['z']; ea, eb, ew, ed = s['ea'], s['eb'], s['ew'], s['ed']; Y = np.load(WK + 'y.npz')['y']; a = sys.argv[2:]; F, A = plt.subplots((len(a) + 2) // 3, 3, figsize=(16, 3.4 * ((len(a) + 2) // 3)), squeeze=False); C = {}
for ax, q in zip(A.ravel(), a):
    q = q.split(':'); w = int(q[0]); m = float(q[1]); H = float(q[2]) if len(q) > 2 else 30; e = np.nonzero(ew == w)[0]; c = np.r_[0, np.cumsum(ed[e])]; k = min(len(e) - 1, max(0, int(np.searchsorted(c, m)) - 1)); p, r = ea[e[k]], eb[e[k]]; X = (x[p] + x[r]) / 2; Z = (z[p] + z[r]) / 2; tx, tz = x[r] - x[p], z[r] - z[p]; l = math.hypot(tx, tz); tx /= l; tz /= l
    E, N = w2p(X, Z); E1, N1 = w2p(X + tx, Z + tz); te, tn = float(E1 - E), float(N1 - N); P = []
    for co in {int(sheet_code(E + i * H, N + j * H)) for i in (-1, 0, 1) for j in (-1, 0, 1)}:
        if co not in C: C[co] = columns.points(co)
        if C[co] is None: continue
        E0, N0 = sheet_corner(co); u = C[co][0] + E0 - float(E); v = C[co][1] + N0 - float(N); al = u * te + v * tn; la = -(u * tn - v * te); g = (np.abs(al) < 2) & (np.abs(la) < H); P.append(np.column_stack([la[g], C[co][2][g], C[co][3][g]]))
    P = np.concatenate(P) if P else np.zeros((0, 3)); col = np.array(['#888', '#1f5fd0', '#9a5b20', '#20a040', '#e09000', '#e09000', '#e09000', '#e09000', '#e09000', '#d02020'] + ['#e09000'] * 30); ax.scatter(P[:, 0], P[:, 1], s=1.5, c=col[P[:, 2].astype(int)] if len(P) else None, linewidths=0); ax.plot([0], [Y[p]], 'k+', ms=12); ax.set_title('way %d at %.0f m, left is right of the direction; %d points' % (w, m, len(P)), fontsize=7); ax.grid(alpha=.3); ax.tick_params(labelsize=6); ax.set_ylim(Y[p] - 14, Y[p] + 14)
F.tight_layout(); F.savefig(sys.argv[1], dpi=80)
