# step 4a: railway and expressway tracks followed down to the tunnel mouths in the 0.5 m ground grid (called by railfill.py; the measuring stage had left these ends open or had taken the ground above the tunnel)
#   from every mouth outwards along the floor of the cutting until the measured track is met; open pieces between two tunnels; the last stretch before a mouth by going on from the measured track; monorail beams from the scan points
from common import *
from scipy.spatial import cKDTree
HAND = [  # read in pictures of the scan (railsection.py): x, z, half length m, height; all tracks within 6 m
    (-5687., 2405., 2., 25.6), (-5653.3, 2390.5, 2., 25.7), (-5881., 2482., 2., 26.6),   # Ginza line, portal east of Shibuya, end of the platform
    (-2578., 1870., 2., 24.65), (-2587.7, 1918.9, 2., 22.65)]                      # C1, tunnel mouth at Iikura
def fix(R, RW, y, q_, t_, tu, br, mot, verbose=True):
    n = len(R['x']); ch = R['ch']; w = R['w']; g = R['g'].astype(float); cls = np.array([q['cls'] for q in RW]); mono = np.array([q['cls'] == 'monorail' and 'モノレール' in (q['t'].get('name') or '') and '多摩' not in (q['t'].get('name') or '') for q in RW]); U = tu[w]; y0 = y.copy(); nm = [0] * 6; new = np.zeros(n, bool); REP = []
    def put(J, V, why):
        for a, v in zip(J, V):
            if not (abs(y[a] - v) < .1): y[a] = v; q_[a] = 2; new[a] = True; t_[a] = t_[a] if t_[a] in (1, 2, 3, 4) else 4 if br[w[a]] else 3
        nm[why] += 1
    tr = np.nonzero((U[1:] != U[:-1]) & (ch[1:] == ch[:-1]))[0]
    for i in tr:
        d, k0 = (1, i + 1) if U[i] else (-1, i); c = ch[i]; W = w[k0]; m = mot[W]; mn = mono[W]
        if cls[W] == 'monorail' and not mn: continue
        lim = .14 if m else .8 if cls[W] == 'funicular' else .08 if mn else .055; up = 2.0 if mn else 0.
        def at(j):
            a = k0 + d * j; return a if 0 <= a < n and ch[a] == c and (j < 0) == bool(U[a]) else -1
        best = None   # the wall of the mouth: the ground jumps up inwards by more than 1.6 m within 3 stations
        for j in range(-14, 12):
            a, b = at(j - 2), at(j + 1)
            if a < 0 or b < 0 or not (g[a] == g[a] and g[b] == g[b]): continue
            h = g[a] - g[b]
            if h > 1.6 and (best is None or h > best[0] + .3): best = (h, j + 1)
        if best is None: continue
        j = best[1]
        while at(j + 1) >= 0 and g[at(j)] - g[at(j + 1)] > .6: j += 1
        a0 = at(j)
        if a0 < 0: continue
        v0 = np.array([g[at(j + e)] if at(j + e) >= 0 else np.nan for e in range(6)]); v0 = np.nanmedian(v0) if np.isfinite(v0).any() else np.nan
        if not abs(g[a0] - v0) < .9: j += 1; a0 = at(j)
        if a0 < 0 or g[a0] != g[a0]: continue
        nx = [(e, g[at(j + e)]) for e in range(1, 10) if at(j + e) >= 0 and g[at(j + e)] == g[at(j + e)]]; f0 = g[a0]
        if len(nx) >= 6:   # the cell at the wall mixes floor and wall: the line through the next cells counts
            ds_ = np.median([(nx[e + 3][1] - nx[e][1]) / (nx[e + 3][0] - nx[e][0]) for e in range(len(nx) - 3)]); p0 = np.median([v - ds_ * e for e, v in nx])
            if abs(p0 - f0) > .15 and abs(ds_) < lim * 2 + .1: f0 = p0
        if mn:   # monorail: a straight incline from the mouth (beam top 2.0 m over the floor, measured at 12 mouths) to where the measured beam has the same slope
            bst = None
            for e in range(12, 95):
                a, b = at(j + e), at(j + e + 20)
                if a < 0 or b < 0 or not (y0[a] == y0[a] and y0[b] == y0[b]): continue
                s1 = (y0[b] - y0[a]) / 20; s2 = (y0[a] - f0 - up) / e
                if s1 > .07 and (bst is None or abs(s1 - s2) < bst[0] - .002): bst = (abs(s1 - s2), e)
            if bst and bst[0] < .02: e = bst[1]; A = [at(j + t) for t in range(e + 1)]; V = np.linspace(f0 + up, y0[A[-1]], e + 1); dy = V[0] - y0[A[0]] if y0[A[0]] == y0[A[0]] else np.nan; put(A, V, 0); REP.append((0, RW[W]['t'].get('name'), RW[W]['id'], R['x'][k0], R['z'][k0], V[0], dy, e * 2))
            else: print('   monorail mouth left as it is', RW[W]['id'], bst)
            continue
        F = [(j, f0 + up)]; miss = 0; jj = j; sl = None; met = 0; end = None; opened = True
        while jj < j + 190:
            jj += 1; a = at(jj)
            if a < 0:
                opened = False; break
            pj, pv = F[-1]
            if len(F) >= 5: b = F[-min(len(F), 9):]; sl = np.median([(b[e + 1][1] - b[e][1]) / (b[e + 1][0] - b[e][0]) for e in range(len(b) - 1)])
            pred = pv + (sl or 0) * (jj - pj); v = g[a]
            if v == v and abs(v - pred) < .28 + .03 * (jj - pj) and abs(v - pv) <= (lim * 2 + .12) * (jj - pj): F.append((jj, v)); miss = 0
            else:
                miss += 1
                if miss > 12: break
            if F[-1][0] == jj and y0[a] == y0[a] and abs(y0[a] - F[-1][1]) < .22 and R['q'][a] in (1, 2, 3, 4, 5, 6): met += 1
            elif F[-1][0] == jj: met = 0
            if met >= 4: end = jj - 3; break
        J = np.array([f[0] for f in F]); V = np.array([f[1] for f in F])
        if len(J) > 5: V = np.array([np.median(V[max(0, e - 2):e + 3]) for e in range(len(V))])
        how = 0
        if end is None and len(J) >= 5:
            if not opened and len(J) >= .7 * (jj - j) and jj - j < 150: end = J[-1]; how = 1                       # open piece between two tunnels: its floor
            else:                                                                      # the floor ends (bridge, cover): go on with its slope to the next measured track
                e0, s0 = J[-1], (V[-1] - V[max(0, len(V) - 12)]) / max(1, J[-1] - J[max(0, len(V) - 12)])
                for e in range(e0 + 1, e0 + 45):
                    a = at(e)
                    if a < 0: break
                    if y0[a] == y0[a] and R['q'][a] in (1, 2):
                        b = at(e + 8); s1 = (y0[b] - y0[a]) / 8 if b >= 0 and y0[b] == y0[b] else s0; p = V[-1] + (s0 + s1) / 2 * (e - e0)
                        if abs(p - y0[a]) < .3 + .022 * (e - e0): J = np.r_[J, e]; V = np.r_[V, y0[a]]; end = e; how = 2; break
        if end is None: continue
        jv = np.arange(j, end + 1); vv = np.interp(jv, J, V); A = [k0 + d * e for e in jv]; dy = vv[0] - y0[A[0]] if y0[A[0]] == y0[A[0]] else np.nan
        if how == 1 and len(jv) and np.nanmax(np.abs(np.where(np.isnan(y0[A]), 9, y0[A] - vv))) < .4: continue
        put(A, vv, how); REP.append((how, RW[W]['t'].get('name'), RW[W]['id'], R['x'][k0], R['z'][k0], vv[0], dy, len(jv) * 2))
    # the last open stretch before a mouth without a wall in the grid: on from the measured track, where the ground grid agrees with it
    na = np.isnan(y) & ~U; a, b = runs(na)
    for p, q in zip(a, b):
        cc = np.nonzero(np.diff(ch[p:q]))[0] + p + 1; e = np.r_[p, cc, q]
        for u, v in zip(e[:-1], e[1:]):
            for d, s, far in ((1, u - 1, v), (-1, v, u - 1)):   # s = last measured station, the gap goes on in direction d up to a tunnel (far)
                if s < 0 or s >= n or far < 0 or far >= n or ch[s] != ch[u] or ch[far] != ch[u] or y[s] != y[s] or not U[far] or cls[w[u]] == 'monorail': continue
                s2 = s - d * 25
                if s2 < 0 or s2 >= n or ch[s2] != ch[s] or y[s2] != y[s2]: continue
                sl = (y[s] - y[s2]) / 25; K = [s]; V = [y[s]]
                for a_ in range(s + d, far, d):
                    k = abs(a_ - K[-1]); pr = V[-1] + sl * k
                    if g[a_] == g[a_] and abs(g[a_] - pr) < .25 + .02 * k:
                        K.append(a_); V.append(g[a_])
                        if len(K) > 12: sl = (V[-1] - V[-12]) / abs(K[-1] - K[-12])
                if len(K) > 5 and abs(far - K[-1]) <= 6: A = np.arange(s, far, d); vv = np.interp(np.abs(A - s), np.abs(np.array(K) - s), V); put(A[1:], vv[1:], 3); REP.append((3, RW[w[u]]['t'].get('name'), RW[w[u]]['id'], R['x'][far], R['z'][far], vv[-1], np.nan, len(A) * 2)); break
    T = cKDTree(np.column_stack([R['x'], R['z']])); hand = np.zeros(n, bool)
    for hx, hz, hl, hy in HAND:
        l = [i for i in T.query_ball_point([hx, hz], 6.) if (y[i] != y[i] or abs(y[i] - hy) < 9) and cls[w[i]] in ('subway', 'motorway')]
        for i in l:
            if abs(math.hypot(R['x'][i] - hx, R['z'][i] - hz)) <= 6: y[i] = hy; q_[i] = 2; hand[i] = True
        nm[4] += 1
    # the tunnel behind a corrected mouth is filled anew
    a, b = runs(U)
    for p, q in zip(a, b):
        cc = np.nonzero(np.diff(ch[p:q]))[0] + p + 1; e = np.r_[p, cc, q]
        for u, v in zip(e[:-1], e[1:]):
            ends = [i for i, k in ((u - 1, u), (v, v - 1)) if 0 <= i < n and ch[i] == ch[u] and new[i] and not abs((y0[i] if y0[i] == y0[i] else y0[k]) - y[i]) < .3]
            if ends and not np.isin(R['q'][u:v], (1, 2, 3)).any() and not hand[u:v].any(): y[u:v] = np.nan; nm[5] += 1
    if verbose:
        print('mouths: floor of the cutting met the track %d, open pieces between tunnels %d, floor carried on to the track %d, track carried on to the mouth %d, by hand %d, tunnels to be filled again %d; stations changed %d' % (*nm, new.sum()))
        REP.sort(key=lambda r: -abs(r[6]) if r[6] == r[6] else -99)
        for r in REP:
            if not abs(r[6]) < .3: print('   %s %s %s at %.0f %.0f mouth now %.2f change %.2f over %d m' % (['floor', 'between', 'carried on', 'track on'][r[0]], *r[1:]))
    return new | hand
