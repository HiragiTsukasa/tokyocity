# text file of the finished lines for people and for other tools: work/lines3.pkl -> lines.ndjson, one line of the map per row, simplified: 5 cm sideways, 2 cm in height; every place where the kind changes stays
import sys; sys.path.insert(0, __file__.rsplit('/', 1)[0])
from common import *
import pickle
KNAME = ['ground', 'viaduct', 'bridge', 'ramp', 'embankment', 'cutting', 'underpass', 'tunnel', 'footbridge', 'deck', 'indoor']; SNAME = ['none', 'measured', 'interpolated', 'model', 'assumed']; t0 = time.time(); OUT = pickle.load(open(WK + 'lines3.pkl', 'rb'))
def simp(P, tol):   # Douglas-Peucker, P already scaled: tolerance 1 on every axis; keeps marked points
    n = len(P); keep = np.zeros(n, bool); keep[0] = keep[-1] = True; keep |= tol; q = np.nonzero(keep)[0]; stack = list(zip(q[:-1], q[1:]))
    while stack:
        a, b = stack.pop()
        if b - a < 2: continue
        d = P[b] - P[a]; l2 = d[0] * d[0] + d[1] * d[1]; r = P[a + 1:b] - P[a]; u = np.clip((r[:, 0] * d[0] + r[:, 1] * d[1]) / l2, 0, 1) if l2 > 0 else np.zeros(len(r)); e = r - u[:, None] * d; m = np.maximum(np.hypot(e[:, 0], e[:, 1]), np.abs(e[:, 2])); i = int(np.argmax(m))
        if m[i] > 1: i += a + 1; keep[i] = True; stack += [(a, i), (i, b)]
    return keep
f = open(ME + 'lines.ndjson.tmp', 'w', encoding='utf8'); nl = 0
for o in OUT:
    ok = np.isfinite(o['y']); a, b = runs(ok)
    for p, q in zip(a, b):
        if q - p < 2: continue
        X, Z, Y, k = o['x'][p:q], o['z'][p:q], o['y'][p:q], o['k'][p:q]; mk = np.r_[False, k[1:] != k[:-1]]; ke = simp(np.column_stack([X / .05, Z / .05, Y / .02]), mk); i = np.nonzero(ke)[0]
        r = {'class': o['cls'], 'sub': o['sub'], 'layer': o['lay'], 'name': o['nm'], 'src': 'st-viaducts' if o['g'] in (0, 4) else 'sd-levels', 'id': o['id'], 'brunnel': ('', 'bridge', 'tunnel')[o['br']]}
        if 'ch' in o: r['chain'] = o['ch']; r['s0'] = round(o['s0'] + float(o['s'][p]), 1)
        r['kinds'] = [KNAME[t] for t in k[i]]; r['source'] = [SNAME[t] for t in o['sc'][p:q][i]]; r['p'] = [[round(float(X[t]), 2), round(float(Y[t]), 2), round(float(Z[t]), 2)] for t in i]
        if o.get('mouth'): r['mouths'] = [[round(m[0] - float(o['s'][p]), 1), m[1], m[2]] for m in o['mouth']]
        f.write(json.dumps(r, ensure_ascii=False, separators=(',', ':')) + '\n'); nl += 1
f.close(); os.replace(ME + 'lines.ndjson.tmp', ME + 'lines.ndjson'); print('written', nl, 'lines, %.1f MB' % (os.path.getsize(ME + 'lines.ndjson') / 1e6), '%.0f s' % (time.time() - t0))
