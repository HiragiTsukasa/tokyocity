# measured edges of raised roads and footways (step edges.py of the level stage) as a flat file for chains.mjs
#   <venv>/bin/python -I -B edges.py        -> work/edges.f32: rows of 9 float32: x z y tx tz left right wall_left wall_right (NaN = not seen); left and right of the direction (tx, tz)
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)) + '/lib')
from scan import *
D = ST + 'sd-levels/work/'; e = np.load(D + 'edges.npz'); s = np.load(D + 'st.npz'); y = np.load(D + 'kind.npz')['yo']; v = e['v']; E = e['e']; x, z = s['x'][v], s['z'][v]
ok = np.isfinite(E[:, 0]) | np.isfinite(E[:, 1]); o = np.column_stack([x, z, y[v], e['tx'], e['tz'], E[:, 0], E[:, 1], E[:, 2], E[:, 3]])[ok].astype('<f4'); o.tofile(ST + 'sd-shapes/work/edges.f32'); print('edges', len(o), 'both', int((np.isfinite(o[:, 5]) & np.isfinite(o[:, 6])).sum()))
