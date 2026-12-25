# step 9b: corrections that later stages found.  work/lines3d.pkl (descend.py) -> work/lines3.pkl, and work/floor_fixes.json for the platforms (packst.mjs of the walls stage applies it)
#   1. line_fixes.json of the shapes stage: seven ways get another course or other heights (Rainbow Bridge, 荒川湾岸橋, 竹芝デッキ)
#   2. survey.json (survey.mjs): stretches on the ground whose assumed height is off: height of the 0.5 m ground survey
#   3. stations: the floor of a platform and the beds of its tracks are one level surface (floor = bed + HEIGHT): both are brought onto one smooth line, and tracks without a height get one
#   4. footways that lie on a platform get kind 10 (nothing to draw or to build: the platform is there)
#   nice -n 15 <python> -I -B fix.py [--list]
import sys; sys.path.insert(0, __file__.rsplit('/', 1)[0])
from common import *
import pickle, collections, ground
t0 = time.time(); LIST = '--list' in sys.argv; HERE = os.path.dirname(os.path.abspath(__file__)) + '/'
RAW = WK + 'lines3d.pkl'; OUT = pickle.load(open(RAW, 'rb')); print('lines', len(OUT), '%.0f s' % (time.time() - t0), flush=True)
COL = {'k': np.uint8, 'sc': np.uint8, 'cf': np.float32}; BYID = collections.defaultdict(list)
for i, o in enumerate(OUT): BYID[o['id']].append(i)
MEAS, INTER, MODEL, ASSUMED = 1, 2, 3, 4      # codes of sc
def length(o): o['s'] = np.r_[0, np.cumsum(np.hypot(np.diff(o['x']), np.diff(o['z'])))]

# ---- 1. single ways
def fixfile():
    for d in (HERE + 'line_fixes.json', HERE + '../shapes/line_fixes.json', ST_ + 'sd-shapes/out/dev-tools/line_fixes.json'):
        if os.path.exists(d): return json.load(open(d))['fixes']
    print('no line_fixes.json'); return []
def on(p, x, z, r):   # height of the polyline p [[x, y, z]] at the places x, z, NaN farther than r from it
    p = np.asarray(p, float); a, b = p[:-1], p[1:]; best = np.full(len(x), 1e9); y = np.full(len(x), np.nan)
    for u, v in zip(a, b):
        dx, dz = v[0] - u[0], v[2] - u[2]; l2 = dx * dx + dz * dz or 1; t = np.clip(((x - u[0]) * dx + (z - u[2]) * dz) / l2, 0, 1); d = np.hypot(u[0] + dx * t - x, u[2] + dz * t - z); m = d < best; best[m] = d[m]; y[m] = (u[1] + (v[1] - u[1]) * t)[m]
    return np.where(best < r, y, np.nan)
def dense(p, step=2.5):
    r = [p[0]]
    for a, b in zip(p[:-1], p[1:]):
        n = max(1, int(np.ceil(np.hypot(b[0] - a[0], b[2] - a[2]) / step))); r += [[a[j] + (b[j] - a[j]) * k / n for j in range(3)] for k in range(1, n + 1)]
    return r
NET = None
def RAWWAY(id_):   # course of a way as the map draws it
    global NET
    if NET is None: N = pickle.load(open(WK + 'net.pkl', 'rb')); NET = ({w['id']: w['n'] for w in N['ways']}, N['X'], N['Z'])
    n = NET[0][id_]; return np.column_stack([NET[1][n], NET[2][n]])
