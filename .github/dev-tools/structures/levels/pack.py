# step 12: the files of the game.  work/lines3.pkl, work/areas.pkl -> out/data/levels/*.bin, index.json (format: notes.md)
#   ways with the same attributes are joined to long lines, points thinned (0.2 m), heights as knots of a monotone cubic (rails, expressways 0.03 m, roads 0.04, footways 0.05, stairs 0.08),
#   deck edges, walls and cross slope as knots with straight lines between them (0.25 m, 0.2 m, 0.7 %), cut to the map tiles (+ 36 m)
import sys; sys.path.insert(0, __file__.rsplit('/', 1)[0])
from common import *
import pickle, gzip, shutil, collections
t0 = time.time(); OUT = pickle.load(open(WK + 'lines3.pkl', 'rb')); DST = ME + 'out/data/levels/'; MARGIN = 36.0; TOLXZ = .2; TOLY = (.03, .04, .05, .08, .03); ONLY = None
AREAS = pickle.load(open(WK + 'areas.pkl', 'rb')) if os.path.exists(WK + 'areas.pkl') else []
print('lines', len(OUT), 'areas', len(AREAS), '%.0f s' % (time.time() - t0), flush=True)
# ---- joining: same attributes, same node, same height, going on straight
COL = ('x', 'z', 'y', 'k', 'sc', 'cf', 'l', 'r', 'wl', 'wr', 'hl', 'hr', 'cs', 'v'); n = len(OUT); key = [(o['g'], o['c'], o['br'], o['lay'], o['ow'], o['ramp']) for o in OUT]
for o in OUT:
    m = len(o['x'])
    for c in COL:
        if c not in o: o[c] = np.full(m, -1) if c == 'v' else np.zeros(m, np.uint8) if c in ('hl', 'hr') else np.full(m, np.nan, np.float32)
# ---- roads: a long raised stretch without the name of a bridge is a viaduct
par = {}
def root(a):
    while par.setdefault(a, a) != a: par[a] = par[par[a]]; a = par[a]
    return a
rl = [(i, o) for i, o in enumerate(OUT) if o['g'] == 1 and (o['k'] == 2).any()]
for i, o in rl:
    for e in (0, -1):
        if o['k'][0 if e == 0 else max(0, len(o['k']) - 2)] == 2: par[root(('l', i))] = root(('n', int(o['v'][e])))
ln = collections.Counter(); br_ = set()
for i, o in rl: q = root(('l', i)); ln[q] += float(np.diff(o['s'])[o['k'][:-1] == 2].sum()); nm = o['nm'] or ''; (nm.endswith('橋') or '橋(' in nm or '大橋' in nm) and br_.add(q)
nv_ = 0
for i, o in rl:
    q = root(('l', i))
    if ln[q] >= 250 and q not in br_: o['k'] = np.where(o['k'] == 2, 1, o['k']).astype(np.uint8); nv_ += 1
print('road viaducts: lines', nv_, 'of', len(rl))
ends = collections.defaultdict(list)
for i, o in enumerate(OUT):
    if o['g'] in (0, 4): a, b = (o['ch'], int(o['i'][0])), (o['ch'], int(o['i'][-1]))
    else: a, b = int(o['v'][0]), int(o['v'][-1])
    ends[a].append((i, 0)); ends[b].append((i, 1))
def tan(o, e): x, z = o['x'], o['z']; j = min(3, len(x) - 1); a, b = (0, j) if e == 0 else (-1, -1 - j); d = np.array([x[b] - x[a], z[b] - z[a]]); return d / max(1e-6, np.hypot(*d))   # away from the end, into the line
nxt = {}
for v, l in ends.items():
    if len(l) < 2: continue
    c = []
    for p in range(len(l)):
        for q in range(p + 1, len(l)):
            (i, e), (j, f) = l[p], l[q]
            if i == j or key[i] != key[j]: continue
            if key[i][4] and e == f: continue            # one-way lines join head to tail
            if key[i][0] in (0, 4) and e == f: continue
            ya, yb = OUT[i]['y'][0 if e == 0 else -1], OUT[j]['y'][0 if f == 0 else -1]
            if (ya == ya) != (yb == yb) or (ya == ya and abs(ya - yb) > .06): continue
            d = float(tan(OUT[i], e) @ tan(OUT[j], f)); c.append((d, (i, e), (j, f)))
    c.sort(key=lambda t: t[0]); used = set()
    for d, a, b in c:
        if d > -.35 or a in used or b in used: continue
        used |= {a, b}; nxt[a] = b; nxt[b] = a
