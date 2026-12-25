# step 9: what is every place of the station graph (kind, source, confidence), heights that run into the game's ground at the far ends, one profile per way
#   -> work/kind.npz (per vertex: yo final height, kd kind, sc source, cf confidence, wt weight of the own height against the ground, hard) , work/prof.pkl (list of pieces: way index, vertices)
# kinds: 0 ground 1 viaduct 2 bridge 3 ramp 4 embankment 5 cutting 6 underpass (open) 7 tunnel 8 footbridge 9 deck 10 inside a building ; sources: 1 measured 2 interpolated 3 taken from a model or neighbour 4 assumed
import sys; sys.path.insert(0, __file__.rsplit('/', 1)[0])
from common import *
import pickle
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import dijkstra, connected_components
t0 = time.time(); s = dict(np.load(WK + 'st.npz')); c_ = dict(np.load(WK + 'col.npz')); L_ = dict(np.load(WK + 'lev.npz')); Y_ = dict(np.load(WK + 'y.npz')); Sd = dict(np.load(WK + 'side.npz')); W = pickle.load(open(WK + 'net.pkl', 'rb'))['ways']
x, z, ea, eb, ew, ed, CL, FL, LA, wf, node = s['x'], s['z'], s['ea'], s['eb'], s['ew'], s['ed'].astype(float), s['CL'], s['FL'], s['LA'], s['wflag'], s['node']; nv = len(x); K = L_['K']; y = Y_['y'].astype(float); src = Y_['src']; g = c_['g'].astype(float); g15 = c_['g15'].astype(float); gf = L_['gf'].astype(float); gq = c_['gq']; jump = Y_['jump'] & (np.abs(y[ea] - y[eb]) > .5); G0 = np.where(np.isfinite(g), g, gf); on = lambda v: v not in (None, 'no')
G15 = np.where(np.isfinite(g15), g15, G0)
FGV = np.isfinite(c_['fg']) if 'fg' in c_ else np.zeros(nv, bool)
# ---- pieces: runs of edges of one way
st = np.nonzero(np.r_[True, (ew[1:] != ew[:-1]) | (ea[1:] != eb[:-1])])[0]; en = np.r_[st[1:], len(ew)]; P = []; njd = njc = 0; yv = {}
for a, b in zip(st, en):
    w = int(ew[a]); vs = np.r_[ea[a:b], eb[b - 1]]; j = np.nonzero(jump[a:b])[0]; Yp = y[vs].copy(); cut = []
    if len(j):
        q = 0; L = np.r_[0, np.cumsum(ed[a:b])]; J = [-1] + j.tolist() + [b - a]; n = len(vs)
        seg = [(J[i] + 1, J[i + 1]) for i in range(len(J) - 1)]   # vertices of the stretches between jumps
        # a short stretch at another height between two others, or at an end: the node belongs to a deck above or below
        plain = not wf[w]
        for i, (p, r) in enumerate(seg):
            ln = L[r] - L[p]
            if (plain and CL[w] >= 29 or p == r) and ln < (6 if plain else 1.5) and len(seg) > 1:
                lf = Yp[p - 1] if p > 0 else None; rt = Yp[r + 1] if r + 1 < n else None
                if lf is not None and rt is not None and abs(lf - rt) < 1.5: Yp[p:r + 1] = np.interp(L[p:r + 1], [L[p - 1], L[r + 1]], [lf, rt]); njd += 1
                elif lf is not None and rt is None: Yp[p:r + 1] = lf; njd += 1
                elif rt is not None and lf is None: Yp[p:r + 1] = rt; njd += 1
        cut = [int(k) + 1 for k in j if abs(Yp[k + 1] - Yp[k]) > .5]; njc += len(cut)
    e = [0] + cut + [len(vs)]
    for p, r in zip(e[:-1], e[1:]):
        if r - p < 2: continue
        P.append((w, vs[p:r], Yp[p:r], np.r_[0, np.cumsum(ed[a:b])][p:r], (p > 0) | (r < len(vs)) << 1))
