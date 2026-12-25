# step 6: which level does every way run on? (search over the whole network, bp.c)
#   -> work/lev.npz  h (chosen height, 0.25 m steps), mg (margin), m cnt sd (surface read next to it), ev (evidence of the points at h), K (kind of cost), E, gf (ground without holes)
import sys; sys.path.insert(0, __file__.rsplit('/', 1)[0])
from common import *
import pickle, ctypes as Ct
from scipy.spatial import cKDTree
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import dijkstra, connected_components
t0 = time.time(); P = lambda a: a.ctypes.data_as(Ct.c_void_p); lib = Ct.CDLL(WK + 'libbp.so'); lib.run.restype = Ct.c_int; Q = 0.25
s_ = np.load(WK + 'st.npz'); c_ = np.load(WK + 'col.npz'); x, z = s_['x'], s_['z']; ea, eb, ew, ed = s_['ea'], s_['eb'], s_['ew'], s_['ed']; vn = s_['node']; vw = s_['way']; FL = s_['FL']; LA = s_['LA']; CL = s_['CL']; LV0, LV1 = s_['LV0'], s_['LV1']; wf = s_['wflag']; vend = s_['end']; nv = len(x)
N = pickle.load(open(WK + 'net.pkl', 'rb')); W = N['ways']; nid = N['nid']; g = c_['g'].astype(np.float32); gq = c_['gq']; pn = c_['n']; ps = c_['start']
pz = np.load(WK + 'col_z.npy'); pd = np.load(WK + 'col_d.npy'); pc = np.load(WK + 'col_c.npy')
# ---- kind of cost per way
KW = np.zeros(len(W), np.uint8); f = FL; steps_w = CL == 48; plus = (f & (1 | 4)) != 0; minus = (f & 8) != 0; tun = (f & 2) != 0; ind = (f & 32) != 0; lev = (f & 16) != 0
KW[wf & plus] = 1; KW[wf & plus & ind] = 7; KW[wf & ~plus & minus] = 2; KW[wf & ~plus & ~minus & (lev | ind)] = 5; KW[wf & ~plus & minus & (ind | (LV1 < 0))] = 5; KW[wf & tun] = 3; KW[wf & lev & ~ind & ~plus & ~minus & ~tun & (LV0 > 0)] = 1
KW[~wf & steps_w] = 4
ctw = np.array([w['t'].get('cutting') in ('yes', 'both') for w in W]); KW[(KW == 0) & ctw] = 6; print('plain ways in a cutting', int((ctw & (KW == 6)).sum()))   # they lie on the ground, whatever deck the scan shows above them
cov = np.array([w['t'].get('bridge') == 'covered' or w['t'].get('covered') == 'yes' for w in W]); KW[(KW == 1) & cov & (CL < 40)] = 7   # a road in a noise shelter: the scan sees the roof only
for i, w in enumerate(W):
    if w['id'] in (557441206, 533909177): KW[i] = 1   # Kanjo 2 at Tsukiji: covered on the map, but the scan shows the deck
pas = np.array([w['t'].get('tunnel') == 'building_passage' for w in W]); KW[(KW == 1) & pas & (CL >= 40)] = 7   # upper floors: what the scan shows there is the roof of the building
KW[(KW == 3) & ((LV0 > 0) | (LA > 0))] = 7   # 'tunnel' on an upper floor: a passage through a building
EW = np.full(len(W), np.nan, np.float32); one = np.isfinite(LV0) & (LV0 == LV1); EW[one & (LV0 > 0)] = 1.5 + 4.5 * LV0[one & (LV0 > 0)]; EW[one & (LV0 < 0)] = -1 + 4.7 * LV0[one & (LV0 < 0)]; EW[one & (LV0 == 0) & ((KW == 5) | (KW == 3))] = 0
m = one & (CL >= 40) & ((LV0 == 2) | (LV0 == 3)) & (LA == LV0 - 1); EW[m] = 1.5 + 4.5 * LA[m]; print('floors counted from 1: layer says one less', int(m.sum())); m = one & (CL >= 40) & (LV0 == 2) & (LA == 0); EW[m] = 6.5   # measured ones of both kinds are one storey up
m = (KW == 7) & np.isnan(EW) & (CL >= 40); EW[m] = 1.5 + 4.5 * np.maximum(1, LA[m])
EW[(KW == 5) & np.isnan(EW)] = np.where(LA[(KW == 5) & np.isnan(EW)] < 0, -1 + 4.7 * LA[(KW == 5) & np.isnan(EW)], 0)
HK = {int(a): p for a, p in json.load(open(__file__.rsplit('/', 1)[0] + '/hand.json')).items() if a.isdigit() and 'k' in p}
for i, w in enumerate(W):
    if w['id'] in HK: KW[i] = HK[w['id']]['k']; EW[i] = float(np.mean([y for _, y in HK[w['id']]['p']])) - float(np.nanmedian(np.r_[g[ea[ew == i]], np.nan if not (ew == i).any() else g[eb[ew == i]][-1]])) if (ew == i).any() else np.nan   # floors read by eye
# ---- tunnels that lie on the ground, mouths (st-levels)
tw = {}; TL = {}
for l in open(L + 'data/ways.ndjson'):
    if '"b":"tunnel"' not in l and '"l":-' not in l: continue
    r = json.loads(l)
    if r['t'] == 2: tw.setdefault('%d/%d/%d' % (r['tx'], r['ty'], r['fi']), []).append(np.array(r['w']).reshape(-1, 2)); TL[(r['tx'], r['ty'], r['fi'])] = (r['c'] == 'path', r['l'] or 0)
TU = [json.loads(l) for l in open(L + 'tunnels_open.ndjson')]
isT = np.zeros(nv, bool); ist = np.zeros(nv, bool); np.logical_or.at(ist, ea, KW[ew] == 3); np.logical_or.at(ist, eb, KW[ew] == 3); ti = np.nonzero(ist)[0]; tt = cKDTree(np.column_stack([x[ti], z[ti]])); GV = np.zeros(nv, bool); GG = {}; q = 0
for r in TU:
    if r['v'] != 'ground' or r['kind'] == 'motorway': continue
    for w in r['ways']:
        a = w.split('/'); ls = tw.get('/'.join(a[:3])); 
        if not ls: continue
        p = ls[min(int(a[3]), len(ls) - 1)] if len(ls) > int(a[3]) else ls[-1]; d = np.hypot(*np.diff(p, axis=0).T); s = np.r_[0, np.cumsum(d)]; m = np.arange(0, s[-1] + 1, 1.5); pp = np.column_stack([np.interp(m, s, p[:, 0]), np.interp(m, s, p[:, 1])])
        G1 = GG.setdefault(TL[tuple(int(v) for v in a[:3])], np.zeros(nv, bool)); q += 1
        for i in tt.query_ball_point(pp, 1.6): G1[ti[i]] = True
