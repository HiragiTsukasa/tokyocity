# step 5c: footways on station platforms: their height is that of the track beside them (+1.26 m, AGT 1.08, monorail 1.23)  -> work/plat.npz  v (vertex), y
import sys; sys.path.insert(0, __file__.rsplit('/', 1)[0])
from common import *
import pickle
from scipy.spatial import cKDTree
from shapely.geometry import Polygon, LineString, Point
from shapely import prepare, contains_xy
t0 = time.time(); s = dict(np.load(WK + 'st.npz')); R = {k: v for k, v in np.load(WK + 'rail.npz').items() if k in ('x', 'z', 'y', 't', 'w')}; RW = pickle.load(open(WK + 'rail_ways.pkl', 'rb')); x, z = s['x'], s['z']; ew, ea, eb = s['ew'], s['ea'], s['eb']; W = pickle.load(open(WK + 'net.pkl', 'rb'))['ways']; on = lambda v: v not in (None, 'no')
lay = lambda t: intlayer(t['layer']) if 'layer' in t else 1 if on(t.get('bridge')) else -1 if on(t.get('tunnel')) else 0
def lvl(t):
    try: return float(str(t.get('level')).split(';')[0])
    except ValueError: return None
rl = np.array([lay(w['t']) for w in RW]); H = np.array([1.08 if w['cls'] in ('light_rail',) and 'ゆりかもめ' in str(w['t'].get('name')) + str(w['t'].get('operator')) or 'ライナー' in str(w['t'].get('name')) else 1.23 if w['cls'] == 'monorail' else 1.26 for w in RW])
k = np.isfinite(R['y']) & np.isin(R['t'], (1, 2, 3, 4)) & np.array([w['kind'] != 'motorway' for w in RW])[R['w']]; j = np.nonzero(k)[0]; T = cKDTree(np.column_stack([R['x'][j], R['z'][j]])); f = np.nonzero(CLf := (s['CL'][ew] >= 40) & (s['CL'][ew] != 47))[0]; vs = np.unique(np.r_[ea[f], eb[f]]); vt = cKDTree(np.column_stack([x[vs], z[vs]])); LV = {}
for e in f:
    for v in (ea[e], eb[e]): LV.setdefault(int(v), set()).add(int(ew[e]))
TX = np.zeros(len(R['x'])); TZ = np.zeros(len(R['x'])); m_ = R['w'][1:] == R['w'][:-1]; dx_ = np.diff(R['x']); dz_ = np.diff(R['z']); l_ = np.maximum(np.hypot(dx_, dz_), 1e-6); TX[:-1] = np.where(m_, dx_ / l_, 0); TZ[:-1] = np.where(m_, dz_ / l_, 0); e_ = np.nonzero(~np.r_[m_, False])[0]; e_ = e_[e_ > 0]; TX[e_] = TX[e_ - 1]; TZ[e_] = TZ[e_ - 1]   # direction of the track
out = {}; np_ = 0; g_ = np.load(WK + 'col.npz')['g']; CF = {}
def fits(w, pl_, v, y):
    """0: the way has nothing to do with that platform; .6: perhaps; 3: surely on it"""
    t = w['t']; own = w['c'] == 46 or '番線' in str(t.get('name')); la = lay(t); lv = lvl(t); up = y - float(g_[v]) if g_[v] == g_[v] else 0
    if pl_ >= 0 and up > -1 and (la < 0 or on(t.get('tunnel')) or (lv is not None and lv < 0)): return 0      # a passage below the station
    if own: return 3
    if la != pl_: return 0
    return 3 if up < 2.5 or la > 0 or (lv is not None and lv >= 1) else .6
def best_(ws, pl_, v, y): return max([fits(w, pl_, v, y) for w in ws if w['c'] != 48], default=0)
# platforms worked out by the station stage (floor seen in the scan, or the bed of their tracks): same heights here, so that ways and floors meet
DONE = set(); f6 = S + 'st/sd-walls/work/st6.json'; n6 = 0
if os.path.exists(f6):
    PF = json.load(open(f6)); tags = {}
    for l in open(V + 'data/osm/platform.ndjson', encoding='utf8'): p = json.loads(l); tags[p['id']] = p['tags']
    for p in PF:
        DONE.add(p['id']); q = np.concatenate([np.array(r['p'], float) for r in p['R'] if not r['hole']]); g = Polygon(np.array(p['R'][0]['p'], float)[:, :2]); g = (g if g.is_valid else g.buffer(0)).buffer(.6); pl_ = lay(tags[p['id']]) if p['id'] in tags else intlayer(p['layer'] or 0); c = g.centroid; r = max(math.hypot(c.x - a, c.y - d) for a, d in zip(q[:, 0], q[:, 1])) + 1
        cand = np.array([vs[i] for i in vt.query_ball_point([c.x, c.y], r)], int)
        if not len(cand): continue
        cand = cand[contains_xy(g, x[cand], z[cand])]; bs = np.array(p['base'], float)[:, :3] if p.get('base') else q; m = np.arange(0, 1, .02); ln = np.concatenate([bs[i] + (bs[i + 1] - bs[i]) * m[:, None] for i in range(len(bs) - 1)] + [bs[-1:]]); lt = cKDTree(ln[:, :2]); k = 0
        for v in cand:
            ways = [W[w] for w in LV[int(v)]]
            y_ = float(ln[lt.query([x[v], z[v]])[1], 2]); c_ = best_(ways, pl_, v, y_)
            if not c_: continue
            out[int(v)] = y_; CF[int(v)] = c_; k += 1
        n6 += k > 0
