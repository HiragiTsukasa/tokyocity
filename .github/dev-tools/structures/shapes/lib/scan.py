# scan points and 0.5 m ground heights around a place, read from the caches of the preparation (read only)
# use: python -I -B, sys.path.insert(0, folder of this file); from scan import *
import os, json, math, functools, warnings
import numpy as np, pyproj
warnings.filterwarnings('ignore')
def _up():
    d = os.path.dirname(os.path.abspath(__file__))
    while d != '/' and not os.path.exists(d + '/st-levels'): d = os.path.dirname(d)
    return d
ST = (os.environ.get('STRUCT_SCRATCH') or _up()).rstrip('/') + '/'; V = ST + 'st-viaducts/'; B = ST + 'st-bridges/'; L = ST + 'st-levels/'
LON0, LAT0 = 139.7671, 35.6812; D2R = math.pi / 180; E2 = 0.00669438002290; _s = math.sin(LAT0 * D2R); _w = math.sqrt(1 - E2 * _s * _s)
MX = 6378137 / _w * math.cos(LAT0 * D2R) * D2R; MZ = 6378137 * (1 - E2) / (_w ** 3) * D2R
_fw = pyproj.Transformer.from_crs(6668, 6677, always_xy=True); _bw = pyproj.Transformer.from_crs(6677, 6668, always_xy=True)
def ll2w(lon, lat): return (np.asarray(lon) - LON0) * MX, -(np.asarray(lat) - LAT0) * MZ
def w2ll(x, z): return LON0 + np.asarray(x) / MX, LAT0 - np.asarray(z) / MZ
def w2p(x, z): lon, lat = w2ll(x, z); return _fw.transform(lon, lat)
def p2w(E, N): lon, lat = _bw.transform(E, N); return ll2w(lon, lat)
def sheet_of(E, N):
    r = int(math.floor((300000 - N) / 30000)); c = int(math.floor((E + 160000) / 40000)); nt = 300000 - r * 30000; w = -160000 + c * 40000
    a = int((nt - N) // 3000); b = int((E - w) // 4000); n2 = nt - a * 3000; w2 = w + b * 4000; d = int((n2 - N) // 300); e = int((E - w2) // 400)
    return '09%s%s%d%d%d%d' % (chr(65 + r), chr(65 + c), a, b, d, e)
def sheet_sw(n):
    r = ord(n[2]) - 65; c = ord(n[3]) - 65; a, b, d, e = [int(ch) for ch in n[4:8]]; return -160000 + c * 40000 + b * 4000 + e * 400, 300000 - r * 30000 - a * 3000 - d * 300 - 300
@functools.lru_cache(maxsize=24)
def points(n):
    """all cached points of a sheet: x, y (m from the south-west corner, plane IX), height T.P., class"""
    o = []
    for f in (V + 'data/pts/' + n, V + 'alt/data/pts/' + n, B + 'cor/' + n, B + 'cor2/' + n, B + 'fam/' + n):
        if os.path.exists(f + '.npz'):
            try: p = np.load(f + '.npz')['p']; o.append((p['x'] / 100., p['y'] / 100., p['z'] / 100., p['c'] & 31))
            except Exception: pass
    f = B + 'pc/' + n + '.npz'
    if os.path.exists(f):
        z = np.load(f); o.append((z['E'], 300 - z['S'], z['H'], np.full(len(z['E']), 3, np.uint8))); o.append((z['E1'], 300 - z['S1'], z['H1'], np.full(len(z['E1']), 1, np.uint8)))
    for d in ('lasdeck/', 'las/'):
        f = L + 'data/' + d + n + '.npz'
        if os.path.exists(f): p = np.load(f)['p']; o.append((p[:, 0], 300 - p[:, 1], p[:, 2], p[:, 3].astype(np.uint8)))
    if not o: return None
    return [np.concatenate([np.asarray(q[k], np.float32 if k < 3 else np.uint8) for q in o]) for k in range(4)]
def near(x, z, r):
    """points within r metres of a place: arrays dx (east), dz (south), y (T.P.), class"""
    E, N = [float(v) for v in w2p(x, z)]; S = {sheet_of(E + a, N + b) for a in (-r, 0, r) for b in (-r, 0, r)}; o = []
    for n in S:
        p = points(n)
        if p is None: continue
        W, So = sheet_sw(n); dx = p[0] + W - E; dy = p[1] + So - N; m = dx * dx + dy * dy < r * r; o.append((dx[m], -dy[m], p[2][m], p[3][m]))
    if not o: return None
    return [np.concatenate([q[k] for q in o]) for k in range(4)]
def box(x0, z0, x1, z1):
    """points in a world box: x, z, y, class (world metres; the plane is turned against the world by < 0.1 degree, handled exactly)"""
    cx, cz = (x0 + x1) / 2, (z0 + z1) / 2; q = near(cx, cz, math.hypot(x1 - x0, z1 - z0) / 2 + 1)
    if q is None: return None
    E, N = w2p(cx, cz); X, Z = p2w(E + q[0].astype(float), N - q[1].astype(float)); m = (X >= x0) & (X <= x1) & (Z >= z0) & (Z <= z1); return X[m], Z[m], q[2][m], q[3][m]
@functools.lru_cache(maxsize=24)
def grid(n):
    """0.5 m ground grid of a sheet [row from north, column], or None"""
    f = V + 'data/grd/' + n + '.npz'
    if not os.path.exists(f): return None
    z = np.load(f); return z[z.files[0]] if len(z.files) == 1 else {k: z[k] for k in z.files}
