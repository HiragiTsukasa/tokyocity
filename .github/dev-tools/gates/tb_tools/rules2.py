# Seating rules of the form "smallest move so that at most a share of the outline is sunk by more than A, and (if both
# can hold) at most that share stands more than B above the ground"; x(p) = drawn ground - real ground line of the wall.
import json, sys, statistics as st
def q(v, f):
    s = sorted(v); i = (len(s) - 1) * f; a = int(i); return s[a] + (s[min(len(s) - 1, a + 1)] - s[a]) * (i - a)
def seat_of(rule, b, g, d):
    if rule == 'true': return b
    if rule == 'clamp': return min(max(b, min(g)), max(g))
    A, B, sh = rule
    x = [gg - max(dd, b) for gg, dd in zip(g, d)]
    lo = q(x, 1 - sh) - A; hi = q(x, sh) + B
    e = lo if lo > hi else min(max(0, lo), hi)
    return b + e
RULES = ['true', 'clamp', (15, 15, .25), (15, 30, .25), (20, 30, .25), (15, 30, .2), (15, 30, .33), (15, 45, .25)]
tot = {str(r): [] for r in RULES}
for f in sys.argv[1:]:
    D = json.load(open(f)); rows = D['rows']; n = len(rows)
    print(f"== {D['place']}  n {n}")
    for r in RULES:
        mv = []; s2 = []; s5 = []; f3 = []; f5 = []; hang = []; deep = 0
        for x in rows:
            g, d, b = x['g'], x['d'], x['base']
            seat = seat_of(r, b, g, d)
            mv.append((seat - b) / 100)
            m = len(g)
            s = [(gg - seat) - (max(dd, b) - b) for gg, dd in zip(g, d)]
            s2.append(sum(1 for v in s if v > 20) / m); s5.append(sum(1 for v in s if v > 50) / m)
            f3.append(sum(1 for v in s if v < -30) / m); f5.append(sum(1 for v in s if v < -50) / m)
            hang.append(sum(1 for gg in g if gg < seat - 2) / m)
        at = sum(1 for v in mv if abs(v) < 0.005) / n * 100
        up = [v for v in mv if v >= 0.005]; dn = [v for v in mv if v <= -0.005]
        sh = lambda v, t=0.25: sum(1 for z in v if z > t) / n * 100
        print(f"   {str(r):18s} true {at:5.1f} %  up {len(up) / n * 100:4.1f} % (med {st.median(up) if up else 0:+.2f})  down {len(dn) / n * 100:4.1f} % (med {st.median(dn) if dn else 0:+.2f})  |move|>0.5: {sum(1 for v in mv if abs(v) > .5):3d} >1: {sum(1 for v in mv if abs(v) > 1):3d}   sunk>0.2 mean {st.mean(s2) * 100:4.1f} %, bldgs>1/3: {sh(s2, .334):4.1f} %  sunk>0.5 bldgs>1/3: {sh(s5, .334):4.1f} %   above>0.3 mean {st.mean(f3) * 100:4.1f} %  above>0.5 bldgs>1/3: {sh(f5, .334):4.1f} %  skirt share {st.mean(hang) * 100:4.1f} %")
        tot[str(r)].append((n, at, st.mean(s2) * 100, sh(s5, .334), st.mean(f3) * 100, sh(f5, .334), sum(1 for v in mv if abs(v) > .5)))
print('== all places (building-weighted)')
for r in RULES:
    T = tot[str(r)]; N = sum(t[0] for t in T); w = lambda i: sum(t[0] * t[i] for t in T) / N
    print(f"   {str(r):18s} at true elevation {w(1):5.1f} %   outline sunk>0.2 {w(2):4.1f} %   bldgs sunk>0.5 on >1/3: {w(3):4.1f} %   outline above>0.3 {w(4):4.1f} %   bldgs above>0.5 on >1/3: {w(5):4.1f} %   moved>0.5: {sum(t[6] for t in T)} of {N}")