def flip(o):   # the same line from its other end; what belongs to the piece after a point moves by one
    r = {c: o[c][::-1] for c in COL}; r['l'], r['r'] = r['r'], r['l']; r['wl'], r['wr'] = r['wr'], r['wl']; r['hl'], r['hr'] = r['hr'], r['hl']; r['cs'] = -r['cs']
    for c in ('k', 'sc', 'cf'): v = o[c]; r[c] = np.r_[v[:-1][::-1], v[0]]
    return r
done = np.zeros(n, bool); L = []
for i in range(n):
    if done[i]: continue
    p, e = i, 0; seen = {i}   # back to the beginning of the string
    while (p, e) in nxt:
        q, f = nxt[(p, e)]
        if q in seen: break
        seen.add(q); p, e = q, 1 - f
    parts = []; ids = []; mo = []; off = 0.
    while not done[p]:
        done[p] = True; o = OUT[p]; a = {c: o[c] for c in COL} if e == 0 else flip(o); parts.append(a); ids.append((o['id'], len(a['x']))); Lp = float(np.hypot(np.diff(o['x']), np.diff(o['z'])).sum()); mo += [(off + (s_ if e == 0 else Lp - s_), fl, tp) for s_, fl, tp in o.get('mouth', [])]; off += Lp; q = nxt.get((p, 1 - e))
        if q is None: break
        p, e = q
    M = {c: np.concatenate([a[c][:-1] if t + 1 < len(parts) else a[c] for t, a in enumerate(parts)]) for c in COL}
    # the kind belongs to the piece that follows a point: at a joint that of the next line
    M['key'] = key[i]; M['ids'] = ids; M['mo'] = mo; L.append(M)
print('joined to', len(L), '%.0f s' % (time.time() - t0), flush=True)
# ---- points: thinned, rounded to 0.1 m
def thin(X, Z, tol):
    n = len(X); keep = np.zeros(n, bool); keep[0] = keep[-1] = True; stack = [(0, n - 1)]; P = np.column_stack([X, Z])
    while stack:
        a, b = stack.pop()
        if b - a < 2: continue
        d = P[b] - P[a]; l2 = d @ d; r = P[a + 1:b] - P[a]; u = np.clip(r @ d / l2, 0, 1) if l2 > 0 else np.zeros(len(r)); m = np.hypot(*(r - u[:, None] * d).T); i = int(np.argmax(m))
        if m[i] > tol: i += a + 1; keep[i] = True; stack += [(a, i), (i, b)]
    return np.nonzero(keep)[0]
def slopes(S, Y):   # tangents of the monotone cubic (Fritsch - Butland), the same formula as in the reader
    n = len(S)
    if n == 1: return np.zeros(1)
    h = np.diff(S); d = np.diff(Y) / h
    if n == 2: return np.array([d[0], d[0]])
    m = np.zeros(n); a, b = d[:-1], d[1:]; w1 = 2 * h[1:] + h[:-1]; w2 = h[1:] + 2 * h[:-1]; k = a * b > 0
    with np.errstate(divide='ignore', invalid='ignore'): m[1:-1] = np.where(k, (w1 + w2) / (w1 / np.where(k, a, 1) + w2 / np.where(k, b, 1)), 0)
    def edge(h0, h1, d0, d1):
        v = ((2 * h0 + h1) * d0 - h0 * d1) / (h0 + h1)
        if v * d0 <= 0: return 0.
        return 3 * d0 if d0 * d1 <= 0 and abs(v) > 3 * abs(d0) else v
    m[0] = edge(h[0], h[1], d[0], d[1]); m[-1] = edge(h[-1], h[-2], d[-1], d[-2]); return m
