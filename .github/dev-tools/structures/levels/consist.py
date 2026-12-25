# test: did a later step damage what an earlier one found?  work/lines3.pkl against work/y.npz (solved heights), work/rail.npz and the list of ways
#   1. no gap inside a line (neighbouring points more than 4 m apart)  2. heights of the lines = solved heights wherever the way is off the ground  3. every way marked bridge / tunnel / layer has a line with heights   4. no line in the river
import sys; sys.path.insert(0, __file__.rsplit('/', 1)[0])
from common import *
import pickle, wards, collections
O = pickle.load(open(WK + (sys.argv[1] if len(sys.argv) > 1 else 'lines3.pkl'), 'rb')); y = np.load(WK + 'y.npz')['y'].astype(float); R = np.load(WK + 'rail.npz'); s = np.load(WK + 'st.npz'); wet = np.load(WK + 'wet.npz')['w']; W = pickle.load(open(WK + 'net.pkl', 'rb'))['ways']; G = wards.load(); KN = ['ground', 'viaduct', 'bridge', 'ramp', 'embankment', 'cutting', 'underpass', 'tunnel', 'footbridge', 'deck', 'indoor']
fail = 0; gaps = []; dif = []; nan = collections.Counter(); have = set(); riv = []
for o in O:
    d = np.hypot(np.diff(o['x']), np.diff(o['z'])); j = np.nonzero(d > 4.05)[0]; gaps += [(float(d[i]), o['id'], o['nm'], float(o['x'][i]), float(o['z'][i])) for i in j]
    f = np.isfinite(o['y']); nan[o['g'], 'without height'] += float(d[~f[:-1]].sum()) / 1000; nan[o['g'], 'all'] += float(d.sum()) / 1000
    if o['g'] in (0, 4): m = o['i'] >= 0; q = np.abs(o['y'][m] - R['y'][o['i'][m]]); 
    else:
        have.add(o['w']); m = (o['v'] >= 0) & (o['v'] < len(y)); up = ~np.isin(o['k'][m], (0, 4, 5)); q = np.where(up | o['wf'], np.abs(o['y'][m] - y[o['v'][m]]), 0)
        w_ = np.zeros(len(o['x']), bool); w_[m] = wet[o['v'][m]]; b = w_ & np.isin(o['k'], (1, 2, 8, 9)) & (np.nan_to_num(o['y'], nan=99) < 1.0)
        if b.sum() >= 2 and o['br'] != 2: i = int(np.nonzero(b)[0][0]); riv.append((int(b.sum()), o['id'], o['nm'], float(o['x'][i]), float(o['z'][i]), float(np.nanmin(o['y'][b])), o['wf']))
    q = np.nan_to_num(q)
    if len(q) and q.max() > .3: i = int(np.nonzero(m)[0][int(np.argmax(q))]); dif.append((float(q.max()), int((q > .3).sum()), o['g'], o['id'], o['nm'], KN[int(o['k'][i])], bool(o['wf']), float(o['x'][i]), float(o['z'][i]), float(o['y'][i])))
print('gaps inside lines', len(gaps)); [print('   ', g) for g in sorted(gaps, reverse=True)[:12]]
ins = wards.inside(np.array([d[7] for d in dif]), np.array([d[8] for d in dif]), G) if dif else []; dif = [d for d, i in zip(dif, ins) if i]; dif.sort(reverse=True); print('lines whose heights differ from the solved ones by more than 0.3 m, inside Tokyo:', len(dif), collections.Counter((d[2], d[5], 'marked' if d[6] else 'plain') for d in dif).most_common(12)); [print('    %.2f m, %d points, g%d %d %s %s %s at %.0f %.0f y %.1f' % d) for d in dif[:25]]
print('km without a height', {k: round(v, 1) for k, v in sorted(nan.items(), key=str)})
use = np.unique(s['ew'][s['wflag'][s['ew']]]); miss = [w for w in use if w not in have]; print('marked ways of the graph', len(use), 'without a line', len(miss), [W[w]['id'] for w in miss[:12]])
riv = [r for r, i in zip(riv, wards.inside(np.array([r[3] for r in riv]), np.array([r[4] for r in riv]), G)) if i] if riv else []; print('raised over water below 1.0 m T.P. (inside Tokyo)', len(riv)); [print('   ', r) for r in sorted(riv, reverse=True)[:20]]