print('pieces', len(P), 'nodes of other levels repaired', njd, 'cuts at jumps (lifts, gaps of the map)', njc, '%.0f s' % (time.time() - t0))
# ---- kind per vertex of a piece
steps = CL == 48; brw = (FL & 1) > 0; tuw = (FL & 2) > 0; minus = (FL & 8) > 0; plus = (FL & (1 | 4)) > 0; ind = ((FL & 32) > 0) | (np.array([w['t'].get('tunnel') == 'building_passage' for w in W]) & (((FL & 4) > 0) | ((FL & 16) > 0)) & (CL >= 40)); lev = (FL & 16) > 0
gs = Sd['g'].astype(float); GV = K == 6; WET = np.load(WK + 'wet.npz')['w']
mouth = np.zeros(nv, bool); m = tuw[ew]; mouth[ea[m]] = True; mouth[eb[m]] = True; mouth &= ~GV
A = coo_matrix((np.maximum(ed, .01), (ea, eb)), shape=(nv, nv)).tocsr(); dm = dijkstra(A, directed=False, indices=np.nonzero(mouth)[0], min_only=True, limit=120.) if mouth.any() else np.full(nv, np.inf); nearm = np.isfinite(dm)
def clean(m, L, mn):   # short runs of a mask away
    for v in (False, True):
        a, b = runs(m == v)
        for p, q in zip(a, b):
            if p == 0 and q == len(m): continue
            if L[min(q, len(L) - 1)] - L[max(p - 1, 0)] < mn: m[p:q] = not v
    return m
out = []
for w, vs, Yp, L, cf in P:
    c = CL[w]; foot = c >= 40; dg = Yp - G0[vs]; mn = 2.5 if foot else 4.0; t = W[w]['t']; n = len(vs); k = np.zeros(n, np.uint8); on_bridge = plus[w]
    if tuw[w] or (K[vs] == 3).mean() > .5:
        k[:] = 7; gv = GV[vs]
        if gv.mean() > .5 or (np.median(dg) > -.6 and dg.min() > -1.2): k[:] = 0
        if FGV[vs].any(): k[(k == 0) & (G15[vs] - Yp > .8)] = 5   # passage below a deck that the game's ground holds as a hump
        out.append(k); continue
    if (ind[w] and not brw[w]) or ((K[vs] == 5).mean() > .5 and not minus[w]):
        k[:] = np.where(np.abs(dg) < .6, 0, 10); out.append(k); continue
    up = clean(dg > (.5 if brw[w] else .8), L, mn); dn = clean(dg < -.8, L, mn)
    if steps[w]:
        hi, lo = dg.max(), dg.min(); k[:] = 3 if hi > .8 and hi >= -lo else 6 if lo < -.8 else 0; out.append(k); continue
    a = gs[vs]; h1 = np.fmax(a[:, 0], a[:, 1]); h2 = np.fmax(a[:, 2], a[:, 3]); l1 = np.fmin(a[:, 0], a[:, 1]); l2 = np.fmin(a[:, 2], a[:, 3]); f = foot and .6 or .7
    emb = clean((l1 < Yp - f) & (l2 < Yp - f) & (h1 < Yp + .5) & (h2 < Yp + .5), L, 6); cutt = clean((h1 > Yp + f) & (h2 > Yp + f) & (l1 > Yp - .5) & (l2 > Yp - .5), L, 6)
    k[emb] = 4; k[cutt] = np.where(minus[w] | nearm[vs[cutt]], 6, 5)
    k[up] = (9 if c in (42, 46) else 8) if (foot and on_bridge) else 2 if on_bridge else 3; k[up & WET[vs]] = 8 if foot else 2; k[dn] = 7
    fq = clean(FGV[vs] & (G15[vs] - Yp > .8), L, mn) & (k == 0); k[fq] = 5   # the game's ground holds the deck above the street (falseground.py): the street passes below it, the ground has to be opened
    out.append(k)
print('kinds', '%.0f s' % (time.time() - t0)); KD = out
# ---- hard places: everything of a flagged way that is not on the ground, or a kind other than ground; the rest runs into the game's ground
hard = np.zeros(nv, bool)
for (w, vs, Yp, L, cf), k in zip(P, KD):
    if wf[w]: hard[vs] = True
    else: hard[vs[np.isin(k, (1, 2, 3, 6, 7, 8, 9)) | (k == 5) & FGV[vs]]] = True      # 2 and 8 too: ways over water that the map does not mark as a bridge must not run into the river
