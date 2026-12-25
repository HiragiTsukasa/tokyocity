# measured nodes of the trusses (trussread.py) + the table below -> lib/trusses.json, the frames that lib/trusses.mjs builds
#   python -I trusstidy.py <read.json> [<read2.json> ...]      later files replace rows of the earlier ones; a few seconds
# The table holds what a person read from the plots: supports (stations in the frame of rows.json), panels per span, joints of the upper chord over the supports ('|' = separate spans, '+' = continuous),
# ext = number of spans at the begin / the end that lie outside the scan (beyond the prefecture border, under other bridges): the pattern goes on to the far bank, marked as assumed.
import sys, json, math, os, statistics as st
HERE = os.path.dirname(os.path.abspath(__file__)); RD = {}
for f in sys.argv[1:]: RD.update({k: v for k, v in json.load(open(f)).items() if any(c['nodes'] for r in v['ribs'] for c in r['chains']) or k not in RD})
def seq(a, d, n): return [a + d * i for i in range(n + 1)]
C8 = dict(posts=1, h='type', n=4)                    # curved upper chord, 8 half panels, posts at every node
T = dict(
 [('tohoku-main', dict(g='tohoku-main', S=[-205.4, -145.3, -84.8, -24.1, 39.2, 102.5, 165.8], n=6, j='+', ext=(0, 2), h=9.98, struts=0)),
  ('tohoku-b', dict(g='tohoku-b', S=[-205.9, -145.1, -84.6, -24.0, 39.7, 103.4, 167.1], j='|', ext=(0, 2), struts=1, **C8)),
  ('tohoku-freight', dict(g='tohoku-freight', S=[-182.8, -122.0, -61.4, -.1, 63.5, 127.2, 190.9], j='|', ext=(0, 2), struts=1, **C8)),
  ('shingashi-a', dict(g='keihin-tohoku-shingashi', S=[-44.6, 14.7], n=6, h=9.36, struts=1)),
  ('shingashi-b', dict(g='keihin-tohoku-shingashi', S=[-47.1, 14.5], n=4, posts=1, h=[8.3, 8.95, 8.95, 8.3], hp=[8.75, 8.95, 8.75], struts=1)),
  ('shingashi-c', dict(g='keihin-tohoku-shingashi', S=[-53.5, 9.4], n=4, posts=1, h=[8.3, 8.9, 8.9, 8.3], hp=[8.7, 8.9, 8.7], struts=1)),
  ('ukima', dict(g='ukima', S=[-25.9, 57.8], L=[-24.2, 60.5], R=[-27.6, 55.1], n=10, h=8.42, struts=1, w=.9)),
  ('keikyu-rokugo', dict(g='keikyu-rokugo', S=[-249.5, -180.7, -111.9, -43.2, 25.6, 94.4, 163.2, 231.9, 300.7], n=7, j='|', h=9.2, struts=1)),
  ('tokaido-rokugo', dict(g='tokaido-rokugo', S=[-116.5, -62.3, -8.1, 46.3], n=6, j='|', ext=(1, 0), h=7.16, struts=1, skew=2.3)),
  ('tokaido-b', dict(g='tokaido-rokugo', S=[-123.4, -69.1, -14.8, 40.0], n=6, j='|', ext=(1, 0), h=7.2, struts=1, skew=2.3)),
  ('joban-sumida', dict(g='joban-sumida', S=[-63.9, 63.6], n=10, h=[11.1, 13.2, 14.8, 15.9, 16.35, 16.35, 15.9, 14.8, 13.2, 11.1], struts=1)),
  ('tx-sumida', dict(g='tx-sumida', S=[-62.9, 62.9], n=10, h=[11.0, 12.85, 14.35, 15.35, 15.8, 15.8, 15.3, 14.3, 12.8, 10.9], struts=1)),
  ('hibiya-sumida', dict(g='hibiya-sumida', S=[-71.2, 60.1], n=12, h=8.42, struts=0)),
  ('chiyoda-arakawa', dict(g='chiyoda-arakawa', S=[-208.1, -143.9, -79.7, -15.2, 49.0, 113.3, 177.6, 241.8], n=7, j='+', ext=(0, 0), h=7.01, struts=0)),
  ('joban-arakawa', dict(g='joban-arakawa', S=[-208.6, -143.9, -79.7, -15.2, 49.0, 113.3, 177.6, 241.8], n=6, j='+', h=10.19, struts=1)),
  ('tx-arakawa', dict(g='tx-arakawa', S=[-221.2, -93.6, 98.1, 226.6], n=[9, 12, 9], j='+', h='read', struts=1)),
  ('tobu-arakawa-1', dict(g='tobu-arakawa-1', S=[-257.6, -196.7, -133.9, -71.2, -6.8, 56.2, 120.8, 183.4], n=[6, 6, 4, 4, 4, 6, 6], j='|', h=[8.18, 8.18, [7.95, 10.85, 10.85, 7.95], [7.95, 10.85, 10.85, 7.95], [7.95, 10.85, 10.85, 7.95], 8.24, 8.24], posts=[0, 0, 1, 1, 1, 0, 0], struts=1, sag=.0)),
  ('tobu-arakawa-2', dict(g='tobu-arakawa-2', S=[-257.6, -196.6, -135.9, -71.2, -6.9, 57.4, 121.6, 183.4], n=6, j='|', h=8.24, struts=1)),
  ('keisei-arakawa', dict(g='keisei-arakawa', S=[-115.1, -51.6, 12.0, 75.4], n=4, j='|', posts=1, h=[7.95, 11.25, 11.25, 7.95], hp=[10.2, 11.6, 10.2], struts=1)),
  ('oshiage-arakawa', dict(g='oshiage-arakawa', S=[-106.8, -48.6, 12.3, 80.8, 166.1, 234.6, 295.5, 353.7], n=[6, 6, 7, 8, 7, 6, 6], j='+', h=8.41, struts=1)),
  ('sobu-arakawa-w1', dict(own=1, g='sobu-arakawa-w', S=[-215.3, -154.4, -93.5, -32.6, 28.2, 89.2, 150.1, 210.9, 271.8], n=6, j='+', h=10.2, struts=0)),
  ('sobu-arakawa-w2', dict(g='sobu-arakawa-w', S=[-215.3, -154.4, -93.5, -32.6, 28.2, 89.2, 150.1, 210.9, 271.8], n=6, j='+', h=10.24, struts=0)),
  ('sobu-arakawa-w3', dict(g='sobu-arakawa-w', S=[-215.3, -154.4, -93.5, -32.6, 28.2, 89.2, 150.1, 210.9, 271.8], n=6, j='+', h=10.21, struts=0)),
  ('sobu-arakawa-e1', dict(own=1, g='sobu-arakawa', S=[-68.3, -.05, 68.3], n=7, j='+', h=10.21, struts=0)),
  ('sobu-arakawa-e2', dict(g='sobu-arakawa', S=[-68.3, -.05, 68.2], n=7, j='+', h=10.21, struts=0)),
  ('sobu-arakawa-e3', dict(g='sobu-arakawa', S=[-68.3, -.05, 68.1], n=7, j='+', h=10.22, struts=0)),
  ('shinjuku-arakawa', dict(g='shinjuku-arakawa', S=[-87.7, -9.7, 68.3, 146.4, 224.4, 302.4, 380.4], n=7, j='+', h=9.29, struts=1)),
  ('sobu-nakagawa', dict(g='sobu-nakagawa', S=[-15.4, 31.2], n=3, h=8.26, struts=0)),
  ('keiyo-kyuedogawa', dict(g='keiyo-kyuedogawa', S=[-112.2, -16.8, 60.5, 136.8, 213.1, 289.4, 384.8], n=[7, 6, 6, 6, 6, 7], j='+', ext=(0, 3), h=11.55, struts=1)),
  ('joban-edogawa-1', dict(g='joban-edogawa-1', S=[-63.4, -1.0, 61.5, 123.9, 186.3], n=6, j='+', ext=(0, 2), h=10.3, struts=1)),
  ('joban-edogawa-2', dict(g='joban-edogawa-2', S=[-66.3, -3.9, 58.5, 120.9, 183.3], n=6, j='+', ext=(0, 2), h=10.3, struts=1)),
  ('keisei-edogawa', dict(g='keisei-edogawa', S=[-143.4, -56.8, 29.8, 116.5, 203.2, 289.9], n=8, j='+', ext=(0, 2), h=11.2, struts=1)),
  ('sobu-edogawa-1', dict(g='sobu-edogawa', S=[-124.5, -50.5, 19.9, 90.2, 160.6, 231.0, 305.0], n=7, j='+', ext=(0, 3), h=10.1, struts=1)),
  ('sobu-edogawa-2', dict(g='sobu-edogawa', S=[-124.5, -50.5, 19.9, 90.2, 160.6, 231.0, 305.0], n=7, j='+', ext=(0, 3), h=10.1, struts=1)),
  ('hokuso-edogawa', dict(g='hokuso-edogawa', S=[-124.5, -59.7, 26.5, 112.5, 177.3], n=[5, 7, 7, 5], j='+', ext=(0, 1), h=11.4, struts=1)),
  ('sagamihara-tama', dict(g='sagamihara-tama', S=[-134.7, -54.3, 25.8], n=10, j='|', ext=(1, 0), h=7.35, struts=1, skew=-1.8)),
  ('katsushika', dict(g='katsushika', S=[-194.7, -114.4, -34.1, 46.2, 126.5, 206.8], n=9, j='+', ext=(0, 1), h=7.95, struts=1)),
  ('kinegawa-w', dict(g='kinegawa', S=[-115.0, -28.1, 58.3, 143.9, 229.6, 316.1], n=10, j='+', h=7.66, struts=1)),
  ('kamihirai', dict(g='kamihirai', S=[-63.9, -.2, 63.6], n=7, j='|', h=[5.95, 7.7, 8.8, 9.15, 8.8, 7.7, 5.95], struts=1)),
  ('hon-okudo', dict(g='hon-okudo', S=[-61.3, -28.1, 36.7, 69.4], n=[3, 6, 3], j='+', h=7.7, struts=1)),
  ('itsukaichi-tama', dict(g='itsukaichi-tama', S=[-42.0, 25.3, 92.6], n=8, j='+', h=8.0, struts=1)),
  ('hinkaku-tama', dict(g='hinkaku-tama', S=seq(-257.8, 47.85, 8), n=6, j='|', ext=(5, 0), gap=1.45, h=8.9, posts=1, low=1, struts=1)),
  ('onagi-rail', dict(own=1, g='onagi-rail', S=[-32.0, 15.7], n=3, h=8.86, posts=1, struts=1)),
  ('hino', dict(g='hino', S=[-132.8, -77.9, -23.0], n=6, j='|', h=6.8, struts=1)),
  ('tozai-arakawa', dict(g='tozai-arakawa', S=[-727.0, -667.7, -608.4, -528.6, -443.6, -376.2, -273.1, -169.3, -66.2, 1.4, 68.5, 135.9, 203.6, 283.4, 363.6, 457.8, 510.6], n=[5, 5, 7, 8, 6, 9, 9, 9, 6, 6, 6, 6, 7, 7, 9, 5], j='+', h='read', cap=11.0, flat=9.36, struts=1, curve=1)),
  ('keiyo', dict(g='keiyo', S=[-88.0, 3.8, 96.0, 182.5], curve=1, n=8, j='+', h=11.2, struts=1)),
  ('keisei-sumida', dict(g='keisei-sumida', S=[-29.4, 30.4, 90.2], n=4, j='|', posts=1, h=[6.8, 10.35, 10.35, 6.8], hp=[9.05, 10.6, 9.05], struts=1, ext=(0, 1)))])
