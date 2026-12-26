# python3 cost3.py base.ndjson new.ndjson : draw calls and triangles in eight directions, old against new (limits +8 / +60,000)
import json, sys
def load(f):
    d = {}
    for l in open(f):
        l = l.strip()
        if l.startswith('{'):
            r = json.loads(l); d[r['name']] = r
    return d
a, b = load(sys.argv[1]), load(sys.argv[2])
print('place | old max calls / tris | new max calls / tris | worst direction: calls | worst direction: tris | still old → new | errors')
for n in a:
    if n not in b: print(n, 'missing'); continue
    A, B = a[n], b[n]; ta, tb = A['turn'], B['turn']
    dc = [y[0] - x[0] for x, y in zip(ta, tb)]; dt = [y[1] - x[1] for x, y in zip(ta, tb)]
    print('%s | %d / %s | %d / %s | %+d (each: %s) | %+d (each: %s) | %s/%s → %s/%s | %s | pos %s %s' % (n, A['maxCalls'], format(A['maxTris'], ','), B['maxCalls'], format(B['maxTris'], ','), max(dc), ' '.join('%+d' % v for v in dc), max(dt), ' '.join('%+.1fk' % (v / 1000) for v in dt), A.get('stillCalls'), A.get('stillTris'), B.get('stillCalls'), B.get('stillTris'), B.get('errors'), A.get('pos'), B.get('pos')))