COURSE = []; NEW = {}        # what the map itself draws wrong: old and new course, for the reader of the game
for f in fixfile():
    done = False
    for i in BYID.get(f['id'], []):
        o = OUT[i]; x, z = o['x'], o['z']; n = len(x)
        if f['kind'] == 'height':
            y = on(f['p'], x, z, 3.); m = np.isfinite(y); o['y'] = np.where(m, y, o['y']); ch = m & (np.abs(y - OUT[i]['y']) >= 0); o['sc'] = np.where(m & (o['sc'] == ASSUMED), MODEL, o['sc']).astype(np.uint8); print('height', f['id'], f['name'], int(m.sum()), 'of', n, 'points'); continue
        if 'cut' in f: s = o['s']; q = (s >= f['cut'][0]) & (s <= f['cut'][1]); par = s
        else:
            dx, dz = f['to'][0] - f['from'][0], f['to'][1] - f['from'][1]; L_ = np.hypot(dx, dz); par = ((x - f['from'][0]) * dx + (z - f['from'][1]) * dz) / L_; off = np.abs((z - f['from'][1]) * dx - (x - f['from'][0]) * dz) / L_; q = (par >= 0) & (par <= L_) & (off < 30)
        j = np.nonzero(q)[0]
        if not len(j): continue
        a, b = int(j[0]), int(j[-1]); back = 'cut' not in f and (par[a] > par[b] if a < b else par[a] > L_ / 2); P = dense(f['p'][::-1] if back else f['p'])
        if done: P = [P[-1]] if a == 0 else [P[0]]      # the second piece of the way only starts (or ends) at the new course
        done = True; NEW.setdefault(f['id'], [(float(p[0]), float(p[2])) for p in P]) if len(P) > 1 else None
        P = np.array(P); m = len(P); r = {}
        for c, v in list(o.items()):
            if not hasattr(v, 'shape') or v.shape != (n,): continue
            if c == 'x': new = P[:, 0]
            elif c == 'z': new = P[:, 2]
            elif c == 'y': new = P[:, 1]
            elif c == 'k': new = np.full(m, 2)
            elif c == 'sc': new = np.where(P[:, 0] < -355, MEAS, MODEL) if 'Rainbow' in f['why'] else np.full(m, MEAS)
            elif c == 'cf': new = np.full(m, .9)
            elif c == 'v': new = np.full(m, -1)
            elif c in ('hl', 'hr'): new = np.zeros(m)
            elif c == 'i': new = np.full(m, -1)
            else: new = np.full(m, np.nan)
            r[c] = np.concatenate([v[:a], new.astype(v.dtype), v[b + 1:]])
        if a == 0: r['v'][0] = o['v'][0]
        if b == n - 1: r['v'][-1] = o['v'][-1]
        o.update(r); length(o); print('course', f['id'], f['name'], 'points', n, '->', len(o['x']))
for id_, P in NEW.items():       # both courses begin and end at the points of the line before and after the new piece: there they are the same place
    A_ = [None, None]
    for i in BYID[id_]:
        q = np.column_stack([OUT[i]['x'], OUT[i]['z']])
        for e, (T, nb) in enumerate(((P[0], P[1]), (P[-1], P[-2]))):
            for j in np.nonzero(np.hypot(q[:, 0] - T[0], q[:, 1] - T[1]) < .02)[0]:
                for k in (j - 1, j + 1):
                    if 0 <= k < len(q) and np.hypot(q[k, 0] - nb[0], q[k, 1] - nb[1]) > .02: A_[e] = (float(q[k, 0]), float(q[k, 1]))
    R = RAWWAY(id_); s_ = np.r_[0, np.cumsum(np.hypot(*np.diff(R, axis=0).T))]
    def place(x, z): v = np.diff(R, axis=0); l2 = np.maximum((v * v).sum(1), 1e-9); t = np.clip(((x - R[:-1, 0]) * v[:, 0] + (z - R[:-1, 1]) * v[:, 1]) / l2, 0, 1); d = np.hypot(R[:-1, 0] + v[:, 0] * t - x, R[:-1, 1] + v[:, 1] * t - z); j = int(np.argmin(d)); return float(s_[j] + t[j] * np.sqrt(l2[j])), float(d[j])
    a, b = (place(*(A_[e] or P[-e])) for e in (0, 1)); pt = lambda t: (float(np.interp(t, s_, R[:, 0])), float(np.interp(t, s_, R[:, 1]))); m = [tuple(map(float, r)) for r, t in zip(R, s_) if min(a[0], b[0]) + .05 < t < max(a[0], b[0]) - .05]
    COURSE.append(dict(id=id_, old=[[round(u, 2), round(v, 2)] for u, v in [pt(a[0]), *(m if a[0] < b[0] else m[::-1]), pt(b[0])]], new=[[round(u, 2), round(v, 2)] for u, v in [*([A_[0]] if A_[0] else []), *P, *([A_[1]] if A_[1] else [])]])); print('course for the reader', id_, 'ends beside the map %.2f %.2f m' % (a[1], b[1]), 'old %.0f m' % abs(a[0] - b[0]), 'points', len(COURSE[-1]['old']), len(COURSE[-1]['new']))
