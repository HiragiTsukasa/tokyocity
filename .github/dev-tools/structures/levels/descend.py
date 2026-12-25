# step 9a: ways that go on beyond the end of their line although they are still clear of the ground (approaches of bridges longer than the 25 m of plain way in the station graph, passages on podiums, ramps down to the street).
#   From every such end the way is followed through the network of the map, with the scan as long as it shows the surface; where it shows nothing the way comes down with the gradient of its class.
#   work/lines3r.pkl (cuts.py), work/net.pkl, scan points, ground, ramps.json -> work/lines3d.pkl (all lines, read by fix.py), work/descend.ndjson (what was done where)
#   nice -n 15 <python> -I -B descend.py [--want | --cached | --stats]      --want: only the list of scan sheets that hold no points yet along these ways, work/want2.json (then pathpoints.py, then again without it)
import sys; sys.path.insert(0, __file__.rsplit('/', 1)[0])
from common import *
import pickle, collections, ground, columns, joints, ctypes as C, warnings
from scipy.spatial import cKDTree
warnings.filterwarnings('ignore'); t0 = time.time(); WANT = '--want' in sys.argv; UP = (1, 2, 3, 8, 9); STEP = 2.5; on = lambda v: v not in (None, 'no')
MEAS, INTER, MODEL, ASSUMED = 1, 2, 3, 4
lib = C.CDLL(WK + 'libscan.so'); lib.gather.restype = C.c_int64; PT = lambda a: a.ctypes.data_as(C.c_void_p)
fam = lambda c: 1 if c < 40 else 3 if c == 48 else 2
def grade(c): return .06 if c in (20, 22, 24) else .08 if c in (21, 23, 25, 26, 27) else .10 if c < 40 else .55 if c == 48 else .08      # of a way nobody has measured
def reach(c): return 420. if c < 28 else 200. if c < 40 else 160.
# ---- lines and network
OUT = pickle.load(open(WK + 'lines3r.pkl', 'rb')); N = pickle.load(open(WK + 'net.pkl', 'rb')); W, X, Z = N['ways'], N['X'], N['Z']; WID = {w['id']: i for i, w in enumerate(W)}; at = collections.defaultdict(list)
for i, w in enumerate(W):
    w['br'] = 1 if on(w['t'].get('bridge')) else 2 if on(w['t'].get('tunnel')) and w['t']['tunnel'] not in ('building_passage', 'covered', 'passage', 'avalanche_protector') else 0; q = w['n']; w['s'] = np.r_[0, np.cumsum(np.hypot(np.diff(X[q]), np.diff(Z[q])))]
    if w['c'] >= 20 and w['c'] not in (47, 31):
        for j, k in enumerate(q): at[int(k)].append((i, j))
# ---- ground
_g = {}
def gnd(x, z):
    x, z = np.atleast_1d(np.asarray(x, float)), np.atleast_1d(np.asarray(z, float)); E, N_ = w2p(x, z); code = sheet_code(E, N_); r = np.full(len(x), np.nan)
    for c in np.unique(code):
        c = int(c)
        if c not in _g:
            if len(_g) > 60: _g.clear()
            _g[c] = ground.grid(c)
        q = np.nonzero(code == c)[0]; a = _g[c]
        if a is not None: E0, N0 = sheet_corner(c); r[q] = ground.med3(a, (300 - (N_[q] - N0)) * 2, (E[q] - E0) * 2)
    m = np.isnan(r)
    if m.any(): r[m] = ground.z15(x[m], z[m])
    return r
# ---- ramps of the expressway that lie under its deck: the scan sees only the deck above them. Their lower ends are known (the street), up to the measured part they rise with an even gradient (ramps.json)
def upstream(x, z, far=600.):     # [(line, reversed, metres at its beginning)] from the end at (x, z) upwards
    E_ = [(i, e) for i, o in enumerate(OUT) if o['g'] == 4 for e in (0, -1) if abs(o['x'][e] - x) < 1.5 and abs(o['z'][e] - z) < 1.5]
    if not E_: return []
    i, e = E_[0]; r = []; s = 0.; seen = set(); mw = [(j, f, float(OUT[j]['x'][f]), float(OUT[j]['z'][f])) for j, o in enumerate(OUT) if o['g'] == 4 for f in (0, -1)]
    while s < far:
        o = OUT[i]; seen.add(i); r.append((i, e == -1, s)); s += float(o['s'][-1]); k = -1 if e == 0 else 0; ex, ez = float(o['x'][k]), float(o['z'][k]); u = -2 if k == -1 else 1; d = np.array([ex - o['x'][u], ez - o['z'][u]]); best = None
        for j, f, a, b in mw:
            if j in seen or abs(a - ex) > 1.2 or abs(b - ez) > 1.2: continue
            t = OUT[j]; w = 1 if f == 0 else -2; v = np.array([t['x'][w] - a, t['z'][w] - b]); c = float(d @ v) / max(1e-6, np.hypot(*d) * np.hypot(*v))
            if c > .5 and (best is None or c > best[0]): best = (c, j, f)
        if best is None: break
        i, e = best[1], best[2]
    return r
MW = [i for i, o in enumerate(OUT) if o['g'] == 4]
for q in json.load(open(os.path.dirname(os.path.abspath(__file__)) + '/ramps.json'))['ramps']:
    L_ = upstream(q['x'], q['z']); n = 0; end = None
    if not L_: print('ramp not found', q); continue
    for i, rv, s0 in L_:
        o = OUT[i]; S = s0 + (float(o['s'][-1]) - o['s'] if rv else o['s']); y = o['y']; o['y'] = np.array(y, float)
        if 'to' in q: t = np.clip(S / q['length'], 0, 1); yn = q['y'] + (q['to'] - q['y']) * t; m = S <= q['length'] + .5
        else: yn = q['y'] + q['grade'] * np.maximum(0, S - 3) + q['grade'] / 12 * np.minimum(S, 6.) ** 2 * (S < 6) * 1.; yn = np.where(S < 6, q['y'] + q['grade'] / 12 * S ** 2, q['y'] + q['grade'] * (S - 3)); m = yn < np.where(np.isfinite(y), y, 1e9)
        order = np.argsort(S); f = order[np.cumsum(~m[order]) == 0]      # only up to the first place where the ramp meets the line
        o['y'][f] = yn[f]; o['sc'][f] = INTER; o['cf'][f] = .5; n += len(f)
        if len(f) < len(S): end = float(S[order[len(f)]]) if len(f) < len(S) else None; break
        if 'to' in q: break
    gy = float(q['y'])
    print('ramp', q['name'], 'points', n, 'meets the measured line after %s m' % (None if end is None else round(end)))
# ---- single lines with the height of a wrong surface (linefix.json)
FIX = json.load(open(os.path.dirname(os.path.abspath(__file__)) + '/linefix.json')); BYID = collections.defaultdict(list)
for i, o in enumerate(OUT): BYID[o['id']].append(i)
for q in FIX['lines']:
    best = None
    for i in BYID[q['id']]:       # the piece of the way that lies at the given places
        o = OUT[i]; P_ = q.get('p')
        d = max(float(np.hypot(o['x'] - a[0], o['z'] - a[1]).min()) for a in P_) if P_ else 0.
        if best is None or d < best[0]: best = (d, i)
    if best is None or best[0] > 8: print('NOT FOUND', q['id'], best); continue
    o = OUT[best[1]]; S = o['s'] - o['s'][0]; X_, Z_ = o['x'], o['z']; dx, dz = np.diff(X_), np.diff(Z_); l_ = np.maximum(dx * dx + dz * dz, 1e-9); cp = []
    if 's' in q: cp = [tuple(a) for a in q['s']]
    else:
        for a in q['p']: t = np.clip(((a[0] - X_[:-1]) * dx + (a[1] - Z_[:-1]) * dz) / l_, 0, 1); e = np.hypot(X_[:-1] + t * dx - a[0], Z_[:-1] + t * dz - a[1]); k = int(np.argmin(e)); cp.append((float(S[k] + t[k] * np.sqrt(l_[k])), a[2]))
    cp.sort(); cs_, cy = np.array([a[0] for a in cp]), np.array([a[1] for a in cp])
    if cs_[0] < 1.5: cs_[0] = 0
    if cs_[-1] > S[-1] - 1.5: cs_[-1] = S[-1]
    m = (S >= cs_[0] - .01) & (S <= cs_[-1] + .01); y0 = o['y'].copy(); o['y'] = np.array(o['y'], float); o['y'][m] = np.interp(S[m], cs_, cy); g_ = ground.z15(X_, Z_); gg = gnd(X_, Z_); up = o['y'] - np.where(np.isfinite(gg), np.minimum(gg, np.nan_to_num(g_, nan=1e9)), g_)
    if o['br'] == 1: o['k'][m] = np.where(up[m] > .6, 8 if o['c'] >= 40 else 2, 0)
    else: o['k'][m] = np.where(up[m] > .6, 3, 0)
    if o['c'] == 48: o['k'][m] = 3
    o['k'][m & (np.nan_to_num(g_, nan=-1e9) - o['y'] > .8)] = 5      # the elevation tiles hold a deck there: the ground has to give way
    o['sc'][m] = MEAS; o['cf'][m] = .6; print('line', q['id'], 'metres', round(float(S[-1]), 1), 'height before', np.round([y0[0], y0[-1]], 1).tolist(), 'now', np.round([o['y'][0], o['y'][-1]], 1).tolist(), '-', q['why'])
