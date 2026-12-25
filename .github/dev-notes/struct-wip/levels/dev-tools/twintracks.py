# tracks that cannot differ from the one beside them (called by railfill.py): the roof of a parked train or the pit of road works taken for the track,
# gaps of the scan filled for each of two tracks by itself. Found by comparing every track with its neighbour (2.4 to 6 m beside it, same marks).
from common import *
from scipy.spatial import cKDTree
# way id: (x, z, height of the track bed) along the track; behind the last place: level
HAND = {210389669: [(-2576, -3762, 20.43), (-2564, -3737, 20.15), (-2552, -3712, 19.99), (-2540, -3687, 19.90), (-2527, -3662, 19.83), (-2504, -3626, 19.78), (-2488, -3604, 19.73), (-2470, -3582, 19.65)],   # Koishikawa depot: a train stood there
        210389676: [(-2540, -3687, 19.89), (-2527, -3662, 19.83), (-2504, -3626, 19.76), (-2488, -3604, 19.73), (-2461, -3571, 19.63)]}
# way, way of the track beside it, first and last place, how much higher than that one at both, metres over which an assumed height behind the last place comes back to the old one
LIKE = [(467676732, 228182079, (-4711, -4366), (-4754, -4299), .10, -.02, 0),        # Toden Arakawa line: road works below one track
        (223290661, 223290646, (-9915, -6332), (-9811, -6345), .40, .40, 600),       # Seibu Yurakucho line, ramp into the tunnel at Nerima
        (1100818678, 1100818677, (-6160, 2548), (-6240, 2592), 0., 0., 0)]           # Ginza line, sidings inside Mark City
# two ways, first and last place; both get the mean, with the difference a - b at both places
MEAN = [(500180281, 749205423, (-844, 3984), (-838, 4680), 0., .80, 200.)]           # Yurikamome at Shibaura-futo, below the expressway: 0.8 m of cant only in the curve at the end (over 200 m)


def fix(R, RW, y, q, t):
    x, z, ch, w = R['x'], R['z'], R['ch'], R['w']; ids = {a['id']: i for i, a in enumerate(RW)}; n = len(x)
    def chain(way): i = np.nonzero(w == ids[way])[0]; c = ch[i[0]]; k = np.nonzero(ch == c)[0]; return k      # all stations of the chain of a way, in order
    def at(k, p): return int(np.argmin(np.hypot(x[k] - p[0], z[k] - p[1])))
    done = np.zeros(n, bool)
    for way, P in HAND.items():
        k = chain(way); s = [at(k, p) for p in P]; h = [p[2] for p in P]; up = s[-1] > s[0]; own = np.nonzero(w[k] == ids[way])[0]
        j = np.arange(s[0], own[-1] + 1) if up else np.arange(own[0], s[0] + 1); o = np.argsort(s); y[k[j]] = np.interp(j, np.array(s)[o], np.array(h)[o]); done[k[j]] = True; q[k[j]] = 5
    for way, ref, p0, p1, d0, d1, back in LIKE:
        k, r = chain(way), chain(ref); a, b = at(k, p0), at(k, p1); T = cKDTree(np.column_stack([x[r], z[r]])); lo, hi = min(a, b), max(a, b); j = np.arange(lo, hi + 1); d, i = T.query(np.column_stack([x[k[j]], z[k[j]]]))
        f = (j - a) / (b - a); old = y[k].copy(); y[k[j]] = y[r[i]] + d0 + (d1 - d0) * f; done[k[j]] = True; q[k[j]] = np.where(np.isin(q[k[j]], (1, 2, 10)), 5, q[k[j]]); t[k[j]] = np.where(t[k[j]] == 5, 5, t[r[i]])
        if back:   # the assumed height behind the last place
            sg = 1 if b > a else -1; m = int(back / 2); g = b + sg * np.arange(1, m + 1); g = g[(g >= 0) & (g < len(k))]; g = g[np.cumsum(~np.isin(q[k[g]], (11,))) == 0]; y[k[g]] = old[g] + (y[k[b]] - old[b]) * (1 - np.abs(g - b) / m); done[k[g]] = True
    for wa, wb, p0, p1, d0, d1, L in MEAN:
        ka, kb = chain(wa), chain(wb); ya, yb = y[ka].copy(), y[kb].copy()
        for k, r, yr, sg in ((ka, kb, yb, .5), (kb, ka, ya, -.5)):
            a, b = at(k, p0), at(k, p1); lo, hi = min(a, b), max(a, b); j = np.arange(lo, hi + 1); d, i = cKDTree(np.column_stack([x[r], z[r]])).query(np.column_stack([x[k[j]], z[k[j]]])); m = np.abs(j - a) * 2.; L_ = abs(b - a) * 2.; f = np.clip((m - (L_ - L)) / L, 0, 1); f = f * f * (3 - 2 * f)
            y[k[j]] = (y[k[j]] + yr[i]) / 2 + sg * (d0 + (d1 - d0) * f); done[k[j]] = True
    print('tracks set to the height of the one beside them: %.2f km' % (done.sum() * .002)); return done