for (ft, la_), G1 in GG.items(): m = (KW[ew] == 3) & ((CL[ew] >= 40) == ft) & (LA[ew] == la_); GV[ea[m]] |= G1[ea[m]]; GV[eb[m]] |= G1[eb[m]]   # only ways of the same class and layer: a passage on the ground above a road tunnel says nothing about the tunnel
print('pieces of ground tunnels', q, 'vertices', int(GV.sum()), '%.0f s' % (time.time() - t0))
# ---- a tunnel "on the ground" cannot cross a street of the ground: then it runs below it (passages of underground stations under a flat street)
C0 = np.load(WK + 'cross.npz'); m = C0['kind'] == 0; e_, o_, le_, lo_ = C0['e'][m], C0['o'][m].astype(int), C0['le'][m].astype(int), C0['lo'][m].astype(int); gt = (KW[ew] == 3) & GV[ea] & GV[eb]; cc = connected_components(coo_matrix((np.ones(int(gt.sum())), (ea[gt], eb[gt])), shape=(nv, nv)), directed=False)[1]; bad = np.zeros(nv, bool)
g0 = np.where(np.isfinite(g), g, c_['g15']).astype(float); yb = g0
if os.path.exists(WK + 'y.npz'): q = np.load(WK + 'y.npz')['y']; yb = q.astype(float) if len(q) == nv else g0      # heights of the run before: is the street a bridge without a mark?
cvd = np.zeros(nv); nal = np.zeros(nv)
for v in np.nonzero(GV)[0]:
    nal[cc[v]] += 1; n = int(pn[v])
    if n >= 4 and (pz[int(ps[v]):int(ps[v]) + n] > 200).sum() >= 3: cvd[cc[v]] += 1
S0 = np.load(WK + 'side.npz')['g'].astype(float); notch = np.fmin(np.fmax(S0[:, 0], S0[:, 1]), np.fmax(S0[:, 2], S0[:, 3])) > g0 + 1.2      # the ground on both sides is higher: what the scan calls ground is the floor of the underpass
for a_, b_, l1, l2 in ((e_, o_, le_, lo_), (o_, e_, lo_, le_)):
    q = gt[a_] & (l1 < l2) & (KW[ew[b_]] == 0) & ~wf[ew[b_]] & (CL[ew[b_]] != 48) & (np.abs(yb[ea[b_]] - g0[ea[b_]]) < 1.2) & ~notch[ea[a_]] & ~notch[eb[a_]]; u = cc[ea[a_[q]]]; bad[ea[a_[q]][cvd[u] < np.where(LA[ew[a_[q]]] < 0, .6, .3) * nal[u]]] = True   # with a deck above most of it the way lies on the ground below that deck
