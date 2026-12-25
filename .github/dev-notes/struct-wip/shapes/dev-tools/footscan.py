# railing height, width between the railings and roofs of footbridges from the scan points of the preparation
#   node footscan.mjs; nice -n 15 <venv>/bin/python -I -B footscan.py       -> work/footstyle.json [[x, z of the middle, x0, z0, x1, z1, stations, stations seen, rail height, width, share of stations with a level roof, floor offset, roof height over the floor, share with anything above], ...]
import sys, os, time; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)) + '/lib')
from scan import *
import collections
J = json.load(open(ST + 'sd-shapes/work/decks_foot.json')); S = np.array(J['S'], float); t0 = time.time()
E, N = w2p(S[:, 1], S[:, 2]); by = collections.defaultdict(list)
for i, (a, b) in enumerate(zip(E, N)): by[sheet_of(a, b)].append(i)
acc = collections.defaultdict(list); print('stations', len(S), 'sheets', len(by), flush=True); seen = 0
for m, (nm, I) in enumerate(sorted(by.items())):
    p = points(nm); points.cache_clear()
    if p is None: continue
    seen += 1; W, So = sheet_sw(nm); cell = {}; c = (p[0] // 6).astype(int); d = (p[1] // 6).astype(int); k = c * 1000 + d; o = np.argsort(k, kind='stable'); ks = k[o]
    for i in I:
        ex = E[i] - W; ey = N[i] - So; a = []
        for u in range(int((ex - 5) // 6), int((ex + 5) // 6) + 1):
            for v in range(int((ey - 5) // 6), int((ey + 5) // 6) + 1):
                q = u * 1000 + v; lo = np.searchsorted(ks, q); hi = np.searchsorted(ks, q + 1)
                if hi > lo: a.append(o[lo:hi])
        if not a: continue
        j = np.concatenate(a); dx = p[0][j] - ex; dz = -(p[1][j] - ey); h = p[2][j] - S[i, 3]; al = dx * S[i, 4] + dz * S[i, 5]; of = -dx * S[i, 5] + dz * S[i, 4]
        ok = (np.abs(al) <= 1.05) & (np.abs(of) < 5) & (h > -1.2) & (h < 5)
        if ok.sum() > 3: acc[int(S[i, 0])].append((i, of[ok].astype(np.float32), h[ok].astype(np.float32)))
    if m % 300 == 0: print(m, nm, len(acc), '%.0f s' % (time.time() - t0), flush=True)
out = []; cnt = np.bincount(S[:, 0].astype(int))
for k, L in acc.items():
    n = cnt[k]; of = np.concatenate([q[1] for q in L]); h = np.concatenate([q[2] for q in L]); fl = h[np.abs(h) < .45]
    if len(L) < max(2, n * .3) or len(fl) < 12: continue
    f0 = float(np.median(fl)); h = h - f0; r = (h > .55) & (h < 2.0); lw = S[L[0][0], 6]; rw = S[L[0][0], 7]
    a = of[r & (of < -.4)]; b = of[r & (of > .4)]; rail = None; w = None
    if len(a) >= 6 and len(b) >= 6:
        la = float(np.median(a)); lb = float(np.median(b)); near = r & ((np.abs(of - la) < .45) | (np.abs(of - lb) < .45))
        if near.sum() >= 10 and 1 < lb - la < 9: w = lb - la; rail = float(np.percentile(h[near], 92))
    # a roof: points 2.1-4.6 m above the floor at most stations, nearly level across the path (branches of trees spread over metres)
    rf = []
    for q in L:
        u = q[2] - f0; u = u[(u > 2.1) & (u < 4.6) & (q[1] > -lw - .5) & (q[1] < rw + .5)]
        if len(u) > 3: rf.append((float(np.median(u)), float(np.percentile(u, 85) - np.percentile(u, 15))))
    flat = [r for r in rf if r[1] < .6]; roof = len(flat) / len(L); hr = float(np.median([r[0] for r in rf])) if rf else None; every = len(rf) / len(L); H = J['heads'][k]; mid = S[L[len(L) // 2][0]]
    out.append([round(float(v), 2) if v is not None else None for v in (mid[1], mid[2], *H, n, len(L), rail, w, float(roof), f0, hr, float(every))])
json.dump(out, open(ST + 'sd-shapes/work/footstyle.json', 'w')); r = sorted(q[8] for q in out if q[8]); w = sorted(q[9] for q in out if q[9])
print('footbridges seen', len(out), 'of', len(cnt), 'with railings', len(r), 'rail p10/50/90', [r[int(len(r) * f)] for f in (.1, .5, .9)], 'width', [w[int(len(w) * f)] for f in (.1, .5, .9)], 'roofed', sum(q[10] > .5 for q in out), 'something above, not level', sum(q[13] > .5 and q[10] <= .5 for q in out), '%.0f s' % (time.time() - t0))
