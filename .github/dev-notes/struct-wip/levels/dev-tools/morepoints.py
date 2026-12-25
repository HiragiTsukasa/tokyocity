# step 2b: scan points of sheets no earlier cache covers: only what lies on the ways that are off the ground and inside the deck polygons is kept  -> work/pts/<sheet>.npz p (x, metres south of the north edge, z, class)
#   morepoints.py 09LD3950 ...  |  morepoints.py work/want.json 200     (one sheet is a zip of 1 - 200 MB; it is read in memory and thrown away; at most two requests at a time)
import sys; sys.path.insert(0, __file__.rsplit('/', 1)[0])
from common import *
import io, zipfile, laspy, ssl, urllib.request
from PIL import Image, ImageDraw
UA = 'Mozilla/5.0 (compatible; terrain-research/1.0)'; ctx = ssl.create_default_context(cafile='/root/.ccr/ca-bundle.crt') if os.path.exists('/root/.ccr/ca-bundle.crt') else ssl.create_default_context(); J = json.load(open(L + 'data/sheets_grd50.json')); K23 = set(J['23ku']); os.makedirs(WK + 'pts', exist_ok=True)
def get(url):
    for k in range(4):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': UA}), timeout=300, context=ctx) as r: return r.read()
        except urllib.error.HTTPError as e:
            if e.code in (429, 503): time.sleep(60 * (k + 1)); continue
            raise
        except Exception as e: print('again', repr(e)[:100]); time.sleep(5 * (k + 1))
    raise RuntimeError('no answer')
st = np.load(WK + 'st.npz'); x, z, wf, ew, ea, eb = st['x'], st['z'], st['wflag'], st['ew'], st['ea'], st['eb']; KW = np.load(WK + 'lev.npz')['K']; m = wf[ew] & (np.isin(KW[ea], (1, 2, 4, 5, 7, 9)) | np.isin(KW[eb], (1, 2, 4, 5, 7, 9))); ea, eb = ea[m], eb[m]; E, N = w2p(x, z)
PL = [json.loads(l) for l in open(WK + 'polys.ndjson')]; PL = [p for p in PL if p['sub'] != 'platform' and (p['lay'] or 0) >= 0]
bb = np.array([[min(p['rings'][0][0::2]), max(p['rings'][0][0::2]), min(p['rings'][0][1::2]), max(p['rings'][0][1::2])] for p in PL])
def mask(name):
    code = [c for c in [None]]; a = name[2:]; r = (ord(a[0]) - 65) * 100 + int(a[2]) * 10 + int(a[4]); c = (ord(a[1]) - 65) * 100 + int(a[3]) * 10 + int(a[5]); W = -160000 + c * 400; S0 = 300000 - r * 300 - 300; T = S0 + 300; im = Image.new('1', (800, 600)); d = ImageDraw.Draw(im); q = (np.minimum(E[ea], E[eb]) < W + 405) & (np.maximum(E[ea], E[eb]) > W - 5) & (np.minimum(N[ea], N[eb]) < T + 5) & (np.maximum(N[ea], N[eb]) > S0 - 5); n = int(q.sum())
    for i, j in zip(ea[q], eb[q]): d.line([(E[i] - W) * 2, (T - N[i]) * 2, (E[j] - W) * 2, (T - N[j]) * 2], fill=1, width=10)
    X, Z = p2w(np.array([W, W + 400, W, W + 400.]), np.array([S0, S0, T, T + 0.])); k = 0
    for i in np.nonzero((bb[:, 0] < X.max()) & (bb[:, 1] > X.min()) & (bb[:, 2] < Z.max()) & (bb[:, 3] > Z.min()))[0]:
        p = np.array(PL[i]['rings'][0]).reshape(-1, 2); e, f = w2p(p[:, 0], p[:, 1]); d.polygon([tuple(v) for v in np.column_stack([(e - W) * 2, (T - f) * 2])], fill=1); k += 1
    return np.asarray(im), W, T, n, k
if __name__ == '__main__':
    # names on the command line, or  want.json [how many]  (list of [sheet, metres without points] made by missing.py)
    from concurrent.futures import ThreadPoolExecutor
    A = sys.argv[1:]; names = [q[0] for q in json.load(open(A[0]))[:int(A[1]) if len(A) > 1 else None]] if A[0].endswith('.json') else A; names = [n for n in names if not os.path.exists(WK + 'pts/%s.npz' % n)]; print('sheets', len(names), flush=True)
    url = lambda name: 'https://gic-tokyo.s3.ap-northeast-1.amazonaws.com/%s/dig/lp/%s.zip' % ('2024' if name in K23 else '2023', name); pool = ThreadPoolExecutor(2); F = {}
    for num, name in enumerate(names):
        out = WK + 'pts/%s.npz' % name
        for q in names[num:num + 3]: F.setdefault(q, None); F[q] = F[q] or pool.submit(get, url(q))      # two downloads at a time, at most three sheets in memory
        try:
            t = time.time(); m, W, T, n, k = mask(name); b = F.pop(name).result(); t1 = time.time(); zf = zipfile.ZipFile(io.BytesIO(b)); nm = [i for i in zf.namelist() if i.lower().endswith(('.las', '.laz'))][0]; o = []; raw = zf.read(nm); mb = len(b) / 1e6; del b
            with laspy.open(io.BytesIO(raw)) as f:
                tot = f.header.point_count
                for p in f.chunk_iterator(1_000_000):
                    X = np.asarray(p.x); Y = np.asarray(p.y); H = np.asarray(p.z); c = ((X - W) * 2).astype(int); r = ((T - Y) * 2).astype(int); q = (c >= 0) & (c < 800) & (r >= 0) & (r < 600); q[q] = m[r[q], c[q]]; o.append(np.column_stack([X[q] - W, T - Y[q], H[q], np.asarray(p.classification)[q]]))
            o = np.vstack(o).astype(np.float32); cell = (o[:, 0] * 2).astype(int) * 1000 + (o[:, 1] * 2).astype(int); rn = np.random.default_rng(1).random(len(o)); s = np.lexsort((rn, cell)); cs = cell[s]; first = np.r_[0, np.nonzero(np.diff(cs))[0] + 1]; rank = np.arange(len(cs)) - np.repeat(first, np.diff(np.r_[first, len(cs)])); o = o[s[rank < 14]]   # at most 14 points per half metre
            np.savez_compressed(out, p=o); print(num, name, 'MB %.0f' % mb, 'points %.1f M' % (tot / 1e6), 'kept', len(o), 'edges', n, 'polygons', k, 'waited %.0f s' % (t1 - t), 'all %.0f s' % (time.time() - t), flush=True)
        except Exception as e: print(name, 'failed', repr(e)[:200], flush=True)