json.dump(COURSE, open(WK + 'courses.json', 'w'), separators=(',', ':'))

# ways inside buildings that took their height from the roof (parking levels at 河辺, 31 m above the street they belong to): nothing to draw, nobody walks there
INSIDE = {1393137397, 1393137407, 1393137408, 1393137429, 741151200, 1393137391, 1393137421}
for w in INSIDE:
    for i in BYID.get(w, []): OUT[i]['k'][:] = 10; OUT[i]['sc'][:] = ASSUMED; print('inside a building', w)

# monorails of farms and forest huts in the hills: they run on posts half a metre above the ground, no height of theirs was measured: they lie on the ground of the game
for i, o in enumerate(OUT):
    if o['g'] == 0 and o['c'] == 3 and float(o['x'][0]) < -45000: g_ = ground.z15(o['x'], o['z']); ok = np.isfinite(g_); print('monorail in the hills', o['id'], o['nm'], '%.0f m' % o['s'][-1], 'off by up to %.0f m' % np.nanmax(np.abs(o['y'] - g_))); o['y'] = np.where(ok, g_ + .5, o['y']); o['k'][:] = 0; o['sc'][:] = ASSUMED; o['cf'][:] = .2

# tracks built after the scan beside others of the same new viaduct: the scan still shows the ground there (sidings of the 東武 line at とうきょうスカイツリー)
BESIDE = {1390657544: 1390657543}
for w, v in BESIDE.items():
    for i in BYID.get(w, []):
        o = OUT[i]; n = OUT[BYID[v][0]]; d = np.hypot(n['x'][None] - o['x'][:, None], n['z'][None] - o['z'][:, None]); o['y'] = n['y'][np.argmin(d, 1)].astype(o['y'].dtype); o['k'][:] = 1; o['sc'][:] = ASSUMED; o['cf'][:] = .2; print('height of the track beside it', w, v, '%.2f m away, y %.2f' % (float(d.min(1).max()), float(np.nanmedian(o['y']))))

# ---- 2. ground survey (survey.mjs): [dict(id, what, k new kind or None, y True: heights change, p [[x, y, z]...], mouths [[x, z, floor, top]...])]
def split(o, s):     # a node at the metre s of the way (within 0.4 m of a node: that one); its index
    q = int(np.argmin(np.abs(o['s'] - s)))
    if abs(o['s'][q] - s) < .4: return q
    i = int(np.searchsorted(o['s'], s)) - 1; n = len(o['s']); t = (s - o['s'][i]) / (o['s'][i + 1] - o['s'][i])
    for c, v in list(o.items()):
        if not hasattr(v, 'shape') or v.shape != (n,): continue
        if c in ('x', 'y', 'z', 's', 'cf', 'wl', 'wr', 'hl', 'hr', 'l', 'r') and v.dtype.kind == 'f': new = v[i] + (v[i + 1] - v[i]) * t
        elif c in ('v', 'i'): new = -1
        else: new = v[i]
        o[c] = np.insert(v, i + 1, new)
    return i + 1
