# step 11b: exact places where a way changes its kind: abutments (where the ground falls away under the deck, 0.5 m grid) and tunnel mouths (st-levels: the largest rise of the ground)
#   work/lines2.pkl -> work/lines3.pkl (points put in at the cuts), work/cuts.ndjson (list of all cuts with position and height, for the piers, walls and portals of the other stages)
import sys; sys.path.insert(0, __file__.rsplit('/', 1)[0])
from common import *
import pickle, ground
from scipy.spatial import cKDTree
t0 = time.time(); OUT = pickle.load(open(WK + 'lines2.pkl', 'rb')); UP = (1, 2, 3, 8, 9); GR = (0, 4, 5, 6)
FL_ = ('x', 'z', 'y', 's', 'l', 'r', 'wl', 'wr', 'cs'); IN_ = ('k', 'sc', 'cf', 'hl', 'hr')
def insert(o, i, t, kind):   # a point between i and i + 1, its piece has the kind given
    for c in FL_:
        if c in o: a = o[c]; v = a[i] + (a[i + 1] - a[i]) * t if c in ('x', 'z', 'y', 's') else (a[i + 1] if t > .5 else a[i]); o[c] = np.insert(np.asarray(a, float), i + 1, v)
    for c in IN_:
        if c in o: o[c] = np.insert(o[c], i + 1, o[c][i])
    if 'v' in o: o['v'] = np.insert(o['v'], i + 1, -1)
    if 'i' in o: o['i'] = np.insert(o['i'], i + 1, -1)
    o['k'][i + 1] = kind
# ---- abutments of roads, footways and stairs
Q = []
for li, o in enumerate(OUT):
    if o['g'] in (0, 4): continue
    k = o['k']; c = np.nonzero(np.isin(k[:-1], UP) != np.isin(k[1:], UP))[0]
    for i in c:   # k[i] belongs to the piece i .. i + 1: the change is seen at point i + 1, the crossing lies in the pieces around it
        if np.isin(k[i], (7, 10)) or np.isin(k[i + 1], (7, 10)): continue
        Q.append((li, int(i)))
M = 13; F = np.linspace(-1, 1, M); XQ = np.zeros((len(Q), M)); ZQ = np.zeros((len(Q), M)); YQ = np.zeros((len(Q), M)); DS = np.zeros((len(Q), 2))
for q, (li, i) in enumerate(Q):
    o = OUT[li]; j = i + 1; a, b = j - 1, min(j + 1, len(o['x']) - 1); s = o['s']; w0 = min(3., s[j] - s[a]); w1 = min(3., s[b] - s[j]); DS[q] = w0, w1; p = s[j] + np.where(F < 0, F * w0, F * w1); XQ[q] = np.interp(p, s[a:b + 1], o['x'][a:b + 1]); ZQ[q] = np.interp(p, s[a:b + 1], o['z'][a:b + 1]); YQ[q] = np.interp(p, s[a:b + 1], o['y'][a:b + 1])
E, N = w2p(XQ.ravel(), ZQ.ravel()); co = sheet_code(E, N); od = np.argsort(co, kind='stable'); cs = co[od]; b = np.r_[np.nonzero(np.r_[True, cs[1:] != cs[:-1]])[0], len(cs)]; g = np.full(len(E), np.nan)
for i in range(len(b) - 1):
    j = od[b[i]:b[i + 1]]; a = ground.grid(int(cs[b[i]]))
    if a is None: continue
    E0, N0 = sheet_corner(int(cs[b[i]])); g[j] = a[np.clip(((N0 + 300 - N[j]) * 2).astype(int), 0, 599), np.clip(((E[j] - E0) * 2).astype(int), 0, 799)]
g = g.reshape(-1, M); print('changes between ground and structure', len(Q), 'with a fine grid %.2f' % np.isfinite(g).all(1).mean(), '%.0f s' % (time.time() - t0), flush=True)
moves = []; nx = 0
for q in range(len(Q) - 1, -1, -1):   # from the back: indices before stay valid
    li, i = Q[q]; o = OUT[li]; j = i + 1; up_after = np.isin(o['k'][j], UP); dg = YQ[q] - g[q]; f = None
    if np.isfinite(dg).all():
        u = dg > .8; u = u if up_after else u[::-1]   # from the ground to the structure
        if u[-1] and not u[0]: k = int(np.argmax(u)); d0, d1 = (dg if up_after else dg[::-1])[k - 1:k + 1]; r = k - 1 + np.clip((.8 - d0) / max(1e-6, d1 - d0), 0, 1); r = r / (M - 1) * 2 - 1; f = r if up_after else -r
    if f is None: continue
    ds = f * (DS[q][0] if f < 0 else DS[q][1]); moves.append(ds)
    if abs(ds) < .15: continue
    s = o['s']; new = s[j] + ds
    if ds < 0:   # the change moves back into piece i
        t = (new - s[i]) / max(1e-9, s[j] - s[i])
        if t <= .02: o['k'][i] = o['k'][j]; continue
        insert(o, i, t, o['k'][j]); nx += 1
    else:
        if j + 1 >= len(s): continue
        t = (new - s[j]) / max(1e-9, s[j + 1] - s[j]); old = o['k'][i]; nk = o['k'][j]
        if t >= .98: o['k'][j] = old; continue
        insert(o, j, t, nk); o['k'][j] = old; nx += 1
