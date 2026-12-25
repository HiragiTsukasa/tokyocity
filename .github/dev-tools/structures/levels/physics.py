# test 2: is the shipped level model possible?  work/joined.pkl (the lines as they are written to the files) -> work/physics.ndjson (every place that breaks a rule) and a summary
#   gradients over 10 m, kinks (change of the gradient within 8 m), steps at joints, headroom and order of crossing lines
import sys; sys.path.insert(0, __file__.rsplit('/', 1)[0])
from common import *
import pickle, collections, wards
from shapely import STRtree, linestrings
import importlib.util
t0 = time.time(); L_ = pickle.load(open(WK + 'joined.pkl', 'rb')); G = wards.load()
def slopes(S, Y):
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
def cubic(S, Y, m, q):
    if len(S) == 1: return np.full(len(q), Y[0])
    i = np.clip(np.searchsorted(S, q, side='right') - 1, 0, len(S) - 2); h = S[i + 1] - S[i]; t = np.clip((q - S[i]) / h, 0, 1); t2 = t * t; t3 = t2 * t; return (2 * t3 - 3 * t2 + 1) * Y[i] + (t3 - 2 * t2 + t) * h * m[i] + (3 * t2 - 2 * t3) * Y[i + 1] + (t3 - t2) * h * m[i + 1]
for M in L_: M['T'] = [slopes(s, y) for s, y in M['H']]
def height(M, q):
    o = np.full(len(q), np.nan)
    for (s, y), m in zip(M['H'], M['T']): k = (q >= s[0] - .6) & (q <= s[-1] + .6); o[k] = cubic(s, y, m, q[k])
    return o
def kindat(M, q): i = np.clip(np.searchsorted(np.array(M['Rs']), q, side='right') - 1, 0, len(M['R']) - 1); r = np.array([v for _, v in M['R']]); return r[i]
LIM = {0: .042, 1: .042, 2: .065, 3: .065, 4: .07, 5: .62, 10: .06, 11: .09}; lim = lambda c: LIM.get(c, .17 if c in (29, 30, 31) else .125 if c < 40 else .9 if c == 48 else .33 if c in (41, 45) else .15); KL = lambda c: .012 if c < 5 else .035 if c in (10, 11) else .3 if c == 5 else .1 if c < 40 else 9
F = open(WK + 'physics.ndjson', 'w'); N = collections.Counter(); KM = collections.Counter(); tot = collections.Counter(); SEG = []; SM = []; SA = []
NM = ['ground', 'viaduct', 'bridge', 'ramp', 'embankment', 'cutting', 'underpass', 'tunnel', 'footbridge', 'deck', 'indoor']; GN = {0: 'rail', 1: 'road', 2: 'foot', 3: 'steps', 4: 'expressway'}
def put(test_, x, z, **a): F.write(json.dumps(dict(test=test_, x=round(float(x), 1), z=round(float(z), 1), **a), ensure_ascii=False) + '\n')
from shapely import contains_xy, prepare
prepare(G)
for mi, M in enumerate(L_):
    X, Z, S = M['X'] / 10., M['Z'] / 10., M['S']; g, c, br, lay, ow, ramp = M['key']; n = len(X); SEG.append(np.stack([np.column_stack([X[:-1], Z[:-1]]), np.column_stack([X[1:], Z[1:]])], 1)); SM.append(np.full(n - 1, mi)); SA.append(np.arange(n - 1))
    q = np.arange(0, S[-1] + 1e-6, 2.); y = height(M, q); x, z = np.interp(q, S, X), np.interp(q, S, Z); 
    if len(q) < 3: continue
    ins = contains_xy(G, x, z); tot[GN[g]] += 2e-3 * float((np.isfinite(y) & ins).sum()); k = kindat(M, q); b = min(5, len(q) - 1); sl = np.abs(y[b:] - y[:-b]) / (q[b:] - q[:-b]); bad = np.nan_to_num(sl) > lim(c); bad &= ins[:-b]
    for a, e in zip(*runs(bad)): i = a + int(np.argmax(sl[a:e])); N[GN[g], 'steep'] += 1; KM[GN[g], 'steep'] += (e - a) * 2e-3; put('steep', x[i], z[i], cls=int(c), id=M['ids'][0][0], grade=round(float(sl[i]), 3), m=int((e - a) * 2 + 8), y=[round(float(y[i]), 2), round(float(y[i + b]), 2)], kind=NM[int(k[i]) & 15], src=int(k[i]) >> 4 & 3)
    if g != 3 and len(q) > 5:
        s1 = (y[4:] - y[2:-2]) / 4; s0 = (y[2:-2] - y[:-4]) / 4; ks = np.abs(s1 - s0); bad = (np.nan_to_num(ks) > KL(c)) & ins[2:-2]
        for a, e in zip(*runs(bad)): i = a + int(np.argmax(ks[a:e])); N[GN[g], 'kink'] += 1; put('kink', x[i + 2], z[i + 2], cls=int(c), id=M['ids'][0][0], change=round(float(ks[i]), 3), kind=NM[int(k[i + 2]) & 15], src=int(k[i + 2]) >> 4 & 3)
print('km inside Tokyo', {k: round(v, 1) for k, v in tot.items()}, '%.0f s' % (time.time() - t0), flush=True)
# ---- steps at joints
E = pickle.load(open(WK + 'lines3.pkl', 'rb')); ends = collections.defaultdict(list)
for i, o in enumerate(E):
    if o['g'] in (0, 4): continue
    for e in (0, -1):
        if np.isfinite(o['y'][e]): ends[int(o['v'][e])].append((float(o['y'][e]), i, e))
    vv = o['v']
