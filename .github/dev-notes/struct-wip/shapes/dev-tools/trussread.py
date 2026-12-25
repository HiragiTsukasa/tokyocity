# reads the frame of through trusses (chords, nodes, posts, struts) of railway bridges from the laser scan, both ribs separately
#   nice -n 15 python -I -B trussread.py trussrows.json <out.json> [key ...] [--plot folder]
# row: {key, x, z, deg (or dx, dz), s: [from, to], o: [centre at the first, centre at the last station] or [[s, o], ...] for a curve, hw (half distance of the ribs), panel: [min, max] of half a panel,
#   bend: degree of the curve of the ribs, cb: height of the lower nodes above the track (tried out if missing), scan: name of a file of newscan.py}
# method: offsets of the ribs from the points of the top chords; top edge every 0.5 m; the diagonals by dynamic programming over positions of the nodes
#   (every line between a lower and an upper node is scored with the points on it, equal panels are preferred where the scan is thin)
import sys, os, json, math; sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), 'lib')); from scan import *; from scipy.spatial import cKDTree; from scipy.ndimage import gaussian_filter, median_filter
ME = os.environ.get('SHAPES_DIR', '/tmp/claude-0/s/543019230490/scratchpad/st/sd-shapes') + '/'
def cloud(x, z, dx, dz, s0, s1, wide):
    P = []
    for u in np.arange(s0 + 25, s1 + 25, 50):
        q = near(x + dx * u, z + dz * u, math.hypot(25, wide) + 3)
        if q is None: continue
        X = q[0] + dx * u; Z = q[1] + dz * u; S = X * dx + Z * dz; O = -X * dz + Z * dx; g = (S >= u - 25) & (S < u + 25) & (np.abs(O) < wide); P.append(np.c_[S[g], O[g], q[2][g]])
    d = os.path.join(ME, 'work/newscan'); return np.concatenate(P) if P else np.zeros((0, 3))
def newscan(key, x, z, dx, dz):
    f = os.path.join(ME, 'work/newscan', key + '.npz')
    if not os.path.exists(f): return None
    b = [q for q in json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'newscan_boxes.json'))) if q['key'] == key][0]; p = np.load(f)['p']; c, s = math.cos(math.radians(b['deg'])), math.sin(math.radians(b['deg'])); X = b['x'] + c * p[:, 0] - s * p[:, 1] - x; Z = b['z'] + s * p[:, 0] + c * p[:, 1] - z; return np.c_[X * dx + Z * dz, -X * dz + Z * dx, p[:, 2]]
RAIL = None
def rails():
    global RAIL
    if RAIL is None:
        R = []
        for l in open(ME + 'work/chains.ndjson'):
            v = json.loads(l)
            if v['cls'] in ('rail', 'road', 'foot'): R += [(p[0], p[2], p[1]) for p in v['S']]
        RAIL = np.array(R, float)
    return RAIL
def curve(R, dx, dz, oc, s0, s1):
    '''middle line of a curved bridge from the deck lines of the tracks: [s along the curve, x, z] every 5 m'''
    T = rails(); S = (T[:, 0] - R['x']) * dx + (T[:, 1] - R['z']) * dz; O = -(T[:, 0] - R['x']) * dz + (T[:, 1] - R['z']) * dx; g = (S > s0 - 12) & (S < s1 + 12) & (np.abs(O - oc(S)) < 3.5); S, O = S[g], O[g]; q = np.arange(s0 - 5, s1 + 6, 5.); o = np.array([np.median(O[np.abs(S - a) < 6]) if (np.abs(S - a) < 6).any() else np.nan for a in q]); ok = ~np.isnan(o); o = np.interp(q, q[ok], o[ok]); k = np.array([1, 2, 3, 2, 1.]) / 9; e = np.r_[2 * o[0] - o[2], 2 * o[0] - o[1], o, 2 * o[-1] - o[-2], 2 * o[-1] - o[-3]]; o = np.convolve(e, k, 'valid'); X = R['x'] + dx * q - dz * o; Z = R['z'] + dz * q + dx * o; a = np.r_[0, np.cumsum(np.hypot(np.diff(X), np.diff(Z)))]; a = a - np.interp(0, q, a) if q[0] <= 0 <= q[-1] else a + q[0]; return np.c_[a, X, Z]
