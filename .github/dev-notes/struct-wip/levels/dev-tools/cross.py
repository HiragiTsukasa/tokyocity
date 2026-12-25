# step 5: where flagged ways cross other ways without a common node (order of the levels, headroom).
#   -> work/cross.npz  e (edge of the station graph), te, kind of the other (0 graph edge, 1 plain way, 2 rail station piece), o (its edge / way / station index), to, x, z, le lo (layers with the defaults of the map: bridge +1, tunnel -1), co (class code of the other), wo (way index of the other or index into rail_ways)
import sys; sys.path.insert(0, __file__.rsplit('/', 1)[0])
from common import *
import pickle, ctypes as Ct
t0 = time.time(); lib = Ct.CDLL(WK + 'libcross.so'); lib.cross.restype = Ct.c_int64; P = lambda a: a.ctypes.data_as(Ct.c_void_p)
st = np.load(WK + 'st.npz'); N = pickle.load(open(WK + 'net.pkl', 'rb')); W, X, Z = N['ways'], N['X'], N['Z']; R = np.load(WK + 'rail.npz'); RW = pickle.load(open(WK + 'rail_ways.pkl', 'rb')); on = lambda v: v not in (None, 'no')
def lay(t):
    if 'layer' in t: return intlayer(t['layer'])
    if on(t.get('tunnel')) and t['tunnel'] not in ('building_passage', 'covered', 'passage', 'avalanche_protector'): return -1
    return 1 if on(t.get('bridge')) else 0
LW = np.array([lay(w['t']) for w in W], np.int8); LR = np.array([lay(w['t']) for w in RW], np.int8); CL = st['CL']; use = np.zeros(len(W), bool); use[st['wuse']] = True
# graph edges
ea, eb, ew = st['ea'], st['eb'], st['ew']; vx, vz = st['x'], st['z']; vn = st['node']; NG = len(ea)
seg = [(vx[ea], vz[ea], vx[eb], vz[eb], vn[ea], vn[eb], ew.astype(np.int32), st['wflag'][ew].astype(np.uint8), np.zeros(NG, np.uint8), np.arange(NG), LW[ew], CL[ew], ew)]
# plain ways that are not (completely) in the graph: roads, footways (context parts double, removed below by the way test)
A = []; Bb = []; WI = []
for i, w in enumerate(W):
    if w['c'] < 20 or w['c'] == 47: continue
    if use[i] and st['wflag'][i]: continue
    q = w['n']; A.append(q[:-1]); Bb.append(q[1:]); WI.append(np.full(len(q) - 1, i, np.int32))
A = np.concatenate(A); Bb = np.concatenate(Bb); WI = np.concatenate(WI); n1 = len(A)
seg.append((X[A], Z[A], X[Bb], Z[Bb], A.astype(np.int32), Bb.astype(np.int32), WI, np.zeros(n1, np.uint8), np.ones(n1, np.uint8), WI, LW[WI], CL[WI], WI))
# rails: pieces of 5 stations
ch = R['ch']; k = np.arange(0, len(ch)); b0, b1 = runs(np.r_[ch[1:] == ch[:-1], False]); I = []; J = []
for a, b in zip(b0, b1): q = np.r_[np.arange(a, b, 5), b]; I.append(q[:-1]); J.append(q[1:])
I = np.concatenate(I); J = np.concatenate(J); m = I != J; I = I[m]; J = J[m]; RC = np.array([10 if w['cls'] == 'motorway' else 11 if w['cls'] == 'motorway_link' else 0 for w in RW], np.int16); n2 = len(I)
seg.append((R['x'][I], R['z'][I], R['x'][J], R['z'][J], np.full(n2, -1, np.int32), np.full(n2, -1, np.int32), -2 - ch[I].astype(np.int32), np.zeros(n2, np.uint8), np.full(n2, 2, np.uint8), I, LR[R['w'][I]], RC[R['w'][I]], R['w'][I]))
S_ = [np.concatenate([s[i] for s in seg]) for i in range(13)]; n = len(S_[0]); x0, z0, x1, z1 = [np.ascontiguousarray(S_[i], np.float64) for i in range(4)]
cap = 6000000; oa = np.zeros(cap, np.int32); ob = np.zeros(cap, np.int32); ta = np.zeros(cap, np.float32); tb = np.zeros(cap, np.float32); nn0 = S_[4].astype(np.int32); nn1 = S_[5].astype(np.int32); wy = S_[6].astype(np.int32); qq = S_[7].astype(np.uint8)
print('pieces', n, 'searched', int(qq.sum()), '%.0f s' % (time.time() - t0), flush=True)
c = lib.cross(Ct.c_int64(n), P(x0), P(z0), P(x1), P(z1), P(qq), P(nn0), P(nn1), P(wy), Ct.c_double(12.0), Ct.c_int64(cap), P(oa), P(ob), P(ta), P(tb)); assert c <= cap; oa = oa[:c]; ob = ob[:c]; ta = ta[:c]; tb = tb[:c]
kd = S_[8][ob]; out = dict(e=oa, te=ta, kind=kd, o=S_[9][ob].astype(np.int64), to=tb, x=x0[oa] + (x1[oa] - x0[oa]) * ta, z=z0[oa] + (z1[oa] - z0[oa]) * ta, le=S_[10][oa], lo=S_[10][ob], co=S_[11][ob], wo=S_[12][ob], we=S_[12][oa], j=J[np.clip(ob - NG - n1, 0, n2 - 1)])
# the same crossing found with a context edge of the graph and with the plain way: keep the graph edge
g = {(int(a), int(w)) for a, w, k in zip(out['e'], out['wo'], out['kind']) if k == 0}; keep = np.array([not (k == 1 and (int(a), int(w)) in g) for a, w, k in zip(out['e'], out['wo'], out['kind'])]); out = {k: v[keep] for k, v in out.items()}
np.savez(WK + 'cross.npz', **out); d = out['le'].astype(int) - out['lo']
for k, nme in enumerate(('graph', 'plain', 'rail')): m = out['kind'] == k; print(nme, int(m.sum()), 'layer difference', dict(zip(*[v.tolist() for v in np.unique(np.clip(d[m], -3, 3), return_counts=True)])))
print('%.0f s' % (time.time() - t0))
