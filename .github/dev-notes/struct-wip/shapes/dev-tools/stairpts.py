# height profiles of stairs from the scan points of the preparation: for every mapped stair the points above its corridor, per 0.5 m along it
#   nice -n 15 <venv>/bin/python -I -B stairpts.py        -> work/stairpts.ndjson {id, L, n:[...], lo:[...], md:[...], hi:[...]} (metres T.P.; stations 0.5 m from the first map point)
import sys, os, time; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)) + '/lib')
from scan import *
import collections
S = json.load(open(L + 'data/steps_tokyo.json')); OUT = ST + 'sd-shapes/work/stairpts.ndjson'; t0 = time.time(); ST_ = []
for i, s in enumerate(S):
    t = s['tags']
    if t.get('indoor') == 'yes': continue
    p = np.array([ll2w(a, b) for a, b in s['ll']], float); E, N = w2p(p[:, 0], p[:, 1]); q = np.c_[E, N]; d = np.hypot(*np.diff(q, axis=0).T); c = np.r_[0, np.cumsum(d)]
    if c[-1] < 1.5 or c[-1] > 260: continue
    try: w = float(str(t.get('width', '')).replace('m', '').strip() or 0)
    except ValueError: w = 0
    ST_.append((s['id'], q, c, min(4., max(1.1, (w or 2.2) / 2))))
by = collections.defaultdict(list)
for k, (id, q, c, h) in enumerate(ST_):
    n = max(2, int(c[-1] / 0.4) + 1); u = np.linspace(0, c[-1], n); X = np.interp(u, c, q[:, 0]); Y = np.interp(u, c, q[:, 1])
    for nm in {sheet_of(a, b) for a, b in zip(X[::20].tolist() + [X[-1]], Y[::20].tolist() + [Y[-1]])}: by[nm].append((k, X, Y))
acc = {}; print('stairs', len(ST_), 'sheets', len(by), flush=True)
for m, (nm, L_) in enumerate(sorted(by.items())):
    p = points(nm); points.cache_clear()
    if p is None: continue
    W, So = sheet_sw(nm); lab = np.full((600, 800), -1, np.int32)
    for k, X, Y in L_:
        r = int(math.ceil((ST_[k][3] + .4) * 2)); g = np.arange(-r, r + 1); a, b = np.meshgrid(g, g); o = a * a + b * b <= r * r + 1; a = a[o]; b = b[o]
        c = (np.floor((X - W) * 2).astype(int)[:, None] + a[None]).ravel(); d = (np.floor((Y - So) * 2).astype(int)[:, None] + b[None]).ravel(); ok = (c >= 0) & (c < 800) & (d >= 0) & (d < 600); lab[d[ok], c[ok]] = k
    c = np.clip((p[0] * 2).astype(int), 0, 799); d = np.clip((p[1] * 2).astype(int), 0, 599); v = lab[d, c]; i = np.nonzero(v >= 0)[0]
    if not len(i): continue
    i = i[np.argsort(v[i], kind='stable')]; vv = v[i]; u, st = np.unique(vv, return_index=True); st = np.r_[st, len(vv)]
    for j, k in enumerate(u):
        ii = i[st[j]:st[j + 1]]; x = p[0][ii].astype(float) + W; y = p[1][ii].astype(float) + So; z = p[2][ii]; id, q, cc, h = ST_[k]; bs = np.full(len(x), 1e9); bd = np.full(len(x), 1e9)
        for a in range(len(q) - 1):
            dx, dy = q[a + 1] - q[a]; l = math.hypot(dx, dy)
            if l < .01: continue
            t = ((x - q[a, 0]) * dx + (y - q[a, 1]) * dy) / l; lo = -1.5 if a == 0 else 0; hi = l + (1.5 if a == len(q) - 2 else 0); tc = np.clip(t, lo, hi); dd = np.hypot(x - q[a, 0] - dx / l * tc, y - q[a, 1] - dy / l * tc); mm = dd < bd; bd[mm] = dd[mm]; bs[mm] = cc[a] + tc[mm]
        ok = bd <= h; acc.setdefault(int(k), []).append(np.c_[bs[ok], z[ok], bd[ok], p[3][ii][ok]])
    if m % 200 == 0: print(m, nm, len(acc), '%.0f s' % (time.time() - t0), flush=True)
f = open(OUT, 'w'); n = 0
for k, v in acc.items():
    v = np.concatenate(v); id, q, c, h = ST_[k]; N = int(c[-1] / .5) + 7; b = np.round((v[:, 0] + 1.5) / .5).astype(int); r = {'id': id, 'L': round(float(c[-1]), 2), 'n': [], 'lo': [], 'md': [], 'hi': []}
    for j in range(N):
        z = v[b == j, 1]
        r['n'].append(len(z))
        for a, q_ in (('lo', 5), ('md', 50), ('hi', 95)): r[a].append(None if not len(z) else round(float(np.percentile(z, q_)), 2))
    f.write(json.dumps(r, separators=(',', ':')) + '\n'); n += 1
f.close(); print('written', n, '%.0f s' % (time.time() - t0))
