# step 4b: places where the ground grid holds the deck of a railway or an expressway instead of the street below it (the scan's ground filter kept the deck): the street does not climb onto the deck
#   a run of vertices whose ground is the height of a deck of a higher layer, with ground at least 2 m lower at its ends (or beside it) -> ground put between the ends.   changes work/col.npz (g, gq = 1, fg = old ground) and work/col_z.npy (heights relative to the ground); run it after columns.py and over.py
import sys; sys.path.insert(0, __file__.rsplit('/', 1)[0])
from common import *
import pickle
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components, dijkstra
t0 = time.time(); s = np.load(WK + 'st.npz'); c = dict(np.load(WK + 'col.npz')); O = np.load(WK + 'over.npz'); ea, eb, ew, ed = s['ea'], s['eb'], s['ew'], s['ed'].astype(float); x, z = s['x'], s['z']; nv = len(x)
if 'fg' in c: print('done before'); sys.exit()
g = c['g'].astype(float); oy, dl = O['y'].astype(float), O['dl']; S0 = np.load(WK + 'side.npz')['g'].astype(float); low = np.nanmin(np.where(np.isfinite(S0), S0, 1e9), 1)
cand = np.zeros(nv, bool)
for q in range(oy.shape[1]): cand |= np.isfinite(oy[:, q]) & (dl[:, q] > 0) & (np.abs(oy[:, q] - g) < .9)
W = pickle.load(open(WK + 'net.pkl', 'rb'))['ways']
e = cand[ea] & cand[eb]; cc = connected_components(coo_matrix((np.ones(int(e.sum())), (ea[e], eb[e])), shape=(nv, nv)), directed=False)[1]; A = coo_matrix((np.maximum(ed, .01), (ea, eb)), shape=(nv, nv)).tocsr(); A = A + A.T; new = g.copy(); n = m = 0; fg = np.full(nv, np.nan, np.float32)
o = np.argsort(cc[cand], kind='stable'); vs = np.nonzero(cand)[0][o]; b = np.r_[np.nonzero(np.r_[True, np.diff(cc[vs]) != 0])[0], len(vs)]
for i in range(len(b) - 1):
    v = vs[b[i]:b[i + 1]]; top = float(np.median(g[v]))
    # free ground around the run on the network: where it is clearly below the deck
    D = dijkstra(A, directed=False, indices=v, min_only=True, limit=26.); r = np.nonzero(np.isfinite(D) & ~cand & np.isfinite(g))[0]
    if not len(r): continue
    lo = r[g[r] < top - 2.]; near = r[D[r] < 8]
    if not len(lo): continue
    beside = low[v] < g[v] - 2.
    # most of what lies around is low, or the ground beside is: the street passes below
    if not ((g[near] < top - 1.2).mean() > .5 if len(near) else False) and beside.mean() < .5: continue
    fg[v] = g[v]; n += 1
    # the slopes of the deck's edge belong to it too: neighbours that lie between
    k = r[(g[r] > np.median(g[lo]) + .8) & (D[r] < 7)]; fg[k] = g[k]
q = np.isfinite(fg); gn = np.where(q, np.nan, g); bad = np.isnan(gn) & q
for it in range(400):
    if not bad.any(): break
    sm = np.zeros(nv); kk = np.zeros(nv); ok = np.isfinite(gn); w = 1 / np.maximum(ed, .3); a = ok[ea] & bad[eb]; np.add.at(sm, eb[a], gn[ea[a]] * w[a]); np.add.at(kk, eb[a], w[a]); a = ok[eb] & bad[ea]; np.add.at(sm, ea[a], gn[eb[a]] * w[a]); np.add.at(kk, ea[a], w[a]); u = bad & (kk > 0)
    if not u.any(): break
    gn[u] = sm[u] / kk[u]; bad &= ~u
