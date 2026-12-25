import json, sys
def q(v, f):
    s = sorted(v); i = (len(s) - 1) * f; a = int(i); return s[a] + (s[min(len(s) - 1, a + 1)] - s[a]) * (i - a)
for f in sys.argv[1:]:
    D = json.load(open(f)); rows = D['rows']
    cls = {'all-high': 0, 'side-high': 0, 'all-low': 0, 'side-low': 0, 'mixed': 0, 'ok': 0}
    ex = {k: [] for k in cls}
    for r in rows:
        b = r['base']; x = [(g - max(d, b)) / 100 for g, d in zip(r['g'], r['d'])]
        q10, q25, q50, q75, q90 = (q(x, t) for t in (.1, .25, .5, .75, .9))
        if q25 > 0.5: c = 'all-high'
        elif q75 < -0.5: c = 'all-low'
        elif q75 > 0.65 and q25 < -0.5: c = 'mixed'
        elif q75 > 0.65: c = 'side-high'
        elif q25 < -0.8: c = 'side-low'
        else: c = 'ok'
        cls[c] += 1
        ex[c].append((r['lat'], r['lon'], r['w'], r['dp'], r['top'], round(q10, 2), round(q25, 2), round(q50, 2), round(q75, 2), round(q90, 2), round((b - min(r['d'])) / 100, 2)))
    print('==', D['place'], len(rows), cls)
    for c in ('all-high', 'side-high', 'all-low', 'side-low', 'mixed'):
        for e in sorted(ex[c], key=lambda e: -abs(e[7]))[:int(sys.argv[0] and 5)]:
            print(f"   {c:9s} {e[0]},{e[1]}  {e[2]}x{e[3]} h{e[4]}   x q10 {e[5]:+.2f} q25 {e[6]:+.2f} q50 {e[7]:+.2f} q75 {e[8]:+.2f} q90 {e[9]:+.2f}   base-dataMin {e[10]:+.2f}")
