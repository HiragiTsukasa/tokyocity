# step 5b: which railway and expressway decks lie over or under every vertex of the station graph (their heights are known) ; samples of st-bridges as a table
#   -> work/over.npz  y (nv x 3, NaN = none, sorted), mo (1 expressway, 0 railway), dl (its layer in the map is higher 1, the same 0, lower -1), work/br.npz (samples of roads and footways: x z y cls src)
import sys; sys.path.insert(0, __file__.rsplit('/', 1)[0])
from common import *
import pickle
from scipy.spatial import cKDTree
t0 = time.time(); s = np.load(WK + 'st.npz'); x, z = s['x'], s['z']; nv = len(x); R = np.load(WK + 'rail.npz'); RW = pickle.load(open(WK + 'rail_ways.pkl', 'rb')); mw = np.array([w['kind'] == 'motorway' for w in RW])[R['w']]
on = lambda v: v not in (None, 'no')
def lay(t):
    if 'layer' in t: return intlayer(t['layer'])
    return 1 if on(t.get('bridge')) else 0
LR = np.array([lay(w['t']) for w in RW], np.int8)[R['w']]
W = pickle.load(open(WK + 'net.pkl', 'rb'))['ways']; LW = np.array([lay(w['t']) for w in W], np.int8); lv = np.full(nv, -99, np.int8); f = s['wflag'][s['ew']]; np.maximum.at(lv, s['ea'][f], LW[s['ew'][f]]); np.maximum.at(lv, s['eb'][f], LW[s['ew'][f]]); lv[lv == -99] = 0
SAME = {314410864, 680497563}   # roads beside an expressway on the same structure although the map gives them a lower layer (looked at in the scan)
sm = np.zeros(nv, bool); q = np.array([w['id'] in SAME for w in W])[s['ew']]; sm[s['ea'][q]] = True; sm[s['eb'][q]] = True
n = len(R['x']); ch = R['ch']; a = np.maximum(np.arange(n) - 1, 0); b = np.minimum(np.arange(n) + 1, n - 1); a[ch[a] != ch] = np.arange(n)[ch[a] != ch]; b[ch[b] != ch] = np.arange(n)[ch[b] != ch]
tx = R['x'][b] - R['x'][a]; tz = R['z'][b] - R['z'][a]; q = np.maximum(np.hypot(tx, tz), 1e-6); tx /= q; tz /= q
k = np.isfinite(R['y']) & np.isin(R['t'], (2, 4)); j = np.nonzero(k)[0][::2]; l = np.where(np.isfinite(R['l'][j]), R['l'][j], np.where(mw[j], 5, 2.5)); r = np.where(np.isfinite(R['r'][j]), R['r'][j], np.where(mw[j], 5, 2.5)); print('deck stations', len(j), 'edges p50 p99', np.percentile(l, [50, 99]), np.percentile(r, [50, 99]))
T = cKDTree(np.column_stack([R['x'][j], R['z'][j]])); Y = np.full((nv, 3), np.nan, np.float32); M = np.zeros((nv, 3), np.uint8); D = np.zeros((nv, 3), np.int8); MI = np.zeros((nv, 3), np.float32); cnt = np.zeros(nv, np.uint8)
for c in range(0, nv, 100000):
    v = np.arange(c, min(nv, c + 100000)); d, i = T.query(np.column_stack([x[v], z[v]]), k=16, distance_upper_bound=18.)
    for m in range(16):
        ok = np.isfinite(d[:, m]); w = v[ok]; g = i[ok, m]; J = j[g]; dx = x[w] - R['x'][J]; dz = z[w] - R['z'][J]; al = dx * tx[J] + dz * tz[J]; lat = dx * tz[J] - dz * tx[J]   # lat > 0: left of the direction (x east, z south: left = north when going east)
        ins = (np.abs(al) < 3.2) & (lat < l[g] + .8) & (lat > -r[g] - .8); mi = np.minimum(l[g] - lat, lat + r[g])[ins]; w = w[ins]; J = J[ins]; y = R['y'][J]; new = np.ones(len(w), bool)
        for q in range(3): new &= ~(np.abs(Y[w, q] - y) < 1.5)
        new &= cnt[w] < 3; w = w[new]; J = J[new]; mi = mi[new]; MI[w, cnt[w]] = mi; Y[w, cnt[w]] = R['y'][J]; M[w, cnt[w]] = mw[J]; D[w, cnt[w]] = np.where(sm[w], 0, np.sign(LR[J].astype(int) - lv[w])); cnt[w] += 1
o = np.argsort(np.where(np.isnan(Y), 1e9, Y), 1); Y = np.take_along_axis(Y, o, 1); M = np.take_along_axis(M, o, 1); D = np.take_along_axis(D, o, 1); MI = np.take_along_axis(MI, o, 1); np.savez(WK + 'over.npz', y=Y, mo=M, dl=D, mi=MI, n=cnt); print('vertices with a deck', np.bincount(cnt, minlength=4), '%.0f s' % (time.time() - t0))
C = dict(road=0, foot=1); SR = dict(lidar=0, tran=1, brid=2, profile=3); XX = []
for line in open(B + 'data/fused.ndjson'):
    r = json.loads(line)
    if r['c'] not in C: continue
    st = 2 if 'steps' in (r['cls'], r.get('sub')) else C[r['c']]
    for q in r['s']:
        a = (q.get('src') or '').split('+')[0]
        if a in SR and q.get('y') is not None: XX.append((q['x'], q['z'], q['y'], st, SR[a]))
XX = np.array(XX); np.savez(WK + 'br.npz', x=XX[:, 0], z=XX[:, 1], y=XX[:, 2], c=XX[:, 3].astype(np.uint8), s=XX[:, 4].astype(np.uint8)); print('samples', len(XX), '%.0f s' % (time.time() - t0))
