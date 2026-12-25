# The places the cross-checks leave over, brought together (neighbours within 20 m are one line): "what is known to be not quite right near here".
#   python3 -I known.py cross.ndjson known.tsv        lines "# key  check  places  spots", then x, z (m), key, number of places, largest deviation in m (- where there is none to give), note of the worst place
# Left out are the checks whose places carry a mark in the files (surfaces without a body or with a lower one: `bare`, `down`) and foundations of survey models below the ground.
import json, sys, collections, math
SKIP = ('mark `bare`', 'surface: a body under', 'support: head lower', 'column: foot at the ground (survey)')
G = collections.defaultdict(list); n = 0
for l in open(sys.argv[1], encoding='utf-8'):
    r = json.loads(l); n += 1; G[r['check']].append((r['x'], r['z'], r.get('d'), r.get('note') or ''))
head = []; out = []
for m, check in enumerate(sorted(c for c in G if not c.startswith(SKIP))):
    L = G[check]; key = 'k%02d' % (m + 1); cell = collections.defaultdict(list); spots = []
    for i, p in enumerate(L): cell[(math.floor(p[0] / 20), math.floor(p[1] / 20))].append(i)
    seen = set()
    for i in range(len(L)):
        if i in seen: continue
        seen.add(i); st = [i]; C = []
        while st:
            j = st.pop(); C.append(L[j]); a, b = math.floor(L[j][0] / 20), math.floor(L[j][1] / 20)
            for u in (a - 1, a, a + 1):
                for v in (b - 1, b, b + 1):
                    for k in cell.get((u, v), ()):
                        if k not in seen and math.hypot(L[k][0] - L[j][0], L[k][1] - L[j][1]) < 20: seen.add(k); st.append(k)
        w = max(C, key=lambda p: abs(p[2]) if p[2] is not None else -1); spots.append((w[0], w[1], len(C), w[2], w[3]))
    spots.sort(key=lambda r: (-(abs(r[3]) if r[3] is not None else 0), -r[2])); head.append('# %s\t%s\t%d\t%d\n' % (key, check, len(L), len(spots)))
    out += ['%.0f\t%.0f\t%s\t%d\t%s\t%s\n' % (x, z, key, k, '-' if d is None else '%.3g' % d, ' '.join(t.split())[:64]) for x, z, k, d, t in spots]
with open(sys.argv[2], 'w', encoding='utf-8') as f: f.writelines(head + ['x\tz\tkey\tplaces\tlargest\tnote\n'] + out)
print(n, 'places,', sum(len(L) for c, L in G.items() if not c.startswith(SKIP)), 'of them in', len(out), 'spots,', len(head), 'checks')
