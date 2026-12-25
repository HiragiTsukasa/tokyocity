# sampled reading of the published scan sheets (with colours) in oriented boxes around single bridges -> work/newscan/<key>.npz (s, o = along and across the box, y T.P., r g b, k flags)
#   python newscan.py boxes.json [key ...]      boxes.json: [{key, x, z, deg, half, wide, ylo, yhi, n}] ; n = pieces of 0.5 MB per sheet
# uses the partial inflate library of the railway stage (st-viaducts/scripts/part.py, data/liblaspart.so); 4 requests at a time, waits on 429/503
import sys, os, json, math, time, threading, queue
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE + '/lib'); from scan import *; sys.path.append(V + 'scripts'); import part, urllib.request, urllib.error
OUT = os.environ.get('NEWSCAN', ST + 'sd-shapes/work/newscan/'); UA = {'User-Agent': 'Mozilla/5.0 (compatible; open-data-reader/1.0)'}; TOT = [0]; CPU = threading.Lock(); LK = threading.Lock()
def get(url, a, b):
    for k in range(5):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=dict(UA, Range='bytes=%d-%d' % (a, b))), timeout=60) as r: c = r.read(); h = dict(r.headers)
            with LK: TOT[0] += len(c)
            return c, h
        except urllib.error.HTTPError as e:
            if e.code not in (429, 500, 502, 503, 504): return None, None
            time.sleep(20 * (k + 1))
        except OSError: time.sleep(3 * (k + 1))
    return None, None
def sheets(b):
    c, s = math.cos(math.radians(b['deg'])), math.sin(math.radians(b['deg'])); D = {}
    for u in np.arange(-b['half'], b['half'] + .1, 1.):
        X = b['x'] + c * u - s * np.arange(-b['wide'], b['wide'] + .1, .5); Z = b['z'] + s * u + c * np.arange(-b['wide'], b['wide'] + .1, .5); E, N = w2p(X, Z)
        for e, n in zip(E, N): D.setdefault(sheet_of(e, n), []).append((e, n))
    return D
def one(b, sn, en, res):
    if sn not in part.SH: return '%s %s not published' % (b['key'], sn)
    E0, N0 = part.corner(sn); u = part.SH[sn]['u']; mk = np.zeros((600, 800), np.uint8)
    for e, n in en:
        i, j = int((e - E0) * 2), int((n - N0) * 2)
        if 0 <= i < 800 and 0 <= j < 600: mk[max(0, j - 1):j + 2, max(0, i - 1):i + 2] = 1
    p, h = get(u, 0, 299999)
    if not p: return '%s %s no answer' % (b['key'], sn)
    T = int(h['Content-Range'].split('/')[1])
    with CPU: P, info, st = part.decode_first(p, sn, zlo=b['ylo'], zhi=b['yhi'], mask=mk)
    unit = info['unit']; L = [P]; piece = 500000; n = min(b['n'], max(1, int((T - 300200) / piece)))
    for j in range(n):
        o = int(300000 + (j + .5) / n * max(0, T - 300200 - piece)); p, h = get(u, o, o + piece - 1)
        if not p: continue
        with CPU: Q, rc, st = part.decode_mid(p, sn, unit, b['ylo'], b['yhi'], mk); L.append(Q)
    P = np.concatenate(L); E = P['x'] * unit; N = P['y'] * unit; y = P['z'] * unit; X, Z = p2w(E, N); c, s = math.cos(math.radians(b['deg'])), math.sin(math.radians(b['deg'])); X = X - b['x']; Z = Z - b['z']
    with LK: res.append(np.c_[X * c + Z * s, -X * s + Z * c, y, P['r'], P['g'], P['b'], P['k']].astype(np.float32))
    return '%s %s %d points, %d pieces of %d' % (b['key'], sn, len(P), n, T // piece)
if __name__ == '__main__':
    B = [b for b in json.load(open(sys.argv[1])) if (not sys.argv[2:] or b['key'] in sys.argv[2:]) and not os.path.exists(OUT + b['key'] + '.npz')]; q = queue.Queue(); R = {b['key']: [] for b in B}; left = {}
    for b in B:
        D = sheets(b); left[b['key']] = len(D)
        for sn, en in D.items(): q.put((b, sn, en))
    print(len(B), 'boxes', q.qsize(), 'sheets', flush=True); t0 = time.time()
    def work():
        while True:
            try: b, sn, en = q.get_nowait()
            except queue.Empty: return
            try: m = one(b, sn, en, R[b['key']])
            except Exception as e: m = '%s %s error %r' % (b['key'], sn, e)
            print(m, '%.0f MB %.0f s' % (TOT[0] / 1e6, time.time() - t0), flush=True)
            with LK:
                left[b['key']] -= 1
                if left[b['key']] == 0 and R[b['key']]: np.savez_compressed(OUT + b['key'] + '.npz', p=np.concatenate(R[b['key']]))
    th = [threading.Thread(target=work) for _ in range(4)]; [t.start() for t in th]; [t.join() for t in th]; print('done %.0f MB' % (TOT[0] / 1e6))
