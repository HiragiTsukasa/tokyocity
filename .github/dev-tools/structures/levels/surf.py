# step 4a: the surfaces the scan holds under railway and expressway stations that the measuring stage left open (interpolated, assumed or without a height; also the first 40 m behind a tunnel mouth), inside Tokyo
#   -> work/surf.npz  i (station), h, c (up to 10 levels per station: height, number of points in a window of 0.2 m, 2.1 m along and 2.6 m across the track; monorails 1 m)
import sys; sys.path.insert(0, __file__.rsplit('/', 1)[0])
from common import *
import columns, pickle, wards
from scipy.spatial import cKDTree
def levels_at(R, mono, I, say=False):
    """up to 10 levels under the stations I: heights, number of points"""
    ch = R['ch']; n = len(ch); E, N = w2p(R['x'], R['z']); te = np.zeros(n); tn = np.zeros(n); s_ = ch[1:] == ch[:-1]; te[:-1] = np.where(s_, E[1:] - E[:-1], 0); tn[:-1] = np.where(s_, N[1:] - N[:-1], 0); b = np.nonzero(np.r_[~s_, True])[0]; te[b] = te[np.maximum(b - 1, 0)]; tn[b] = tn[np.maximum(b - 1, 0)]; l = np.maximum(np.hypot(te, tn), 1e-6); te /= l; tn /= l
    code = sheet_code(E[I], N[I]); o = np.argsort(code, kind='stable'); u, s = np.unique(code[o], return_index=True); e = np.r_[s[1:], len(o)]; H = np.full((len(I), 10), np.nan, np.float32); C = np.zeros((len(I), 10), np.uint16)
    if say: print('stations', len(I), 'sheets', len(u), flush=True)
    for k, c in enumerate(u):
        p = columns.points(int(c))
        if p is None: continue
        r = o[s[k]:e[k]]; i = I[r]; E0, N0 = sheet_corner(c); L_ = cKDTree(np.column_stack([p[0], p[1]])).query_ball_point(np.column_stack([E[i] - E0, N[i] - N0]), 1.7)
        for a, j, v in zip(r, i, L_):
            if len(v) < 5: continue
            v = np.array(v); dx = p[0][v] - (E[j] - E0); dy = p[1][v] - (N[j] - N0); h = np.sort(p[2][v[(np.abs(dx * te[j] + dy * tn[j]) < 1.05) & (np.abs(dx * tn[j] - dy * te[j]) < (.5 if mono[j] else 1.3))]])
            if len(h) < 5: continue
            hi = np.searchsorted(h, h + .2, side='right'); q = hi - np.arange(len(h)); f = 0
            while f < 10:
                g = int(np.argmax(q))
                if q[g] < 5: break
                v_ = float(np.median(h[g:hi[g]])); H[a, f] = v_; C[a, f] = q[g]; f += 1; q[(h > v_ - .45) & (h < v_ + .3)] = 0
    return H, C
if __name__ == '__main__':
    t0 = time.time(); R = dict(np.load(WK + 'rail0.npz')); RW = pickle.load(open(WK + 'rail_ways.pkl', 'rb')); on = lambda v: v not in (None, 'no'); w = R['w']; ch = R['ch']; x, z = R['x'], R['z']; cls = np.array([r['cls'] for r in RW]); U = np.array([on(r['t'].get('tunnel')) for r in RW])[w]; near = ~U
    for d in range(1, 21): near[d:] |= ~U[:-d] & (ch[d:] == ch[:-d]); near[:-d] |= ~U[d:] & (ch[d:] == ch[:-d])
    m = near & (~np.isin(R['q'], (1, 2, 10)) | ~np.isfinite(R['y'])); m[m] = wards.inside(x[m], z[m]); I = np.nonzero(m)[0]; H, C = levels_at(R, (cls == 'monorail')[w], I, True)
    np.savez(WK + 'surf.npz', i=I, h=H, c=C); print('stations with a surface', int(np.isfinite(H[:, 0]).sum()), '%.0f s' % (time.time() - t0))
