# python3 calls_cmp.py <name> <tagOld> <tagNew> : draw calls by name of the mesh in eight directions, two trees (ss/out2/calls.ndjson; the last run of each tag)
import json, sys
name, ta, tb = sys.argv[1:4]; R = {}
for l in open('/tmp/claude-0/s/543019230490/scratchpad/ss/out2/calls.ndjson'):
    r = json.loads(l)
    if r['name'] == name and r.get('dirs'): R[r['tag']] = r
a, b = R[ta], R[tb]
for i in range(8):
    A, B = a['dirs'][i], b['dirs'][i]; keys = sorted(set(A['by']) | set(B['by']))
    d = ['%s %+d (%d→%d)' % (k, B['by'].get(k, 0) - A['by'].get(k, 0), A['by'].get(k, 0), B['by'].get(k, 0)) for k in keys if B['by'].get(k, 0) != A['by'].get(k, 0)]
    print('dir %d calls %d → %d (%+d), counted %d → %d: %s' % (i, A['calls'], B['calls'], B['calls'] - A['calls'], A['counted'], B['counted'], '; '.join(d)))