R0 = np.load(WK + 'rail.npz'); kd = C0['kind']; e1, l1, l2, c2 = C0['e'], C0['le'].astype(int), C0['lo'].astype(int), C0['co']; q = gt[e1] & (l1 < l2) & (kd == 1) & (c2 != 48) & ~notch[ea[e1]] & ~notch[eb[e1]]; u = cc[ea[e1[q]]]; bad[ea[e1[q]][cvd[u] < np.where(LA[ew[e1[q]]] < 0, .6, .3) * nal[u]]] = True; r_ = np.nonzero(kd == 2)[0]; ry_ = R0['y'][C0['j'][r_]]; q = gt[e1[r_]] & (l1[r_] < l2[r_]) & (R0['t'][C0['j'][r_]] != 5) & (np.abs(ry_ - g0[ea[e1[r_]]]) < 1.2); bad[ea[e1[r_[q]]]] = True   # the same for streets and tracks that are not part of this network
Gt = coo_matrix((np.maximum(ed[gt], .01), (ea[gt], eb[gt])), shape=(nv, nv)).tocsr(); lc = np.zeros(nv); np.add.at(lc, cc[ea[gt]], ed[gt]); du = dijkstra(Gt, directed=False, indices=np.nonzero(bad)[0], min_only=True)
q = GV & np.isfinite(du) & ((lc[cc] < 200) | (du < 60)); print('tunnels on the ground that cross a street or a track: put below it, m', round(float(ed[gt & q[ea] & q[eb]].sum())), 'of', round(float(ed[gt].sum()))); GV &= ~q
# ---- kind per vertex
K = np.where(vw >= 0, KW[np.maximum(vw, 0)], 0).astype(np.uint8); E = np.where(vw >= 0, EW[np.maximum(vw, 0)], np.nan).astype(np.float32); jt = np.nonzero(vw < 0)[0]
cnt = np.zeros((nv, 8), np.int16); np.add.at(cnt, (ea, KW[ew]), 1); np.add.at(cnt, (eb, KW[ew]), 1); c = cnt[jt]; anyT = c[:, 3] > 0; nonT = c.sum(1) - c[:, 3] > 0
kj = np.zeros(len(jt), np.uint8); kj[c[:, 4] > 0] = 4; kj[c[:, 5] > 0] = 5; kj[c[:, 2] > 0] = 2; kj[c[:, 7] > 0] = 7; kj[c[:, 1] > 0] = 1; kj[anyT] = 3; kj[anyT & nonT] = 9; kj[(c[:, 2] > 0) & (c[:, 1] > 0)] = 9; kj[(c[:, 5] > 0) & (c.sum(1) > c[:, 5])] = 9
midt = (c[:, 3] >= 2) & (c[:, 0] > 0) & (c.sum(1) == c[:, 3] + c[:, 0]); kj[midt] = 3; MIDT = np.zeros(nv, bool); MIDT[jt[midt]] = True; print('plain ways at the middle of a tunnel', int(midt.sum()))   # the street above, tied to the tunnel by a slip of the map
K[jt] = kj; ej = np.full(nv, np.nan, np.float32); hasE = np.isfinite(EW[ew]); np.fmax.at(ej, ea[hasE], EW[ew][hasE]); np.fmax.at(ej, eb[hasE], EW[ew][hasE]); m = (K == 5) & (vw < 0); E[m] = ej[m]; E[(K == 5) & np.isnan(E)] = 0; K[GV & (K == 3)] = 6; K[GV & (K == 9)] = 6
WET = np.load(WK + 'wet.npz')['w']; m = WET & (K == 0); K[m] = 1; print('plain vertices on water', int(m.sum()))   # the ground there is the river, not the road
st_v = np.zeros(nv, np.uint8); m = steps_w[ew]; st_v[ea[m]] = 1; st_v[eb[m]] = 1; ns = np.zeros(nv, bool); ns[ea[~m]] = True; ns[eb[~m]] = True; st_v[ns] = 0
endv = np.zeros(nv, np.uint8); endv[(vend == 1) & (K == 0)] = 1
# tunnel vertices within 8 m of the end of the tunnel run
G_ = coo_matrix((np.maximum(ed, .01), (ea, eb)), shape=(nv, nv)).tocsr(); seeds = np.nonzero(K == 9)[0]
if len(seeds): dd = dijkstra(G_, directed=False, indices=seeds, min_only=True, limit=9.); endv[(K == 3) & np.isfinite(dd)] |= 2
# far from the next plain way
seeds = np.nonzero(np.isin(K, (0, 4, 6)))[0]; dd = dijkstra(G_, directed=False, indices=seeds, min_only=True, limit=12.); brv = np.zeros(nv, bool); m = (FL[ew] & 1) > 0; brv[ea[m]] = True; brv[eb[m]] = True; endv[(K == 1) & ~np.isfinite(dd) & brv] |= 4
O_ = np.load(WK + 'over.npz'); oy = np.ascontiguousarray(O_['y'], np.float32); om = np.ascontiguousarray(O_['mo'], np.uint8); ol = np.ascontiguousarray(O_['dl'], np.int8)
isf = np.zeros(nv, bool); isr = np.zeros(nv, bool); m = CL[ew] >= 40; isf[ea[m]] = True; isf[eb[m]] = True; isr[ea[~m]] = True; isr[eb[~m]] = True; foot = (isf & ~isr).astype(np.uint8)
K1 = (K == 1) & np.isnan(E) & (foot > 0); la1 = np.zeros(nv, np.int8); np.maximum.at(la1, ea, LA[ew]); np.maximum.at(la1, eb, LA[ew])
# lifts: ways of two levels meet in one node there
LI = {json.loads(l)['id'] for l in open(L + 'data/osm/nodes.ndjson') if '"elevator"' in l}; lift = np.zeros(nv, bool); q = np.nonzero(vn >= 0)[0]; lift[q] = np.isin(nid[vn[q]], np.array(sorted(LI), np.int64)); endv[lift] &= 254; print('lifts', int(lift.sum()))
# footways with a layer, but neither bridge nor floor number: mostly paths on the ground that something passes below. Raised only when stairs or a lift belong to them
cz_ = np.r_[0, np.cumsum((pz > 250) & (pz < 1400))]; pr = (cz_[ps + pn] - cz_[ps]).astype(np.int32)   # points 2.5 to 14 m above the ground
only = wf & (CL >= 40) & (CL != 48) & ((FL & 1) == 0) & plus & ~lev; e = only[ew]; q = coo_matrix((np.ones(int(e.sum())), (ea[e], eb[e])), shape=(nv, nv)).tocsr(); cc = connected_components(q, directed=False)[1]; e2 = steps_w[ew] & wf[ew]; mk = lift.copy(); mk[ea[e2]] = True; mk[eb[e2]] = True; has = np.zeros(cc.max() + 1, bool); has[cc[mk]] = True; a_ = np.bincount(cc[(pr >= 8)], minlength=len(has)); b_ = np.bincount(cc, minlength=len(has)); has &= a_ >= .25 * b_;   # nothing seen above the ground: nothing is there
sw = np.bincount(ew[e], (pr[ea[e]] >= 8).astype(float), minlength=len(W)) >= .15 * np.bincount(ew[e], minlength=len(W)); sv = np.zeros(nv, bool); sv[ea[e]] |= sw[ew[e]]; sv[eb[e]] |= sw[ew[e]]
onl = np.zeros(nv, bool); onl[ea[e]] = True; onl[eb[e]] = True; grd = onl & ~(has[cc] & sv) & ~brv; print('layer only: vertices', int(onl.sum()), 'taken as ground at first', int(grd.sum())); # floor 1 without a bridge: in Japan often written for the ground floor. It is a storey up only when stairs, a lift, a bridge or a passage in a building belong to it
lv1 = wf & (CL >= 40) & (CL != 48) & ((FL & 1) == 0) & lev & (LV0 == 1) & (LV1 == 1) & ~ind & ~tun; e1 = lv1[ew]; q = coo_matrix((np.ones(int(e1.sum())), (ea[e1], eb[e1])), shape=(nv, nv)).tocsr(); cc1 = connected_components(q, directed=False)[1]; mk = lift | brv | np.isin(K, (5, 7)); m = steps_w[ew]; mk[ea[m]] = True; mk[eb[m]] = True; has1 = np.zeros(cc1.max() + 1, bool); has1[cc1[mk]] = True; o1 = np.zeros(nv, bool); o1[ea[e1]] = True; o1[eb[e1]] = True; grd1 = o1 & ~has1[cc1] & (K == 1); E[grd1] = np.nan; print('floor 1: vertices', int(o1.sum()), 'without stairs, taken as ground at first', int(grd1.sum()))
storey = (K == 1) & np.isfinite(E) & (E > 0) & (st_v == 0) & ~brv; E[K1 & (la1 == 1) & ~grd] = 6.0
# ---- mouths (measured by st-levels) and the real extent of the tunnels: a ramp that is still open although the map calls it tunnel; a plain way that is covered already
mi = np.nonzero((K == 3) | (K == 9))[0]; mt = cKDTree(np.column_stack([x[mi], z[mi]])); far = 0; mouth = np.full(nv, np.nan, np.float32); MW = []; Gi, Gj, Gd = G_.indptr, G_.indices, G_.data; Gs = G_ + G_.T; Gi, Gj, Gd = Gs.indptr, Gs.indices, Gs.data; et = np.zeros(nv, bool); m = KW[ew] == 3; et[ea[m]] = True; et[eb[m]] = True; ep = np.zeros(nv, bool); m = np.isin(KW[ew], (0, 4)); ep[ea[m]] = True; ep[eb[m]] = True; n_open = n_cov = 0
def walk(v0, ok, lim):   # vertices reached from v0 through accepted ones (the first 4 m are free)
    D = {v0: 0.}; st = [v0]; out = []
    while st:
        v = st.pop(0)
        for k in range(Gi[v], Gi[v + 1]):
            u = int(Gj[k]); d = D[v] + float(Gd[k])
            if u in D or d > lim: continue
            a = ok(u, d)
            if a is None or not (a or d < 4): continue
            D[u] = d; st.append(u)
            if a: out.append(u)
    return out
