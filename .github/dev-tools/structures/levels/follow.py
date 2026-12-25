# step 4a: the track or carriageway followed in the scan from the measured places into the gaps the measuring stage left (called by railfill.py; the surfaces come from surf.py)
#   from both ends of a gap: the next surface within 0.22 m of where the slope leads; both ways have to meet, or the rest between them must be possible to drive; otherwise nothing is taken
from common import *
ROOF = [  # a shelter over the ramp was measured, not the road: chain through x, z; metres before and behind that place; clear height of the shelter (6.5 m, measured where the road shows beside it)
    (-7189., 3283., 60., 58., 6.5),      # Ohashi junction, ramp from the Shibuya line down to the loop
    (-7178., 3277., 160., 27., 6.5)]     # Ohashi junction, ramp up to the Shibuya line
OPEN = [(-1343., -1849., 38., 12.),     # Nishi-Kanda exit: the last metres measured on parked cars and trees
        (59., 1479., 22., 60.)]         # Ginza exit: the ramp goes up to the street, not on along the cutting
SKIP = {1410521784, 1376138107}      # Seibu Shinjuku line, Higashi-Murayama: the scan shows the old line on the ground
def fix(R, RW, y, q_, t_, tu, br, mot):
    S = np.load(WK + 'surf.npz'); n = len(R['x']); H = np.full((n, 10), np.nan, np.float32); C = np.zeros((n, 10), np.float32); H[S['i']] = S['h']; C[S['i']] = S['c']; ch, w = R['ch'], R['w']; cls = np.array([r['cls'] for r in RW]); lnk = np.array([r['cls'] == 'motorway_link' for r in RW]); U = tu[w]; y0 = y.copy(); q0 = q_.copy(); new = np.zeros(n, bool); REP = []
    for hx, hz, a, b, dh in ROOF:
        d = np.hypot(R['x'] - hx, R['z'] - hz); k = int(np.argmin(d)); j = np.nonzero((ch == ch[k]) & (R['s'] > R['s'][k] - a) & (R['s'] < R['s'][k] + b))[0]; m = np.isfinite(y[j]) & np.isin(q_[j], (1, 2)); y[j[m]] -= dh; j = j[~m]; y[j] = np.nan; q_[j] = 0; new[j] = False; print('under a shelter: chain %d %s, %d stations lowered by %.1f, %d opened' % (ch[k], RW[w[k]]['id'], m.sum(), dh, len(j)))
    good = np.isfinite(y) & np.isin(q_, (1, 2, 10)); import surf
    for hx, hz, a, b in OPEN: d = np.hypot(R['x'] - hx, R['z'] - hz); k = int(np.argmin(d)); j = np.nonzero((ch == ch[k]) & (R['s'] > R['s'][k] - a) & (R['s'] < R['s'][k] + b))[0]; good[j] = False; H[j], C[j] = surf.levels_at(R, (cls == 'monorail')[w], j)
    a, b = runs(good & ~U); soft = 0      # measured pieces shorter than 24 m between two gaps: the way may lead past them
    for p, q in zip(a, b):
        c = np.nonzero(np.diff(ch[p:q]))[0] + p + 1; e = np.r_[p, c, q]
        for u, v in zip(e[:-1], e[1:]):
            if v - u < 12 and u > 8 and v < n - 8 and (ch[u - 8:v + 8] == ch[u]).all() and not good[u - 6:u].any() and not good[v:v + 6].any(): good[u:v] = False; soft += 1
    print('short measured pieces between gaps', soft); limv = np.where(mot, np.where(lnk, .145, .125), np.where(cls == 'funicular', .75, np.where(cls == 'tram', .09, np.where(cls == 'monorail', .075, np.where(cls == 'light_rail', .075, .05)))))
    def track(s0, d, stop):          # from the measured station s0 in direction d up to (not into) stop; list of (station, height)
        lim = limv[w[s0]] * 2; rd = mot[w[s0]]; F = [(s0 - d * k, y[s0 - d * k]) for k in range(9, -1, -1) if 0 <= s0 - d * k < n and ch[s0 - d * k] == ch[s0] and good[s0 - d * k]]
        if len(F) < 4: return []
        P = np.array([[abs(a - s0) * (1 if (a - s0) * d >= 0 else -1), v] for a, v in F]); out = []; miss = 0; j = s0
        while True:
            j += d
            if j == stop or j < 0 or j >= n or ch[j] != ch[s0]: break
            k = (j - s0) * d; Q = P[-6 if rd else -10:]; sl = np.median([(Q[b, 1] - Q[a, 1]) / (Q[b, 0] - Q[a, 0]) for a in range(len(Q)) for b in range(a + 3, len(Q))] or [0]); sl = min(lim, max(-lim, sl)); gap = k - Q[-1, 0]; pr = np.median(Q[-4:, 1] + sl * (k - Q[-4:, 0])); e = np.abs(H[j] - pr); e = np.where(np.isfinite(e), e, 99); tol = (.75 if rd and k <= 3 else .3 if rd else .2) + .035 * gap; ok = e < min(tol, 1.0)
            if ok.any(): a = int(np.argmin(np.where(ok, e - .02 * np.minimum(C[j], 20) / 20, 99))); P = np.vstack([P, [k, H[j, a]]]); out.append((j, float(H[j, a]))); miss = 0
            else:
                miss += 1
                if miss > 15: break
        return out
    def legal(F, s0, lim):          # the way ends where it would climb more than a track or a carriageway can (over 16 m)
        P = [(s0, y[s0])] + F
        for i in range(1, len(P)):
            j = i - 1
            while j > 0 and abs(P[i][0] - P[j][0]) < 8: j -= 1
            d = abs(P[i][0] - P[j][0])
            if d >= 5 and abs(P[i][1] - P[j][1]) > lim * 1.1 * d + .1: return F[:max(0, j - 1)]
        return F
    def smooth(F):
        v = np.array([f[1] for f in F]); return [(f[0], float(np.median(v[max(0, i - 2):i + 3]))) for i, f in enumerate(F)] if len(F) > 5 else F
    from scipy.interpolate import PchipInterpolator
    gapm = ~good & ~U; a, b = runs(gapm); st = [0, 0, 0, 0, 0]; REJ = []
    for p, q in zip(a, b):
        c = np.nonzero(np.diff(ch[p:q]))[0] + p + 1; e = np.r_[p, c, q]
        for u, v in zip(e[:-1], e[1:]):
            L = u - 1 if u > 0 and ch[u - 1] == ch[u] and good[u - 1] else -1; Q = v if v < n and ch[v] == ch[u] and good[v] else -1
            if L < 0 and Q < 0 or any(RW[k]['id'] in SKIP for k in np.unique(w[u:v])): continue
            lo = u if L >= 0 or u == 0 or ch[u - 1] != ch[u] else u; lim = limv[w[u]] * 2 + .02
            F = legal(smooth(track(L, 1, v)), L, limv[w[u]] * 2) if L >= 0 else []; B = legal(smooth(track(Q, -1, u - 1)), Q, limv[w[u]] * 2)[::-1] if Q >= 0 else []; K = None
            def slope(P): P = P[-10:]; return (P[-1][1] - P[0][1]) / (P[-1][0] - P[0][0]) if len(P) > 1 else 0.
            hl = [(L - k, y[L - k]) for k in range(9, -1, -1) if L >= 0 and L - k >= 0 and ch[L - k] == ch[L] and np.isfinite(y[L - k])]; hr = [(Q + k, y[Q + k]) for k in range(10) if Q >= 0 and Q + k < n and ch[Q + k] == ch[Q] and np.isfinite(y[Q + k])]
            def can(A_, B_):          # from the last place of A_ to the first of B_: not steeper than possible, no kink
                a, b = A_[-1], B_[0]; D = b[0] - a[0]
                if D <= 0: return False
                s = (b[1] - a[1]) / D; s1 = slope(A_); s2 = (B_[min(9, len(B_) - 1)][1] - b[1]) / max(1, B_[min(9, len(B_) - 1)][0] - b[0]); ex = (.008 if lnk[w[a[0]]] else .005 if mot[w[a[0]]] else .003) * D / 4      # what a vertical curve of 500, 800, 1,300 m can make up
                return abs(b[1] - a[1]) <= lim * D + .15 and min(s1, s2) - ex - .2 / D <= s <= max(s1, s2) + ex + .2 / D
            if L >= 0 and Q >= 0:
                if F and B and F[-1][0] >= B[0][0]:       # both ways over the same ground
                    fd, bd = dict(F), dict(B); cm = [abs(fd[j] - bd[j]) for j in fd if j in bd]
                    if cm and np.median(cm) < .3: K = sorted({**bd, **fd}.items())
                elif F and B and can(hl + F, B + hr): K = F + B
                if K is None:
                    o1 = F and can(hl + F, hr); o2 = B and can(hl, B + hr)
                    if o1 and (not o2 or len(F) >= len(B)): K = F
                    elif o2: K = B
            elif F and not B and F[-1][0] >= v - 1 - 12: K = F
            elif B and not F and B[0][0] <= u + 12: K = B
            if not K or len(K) < 4: st[3] += 1; continue
            kn = ([(L, y[L])] if L >= 0 else []) + K + ([(Q, y[Q])] if Q >= 0 else []); kx = np.array([k[0] for k in kn]); kv = np.array([k[1] for k in kn]); j = np.arange(u, v); vv = PchipInterpolator(kx, kv, extrapolate=False)(j)
            if np.isfinite(y0[u:v]).all(): d0 = np.array([a_[1] - (y0[a_[0]] if u <= a_[0] < v else a_[1]) for a_ in kn]); vv = np.where((j >= kx[0]) & (j <= kx[-1]), y0[u:v] + np.interp(j, kx, d0), np.nan)   # the shape that was put between stays, only moved on to the places found
            elif len(kx) > 1 and L >= 0 and Q >= 0:                            # nothing there yet: a curve that leaves both ends with their slopes
                big_ = np.nonzero(np.diff(kx) > 15)[0]
                for b_ in big_:
                    x0, x1, h0, h1 = kx[b_], kx[b_ + 1], kv[b_], kv[b_ + 1]; D = x1 - x0; m0 = (kv[b_] - kv[max(0, b_ - 6)]) / max(1, kx[b_] - kx[max(0, b_ - 6)]) if b_ > 0 else 0; m1 = (kv[min(len(kx) - 1, b_ + 7)] - kv[b_ + 1]) / max(1, kx[min(len(kx) - 1, b_ + 7)] - kx[b_ + 1]) if b_ + 2 < len(kx) else 0; r = (j > x0) & (j < x1); s_ = (j[r] - x0) / D; vv[r] = h0 * (1 + 2 * s_) * (1 - s_) ** 2 + m0 * D * s_ * (1 - s_) ** 2 + h1 * s_ ** 2 * (3 - 2 * s_) + m1 * D * s_ ** 2 * (s_ - 1)
            if np.isnan(vv).any():   # up to the open end with the last slope
                m = np.isnan(vv); s1 = (kv[-1] - kv[-6]) / (kx[-1] - kx[-6]) if len(kx) > 6 else 0; s0 = (kv[5] - kv[0]) / (kx[5] - kx[0]) if len(kx) > 6 else 0; vv = np.where(m & (j > kx[-1]), kv[-1] + s1 * (j - kx[-1]), vv); vv = np.where(m & (j < kx[0]), kv[0] + s0 * (j - kx[0]), vv)
            if np.isfinite(y0[u:v]).all():     # a sudden step against the shape that was put between: another surface
                dd = np.abs(np.diff(d0)); dk = np.diff(kx)
                if (dd > (.9 if len(K) >= 12 else .25) + .05 * dk).any(): st[4] += 1; REJ.append((float(dd.max()), u, v)); continue
            dy = vv - y0[u:v]; f = np.isfinite(dy); big = float(np.nanmax(np.abs(dy))) if f.any() else 99.; y[u:v] = vv; iss = np.zeros(v - u, bool); iss[[k[0] - u for k in K]] = True; dn = np.minimum.reduce([np.abs(j - k0) for k0 in kx]) if len(kx) < 40 else np.abs(j[:, None] - kx[None, :]).min(1); q_[u:v] = np.where(iss | (dn <= 1), 2, np.where(dn <= 15, 3, 5)); new[u:v] = True; t_[u:v] = np.where(np.isin(t_[u:v], (1, 2, 3, 4)), t_[u:v], np.where(br[w[u:v]], 4, 3)); st[0] += 1; st[1] += v - u; st[2] += int(iss.sum()); REP.append((big, np.nanmedian(dy) if f.any() else np.nan, u, v))
    # what a shelter or a missing height opened and nothing was found for: straight between the known heights
    op = ~np.isfinite(y) & np.isfinite(y0); a, b = runs(op)
    for p, q in zip(a, b):
        if p > 0 and q < n and ch[p - 1] == ch[p] and ch[q] == ch[q - 1] and np.isfinite(y[p - 1]) and np.isfinite(y[q]): y[p:q] = np.interp(np.arange(p, q), [p - 1, q], [y[p - 1], y[q]]); q_[p:q] = 5
    print('gaps followed in the scan %d (%.1f km, %.1f km of it now measured), nothing found or no way through %d, another surface %d' % (st[0], st[1] * .002, st[2] * .002, st[3], st[4])); REP.sort(key=lambda r: -r[0])
    for r in REP[:60]:
        if r[0] > .8: k = (r[2] + r[3]) // 2; print('   %s %s %d chain %d s %.0f at %.0f %.0f: %d m, changed by up to %.2f (median %.2f)' % (cls[w[k]], (RW[w[k]]['t'].get('name') or '-')[:14], RW[w[k]]['id'], ch[k], R['s'][k], R['x'][k], R['z'][k], 2 * (r[3] - r[2]), r[0], r[1]))
    return new
