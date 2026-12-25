# Compare seating rules on the profiles recorded by prof.js.
import json, sys, statistics as st
def q(v, f):
    s = sorted(v); i = (len(s) - 1) * f; a = int(i); return s[a] + (s[min(len(s) - 1, a + 1)] - s[a]) * (i - a)
def rule(name, b, g, d):
    lo, hi = min(g), max(g)
    e = [x - y for x, y in zip(g, d)]
    if name == 'true': return b
    if name == 'clamp': return min(max(b, lo), hi)
    if name.startswith('q'):
        parts = name[1:].split('/')
        f = int(parts[0]) / 100; band = int(parts[1]) if len(parts) > 1 else 0
        x = q(e, f)
        if abs(x) <= band: x = 0
        return min(b + x, hi)
    raise SystemExit(name)
RULES = ['true', 'clamp', 'q50', 'q50/15', 'q60/15', 'q75', 'q75/15', 'q90/15']
tot = {r: [] for r in RULES}
for f in sys.argv[1:]:
    D = json.load(open(f)); rows = D['rows']; n = len(rows)
    print(f"== {D['place']}  n {n}")
    print('   rule      at-true  moved>0.5  move p5/med/p95      sunk>0.2: mean share, bldgs>25%   sunk>0.5: bldgs>25%   float>0.2: mean share, bldgs>25%   float>0.5: bldgs>25%   hang (foot above ground) mean share')
    for r in RULES:
        mv = []; s2 = []; s5 = []; f2 = []; f5 = []; hang = []
        for x in rows:
            g, d, b = x['g'], x['d'], x['base']
            seat = rule(r, b, g, d)
            mv.append((seat - b) / 100)
            m = len(g)
            s = [(gg - seat) - (max(dd, b) - b) for gg, dd in zip(g, d)]
            s2.append(sum(1 for v in s if v > 20) / m); s5.append(sum(1 for v in s if v > 50) / m)
            f2.append(sum(1 for v in s if v < -20) / m); f5.append(sum(1 for v in s if v < -50) / m)
            hang.append(sum(1 for gg in g if gg < seat - 2) / m)
        at = sum(1 for v in mv if abs(v) < 0.005) / n * 100
        big = sum(1 for v in mv if abs(v) > 0.5)
        sh = lambda v: sum(1 for z in v if z > 0.25) / n * 100
        print(f"   {r:8s}  {at:5.1f} %   {big:4d}      {q(mv, .05):+.2f}/{q(mv, .5):+.2f}/{q(mv, .95):+.2f}     {st.mean(s2) * 100:5.1f} %  {sh(s2):5.1f} %               {sh(s5):5.1f} %              {st.mean(f2) * 100:5.1f} %  {sh(f2):5.1f} %                 {sh(f5):5.1f} %            {st.mean(hang) * 100:5.1f} %")
        tot[r].append((n, at, sh(s2), sh(s5), sh(f2), sh(f5)))
print('== all places (building-weighted)')
for r in RULES:
    N = sum(t[0] for t in tot[r]); w = lambda i: sum(t[0] * t[i] for t in tot[r]) / N
    print(f"   {r:8s}  at-true {w(1):5.1f} %   sunk>0.2 on >25% of outline: {w(2):5.1f} %   sunk>0.5: {w(3):5.1f} %   float>0.2: {w(4):5.1f} %   float>0.5: {w(5):5.1f} %")