sv = WK + 'survey.json'
if os.path.exists(sv):
    cnt2 = collections.Counter()
    for f in json.load(open(sv)):
        for i in BYID.get(f['id'], []):
            o = OUT[i]; y = on(f['p'], o['x'], o['z'], 1.2)
            if f['y']:
                m = np.isfinite(y)
                if m.sum() < 2: continue
                was = o['y']; o['y'] = np.where(m, y, was); o['sc'] = np.where(m & (o['sc'] >= MODEL), MODEL, o['sc']).astype(np.uint8); o['cf'] = np.where(m, np.maximum(o['cf'], .7), o['cf']).astype(np.float32); cnt2['heights ' + f['what']] += 1; cnt2['km ' + f['what']] += float(np.diff(o['s'])[m[1:] & m[:-1]].sum()) / 1000
            if f['k'] is None: continue
            e = [];                                                  # the stretch in metres of the way: feet of its two ends
            for q in (f['p'][0], f['p'][-1]):
                ex, ez = np.diff(o['x']), np.diff(o['z']); l2 = np.maximum(ex * ex + ez * ez, 1e-9); t = np.clip(((q[0] - o['x'][:-1]) * ex + (q[2] - o['z'][:-1]) * ez) / l2, 0, 1); d = np.hypot(o['x'][:-1] + ex * t - q[0], o['z'][:-1] + ez * t - q[2]); j = int(np.argmin(d)); e.append((float(d[j]), float(o['s'][j] + t[j] * np.sqrt(l2[j]))))
            if max(e[0][0], e[1][0]) > 1.5: continue                 # another piece of the same way
            s0, s1 = sorted((e[0][1], e[1][1])); L = float(o['s'][-1]); s0 = 0. if s0 < 3 else max(0., s0 - 1); s1 = L if s1 > L - 3 else min(L, s1 + 1)
            if s1 - s0 < 4: continue
            a = split(o, s0); b = split(o, s1); o['k'][a:b] = f['k']
            if b == len(o['s']) - 1: o['k'][b] = f['k']
            cnt2['pieces ' + f['what']] += 1; cnt2['km ' + f['what']] += (s1 - s0) / 1000
            for x, z, fl, tp in f['mouths']:
                j = int(np.argmin(np.hypot(o['x'] - x, o['z'] - z))); j = a if abs(o['s'][j] - s0) < abs(o['s'][j] - s1) else b; o.setdefault('mouth', []).append((float(o['s'][j]), fl, max(tp, fl + 3.)))
    print('ground survey', {k: round(v, 2) for k, v in sorted(cnt2.items())})

# ---- 3. stations
HEIGHT = dict(rail=1.26, shinkansen=1.42, monorail=1.55, tamamono=1.14, agt=1.08, tram=.86, setagaya=.86, funicular=.9); EDGE = dict(rail=1.56, shinkansen=1.76, monorail=1.58, tamamono=1.58, agt=1.32, tram=1.2, setagaya=1.35, funicular=1.4)
ST = json.load(open(ST_ + 'sd-walls/work/st6.json')); rails = [i for i, o in enumerate(OUT) if o['g'] == 0]
CELL = 12.; GR = collections.defaultdict(list)          # points of the tracks by cell
RX = np.concatenate([OUT[i]['x'] for i in rails]); RZ = np.concatenate([OUT[i]['z'] for i in rails]); RI = np.concatenate([np.full(len(OUT[i]['x']), i) for i in rails]); RJ = np.concatenate([np.arange(len(OUT[i]['x'])) for i in rails])
from scipy.spatial import cKDTree
TREE = cKDTree(np.column_stack([RX, RZ])); print('track points', len(RX), '%.0f s' % (time.time() - t0), flush=True)
def nearest(x, z, dx, dz, want):
    """track at a place beside a platform: line, metres along it, distance, height (NaN: the map has it without one); parallel ones only, the level closest to the platform first"""
    best = None
    for q in TREE.query_ball_point((x, z), 4.):
        i, j = int(RI[q]), int(RJ[q]); o = OUT[i]; n = len(o['x'])
        for a in (j - 1, j):
            if a < 0 or a + 1 >= n: continue
            ax, az = o['x'][a], o['z'][a]; ex, ez = o['x'][a + 1] - ax, o['z'][a + 1] - az; l = np.hypot(ex, ez)
            if l < 1e-6 or abs(ex * dx + ez * dz) < .94 * l: continue
            t = min(1., max(0., ((x - ax) * ex + (z - az) * ez) / (l * l))); d = float(np.hypot(ax + ex * t - x, az + ez * t - z))
            if d > .8: continue
            y0, y1 = o['y'][a], o['y'][a + 1]; y = float(y0 + (y1 - y0) * t); sc = int(max(o['sc'][a], o['sc'][a + 1])); e = abs(y - want) if y == y else 2.5
            if e > 3 and sc != ASSUMED: continue                 # another storey
            if e > 6.5: continue
            c = d + .25 * e
            if best is None or c < best[0]: best = (c, i, float(o['s'][a] + l * t), d, y, sc)
    return best