def cubic(S, Y, q):
    if len(S) == 1: return np.full(len(q), Y[0])
    m = slopes(S, Y); i = np.clip(np.searchsorted(S, q, side='right') - 1, 0, len(S) - 2); h = S[i + 1] - S[i]; t = np.clip((q - S[i]) / h, 0, 1); t2 = t * t; t3 = t2 * t; return (2 * t3 - 3 * t2 + 1) * Y[i] + (t3 - 2 * t2 + t) * h * m[i] + (3 * t2 - 2 * t3) * Y[i + 1] + (t3 - t2) * h * m[i + 1]
QS = .25; QY = .02
def knots(S, Y, tol):
    """S, Y samples -> knots on multiples of QS / QY that bring the cubic within tol of every sample"""
    n = len(S); use = [0, n - 1] if S[-1] > S[0] else [0]
    if n > 2: a = Y[0] + (Y[-1] - Y[0]) * (S - S[0]) / max(S[-1] - S[0], 1e-9); e = np.abs(Y - a); 
    while True:
        s = np.round(S[use] / QS) * QS; k = np.r_[True, np.diff(s) > 0]; s = s[k]; y = np.round(Y[np.array(use)[k]] / QY) * QY
        if n <= 2: return s, y
        e = np.abs(cubic(s, y, S) - Y); e[use] = 0; i = int(np.argmax(e))
        if e[i] <= tol: return s, y
        # all local maxima above the limit at once, one per gap
        add = []; u = sorted(use)
        for a, b in zip(u[:-1], u[1:]):
            if b - a < 2: continue
            j = a + 1 + int(np.argmax(e[a + 1:b]))
            if e[j] > tol: add.append(j)
        if not add: return s, y
        use = sorted(set(use) | set(add))
def smooth(S, v, w):   # running median over +- w metres
    n = len(S); a = np.searchsorted(S, S - w); b = np.searchsorted(S, S + w, side='right'); o = np.full(n, np.nan)
    for i in range(n):
        q = v[a[i]:b[i]]; q = q[q == q]
        if len(q): o[i] = np.median(q)
    return np.where(np.isfinite(v), o, np.nan)
def short(S, m, mn):   # runs of a mask (list of values) shorter than mn metres take the value before them
    m = m.copy(); e = np.r_[0, np.nonzero(m[1:] != m[:-1])[0] + 1, len(m)]
    for a, b in zip(e[:-1], e[1:]):
        if S[min(b, len(S) - 1)] - S[a] < mn and (a > 0 or b < len(m)): m[a:b] = m[a - 1] if a > 0 else m[b]
    return m
def pwl(S, V, tol):   # places that a drawing with straight lines needs (Douglas - Peucker, vertical)
    n = len(S); keep = {0, n - 1}; st = [(0, n - 1)]
    while st:
        a, b = st.pop()
        if b - a < 2: continue
        t = (S[a + 1:b] - S[a]) / max(S[b] - S[a], 1e-9); e = np.abs(V[a + 1:b] - V[a] - t[:, None] * (V[b] - V[a])).max(1); i = int(np.argmax(e))
        if e[i] > tol: i += a + 1; keep.add(i); st += [(a, i), (i, b)]
    return sorted(keep)
