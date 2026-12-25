# Views for pics.js from rows of the survey: python3 -I mkviews.py survey.ndjson out.js place:key:i[,place:key:i…]
# per model two pictures: <n>a from above beside it, <n>b at eye height under it, looking along it.
import json, sys, math
sv, outf, want = sys.argv[1], sys.argv[2], sys.argv[3].split(',')
R = {}
for l in open(sv):
    r = json.loads(l)
    if 'done' not in r: R['%s:%s:%d' % (r['place'], r['key'].split(':')[1], r['i'])] = r
V = {}
for n, w in enumerate(want):
    r = R[w]; ux, uz = math.cos(r['ang']), math.sin(r['ang']); vx, vz = -uz, ux; h = r['top'] - r['dip']
    d = r['wid'] / 2 + 26 + h
    V['m%da' % n] = {'cam': [r['x'] + vx * d - ux * 6, r['z'] + vz * d - uz * 6, max(12, h + 9)], 'look': [r['x'], r['z'], h * 0.45], 'file': '%02da_%s' % (n, r['place'])}
    a = max(2, min(r['len'] / 2 - 3, 15))
    V['m%db' % n] = {'cam': [r['x'] - ux * a + vx * 1.3, r['z'] - uz * a + vz * 1.3, 1.7], 'look': [r['x'] + ux * 10, r['z'] + uz * 10, 2.6], 'file': '%02db_%s' % (n, r['place'])}
open(outf, 'w').write('module.exports = ' + json.dumps(V) + ';\n')
print(','.join(V.keys()))
