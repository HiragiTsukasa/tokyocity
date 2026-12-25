# Report from the profiles recorded by prof.js with the game's own seats:
#  1. base-minus-ground (true floor against the drawn ground and against the elevation data), how the buildings stand
#  2. street fronts: visible ground (kerb included) against the real ground line of the wall
import json, sys, statistics as st
def q(v, f):
    if not v: return float('nan')
    s = sorted(v); i = (len(s) - 1) * f; a = int(i); return s[a] + (s[min(len(s) - 1, a + 1)] - s[a]) * (i - a)
F = 30
for f in sys.argv[1:]:
    D = json.load(open(f)); rows = D['rows']; n = len(rows)
    if not n: print('==', D['place'], 'no buildings'); continue
    lods = sorted(set(r.get('lod', 0) for r in rows))
    print(f"== {D['place']} ({D['lat']},{D['lon']})  buildings {n}  LOD{'/'.join(str(l) for l in lods)}  all on final terrain: {all(r['q3'] for r in rows)}")
    bl = [(r['base'] - min(r['g'])) / 100 for r in rows]; bh = [(r['base'] - max(r['g'])) / 100 for r in rows]; bd = [(r['base'] - min(r['d'])) / 100 for r in rows]
    gd = [q([g - d for g, d in zip(r['g'], r['d'])], .5) / 100 for r in rows]
    L = lambda name, v: print(f"   {name:44s} med {q(v, .5):+.2f}  p5 {q(v, .05):+.2f}  p95 {q(v, .95):+.2f}  min {min(v):+.2f}  max {max(v):+.2f}")
    L('true floor - lowest elevation data (outline)', bd)
    L('true floor - lowest drawn ground (outline)', bl)
    L('true floor - highest drawn ground (outline)', bh)
    L('drawn ground - elevation data (median/bldg)', gd)
    mv = [(r['seat'] - r['base']) / 100 for r in rows]
    how = [r.get('how', -1) for r in rows]
    c = lambda k: sum(1 for h in how if h == k)
    up = [m for m, h in zip(mv, how) if h == 2 and m > 0]; dn = [m for m, h in zip(mv, how) if h == 2 and m < 0]
    print(f"   seated: at true elevation {c(1)} ({c(1) / n * 100:.1f} %), moved with the drawn ground {c(2)} ({c(2) / n * 100:.1f} %: up {len(up)} median {q(up, .5):+.2f} max {max(up) if up else 0:+.2f}; down {len(dn)} median {q(dn, .5):+.2f} min {min(dn) if dn else 0:+.2f}), stand-in ground {c(3)}, no ground {c(0)}")
    big = lambda t: sum(1 for m in mv if abs(m) > t)
    print(f"   moved by more than 0.25 m: {big(.25)} ({big(.25) / n * 100:.1f} %), 0.5 m: {big(.5)} ({big(.5) / n * 100:.1f} %), 1 m: {big(1)}, 2 m: {big(2)}")
    w = sorted(rows, key=lambda r: -abs(r['seat'] - r['base']))[:4]
    for r in w: print(f"      most moved: {r['lat']},{r['lon']}  {r['w']}x{r['dp']} m h {r['top']}  true floor {r['base'] / 100:.2f}  drawn ground {min(r['g']) / 100:.2f}..{max(r['g']) / 100:.2f}  data {min(r['d']) / 100:.2f}..{max(r['d']) / 100:.2f}  seat {r['seat'] / 100:.2f} ({(r['seat'] - r['base']) / 100:+.2f})")
    w = sorted(rows, key=lambda r: r['base'] - min(r['d']))[:3]
    for r in w: print(f"      deepest floor against the data: {r['lat']},{r['lon']}  {r['w']}x{r['dp']} m h {r['top']}  true floor {r['base'] / 100:.2f}  data {min(r['d']) / 100:.2f}..{max(r['d']) / 100:.2f}  ({(r['base'] - min(r['d'])) / 100:+.2f})  seat {r['seat'] / 100:.2f}")
    w = sorted(rows, key=lambda r: -(r['base'] - min(r['d'])))[:2]
    for r in w: print(f"      highest floor against the data: {r['lat']},{r['lon']}  {r['w']}x{r['dp']} m h {r['top']}  true floor {r['base'] / 100:.2f}  data {min(r['d']) / 100:.2f}..{max(r['d']) / 100:.2f}  ({(r['base'] - min(r['d'])) / 100:+.2f})  seat {r['seat'] / 100:.2f}")
    # how the outline meets the ground as seated: s = drawn ground - real ground line of the wall
    sunk = []; above = []; skirt = []
    for r in rows:
        b = r['base']; e = r['seat'] - b; m = len(r['g'])
        s = [(g - max(d, b) - e) / 100 for g, d in zip(r['g'], r['d'])]
        sunk.append(sum(1 for v in s if v > .15) / m); above.append(sum(1 for v in s if v < -.3) / m); skirt.append(sum(1 for g in r['g'] if g < r['seat'] - 2) / m)
    print(f"   outline: sunk more than 0.15 m below the real ground line {st.mean(sunk) * 100:.1f} %, more than 0.3 m above it {st.mean(above) * 100:.1f} %, foot above the drawn ground (foundation wall) {st.mean(skirt) * 100:.1f} %")
    if 'fs' in rows[0]:
        res = []; allv = []
        for r in rows:
            b = r['base']; e = r['seat'] - b
            idx = [i for i, s in enumerate(r['fs']) if s <= F]
            if len(idx) < 2: continue
            v = [(r['g'][i] + r['kb'][i] - max(r['d'][i], b) - e) / 100 for i in idx]
            res.append((q(v, .5), r)); allv += v
        if res:
            v = [x[0] for x in res]; m = len(v)
            sh = lambda t: sum(1 for z in v if z > t); fl = lambda t: sum(1 for z in v if z < -t)
            print(f"   street fronts ({m} buildings; walking surface incl. kerb - real ground line of the wall; per building the median over its front):")
            print(f"      p5 {q(v, .05):+.2f}  p25 {q(v, .25):+.2f}  med {q(v, .5):+.2f}  p75 {q(v, .75):+.2f}  p95 {q(v, .95):+.2f}   all front points: med {q(allv, .5):+.2f} p5 {q(allv, .05):+.2f} p95 {q(allv, .95):+.2f}")
            print(f"      front sunk by more than 0.15 m: {sh(.15)} ({sh(.15) / m * 100:.1f} %), 0.3 m: {sh(.3)} ({sh(.3) / m * 100:.1f} %), 0.5 m: {sh(.5)} ({sh(.5) / m * 100:.1f} %), 1 m: {sh(1)} ({sh(1) / m * 100:.1f} %)")
            print(f"      sill above the ground by more than 0.15 m: {fl(.15)} ({fl(.15) / m * 100:.1f} %), 0.3 m: {fl(.3)} ({fl(.3) / m * 100:.1f} %), 0.5 m: {fl(.5)} ({fl(.5) / m * 100:.1f} %), 1 m: {fl(1)} ({fl(1) / m * 100:.1f} %)")
            for z, r in sorted(res, key=lambda x: -abs(x[0]))[:3]: print(f"      worst front: {r['lat']},{r['lon']}  {r['w']}x{r['dp']} m h {r['top']}  {z:+.2f}")
