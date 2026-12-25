# shared paths and helpers of the level model (all scripts: nice -n 15 <venv>/bin/python -I -B script.py)
import json, math, os, sys, time
import numpy as np
# STRUCT_SCRATCH = folder with st-viaducts, st-bridges, st-levels (the measuring stages) and sd-levels (this stage: work/, out/), else the first folder above this file that holds sd-levels; TW_REPO = the repository, else the first folder above with js/geo.js
def _up(f):
    d = os.path.dirname(os.path.abspath(__file__))
    while d != '/' and not os.path.exists(d + '/' + f): d = os.path.dirname(d)
    return d if d != '/' else None
ST_ = os.environ.get('STRUCT_SCRATCH') or _up('sd-levels')
if not ST_: sys.exit('set STRUCT_SCRATCH (folder with st-viaducts, st-bridges, st-levels, sd-levels)')
ST_ = os.path.abspath(ST_) + '/'; S = os.path.dirname(ST_[:-1]) + '/'
V = ST_ + 'st-viaducts/'; B = ST_ + 'st-bridges/'; L = ST_ + 'st-levels/'; ME = ST_ + 'sd-levels/'; WK = ME + 'work/'
REPO = (os.environ.get('TW_REPO') or _up('js/geo.js') or sys.exit('set TW_REPO (the repository)')).rstrip('/') + '/'
# ---- game frame: metres, +x east, -z north, origin Tokyo Station (js/geo.js)
LON0, LAT0 = 139.7671, 35.6812; D2R = math.pi / 180; E2 = 0.00669438002290
_s = math.sin(LAT0 * D2R); _w = math.sqrt(1 - E2 * _s * _s)
MX = 6378137 / _w * math.cos(LAT0 * D2R) * D2R; MZ = 6378137 * (1 - E2) / _w ** 3 * D2R
def ll2w(lon, lat): return (np.asarray(lon) - LON0) * MX, -(np.asarray(lat) - LAT0) * MZ
def w2ll(x, z): return LON0 + np.asarray(x) / MX, LAT0 - np.asarray(z) / MZ
N14 = 16384
def tile_of(x, z):  # world -> fractional z14 tile coordinates
    lon, lat = w2ll(x, z); r = np.asarray(lat) * D2R
    return (np.asarray(lon) + 180) / 360 * N14, (1 - np.log(np.tan(r) + 1 / np.cos(r)) / math.pi) / 2 * N14
def tile_box(tx, ty):  # world rectangle x0, z0, x1, z1 of a z14 tile
    f = lambda t: math.atan(math.sinh(math.pi * (1 - 2 * t / N14))) / D2R
    x0, z0 = ll2w(tx / N14 * 360 - 180, f(ty)); x1, z1 = ll2w((tx + 1) / N14 * 360 - 180, f(ty + 1)); return float(x0), float(z0), float(x1), float(z1)
TILES = [tuple(t) for t in json.load(open(L + 'data/tiles14.json'))]; TSET = set(TILES)
# ---- plane IX (the frame of the laser scan sheets): the projection of st-viaducts/scripts/pl.py
def _pl():
    import importlib.util
    sp = importlib.util.spec_from_file_location('pl', V + 'scripts/pl.py'); m = importlib.util.module_from_spec(sp); sp.loader.exec_module(m); return m
pl = _pl()
def w2p(x, z): lon, lat = w2ll(x, z); return pl.to_plane(lon, lat)   # -> E, N
def p2w(E, N): lon, lat = pl.to_lonlat(E, N); return ll2w(lon, lat)
def sheet_name(c):  # sheet code (int) -> name; code = (E + 160000) // 400 * 100000 + (300000 - N) // 300
    c = int(c); a = c // 100000; b = c % 100000
    return '09%s%s%d%d%d%d' % (chr(65 + b // 100), chr(65 + a // 100), b % 100 // 10, a % 100 // 10, b % 10, a % 10)
def sheet_code(E, N): return np.floor((np.asarray(E) + 160000) / 400).astype(np.int64) * 100000 + np.floor((300000 - np.asarray(N)) / 300).astype(np.int64)
def sheet_corner(c): c = int(c); return -160000 + (c // 100000) * 400, 300000 - (c % 100000) * 300 - 300   # south-west corner
def log(s):
    with open(ME + 'LOG.md', 'a') as f: f.write('- [%s UTC] %s\n' % (time.strftime('%H:%M', time.gmtime()), s))
def runs(m):  # start, end (exclusive) of the runs of True
    m = np.asarray(m, bool); d = np.diff(np.r_[False, m, False].astype(np.int8)); return np.nonzero(d == 1)[0], np.nonzero(d == -1)[0]
def intlayer(t):
    try: return int(float(t))
    except Exception: return 0
