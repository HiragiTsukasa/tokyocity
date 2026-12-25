# test: every open railway and expressway station inside Tokyo against the scan. Where the scan shows a continuous surface under the line (0.2 m thick, 2.1 m along, 2.6 m across; monorails 1 m)
#   but none within 0.35 m of our height, the height is suspicious. -> work/railcheck.ndjson (runs of at least 16 m), summary on the screen.   railcheck.py [rail file] [all]
import sys; sys.path.insert(0, __file__.rsplit('/', 1)[0])
from common import *
import pickle, wards, surf
t0 = time.time(); f = next((a for a in sys.argv[1:] if a.endswith('.npz')), WK + 'rail.npz'); R = dict(np.load(f)); RW = pickle.load(open(WK + 'rail_ways.pkl', 'rb')); on = lambda v: v not in (None, 'no'); w = R['w']; ch = R['ch']; cls = np.array([r['cls'] for r in RW]); U = np.array([on(r['t'].get('tunnel')) for r in RW])[w]; mono = (cls == 'monorail')[w]
m = ~U & np.isfinite(R['y']); m[m] = wards.inside(R['x'][m], R['z'][m])
if 'all' not in sys.argv: m &= (np.arange(len(m)) % 3 == 0) | ~np.isin(R['q'], (1, 10))      # measured stations: every third one
I = np.nonzero(m)[0]; H, C = surf.levels_at(R, mono, I, True); Y = R['y'][I]; d = np.abs(H - Y[:, None]); d = np.where(np.isfinite(d), d, 99); near = d.min(1); some = np.isfinite(H[:, 0]); lim = np.where(mono[I], .6, .35)
for nm, k in (('measured (q 1, 2, 10)', np.isin(R['q'][I], (1, 2, 10))), ('put between (q 3 - 9)', ~np.isin(R['q'][I], (1, 2, 10, 11))), ('assumed (q 11)', R['q'][I] == 11)):
    print('%-24s stations %6d with a surface in the scan %6d, one of them within 0.35 m of our height %.1f %%' % (nm, k.sum(), (k & some).sum(), 100 * (near[k & some] < lim[k & some]).mean()))
bad = some & (near > lim); run = []; i = 0; J = np.nonzero(bad)[0]
gr = np.split(J, np.nonzero((np.diff(I[J]) > 8) | (np.diff(ch[I[J]]) != 0))[0] + 1) if len(J) else []; o = open(WK + 'railcheck.ndjson', 'w'); T = {}
for g in gr:
    a, b = I[g[0]], I[g[-1]]; L = 2 * (b - a + 1)
    if L < 16: continue
    # the level that goes on through the run: the one nearest to our line in the median
    dd = H[g] - Y[g][:, None]; k = np.nanargmin(np.abs(np.where(np.isfinite(dd), dd, np.nan)), 1); v = dd[np.arange(len(g)), k]; mid = I[g[len(g) // 2]]; ok = I[(I >= a) & (I <= b)]; share = len(g) / max(1, ((I >= a) & (I <= b) & some).sum()); r = dict(name=RW[w[mid]]['t'].get('name'), id=RW[w[mid]]['id'], cls=str(cls[w[mid]]), chain=int(R['c0'][mid] if 'c0' in R else ch[mid]), x=round(float(R['x'][mid]), 1), z=round(float(R['z'][mid]), 1), m=int(L), y=round(float(R['y'][mid]), 2), off=round(float(np.median(v)), 2), spread=round(float(np.percentile(v, 90) - np.percentile(v, 10)), 2), share=round(share, 2), q=sorted(set(R['q'][a:b + 1].tolist())), t=sorted(set(R['t'][a:b + 1].tolist()))); run.append(r)
run.sort(key=lambda r: -r['m'] * r['share'])
for r in run: o.write(json.dumps(r, ensure_ascii=False) + '\n')
o.close(); print('runs of 16 m and more', len(run), 'km %.1f' % (sum(r['m'] for r in run) / 1000), '%.0f s' % (time.time() - t0))
for r in run[:int(sys.argv[-1]) if sys.argv[-1].isdigit() else 60]: print('%4d m share %.2f off %6.2f spread %.2f y %6.2f %s %s %d at %.0f %.0f q %s t %s' % (r['m'], r['share'], r['off'], r['spread'], r['y'], r['cls'], (r['name'] or '-')[:16], r['id'], r['x'], r['z'], r['q'], r['t']))