W_ = {MEAS: 1., INTER: .5, MODEL: .3, ASSUMED: .12, 0: .1}
def smooth(v, y, w, L, step=4.):
    """robust smooth line through samples (v, y, weight): values on a grid of 4 m; vertical curves of 2.5 km radius cost nothing"""
    import scipy.sparse as sp, scipy.sparse.linalg as sla
    n = max(3, int(np.ceil(L / step)) + 1); u = np.clip(v / step, 0, n - 1 - 1e-9); i = u.astype(int); t = u - i; B = sp.csr_matrix((np.r_[1 - t, t], (np.r_[np.arange(len(v)), np.arange(len(v))], np.r_[i, i + 1])), shape=(len(v), n)); D = sp.diags([np.ones(n - 2), -2 * np.ones(n - 2), np.ones(n - 2)], [0, 1, 2], shape=(n - 2, n)) / (step * step / 2500.); D1 = sp.diags([-np.ones(n - 1), np.ones(n - 1)], [0, 1], shape=(n - 1, n)) / (step * .02)
    g = np.full(n, np.median(np.repeat(y, np.maximum(1, (w * 10).astype(int)))));
    for sg in (.6, .4, .25, .15, .1, .08, .08, .08):
        r = (B @ g - y) / sg; q = w / (1 + r * r) / (sg * sg); A = B.T @ sp.diags(q) @ B + 3 * D.T @ D + .2 * D1.T @ D1 + 1e-9 * sp.eye(n); g = sla.spsolve(A.tocsc(), B.T @ (q * y))
    return g
soft = lambda c, a=.09, b=.16: c * np.clip((np.abs(c) - a) / (b - a), 0, 1)
FIX = collections.defaultdict(list); FLOOR = {}; cnt = collections.Counter(); LOG = []
FOLLOW = {}                       # platforms whose own floor is not trusted
for p in ST:
    H, E = HEIGHT[p['kind']], EDGE[p['kind']]; base = np.array(p['base'], float); bv = np.r_[0, np.cumsum(np.hypot(np.diff(base[:, 0]), np.diff(base[:, 1])))]; L = float(bv[-1])
    if L < 8: continue
    def along(x, z):
        best = (1e9, 0.)
        for a in range(len(base) - 1):
            ex, ez = base[a + 1, 0] - base[a, 0], base[a + 1, 1] - base[a, 1]; l2 = ex * ex + ez * ez or 1; t = min(1., max(0., ((x - base[a, 0]) * ex + (z - base[a, 1]) * ez) / l2)); d = np.hypot(base[a, 0] + ex * t - x, base[a, 1] + ez * t - z)
            if d < best[0]: best = (d, bv[a] + (bv[a + 1] - bv[a]) * t)
        return best[1]
    seen = p['nh'] >= 25; tilt = bool(np.abs(base[:, 5]).max() > .05); smp = []        # (v, bed level, weight, kind: -1 floor or number of the edge, line, metres)
    from shapely import Polygon, Point
    outer = [Polygon([(v[0], v[1]) for v in r['p']]).buffer(0) for r in p['R'] if not r['hole']]
    for r in p['R']:
        n = len(r['p'])
        for a in range(n):
            j = r['e'][a]
            if j < 0: continue
            A, B = np.array(r['p'][a], float), np.array(r['p'][(a + 1) % n], float); l = float(np.hypot(*(B - A)[:2]))
            if l < .3: continue
            dx, dz = (B - A)[:2] / l; m = max(1, int(round(l / 3.)))
            for k in range(m):
                q = A + (B - A) * (k + .5) / m; nx, nz = -dz, dx
                if any(g.contains(Point(q[0] + nx * .25, q[1] + nz * .25)) for g in outer): nx, nz = -nx, -nz
                v = along(q[0], q[1]); want = q[2] - H; t = nearest(q[0] + nx * E, q[1] + nz * E, dx, dz, want); w = l / m / 3
                smp.append((v, want, w * (1. if seen else .25 if p['hand'] else 0.), -1, -1, 0., 1))
                if t: smp.append((v, t[4], w * W_[t[5]] if t[4] == t[4] else 0., j, t[1], t[2], t[5]))
                else: cnt['m of edge without any track'] += l / m
    if not smp: cnt['platforms without an edge'] += 1; continue
    M = np.array(smp, float); ok = np.isfinite(M[:, 1]) & (M[:, 2] > 0)
    if ok.sum() < 3: ok = np.isfinite(M[:, 1]); M[ok, 2] = np.maximum(M[ok, 2], .05)
    if ok.sum() < 3: cnt['platforms without a level'] += 1; continue
    edges = sorted(set(M[M[:, 3] >= 0, 3].astype(int))); med = {j: float(np.nanmedian((M[M[:, 3] == j, 1]))) for j in edges if np.isfinite(M[M[:, 3] == j, 1]).any()}
    if tilt: cnt['platforms with two levels left alone'] += 1; continue
    g = smooth(M[ok, 0], M[ok, 1], M[ok, 2], L); G = lambda v: np.interp(v, np.arange(len(g)) * 4., g)
    f = M[:, 3] == -1; c = G(M[f, 0]) - M[f, 1]; worst = float(np.abs(c).max())
    vv = np.arange(0, L + 2, 4.); fb = np.interp(vv, bv, base[:, 2]) - H; dy = G(vv) - fb; dy = soft(dy) if seen else dy
    if np.abs(dy).max() > .02: FLOOR[str(p['id'])] = [[round(float(a), 1), round(float(b), 3)] for a, b in zip(vv, dy)]; cnt['floors moved'] += np.abs(dy).max() > .1; cnt['m of floor moved by more than 0.1 m'] += float((np.abs(dy) > .1).sum() * 4)
    for j in edges:
        q = M[M[:, 3] == j]; d = G(q[:, 0]) - q[:, 1]; bad = ~(np.abs(d) < .12); mv = float(np.nanmax(np.abs(d))) if np.isfinite(d).any() else np.nan
        if bad.sum() >= 1:
            cnt['edges with a corrected bed'] += 1; cnt['m of bed corrected by more than 0.12 m'] += float(bad.sum() * 3)
        for v, y, w, _, i, s, sc in q: FIX[int(i)].append((s, float(G(v)), float(y), sc))
        if LIST and (bad.sum() > 2): LOG.append((np.nansum(np.abs(np.where(np.isfinite(d), d, 3))) * 3, '%s %s id %s edge %d: bed %.2f..%.2f -> %.2f..%.2f (worst %.2f, %d m), floor %s %.2f..%.2f moved %.2f' % (p['name'], p['ref'], p['id'], j, q[0, 1], q[-1, 1], G(q[0, 0]), G(q[-1, 0]), mv, bad.sum() * 3, 'seen' if seen else 'by hand' if p['hand'] else 'by rule', base[0, 2], base[-1, 2], np.abs(dy).max())))