print('abutments put in place', len(moves), 'moved by p10 p50 p90 m', np.percentile(moves, [10, 50, 90]).round(2), 'points put in', nx, '%.0f s' % (time.time() - t0), flush=True)
# ---- tunnel mouths
KIND_OPEN = 6; I = []; J = []; PX = []; PZ = []
for li, o in enumerate(OUT): m = len(o['x']); I.append(np.full(m, li)); J.append(np.arange(m)); PX.append(o['x']); PZ.append(o['z'])
I = np.concatenate(I); J = np.concatenate(J); T = cKDTree(np.column_stack([np.concatenate(PX), np.concatenate(PZ)])); GRP = {'rail': (0,), 'motorway': (4,), 'road': (1,), 'service': (1,), 'path': (2, 3)}; nm = [0, 0, 0]; todo = {}; dist = []
endat = {}   # lines by their end nodes, to go on into the next line
for li, o in enumerate(OUT):
    for e in (0, -1): endat.setdefault((int(round(o['x'][e] * 20)), int(round(o['z'][e] * 20)), o['g']), []).append((li, e))
for l in open(L + 'tunnels_open.ndjson'):
    r = json.loads(l)
    if r['v'] == 'ground': continue
    for mo in r.get('mouths') or []:
        X, Z = ll2w(mo['lon'], mo['lat']); c = T.query_ball_point([X, Z], 3.5); c = [i for i in c if OUT[I[i]]['g'] in GRP[r['kind']]]
        if not c: nm[1] += 1; continue
        lines = {}
        for i in sorted(c, key=lambda i: math.hypot(T.data[i, 0] - X, T.data[i, 1] - Z)): lines.setdefault(int(I[i]), int(J[i]))
        for li, j in list(lines.items())[:3]:
            o = OUT[li]; s = o['s']; a = max(0, j - 1); b = min(len(s) - 1, j + 1); best = None
            for u in range(a, b):   # foot of the perpendicular
                dx, dz = o['x'][u + 1] - o['x'][u], o['z'][u + 1] - o['z'][u]; L2 = dx * dx + dz * dz
                if L2 < 1e-9: continue
                t = min(1, max(0, ((X - o['x'][u]) * dx + (Z - o['z'][u]) * dz) / L2)); d = math.hypot(o['x'][u] + dx * t - X, o['z'][u] + dz * t - Z)
                if best is None or d < best[0]: best = (d, s[u] + t * (s[u + 1] - s[u]))
            if best is None or best[0] > 2.6: continue
            todo.setdefault(li, []).append((best[1], mo['floor'], mo['top'])); nm[0] += 1
def tunnel_runs(k): return runs(k[:-1] == 7)
for li, ms in todo.items():
    o = OUT[li]
    for sm, fl, tp in ms:
        k = o['k']; s = o['s']; n = len(s); ch = np.nonzero((k[:-2] == 7) != (k[1:-1] == 7))[0] + 1; cand = [(abs(s[c] - sm), c) for c in ch]
        if o['br'] == 2 or (k[:-1] == 7).all():   # the whole line is a tunnel: its ends count as well
            if k[0] == 7: cand.append((abs(sm - s[0]), 0))
            if k[n - 2] == 7: cand.append((abs(s[n - 1] - sm), n - 1))
        lim = 60 if o['g'] in (0, 4) else 15
        if not cand: continue
        d, c = min(cand)
        if d > lim: continue
        dist.append(d); nm[2] += 1; o.setdefault('mouth', []).append((float(sm), fl, tp))
        if d < .3: continue
        i = min(n - 2, max(0, int(np.searchsorted(s, sm, side='right')) - 1)); t = (sm - s[i]) / max(1e-9, s[i + 1] - s[i])
        inside = (c < n - 1 and k[c] == 7 and sm > s[c]) or (c > 0 and k[c - 1] == 7 and sm < s[c]) or (c == 0 and k[0] == 7) or (c == n - 1 and k[n - 2] == 7)
        def at(sm):
            i = min(len(o['s']) - 2, max(0, int(np.searchsorted(o['s'], sm, side='right')) - 1)); t = (sm - o['s'][i]) / max(1e-9, o['s'][i + 1] - o['s'][i])
            if t < .03: return i
            if t > .97: return i + 1
            insert(o, i, t, o['k'][i]); return i + 1
        sc = s[c]
        if inside:   # open before the mouth
            fwd = c < n - 1 and k[c] == 7 and (c == 0 or k[c - 1] != 7); j = at(sm)
            if fwd: a = int(np.searchsorted(o['s'], sc - 1e-6)); o['k'][a:j] = KIND_OPEN
            else: b_ = int(np.searchsorted(o['s'], sc - 1e-6)); o['k'][j:b_] = KIND_OPEN
        else:       # covered already outside of the mapped tunnel
            j = at(sm); c2 = int(np.searchsorted(o['s'], sc - 1e-6)); a, b_ = min(j, c2), max(j, c2); o['k'][a:b_] = 7
print('mouths put on lines', nm[0], 'without a line', nm[1], 'cut there', nm[2], 'moved p50 p90 p99', np.percentile(dist, [50, 90, 99]).round(1), '%.0f s' % (time.time() - t0), flush=True)
pickle.dump(OUT, open(WK + 'lines3r.pkl', 'wb'), 4)      # fix.py makes lines3.pkl of it
KN = ['ground', 'viaduct', 'bridge', 'ramp', 'embankment', 'cutting', 'underpass', 'tunnel', 'footbridge', 'deck', 'indoor']; f = open(WK + 'cuts.ndjson', 'w'); nc = 0
for o in OUT:
    k = o['k']; c = np.nonzero(k[1:-1] != k[:-2])[0] + 1
    for i in c: f.write(json.dumps(dict(id=o['id'], cls=o['cls'], x=round(float(o['x'][i]), 2), z=round(float(o['z'][i]), 2), y=None if not np.isfinite(o['y'][i]) else round(float(o['y'][i]), 2), a=KN[k[i - 1]], b=KN[k[i]])) + '\n'); nc += 1
f.close(); print('cuts written', nc, '%.0f s' % (time.time() - t0))
