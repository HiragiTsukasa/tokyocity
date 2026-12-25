# Offline comparison of the street-front part of the seating rule on recorded profiles (prof.js).
#  QF(A,B): as in the game before: fronts measured on the lattice (no kerb), bands A (sink) / B (rise), cm
#  QK(S,R): fronts measured on the walking surface (kerb included), bands S / R
import json, sys
F, CAP = 30, 50
def q(v, f):
    s = sorted(v); i = (len(s) - 1) * f; a = int(i); return s[a] + (s[min(len(s) - 1, a + 1)] - s[a]) * (i - a)
def base_e(x, A=10, B=25): return min(max(0, q(x, .25) - A), q(x, .75) + B)
def rule(x, xf, S, R, A=10, B=25):
    e = base_e(x, A, B)
    if len(xf) >= 2:
        lo = q(xf, .75) - S; hi = q(xf, .25) + R
        if lo > hi: lo = hi = (lo + hi) / 2
        t = min(max(e, lo), hi)
        if abs(t - e) <= CAP: e = t
    return e
RULES = [('QF 10/25 (now)', False, 10, 25, 10, 25), ('QK 15/15', True, 15, 15, 10, 25), ('QK 10/15', True, 10, 15, 10, 25), ('QK 10/20', True, 10, 20, 10, 25), ('QK 15/20', True, 15, 20, 10, 25), ('QK 5/20', True, 5, 20, 10, 25), ('QK 15/15 a15/15', True, 15, 15, 15, 15)]
tot = {k[0]: [0] * 12 for k in RULES}
for f in sys.argv[1:]:
    D = json.load(open(f)); rows = D['rows']; n = len(rows)
    print(f"== {D['place']}  buildings {n}")
    for name, kerb, S, R, A, B in RULES:
        v = []; mv = []
        for r in rows:
            b = r['base']
            x = [g - max(d, b) for g, d in zip(r['g'], r['d'])]
            idx = [i for i, s in enumerate(r['fs']) if s <= F]
            xf = [x[i] + (r['kb'][i] if kerb else 0) for i in idx]
            e = rule(x, xf, S, R, A, B); mv.append(e)
            if len(idx) >= 2: v.append(q([x[i] + r['kb'][i] - e for i in idx], .5) / 100)
        m = len(v)
        sh = lambda t: sum(1 for z in v if z > t); fl = lambda t: sum(1 for z in v if z < -t)
        at = sum(1 for z in mv if abs(z) < 0.5); m25 = sum(1 for z in mv if abs(z) > 25); m50 = sum(1 for z in mv if abs(z) > 50)
        print(f"   {name:18s} true {at / n * 100:5.1f} %  moved>0.25 {m25 / n * 100:4.1f} % >0.5 {m50 / n * 100:4.1f} % | fronts {m}: p5 {q(v, .05):+.2f} med {q(v, .5):+.2f} p95 {q(v, .95):+.2f} | sunk >0.15 {sh(.15) / m * 100:4.1f} % >0.2 {sh(.2) / m * 100:4.1f} % >0.3 {sh(.3) / m * 100:4.1f} % >0.5 {sh(.5) / m * 100:4.1f} % | above >0.15 {fl(.15) / m * 100:4.1f} % >0.2 {fl(.2) / m * 100:4.1f} % >0.3 {fl(.3) / m * 100:4.1f} % >0.5 {fl(.5) / m * 100:4.1f} %")
        T = tot[name]
        for i, val in enumerate([n, at, m25, m50, m, sh(.15), sh(.2), sh(.3), sh(.5), fl(.15), fl(.2), fl(.3)]): T[i] += val
print('== all files together')
for name, T in tot.items():
    n, at, m25, m50, m = T[:5]
    print(f"   {name:18s} true {at / n * 100:5.1f} %  moved>0.25 {m25 / n * 100:4.1f} % >0.5 {m50 / n * 100:4.1f} % | fronts {m}: sunk >0.15 {T[5] / m * 100:4.1f} % >0.2 {T[6] / m * 100:4.1f} % >0.3 {T[7] / m * 100:4.1f} % >0.5 {T[8] / m * 100:4.1f} % | above >0.15 {T[9] / m * 100:4.1f} % >0.2 {T[10] / m * 100:4.1f} % >0.3 {T[11] / m * 100:4.1f} %")
