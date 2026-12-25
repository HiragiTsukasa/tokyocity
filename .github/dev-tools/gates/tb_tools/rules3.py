# Rule Q (move only when three quarters of the outline are off) and Rule QC (… and a capped move when a quarter is off).
import json, sys, statistics as st
A, B = 15, 30
def q(v, f):
    s = sorted(v); i = (len(s) - 1) * f; a = int(i); return s[a] + (s[min(len(s) - 1, a + 1)] - s[a]) * (i - a)
def seatQ(b, x): return min(max(0, q(x, .25) - A), q(x, .75) + B)
def seatQC(b, x, cap):
    lo75 = q(x, .25) - A; lo25 = q(x, .75) - A; hi75 = q(x, .75) + B; hi25 = q(x, .25) + B
    lo = max(lo75, min(lo25, cap)); hi = min(hi75, max(hi25, -cap))
    if lo <= hi: return min(max(0, lo), hi)
    return min(max(0, lo75), hi75)
tot = {}
for f in sys.argv[1:]:
    D = json.load(open(f)); rows = D['rows']; n = len(rows)
    print(f"== {D['place']}  n {n}")
    for name in ('Q', 'QC30', 'QC50', 'QC80'):
        mv = []; s2 = []; s5 = []; f3 = []; f6 = []
        for r in rows:
            b = r['base']; x = [g - max(d, b) for g, d in zip(r['g'], r['d'])]
            e = seatQ(b, x) if name == 'Q' else seatQC(b, x, int(name[2:]))
            mv.append(e / 100); m = len(x)
            s2.append(sum(1 for v in x if v - e > 20) / m); s5.append(sum(1 for v in x if v - e > 50) / m)
            f3.append(sum(1 for v in x if v - e < -30) / m); f6.append(sum(1 for v in x if v - e < -60) / m)
        at = sum(1 for v in mv if abs(v) < 0.005) / n * 100
        up = [v for v in mv if v >= 0.005]; dn = [v for v in mv if v <= -0.005]
        sh = lambda v, t: sum(1 for z in v if z > t) / n * 100
        print(f"   {name:5s} true {at:5.1f} %  up {len(up) / n * 100:4.1f} % (med {st.median(up) if up else 0:+.2f} max {max(up) if up else 0:+.2f})  down {len(dn) / n * 100:4.1f} % (med {st.median(dn) if dn else 0:+.2f} min {min(dn) if dn else 0:+.2f})  |move|>0.5: {sum(1 for v in mv if abs(v) > .5):3d} >1: {sum(1 for v in mv if abs(v) > 1):3d} | outline sunk>0.2 {st.mean(s2) * 100:4.1f} %  >0.5 {st.mean(s5) * 100:4.1f} % ; bldgs with >1/4 sunk>0.2: {sh(s2, .25):4.1f} %  >0.5: {sh(s5, .25):4.1f} % | outline above>0.3 {st.mean(f3) * 100:4.1f} %  >0.6 {st.mean(f6) * 100:4.1f} % ; bldgs with >1/4 above>0.6: {sh(f6, .25):4.1f} %")
        tot.setdefault(name, []).append((n, at, st.mean(s2) * 100, st.mean(s5) * 100, sh(s2, .25), sh(s5, .25), st.mean(f3) * 100, st.mean(f6) * 100, sh(f6, .25), sum(1 for v in mv if abs(v) > .5), sum(1 for v in mv if abs(v) > 1)))
print('== all places (building-weighted)')
for name, T in tot.items():
    N = sum(t[0] for t in T); w = lambda i: sum(t[0] * t[i] for t in T) / N
    print(f"   {name:5s} true {w(1):5.1f} %  outline sunk>0.2 {w(2):4.1f} % >0.5 {w(3):4.1f} %  bldgs >1/4 sunk>0.2 {w(4):4.1f} % >0.5 {w(5):4.1f} %  outline above>0.3 {w(6):4.1f} % >0.6 {w(7):4.1f} %  bldgs >1/4 above>0.6 {w(8):4.1f} %  moved>0.5: {sum(t[9] for t in T)}  >1: {sum(t[10] for t in T)} of {N}")
