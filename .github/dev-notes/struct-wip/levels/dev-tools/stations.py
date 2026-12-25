# step 2: the station graph of all roads, footways and stairs that may be off the ground, and of the plain ways they join (60 m of them).
#   -> work/st.npz   vertices x z (world m), node (map node or -1), edges a b ds way, way table (index into net.pkl), per vertex: way of its interior or -1 at joints
import sys; sys.path.insert(0, __file__.rsplit('/', 1)[0])
from common import *
import pickle
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import dijkstra
t0 = time.time(); REACH = float(sys.argv[1]) if len(sys.argv) > 1 else 25.0
N = pickle.load(open(WK + 'net.pkl', 'rb')); W, X, Z, nid = N['ways'], N['X'], N['Z'], N['nid']
def on(v): return v not in (None, 'no')
def levels(t):
    o = []
    for q in str(t).replace(',', ';').split(';'):
        try: o.append(float(q))
        except ValueError:
            p = q.split('-')
            if len(p) == 2 and p[0] and p[1]:
                try: o += [float(p[0]), float(p[1])]
                except ValueError: pass
    return o
# ---- flags of the ways: 1 bridge, 2 tunnel, 4 layer > 0, 8 layer < 0, 16 level other than 0, 32 indoor, 64 passage through a building or covered way (on the ground), 128 stairs
n = len(W); FL = np.zeros(n, np.int32); LA = np.zeros(n, np.int8); CL = np.array([w['c'] for w in W], np.int16); LV0 = np.full(n, np.nan, np.float32); LV1 = np.full(n, np.nan, np.float32)
for i, w in enumerate(W):
    t = w['t']; f = 0; l = intlayer(t.get('layer')); LA[i] = max(-9, min(9, l))
    if on(t.get('bridge')) and t.get('bridge') not in ('drinking_water', 'low_water_crossing'): f |= 1
    if on(t.get('tunnel')): f |= 64 if t['tunnel'] in ('building_passage', 'covered', 'passage', 'avalanche_protector') else 2
    if l > 0: f |= 4
    if l < 0: f |= 8
    if 'level' in t:
        v = levels(t['level'])
        if v: LV0[i], LV1[i] = min(v), max(v); f |= 16 if any(q != 0 for q in v) else 0
    if on(t.get('indoor')) or w['c'] == 44: f |= 32
    if w['c'] == 48: f |= 128
    FL[i] = f
hw = CL >= 20; hw &= CL != 47    # roads, footways, stairs; lifts mapped as ways join two levels and have no height of their own
# ways that go to a building passage only are plain ground ways
flag = hw & ((FL & (1 | 2 | 4 | 8 | 16 | 32)) != 0)
print('flagged ways', int(flag.sum()), 'of', int(hw.sum()), '%.0f s' % (time.time() - t0))
# ---- lifts: no common height at these nodes
LIFT = set()
for l in open(L + 'data/osm/nodes.ndjson', encoding='utf8'):
    o = json.loads(l)
    if o['tags'].get('highway') == 'elevator': LIFT.add(o['id'])
lift = np.isin(nid, np.fromiter(LIFT, np.int64, len(LIFT))); print('lift nodes in the network', int(lift.sum()))
# ---- plain ways within REACH of a flagged one (along the ways)
A = []; Bb = []; WI = []
for i in np.nonzero(hw)[0]:
    q = W[i]['n']; A.append(q[:-1]); Bb.append(q[1:]); WI.append(np.full(len(q) - 1, i, np.int32))
A = np.concatenate(A); Bb = np.concatenate(Bb); WI = np.concatenate(WI); D = np.maximum(0.01, np.hypot(X[A] - X[Bb], Z[A] - Z[Bb]))
src = np.unique(np.concatenate([W[i]['n'] for i in np.nonzero(flag)[0]])); g = coo_matrix((D, (A, Bb)), shape=(len(X), len(X))).tocsr()
# duplicate node pairs are summed by csr: harmless for short distances only, so use the minimum
g = coo_matrix((D, (A, Bb)), shape=(len(X), len(X))); o = np.lexsort((D, Bb, A)); k = np.r_[True, (A[o][1:] != A[o][:-1]) | (Bb[o][1:] != Bb[o][:-1])]; g = coo_matrix((D[o][k], (A[o][k], Bb[o][k])), shape=(len(X), len(X))).tocsr()
dist = dijkstra(g, directed=False, indices=src[~lift[src]], min_only=True, limit=REACH); print('nodes within reach', int(np.isfinite(dist).sum()), '%.0f s' % (time.time() - t0))
# ramps that go on beyond the reach (extend.py): these segments of the map come in completely
EXT = set(); EG = np.zeros(0, np.int64)
if len(sys.argv) > 2 and os.path.exists(WK + 'ext.npz'):
    q = np.load(WK + 'ext.npz'); EXT = {(int(a), int(b)) for a, b in q['pairs']}; EG = q['ground']; nn = np.unique(q['pairs']); dist[nn] = np.minimum(np.where(np.isfinite(dist[nn]), dist[nn], 1e9), REACH - 10); print('segments of long ramps', len(EXT))
