# test: crossing ways of the network - how many pairs are told apart, by what distance, and in the right order (work/y.npz, work/cross.npz)
import sys; sys.path.insert(0, __file__.rsplit('/', 1)[0])
from common import *
import pickle, wards
s = dict(np.load(WK + 'st.npz')); C = dict(np.load(WK + 'cross.npz')); y = np.load(WK + 'y.npz')['y'].astype(float); K = np.load(WK + 'lev.npz')['K']; CL = s['CL']; ea, eb = s['ea'], s['eb']; m = C['kind'] == 0; e, t, o, to = C['e'][m], C['te'][m], C['o'][m].astype(int), C['to'][m]; ya = y[ea[e]] * (1 - t) + y[eb[e]] * t; yb = y[ea[o]] * (1 - to) + y[eb[o]] * to; ordr = np.sign(C['le'][m].astype(int) - C['lo'][m].astype(int)); d = (ya - yb) * ordr
cx = s['x'][ea[e]]; cz = s['z'][ea[e]]; G = wards.load(); ins = wards.inside(cx, cz, G); fa, fb = CL[s['ew'][e]] >= 40, CL[s['ew'][o]] >= 40
for nm, k, lim in (('footway over footway', fa & fb, 2.0), ('road / footway', fa != fb, 2.0), ('road over road', ~fa & ~fb, 3.6)):
    k = k & ins; q = k & (ordr != 0); print('%-22s pairs %5d with an order of the layers %5d: told apart in the right order (at least %.1f m) %5d = %.1f %%, closer than that %d, on one level (under 0.5 m) %d, the other way round %d ; distance p5 p50 p95 %s' % (nm, k.sum(), q.sum(), lim, (d[q] >= lim).sum(), 100 * (d[q] >= lim).mean(), ((d[q] < lim) & (d[q] >= .5)).sum(), (np.abs(d[q]) < .5).sum(), (d[q] <= -.5).sum(), np.round(np.percentile(np.abs(d[q]), [5, 50, 95]), 1).tolist()))
