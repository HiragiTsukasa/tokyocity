# How often the rule gives the right construction:  python3 -I score.py sample.json det_after.ndjson [det_before.ndjson]
# sample.json: the labelled models (label by eye from the air photo, the map and OSM: S platform shed / roof over tracks,
# B building or passage over tracks, A arcade over a street, A1 roof along a pavement, C canopy at a street or over a
# footway, D building that a street passes through, K pedestrian deck, V part of an elevated station (the game has no
# viaducts yet), W wall-like strip, X hut or other small thing, U unclear).
# det_*.ndjson: the rows of detect.mjs ("model" rows: what the game has made of every opened model).
# Right is: S, A, A1, C -> a roof on posts (cv 2 with posts); B -> a storey (cv 3, opened over the railway zone, or cv 4);
# D, K -> cut where the street passes (cv 3 or 4). V, W, X, U are listed but not judged.
import json, sys
from collections import Counter, defaultdict
S = json.load(open(sys.argv[1]))
def models(f):
    M = {}
    for l in open(f):
        try: r = json.loads(l)
        except Exception: continue
        if 'model' in r: M[r['model']] = r
    return M
def made(m):
    if m is None: return 'closed'
    if m['cv'] == 2: return 'posts%d' % m['mode'] if m['posts'] else 'plate'
    return ('storey' if m['mode'] == 3 else 'cut%d' % m['cv'])
RIGHT = {'S': ('posts1', 'posts2'), 'A': ('posts2', 'posts1'), 'A1': ('posts2', 'posts1'), 'C': ('posts2', 'posts1'), 'B': ('storey', 'cut3', 'cut4'), 'D': ('cut3', 'cut4', 'storey'), 'K': ('cut3', 'cut4')}
for f in sys.argv[2:]:
    M = models(f); tab = defaultdict(Counter); ok = n = 0; wrong = []
    for s in S:
        w = made(M.get(s['model'])); tab[s['label']][w] += 1
        if s['label'] in RIGHT:
            n += 1
            if w in RIGHT[s['label']]: ok += 1
            else: wrong.append((s['name'], s['model'], s['label'], w, s['top'], s['len'], s['wid']))
    print(f); cols = sorted({c for t in tab.values() for c in t})
    print('%-4s %5s  ' % ('', 'n') + ' '.join('%7s' % c for c in cols))
    for lab in ['S', 'B', 'A', 'A1', 'C', 'D', 'K', 'V', 'W', 'X', 'U']:
        if lab in tab: print('%-4s %5d  ' % (lab, sum(tab[lab].values())) + ' '.join('%7d' % tab[lab][c] for c in cols))
    print('judged %d, right %d (%.1f %%)' % (n, ok, 100.0 * ok / max(1, n)))
    for w in wrong: print('  wrong:', *w)