def unroll(A, X, Z):
    '''distance along and beside the line A of points'''
    bd = np.full(len(X), 1e9); bs = np.zeros(len(X)); bo = np.zeros(len(X))
    for (a, x0, z0), (b, x1, z1) in zip(A, A[1:]):
        l = b - a; ux, uz = (x1 - x0) / l, (z1 - z0) / l; t = (X - x0) * ux + (Z - z0) * uz; tc = np.clip(t, 0, l) if 0 < a and b < A[-1][0] else np.clip(t, -30 if a == A[0][0] else 0, l + 30 if b == A[-1][0] else l); d = np.hypot(X - x0 - tc * ux, Z - z0 - tc * uz); m = d < bd; bd[m] = d[m]; bs[m] = a + tc[m]; bo[m] = (-(X - x0) * uz + (Z - z0) * ux)[m]
    return bs, bo
def fit_line(s, o, deg=None):  # robust straight line or parabola of the offsets
    w = np.ones(len(s)); k = None
    for _ in range(12): k = np.polyfit(s, o, deg or (1 if len(s) < 40 else 2), w=w); r = o - np.polyval(k, s); w = 1 / (1 + (r / .12) ** 2)
    return k
def read(R, plot=None):
    if 'cb' not in R:  # the height of the lower nodes that explains most points
        T = [(sum(q['score'] for q in r['ribs']), r, c, p) for c in (-.35, -.9, -1.5, -2.1) for p in [[]] for r in [read(dict(R, cb=c), p if plot is not None else None)] if r]
        if not T: return None
        t = max(T, key=lambda t: t[0]); print('   ', R['key'], 'height of the lower nodes', ' '.join('%.2f:%.1f' % (q[2], q[0]) for q in T))
        if plot is not None: plot.extend(t[3])
        return dict(t[1], cb=t[2])
    key = R['key']; dx, dz = (R['dx'], R['dz']) if 'dx' in R else (math.cos(math.radians(R['deg'])), math.sin(math.radians(R['deg']))); l = math.hypot(dx, dz); dx /= l; dz /= l; s0, s1 = R['s']; OC = R['o'] if isinstance(R['o'][0], list) else [[s0, R['o'][0]], [s1, R['o'][1]]]; oc = lambda s: np.interp(s, [q[0] for q in OC], [q[1] for q in OC]); hw = R['hw']; wide = max(abs(q[1]) for q in OC) + hw + 3; AX = None
    P = cloud(R['x'], R['z'], dx, dz, s0, s1, wide)
    for k in [R.get('scan', key)]:
        q = newscan(k, R['x'], R['z'], dx, dz)
        if q is not None: P = np.concatenate([P, q[(q[:, 0] >= s0) & (q[:, 0] <= s1)]])
    if R.get('curve'):
        AX = curve(R, dx, dz, oc, s0, s1); a, b = unroll(AX, R['x'] + P[:, 0] * dx - P[:, 1] * dz, R['z'] + P[:, 0] * dz + P[:, 1] * dx); P = np.c_[a, b, P[:, 2]]; s0, s1 = [float(v) for v in np.interp([s0, s1], (AX[:, 1] - R['x']) * dx + (AX[:, 2] - R['z']) * dz, AX[:, 0])]; oc = lambda s: np.zeros(np.shape(s)) + R['curve']; P = P[(P[:, 0] >= s0) & (P[:, 0] <= s1)]
    # height of the track (deck line) along s
    T = rails(); T = T[(np.abs(T[:, 0] - R['x']) < 900) & (np.abs(T[:, 1] - R['z']) < 900)]; S, O = unroll(AX, T[:, 0], T[:, 1]) if AX is not None else ((T[:, 0] - R['x']) * dx + (T[:, 1] - R['z']) * dz, -(T[:, 0] - R['x']) * dz + (T[:, 1] - R['z']) * dx); g = (S > s0 - 5) & (S < s1 + 5) & (np.abs(O - oc(S)) < hw - .5); S, O, Y = S[g], O[g], T[g, 2]
    if 'track' in R: yr = lambda s: np.interp(s, [q[0] for q in R['track']], [q[1] for q in R['track']])
    else:
        o = np.argsort(S); bins = np.arange(s0, s1 + 1, 2.); v = np.array([np.median(Y[np.abs(S - b) < 3]) if (np.abs(S - b) < 3).any() else np.nan for b in bins]); okr = ~np.isnan(v); yr = (lambda xs, ys: lambda s: np.interp(s, xs, ys))(bins[okr], v[okr])
    P = P[(np.abs(P[:, 1] - oc(P[:, 0])) < hw + 2)]; h = P[:, 2] - yr(P[:, 0]); hi = R.get('high', 4.5); res = {'key': key, 'axis': [[round(float(v), 2) for v in q] for q in (AX if AX is not None else [(s0, R['x'] + dx * s0, R['z'] + dz * s0), (s1, R['x'] + dx * s1, R['z'] + dz * s1)])], 'ribs': []}
    kk = []
    for sg in (-1, 1):  # offsets of the ribs: densest strip of high points per 6 m
        A = []
        for a in np.arange(s0, s1, 4.):
            g = (P[:, 0] >= a - 1) & (P[:, 0] < a + 5) & (h > hi) & (np.abs(P[:, 1] - oc(P[:, 0]) - sg * hw) < 1.1)
            if g.sum() < 25: continue
            q = P[g, 1]; H, e = np.histogram(q, np.arange(q.min() - .5, q.max() + .6, .1)); K = np.convolve(H, np.ones(9), 'same'); i = K.argmax(); m = np.abs(q - (e[i] + .05)) < .5; A.append((a + 2, np.median(q[m]), m.sum()))
        A = np.array(A); kk.append(fit_line(A[:, 0], A[:, 1], R.get('bend')) if len(A) > 3 else None)
    if kk[0] is None and kk[1] is None: print(key, 'no ribs'); return None
    if kk[0] is None: kk[0] = kk[1] - np.array([0] * (len(kk[1]) - 1) + [2 * hw])
    if kk[1] is None: kk[1] = kk[0] + np.array([0] * (len(kk[0]) - 1) + [2 * hw])
    st = .1; N = int((s1 - s0) / st) + 1; grid = s0 + np.arange(N) * st; lo, hh = R.get('panel', [3.2, 7.5]); Ls = np.arange(round(lo / st), round(hh / st) + 1); out = []
    for r, sg in enumerate((-1, 1)):
        o = np.polyval(kk[r], P[:, 0]); g = np.abs(P[:, 1] - o) < R.get('thick', .6); s = P[g, 0]; y = P[g, 2]; yl = y - yr(s)
        # top edge
        tb = np.arange(s0, s1 + .5, .5); top = np.full(len(tb), np.nan)
        i = np.round((s - s0) / .5).astype(int)
        for b in np.unique(i):
            q = yl[(i == b) & (yl > hi - 1.3)]
            if len(q) >= 2 and b < len(tb): top[b] = np.percentile(q, 92)
        # side view as picture: s 0.1, height fraction between the lower and the upper chord
        ok = ~np.isnan(top)
        if ok.sum() < 5: out.append({'o': [round(float(v), 9) for v in kk[r]], 'score': 0, 'chains': []}); continue
        tf = np.interp(tb, tb[ok], median_filter(top[ok], 5)); Tt = lambda q: np.interp(q, tb, tf) - R.get('ct', .45); Bb = R.get('cb', -.35)
        fr = (yl - Bb) / (Tt(s) - Bb); m = (fr > .08) & (fr < .94); NF = 40; I = np.zeros((N, NF)); a = np.round((s[m] - s0) / st).astype(int); b = np.minimum(NF - 1, (fr[m] * NF).astype(int)); np.add.at(I, (np.clip(a, 0, N - 1), b), 1); dens = gaussian_filter(np.minimum(I, 3), (1.6, .8)); ref = np.percentile(dens[dens > .02], 80) if (dens > .02).any() else 1; dens = np.minimum(1, dens / ref)
        F = np.arange(3, 37); cols = {}
        # evidence of every line: up (lower node at i, upper at i+L) and down
        U = np.full((N, len(Ls)), -1.); D = np.full((N, len(Ls)), -1.); f = (F + .5) / NF
        for j, L in enumerate(Ls):
            n = N - L
            if n <= 0: continue
            ii = np.arange(n)[:, None]; U[:n, j] = dens[ii + np.round(f * L).astype(int)[None], F[None]].mean(1); D[:n, j] = dens[ii + np.round((1 - f) * L).astype(int)[None], F[None]].mean(1)
        # local thinness: how much of the scan is there at all (top chord points per metre)
        cnt = np.bincount(np.clip(((s[yl > hi - 1] - s0) / st).astype(int), 0, N - 1), minlength=N).astype(float); full = np.minimum(1, gaussian_filter(cnt, 25) / max(1e-6, np.percentile(gaussian_filter(cnt, 25), 60)))
        lam = R.get('lam', .22); mu = R.get('mu', .22)
        gain = lambda E: E - lam * (.25 + .75 * full[:, None])
        Ug = gain(U) * Ls[None] / 45.; Dg = gain(D) * Ls[None] / 45.
        # V[t][i][j]: best score of a chain that ends at node i, last line of length j; t = 0 the node is a lower one (line went down), 1 upper
        nL = len(Ls); V = [np.full((N, nL), -1e9), np.full((N, nL), -1e9)]; B = [np.full((N, nL, 2), -1, np.int32), np.full((N, nL, 2), -1, np.int32)]; pen = mu * np.abs(Ls[:, None] - Ls[None, :]) / 10.
        hop = [int(v / st) for v in R.get('hop', [.8, 2.4])]; start = -R.get('start', .25)
        for i in range(N):
            # node i as lower node: after a line down (V[0][i]) with change of length, a hop from another lower node, or a new beginning
            v = V[0][i]; c = v[:, None] - pen; k = c.argmax(0); val = c[k, np.arange(nL)]; src = np.stack([np.full(nL, i), k], 1); new = val < start; val = np.where(new, start, val); src[new] = -1
            if i >= hop[0]:
                a = max(0, i - hop[1]); z2 = V[0][a:i - hop[0] + 1]
                if len(z2): q = z2.reshape(-1); m0 = q.argmax(); i0, j0 = divmod(m0, nL); w = q[m0] - R.get('hopcost', .28) - pen[j0]; bt = w > val; val = np.where(bt, w, val); src[bt] = (a + i0, j0)
            e = i + Ls; ok2 = e < N; J = np.arange(nL)[ok2]; e = e[ok2]; w = val[J] + Ug[i, J]; m = w > V[1][e, J]; V[1][e[m], J[m]] = w[m]; B[1][e[m], J[m]] = src[J[m]]
            v = V[1][i]
            if v.max() > -1e8: c = v[:, None] - pen; k = c.argmax(0); val = c[k, np.arange(nL)]; w = val[J] + Dg[i, J]; m = w > V[0][e, J]; V[0][e[m], J[m]] = w[m]; B[0][e[m], J[m], 0] = i; B[0][e[m], J[m], 1] = k[J[m]]
        # chains: the best end, then what is left on both sides
        used = np.zeros(N, bool); nodes = []; VV = V[0].copy(); total = 0.
        for _ in range(12):
            q = VV.max(1); q[used] = -1e9; i = int(q.argmax())
            if q[i] < R.get('least', .5): break
            t = 0; j = int(VV[i].argmax()); C = [(i, 0)]; cut = False
            while True:
                pi, pj = B[t][i, j]; ui = i - Ls[j]  # begin of the line that ended at i
                C.append((ui, 1 - t))
                if t == 0: # came down from the upper node ui; its own line has length index pj
                    t = 1; i = ui; j = pj
                else: # came up from the lower node ui
                    if pi < 0: break
                    if pi != ui: C.append((pi, 0))
                    t = 0; i = pi; j = pj
                if i <= 0: break
            C = C[::-1]; a, b = C[0][0], C[-1][0]; sc = float(q[b])
            if used[a:b + 1].any(): used[a:b + 1] = True; continue
            used[max(0, a - 5):b + 6] = True; nodes.append(C); total += sc
        nodes.sort(key=lambda C: C[0][0]); lines = [[(round(float(grid[i]), 2), t) for i, t in C] for C in nodes]
        # posts and evidence
        info = []
        for C in lines:
            ev = []
            for (a, ta), (b, tb_) in zip(C, C[1:]):
                if ta == tb_: ev.append(None); continue
                i = int(round((a - s0) / st)); L = int(round((b - a) / st)); f2 = f if tb_ == 1 else 1 - f; ev.append(round(float(dens[np.clip(i + np.round(f2 * L).astype(int), 0, N - 1), F].mean()), 2))
            tp = [round(float(Tt(a) + R.get('ct', .45)), 2) for a, t in C]; po = []
            for a, t in C:
                i = int(round((a - s0) / st)); w = dens[max(0, i - 2):i + 3, 8:30].max(0); po.append(round(float(w.mean()), 2))
            # top edge at the upper nodes (upper values within 1.5 m), share of the top chord that is seen between two of them, cross struts
            up = [(a, h2) for (a, t), h2 in zip(C, tp) if t]; hn = [round(float(np.nanpercentile(top[np.abs(tb - a) < 1.6], 75)), 2) if (np.abs(tb - a) < 1.6).any() and np.isfinite(top[np.abs(tb - a) < 1.6]).any() else None for a, _ in up]; cov = []; seen = []; strut = []
            for (a, _), (b, _) in zip(up, up[1:]): m = (tb > a + 1.2) & (tb < b - 1.2); ha, hb = hn[[q[0] for q in up].index(a)], hn[[q[0] for q in up].index(b)]; lim = min(v for v in (ha, hb, 99) if v is not None) - .8; cov.append(round(float(np.mean([(g2 > lim) if np.isfinite(g2) else False for g2 in top[m]])), 2) if m.any() else 0.)
            for a, _ in up: m2 = (np.abs(P[:, 0] - a - (P[:, 1] - o) * 0) < .5) & (P[:, 1] > np.polyval(kk[0], P[:, 0]) + 1) & (P[:, 1] < np.polyval(kk[1], P[:, 0]) - 1) & (P[:, 2] - yr(P[:, 0]) > Tt(a) - 1.2); strut.append(round(float(len(np.unique(np.round(P[m2, 1] / .5))) / max(1, (2 * hw - 2) / .5)), 2))
            info.append({'nodes': C, 'ev': ev, 'h': tp, 'post': po, 'hn': hn, 'cov': cov, 'strut': strut})
        out.append({'o': [round(float(v), 9) for v in kk[r]], 'score': total, 'chains': info})
        if plot is not None: plot.append((s, yl, lines, tb, tf, grid, dens, Bb))
    res['ribs'] = out; res['rail'] = [[round(float(a), 1), round(float(yr(a)), 2)] for a in np.arange(s0, s1 + 1, 10.)]; return res
