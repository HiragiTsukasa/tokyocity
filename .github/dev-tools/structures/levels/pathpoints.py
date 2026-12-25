# step 9a, second part: scan points along the ways descend.py follows, from sheets no cache covers there: work/descend0.pkl, work/want2.json -> work/pts2/<sheet>.npz (same form as morepoints.py; columns.points() reads both)
#   nice -n 15 <python> -I -B pathpoints.py [how many sheets]     whole sheets of 1 to 200 MB, read in memory and thrown away; two requests at a time
import sys; sys.path.insert(0, __file__.rsplit('/', 1)[0])
from common import *
import io, zipfile, laspy, ssl, urllib.request, pickle, collections
from concurrent.futures import ThreadPoolExecutor
from PIL import Image, ImageDraw
UA = 'Mozilla/5.0 (compatible; terrain-research/1.0)'; ctx = ssl.create_default_context(cafile='/root/.ccr/ca-bundle.crt') if os.path.exists('/root/.ccr/ca-bundle.crt') else ssl.create_default_context(); K23 = set(json.load(open(L + 'data/sheets_grd50.json'))['23ku']); DST = WK + 'pts2/'; os.makedirs(DST, exist_ok=True)
def get(url):
    for k in range(4):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': UA}), timeout=300, context=ctx) as r: return r.read()
        except urllib.error.HTTPError as e:
            if e.code in (429, 503): time.sleep(60 * (k + 1)); continue
            raise
        except Exception as e: print('again', repr(e)[:100]); time.sleep(5 * (k + 1))
    raise RuntimeError('no answer')
D = pickle.load(open(WK + 'descend0.pkl', 'rb')); A = D['A']; seg = collections.defaultdict(list)
for q in A:
    e, n = w2p(q['sx'], q['sz'])
    for a, b, c, d in zip(e[:-1], n[:-1], e[1:], n[1:]):
        for cc in {int(sheet_code(a, b)), int(sheet_code(c, d))}: seg[sheet_name(cc)].append((a, b, c, d))
def corner(name): a = name[2:]; r = (ord(a[0]) - 65) * 100 + int(a[2]) * 10 + int(a[4]); c = (ord(a[1]) - 65) * 100 + int(a[3]) * 10 + int(a[5]); return -160000 + c * 400, 300000 - r * 300
names = [n for n, _ in json.load(open(WK + 'want2.json')) if not os.path.exists(DST + n + '.npz')]; names = names[:int(sys.argv[1]) if len(sys.argv) > 1 else None]; print('sheets', len(names), flush=True); pool = ThreadPoolExecutor(2); F = {}; t0 = time.time(); vol = 0
url = lambda name: 'https://gic-tokyo.s3.ap-northeast-1.amazonaws.com/%s/dig/lp/%s.zip' % ('2024' if name in K23 else '2023', name)
for num, name in enumerate(names):
    for q in names[num:num + 3]: F[q] = F.get(q) or pool.submit(get, url(q))
    try:
        t = time.time(); W, T = corner(name); im = Image.new('1', (800, 600)); d = ImageDraw.Draw(im)
        for a, b, c, e in seg[name]: d.line([(a - W) * 2, (T - b) * 2, (c - W) * 2, (T - e) * 2], fill=1, width=18)
        m = np.asarray(im); b = F.pop(name).result(); t1 = time.time(); vol += len(b); zf = zipfile.ZipFile(io.BytesIO(b)); nm = [i for i in zf.namelist() if i.lower().endswith(('.las', '.laz'))][0]; raw = zf.read(nm); mb = len(b) / 1e6; del b; o = []
        with laspy.open(io.BytesIO(raw)) as f:
            tot = f.header.point_count
            for p in f.chunk_iterator(1_000_000):
                X = np.asarray(p.x); Y = np.asarray(p.y); H = np.asarray(p.z); c = ((X - W) * 2).astype(int); r = ((T - Y) * 2).astype(int); q = (c >= 0) & (c < 800) & (r >= 0) & (r < 600); q[q] = m[r[q], c[q]]; o.append(np.column_stack([X[q] - W, T - Y[q], H[q], np.asarray(p.classification)[q]]))
        o = np.vstack(o).astype(np.float32); cell = (o[:, 0] * 2).astype(int) * 1000 + (o[:, 1] * 2).astype(int); rn = np.random.default_rng(1).random(len(o)); s = np.lexsort((rn, cell)); cs = cell[s]; first = np.r_[0, np.nonzero(np.diff(cs))[0] + 1]; rank = np.arange(len(cs)) - np.repeat(first, np.diff(np.r_[first, len(cs)])); o = o[s[rank < 14]]
        np.savez_compressed(DST + name + '.npz', p=o); print(num, name, 'MB %.0f' % mb, 'points %.1f M' % (tot / 1e6), 'kept', len(o), 'waited %.0f s' % (t1 - t), 'all %.0f s' % (time.time() - t), 'sum %.0f s %.1f GB' % (time.time() - t0, vol / 1e9), flush=True)
    except Exception as e: print(name, 'failed', repr(e)[:200], flush=True)
print('done', flush=True)
