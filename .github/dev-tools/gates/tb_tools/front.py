# Street fronts: outline samples within F m of the outer edge of a street. v = visible ground (lattice + kerb just outside
# the wall) minus the real ground line of the wall, for a seat rule. >0: the front is sunk, <0: the sill is in the air.
import json, sys, statistics as st
A, B, CAP = 10, 25, 50
F = 30   # dm
def q(v, f):
    s = sorted(v); i = (len(s) - 1) * f; a = int(i); return s[a] + (s[min(len(s) - 1, a + 1)] - s[a]) * (i - a)
def e_true(x, xf): return 0
def e_Q(x, xf): return min(max(0, q(x, .25) - A), q(x, .75) + B)
def e_QC(x, xf):
    lo75 = q(x, .25) - A; lo25 = q(x, .75) - A; hi75 = q(x, .75) + B; hi25 = q(x, .25) + B
    lo = max(lo75, lo25 if lo25 <= CAP else -1e9); hi = min(hi75, hi25 if hi25 >= -CAP else 1e9)
    if lo <= hi: return min(max(0, lo), hi)
    return min(max(0, lo75), hi75)
def e_QF(x, xf):
    # as Q, and the street fronts (if any) within the bands when a move of at most CAP does it
    e = e_Q(x, xf)
    if len(xf) >= 2:
        lo = q(xf, .75) - A; hi = q(xf, .25) + B
        if lo > hi: lo = hi = (lo + hi) / 2
        t = min(max(e, lo), hi)
        if abs(t - e) <= CAP: e = t
        else: e = e + (CAP if t > e else -CAP) * 0   # too far: left as it is
    return e
def e_M(x, xf): 
    m = q(x, .5); return 0 if abs(m) <= 15 else m
RULES = {'true': e_true, 'Q': e_Q, 'QC': e_QC, 'QF': e_QF, 'median/15': e_M}
for f in sys.argv[1:]:
    D = json.load(open(f)); rows = D['rows']; n = len(rows)
    nf = 0
    res = {k: [] for k in RULES}; mv = {k: [] for k in RULES}; allv = {k: [] for k in RULES}
    for r in rows:
        b = r['base']
        x = [g - max(d, b) for g, d in zip(r['g'], r['d'])]
        idx = [i for i, s in enumerate(r['fs']) if s <= F]
        xf = [x[i] for i in idx]
        for k, fn in RULES.items():
            e = fn(x, xf); mv[k].append(e / 100)
            if len(idx) >= 2:
                v = [(x[i] + r['kb'][i] - e) / 100 for i in idx]   # visible ground (kerb included) against the wall's ground line
                res[k].append(q(v, .5)); allv[k] += v
        if len(idx) >= 2: nf += 1
    print(f"== {D['place']}  buildings {n}, with a street front {nf}  (front: outline within {F / 10:.0f} m of a street's outer edge; kerb included)")
    for k in RULES:
        v = res[k]; a = allv[k]
        sh = lambda t: sum(1 for z in v if z > t) / len(v) * 100
        fl = lambda t: sum(1 for z in v if z < -t) / len(v) * 100
        at = sum(1 for z in mv[k] if abs(z) < 0.005) / n * 100
        print(f"   {k:10s} at true {at:5.1f} % | per building, median over its front: p5 {q(v, .05):+.2f} p25 {q(v, .25):+.2f} med {q(v, .5):+.2f} p75 {q(v, .75):+.2f} p95 {q(v, .95):+.2f} | sunk >0.15: {sh(.15):4.1f} %  >0.3: {sh(.3):4.1f} %  >0.5: {sh(.5):4.1f} %  >1: {sh(1):4.1f} % | sill above >0.15: {fl(.15):4.1f} %  >0.3: {fl(.3):4.1f} %  >0.5: {fl(.5):4.1f} %  >1: {fl(1):4.1f} % | all front samples: med {q(a, .5):+.2f} p5 {q(a, .05):+.2f} p95 {q(a, .95):+.2f}")