print('platforms of the station stage with footways on them', n6, 'vertices', len(out))
for l in open(V + 'data/osm/platform.ndjson', encoding='utf8'):
    p = json.loads(l); t = p['tags']
    if p['id'] in DONE: continue
    q = np.array(p['ll']); X, Z = ll2w(q[:, 0], q[:, 1]); area = len(q) > 3 and p['nd'][0] == p['nd'][-1] and t.get('area') != 'no'; g = Polygon(np.column_stack([X, Z])) if area else LineString(np.column_stack([X, Z])) if len(q) > 1 else None
    if g is None or g.is_empty: continue
    if not g.is_valid: g = g.buffer(0)
    pl_ = lay(t); b = g.buffer(.4 if area else 1.8); c = b.centroid; r = max(math.hypot(c.x - a, c.y - d) for a, d in (b.exterior.coords if b.geom_type == 'Polygon' else [(X[0], Z[0]), (X[-1], Z[-1])])); cand = [vs[i] for i in vt.query_ball_point([c.x, c.y], r + 1)]
    if not cand: continue
    ins = contains_xy(b, x[cand], z[cand]); cand = np.array(cand)[ins]
    if not len(cand): continue
    d, i = T.query(np.column_stack([x[cand], z[cand]]), k=12, distance_upper_bound=11); ok = 0
    for v, dd, ii in zip(cand, d, i):
        if int(v) in out: continue
        ways = [W[w] for w in LV[int(v)]]
        m = [(a, j[b_]) for a, b_ in zip(dd, ii) if np.isfinite(a) and abs(rl[R['w'][j[b_]]] - pl_) <= 1]
        if not m: continue
        ys = [R['y'][q_] for a, q_ in m]
        if max(ys) - min(ys) > 3: bl = min(abs(rl[R['w'][q_]] - pl_) for a, q_ in m); m = [t_ for t_ in m if abs(rl[R['w'][t_[1]]] - pl_) == bl]
        a, st = m[0]; y_ = float(R['y'][st] + H[R['w'][st]]); c_ = best_(ways, pl_, v, y_)
        if not c_: continue
        out[int(v)] = y_; CF[int(v)] = c_; ok += 1
    np_ += ok > 0
    if ok:   # the rest of the platform goes on at the height of the nearest place beside a known track
        kn = [int(v) for v in cand if int(v) in out]; kt = cKDTree(np.column_stack([x[kn], z[kn]]))
        for v in cand:
            v = int(v); ways = [W[w] for w in LV[v]]
            if v in out: continue
            a, b_ = kt.query([x[v], z[v]]); c_ = best_(ways, pl_, v, out[kn[b_]])
            if a < 200 and c_: out[v] = out[kn[b_]]; CF[v] = c_
# walkways with the number of a platform (ref=5, name '5番線') that no platform polygon holds: beside their track
nn = nw_ = 0
for i, w in enumerate(W):
    t_ = w['t']; r_ = str(t_.get('ref') or ''); nm = '番線' in str(t_.get('name') or '')
    if w['c'] < 40 or w['c'] in (47, 48) or not (nm or (r_ and all(p.strip().isdigit() and len(p.strip()) <= 2 for p in r_.split(';')))): continue
    e = np.nonzero(ew == i)[0]
    if not len(e) or s['ed'][e].sum() < 30: continue
    v_ = np.r_[ea[e], eb[e[-1]]]; d, k_ = T.query(np.column_stack([x[v_], z[v_]]), k=8, distance_upper_bound=6.5); pl_ = lay(t_); new = {}
    for v, dd, ii in zip(v_, d, k_):
        m = [(a, j[b_]) for a, b_ in zip(dd, ii) if np.isfinite(a) and abs(rl[R['w'][j[b_]]] - pl_) <= 1]
        if not m: continue
        ys = [R['y'][q_] for a, q_ in m]
        if max(ys) - min(ys) > 3: bl = min(abs(rl[R['w'][q_]] - pl_) for a, q_ in m); m = [p_ for p_ in m if abs(rl[R['w'][p_[1]]] - pl_) == bl]
        new[int(v)] = float(R['y'][m[0][1]] + H[R['w'][m[0][1]]])
    if len(new) < .6 * len(v_): continue
    i0 = [int(j[k_[q_][0]]) if np.isfinite(d[q_][0]) else -1 for q_ in range(len(v_))]; hx = np.gradient(x[v_]); hz = np.gradient(z[v_]); hl = np.maximum(np.hypot(hx, hz), 1e-6); par = [abs(hx[q_] * TX[i_] + hz[q_] * TZ[i_]) / hl[q_] for q_, i_ in enumerate(i0) if i_ >= 0]
    if np.median(par) < .9: continue      # a passage over or below the tracks, not along a platform
    k = np.array(sorted(new)); kt = cKDTree(np.column_stack([x[k], z[k]])); nw_ += 1
    for v in v_:
        if int(v) in out: continue
        out[int(v)] = new.get(int(v), new[int(k[kt.query([x[v], z[v]])[1]])]); CF[int(v)] = 3; nn += 1
print('walkways with a platform number beside a track', nw_, 'vertices', nn)
out = {a: b for a, b in out.items() if b == b}; v = np.array(sorted(out)); np.savez(WK + 'plat.npz', v=v, y=np.array([out[a] for a in v]), c=np.array([CF[a] for a in v])); print('sure', sum(CF[a] == 3 for a in v), 'perhaps', sum(CF[a] < 3 for a in v)); print('platforms with footways beside a known open track', np_, 'vertices', len(v), '%.0f s' % (time.time() - t0))
