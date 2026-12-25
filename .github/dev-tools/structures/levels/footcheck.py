# test: roads, footways and stairs that lie above the ground against the scan points of their own columns: where another surface holds many more points than ours the choice of the level is suspicious
#   -> work/footcheck.ndjson (runs of 8 m and more per way), summary.   footcheck.py [how many to print]
import sys; sys.path.insert(0, __file__.rsplit('/', 1)[0])
from common import *
import pickle, wards, collections
t0 = time.time(); s = np.load(WK + 'st.npz'); c = np.load(WK + 'col.npz'); N = np.load(WK + 'lev.npz'); Y = np.load(WK + 'y.npz')['y'].astype(float); W = pickle.load(open(WK + 'net.pkl', 'rb'))['ways']; x, z, ew, ea, eb, ed, CL, wf = s['x'], s['z'], s['ew'], s['ea'], s['eb'], s['ed'], s['CL'], s['wflag']; K = N['K']; cz = np.load(WK + 'col_z.npy'); cd = np.load(WK + 'col_d.npy'); st, n, g = c['start'], c['n'], c['g'].astype(float)
use = np.zeros(len(x), bool); m = wf[ew]; use[ea[m]] = True; use[eb[m]] = True; use &= np.isin(K, (1, 4, 9, 7, 5)) & (n >= 12) & np.isfinite(Y); use[use] = wards.inside(x[use], z[use]); V = np.nonzero(use)[0]
own = np.zeros(len(x), np.int32); oth = np.zeros(len(x), np.int32); off = np.full(len(x), np.nan)
for v in V:
    p = slice(int(st[v]), int(st[v] + n[v])); q = cd[p] < 80; h = np.sort(cz[p][q] / 100. + (g[v] if g[v] == g[v] else 0)); own[v] = ((h > Y[v] - .3) & (h < Y[v] + .3)).sum()
    if not len(h): continue
    hi = np.searchsorted(h, h + .35, side='right') - np.arange(len(h)); hi[(h > Y[v] - .65) & (h < Y[v] + .35)] = 0; hi[h < (g[v] if g[v] == g[v] else -1e9) + 1.2] = 0; i = int(np.argmax(hi)); oth[v] = hi[i]
    if hi[i]: off[v] = h[i] + .15 - Y[v]
bad = use & (oth >= 20) & (own <= .35 * oth); R = []
for w in np.unique(ew[wf[ew] & (bad[ea] | bad[eb])]): pass
o = np.argsort(ew, kind='stable'); wb = np.searchsorted(ew[o], np.arange(len(W) + 1)); T = collections.Counter(); H = collections.Counter()
for w in np.unique(ew[bad[ea] & bad[eb] & wf[ew]]):
    e = o[wb[w]:wb[w + 1]]; vs = np.r_[ea[e], eb[e[-1]]]; q = np.r_[0, np.cumsum(ed[e])]; b = bad[vs]; f = off[vs]; gr = 'road' if CL[w] < 40 else 'steps' if CL[w] == 48 else 'foot'
    for a, r in zip(*runs(b)):
        L = q[min(r, len(q) - 1)] - q[max(a - 1, 0)]
        if L < 8 or r - a < 3: continue
        d = f[a:r]; md = float(np.median(d)); sp = float(np.percentile(d, 85) - np.percentile(d, 15)); R.append(dict(m=round(float(L), 1), grp=gr, id=W[w]['id'], c=int(CL[w]), name=W[w]['t'].get('name'), lay=W[w]['t'].get('layer'), x=round(float(x[vs[(a + r) // 2]]), 1), z=round(float(z[vs[(a + r) // 2]]), 1), y=round(float(np.median(Y[vs[a:r]])), 2), off=round(md, 2), spread=round(sp, 2), own=int(np.median(own[vs[a:r]])), other=int(np.median(oth[vs[a:r]])), K=sorted(set(K[vs[a:r]].tolist())), g=round(float(np.nanmedian(g[vs[a:r]])), 1))); T[gr] += L; H[gr, 'above 2-4.5 (roof?)' if 2 <= md <= 4.5 else 'above >4.5' if md > 4.5 else 'above <2' if md > 0 else 'below']  += L
tot = collections.Counter(); m = wf[ew] & use[ea] & use[eb]
for g_, lo, hi in (('road', 20, 40), ('foot', 40, 48), ('steps', 48, 49)): k = m & (CL[ew] >= lo) & (CL[ew] < hi); tot[g_] = float(ed[k].sum())
R.sort(key=lambda r: -r['m']); f = open(WK + 'footcheck.ndjson', 'w'); [f.write(json.dumps(r, ensure_ascii=False) + '\n') for r in R]; f.close()
print('raised with points inside Tokyo, m', {k: int(v) for k, v in tot.items()}, 'another surface much stronger, m', {k: int(v) for k, v in T.items()}); print({k: int(v) for k, v in sorted(H.items())}); print('%.0f s' % (time.time() - t0))
for r in R[:int(sys.argv[1]) if len(sys.argv) > 1 else 0]: print(r)