QE = .5
def strips(so, k, a, b, fa, fb, tol, w, mn):
    """sections of a pair of values (left, right) -> [(flags, [(s, a, b) ...])]: s in half metres, values in 0.1 m; flags bit 0 / 1: left / right known, bit 2 / 3: the deck goes on to a neighbour"""
    out = []; up = np.isin(k, (1, 2, 3, 8, 9)); p, q = runs(up)
    for u, v in zip(p, q):
        v = min(v + 1, len(so))     # the last point ends the last piece
        if v - u < 2 or so[v - 1] - so[u] < 1: continue
        S = so[u:v]; A, B_ = a[u:v].astype(float), b[u:v].astype(float)
        A[~up[u:v]] = np.nan; B_[~up[u:v]] = np.nan     # that point itself carries no value
        for V in (A, B_):
            f = np.isfinite(V)
            if f.any() and not f.all(): i = np.nonzero(f)[0]; d = np.abs(S - S[i[np.clip(np.searchsorted(i, np.arange(len(S))), 0, len(i) - 1)]]); d2 = np.abs(S - S[i[np.clip(np.searchsorted(i, np.arange(len(S)), side='right') - 1, 0, len(i) - 1)]]); m = ~f & (np.minimum(d, d2) < 7); V[m] = np.interp(S[m], S[i], V[i])
        F = np.isfinite(A) * 1 + np.isfinite(B_) * 2 + ((fa[u:v] > 0) * 4 + (fb[u:v] > 0) * 8 if fa is not None else 0); F = short(S, F.astype(int), mn); F = np.where(np.isfinite(A), F, F & ~5); F = np.where(np.isfinite(B_), F, F & ~10); e = np.r_[0, np.nonzero(F[1:] != F[:-1])[0] + 1, len(S)]
        for c, d in zip(e[:-1], e[1:]):
            f = int(F[c]); d = min(d + 1, len(S)) if d < len(S) else d
            if not f & 3 or S[d - 1] - S[c] < 1: continue
            i = np.arange(c, d); X = np.zeros((len(i), 2))
            for j, V in ((0, A), (1, B_)):
                if f >> j & 1: z = V[i].copy(); z[-1] = z[-2] if len(z) > 1 and d > c + 1 and F[i[-1]] != f else z[-1]; m = np.isfinite(z); z = np.interp(S[i], S[i][m], z[m]) if m.any() else z; X[:, j] = smooth(S[i], z, w)
            K_ = pwl(S[i], X, tol); out.append((f, [(int(round(S[i[t]] / QE)), int(round(X[t, 0] * 10)), int(round(X[t, 1] * 10))) for t in K_]))
    return out
for M in L:
    g = M['key'][0]; i = thin(M['x'], M['z'], TOLXZ); X = np.round(M['x'][i] * 10).astype(np.int64); Z = np.round(M['z'][i] * 10).astype(np.int64); k = np.r_[True, (np.diff(X) != 0) | (np.diff(Z) != 0)]
    if k.sum() < 2: M['X'] = None; continue
    i = i[k]; X = X[k]; Z = Z[k]; c0 = np.r_[0, np.cumsum(np.hypot(np.diff(M['x']), np.diff(M['z'])))]; S = np.r_[0, np.cumsum(np.hypot(np.diff(X), np.diff(Z)) / 10)]; i[0] = 0; i[-1] = len(c0) - 1; so = np.interp(c0, c0[i], S) if (np.diff(c0[i]) > 0).all() else c0 * S[-1] / max(c0[-1], 1e-9)
    M['X'], M['Z'], M['S'] = X, Z, S; y = M['y']; ok = np.isfinite(y); M['H'] = []
    for a, b in zip(*runs(ok)):
        if b - a >= 1: M['H'].append(knots(so[a:b], y[a:b].astype(float), TOLY[g]))
    sc = np.where(M['sc'] > 0, M['sc'].astype(int) - 1, 3); base = M['k'].astype(int)     # short changes of the source are not kept (8 m)
    e = np.r_[0, np.nonzero((sc[1:] != sc[:-1]) | (base[1:] != base[:-1]))[0] + 1, len(sc)].tolist(); j = 0
    while len(e) > 2 and j < len(e) - 1:
        u, v = e[j], e[j + 1]
        if so[min(v, len(so) - 1)] - so[u] < 8:
            if j > 0 and base[u] == base[u - 1]: sc[u:v] = sc[u - 1]; e.pop(j); j = max(0, j - 1); continue
            if v < len(sc) and base[v] == base[u]: sc[u:v] = sc[v]; e.pop(j + 1); continue
        j += 1
    kb = base | sc << 4; q = np.r_[0, np.nonzero(kb[1:] != kb[:-1])[0] + 1, len(kb)]; cfm = np.concatenate([np.full(v - u, np.median(M['cf'][u:v])) for u, v in zip(q[:-1], q[1:])]); M = M
    kk = kb | np.clip(np.digitize(cfm, [.4, .65, .86]), 0, 3) << 6; ch = np.nonzero(kk[1:] != kk[:-1])[0] + 1; M['R'] = list(zip([0] + ch.tolist(), kk[np.r_[0, ch]].tolist())); M['Rs'] = [float(so[a]) for a, _ in M['R']]; M['so'] = so; M['mo'] = sorted((float(np.interp(s_, c0, so)), fl, tp) for s_, fl, tp in M['mo'])
    w = 9. if g in (0, 4) else 5.; M['E'] = strips(so, M['k'], np.clip(M['l'], .3, 30), np.clip(M['r'], .3, 30), M['hl'], M['hr'], .25, w, 6.); W1 = np.where(M['hl'] > 0, np.nan, np.clip(M['wl'], 0, 12)); W2 = np.where(M['hr'] > 0, np.nan, np.clip(M['wr'], 0, 12)); M['W'] = strips(so, M['k'], W1, W2, None, None, .22, w, 6.); M['C'] = []
    if g == 4:
        c_ = smooth(so, M['cs'].astype(float), 12.); m = np.isfinite(c_) & (M['k'] != 7); p, q = runs(m)
        for u, v in zip(p, q):
            if v - u < 3 or so[v - 1] - so[u] < 6 or np.abs(c_[u:v]).max() < 1: continue
            M['C'].append([(int(round(so[u + t] / QE)), int(round(c_[u + t] * 4))) for t in pwl(so[u:v], c_[u:v, None], .7)])
