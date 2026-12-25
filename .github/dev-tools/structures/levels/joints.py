# nodes of the map at which ways meet although the lines give them two heights (used by descend.py, before and after the open ends are followed; alone: joints.py lines3.pkl [--list] shows what it would do)
#   footways  a footbridge that lies on the ground (or on the track it crosses) between pieces 2 m and more above it was put between its grounded ends by the network: it takes the height of the pieces that join it, level or
#             with an even gradient up to 1:7; an end that nobody joins stays up there (lift, closed end). The same for the upper end of stairs that lie flat on the ground
#   roads     no road has two heights at a node: the more certain height counts (measured deck or ramp, bridge, ground), the other ways come to it with an even gradient over 12 to 90 m, through all their neighbours
#   both      a footway that lies on the ground where a road up to 4 m higher crosses its node climbs to it when a gradient of 1:4 is enough
#   apart     a node with a lift of the map (lifts.ndjson of the shapes stage, if it is there) keeps its two heights, and so do a plain footway below a deck (nothing shows how one gets up there), the turns of a helical ramp and the
#             floors of car parks (places in linefix.json, "apart")
import collections, heapq, json, math, os, sys
import numpy as np
MEAS, INTER, MODEL, ASSUMED = 1, 2, 3, 4
class Joints:
    def __init__(self, OUT, ground, lifts=(), apart=(), aisles=(), scan=None):      # aisles: lines that are lanes of a car park (they lie on one floor with the lane they join); scan: function [(x, z)] -> [[(height T.P., share)]], the surfaces of the point scan
        self.O = OUT; self.scan = scan; self.apart = list(apart); self.aisles = set(aisles); self.ground = ground; self.log = []; self.nodes = []; self.changed = {}; self.L = collections.defaultdict(list)
        for x, z in lifts: self.L[(int(x // 8), int(z // 8))].append((x, z))
        self.V = collections.defaultdict(list)
        for i, o in enumerate(OUT):
            if o['g'] not in (1, 2, 3) or len(o['x']) < 2: continue
            v = o.get('v'); n = len(o['x']); K = range(n) if v is None or len(v) != n or 'new' in o else sorted({0, n - 1, *np.nonzero(np.asarray(v) >= 0)[0].tolist()})
            for k in K: self.V[self.key(o['x'][k], o['z'][k])].append((i, k))
        self.V = {k: w for k, w in self.V.items() if len({a[0] for a in w}) > 1 and not any(math.hypot(k[0] - a[0], k[1] - a[1]) < a[2] for a in self.apart)}; self.G = {}
        self.N = collections.defaultdict(list)
        for k, w in self.V.items():
            for i, j in w: self.N[i].append((j, [a for a in w if a[0] != i]))
        for i in self.N: self.N[i].sort(key=lambda a: a[0])
    key = staticmethod(lambda x, z: (round(float(x), 1), round(float(z), 1)))
    def lift(self, x, z): return any(math.hypot(a - x, b - z) < 3 for i in (-1, 0, 1) for j in (-1, 0, 1) for a, b in self.L.get((int(x // 8) + i, int(z // 8) + j), ()))
    def g(self, i):
        if i not in self.G: o = self.O[i]; self.G[i] = np.nan_to_num(self.ground(o['x'], o['z']), nan=-1e9)
        return self.G[i]
    def meas(self, i, k): o = self.O[i]; n = len(o['x']); return o['sc'][min(k, n - 2)] == MEAS or k > 0 and o['sc'][k - 1] == MEAS
    def kind(self, i, k): o = self.O[i]; return int(o['k'][min(k, len(o['x']) - 2)])
    def y(self, i, k): return float(self.O[i]['y'][k])
    def put(self, i, y, why, m=None):      # new heights of a line
        o = self.O[i]; old = np.array(o['y'], float); y = np.asarray(y, float); d = np.abs(y - old) > .02
        if not d.any(): return False
        o['y'] = y; o['sc'] = np.array(o['sc']); o['cf'] = np.array(o['cf']); o['k'] = np.array(o['k']); e = d.copy(); e[:-1] |= d[1:]; e[-1] |= e[-2]      # flags belong to the piece from a point to the next one
        up = y - self.g(i); o['sc'][e] = INTER; o['cf'][e] = np.minimum(o['cf'][e], .5); hi = up > .6
        if o['g'] == 3: o['k'][e] = 3
        elif o['br'] == 1: o['k'][e] = np.where(hi[e], np.where(o['k'][e] == 9, 9, 8 if o['g'] == 2 else 2), 0)
        elif o['br'] == 2 and o['lay'] < 0: o['k'][e] = np.where(up[e] < -1, 7, o['k'][e])
        else: o['k'][e] = np.where(hi[e], np.where(o['k'][e] == 9, 9, 3), np.where(np.isin(o['k'][e], (3, 8, 2, 1)), 0, o['k'][e]))
        w = int(np.argmax(np.abs(y - old))); self.changed[i] = self.changed.get(i, 0) + 1; self.log.append((why, o['id'], o['g'], round(float(o['x'][w])), round(float(o['z'][w])), round(float(o['s'][-1] - o['s'][0])), round(float(old[w]), 1), round(float(y[w]), 1), o.get('nm') or '')); return True
    # ---- footbridges and stairs that lie on the ground
    def raise_(self, rounds=8):
        n = 0
        for _ in range(rounds):
            c = 0
            for i, nodes in self.N.items():
                o = self.O[i]
                if o['g'] == 1 and not (o['lay'] >= 1 and o['br'] == 0) and i not in self.aisles or o['g'] == 2 and o['br'] != 1 and o['lay'] < 1 or not np.isfinite(o['y']).all(): continue
                if o['g'] == 3: c += self.stairs(i, nodes); continue
                g = self.g(i); T, A = [], []; ai = i in self.aisles
                for k, W in nodes:
                    if self.kind(i, k) in (7, 10): continue
                    y = self.y(i, k); W = [(j, m) for j, m in W if np.isfinite(self.y(j, m)) and self.kind(j, m) != 7]; low = (abs(y - g[k]) < 1.3 or ai) and (not self.meas(i, k) or o['g'] == 1); hi = [self.y(j, m) for j, m in W if self.y(j, m) > y + 2 and self.y(j, m) > g[k] + 2 and not (ai and self.y(j, m) > y + 12)]
                    same = [(j, m) for j, m in W if abs(self.y(j, m) - y) < 1]; plain = [(j, m) for j, m in same if self.O[j]['br'] != 1 and not self.head(j, m) or self.meas(j, m)]
                    if low and hi: T.append((k, min(hi), bool(plain)))
                    elif plain and not ai or self.meas(i, k): A.append((k, y))
                if not T or not ai and (o['g'] == 1 and len(T) < 2 or all(p for _k, _h, p in T) and len(T) < 2): continue
                s = o['s'] - o['s'][0]; pts = sorted([(float(s[k]), h, 1, k) for k, h, p in T] + [(float(s[k]), y, 0, k) for k, y in A]); keep = [a for a in pts if a[2]]
                for a in pts:            # a place on the ground stays when a ramp of 1:7 leads there, or when the scan measured it
                    if a[2]: continue
                    d = min(abs(a[0] - b[0]) for b in keep if b[2]); h = min((b for b in keep if b[2]), key=lambda b: abs(a[0] - b[0]))[1]
                    if abs(h - a[1]) <= .15 * d: keep.append(a)
                keep.sort(); y = np.interp(s, [a[0] for a in keep], [a[1] for a in keep]); m0 = o['sc'] == MEAS
                if o['g'] == 2 and m0.any(): y = np.where(m0 & (np.abs(o['y'] - g) > 1.3), o['y'], y)
                c += self.put(i, y, 'footbridge raised' if o['g'] == 2 else 'upper floor')
            n += c
            if not c: break
        return n
    def head(self, i, k):      # stairs whose upper end this could be: they do not climb from here
        o = self.O[i]; return o['g'] == 3 and k in (0, len(o['x']) - 1) and self.y(i, 0 if k else len(o['x']) - 1) < self.y(i, k) + 1.2
    def stairs(self, i, nodes):
        o = self.O[i]; g = self.g(i); s = o['s'] - o['s'][0]; n = len(s); c = 0
        for k, W in nodes:
            if k not in (0, n - 1) or self.kind(i, k) in (7, 10) or self.meas(i, k): continue
            y = self.y(i, k); W = [(j, m) for j, m in W if np.isfinite(self.y(j, m)) and self.kind(j, m) != 7]
            if abs(y - g[k]) > 1.3 or any(abs(self.y(j, m) - y) < 1 and (self.meas(j, m) or self.O[j]['br'] == 1) for j, m in W): continue
            hi = [self.y(j, m) for j, m in W if self.y(j, m) > y + 1.5 and self.y(j, m) > g[k] + 1.5]
            if not hi: continue
            h = min(hi); t = s if k else s[-1] - s; mm = np.array([self.meas(i, q) for q in range(n)]); f = [q for q in range(n) if mm[q]]; a = (max(f) if k else min(f)) if f else (0 if k else n - 1); d = abs(float(t[k] - t[a]))
            if d < .5 or abs(h - self.y(i, a)) > 1.15 * d: continue
            yn = np.array(o['y'], float); r = np.arange(a, k + 1) if k else np.arange(0, a + 1); yn[r] = np.interp(t[r], *zip(*sorted([(float(t[a]), self.y(i, a)), (float(t[k]), h)]))); c += self.put(i, yn, 'stairs raised')
        return c
    # ---- roads (and one and the same footway): one height at every node
    def rank(self, i, k):
        o = self.O[i]; up = self.y(i, k) - self.g(i)[k]; me = self.meas(i, k); sc = min(int(o['sc'][min(k, len(o['x']) - 2)]), int(o['sc'][max(0, k - 1)]))
        if o['br'] == 2: return .7
        return 3. if me and up > 1 else 2. if o['br'] == 1 and up > 1 and sc != ASSUMED else 1.5 if me else .5 if sc == ASSUMED else 1. if up > 1 else .8
    def even(self, lim=.3, least=.25):
        from scipy.sparse import coo_matrix, identity
        from scipy.sparse.linalg import spsolve
        C = []; n = 0
        for (x, z), W in self.V.items():
            for f in (1, 2, 3):
                w = [(i, k) for i, k in W if self.O[i]['g'] in ((1,) if f == 1 else (2, 3) if f == 2 else (1, 2)) and np.isfinite(self.y(i, k)) and self.kind(i, k) != 10]
                if f == 2: ids = collections.Counter(self.O[i]['id'] for i, k in w); w = [(i, k) for i, k in w if ids[self.O[i]['id']] > 1 and self.O[i]['g'] == 2]
                if f == 3:
                    r = [a for a in w if self.O[a[0]]['g'] == 1 and self.kind(*a) != 7]
                    if not r: continue
                    r = max(r, key=lambda a: self.rank(*a)); w = [a for a in w if self.O[a[0]]['g'] == 2 and self.kind(*a) != 7 and self.y(*a) < self.y(*r) - least and self.y(*a) - self.g(a[0])[a[1]] < 1.3]
                    if not w or any(self.O[i]['g'] == 2 and abs(self.y(i, k) - self.y(*r)) < 1 for i, k in W): continue
                    w.append(r)
                if len({i for i, k in w}) < 2: continue
                ys = [self.y(i, k) for i, k in w]; d = max(ys) - min(ys); see = [self.y(i, k) for i, k in w if self.kind(i, k) != 7]; 
                if not see or len(see) < 2 and max(abs(see[0] - a) for a in ys) < 1: continue
                if d > least and d < (9.4 if f == 1 else 3.5 if f == 2 else 4.2): C.append((d, x, z, f, w))
        C.sort(key=lambda a: -a[0]); self.sure = {}
        if self.scan:       # the height that the scan shows at the node counts more than any other
            far = [q for q in C if q[0] >= .9]
            for (d, x, z, f, w), pk in zip(far, self.scan([q[1:3] for q in far]) if far else []):
                for i, k in w: self.sure[(i, k)] = 1.6 if any(abs(h - self.y(i, k)) < .4 and sh >= .35 for h, sh in pk or ()) else 0.
        for d, x, z, f, w in C:
            ys = [self.y(i, k) for i, k in w]; d = max(ys) - min(ys)
            if not least < d < 9.6: continue
            both = [self.y(i, k) for i, k in w if self.rank(i, k) == 3 and (self.sure.get((i, k), 0) or not any(self.sure.get(a, 0) for a in w))]
            if both and max(both) - min(both) > 1: self.log.append(('left: both measured', self.O[w[0][0]]['id'], f, round(x), round(z), round(d, 1), round(max(both), 1))); continue
            top = max(w, key=lambda a: (self.rank(*a) + self.sure.get(a, 0), self.y(*a))) if f < 3 else w[-1]; h = self.y(*top); own = (1,) if f == 1 else (2,); gr = .07 if f == 1 else .12; far = float(np.clip(d / gr, 12, 90))
            # everything within `far` metres on the network of roads (footways) that no scan point holds up
            todo = []
            for i, k in w: todo.append((0., i, k))
            if f == 3: todo.pop()
            heapq.heapify(todo); seen = {}
            while todo:
                t, i, k = heapq.heappop(todo)
                if seen.get((i, k), 1e9) <= t: continue
                seen[(i, k)] = t; o = self.O[i]; nn = len(o['x'])
                if t > far or self.kind(i, k) == 10: continue
                sure = t > 0 and self.rank(i, k) == 3 and (i, k) != top      # a deck or ramp the scan has seen stays
                if i == top[0] and self.meas(i, k) and self.y(i, k) - self.g(i)[k] > 1: sure = True
                if sure and t > 0: continue
                for q in (k - 1, k + 1):
                    if 0 <= q < nn: heapq.heappush(todo, (t + abs(float(o['s'][q] - o['s'][k])), i, q))
                for a in self.V.get(self.key(o['x'][k], o['z'][k]), ()):
                    j, m = a
                    if j != i and self.O[j]['g'] in own and abs(self.y(j, m) - self.y(i, k)) < .5: heapq.heappush(todo, (t, j, m))
                    if len(seen) > 4000: break
            par = {}
            def find(a):
                while par[a] != a: par[a] = par[par[a]]; a = par[a]
                return a
            for a in seen: par[a] = a
            for (i, k) in seen:
                q = self.key(self.O[i]['x'][k], self.O[i]['z'][k])
                for a in self.V.get(q, ()):
                    if a in seen and a != (i, k) and q != (x, z) and abs(self.y(*a) - self.y(i, k)) < .5: par[find(a)] = find((i, k))      # at the node itself every line has its own correction
            ix = {}
            for a in seen: ix.setdefault(find(a), len(ix))
            N_ = len(ix); at = {a: ix[find(a)] for a in seen}; y0 = np.zeros(N_); fixed = {}
            for a, t in seen.items():
                y0[at[a]] = self.y(*a)
                if t > far or self.kind(*a) == 10 or t > 0 and (self.rank(*a) == 3): fixed[at[a]] = self.y(*a)
            # ends of lines on which other lines hang that are not in the set; ends where the map goes on over plain ground
            for a, t in seen.items():
                i, k = a; q = self.key(self.O[i]['x'][k], self.O[i]['z'][k])
                if t > 0 and k in (0, len(self.O[i]['x']) - 1) and not any(b[0] != i and abs(self.y(*b) - self.y(i, k)) < .5 for b in self.V.get(q, ())): fixed.setdefault(at[a], self.y(i, k))
                for b in self.V.get(q, ()):
                    if b not in seen and self.O[b[0]]['g'] in ((1,) if f == 1 else (2, 3)) and abs(self.y(*b) - self.y(i, k)) < .5 and q != (x, z): fixed.setdefault(at[a], self.y(i, k))
            for a in w:
                if a in at: fixed[at[a]] = h
            ea, eb, ew = [], [], []
            for (i, k) in seen:
                if (i, k + 1) in seen: ea.append(at[(i, k)]); eb.append(at[(i, k + 1)]); ew.append(1 / max(.3, float(self.O[i]['s'][k + 1] - self.O[i]['s'][k])))
            if not ea: continue
            ea, eb, ew = np.array(ea), np.array(eb), np.array(ew); Y = y0.copy()
            for k, v in fixed.items(): Y[k] = v
            free = np.array([k for k in range(N_) if k not in fixed])
            if len(free):
                # the correction is spread evenly, the shape of the ground below stays: laplace(new - old) = 0
                D = Y - y0; Lp = coo_matrix((np.r_[ew, ew, -ew, -ew], (np.r_[ea, eb, ea, eb], np.r_[ea, eb, eb, ea])), shape=(N_, N_)).tocsr(); fx = np.array(sorted(fixed)); D[free] = spsolve((Lp[free][:, free]).tocsc() + 1e-9 * identity(len(free), format='csc'), -Lp[free][:, fx] @ D[fx]); Y = y0 + np.nan_to_num(D)
            ch = np.abs(Y - y0) > .03; e = ch[ea] | ch[eb]; sl = float((np.abs(Y[ea] - Y[eb]) * ew)[e].max()) if e.any() else 0.; old = float((np.abs(y0[ea] - y0[eb]) * ew)[e].max()) if e.any() else 0.
            if sl > max(lim if f == 1 else .35 if f == 2 else .25, old + .02): self.log.append(('left: too steep', self.O[w[0][0]]['id'], f, round(x), round(z), round(d, 1), round(sl, 2), round(h, 1), self.O[top[0]].get('nm') or '')); continue
            self.nodes.append((round(d, 1), round(x), round(z), f, round(h, 1), round(float(self.g(top[0])[top[1]]), 1), self.rank(*top), round(sl, 2), ' | '.join('%d%s %s %.1f r%.1f' % (self.O[i]['id'], ' BT'[self.O[i]['br']], 'c%d' % self.O[i]['c'], self.y(i, k), self.rank(i, k)) for i, k in sorted(w, key=lambda a: -self.y(*a))), self.O[top[0]].get('nm') or ''))
            by = collections.defaultdict(list)
            for (i, k) in seen: by[i].append(k)
            for i, K in by.items(): yn = np.array(self.O[i]['y'], float); yn[K] = [Y[at[(i, k)]] for k in K]; n += self.put(i, yn, 'one height at the node')
        return n
    def left(self, least=.3):       # what stays: [(x, z, difference, [ids])]
        r = []
        for (x, z), W in self.V.items():
            w = [(self.y(i, k), self.O[i]['id'], self.O[i]['g']) for i, k in W if np.isfinite(self.y(i, k)) and self.kind(i, k) not in (7, 10)]
            if len(w) > 1 and max(w)[0] - min(w)[0] > least: r.append((x, z, round(max(w)[0] - min(w)[0], 2), sorted({a[1] for a in w}), sorted({a[2] for a in w}), self.lift(x, z)))
        return r
def apart():
    p = os.path.dirname(os.path.abspath(__file__)) + '/linefix.json'; return [q[:3] for q in json.load(open(p, encoding='utf-8')).get('apart', [])]
def lifts():
    from common import ST_
    p = ST_ + 'sd-shapes/work/lifts.ndjson'
    return [(q['x'], q['z']) for q in map(json.loads, open(p, encoding='utf-8'))] if os.path.exists(p) else []
if __name__ == '__main__':
    import pickle; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); import ground
    from common import WK
    O = pickle.load(open(WK + sys.argv[1], 'rb')); J = Joints(O, ground.z15, lifts(), apart()); a = J.left(1.); print('nodes with two heights (1 m and more)', len(a), 'with a lift', sum(q[5] for q in a)); print('raised', J.raise_()); print('evened', J.even()); b = J.left(1.); print('left', len(b), 'with a lift', sum(q[5] for q in b), 'roads', sum(1 in q[4] for q in b)); print(collections.Counter(q[0] for q in J.log))
    if '--list' in sys.argv:
        for q in J.log: print(*q)
        for q in J.nodes: print('node', *q)
        for q in b: print('left', *q)
