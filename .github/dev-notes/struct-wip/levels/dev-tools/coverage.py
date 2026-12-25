# tables for the notes: kilometres inside Tokyo by kind and by source (work/lines3.pkl), decks (work/areas.pkl)
import sys; sys.path.insert(0, __file__.rsplit('/', 1)[0])
from common import *
import pickle, wards
O = pickle.load(open(WK + 'lines3.pkl', 'rb')); KN = ['ground', 'viaduct', 'bridge', 'ramp', 'embankment', 'cutting', 'underpass', 'tunnel', 'footbridge', 'deck', 'indoor']; GR = {0: 'railway', 4: 'expressway', 1: 'road', 2: 'footway', 3: 'stairs'}
mx = np.concatenate([(o['x'][1:] + o['x'][:-1]) / 2 for o in O]); mz = np.concatenate([(o['z'][1:] + o['z'][:-1]) / 2 for o in O]); dl = np.concatenate([np.hypot(np.diff(o['x']), np.diff(o['z'])) for o in O]); k = np.concatenate([o['k'][:-1] for o in O]).astype(int); s = np.concatenate([o['sc'][:-1] for o in O]).astype(int); g = np.concatenate([np.full(len(o['x']) - 1, o['g']) for o in O]); f = np.concatenate([np.full(len(o['x']) - 1, bool(o['wf'])) for o in O]); ok = np.concatenate([np.isfinite(o['y'][1:]) for o in O]); iw = wards.inside(mx, mz) & ok
T = np.zeros((5, 11, 5)); np.add.at(T, (g[iw], k[iw], np.clip(s[iw], 0, 4)), dl[iw] / 1000)
print('km inside Tokyo by kind'); print('%-12s' % '' + ''.join('%11s' % n for n in KN) + '%9s' % 'all')
for q in (0, 4, 1, 2, 3): print('%-12s' % GR[q] + ''.join('%11.1f' % v for v in T[q].sum(1)) + '%9.1f' % T[q].sum())
for nm, ks in (('off the ground, open air (kinds 1-6, 8, 9)', (1, 2, 3, 4, 5, 6, 8, 9)), ('tunnels', (7,)), ('indoor', (10,)), ('on the ground', (0,))):
    print('\nsource,', nm, '(km; share measured / interpolated / model or neighbour / assumed)')
    for q in (0, 4, 1, 2, 3):
        v = T[q][list(ks)].sum(0); t = v[1:].sum()
        if t > .05: print('  %-12s %8.1f km   %3.0f %% %3.0f %% %3.0f %% %3.0f %%' % (GR[q], t, *(100 * v[1:] / t)))
A = pickle.load(open(WK + 'areas.pkl', 'rb')); A = A['A'] if isinstance(A, dict) and 'A' in A else A
print('\ndecks', len(A))