for r in TU:
    if r['v'] in ('ground', 'portal', 'hidden', 'cars only', 'closed') or r['kind'] in ('rail', 'motorway'): continue
    for m in r.get('mouths') or []:
        X, Z = ll2w(m['lon'], m['lat']); d, i = mt.query([X, Z])
        if d > 14: far += 1; continue
        v0 = int(mi[i]); fl_ = float(m['floor']); MW.append((v0, fl_)); mouth[v0] = fl_; sl_ = .8 if st_v[v0] else .11
        q = walk(v0, lambda u, d: None if not et[u] or K[u] not in (2, 3, 9) else bool(gq[u] == 2 and abs(g[u] - fl_) < .5 + sl_ * d), 80.)
        for u in q: n_open += K[u] == 3; K[u] = 2 if K[u] == 3 else K[u]
        q = walk(v0, lambda u, d: None if not (ep[u] or d < 14) or K[u] not in (0, 4, 9) else bool(K[u] != 9 and gq[u] == 2 and g[u] > fl_ + 2.5 + (.8 if st_v[u] else .12) * d), 30.)
        for u in q: K[u] = 3; endv[u] = 2; n_cov += 1
print('mouths without a way', far, 'open ramps inside tunnel ways: vertices', int(n_open), 'covered ends of plain ways', int(n_cov))
# ---- ground without holes: along the ways
gf = g.copy(); bad = np.isnan(gf)
for it in range(400):
    if not bad.any(): break
    s = np.zeros(nv); k = np.zeros(nv); ok = ~np.isnan(gf); a = ok[ea] & bad[eb]; np.add.at(s, eb[a], gf[ea[a]]); np.add.at(k, eb[a], 1); a = ok[eb] & bad[ea]; np.add.at(s, ea[a], gf[eb[a]]); np.add.at(k, ea[a], 1); m = bad & (k > 0)
    if not m.any(): break
    gf[m] = (s[m] / k[m]).astype(np.float32); bad = np.isnan(gf)
gf[bad] = 0; print('ground holes', int(np.isnan(g).sum()), 'left', int(bad.sum()))
gx = np.full(len(W), -1e9, np.float32); np.maximum.at(gx, ew, gf[ea]); np.maximum.at(gx, ew, gf[eb]); gn = np.full(len(W), 1e9, np.float32); np.minimum.at(gn, ew, gf[ea]); np.minimum.at(gn, ew, gf[eb])
hiw = np.full(nv, -1e9, np.float32); np.maximum.at(hiw, ea, gx[ew]); np.maximum.at(hiw, eb, gx[ew]); low = np.full(nv, 1e9, np.float32); np.minimum.at(low, ea, gn[ew]); np.minimum.at(low, eb, gn[ew])
up = np.array([12, 26, 8, 6, 22, 14, 6, 26, 0, 16], np.float32)[K]
p95 = np.zeros(nv, np.float32); hp = np.nonzero((pn > 0) & (K == 1))[0]
for v in hp: p95[v] = np.partition(pz[ps[v]:ps[v] + pn[v]], int(.93 * (pn[v] - 1)))[int(.93 * (pn[v] - 1))] / 100
up = np.where(K == 1, np.clip(p95 + 2, 26, 75), up).astype(np.float32)
sv29 = np.zeros(nv, bool); m = (CL[ew] == 29) & ~wf[ew]; sv29[ea[m]] = True; sv29[eb[m]] = True
for v in np.nonzero(sv29 & (K == 0) & (pn >= 8))[0]: q = np.partition(pz[ps[v]:ps[v] + pn[v]], int(.93 * (pn[v] - 1)))[int(.93 * (pn[v] - 1))] / 100; up[v] = min(40, max(up[v], q + 2))   # ramps to parking decks
Bq = dict(np.load(WK + 'br.npz')); few = pn < 8; BJ = {}
for c, sel in ((0, isr & ~st_v.astype(bool)), (1, isf & ~st_v.astype(bool)), (2, st_v > 0)):   # samples of st-bridges next to a vertex
    j = np.nonzero(sel & np.isin(K, (1, 7, 4, 9)))[0]; t = cKDTree(np.column_stack([x[j], z[j]])); q = np.nonzero(Bq['c'] == c)[0]; d, i = t.query(np.column_stack([Bq['x'][q], Bq['z'][q]])); BJ[c] = [(int(j[b]), int(k)) for a, b, k in zip(d, i, q) if a <= 1.6]
    for v, k in BJ[c]: up[v] = max(up[v], Bq['y'][k] - gf[v] + 3)