d = dijkstra(A, directed=False, indices=np.nonzero(hard)[0], min_only=True, limit=60.); isf = np.zeros(nv, bool); isf[ea[CL[ew] >= 40]] = True; isf[eb[CL[ew] >= 40]] = True; isr = np.zeros(nv, bool); isr[ea[CL[ew] < 40]] = True; isr[eb[CL[ew] < 40]] = True; r0 = np.where(isr, 6., 2.); r1 = np.where(isr, 23., 11.); u = np.clip((np.where(np.isfinite(d), d, 99) - r0) / (r1 - r0), 0, 1); wt = np.where(hard, 1, 1 - u * u * (3 - 2 * u))
yo = G15 + (y - G15) * wt
# ---- source and confidence
meas = np.isin(src, (1, 2, 3)); tak = np.isin(src, (4, 5)); w_ok = Y_['w'] > .2; meas &= w_ok; tak &= w_ok; storey = np.isin(K, (5,)) | ((K == 7) & isf & ~isr)
dn_ = dijkstra(A, directed=False, indices=np.nonzero(meas | tak)[0], min_only=True, limit=400.); dn_ = np.where(np.isfinite(dn_), dn_, 999)
sc = np.where(meas, 1, np.where(tak, 3, np.where(dn_ < np.where(isr, 90, 40), 2, 4))).astype(np.uint8); sc[storey & (sc == 2)] = 4
HD = {int(a): p for a, p in json.load(open(__file__.rsplit('/', 1)[0] + '/hand.json')).items() if a.isdigit() and 'p' in p and 'assumed' in p.get('why', '')}; hv = np.zeros(nv, bool)
for i, w in enumerate(W):
    if w['id'] in HD: e = np.nonzero(ew == i)[0]; hv[ea[e]] = True; hv[eb[e]] = True
hv &= (src == 5) | (src == 0); sc[hv] = 4; print('places read by eye that are an assumption', int(hv.sum()))
cf = np.where(hv, .3, np.where(meas, np.where(src == 3, .7, .95), np.where(tak, .8, np.where(sc == 2, np.maximum(.45, .85 - dn_ / np.where(isr, 250, 110)), .3)))).astype(np.float32)
pickle.dump(dict(P=[(p[0], p[1].astype(np.int32), (G15[p[1]] + (p[2] - G15[p[1]]) * wt[p[1]]).astype(np.float32), p[3].astype(np.float32), int(p[4])) for p in P], K=KD), open(WK + 'prof.pkl', 'wb'), 4)
np.savez(WK + 'kind.npz', yo=yo.astype(np.float32), sc=sc, cf=cf, wt=wt.astype(np.float32), hard=hard, dn=dn_.astype(np.float32), G15=G15.astype(np.float32))
NM = ['ground', 'viaduct', 'bridge', 'ramp', 'embankment', 'cutting', 'underpass', 'tunnel', 'footbridge', 'deck', 'indoor']; T = np.zeros((6, 11)); TS = np.zeros((6, 5))
for (w, vs, Yp, L, c), k in zip(P, KD):
    q = (2 if CL[w] == 48 else 1 if CL[w] >= 40 else 0) + (0 if wf[w] else 3); dl = np.diff(L); np.add.at(T[q], k[:-1], dl); np.add.at(TS[q], sc[vs[:-1]], dl)
for q, nme in enumerate(('road flagged', 'foot flagged', 'steps flagged', 'road plain', 'foot plain', 'steps plain')): print('%-14s' % nme, ' '.join('%s %.1f' % (a, b / 1000) for a, b in zip(NM, T[q]) if b > 0), '| measured %.0f%% interpolated %.0f%% taken %.0f%% assumed %.0f%%' % tuple(100 * TS[q][i] / TS[q].sum() for i in (1, 2, 3, 4)))
print('%.0f s' % (time.time() - t0))