for id_ in FIX['tunnel']:
    for i in BYID[id_]: o = OUT[i]; o['k'][:] = 7; o['sc'][:] = ASSUMED; o['cf'][:] = .1; print('tunnel of unknown depth', id_, round(float(o['s'][-1])), 'm')
for i in (DROPMW := [i for i, o in enumerate(OUT) if o['g'] == 4 and o['id'] in (592279108,)]): OUT[i]['k'][:] = 10; print('nothing to draw', OUT[i]['id'])
CACHE = '--cached' in sys.argv
# ---- open ends of the lines
CACHE = '--cached' in sys.argv; _t = 0
def goes_on(q):       # another line at the same height carries on
    return any(abs(Q[r, 0] - q['y']) < .7 for r in T.query_ball_point([q['x'], q['z']], .9) if int(Q[r, 1]) != q['i'])
def free(i, s, sgn):  # metres of way i from s in direction sgn that have no height yet
    L = W[i]['s'][-1]; lim = L - s if sgn > 0 else s
    for a, b, _ in have[i]:
        if sgn > 0 and b > s + .3: lim = min(lim, max(0, a - s))
        if sgn < 0 and a < s - .3: lim = min(lim, max(0, s - b))
    return lim
def piece(i, s, sgn, l):        # the vertices of way i from s over l metres in direction sgn: x, z, node numbers, metres
    w = W[i]; q = w['n']; S = w['s']; e = s + sgn * l; a, b = min(s, e), max(s, e); m = (S > a + .05) & (S < b - .05); r = np.r_[a, S[m], b]; x = np.interp(r, S, X[q]); z = np.interp(r, S, Z[q]); v = np.r_[-1, q[m], -1]
    for k, t in ((0, a), (-1, b)):
        j = int(np.argmin(np.abs(S - t)))
        if abs(S[j] - t) < .05: v[k] = q[j]
    return (x, z, v, r - a) if sgn > 0 else (x[::-1], z[::-1], v[::-1], b - r[::-1])
def options(v, seen, f):        # plain ways without a height at node v: [(way, metres, direction, free length, unit vector)]
    r = []
    for i, j in at[v]:
        if i in seen or fam(W[i]['c']) == 1 and f != 1 or W[i]['br'] == 2 or W[i]['c'] == 46: continue
        S = W[i]['s']
        for g_ in (1, -1):
            if g_ > 0 and j == len(S) - 1 or g_ < 0 and j == 0: continue
            l = free(i, S[j], g_)
            if l < .6: continue
            xx, zz, _v, _r = piece(i, S[j], g_, min(4., l)); p = np.array([xx[-1] - xx[0], zz[-1] - zz[0]]); r.append((i, float(S[j]), g_, l, p / max(1e-6, np.hypot(*p))))
    return r
def walk(w, s, sg):   # [(way, metres along at its beginning, direction, length)] from metre s of way w in direction sg, then along the straightest way
    r = []; tot = 0; c = W[w]['c']; f = fam(c); R = reach(c); seen = {w}
    while True:
        L = W[w]['s'][-1]; rest = L - s if sg > 0 else s; l = free(w, s, sg)
        if l < .6: return r, 'meets' if r else 'none'
        r.append((w, s, sg, min(l, R - tot))); tot += r[-1][3]
        if tot >= R - .1: return r, 'long'
        if l < rest - .05: return r, 'meets'
        v = int(W[w]['n'][-1 if sg > 0 else 0]); xx, zz, _v, _r = piece(w, L if sg > 0 else 0., -sg, min(4., L)); h = np.array([xx[0] - xx[-1], zz[0] - zz[-1]]); h = h / max(1e-6, np.hypot(*h)); best = None
        if any(True for i, j in at[v] for a, b, k in have[i] if i != w and a - .1 <= W[i]['s'][j] <= b + .1): return r, 'meets'      # a line with a height crosses here
        for i, s_, g_, l, p in options(v, seen, f):
            if fam(W[i]['c']) == 1 and f != 1: continue
            co = float(h @ p) + (.1 if W[i]['c'] == c else 0)
            if co > .3 and (best is None or co > best[0]): best = (co, i, s_, g_)
        if best is None: return r, 'ends'
        _, w, s, sg = best; seen.add(w)
def line(path): r = [piece(*p) for p in path]; return np.concatenate([a[0] if k == 0 else a[0][1:] for k, a in enumerate(r)]), np.concatenate([a[1] if k == 0 else a[1][1:] for k, a in enumerate(r)])
def peaks(z):         # surfaces of a column (z in m above the ground): [(height, share)]
    z = np.sort(z[(z > -1.5) & (z < 45)]); r = []; n = len(z)
    if n < 6: return r
    hi = np.searchsorted(z, z + .3, 'right'); cnt = hi - np.arange(n); t = np.zeros(n, bool)
    while len(r) < 5:
        q = np.where(t, 0, cnt); i = int(np.argmax(q))
        if q[i] < max(5, .12 * n): break
        m = z[i:hi[i]]; r.append((float(np.median(m)), len(m) / n)); t |= (z > z[i] - .45) & (z < z[i] + .75)
    return r
def surfaces(S_):     # at places (x, z): the ground, the surfaces of the scan (heights above the ground), the number of points, the sheet
    E_, N_ = w2p(S_[:, 0], S_[:, 1]); code = sheet_code(E_, N_); o = np.argsort(code, kind='stable'); u, a = np.unique(code[o], return_index=True); b = np.r_[a[1:], len(o)]; G_ = np.full(len(S_), np.nan); PK = [None] * len(S_); NP = np.zeros(len(S_), np.int32)
    for k, cc in enumerate(u):
        i = o[a[k]:b[k]]; G_[i] = gnd(S_[i, 0], S_[i, 1]); p = columns.points(int(cc))
        if p is None: continue
        E0, N0 = sheet_corner(cc); q = [np.ascontiguousarray(t, np.float32) for t in (E_[i] - E0, N_[i] - N0, np.nan_to_num(G_[i], nan=0.))]; oz = np.zeros(len(i) * 90, np.int16); od = np.zeros(len(i) * 90, np.uint8); oc = np.zeros(len(i) * 90, np.uint8); on_ = np.zeros(len(i), np.int32); ot = np.zeros(len(i), np.int32); lib.gather(len(p[0]), PT(p[0]), PT(p[1]), PT(p[2]), PT(p[3]), len(i), PT(q[0]), PT(q[1]), PT(q[2]), C.c_float(2.2), 90, PT(oz), PT(od), PT(oc), PT(on_), PT(ot), int(cc) & 0x7fffffff); t = 0
        for j, nn in zip(i, on_): NP[j] = nn; PK[j] = peaks(oz[t:t + nn] / 100.); t += nn
    print('places', len(S_), 'sheets', len(u), '%.0f s' % (time.time() - t0), flush=True); return G_, PK, NP, code