near = lambda r, s, d: [h for q in r['ribs'] for c in q['chains'] for (a, t), h in zip([n for n in c['nodes'] if n[1]], c['hn']) if h and abs(a - s) < d]
def low(r, s, d): return [a for q in r['ribs'] for c in q['chains'] for a, t in c['nodes'] if not t and abs(a - s) < d]
OUT = {}
for key, q in T.items():
    if key not in RD: print(key, 'NOT READ'); continue
    r = RD[key]; S = q['S']; m = len(S) - 1; N = q['n'] if isinstance(q['n'], list) else [q['n']] * m; J = q.get('j', '|'); ext = q.get('ext', (0, 0)); g = q.get('gap', .45 if J == '|' else 0); spans = []; dev = []
    # heights: per span a number or a list; 'read' = measured per node, 'type' = mean of all spans of the same number of panels, mirrored
    H = q['h'] if isinstance(q['h'], list) and len(q['h']) == m and any(isinstance(v, list) for v in q['h']) else [q['h']] * m; P = q['posts'] if isinstance(q.get('posts'), list) else [q.get('posts', 0)] * m
    top = lambda i, k: S[i] + g + (S[i + 1] - S[i] - 2 * g) * (k + .5) / N[i]
    cls = lambda i: 'A' if S[i + 1] - S[i] < 62.2 else 'B'; kind = {}
    if q['h'] == 'type':
        for i in range(m):
            if ext[0] <= i < m - ext[1]:
                for k in range(N[i]):
                    v = near(r, top(i, k), 3)
                    if v: kind.setdefault((cls(i), min(k, N[i] - 1 - k)), []).extend(v)
    for i in range(m):
        a, b = S[i] + g, S[i + 1] - g; h = []
        for k in range(N[i]):
            v = H[i][k] if isinstance(H[i], list) else H[i]
            if v == 'type': v = st.median(kind.get((cls(i), min(k, N[i] - 1 - k))) or kind[('A', min(k, N[i] - 1 - k))])
            if v == 'read': w = [x for x in near(r, top(i, k), 4) if x < q.get('cap', 99)]; v = st.median(w) if w else None
            h.append(v)
        for k in range(N[i]):  # holes between read ones
            if h[k] is None: L = [h[j] for j in range(k) if h[j]]; Q = [h[j] for j in range(k + 1, N[i]) if h[j]]; h[k] = (L[-1] + Q[0]) / 2 if L and Q else L[-1] if L else Q[0] if Q else q['flat']
        hp = q.get('hp') if P[i] else None
        if P[i] and hp is None: hp = [round((h[k] + h[k + 1]) / 2 + (.4 if q['h'] == 'type' else 0) * (1 if abs(h[k] - h[k + 1]) > .3 else .75), 2) for k in range(N[i] - 1)]
        s = dict(a=round(a, 2), b=round(b, 2), n=N[i], h=[round(v, 2) for v in h]);
        if P[i]: s['posts'] = [round(v, 2) for v in hp]
        if i < ext[0] or i >= m - ext[1]: s['assumed'] = 1
        if i + 1 < m and J == '+': s['on'] = 1
        spans.append(s)
        if not s.get('assumed'):
            for k in range(N[i] + 1):
                w = low(r, a + (b - a) * k / N[i] + 0, 3.4)
                if w: dev.append(st.median(w) - (a + (b - a) * k / N[i]))
    o = [x['o'] for x in r['ribs']]; e = dict(group=q['g'], axis=r['axis'], rail=r['rail'], o=[[round(v, 9) for v in x] for x in o], cb=r['cb'], spans=spans, struts=q.get('struts', 1), skew=q.get('skew', 0), piers=[round(v, 1) for v in S]);
    for k in ('L', 'R', 'w', 'low', 'curve', 'own'):
        if k in q: e[k] = q[k]
    OUT[key] = e; dev = sorted(dev); hs = [v for sp in spans for v in sp['h']]
    print(key.ljust(17), 'spans', '+'.join('%.0f' % (y - x) for x, y in zip(S, S[1:])).ljust(38), 'h', min(hs), max(hs), 'nodes read', len(dev), 'off by', '%.2f %.2f %.2f' % (dev[0], dev[len(dev) // 2], dev[-1]) if dev else '-')
json.dump(OUT, open(HERE + '/lib/trusses.json', 'w'), separators=(',', ':')); print(len(OUT), 'rows', len({v['group'] for v in OUT.values()}), 'bridges', os.path.getsize(HERE + '/lib/trusses.json'), 'bytes')
