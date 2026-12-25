# What would other seating rules do? Reads the rows written by seat.js.
import json, sys, statistics as st
def pct(v, q):
    s = sorted(v); i = (len(s) - 1) * q; f = int(i); return s[f] + (s[min(len(s) - 1, f + 1)] - s[f]) * (i - f)
for f in sys.argv[1:]:
    d = json.load(open(f)); rows = d['rows']; n = len(rows)
    print('==', d['place'], n)
    for sink in (0, 0.05, 0.1, 0.15, 0.2, 0.3):
        mv = []
        for r in rows:
            lo, hi, b = r['lo'] - sink, r['hi'], r['base']
            s = lo if b < lo else hi if b > hi else b
            mv.append(s - b)
        same = sum(1 for x in mv if abs(x) <= 0.004)
        up = [x for x in mv if x > 0.004]; dn = [x for x in mv if x < -0.004]
        print(f'  sink tolerance {sink:4.2f}: at true elevation {same / n * 100:5.1f} %  raised {len(up) / n * 100:5.1f} % (median {st.median(up) if up else 0:+.2f}, p95 {pct(up, .95) if up else 0:+.2f})  lowered {len(dn) / n * 100:4.1f} %  moved > 0.5 m: {sum(1 for x in mv if abs(x) > 0.5)}')