L = [M for M in L if M['X'] is not None]; print('thinned', sum(len(M['X']) for M in L), 'points', sum(len(h[0]) for M in L for h in M['H']), 'height knots', sum(len(M['R']) for M in L), 'stretches', sum(len(e[1]) for M in L for e in M['E']), 'edge knots', sum(len(e[1]) for M in L for e in M['W']), 'wall knots', sum(len(e) for M in L for e in M['C']), 'cross slope knots', '%.0f s' % (time.time() - t0), flush=True)
pickle.dump(L, open(WK + 'joined.pkl', 'wb'), 4)

# ---- cutting to the map tiles
BOX = {t: tile_box(*t) for t in TILES}; PER = {t: [] for t in TILES}
for li, M in enumerate(L):
    X = M['X'] / 10; Z = M['Z'] / 10; q = 80 / 2000; fx0, fy0 = tile_of(X.min(), Z.min()); fx1, fy1 = tile_of(X.max(), Z.max()); n = len(X)
    for tx in range(int(fx0 - q), int(fx1 + q) + 1):
        for ty in range(int(fy0 - q), int(fy1 + q) + 1):
            if (tx, ty) not in TSET: continue
            x0, z0, x1, z1 = BOX[(tx, ty)]; x0 -= MARGIN; z0 -= MARGIN; x1 += MARGIN; z1 += MARGIN
            # segments that touch the box (Liang - Barsky)
            ax, az = X[:-1], Z[:-1]; dx, dz = np.diff(X), np.diff(Z); t0_ = np.zeros(n - 1); t1_ = np.ones(n - 1); ok = np.ones(n - 1, bool)
            for p, r in ((-dx, ax - x0), (dx, x1 - ax), (-dz, az - z0), (dz, z1 - az)):
                with np.errstate(divide='ignore', invalid='ignore'): u = r / p
                ok &= ~((p == 0) & (r < 0)); t0_ = np.where(p < 0, np.maximum(t0_, u), t0_); t1_ = np.where(p > 0, np.minimum(t1_, u), t1_)
            ok &= t0_ <= t1_
            for a, b in zip(*runs(ok)): PER[(tx, ty)].append((li, a, b))   # points a .. b
print('cut to tiles: parts', sum(len(v) for v in PER.values()), '%.0f s' % (time.time() - t0), flush=True)
# ---- one tile
class St:
    def __init__(s): s.b = bytearray()
    def u(s, v):
        v = int(v); assert v >= 0
        while v > 127: s.b.append(v & 127 | 128); v >>= 7
        s.b.append(v)
    def z(s, v): v = int(v); s.u(v * 2 if v >= 0 else -v * 2 - 1)
NS = 9
def cutsec(K_, a, b):   # the knots a stretch a .. b (half metres) needs, with one more on each side
    i = max(0, int(np.searchsorted([k[0] for k in K_], a, side='right')) - 1); j = min(len(K_), int(np.searchsorted([k[0] for k in K_], b, side='left')) + 1); return K_[i:j]