for it in range(60):   # straight between the ends
    sm = np.zeros(nv); kk = np.zeros(nv); a = q[eb] & np.isfinite(gn[ea]) & np.isfinite(gn[eb]); w = 1 / np.maximum(ed, .3); np.add.at(sm, eb[a], gn[ea[a]] * w[a]); np.add.at(kk, eb[a], w[a]); a = q[ea] & np.isfinite(gn[ea]) & np.isfinite(gn[eb]); np.add.at(sm, ea[a], gn[eb[a]] * w[a]); np.add.at(kk, ea[a], w[a]); u = q & (kk > 0); gn[u] = sm[u] / kk[u]
FL, LA = s['FL'], s['LA']; tw_ = ((FL & 2) > 0) & (LA <= 0) & np.array([w['t'].get('tunnel') != 'building_passage' for w in W]); opn = np.zeros(nv, bool); m = ~tw_[ew]; opn[ea[m]] = True; opn[eb[m]] = True      # lines marked as tunnels keep the hump above them: they are free to run below it
u = q & np.isfinite(gn) & opn; d = np.zeros(nv); d[u] = g[u] - gn[u]; m = q[ea] & q[eb]; print('runs', n, 'vertices', int(u.sum()), 'm', round(float(ed[m].sum())), 'lowered by p50 p95 max', np.round(np.percentile(d[u], [50, 95, 100]), 2).tolist() if u.any() else '')
if '-v' in sys.argv:
    import collections
    H = collections.defaultdict(list)
    for i in np.nonzero(m)[0]: H[int(ew[i])].append(i)
    for w_, l in sorted(H.items(), key=lambda t: -max(d[ea[i]] for i in t[1]) * len(t[1])): j = max(l, key=lambda i: d[ea[i]]); print('  %3.0f m %d %s %s %.1f -> %.1f at %.0f %.0f' % (sum(ed[i] for i in l), W[w_]['id'], W[w_]['t'].get('highway'), W[w_]['t'].get('name'), g[ea[j]], gn[ea[j]], x[ea[j]], z[ea[j]]))
q15 = u & np.isfinite(c['g15']); d15 = np.where(q15, c['g15'] - gn, 0); print('of them the z15 ground is more than 1.5 m too high at', round(float((d15[q15] > 1.5).mean()), 2))
cu = connected_components(coo_matrix((np.ones(int((u[ea] & u[eb]).sum())), (ea[u[ea] & u[eb]], eb[u[ea] & u[eb]])), shape=(nv, nv)), directed=False)[1]; P = []; kk = np.nonzero(u)[0]; kk = kk[np.argsort(cu[kk], kind='stable')]; b_ = np.r_[np.nonzero(np.r_[True, np.diff(cu[kk]) != 0])[0], len(kk)]; VW = {}
for a, w_ in zip(ea, ew): VW[int(a)] = int(w_)
for i in range(len(b_) - 1):
    v = kk[b_[i]:b_[i + 1]]
    if len(v) < 3: continue
    j = v[int(np.argmax(d[v]))]; P.append([round(float(x[j])), round(float(z[j])), round(float(g[j]), 1), round(float(gn[j]), 1), len(v), W[VW.get(int(j), int(VW.get(int(v[0]), 0)))]['id']])
P.sort(key=lambda p: p[3] - p[2]); json.dump(dict(note='places where the 0.5 m ground grid holds the deck of a railway or an expressway instead of the ground below it: x, z, height in the grid, ground put in its place, vertices, one way there', places=P), open(WK + 'falseground.json', 'w')); print('places', len(P))
if '-n' in sys.argv: sys.exit()
pz = np.load(WK + 'col_z.npy'); st, nn = c['start'], c['n']
for v in np.nonzero(u)[0]: a = int(st[v]); k = int(nn[v]); pz[a:a + k] = np.clip(pz[a:a + k].astype(int) + int(round(d[v] * 100)), -32000, 32000)
c['g'] = np.where(u, gn, g).astype(c['g'].dtype); c['gq'] = np.where(u, 1, c['gq']).astype(c['gq'].dtype); c['fg'] = np.where(u, fg, np.nan).astype(np.float32); np.savez(WK + 'col.npz', **c); np.save(WK + 'col_z.npy', pz); print('%.0f s' % (time.time() - t0))