k1 = np.isin(K, (1, 7)); ua = np.where(k1, gf + up, -1e9)
for it in range(10): q = ua.copy(); np.maximum.at(q, ea, ua[eb]); np.maximum.at(q, eb, ua[ea]); ua = q
up = np.where(k1, np.maximum(up, ua - gf), up).astype(np.float32); up = np.where(k1, np.minimum(up, 110), up)
# a plain way next to a bridge can be as high as the bridge, where the ground falls away below it (up to 14 steps from it); the bridge is as high as its strongest surface, known decks above it left out
dom = np.zeros(nv, np.float32); dsh = np.zeros(nv, np.float32); dn_ = np.zeros(nv, np.int32); dsd = np.zeros(nv, np.float32); lib.domi(Ct.c_int64(nv), P(ps), P(pn), P(pz), P(pd), 75, Ct.c_float(.2), P(dom), P(dsh), P(dn_), P(dsd)); dom = dom + np.nan_to_num(g)
cap = np.nanmin(np.where((ol > 0) & np.isfinite(oy), oy, np.inf), axis=1) - np.where(isr, 5.5, 3.2); see = (K == 1) & (dsh >= .35) & (dn_ >= 6) & (dom < cap + 1); ub = np.where(k1 & (isr | brv), np.where(see, np.clip(dom, gf, gf + 60) + 1.2, gf + 12), -1e9)
for it in range(14): q = ub.copy(); np.maximum.at(q, ea, ub[eb]); np.maximum.at(q, eb, ub[ea]); ub = q
q = (K == 0) & (ub > gf + up); up = np.where(q, np.minimum(ub - gf, 60), up).astype(np.float32); print('plain vertices that may reach up to a bridge', int(q.sum()))
dn = np.array([3, 5, 9, 14, 8, 8, 6, 5, 0, 12], np.float32)[K]; dl = np.zeros(nv, np.float32); la = np.minimum(LA[ew].astype(float), np.where(np.isfinite(LV0[ew]), LV0[ew], 0)); q = np.zeros(nv); np.minimum.at(q, ea, la); np.minimum.at(q, eb, la); dn = dn + np.where((K == 3) | (K == 5) | (K == 9) | (K == 7), -q * 5.5, 0)
# footways beside a road deck on the same layer share its structure (heights of the roads from the run before)
bes = np.full(nv, np.nan, np.float32)
if os.path.exists(WK + 'road_y.npz'):
    q = np.load(WK + 'road_y.npz'); rx = np.column_stack([q['x'], q['z']]); rt_ = cKDTree(rx); fv = np.nonzero((foot > 0) & (st_v == 0) & np.isin(K, (1, 7, 9)))[0]; tx = np.zeros(nv); tz = np.zeros(nv); a = x[eb] - x[ea]; b = z[eb] - z[ea]; l = np.maximum(np.hypot(a, b), 1e-6); tx[ea] = a / l; tz[ea] = b / l; tx[eb] = a / l; tz[eb] = b / l
    d, i = rt_.query(np.column_stack([x[fv], z[fv]]), k=8, distance_upper_bound=19)
    lo_ = np.full(nv, 1e9); hi_ = np.full(nv, -1e9); bd = np.full(nv, 9)
    for k in range(8):
        ok = np.isfinite(d[:, k]) & ((d[:, k] < 13) | brv[fv]); v = fv[ok]; j = i[ok, k]; dx = x[v] - q['x'][j]; dz = z[v] - q['z'][j]; al = np.abs(dx * q['tx'][j] + dz * q['tz'][j]); par = np.abs(tx[v] * q['tx'][j] + tz[v] * q['tz'][j]); dl_ = np.where((la1[v] == 0) & brv[v], 0, np.abs(q['lay'][j].astype(int) - la1[v])); g_ = (al < 2.2) & (par > .97) & (dl_ <= np.where(pn[v] < 8, 1, 0)) & (d[ok, k] > 1.2) & (q['y'][j] - gf[v] > 1.5); v = v[g_]; j = j[g_]; dl_ = dl_[g_]; lo_[v] = np.minimum(lo_[v], q['y'][j]); hi_[v] = np.maximum(hi_[v], q['y'][j]); b_ = dl_ < bd[v]; bes[v[b_]] = q['y'][j[b_]]; bd[v[b_]] = dl_[b_]
    bes[hi_ - lo_ > 1.2] = np.nan   # two roads at different heights: no telling
    up = np.where(np.isfinite(bes), np.maximum(up, bes - gf + 3), up).astype(np.float32); print('footway vertices beside a road deck', int(np.isfinite(bes).sum()))
fl = (K != 0) & (K != 6); hi = np.where(fl, np.maximum(gf + up, np.minimum(hiw + 7, gf + 95)), gf + up); lo = np.where(fl, np.minimum(gf - dn, np.maximum(low - 2, gf - np.where(K == 3, 330, 60))), gf - dn); h0 = np.floor(lo / Q).astype(np.int32); nb = np.minimum(1400, np.ceil(hi / Q).astype(np.int32) - h0 + 1); off = np.r_[0, np.cumsum(nb.astype(np.int64))][:-1]; tot = int(nb.sum()); print('states', tot, 'widest', int(nb.max()), '%.0f s' % (time.time() - t0), flush=True)
lvx = np.zeros(nv); q = np.nan_to_num(LV1[ew]); np.maximum.at(lvx, ea, q); np.maximum.at(lvx, eb, q)   # stairs from level 2 to 3 reach level 3
lay = np.maximum(np.maximum(1, lvx), np.maximum(la1, np.where(np.isfinite(E) & (E > 0), np.round((E - 1.5) / 4.5), 0))); top = np.where((foot > 0) | (st_v > 0), np.maximum(gf, np.where(hiw > -1e8, hiw, gf)) + 4 + 4.5 * lay, 1e6).astype(np.float32)
U = np.zeros(tot, np.float32); SV = np.zeros(tot, np.float32); top = np.where(np.isfinite(bes), np.maximum(top, bes + 1.5), top).astype(np.float32); HIGH = {508040811, 508040812, 650017188, 1460917621}; q = np.array([w['id'] in HIGH for w in W])[ew]; top[ea[q]] = 1e6; top[eb[q]] = 1e6;   # walkways of the Rainbow Bridge and the Gate Bridge, Takeshiba deck: really that high
lib.unary(Ct.c_int64(nv), P(off), P(h0), P(nb), P(g), P(gq), P(K), P(st_v), P(foot), P(endv), P(E), P(top), P(oy), P(om), P(ol), P(ps), P(pn), P(pz), P(pd), P(pc), P(U), P(SV)); print('costs', '%.0f s' % (time.time() - t0), flush=True)
# a layer without a bridge says little: often a road on the ground that something passes below
for v in np.nonzero((K == 1) & ~brv & ~WET & np.isfinite(g) & (st_v == 0) & ~(np.isfinite(E) & (foot > 0)))[0]: h = (h0[v] + np.arange(nb[v])) * Q - g[v]; U[off[v]:off[v] + nb[v]] += (.35 if few[v] else .15) * np.clip((np.abs(h) - .15) / .6, 0, 1)
# ---- wells
nw = {}; hand = np.full(nv, np.nan, np.float32)
def well(v, y, hw, c, name):
    h = (h0[v] + np.arange(nb[v])) * Q; U[off[v]:off[v] + nb[v]] += c * np.minimum(np.abs(h - y) / hw, 1); nw[name] = nw.get(name, 0) + 1