json.dump(FLOOR, open(WK + 'floor_fixes.json', 'w'), separators=(',', ':'))
# corrections along whole tracks: a chain is one track, its ways follow each other
CH = collections.defaultdict(list)
for i in rails: CH[OUT[i]['ch']].append(i)
VER = 0
for ch in {OUT[i]['ch'] for i in FIX}:
    ln = sorted(CH[ch], key=lambda i: OUT[i]['s0']); Sg = []; T = []; Y = []; K = []
    for i in ln:
        for s, g, y, sc in FIX.get(i, ()): Sg.append(OUT[i]['s0'] + s); T.append(g); Y.append(y); K.append(sc)
    Sg, T, Y = np.array(Sg), np.array(T), np.array(Y); u = np.argsort(Sg); Sg, T, Y = Sg[u], T[u], Y[u]
    # two storeys over each other at one place (上野): a track without a height took both floors; what lies more than 2 m off the others within 60 m goes
    ok = np.array([abs(T[j] - np.median(T[np.abs(Sg - Sg[j]) <= 60])) < 2 for j in range(len(T))]); cnt['samples of another storey left out'] += int((~ok).sum()); Sg, T, Y = Sg[ok], T[ok], Y[ok]
    if not len(Sg): continue
    def cur(S_):        # present height of the chain at metres S_
        o_ = np.full(len(S_), np.nan)
        for i in ln: o = OUT[i]; m = (S_ >= o['s0'] - .3) & (S_ <= o['s0'] + o['s'][-1] + .3); o_[m] = np.where(np.isfinite(o_[m]), o_[m], np.interp(S_[m] - o['s0'], o['s'], o['y']))
        return o_
    # runs of samples: more than 14 m without one = the next platform
    e = np.r_[0, np.nonzero(np.diff(Sg) > 14)[0] + 1, len(Sg)]; RUN = []
    for a, b in zip(e[:-1], e[1:]):
        ks = np.unique(np.round(Sg[a:b] / 3) * 3); t = np.array([np.median(T[a:b][np.abs(Sg[a:b] - k) <= 2.2]) for k in ks]); c0 = t - cur(ks); known = np.isfinite(c0); cs = np.where(known, soft(np.where(known, c0, 0)), 0); ends = []
        for k in (0, -1):
            v = c0[k] if known[k] else np.nan; ends.append(0. if v != v or abs(cs[k]) < 1e-6 else max(15., abs(cs[k]) / (.008 if abs(cs[k]) < 1 else .02)))      # metres over which the correction fades out
        RUN.append(dict(ks=ks, t=t, cs=cs, known=known, lo=ks[0] - 1.6, hi=ks[-1] + 1.6, fade=ends))
    if all(r['known'].all() and np.abs(r['cs']).max() < 1e-6 for r in RUN): continue
    # one curve of the correction along the chain: the runs, faded out at their ends, or one straight on into the next where the two fades would meet; tracks without a height between two platforms run straight
    KS, KC, TS, TT = [], [], [], []; f_ = lambda u: u * u * (3 - 2 * u)
    for q, r in enumerate(RUN):
        nx = RUN[q + 1] if q + 1 < len(RUN) else None; pv = RUN[q - 1] if q else None
        if pv is None or pv['fade'][1] + r['fade'][0] < r['lo'] - pv['hi'] or r['fade'][0] + pv['fade'][1] == 0:
            u = np.linspace(0, 1, 9)[:-1]; KS += list(r['lo'] - r['fade'][0] * (1 - u) - 1e-3); KC += list(r['cs'][0] * f_(u))
        KS += [r['lo']] + list(r['ks']) + [r['hi']]; KC += [r['cs'][0]] + list(r['cs']) + [r['cs'][-1]]
        if nx is None or r['fade'][1] + nx['fade'][0] < nx['lo'] - r['hi'] or r['fade'][1] + nx['fade'][0] == 0:
            u = np.linspace(0, 1, 9)[1:]; KS += list(r['hi'] + r['fade'][1] * u + 1e-3); KC += list(r['cs'][-1] * f_(1 - u))
        TS += [r['lo']] + list(r['ks']) + [r['hi']]; TT += [r['t'][0]] + list(r['t']) + [r['t'][-1]]
    KS, KC, TS, TT = map(np.array, (KS, KC, TS, TT)); u = np.argsort(KS, kind='stable'); KS, KC = KS[u], KC[u]
    for i in ln:
        o = OUT[i]; q = o['s0'] + o['s']; was = o['y']; inside = np.zeros(len(q), bool); fill = np.zeros(len(q), bool)
        for j, r in enumerate(RUN):
            inside |= (q >= r['lo']) & (q <= r['hi'])
            if j + 1 < len(RUN) and RUN[j + 1]['lo'] - r['hi'] < 80: fill |= (q >= r['hi']) & (q <= RUN[j + 1]['lo'])
        y = np.where(np.isfinite(was), was + np.interp(q, KS, KC, left=0, right=0), np.where(inside | fill, np.interp(q, TS, TT), np.nan)); near = inside | fill
        ch_ = ~(np.abs(np.nan_to_num(was, nan=-999) - np.nan_to_num(y, nan=-999)) < .02); o['y'] = y; o['sc'] = np.where(ch_ & ((o['sc'] >= MODEL) | (o['sc'] == 0)) & near, MODEL, o['sc']).astype(np.uint8); o['cf'] = np.where(ch_ & near, np.maximum(o['cf'], .7), o['cf']).astype(np.float32)
        if (ch_ & ~np.isfinite(was) & near).any() or (near & (o['k'] == 7)).sum() > 2 and (ch_ & near & (o['k'] == 7)).any():      # the map calls it a tunnel because a building stands over the station
            dg = float(np.nanmedian(y[near] - ground.z15(o['x'][near], o['z'][near]))); kn = 1 if dg > 2.5 else 5 if dg < -2.5 else 0; o['k'] = np.where(near & np.isin(o['k'], (7, 10)), kn, o['k']).astype(np.uint8); cnt['tracks at platforms the map calls a tunnel'] += 1; print('   track', o['id'], o['nm'], 'bed %.2f, %.1f m above the elevation tiles -> kind %d' % (np.nanmedian(y[near]), dg, kn))
        cnt['m of track changed by more than 0.05 m'] += float((np.abs(np.nan_to_num(y) - np.nan_to_num(was)) > .05).sum() * 2)
    VER += 1