for v, l in ends.items():
    if v < 0 or len(l) < 2: continue
    h = [q[0] for q in l]; d = max(h) - min(h)
    if d > .3: i, e = l[int(np.argmax(h))][1:]; o = E[i]; X, Z = float(o['x'][e]), float(o['z'][e]); ok = bool(contains_xy(G, X, Z)); N['joints', 'step'] += ok; ok and put('step', X, Z, d=round(d, 2), ids=[E[q[1]]['id'] for q in l], y=[round(q[0], 2) for q in l])
# ---- crossings
P = np.concatenate(SEG); SM = np.concatenate(SM); SA = np.concatenate(SA); ls = linestrings(P); T = STRtree(ls); A, B = T.query(ls, predicate='crosses'); m = (A < B) & (SM[A] != SM[B]); A, B = A[m], B[m]; print('crossing pairs', len(A), '%.0f s' % (time.time() - t0), flush=True)
p, r = P[A, 0], P[A, 1] - P[A, 0]; q, s = P[B, 0], P[B, 1] - P[B, 0]; de = r[:, 0] * s[:, 1] - r[:, 1] * s[:, 0]; w = q - p; ta = (w[:, 0] * s[:, 1] - w[:, 1] * s[:, 0]) / np.where(de == 0, 1, de); tb = (w[:, 0] * r[:, 1] - w[:, 1] * r[:, 0]) / np.where(de == 0, 1, de); X = p[:, 0] + ta * r[:, 0]; Z = p[:, 1] + ta * r[:, 1]; ins = contains_xy(G, X, Z); lo = collections.Counter(); ex = []
# deck above what passes below = free height (4.5 m street, 5 m track, 2.5 m footway) + the depth of the structure
DEP = {'foot': .5, 'steps': .4, 'road': 1.0, 'expressway': 1.5, 'rail': 1.0}
need = lambda ga, c: (5.0 if c < 10 else 4.5 if c < 40 else 2.5) + DEP[ga]
MEAS = collections.defaultdict(list)
for a, b, u, v, x, z, i in zip(A, B, ta, tb, X, Z, ins):
    if not i: continue
    Ma, Mb = L_[SM[a]], L_[SM[b]]; sa = Ma['S'][SA[a]] + u * (Ma['S'][SA[a] + 1] - Ma['S'][SA[a]]); sb = Mb['S'][SA[b]] + v * (Mb['S'][SA[b] + 1] - Mb['S'][SA[b]]); ya, yb = height(Ma, np.array([sa]))[0], height(Mb, np.array([sb]))[0]
    if not (ya == ya and yb == yb): continue
    ka, kb = int(kindat(Ma, np.array([sa]))[0]), int(kindat(Mb, np.array([sb]))[0]); la, lb = Ma['key'][3], Mb['key'][3]
    if ya < yb: Ma, Mb, ya, yb, ka, kb, la, lb = Mb, Ma, yb, ya, kb, ka, lb, la
    ca, cb = Ma['key'][1], Mb['key'][1]; d = ya - yb; ga, gb = GN[Ma['key'][0]], GN[Mb['key'][0]]; N['crossings', 'all'] += 1
    if d > .9 and not (ka >> 4 & 3) and not (kb >> 4 & 3) and (ka & 15) in (1, 2, 8, 9): MEAS['%s over %s' % (ga, gb)].append(float(d))
    if d >= 1.5: N['crossings', '1.5 m apart and more'] += 1
    if d < .9:        # they meet on one level: level crossings, squares, switches; with different layers one of the two has the height of the other
        N['crossings', 'same level' if la == lb else 'same level, other layer'] += 1
        if la != lb: put('same', x, z, a=[Ma['ids'][0][0], ca, la, round(float(ya), 2), NM[ka & 15], ka >> 4 & 3], b=[Mb['ids'][0][0], cb, lb, round(float(yb), 2), NM[kb & 15], kb >> 4 & 3])
        continue
    if la < lb and d > 1: N['crossings', 'order against the layer'] += 1; put('order', x, z, upper=[Ma['ids'][0][0], ca, la, round(float(ya), 2)], lower=[Mb['ids'][0][0], cb, lb, round(float(yb), 2)])
    if d < need(ga, cb) and not (ga in ('steps',) or gb == 'steps') and (ka & 15) not in (0, 4, 5):
        key = '%s over %s' % (ga, gb); N['headroom', key] += 1; put('headroom', x, z, upper=[Ma['ids'][0][0], ca, la, round(float(ya), 2), NM[ka & 15], ka >> 4 & 3], lower=[Mb['ids'][0][0], cb, lb, round(float(yb), 2), NM[kb & 15], kb >> 4 & 3], d=round(float(d), 2)); lo[key, 'under 60 %' if d < .6 * need(ga, cb) else 'a little'] += 1
F.close()
for k, v in sorted(MEAS.items()): len(v) > 20 and print('measured', k, len(v), 'p1 p5 p25 p50 p75', np.round(np.percentile(v, [1, 5, 25, 50, 75]), 1).tolist())
for k, v in sorted(N.items(), key=str): print(k, v, ('%.2f km' % KM[k]) if k in KM else '')
print({' '.join(k): v for k, v in sorted(lo.items())}); print('%.0f s' % (time.time() - t0))