def bound(v, y, sgn, H1, H0, c, name):   # sgn +1: h >= y + H1 free, full cost at y + H0 ; -1: h <= y - H1
    h = (h0[v] + np.arange(nb[v])) * Q; d = sgn * (h - y); U[off[v]:off[v] + nb[v]] += c * np.clip((H1 - d) / (H1 - H0), 0, 1); nw[name] = nw.get(name, 0) + 1
rn = np.load(WK + 'rail_nodes.npz'); ry = dict(zip(rn['id'].tolist(), rn['y'].tolist())); iv = np.nonzero(vn >= 0)[0]; pin = np.full(nv, np.nan, np.float32)
R1 = np.load(WK + 'rail.npz'); R0 = np.load(WK + 'rail0.npz')['y']; R1y = R1['y']; rtree = cKDTree(np.column_stack([R1['x'], R1['z']])); npin = 0   # the tracks near tunnel mouths have been corrected since the node table was made: the station the node lies on gives the new height
for v in iv:
    y = ry.get(int(nid[vn[v]]))
    if y is None: continue
    q = [i for i in rtree.query_ball_point([x[v], z[v]], 1.6) if R1y[i] == R1y[i]]
    if q: i = min(q, key=lambda i: abs((R0[i] if R0[i] == R0[i] else R1y[i]) - y)); y1 = float(R1y[i]); npin += abs(y1 - y) > .3; y = y1 if abs(y1 - y) > .3 else y
    well(v, y, .5, 4, 'rail or expressway node'); pin[v] = y
print('nodes of tracks with a corrected height', npin)
for v, y in MW: well(v, y, .5, 3, 'tunnel mouth')
fi = np.nonzero(((K == 1) | (K == 7) | (K == 9)) & ~np.isin(vw, np.nonzero(CL < 40)[0]))[0]; ft = cKDTree(np.column_stack([x[fi], z[fi]]))
for l in open(L + 'foot_levels.ndjson'):
    r = json.loads(l); d, i = ft.query([r['x'], r['z']], k=2)
    for a, b in zip(d, i):
        if a < 1.6: well(fi[b], r['y'], .5, 2.5, 'foot_levels')
def seen_at(v, y):   # does the scan show a surface within 0.75 m of this height? (how clear, 0 .. 1, and its height)
    i = int(round(y / Q)) - int(h0[v]); a_, b_ = max(0, i - 3), min(int(nb[v]), i + 4)
    if b_ <= a_: return 0., y
    k = int(np.argmax(SV[off[v] + a_:off[v] + b_])); return float(SV[off[v] + a_ + k]), (h0[v] + a_ + k) * Q
for v in np.nonzero(np.isfinite(bes))[0]:   # a clear surface at the height of the road beside it is the walkway, not a roof over the pipes and girders below
    cl, yc = (0., 0.) if few[v] else seen_at(v, float(bes[v]) + .15); well(v, yc if cl > .45 else float(bes[v]) + .15, .7, 1.0 if few[v] or cl > .45 else .3, 'beside a road deck, seen' if cl > .45 else 'beside a road deck')
# hidden roads that run beside a visible twin (looked at): the twin's heights
TWIN = {253070422: 628330003, 151697306: 151697308}; twin = np.full(nv, np.nan, np.float32)
if os.path.exists(WK + 'road_y.npz'):
    q = np.load(WK + 'road_y.npz'); wid = {w['id']: i for i, w in enumerate(W)}; rw = q['w']
    for a, b in TWIN.items():
        e = np.nonzero(ew == wid[a])[0]; v = np.unique(np.r_[ea[e], eb[e]]); j = np.nonzero(rw == wid[b])[0]; d, i = cKDTree(np.column_stack([q['x'][j], q['z'][j]])).query(np.column_stack([x[v], z[v]])); twin[v] = np.where(d < 25, q['y'][j[i]], np.nan)
    for v in np.nonzero(np.isfinite(twin))[0]: well(v, float(twin[v]), .5, 4, 'twin road')
# places read by eye (hand.json: way id -> [metres from its start, height])
wid = {w['id']: i for i, w in enumerate(W)}
CUT = []
for a, p in json.load(open(__file__.rsplit('/', 1)[0] + '/hand.json')).items():
    if not a.isdigit(): continue
    e = np.nonzero(ew == wid[int(a)])[0]; q = np.r_[0, np.cumsum(ed[e])]; CUT += [int(e[min(len(e) - 1, int(np.searchsorted(q, c0, 'right')) - 1)]) for c0 in p.get('cut', [])]
    if 'p' not in p: continue
    e = np.nonzero(ew == wid[int(a)])[0]; vs = np.r_[ea[e], eb[e[-1]]]; q = np.r_[0, np.cumsum(ed[e])]; p = np.array(p['p'], float)
    for v, sv in zip(vs, q):
        if p[0, 0] - .5 <= sv <= p[-1, 0] + .5: well(int(v), float(np.interp(sv, p[:, 0], p[:, 1])), .5, 5, 'read by eye'); hand[v] = np.interp(sv, p[:, 0], p[:, 1])
PLv = np.load(WK + 'plat.npz'); isplat = np.zeros(nv, bool); isplat[PLv['v'][PLv['c'] > 1]] = True
for v, y, c_ in zip(PLv['v'], PLv['y'], PLv['c']):
    if K[v] != 3: well(int(v), float(y), .5, float(c_), 'platform beside a track')
# samples of st-bridges: a hint where the points are silent; bridge models count a little everywhere
for c in BJ:
    for v, k in BJ[c]:
        sr = Bq['s'][k]
        if sr == 0 and few[v]: well(v, Bq['y'][k], .5, 1.0, 'their reading, no points here')
        elif sr == 1 and c == 0 and few[v]: well(v, Bq['y'][k], .5, .6, 'their LOD3 road')
        elif sr == 2: well(v, Bq['y'][k], .5, .9 if few[v] else .4, 'bridge model')
        elif sr == 3: well(v, Bq['y'][k], .5, 1.5, 'drawing (assumed)')