print({k: round(float(v), 1) for k, v in cnt.items()})
for _, s in sorted(LOG, key=lambda a: -a[0]): print('  ', s)

# ---- 4. footways that lie on a platform: the platform carries whoever walks there, the way itself is neither drawn nor built (kind 10)
from shapely import Polygon, Point, STRtree
from shapely.prepared import prep
PF = []
for p in ST:
    rg = [np.array([v[:2] for v in r['p']], float) for r in p['R']]; g = None
    for r, q in sorted(zip(p['R'], rg), key=lambda a: bool(a[0]['hole'])):
        if len(q) < 3: continue
        f = Polygon(q).buffer(0); g = f if g is None else g.difference(f) if r['hole'] else g.union(f)
    if g is None or g.is_empty: continue
    base = np.array(p['base'], float); bv = np.r_[0, np.cumsum(np.hypot(np.diff(base[:, 0]), np.diff(base[:, 1])))]; by = base[:, 2].copy(); fx = FLOOR.get(str(p['id']))
    if fx: by = by + np.interp(bv, [a for a, _ in fx], [b for _, b in fx])
    PF.append((g, prep(g), base, by))
PT = STRtree([a[0] for a in PF]); c4 = collections.Counter()
def floor_at(a, x, z):      # level of platform a: that of its base line at the nearest place
    base, by = a[2], a[3]; ex, ez = np.diff(base[:, 0]), np.diff(base[:, 1]); l2 = np.maximum(ex * ex + ez * ez, 1e-9); t = np.clip(((x - base[:-1, 0]) * ex + (z - base[:-1, 1]) * ez) / l2, 0, 1); d = np.hypot(base[:-1, 0] + ex * t - x, base[:-1, 1] + ez * t - z); j = int(np.argmin(d)); return by[j] + (by[j + 1] - by[j]) * t[j]