def sample(A):        # every path gets places every STEP metres (m, sx, sz) with G, PK, NP, code from surfaces()
    S_ = []; own = 0
    for q in A:
        x, z = line(q['path']); s = np.r_[0, np.cumsum(np.hypot(np.diff(x), np.diff(z)))]; m = np.unique(np.r_[np.arange(0, s[-1], STEP), s[-1]]); q['m'] = m; q['sx'] = np.interp(m, s, x); q['sz'] = np.interp(m, s, z); q['first'] = own; S_.append(np.column_stack([q['sx'], q['sz']])); own += len(m)
    G_, PK, NP, code = surfaces(np.concatenate(S_))
    for q in A: r = slice(q['first'], q['first'] + len(q['m'])); q['G'] = G_[r]; q['PK'] = PK[r]; q['NP'] = NP[r]; q['code'] = code[r]
def behind(A, far=60.):  # the same for the last metres of the line that ends there: B = dict(m, y, G, PK, NP)
    S_ = []; own = 0
    for q in A:
        o = OUT[q['line']]; s = o['s'] - o['s'][0]; L_ = float(s[-1]); e = abs(o['x'][-1] - q['x']) + abs(o['z'][-1] - q['z']) < 1; m = np.arange(0, min(L_, far) + .01, STEP); t = L_ - m if e else m; q['B'] = dict(m=m, y=np.interp(t, s, o['y']), first=own); S_.append(np.column_stack([np.interp(t, s, o['x']), np.interp(t, s, o['z'])])); own += len(m)
    G_, PK, NP, code = surfaces(np.concatenate(S_))
    for q in A: b = q['B']; r = slice(b['first'], b['first'] + len(b['m'])); b.update(G=G_[r], PK=PK[r], NP=NP[r])
# ---- how far behind the end does the scan confirm the height of the line?  metres (None: nowhere in the last 60 m)
def confirmed(b):
    for m, y, g, pk, n in zip(b['m'], b['y'], b['G'], b['PK'], b['NP']):
        if n < 6 or not pk: continue
        for h, sh in pk:      # a railing or a tree beside a stronger surface a little below does not count
            if abs(g + h - y) < .5 and (sh >= .35 or sh == max(a[1] for a in pk)) and not any(b > sh and .5 < h - a < 2.5 for a, b in pk): return float(m)
    return None
# ---- following the surface away from the end.  sure = None: the height at the end is right; else (metres behind the end, height, gradient) of the last place where it is: nothing but a strong surface counts then
def follow(q, sure=None):  # -> [(metres along, height, source)], how it ends: 'ground', 'lost', 'end', 'cliff' (the scan shows only a surface far below, height in q['low']), 'blind' (no points at all)
    m, G, PK = q['m'], q['G'], q['PK']; pc = [W[p[0]]['c'] for p in q['path']]; pe = np.cumsum([p[3] for p in q['path']]); miss = blind = gr = seen = 0; low = []
    if sure is None: y, s, sl = q['y'], 0., q.get('sl', 0.)
    else: s, y, sl = -sure[0], sure[1], sure[2]
    r = [(0., q['y'], q['sc'])]
    for k in range(0 if sure else 1, len(m)):
        if not np.isfinite(G[k]) or q['NP'][k] < 6 or not PK[k]:
            blind += 1
            if blind > 24: break
            continue
        c = pc[min(int(np.searchsorted(pe, m[k])), len(pc) - 1)]; lim = .8 if c == 48 else .14 if c < 40 else .22; ds = max(m[k] - s, .5); yp = y + np.clip(sl, -lim, lim) * min(ds, 30.); t = min(1.5 if len(r) > 1 else 3.2, .3 + lim * ds * .8); best = None
        if min(PK[k])[0] + G[k] > yp + 3:      # something higher hides the way here: as if there were no points
            blind += 1
            if blind > 24: break
            continue
        seen += 1; blind = 0; hs, ss = max(PK[k], key=lambda a: a[1])
        for h, sh in PK[k]:
            d = abs(G[k] + h - yp)
            if d < t and not (sh < .35 and (len(r) < 4 and sure or (len(r) < 4 or c < 40) and ss > .45 and hs < h - 1.2 and not q.get('mw'))) and (best is None or sh - .5 * d / t > best[0]): best = (sh - .5 * d / t, G[k] + h)
        if best is None:
            miss += 1
            if len(r) == 1 and ss > .4 and G[k] + hs < yp - max(1.2, .8 * t): low.append((float(m[k]), float(G[k] + hs)))
            if miss > 6: break
            continue
        yn = best[1]; sl = .6 * sl + .4 * (yn - y) / ds; y = yn; s = float(m[k]); miss = 0; r.append((max(s, .01), y, MEAS)); gr = gr + 1 if y - G[k] < .35 else 0
        if gr >= 3: return r[:len(r) - 2], 'ground'
    if len(r) == 1:
        if len(low) >= 2: q['low'] = low[0][1]; return r, 'cliff'
        return r, 'blind' if seen < 3 else 'lost'
    return r, 'end' if m[-1] - s < 3 else 'lost'
def sure_place(b):    # (metres behind the end, height, gradient there) of the last place of the line that the scan confirms, or of its beginning
    d = confirmed(b); back = d if d is not None else float(b['m'][-1]); yb = float(np.interp(back, b['m'], b['y'])); far = min(back + 15, float(b['m'][-1])); return back, yb, (yb - float(np.interp(far, b['m'], b['y']))) / (far - back) if far - back > 4 else 0., d
# ---- nodes of the map at which the lines give two heights (joints.py): footbridges that lie on the tracks between raised ends, stairs that do not reach their deck, floors of car parks
def along(Ls):        # the scan along lines, a place every STEP metres: {line: dict(m, x, z, G, PK, NP)}
    S_ = []; R = {}; own = 0
    for i in Ls: o = OUT[i]; s = o['s'] - o['s'][0]; m = np.unique(np.r_[np.arange(0, s[-1], STEP), s[-1]]); R[i] = dict(m=m, first=own); S_.append(np.column_stack([np.interp(m, s, o['x']), np.interp(m, s, o['z'])])); own += len(m)
    if not own: return R
    G_, PK, NP, code = surfaces(np.concatenate(S_))
    for i in Ls: q = R[i]; r = slice(q['first'], q['first'] + len(q['m'])); q.update(G=G_[r], PK=PK[r], NP=NP[r])
    return R
def near(q, y, d=1.3, sh=.35):      # height of the scanned surface next to y at every place (nan: none)
    r = np.full(len(q['m']), np.nan)
    for k, (g, pk) in enumerate(zip(q['G'], q['PK'])):
        c = [(abs(g + h - y[k]) - .8 * a, g + h) for h, a in pk or () if a >= sh and abs(g + h - y[k]) < d] if np.isfinite(g) else []
        if c: r[k] = min(c)[1]
    return r
def snap(J, SC, old):  # lines with new heights take those of the scan where it shows a surface within 1.3 m of them; at a node that they share with other lines all of them get the same
    c = collections.Counter(); COR = {}
    for i in SC: o = OUT[i]; s = o['s'] - o['s'][0]; q = SC[i]; y = np.interp(q['m'], s, o['y']); r = near(q, y) - y; q['r'] = r; q['ch'] = np.interp(q['m'], s, np.abs(o['y'] - old[i])) > .02
    def at_node(i, k): q = SC[i]; s = float(OUT[i]['s'][k] - OUT[i]['s'][0]); a = int(np.argmin(np.abs(q['m'] - s))); return q['r'][a] if abs(q['m'][a] - s) < 1.5 and q['ch'][a] else np.nan
    for i, q in SC.items():
        o = OUT[i]; s = o['s'] - o['s'][0]; r, m = q['r'], q['m']; e = np.isfinite(r) & q['ch']
        if e.sum() < 3 and not (e.sum() and e.all()): c['not seen'] += 1; continue
        w = np.exp(-.5 * ((m[:, None] - m[e][None]) / 3.) ** 2); d = np.abs(m[:, None] - m[e][None]).min(1); cor = (w @ r[e]) / np.maximum(w.sum(1), 1e-12) * (w.sum(1) > 1e-9); cor = np.where(d > 6, cor * np.clip(1 - (d - 6) / 6, 0, 1), cor) * q['ch']; cv = np.interp(s, m, cor)
        for k, W_ in J.N.get(i, ()):
            same = [(a, b) for a, b in W_ if abs(OUT[a]['y'][b] - o['y'][k]) < .3]
            if not same: continue
            v = [at_node(a, b) if a in SC else np.nan for a, b in same + [(i, k)]]; pin = float(np.mean(v)) if np.isfinite(v).all() else 0.; COR.setdefault((i, k), pin)
        P_ = sorted((k, COR[(i, k)]) for k in range(len(s)) if (i, k) in COR)
        for k, pin in P_: t = np.clip(1 - np.abs(s - s[k]) / 5., 0, 1); cv = cv + (pin - cv[k]) * t if len(P_) < 2 or True else cv
        for k, pin in P_: cv[k] = pin
        q['cv'] = cv; ds = np.interp(s, m, d); q['ok'] = ds < 3.6; c['taken from the scan'] += 1
    for i, q in SC.items():
        if 'cv' not in q: continue
        o = OUT[i]; o['y'] = np.array(o['y'], float) + q['cv']; g = q['ok'][:-1] & q['ok'][1:]; g = np.r_[g, g[-1]] & (np.abs(o['y'] - old[i]) > .02); o['sc'][g] = MEAS; o['cf'][g] = .8
    return dict(c)