# a level between a known deck and its headroom is impossible: at the height of that deck, or clear of it
def zone(v, a, b, c, name):
    h = (h0[v] + np.arange(nb[v])) * Q; U[off[v]:off[v] + nb[v]] += c * np.clip((h - a) / 1.0 + .5, 0, 1) * (h < b); nw[name] = nw.get(name, 0) + 1
oyn = O_['y']; odl = O_['dl']; omi = O_['mi']
for v in np.nonzero(np.isfinite(oyn[:, 0]) & np.isin(K, (1, 7, 9, 4)) & ~isplat)[0]:
    H1 = 5.5 if isr[v] else 3.2
    for q in range(3):
        y = float(oyn[v, q])
        if omi[v, q] < 1: continue   # beside it, not below
        if y == y and odl[v, q] > 0: zone(v, y - H1, y - .75, 1.2, 'too close below a known deck')
        elif y == y and odl[v, q] < 0: h = (h0[v] + np.arange(nb[v])) * Q; U[off[v]:off[v] + nb[v]] += 1.2 * ((h > y + .75) & (h < y + 4.4)); nw['too close above a known deck'] = nw.get('too close above a known deck', 0) + 1
# ---- crossings
C = dict(np.load(WK + 'cross.npz')); R = {k: v for k, v in np.load(WK + 'rail.npz').items() if k in ('y', 't')}; ce, te, kd, co, le, lo_, wo, we = C['e'], C['te'], C['kind'], C['co'], C['le'].astype(int), C['lo'].astype(int), C['wo'], C['we']; v = np.where(te < .5, ea[ce], eb[ce]); ordr = np.sign(le - lo_)
same = ordr == 0; m = same & (kd < 2); ordr[m] = np.where(LV0[we[m]] > LV1[wo[m]], 1, np.where(LV1[we[m]] < LV0[wo[m]], -1, 0))
m = (kd < 2); o2 = np.where(LV0[we] > LV1[wo], 1, np.where(LV1[we] < LV0[wo], -1, 0)); m &= np.isfinite(LV0[we]) & np.isfinite(LV0[wo]) & (ordr != 0) & (o2 != ordr); ordr[m] = 0; print('order by layer against the storeys', int(m.sum()))
isroad = lambda c: (c >= 10) & (c < 40)
fa = []; fb = []; f1 = []; f0 = []
for i in range(len(ce)):
    o = ordr[i]
    if o == 0: continue
    a = int(v[i]); up_road = CL[we[i]] < 40
    if kd[i] == 0:
        e2 = int(C['o'][i]); b = int(ea[e2] if C['to'][i] < .5 else eb[e2]); lowc = co[i] if o > 0 else CL[we[i]]; H1, H0 = (4.7, 3.2) if lowc < 40 else (2.9, 1.9); fa.append(a if o > 0 else b); fb.append(b if o > 0 else a); f1.append(H1); f0.append(H0)
    elif kd[i] == 1:
        if not np.isfinite(g[a]): continue
        if o > 0: H1, H0 = (4.7, 3.2) if co[i] < 40 else (2.9, 1.9); bound(a, g[a], 1, H1, H0, 3, 'above a plain way')
        else: H1, H0 = (5.4, 3.6) if up_road else (3.1, 2.1); bound(a, g[a], -1, H1, H0, 3, 'below a plain way')
    else:
        j = int(C['j'][i]); y = R['y'][j]; t = R['t'][j]
        if o > 0:
            if t == 5 or lo_[i] < 0 and np.isnan(y): continue
            if np.isnan(y): y = g[a] if lo_[i] == 0 else np.nan
            if y == y: bound(a, float(y), 1, 5.4 if co[i] < 10 else 5.0, 4.0 if co[i] < 10 else 3.5, 3, 'above rails')
        else:
            if t == 5: continue
            if np.isnan(y): y = g[a] if lo_[i] == 0 else np.nan
            if y == y: H1, H0 = (5.6, 3.2) if up_road else (3.3, 2.2); bound(a, float(y), -1, H1, H0, 3, 'below rails')