if __name__ == '__main__':
    A = [a for a in sys.argv[1:] if a != '--plot']; pf = sys.argv[sys.argv.index('--plot') + 1] if '--plot' in sys.argv else None
    if pf: A.remove(pf); import matplotlib; matplotlib.use('Agg'); import matplotlib.pyplot as plt
    rows = json.load(open(A[0])); out = json.load(open(A[1])) if os.path.exists(A[1]) else {}
    for R in rows:
        if len(A) > 2 and R['key'] not in A[2:]: continue
        pl = [] if pf else None; r = read(R, pl)
        if r is None: continue
        out[R['key']] = r; json.dump(out, open(A[1], 'w'))
        for i, q in enumerate(r['ribs']): print(R['key'], 'LR'[i], 'o', q['o'], '; '.join(' '.join(('' if t else '_') + '%.1f' % a for a, t in c['nodes']) for c in q['chains']))
        if pf:
            n = max(1, math.ceil((R['s'][1] - R['s'][0]) / 170)); w = (R['s'][1] - R['s'][0]) / n; fig, ax = plt.subplots(2 * n, 1, figsize=(34, 5.2 * n), squeeze=False)
            for i in range(n):
                a, b = R['s'][0] + i * w, R['s'][0] + (i + 1) * w
                for j, (s, yl, lines, tb, tf, grid, dens, Bb) in enumerate(pl):
                    X = ax[2 * i + j][0]; g = (s >= a) & (s <= b) & (yl > -2) & (yl < 20); X.scatter(s[g], yl[g], s=2, c='#333333'); X.plot(tb, tf, c='#1f77b4', lw=.7)
                    for C, inf in zip(lines, r['ribs'][j]['chains']): X.plot([q[0] for q in C], [(h if q[1] else Bb) for q, h in zip(C, inf['h'])], c='r', lw=1.1, alpha=.8)
                    X.set_xlim(a, b); X.set_ylim(-2, max(9, np.nanmax(tf) + 1)); X.set_xticks(np.arange(math.ceil(a / 5) * 5, b, 5)); X.grid(alpha=.4); X.set_title('%s rib %s' % (R['key'], 'LR'[j]), fontsize=8)
            plt.tight_layout(); plt.savefig(os.path.join(pf, 'tr_' + R['key'] + '.png'), dpi=45); plt.close(fig)