AISLE = [i for i, o in enumerate(OUT) if o['g'] == 1 and o['id'] in WID and W[WID[o['id']]]['t'].get('service') == 'parking_aisle']; LIFTS, APART = joints.lifts(), joints.apart()
old = {i: np.array(o['y'], float) for i, o in enumerate(OUT)}; keep_ = {i: {k: np.array(o[k]) for k in ('y', 'k', 'sc', 'cf')} for i, o in enumerate(OUT) if o['g'] in (1, 2, 3)}
JO = joints.Joints(OUT, ground.z15, LIFTS, APART, AISLE); print('nodes with two heights (1 m and more)', len(JO.left(1.)), 'raised', JO.raise_()); SC = along(sorted(JO.changed)); back = []
for i in sorted(SC):   # the scan along the raised lines: a bridge that it shows on the ground goes back
    q = SC[i]; o = OUT[i]; s = o['s'] - o['s'][0]; hi = np.isfinite(near(q, np.interp(q['m'], s, o['y']))); lo = np.isfinite(near(q, np.interp(q['m'], s, old[i]), .6, .6)) & (np.interp(q['m'], s, o['y'] - old[i]) > 1.6); n = int((q['NP'] >= 6).sum()); bad = n >= 3 and lo.sum() >= .6 * n and hi.sum() <= .15 * n
    if bad: back.append(i)
    print('   raised', o['id'], o['nm'] or '', 'BT'[o['br'] - 1] if o['br'] else '-', (round(float(o['x'][len(s) // 2])), round(float(o['z'][len(s) // 2]))), '%.0f m' % s[-1], 'from %.1f to %.1f' % (np.median(old[i]), np.median(o['y'])), 'places %d with points %d, surface there %d, on the old height %d' % (len(q['m']), n, hi.sum(), lo.sum()), 'BACK' if bad else '')
for i in back: OUT[i].update(keep_[i]); del SC[i]; JO.changed.pop(i)
print('raised lines', len(SC), 'back on the ground', len(back), snap(JO, SC, old), '%.0f s' % (time.time() - t0), flush=True)
# ---- what has a height
have = collections.defaultdict(list)     # way -> [metres from, to, line] that already have a height
P = []; Q = []
def foot(w, x, z):       # place of (x, z) on way w: metres along, distance
    q = w['n']; px, pz = X[q], Z[q]; vx, vz = np.diff(px), np.diff(pz); l2 = np.maximum(vx * vx + vz * vz, 1e-9); t = np.clip(((x - px[:-1]) * vx + (z - pz[:-1]) * vz) / l2, 0, 1); d = np.hypot(px[:-1] + vx * t - x, pz[:-1] + vz * t - z); j = int(np.argmin(d)); return float(w['s'][j] + t[j] * np.sqrt(l2[j])), float(d[j])
for i, o in enumerate(OUT):
    m = np.isfinite(o['y'])
    if m.any(): P.append(np.column_stack([o['x'][m], o['z'][m]])); Q.append(np.column_stack([o['y'][m], np.full(m.sum(), i), o['k'][m]]))
    if o['g'] in (1, 2, 3) and o['id'] in WID:
        w = W[WID[o['id']]]; a, b = foot(w, o['x'][0], o['z'][0])[0], foot(w, o['x'][-1], o['z'][-1])[0]
        if b < a: a, b = b, a                       # closed ways and pieces that run round a loop: taken whole
        if b - a < .5 * o['s'][-1]: a, b = 0., float(w['s'][-1])
        have[WID[o['id']]].append((a, b, i))
P = np.concatenate(P); Q = np.concatenate(Q); T = cKDTree(P); print('lines', len(OUT), 'ways', len(W), 'points', len(P), '%.0f s' % (time.time() - t0), flush=True)
# ---- the lines that come out of it
RC = {20: 'trunk', 22: 'primary', 24: 'secondary', 26: 'tertiary', 28: 'minor', 29: 'service', 30: 'track', 31: 'raceway'}; SUB = {40: 'footway', 41: 'path', 42: 'pedestrian', 43: 'cycleway', 44: 'corridor', 45: 'bridleway', 46: 'platform', 48: 'steps'}
def head_of(w):       # the attributes of a line, as in lines.py
    t = W[w]['t']; c = W[w]['c']; lay = max(-9, min(9, intlayer(t['layer']))) if 'layer' in t else -1 if on(t.get('tunnel')) and t['tunnel'] not in ('building_passage', 'covered', 'passage', 'avalanche_protector') else 1 if on(t.get('bridge')) else 0
    return dict(g=3 if c == 48 else 2 if c >= 40 else 1, c=c, cls='path' if c >= 40 else RC.get(c, RC.get(c - 1)), sub=SUB.get(c, 'path') if c >= 40 else None, id=W[w]['id'], w=w, lay=lay, br=1 if on(t.get('bridge')) else 2 if on(t.get('tunnel')) else 0, ow=1 if t.get('oneway') in ('yes', '1', 'true') or t.get('junction') == 'roundabout' else -1 if t.get('oneway') == '-1' else 0, ramp=int(c in (21, 23, 25, 27)), nm=t.get('name') or t.get('bridge:name'), wf=False)
def inside(w):        # a passage on an upper floor: it stays there
    t = W[w]['t']; l = str(t.get('level', '')).replace(',', ';').split(';'); v = []
    for a in l:
        try: v.append(float(a))
        except ValueError: pass
    return W[w]['c'] >= 40 and (W[w]['c'] == 44 or on(t.get('indoor')) or bool(v) and min(v) > 0)
NEW = []; NP_ = [[], []]; uid = -1000; LOGF = []; PLOT = []
def height_of_line(x, z, near, skip):      # of a line at the place, nearest in height to `near`
    c = [Q[r, 0] for r in T.query_ball_point([x, z], 1.) if int(Q[r, 1]) not in skip]
    if NP_[0]: a = np.concatenate(NP_[0]); y = np.concatenate(NP_[1]); c += y[np.hypot(a[:, 0] - x, a[:, 1] - z) < 1.].tolist()
    return min(c, key=lambda v: abs(v - near)) if c else None
def finish(q):        # heights along the whole path: metres, heights, sources, kinds; and how it ended
    prof, how = follow(q); m, G = q['m'], q['G']; L = float(m[-1]); s, y = prof[-1][0], prof[-1][1]; c = q['c']; road = c < 40; pe = np.cumsum([p[3] for p in q['path']]); wy = lambda t: q['path'][min(int(np.searchsorted(pe, t)), len(pe) - 1)][0]; R = [(a, b, e, 3) for a, b, e in prof]; g = lambda t: float(np.interp(t, m[np.isfinite(G)], G[np.isfinite(G)])) if np.isfinite(G).any() else y - 9
    if how == 'ground': return R, how
    if how == 'end' and q['why'] != 'meets': return R, 'end' if y - g(s) > .6 else 'ground'
    ym = height_of_line(q['sx'][-1], q['sz'][-1], y, {q['line']}) if q['why'] == 'meets' else None; rest = L - s; steep = .16 if road else .8 if W[wy(L)]['c'] == 48 else .25
    if ym is not None and ym - g(L) > .6 and rest < (60 if road else 40) and abs(ym - y) <= steep * rest + .25:      # a short gap between two raised pieces
        return R + [(L, ym, INTER, 3)] if rest > .3 else R[:-1] + [(L, ym, INTER, 3)], 'joined'
    if not road and how != 'end' and inside(wy(s + .5)):
        e = s
        for p, t in zip(q['path'], pe):
            if t > s + .4 and not inside(p[0]): break
            if t > s + .4: e = float(t)
        return R[:-1] + [(s, y, R[-1][2], 10), (e, y, ASSUMED, 10)], 'upper floor'
    if how == 'cliff' and (y - g(s) > 1.2 or not road) or not road and (how == 'lost' and len(prof) == 1 or y - g(s) > 3.2): return R, 'cut'
    k = int(np.searchsorted(m, s + .01)); t = s; yy = y; n0 = len(R)       # down with the gradient of the class
    def low(i):       # the scan shows the street on the ground there and nothing that could be a ramp
        if i >= len(m) or not np.isfinite(G[i]) or q['NP'][i] < 6 or not q['PK'][i]: return False
        h, sh = max(q['PK'][i], key=lambda a: a[1]); return abs(h) < .6 and sh >= .45 and not any(.8 < h and G[i] + h < y + 1 for h, _ in q['PK'][i])
    for i in range(k, len(m)):      # where the ramp must have reached it, steeper than usual if need be
        if low(i) and low(i + 1) and low(i + 2) and y - G[i] <= (.16 if road else .8 if W[wy(m[i])]['c'] == 48 else .4) * (m[i] - s):
            if y - G[i] > (grade(W[wy(m[i])]['c']) if road else .10) * .8 * (m[i] - s): return R + [(float(m[i]), float(G[i]), INTER, 3)], 'down'
            break
    while k < len(m):
        w = W[wy(m[k])]['c']; d = grade(w) if road or w == 48 else .10
        if m[k] - s < 9: d *= .6
        yy = yy - d * (m[k] - t) if np.isfinite(G[k]) else yy; t = float(m[k])
        if np.isfinite(G[k]) and G[k] - yy > .6 + (.2 if road else .8 if w == 48 else .4) * (m[k] - m[max(0, k - 1)]): return R[:n0], 'cut'      # a wall: the ground of the survey is a deck above the way there
        if np.isfinite(G[k]) and yy <= G[k] + .05: R.append((t, float(G[k]), ASSUMED, 3)); return R, 'down'
        R.append((t, yy, ASSUMED, 3)); k += 1
    to = ym if ym is not None else g(L)          # the way is too short for that: straight down (or up) to its end if that is not too steep
    if rest > 1 and abs(to - y) <= steep * rest: return R[:n0] + [(L, to, INTER if ym is not None else ASSUMED, 3)], 'joined' if ym is not None and ym - g(L) > .6 else 'down'
    return R, 'end' if yy - g(L) > .6 else 'down'
def emit(q, R, how):  # -> new lines, their nodes that are still above the ground
    global uid
    S = np.array([r[0] for r in R]); Y = np.array([r[1] for r in R]); SC = np.array([r[2] for r in R]); KK = np.array([r[3] for r in R]); end = S[-1]; m, G = q['m'], np.where(np.isfinite(q['G']), q['G'], -99.)
    if end < 1: return []
    if len(S) > 4:    # the measured surface has a noise of some centimetres: weighted mean over 5 m, ends stay
        d = np.exp(-.5 * ((S[:, None] - S[None]) / 2.5) ** 2); Ys = (d @ Y) / d.sum(1); w = np.clip(np.minimum(S - S[0], S[-1] - S) / 4, 0, 1); Y = Y + (Ys - Y) * w * (KK != 10)
    lands = how in ('ground', 'down'); g15 = ground.z15(np.interp(S, m, q['sx']), np.interp(S, m, q['sz'])); g15 = np.where(np.isfinite(g15), g15, np.interp(S, m, G))
    if lands: w = np.clip(1 - (end - S) / min(8., end), 0, 1); Y = Y + (g15[-1] - Y[-1]) * w * w * (3 - 2 * w)
    out = []; nodes = []; a = 0.; vid = q['v']
    for w, s0, sg, l in q['path']:
        b = min(a + l, end)
        if b - a < .3: break
        x, z, v, r = piece(w, s0, sg, b - a); t = np.unique(np.round(np.r_[r + a, S[(S > a + .4) & (S < b - .4)]], 3)); keep = np.r_[True, np.diff(t) > .12]; t = t[keep]; t[-1] = b; n = len(t)
        if n < 2: break
        px, pz = np.interp(t - a, r, x), np.interp(t - a, r, z); y = np.interp(t, S, Y); j = np.clip(np.searchsorted(S, t + 1e-6), 1, len(S) - 1); sc = np.maximum(SC[j], SC[j - 1] * 0 + 1); gap = S[j] - S[j - 1]; sc = np.where((sc == MEAS) & (gap > 5.2), INTER, sc); k = KK[j].copy(); gg = np.interp(t, m, G); k = np.where((k == 3) & (y - gg < .25), 0, k)
        o = head_of(w); vv = np.full(n, -1, np.int64); vv[0] = vid; uid -= 1; vid = uid; vv[-1] = vid; ed = q['edge'] if W[w]['c'] == q['c'] else (np.nan,) * 4
        o.update(x=px, z=pz, y=y.astype(float), s=t - a, k=k.astype(np.uint8), sc=sc.astype(np.uint8), cf=np.where(sc == MEAS, .85, np.where(sc == INTER, .6, .3)).astype(np.float32), v=vv, l=np.full(n, ed[0], np.float32), r=np.full(n, ed[1], np.float32), wl=np.full(n, ed[2], np.float32), wr=np.full(n, ed[3], np.float32), hl=np.zeros(n, np.uint8), hr=np.zeros(n, np.uint8), cs=np.full(n, np.nan, np.float32), new=how)
        ni = len(OUT) + len(NEW)
        if sg < 0:    # the points of a line run as those of the way
            for c_ in ('x', 'z', 'y', 'v', 'l', 'r', 'wl', 'wr', 'hl', 'hr', 'cs'): o[c_] = o[c_][::-1].copy()
            for c_ in ('k', 'sc', 'cf'): o[c_] = np.r_[o[c_][:-1][::-1], o[c_][0]]
            o['l'], o['r'] = o['r'], o['l']; o['wl'], o['wr'] = o['wr'], o['wl']; o['s'] = o['s'][-1] - o['s'][::-1]
        NEW.append(o); have[w].append((min(s0, s0 + sg * (b - a)), max(s0, s0 + sg * (b - a)), ni)); NP_[0].append(np.column_stack([o['x'], o['z']])); NP_[1].append(o['y'])
        for vn, xn, zn, rn in zip(v, x, z, r):
            if vn < 0: continue
            yn = float(np.interp(rn + a, S, Y)); gn = float(np.interp(rn + a, m, G)); kn = int(KK[min(int(np.searchsorted(S, rn + a)), len(KK) - 1)])
            if yn - gn > .6 and kn != 10: nodes.append((int(vn), float(xn), float(zn), yn, W[w]['c'], int(SC[min(int(np.searchsorted(S, rn + a)), len(SC) - 1)]), ni, w))
        a += l
        if a >= end - .05: break
    return nodes
# ---- round 0: the ends of all lines; then the plain ways at the nodes of the new pieces
def cand(w, s, sg, x, z, y, sc, li, v, edge, i0=1): return dict(i0=i0, w=w, s=s, sg=sg, x=x, z=z, y=y, c=W[w]['c'], sc=sc, line=li, v=v, edge=edge)
def ends_of_lines():
    E = []
    for i, o in enumerate(OUT):
        if o['g'] not in (1, 2, 3, 4) or len(o['x']) < 2 or o['id'] not in WID: continue
        n = len(o['x'])
        for e in (0, 1):
            j = n - 1 if e else 0; k = int(o['k'][n - 2] if e else o['k'][0])
            if k not in UP or not np.isfinite(o['y'][j]): continue
            a = max(0, n - 4) if e else min(n - 1, 3); d = np.array([o['x'][j] - o['x'][a], o['z'][j] - o['z'][a]]); E.append((i, e, j, d / max(1e-6, np.hypot(*d))))
    X_ = np.array([OUT[i]['x'][j] for i, e, j, d in E]); Z_ = np.array([OUT[i]['z'][j] for i, e, j, d in E]); o_ = np.argsort(sheet_code(*w2p(X_, Z_)), kind='stable'); g = np.zeros(len(E))
    for a in range(0, len(o_), 400): q = o_[a:a + 400]; g[q] = gnd(X_[q], Z_[q])
    print('raised ends', len(E), '%.0f s' % (time.time() - t0), flush=True); return E, g
if CACHE and os.path.exists(WK + 'descend_ends.pkl'): E, g = pickle.load(open(WK + 'descend_ends.pkl', 'rb'))
else: E, g = ends_of_lines(); pickle.dump((E, g), open(WK + 'descend_ends.pkl', 'wb'), 4)
c = collections.Counter(); A = []
for (i, e, j, d), gy in zip(E, g):
    o = OUT[i]; q = dict(x=float(o['x'][j]), z=float(o['z'][j]), y=float(o['y'][j]), i=i)
    if not q['y'] - gy > .6: c['on the ground'] += 1; continue
    if goes_on(q): c['another line goes on'] += 1; continue
    w = WID[o['id']]; s, dd = foot(W[w], q['x'], q['z'])
    if dd > 1.5: c['not on its way'] += 1; continue
    if int(o['v'][j]) < 0 if 'v' in o else True:
        uid -= 1; vid = uid
        if 'v' in o: o['v'][j] = vid
    else: vid = int(o['v'][j])
    ed = tuple(float(o[k][j]) if k in o else np.nan for k in ('l', 'r', 'wl', 'wr')); ed = ed if e else (ed[1], ed[0], ed[3], ed[2]); L_ = float(W[w]['s'][-1]); xx, zz, _v, _r = piece(w, max(0., min(s, L_ - .5)), 1, min(.5, L_)); sg = 1 if (xx[-1] - xx[0]) * d[0] + (zz[-1] - zz[0]) * d[1] > 0 else -1; rest = L_ - s if sg > 0 else s; sc = int(o['sc'][max(0, j - 1)] if e else o['sc'][0]); n0 = len(A)
    if rest > .6:
        if o['g'] != 4 and free(w, s, sg) > .6: A.append(cand(w, s, sg, q['x'], q['z'], q['y'], sc, i, vid, ed, 0)); A[-1]['mw'] = o['g'] == 4
    else:
        v = int(W[w]['n'][-1 if sg > 0 else 0])
        for a, s_, g_, l, p in options(v, {w}, fam(o['c'])):
            if fam(o['c']) == 1 and fam(W[a]['c']) != 1: continue
            A.append(cand(a, s_, g_, q['x'], q['z'], q['y'], sc, i, vid, ed if W[a]['c'] == o['c'] and float(p @ d) > .5 else (np.nan,) * 4, 0)); A[-1]['mw'] = o['g'] == 4
    c['the map goes on' if len(A) > n0 else 'the map ends here'] += 1
print(dict(c), 'ways to follow', len(A), '%.0f s' % (time.time() - t0), flush=True)
J = json.load(open(L + 'data/sheets_grd50.json')); ALL = set(J['23ku']) | set(J['tama']); st = collections.Counter(); km = collections.Counter()
# bridges in the hills outside the scan: heights put in between other bridges miss the valley. Both ends of the bridge get the ground of the approach, the approach runs into the ground within 12 m
EP = collections.defaultdict(list)
for i, o in enumerate(OUT):
    if o['g'] in (1, 2, 3):
        for e in (0, -1): EP[(round(float(o['x'][e])), round(float(o['z'][e])))].append((i, e))
def touching(x, z): return [(i, e) for a in (-1, 0, 1) for b in (-1, 0, 1) for i, e in EP.get((round(x) + a, round(z) + b), ()) if abs(OUT[i]['x'][e] - x) < .3 and abs(OUT[i]['z'][e] - z) < .3]
moved = set()
REASON = ['']
def rebase(i):
    seen = {i}; todo = [i]; part = {}      # part: approaches that the scan has measured farther on: (line, end) -> number of points up to the first measured one
    while todo:
        o = OUT[todo.pop()]
        for e in (0, -1):
            for a, f in touching(o['x'][e], o['z'][e]):
                if a in seen or abs(OUT[a]['y'][f] - o['y'][e]) > .5: continue
                p = OUT[a]; me = np.nonzero(p['sc'][:-1] < INTER)[0]
                if not np.isin(p['k'], (0, 2, 3, 8)).all(): REASON.append('a neighbour of another kind'); return False
                if len(me):
                    n = int(me[0]) if f == 0 else len(p['x']) - 2 - int(me[-1])
                    if p['br'] or n < 1: REASON.append('a measured neighbour'); return False
                    part[(a, f)] = n; continue
                seen.add(a); todo.append(a)
        if len(seen) > 12: REASON.append('too many lines'); return False
    if any((a, 0) in part and (a, -1) in part for a, _ in part): REASON.append('a measured neighbour'); return False
    B_ = [a for a in seen if OUT[a]['br'] == 1]; Ap = [a for a in seen if OUT[a]['br'] != 1]
    if not B_ or sum(float(OUT[a]['s'][-1]) for a in B_) > 160 or any(OUT[a]['br'] == 2 for a in seen): REASON.append('no bridge' if not B_ else 'long bridge or tunnel'); return False
    if any((OUT[a]['sc'] < INTER).any() for a in seen): REASON.append('measured parts'); return False
    G = {a: ground.z15(OUT[a]['x'], OUT[a]['z']) for a in seen}
    if any(not np.isfinite(v).all() for v in G.values()): REASON.append('no ground'); return False
    top = {}
    for b in B_:
        for e in (0, -1):
            x, z = OUT[b]['x'][e], OUT[b]['z'][e]; v = [float(G[b][e])]
            for a, f in touching(x, z):
                if a in Ap or (a, f) in part: s = OUT[a]['s'] if f == 0 else OUT[a]['s'][-1] - OUT[a]['s']; v.append(float((G[a] if a in G else ground.z15(OUT[a]['x'], OUT[a]['z']))[s <= 10.5].max()))
            top[(round(float(x), 1), round(float(z), 1))] = max(v)
    for a in seen:
        o = OUT[a]; s = o['s']; L_ = float(s[-1]); k0, k1 = ((round(float(o['x'][e]), 1), round(float(o['z'][e]), 1)) for e in (0, -1)); o['y'] = np.array(o['y'], float)
        if a in B_: o['y'] = top[k0] + (top[k1] - top[k0]) * s / max(L_, 1e-6)
        else:
            y = G[a].astype(float)
            if k0 in top: y = y + (top[k0] - G[a][0]) * np.clip(1 - s / min(12., L_), 0, 1)
            if k1 in top: y = y + (top[k1] - G[a][-1]) * np.clip(1 - (L_ - s) / min(12., L_), 0, 1)
            o['y'] = y; o['k'] = np.where(y - G[a] > .3, 3, 0).astype(np.uint8)
        o['sc'] = np.full(len(s), INTER, np.uint8); o['cf'] = np.full(len(s), .3, np.float32); moved.add(a)
    for (a, f), n in part.items():      # from the bridge to the first measured point
        o = OUT[a]; g = ground.z15(o['x'], o['z']); s = o['s'] if f == 0 else o['s'][-1] - o['s']; r = np.arange(0, n + 1) if f == 0 else np.arange(len(s) - 1 - n, len(s)); q = r[-1] if f == 0 else r[0]; far = float(s[q]); kk = (round(float(o['x'][f]), 1), round(float(o['z'][f]), 1)); o['y'] = np.array(o['y'], float)
        yn = g[r] + (o['y'][q] - g[q]) * s[r] / far; yn = yn + (top.get(kk, float(g[f])) - g[f]) * np.clip(1 - s[r] / min(12., far), 0, 1); o['y'][r] = yn; c_ = r[:-1]; o['k'][c_] = np.where(yn[:-1] - g[c_] > .3, 3, 0); o['cf'][c_] = .3
    return True
# the road in front of a tunnel: its height was put between the two mouths of the tunnel, the scan or the ground shows where it really lies. The tunnel turns with its mouth
def portal(li, Q_, ye):
    if ye is None: return False
    o = OUT[li]; e = abs(o['x'][-1] - Q_[0]['x']) + abs(o['z'][-1] - Q_[0]['z']) < 1; f = 0 if e else -1; T_ = [(a, b) for a, b in touching(o['x'][f], o['z'][f]) if a != li and OUT[a]['br'] == 2]
    if not T_ or float(o['s'][-1]) > 40: return False
    a, b = T_[0]; p = OUT[a]; old = float(o['y'][f]); q = Q_[0]; m = q['m']; k = min(int(np.searchsorted(m, 20.)), len(m) - 1); sl = float(np.clip((q['G'][k] - q['G'][0]) / max(m[k], 1.), -.06, .06)) if np.isfinite(q['G'][k]) else 0.; t = np.abs(o['s'] - o['s'][-1 if e else 0]); new = ye - sl * float(t.max()); L_ = float(p['s'][-1]); w = np.clip(1 - (p['s'] if b == 0 else L_ - p['s']) / max(L_, 1e-6), 0, 1)
    o['y'] = ye - sl * t; o['k'] = np.zeros(len(t), np.uint8); o['sc'][:] = INTER; o['cf'][:] = .5; p['y'] = np.array(p['y'], float) + (new - old) * w; print('   front of a tunnel', o['id'], o['nm'], 'height before %.1f now %.1f' % (q['y'], ye), 'tunnel', p['id'], '%.0f m' % L_)
    for v in Q_: v['y'] = ye
    return True
# the same over several lines: everything around the open end that no scan point has measured is put again between the places that are sure and the surface ahead (even gradients on the network)
def relax(li, Q_, ye, far=70.):
    from scipy.sparse import coo_matrix
    from scipy.sparse.linalg import spsolve
    Lset = {li: 0.}; todo = [li]
    while todo:
        a = todo.pop(); o = OUT[a]; ln = float(o['s'][-1])
        if Lset[a] + ln > far: continue
        for e in (0, -1):
            j = 0 if e == 0 else len(o['x']) - 1; sg = min(j, len(o['sc']) - 1) if e == 0 else len(o['sc']) - 2
            if o['sc'][max(0, sg)] == MEAS and a != li: continue
            for b, f in touching(o['x'][e], o['z'][e]):
                if b not in Lset and OUT[b]['g'] in (1, 2, 3) and OUT[b]['br'] != 2 and abs(OUT[b]['y'][f] - o['y'][e]) < .5 and OUT[b]['k'][0] != 10: Lset[b] = Lset[a] + ln; todo.append(b)
        if len(Lset) > 40: return 'many lines'
    ID = {}; idx = []; fix = {}; ea, eb, ew = [], [], []; val = {}
    def node(x, z, y):
        for k in ID.get((round(float(x)), round(float(z))), ()):
            if abs(val[k][0] - x) < .35 and abs(val[k][1] - z) < .35 and abs(val[k][2] - y) < .6: return k
        k = len(val); val[k] = (float(x), float(z), float(y)); ID.setdefault((round(float(x)), round(float(z))), []).append(k)
        return k
    for a in Lset:
        o = OUT[a]; n = len(o['x']); r = []
        for j in range(n):
            if j in (0, n - 1): k = node(o['x'][j], o['z'][j], o['y'][j])
            else: k = len(val); val[k] = (float(o['x'][j]), float(o['z'][j]), float(o['y'][j]))
            r.append(k)
            if j < n - 1 and o['sc'][j] == MEAS or j and o['sc'][j - 1] == MEAS: fix[k] = float(o['y'][j])
        idx.append((a, r))
        for j in range(n - 1): ea.append(r[j]); eb.append(r[j + 1]); ew.append(1 / max(.3, float(o['s'][j + 1] - o['s'][j])))
    # the ends of the set that hang on other lines stay; the open end gets the surface ahead
    for a, r in idx:
        o = OUT[a]
        for e in (0, -1):
            if any(b not in Lset and abs(OUT[b]['y'][f] - o['y'][e]) < .5 for b, f in touching(o['x'][e], o['z'][e])): fix.setdefault(r[e], float(o['y'][e]))
    for q in Q_[:1]:
        k = min(val, key=lambda i: abs(val[i][0] - q['x']) + abs(val[i][1] - q['z'])); fix[k] = ye
    n = len(val); free_ = [i for i in range(n) if i not in fix]
    if len(fix) < 2: return 'nothing sure around'
    ea, eb, ew = np.array(ea), np.array(eb), np.array(ew); Lp = coo_matrix((np.r_[ew, ew, -ew, -ew], (np.r_[ea, eb, ea, eb], np.r_[ea, eb, eb, ea])), shape=(n, n)).tocsr(); y = np.array([val[i][2] for i in range(n)])
    for k, v in fix.items(): y[k] = v
    if free_: f_ = np.array(sorted(fix)); u = np.array(free_); y[u] = spsolve((Lp[u][:, u]).tocsc(), -Lp[u][:, f_] @ y[f_])
    sl = np.abs(y[ea] - y[eb]) * ew; road = OUT[li]['c'] < 40; ch = np.abs(y - np.array([val[i][2] for i in range(n)])) > .05; bad = sl[ch[ea] | ch[eb]].max() if (ch[ea] | ch[eb]).any() else 0
    if not np.isfinite(y).all() or bad > (.25 if road else .8 if OUT[li]['c'] == 48 else .35): return 'steep'
    for a, r in idx:
        o = OUT[a]; yn = y[np.array(r)]; m = np.abs(yn - o['y']) > .02; o['y'] = np.array(o['y'], float); o['y'][:] = yn
        if m.any(): o['cf'][m] = np.minimum(o['cf'][m], .5)
    for q in Q_: q['y'] = ye; q['sc'] = INTER
    return None
# the last metres of a line whose end no scan point confirms: bent to the surface that the scan shows ahead (the ground, or a ramp a little lower)
def settle(A):
    grp = collections.defaultdict(list); c = collections.Counter()
    for q in A:
        if q['i0'] == 0: grp[(q['line'], round(q['x'], 1), round(q['z'], 1))].append(q)
    for (li, _a, _b), Q_ in grp.items():
        o = OUT[li]
        if o['g'] == 4: continue
        back, yb, sl, d = sure_place(Q_[0]['B'])
        if d is not None and d <= 2.6:
            for q in Q_: q['sl'] = sl
            c['confirmed'] += 1; continue
        best = None
        for q in Q_:
            r, how = follow(q, (back, yb, sl))
            if len(r) > 1: v = (2, len(r), yb + (r[1][1] - yb) * back / (back + r[1][0]))
            elif how == 'cliff': v = (1, 0, q['low'])
            else: continue
            if best is None or v[:2] > best[:2]: best = v + (how,)
        if best is None:
            if d is None and (o['sc'] >= INTER).all() and np.isfinite(Q_[0]['G'][0]) and Q_[0]['y'] - Q_[0]['G'][0] > 1.2 and portal(li, Q_, float(Q_[0]['G'][0])): c['front of a tunnel'] += 1
            else: c['nothing ahead'] += 1
            continue
        ye = best[2]
        if (o['sc'] >= INTER).any() and portal(li, Q_, ye if best[0] == 1 else None): c['front of a tunnel'] += 1; continue
        drop = abs(yb - ye); lim = (.3 if o['c'] < 40 else .8 if o['c'] == 48 else .35) * back + .3
        if drop > lim:
            why_ = relax(li, Q_, ye)
            if why_ is None: c['bent over several lines'] += 1; continue
            c['too steep (%s), %s' % (best[3], why_)] += 1; STEEP.append((round(Q_[0]['x'], 1), round(Q_[0]['z'], 1), o['id'], round(yb, 1), round(ye, 1), round(back, 1), why_, o['nm'])); continue
        s = o['s'] - o['s'][0]; L_ = float(s[-1]); e = abs(o['x'][-1] - Q_[0]['x']) + abs(o['z'][-1] - Q_[0]['z']) < 1; t = L_ - s if e else s; m = t < back - 1e-6; o['y'] = np.array(o['y'], float); o['y'][m] = ye + (yb - ye) * t[m] / back; o['sc'][m] = INTER; o['cf'][m] = .6
        for q in Q_: q['y'] = ye; q['sc'] = INTER
        c['bent to %s' % ('the ground' if best[0] == 1 else 'the surface ahead')] += 1
    print('ends without confirmation', dict(c))
    for a in STEEP[:60]: print('   steep', *a)
STEEP = []
def shows(q, n=12): return any(abs(g + h - q['y']) < 1 and sh >= .35 for g, pk in zip(q['G'][:n], q['PK'][:n]) for h, sh in pk or ())      # the scan shows a strong surface at the height of the end
for rnd in range(5):
    for q in A: q['path'], q['why'] = walk(q['w'], q['s'], q['sg'])
    A = [q for q in A if q['path']]
    if not A: break
    print('round', rnd, 'ways', len(A)); sample(A)
    if rnd == 0:
        behind(A)
        lack = collections.Counter()
        for q in A:
            n = 41 if q['c'] < 40 else 25; bad = q['NP'][:n] < 5
            for cc in q['code'][:n][bad]: lack[sheet_name(cc)] += 1
        w2 = [[n, v] for n, v in lack.most_common() if n in ALL and not os.path.exists(WK + 'pts2/' + n + '.npz')]; json.dump(w2, open(WK + 'want2.json', 'w')); print('sheets without points along these ways', len(w2)); pickle.dump(dict(A=A), open(WK + 'descend0.pkl', 'wb'), 4)
        if WANT: sys.exit()
        nb = 0
        for q in A:
            if OUT[q['line']]['g'] == 4 or q['sc'] < INTER or q['y'] - q['G'][0] < 1.2 or shows(q) or sheet_name(q['code'][0]) in ALL and not (q['NP'][:12] >= 6).any(): continue
            if q['line'] in moved or rebase(q['line']): nb += 1; q['done'] = True
        why = collections.Counter()
        for q in A:           # no scan of the structure itself, but the scan shows that the way beyond its end lies on the ground
            if q.get('done') or OUT[q['line']]['g'] == 4 or q['sc'] < INTER and confirmed(q['B']) is not None or follow(q, sure_place(q['B'])[:3])[1] != 'cliff' or q['y'] - q['G'][0] < 1.2: continue
            if q['line'] in moved or rebase(q['line']): nb += 1; q['done'] = True
            else:
                why[REASON[-1]] += 1
                if q['y'] - q['G'][0] > 3: print('   not rebased', round(q['x'], 1), round(q['z'], 1), OUT[q['line']]['id'], 'above', round(q['y'] - q['G'][0], 1), REASON[-1], OUT[q['line']]['nm'])
        print('ends of bridges in the hills set to the ground', nb, 'lines', len(moved), 'not:', dict(why)); A = [q for q in A if not q.get('done')]; settle(A)
    nxt = []
    for q in sorted(A, key=lambda q: -(q['y'] - (q['G'][0] if np.isfinite(q['G'][0]) else 0))):
        if np.isfinite(q['G'][0]) and q['y'] - q['G'][0] < .5: st['on the ground now'] += 1; continue
        p, why = walk(q['w'], q['s'], q['sg'])
        if not p: st['taken by another one'] += 1; continue
        if [a[:3] for a in p] != [a[:3] for a in q['path']][:len(p)]: nxt.append({k: q[k] for k in ('i0', 'w', 's', 'sg', 'x', 'z', 'y', 'c', 'sc', 'line', 'v', 'edge', 'mw', 'sl') if k in q}); continue
        LL = sum(a[3] for a in p); q['path'], q['why'] = p, why
        if LL < q['m'][-1] - .05: n = int(np.searchsorted(q['m'], LL - .05)); n = max(n, 1); last = min(n, len(q['m']) - 1); q['sx'] = np.r_[q['sx'][:n], np.interp(LL, q['m'], q['sx'])]; q['sz'] = np.r_[q['sz'][:n], np.interp(LL, q['m'], q['sz'])]; q['G'] = np.r_[q['G'][:n], q['G'][last]]; q['PK'] = q['PK'][:n] + [q['PK'][last]]; q['NP'] = np.r_[q['NP'][:n], q['NP'][last]]; q['m'] = np.r_[q['m'][:n], LL]
        R, how = finish(q); fk = 'road' if q['c'] < 40 else 'steps' if q['c'] == 48 else 'foot'; st[(rnd, fk, how)] += 1; nodes = emit(q, R, how) if how != 'cut' else []; km[(fk, how)] += R[-1][0] if how != 'cut' else 0
        PLOT.append(dict(m=q['m'], G=q['G'], PK=q['PK'], NP=q['NP'], line=q['line'], R=R, how=how, scan=follow(q)[1], x=q['x'], z=q['z'], y=q['y'], c=q['c'], name=W[q['w']]['t'].get('name') or '', id=W[q['w']]['id'], rnd=rnd, why=q['why'], B=q.get('B')))
        LOGF.append(dict(round=rnd, x=round(q['x'], 1), z=round(q['z'], 1), y=round(q['y'], 2), above=round(q['y'] - float(q['G'][0]), 2) if np.isfinite(q['G'][0]) else None, c=q['c'], id=W[q['w']]['id'], name=W[q['w']]['t'].get('name'), how=how, scan=follow(q)[1], followed=round(max([r[0] for r in R if r[2] == MEAS] or [0]), 1), length=round(R[-1][0], 1), left=round(R[-1][1] - float(np.interp(R[-1][0], q['m'], np.where(np.isfinite(q['G']), q['G'], -99))), 2)))
        for v, x, z, y, c_, sc, ni, w in nodes:
            for a, s_, g_, l, _p in options(v, {w}, fam(c_)):
                if fam(c_) == 1 and fam(W[a]['c']) != 1 and y - float(q['G'][0]) < .9: continue
                nxt.append(cand(a, s_, g_, x, z, y, sc, ni, int(v) + 10 ** 9, (np.nan,) * 4))
    seen_ = set(); A = []
    for q in nxt:
        k = (q['w'], round(q['s'], 1), q['sg'])
        if k not in seen_: seen_.add(k); A.append(q)
for k, v in sorted(st.items(), key=str): print(v, *(k if isinstance(k, tuple) else (k,)))
print('metres', {' '.join(k): round(v) for k, v in km.items()}, 'new lines', len(NEW), '%.0f s' % (time.time() - t0))
with open(WK + 'descend.ndjson', 'w') as f:
    for r in LOGF: f.write(json.dumps(r, ensure_ascii=False) + '\n')
pickle.dump(PLOT, open(WK + 'descend_plot.pkl', 'wb'), 4); OUT += NEW
# ---- the nodes once more, with the new lines: footbridges and stairs, then one height at every node of the roads
old = {i: np.array(o['y'], float) for i, o in enumerate(OUT)}; AISLE = [i for i, o in enumerate(OUT) if o['g'] == 1 and o['id'] in WID and W[WID[o['id']]]['t'].get('service') == 'parking_aisle']; JO = joints.Joints(OUT, ground.z15, LIFTS, APART, AISLE, lambda p: [[(g + h, a) for h, a in pk or ()] if np.isfinite(g) else [] for g, pk in zip(*surfaces(np.array(p, float))[:2])]); print('nodes with two heights (1 m and more)', len(JO.left(1.)), 'raised', JO.raise_(), 'evened', JO.even(), 'metres'); SC = along(sorted(JO.changed)); print(snap(JO, SC, old), dict(collections.Counter(q[0] for q in JO.log)))
for q in JO.log: print('  ', *q)
for q in JO.nodes: print('   node', *q)
J2 = joints.Joints(OUT, ground.z15, LIFTS, APART, AISLE); left = J2.left(.3); json.dump(left, open(WK + 'joints_left.json', 'w')); print('nodes that keep two heights: 0.3 m and more', len(left), ', 1 m and more', sum(q[2] >= 1 for q in left), 'of them with a lift', sum(q[2] >= 1 and q[5] for q in left), 'with a road', sum(q[2] >= 1 and 1 in q[4] for q in left), '%.0f s' % (time.time() - t0))
pickle.dump(OUT, open(WK + 'lines3d.pkl.tmp', 'wb'), 4); os.replace(WK + 'lines3d.pkl.tmp', WK + 'lines3d.pkl'); print('written', len(OUT), '%.0f s' % (time.time() - t0))
