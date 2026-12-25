# ground heights: 0.5 m grids of the laser scan where a cache holds them, else the elevation tiles the game loads (z15). Read only, nothing is fetched.
import sys; sys.path.insert(0, __file__.rsplit('/', 1)[0])
from common import *
import io, zipfile, tifffile
from PIL import Image
GSI = S + 'terrain/cache/gsi/'; LAYERS = ('dem1a_png', 'dem5a_png', 'dem5b_png', 'dem5c_png', 'dem_png')
def grid(code):
    """0.5 m ground grid of a sheet (600 x 800, row 0 = north edge, metres, NaN = none), or None"""
    n = sheet_name(code); out = None
    for d in ('cor', 'cor2', 'fam'):
        f = B + d + '/' + n + '.npz'
        if os.path.exists(f):
            z = np.load(f)
            if 'g' in z.files and z['g'].size == 480000: a = z['g'].astype(np.float32); out = np.where(a <= -30000, np.nan, a / 100); break
    if out is None or np.isnan(out).mean() > .02:
        for f in (L + 'cache/grd50/' + n + '.zip', L + 'cache/bake/' + n + '.zip'):
            if not os.path.exists(f): continue
            try:
                z = zipfile.ZipFile(f); q = [i for i in z.namelist() if i.lower().endswith('.tif')][0]; t = tifffile.TiffFile(io.BytesIO(z.read(q))); a = t.pages[0].asarray().astype(np.float32); tp = t.pages[0].tags[33922].value
                a[(a < -500) | (a > 5000)] = np.nan; E0, N0 = sheet_corner(code)
                if a.shape != (600, 800):
                    F = np.full((600, 800), np.nan, np.float32); c0 = int(round((tp[3] - E0) * 2 - .5)); r0 = int(round((N0 + 300 - tp[4]) * 2 - .5)); c1 = max(0, c0); r1 = max(0, r0); h = min(600 - r1, a.shape[0]); w = min(800 - c1, a.shape[1])
                    if h > 0 and w > 0: F[r1:r1 + h, c1:c1 + w] = a[:h, :w]
                    a = F
                out = a if out is None else np.where(np.isnan(out), a, out); break
            except Exception as e: print('bad sheet', n, repr(e)[:80])
    f = V + 'data/grd/' + n + '.npz'
    if (out is None or np.isnan(out).any()) and os.path.exists(f):
        a = np.load(f)['a'].astype(np.float32); a = np.where(a <= -32768, np.nan, a / 100); v = a[np.isfinite(a)]
        if len(v) and np.median(v) > 15 and (v == 0).any(): a[a == 0] = np.nan
        out = a if out is None else np.where(np.isnan(out), a, out)
    if out is None:
        f = B + 'pc/' + n + '.npz'
        if os.path.exists(f): out = np.repeat(np.repeat(np.load(f)['ground'], 2, 0), 2, 1).astype(np.float32); out[(out < -500) | (out > 5000)] = np.nan
    return out
_c = {}
def _img(layer, x, y):
    k = (layer, x, y)
    if k not in _c:
        if len(_c) > 300: _c.clear()
        f = GSI + '%s/15/%d/%d.png' % (layer, x, y); a = None
        if os.path.exists(f) and os.path.getsize(f):
            try: im = np.asarray(Image.open(f).convert('RGB')).astype(np.int64); v = im[..., 0] * 65536 + im[..., 1] * 256 + im[..., 2]; a = np.where(v == 8388608, np.nan, np.where(v < 8388608, v, v - 16777216) * 0.01).astype(np.float32)
            except Exception: a = None
        _c[k] = a
    return _c[k]
def z15(x, z):
    """height of the game's elevation tiles (z15, best layer per pixel, bilinear) ; NaN on open water"""
    lon, lat = w2ll(np.asarray(x, float).ravel(), np.asarray(z, float).ravel()); n = 2 ** 15 * 256; fx = (lon + 180) / 360 * n - .5; r = lat * D2R; fy = (1 - np.log(np.tan(r) + 1 / np.cos(r)) / math.pi) / 2 * n - .5
    x0 = np.floor(fx).astype(np.int64); y0 = np.floor(fy).astype(np.int64); tx = fx - x0; ty = fy - y0; s = np.zeros(len(fx)); w = np.zeros(len(fx))
    for dy, dx, ww in ((0, 0, (1 - ty) * (1 - tx)), (0, 1, (1 - ty) * tx), (1, 0, ty * (1 - tx)), (1, 1, ty * tx)):
        XX = x0 + dx; YY = y0 + dy; key = (XX // 256) * 1000000 + YY // 256; o = np.argsort(key, kind='stable'); ks = key[o]; b = np.r_[np.nonzero(np.r_[True, ks[1:] != ks[:-1]])[0], len(ks)]
        for i in range(len(b) - 1):
            j = o[b[i]:b[i + 1]]; v = np.full(len(j), np.nan)
            for l in LAYERS:
                m = np.isnan(v)
                if not m.any(): break
                t = _img(l, int(XX[j[0]] // 256), int(YY[j[0]] // 256))
                if t is not None: v[m] = t[YY[j[m]] % 256, XX[j[m]] % 256]
            g = np.isfinite(v); s[j] += np.where(g, v, 0) * ww[j]; w[j] += np.where(g, ww[j], 0)
    return np.where(w > .2, s / np.maximum(w, 1e-9), np.nan)
def med3(a, fr, fc):
    """median of the 3 x 3 cells around a place (fractional row, column)"""
    r = np.clip(np.floor(fr).astype(int), 1, 598); c = np.clip(np.floor(fc).astype(int), 1, 798); v = np.stack([a[r + i, c + j] for i in (-1, 0, 1) for j in (-1, 0, 1)])
    import warnings
    with warnings.catch_warnings(): warnings.simplefilter('ignore'); return np.nanmedian(v, 0)