from shapely import LineString
for o in OUT:
    if o['g'] != 2 or not np.isfinite(o['y']).any() or len(o['x']) < 2: continue
    ln = LineString(np.column_stack([o['x'], o['z']])); hit = PT.query(ln, predicate='intersects')
    if not len(hit): continue
    L = float(o['s'][-1]); q = np.arange(.25, max(L, .5), .5); X, Z, Y = (np.interp(q, o['s'], o[k]) for k in ('x', 'z', 'y')); on_ = np.zeros(len(q), bool)
    for h in hit:
        a = PF[int(h)]
        for i in range(len(q)):
            if not on_[i] and Y[i] == Y[i] and a[1].contains(Point(X[i], Z[i])) and abs(floor_at(a, X[i], Z[i]) - Y[i]) < .6: on_[i] = True
    rn = [list(r) for r in zip(*runs(on_))]; mg = []
    for r in rn:
        if mg and r[0] - mg[-1][1] < 4: mg[-1][1] = r[1]         # less than 2 m beside it: stays on it
        else: mg.append(r)
    for a0, b0 in mg:
        s0, s1 = float(q[a0]) - .25, float(q[b0 - 1]) + .25
        if s1 - s0 < 1.5: continue
        s0 = 0. if s0 < 1 else s0; s1 = L if s1 > L - 1 else s1; ia = split(o, s0); ib = split(o, s1)
        if ib <= ia: continue
        was = o['k'][ia:ib]; c4['pieces'] += 1; c4['m'] += s1 - s0; c4['m that had a body'] += float(np.diff(o['s'][ia:ib + 1])[np.isin(was, (1, 2, 3, 8, 9))].sum()); o['k'][ia:ib] = 10
        if ib == len(o['s']) - 1: o['k'][ib] = 10
print('footways on platforms', {k: round(float(v), 1) for k, v in c4.items()})
# ---- the new course and heights leave no gap to the neighbours: ends of ways that share a node
pickle.dump(OUT, open(WK + 'lines3.pkl.tmp', 'wb'), 4); os.replace(WK + 'lines3.pkl.tmp', WK + 'lines3.pkl'); print('%.0f s' % (time.time() - t0))