print(nw, 'order pairs', len(fa), '%.0f s' % (time.time() - t0), flush=True)
fa = np.array(fa, np.int32); fb = np.array(fb, np.int32); f1 = np.array(f1, np.float32); f0 = np.array(f0, np.float32); fc = np.full(len(fa), 3, np.float32)
k1e_ = lambda w: (KW[w] == 1) & ((FL[w] & 1) > 0) & ~np.array([q['id'] == 650017188 for q in W])[w]
# ---- slopes per edge
c = CL[ew]; s0 = np.where(c == 48, .8, np.where(np.isin(c, (41, 30)), .3, np.where(c >= 40, .115, np.where(c == 29, .16, .1)))); kf = np.floor(ed * s0 / Q + .6).astype(np.uint8); kf = np.maximum(kf, 1).astype(np.uint8); c1 = np.where(c == 48, 0, .015).astype(np.float32); cs = np.where(c == 48, .5, np.where(c >= 40, 1., np.where(c == 30, .6, 3.))).astype(np.float32); T = np.where(c == 48, 9, np.where(c >= 40, 20, np.where(c == 30, 40, np.where(c == 29, 45, 200)))).astype(np.float32)
# inside one bridge way without a joint a walkway does not jump (the lift towers of the Gate Bridge excepted)
thr = np.r_[False, (ew[1:] == ew[:-1]) & (ea[1:] == eb[:-1])]; thr = thr & np.r_[thr[1:], False]; q = (c >= 40) & (c < 48) & k1e_(ew) & thr; T[q] = 60
# plain paths and drives that share a node with a deck passing over them (a slip of the map): cheap to cut on their side
k1e = (KW[ew] == 1) & ((FL[ew] & 1) > 0); kc = np.zeros(nv, np.int32); np.add.at(kc, ea[k1e], 1); np.add.at(kc, eb[k1e], 1); k2e = KW[ew] == 1; k2 = np.zeros(nv, np.int32); np.add.at(k2, ea[k2e], 1); np.add.at(k2, eb[k2e], 1); mid = (kc >= 1) & (k2 >= 2); q = ~wf[ew] & (c >= 29) & (mid[ea] | mid[eb]); T[q & (c != 48)] = 7; T[q & (c == 48)] = 6
k3e = k1e & (LV0[ew] >= 1); k3 = np.zeros(nv, np.int32); np.add.at(k3, ea[k3e], 1); np.add.at(k3, eb[k3e], 1); T[q & (c != 48) & ((mid & (k3 >= 1))[ea] | (mid & (k3 >= 1))[eb])] = 2; print('plain edges at the middle of a bridge', int(q.sum()))
T[lift[ea] | lift[eb]] = 2      # a lift is a jump
q = ~wf[ew] & (MIDT[ea] | MIDT[eb]) & (c != 48); T[q] = np.minimum(T[q], np.where(c[q] >= 40, 3, np.where(c[q] >= 29, 14, 40)))      # the street above a tunnel
kr = np.zeros(nv, np.int32); m = k2e & (c < 40); np.add.at(kr, ea[m], 1); np.add.at(kr, eb[m], 1); q = ~wf[ew] & (c < 29) & ((mid & (kr == 0))[ea] | (mid & (kr == 0))[eb]); T[q] = 2; print('streets tied to a footbridge above them', int(q.sum()))
for e in CUT: T[e] = .5; kf[e] = 250
q = (c == 29) & k1e & ((vn[ea] >= 0) | (vn[eb] >= 0)); T[q] = 14      # ramps of buildings that the map ties to the street at the wrong end
# a node that ways of different floors share (a slip of the map): cheap to cut
lo_f = np.full(nv, -99.); hi_f = np.full(nv, 99.); q = np.isfinite(LV0[ew]) & (vn[ea] >= 0); 
nl = {}
for e in np.nonzero(np.isfinite(LV0[ew]) & wf[ew])[0]:
    for v in (ea[e], eb[e]):
        if vn[v] >= 0: nl.setdefault(int(v), set()).add((int(ew[e]), float(LV0[ew[e]]), float(LV1[ew[e]])))
cutv = {v for v, s in nl.items() if len(s) > 1 and max(q[1] for q in s) > min(q[2] for q in s)}; q = np.zeros(nv, bool); q[list(cutv)] = True; m = (q[ea] | q[eb]) & wf[ew]; T[m] = np.minimum(T[m], 4); print('nodes shared by ways of different floors', len(cutv))
H = np.zeros(nv, np.int32); MG = np.zeros(nv, np.float32); SW = 26; tr = np.zeros(SW)
nc = lib.run(Ct.c_int64(nv), P(off), P(h0), P(nb), P(U), Ct.c_int64(len(ea)), P(ea), P(eb), P(kf), P(c1), P(cs), P(T), Ct.c_int64(len(fa)), P(fa), P(fb), P(f1), P(f0), P(fc), SW, Ct.c_float(.4), P(H), P(MG), P(tr)); print('chains', nc, 'change per sweep', np.round(tr[[0, 1, 2, 5, 10, 20, 25]], 4), '%.0f s' % (time.time() - t0), flush=True)
h = (H * Q).astype(np.float32); m = np.zeros(nv, np.float32); cn = np.zeros(nv, np.int32); sd = np.zeros(nv, np.float32); lib.refine(Ct.c_int64(nv), P(g), P(h), P(st_v), P(ps), P(pn), P(pz), P(pd), P(m), P(cn), P(sd)); ev = SV[off + np.clip(H - h0, 0, nb - 1)]
# short bridges with steep ends: the search keeps to the usual slopes, but the scan shows one clear surface a little above or below its line: that is the deck
dom = np.where(np.isin(K, (1, 9)) & (st_v == 0) & (pn >= 20) & (dsh >= .6) & (dn_ >= 12) & ~isplat & ~np.isfinite(hand) & ~np.isfinite(mouth) & np.isfinite(g) & (dom < cap + 1), dom, np.nan)
far_ = np.isfinite(dom) & (np.abs(dom - h) > .3) & (np.abs(dom - h) < 1.15); good = far_ | (np.isfinite(dom) & (np.abs(dom - h) <= .3)); ns = 0; nb_ = 0
o = np.argsort(ew, kind='stable'); wb = np.searchsorted(ew[o], np.arange(len(W) + 1)); snapped = np.zeros(nv, bool)
for w in np.unique(ew[far_[ea] | far_[eb]]):
    e = o[wb[w]:wb[w + 1]]; vs = np.r_[ea[e], eb[e[-1]]]; f = far_[vs]; k = good[vs]; d = dom[vs]; nx = np.r_[k[1:] & k[:-1] & (np.abs(np.diff(d)) < .16 * ed[e] + .12), False]; i = 0   # runs of neighbours whose surfaces go on into each other
    while i < len(vs):
        if not k[i]: i += 1; continue
        j = i
        while nx[j]: j += 1
        if j - i >= 2 and f[i:j + 1].any(): t = vs[i:j + 1][f[i:j + 1]]; snapped[t] = True; ns += len(t); nb_ += 1
        i = j + 1
hb = h.copy(); h[snapped] = dom[snapped].astype(np.float32); m[snapped] = h[snapped]; cn[snapped] = dn_[snapped]; sd[snapped] = dsd[snapped]; ev = np.where(snapped, np.maximum(ev, dsh), ev).astype(np.float32); print('decks a little beside the line of the search: vertices', ns, 'runs', nb_, '%.0f s' % (time.time() - t0))
np.savez(WK + 'lev.npz', storey=storey, h=h, hb=hb, mg=MG, m=m, cnt=cn, sd=sd, ev=ev, brv=brv, plat=isplat, K=K, E=E, gf=gf, pin=pin, mouth=mouth, bes=bes, twin=twin, hand=hand, lift=lift, st=st_v, endv=endv, fa=fa, fb=fb, f1=f1, f0=f0); d = np.abs(h[ea] - h[eb]); j = d > (np.where(c == 48, 1.0, .3) * np.maximum(ed, 1) + .3); print('jumps', int(j.sum()), 'on flagged', int((j & wf[ew]).sum())); print('%.0f s' % (time.time() - t0))