def part(t, li, a, b):
    """what a tile needs of line li, points a..b"""
    M = L[li]; S0 = M['S'][a]; S1 = M['S'][b]; H = []
    for s, y in M['H']:
        if s[-1] < S0 - .3 or s[0] > S1 + .3: continue
        i = max(0, int(np.searchsorted(s, S0, side='right')) - 1 - 2); j = min(len(s), int(np.searchsorted(s, S1, side='left')) + 1 + 2); H.append((s[i:j] - S0, y[i:j], i == 0, j == len(s)))
    R = []; q = M['Rs'] + [M['S'][-1]]
    for i, (_, v) in enumerate(M['R']):
        u, w = max(q[i], S0), min(q[i + 1], S1)
        if w - u > .05 or (not R and i + 1 == len(M['R'])): R.append((v, w - S0))
    a2, b2 = S0 / QE, S1 / QE; q = lambda K_: K_[-1][0] >= a2 and K_[0][0] <= b2; X = [[(f, cutsec(K_, a2, b2)) for f, K_ in M[c] if q(K_)] for c in ('E', 'W')] + [[(0, cutsec(K_, a2, b2)) for K_ in M['C'] if q(K_)]]
    X = [[(f, [(max(0, min(int(round(b2 - a2)) + 0, k[0] - int(round(a2)))) if 0 else k[0] - int(round(a2)),) + tuple(k[1:]) for k in K_]) for f, K_ in x if len(K_) > 1] for x in X]
    return M, S0, S1, H, R, X