STEP = lambda c: 1.25 if c == 48 else 2.5 if c >= 40 else 3.0
vx = []; vz = []; vn = []; vw = []; vend = []; ea = []; eb = []; ed = []; ew = []; nodev = {}; nv = 0
def vert(x, z, node, way, end=0):
    global nv
    vx.append(x); vz.append(z); vn.append(node); vw.append(way); vend.append(end); nv += 1; return nv - 1
def nodev_of(j, way):
    if lift[j]: return vert(X[j], Z[j], j, way)     # a vertex of its own for every way that meets a lift
    q = nodev.get(j)
    if q is None: q = nodev[j] = vert(X[j], Z[j], j, -1)
    return q
use = flag.copy(); nctx = 0
for i in np.nonzero(hw)[0]:
    q = W[i]['n']; f = flag[i]; st = STEP(CL[i])
    if not f and not np.isfinite(dist[q]).any(): continue
    use[i] = True; nctx += not f; last = None
    for j in range(len(q) - 1):
        a, b = int(q[j]), int(q[j + 1]); d = math.hypot(X[b] - X[a], Z[b] - Z[a]); da, db = dist[a], dist[b]
        if f or (min(a, b), max(a, b)) in EXT: s0, s1 = 0.0, d
        else:
            ia, ib = np.isfinite(da), np.isfinite(db)
            if not ia and not ib: last = None; continue
            if ia and ib and da + db + d <= 2 * REACH + 1e-6: s0, s1 = 0.0, d
            elif ia and (not ib or da <= db): s0, s1 = 0.0, min(d, max(3.0, REACH - da))
            else: s0, s1 = max(0.0, d - max(3.0, REACH - db)), d
        m = max(1, int(math.ceil((s1 - s0) / st))); pv = None
        for k in range(m + 1):
            s = s0 + (s1 - s0) * k / m
            if k == 0 and s0 == 0.0: v = last if last is not None else nodev_of(a, i)
            elif k == m and s1 == d: v = nodev_of(b, i)
            else: t = s / max(d, 1e-9); v = vert(X[a] + (X[b] - X[a]) * t, Z[a] + (Z[b] - Z[a]) * t, -1, i, 1 if (k == 0 or k == m) else 0)
            if pv is not None and pv != v: ea.append(pv); eb.append(v); ed.append((s1 - s0) / m); ew.append(i)
            pv = v
        last = pv if s1 == d else None
        if lift[b] and j + 1 < len(q) - 1: last = None   # the way goes on from a lift at another height
vx = np.array(vx); vz = np.array(vz); vn = np.array(vn, np.int32); vw = np.array(vw, np.int32); vend = np.array(vend, np.uint8); ea = np.array(ea, np.int32); eb = np.array(eb, np.int32); ed = np.array(ed, np.float32); ew = np.array(ew, np.int32)
# ways end at nodes further than REACH: anchored on the ground too
# (an end inside a long ramp has no known height)
deg = np.bincount(np.r_[ea, eb], minlength=len(vx)); far = np.zeros(len(vx), bool); m = vn >= 0; far[m] = ~np.isfinite(dist[vn[m]]) ; vend[far] = 1
# vertices inside one way (degree 2, same way both sides) belong to it
fw = np.full(len(vx), -1, np.int32); lw = np.full(len(vx), -1, np.int32); np.maximum.at(fw, ea, ew); np.maximum.at(fw, eb, ew); lo = np.full(len(vx), 2**31 - 1, np.int64); np.minimum.at(lo, ea, ew); np.minimum.at(lo, eb, ew); vw = np.where(fw == lo, fw, -1).astype(np.int32)
np.savez(WK + 'st.npz', x=vx, z=vz, node=vn, way=vw, end=vend, deg=deg, ea=ea, eb=eb, ed=ed, ew=ew, wuse=np.nonzero(use)[0], wflag=flag, FL=FL, LA=LA, CL=CL, LV0=LV0, LV1=LV1, lift=lift)
km = np.bincount(np.where(CL[ew] == 48, 2, np.where(CL[ew] >= 40, 1, 0)) + 3 * (~flag[ew]).astype(int), ed, 6) / 1000
print('vertices', len(vx), 'edges', len(ea), 'joints', int((vw < 0).sum()), 'context ways', nctx, 'km flagged road/foot/steps %.0f %.0f %.0f context %.0f %.0f %.0f' % tuple(km), '%.0f s' % (time.time() - t0))
