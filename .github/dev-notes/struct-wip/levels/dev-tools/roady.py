# between two runs of levels.py: heights of the road decks, for the footways beside them  -> work/road_y.npz
import sys; sys.path.insert(0, __file__.rsplit('/', 1)[0])
from common import *
s = dict(np.load(WK + 'st.npz')); y = np.load(WK + 'y.npz')['y']; K = np.load(WK + 'lev.npz')['K']; ea, eb, ew = s['ea'], s['eb'], s['ew']; m = (s['CL'][ew] < 40) & s['wflag'][ew] & np.isin(K[ea], (1, 7, 9)); a, b, w = ea[m], eb[m], ew[m]; l = np.maximum(np.hypot(s['x'][b] - s['x'][a], s['z'][b] - s['z'][a]), 1e-6)
np.savez(WK + 'road_y.npz', x=(s['x'][a] + s['x'][b]) / 2, z=(s['z'][a] + s['z'][b]) / 2, y=(y[a] + y[b]) / 2, tx=(s['x'][b] - s['x'][a]) / l, tz=(s['z'][b] - s['z'][a]) / l, lay=s['LA'][w], w=w); print('road deck pieces', int(m.sum()))