# ---- decks: surface = plane + residuals on a grid of 8, 16 or 32 m
AT = {}
for r_ in AREAS: AT.setdefault(tuple(r_['t']), []).append(r_)
SUBS = {'pedestrian': 42, 'footway': 40, 'path': 41, 'steps': 48, 'cycleway': 43, 'platform': 46}
def fitarea(r):
    x, z, y = r['x'], r['z'], r['y']; x0, z0 = float(np.floor(x.min())), float(np.floor(z.min())); u, v = x - x0, z - z0; A = np.column_stack([np.ones(len(u)), u, v]); rg = 1e-3 * np.eye(3); rg[0, 0] = 0; m = np.median(y); c = np.linalg.solve(A.T @ A + rg * len(u), A.T @ (y - m)); c[0] += m
    c = np.array([round(c[0] / QY) * QY, round(c[1] * 1000) / 1000, round(c[2] * 1000) / 1000]); e = y - A @ c; best = (0, None)
    if np.percentile(np.abs(e), 95) > .08:
        for g in (32, 16, 8):
            nx, nz = int(u.max() // g) + 2, int(v.max() // g) + 2
            if nx * nz > 1500: break
            i, j = (u // g).astype(int), (v // g).astype(int); fx, fz = u / g - i, v / g - j; n = len(u); R_ = np.r_[np.arange(n), np.arange(n), np.arange(n), np.arange(n)]; C_ = np.r_[j * nx + i, j * nx + i + 1, (j + 1) * nx + i, (j + 1) * nx + i + 1]; V_ = np.r_[(1 - fx) * (1 - fz), fx * (1 - fz), (1 - fx) * fz, fx * fz]
            import scipy.sparse as sp, scipy.sparse.linalg as sla
            B = sp.csr_matrix((V_, (R_, C_)), shape=(n, nx * nz)); q = []; w = []
            for a in range(nz):
                for b in range(nx):
                    k = a * nx + b
                    if b + 1 < nx: q.append((k, k + 1))
                    if a + 1 < nz: q.append((k, k + nx))
            q = np.array(q); D = sp.csr_matrix((np.r_[np.ones(len(q)), -np.ones(len(q))], (np.r_[np.arange(len(q))] * 1 if 0 else np.r_[np.arange(len(q)), np.arange(len(q))], np.r_[q[:, 0], q[:, 1]])), shape=(len(q), nx * nz)); f = sla.spsolve((B.T @ B + .02 * D.T @ D + 1e-6 * sp.eye(nx * nz)).tocsc(), B.T @ e); f = np.round(f / QY).astype(int); er = np.abs(B @ (f * QY) - e); best = (g, f.reshape(nz, nx), float(np.percentile(er, 95)))
            if best[2] < .08: break
    r['box'] = (x0, z0, float(np.ceil(x.max())), float(np.ceil(z.max()))); r['fit'] = (c, best[0], best[1]); r['err'] = best[2] if best[0] else float(np.percentile(np.abs(e), 95))
for r_ in AREAS: fitarea(r_)
if AREAS: print('decks', len(AREAS), 'error of the fitted surface p50 %.2f p95 %.2f max %.2f' % tuple(np.percentile([r_['err'] for r_ in AREAS], [50, 95, 100])), 'grids', collections.Counter(r_['fit'][1] for r_ in AREAS))
def putarea(r, ox, oz, hd, np_, xy, ky, rs_):
    c, g, f = r['fit']; b = r['bb']; hd.b += bytes([SUBS.get(r['sub'], 42), {0: 0, 32: 1, 16: 2, 8: 3}[g] | r['br'] << 2, r['lay'] + 16]); rs_.b.append(int(r['k']) | int(r['sc']) << 4 | int(np.clip(np.digitize(r['cf'], [.4, .65, .86]), 0, 3)) << 6)
    for v in (b[0] * 10 - ox, b[1] * 10 - oz): xy.z(int(round(v)))
    for v in (b[2] - b[0], b[3] - b[1]): xy.u(int(round(v * 10)))
    np_.u(int(round(r['a']))); xy.z(int(round(r['box'][0] * 10)) - int(round(b[0] * 10))); xy.z(int(round(r['box'][1] * 10)) - int(round(b[1] * 10))); ky.z(int(round(c[0] / QY))); ky.z(int(round(c[1] * 1000))); ky.z(int(round(c[2] * 1000)))
    if g:
        np_.u(f.shape[1]); np_.u(f.shape[0]); last = 0
        for v in f.ravel().tolist(): ky.z(v - last); last = v
def tile(t):
    s = [St() for _ in range(NS)]; hd, np_, xy, ks, ky, rs_, eg, xt, ar = s; x0, z0, _, _ = BOX[t]; ox, oz = int(round(x0 * 10)), int(round(z0 * 10)); P = PER[t]; P = sorted(P, key=lambda p: (L[p[0]]['key'][0], L[p[0]]['key'][1], int(L[p[0]]['X'][p[1]] // 2500), int(L[p[0]]['Z'][p[1]]))); np_.u(len(P)); px = pz = 0; py = 0
    for li, a, b in P:
        M, S0, S1, H, R, XS = part(t, li, a, b); g, c, br, lay, ow, ramp = M['key']; E = XS[0] or XS[1] or XS[2]; mo = [m for m in M['mo'] if S0 - .1 <= m[0] <= S1 + .1]; hd.b += bytes([c, br | (ow & 3) << 2 | ramp << 4 | (1 if H else 0) << 5 | (1 if E else 0) << 6 | (1 if mo else 0) << 7, lay + 16]); X = M['X'][a:b + 1] - ox; Z = M['Z'][a:b + 1] - oz; np_.u(len(X)); xy.z(X[0] - px); xy.z(Z[0] - pz)
        for i in range(1, len(X)): xy.z(X[i] - X[i - 1]); xy.z(Z[i] - Z[i - 1])
        px, pz = X[0], Z[0]
        if H:
            np_.u(len(H)); lk = 0
            for s_, y_, h0, h1 in H:
                np_.u(len(s_)); k = np.round(s_ / QS).astype(int)
                for i in range(1, len(k)):
                    if k[i] <= k[i - 1]: k[i] = k[i - 1] + 1
                v = np.round(y_ / QY).astype(int); ks.z(k[0] - lk); ky.z(v[0] - py)
                for i in range(1, len(k)): ks.u(k[i] - k[i - 1]); ky.z(v[i] - v[i - 1])
                lk = k[-1]; py = v[0]
        np_.u(len(R)); lr = 0
        for v, w in R: rs_.b.append(v)
        for v, w in R[:-1]: w = int(round(w * 10)); eg.u(w - lr); lr = w
        if E:
            for q, x in enumerate(XS):
                np_.u(len(x)); ls = 0; lv = [0, 0]
                for f, K_ in x:
                    if q < 2: rs_.b.append(f)
                    np_.u(len(K_)); xt.z(K_[0][0] - ls)
                    for i, k in enumerate(K_):
                        if i: xt.u(max(0, k[0] - ls))
                        ls = k[0]
                        for j, val in enumerate(k[1:]):
                            if q == 2 or f >> j & 1: ar.z(val - lv[j]); lv[j] = val
        if mo:      # tunnel mouths: place, floor, top of the wall above it
            np_.u(len(mo)); ls = 0
            for s_, fl, tp in mo: w = int(round((s_ - S0) * 10)); xt.z(w - ls); ls = w; ar.z(int(round(fl * 10))); ar.u(max(0, int(round((tp - fl) * 10))))
    np_.u(len(AT.get(t, [])))     # decks
    for r in AT.get(t, []): putarea(r, ox, oz, hd, np_, xy, ky, rs_)
    body = bytearray(); 
    for q in s: n = St(); n.u(len(q.b)); body += n.b
    for q in s: body += q.b
    return bytes(body), [len(q.b) for q in s]
if __name__ == '__main__':
    import struct
    raw = lambda l: b'TWLV' + bytes([1, len(l)]) + b''.join(struct.pack('<HHI', t[0], t[1], len(TB[t])) for t in l) + b''.join(TB[t] for t in l)
    pack = lambda l: gzip.compress(raw(l), 9, mtime=0)
    try:      # zopfli finds the same content in 4 to 7 % fewer bytes (pip install --target work/pylib zopfli); plain gzip does as well
        sys.path.insert(0, WK + 'pylib'); from zopfli import gzip as zg; final = lambda l: zg.compress(raw(l), numiterations=15)
    except ImportError: final = pack; print('without zopfli')
    if 'fast' in sys.argv: final = pack      # pack.py fast: three minutes quicker, for trials
    TB = {}; tot = np.zeros(NS); size = {}
    for t in TILES: b, q = tile(t); TB[t] = b; tot += q; size[t] = len(pack([t]))
    v = np.array(sorted(size.values())); print('bytes per stream', tot.astype(int).tolist(), 'gzip per tile: median %d p90 %d max %d sum %d' % (np.median(v), v[int(.9 * len(v))], v[-1], v.sum()), 'largest', max(size, key=size.get), '%.0f s' % (time.time() - t0)); pickle.dump((TB, size), open(WK + 'blocks.pkl', 'wb'), 4)
    # files: a tile of 5 KB and more has its own, smaller ones share a file with their neighbours (zoom 13, or 12 where that is still small); tiles with nothing in them have none
    F = {}; rest = [t for t in TILES if len(TB[t]) > NS + 4]
    for t in [t for t in rest if size[t] >= 5000]: F['14_%d_%d' % t] = [t]
    small = [t for t in rest if size[t] < 5000]; g13 = {}
    for t in small: g13.setdefault((t[0] >> 1, t[1] >> 1), []).append(t)
    g12 = {}
    for k, l in g13.items():
        if sum(size[t] for t in l) >= 6000: F['13_%d_%d' % k] = l
        else: g12.setdefault((k[0] >> 1, k[1] >> 1), []).extend(l)
    for k, l in g12.items(): F['12_%d_%d' % k] = l
    shutil.rmtree(DST, ignore_errors=True); os.makedirs(DST); sz = []
    for n, l in F.items(): b = final(sorted(l)); open(DST + n + '.bin', 'wb').write(b); sz.append(len(b))
    json.dump(dict(format=1, files=sorted(F), credit='Heights: Tokyo Digital Twin laser scan (Tokyo Metropolitan Government, CC BY 4.0), PLATEAU (MLIT, CC BY 4.0), elevation tiles (GSI). Lines: OpenStreetMap contributors (ODbL)'), open(DST + 'index.json', 'w'), separators=(',', ':'))
    print('files', len(F) + 1, 'bytes', sum(sz), 'median', int(np.median(sz)), 'largest', max(sz), 'tiles without data', len(TILES) - len(rest), '%.0f s' % (time.time() - t0))
