# Air photos of the national survey, turned along a bridge, enlarged, with a grid in metres: to read ribs, struts, supports and shadows of bridges that no laser scan covers (entries "from the air photo" in lib/landnew.mjs, rows with photo: 1 in lib/trusses.mjs).
#   python -I -B airgrid.py out.png half_width columns [set=ort] key:x,z,deg,s0,s1 ...      frame of an entry: s to the right, o (right of +s) downwards
# The photos are only looked at, nothing of them is shipped (work/air/<set>/, zoom 18 = 0.48 m a pixel). set = seamlessphoto (newest) or ort (older flight: other shadows).
# Heights: the shadow of a point h above a level ground falls h * (a, b) beside it; a, b from an object of known height (deck above the river bed). What stands higher is also shifted in the photo itself, away from the point below the camera.
import sys, math, os, time, urllib.request, urllib.error
from concurrent.futures import ThreadPoolExecutor
import numpy as np, matplotlib
matplotlib.use('Agg')
import matplotlib.pyplot as plt
from scipy.ndimage import map_coordinates
SHAPES = os.environ.get('SHAPES_DIR') or os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..'))
args = sys.argv[4:]; SET = 'seamlessphoto'
if args and args[0].startswith('set='): SET = args.pop(0)[4:]
out, HO, cols = sys.argv[1], float(sys.argv[2]), int(sys.argv[3]); Z = 18; D = os.path.join(SHAPES, 'work', 'air', SET); os.makedirs(D, exist_ok=True); k = 5.
name = lambda t: os.path.join(D, '%d_%d_%d.jpg' % (Z, *t))
def px(x, z):
    lon, lat = 139.7671 + x / 90525.2, 35.6812 - z / 110953.1; n = 256 * 2 ** Z; s = np.sin(np.radians(lat)); return (lon + 180) / 360 * n, (.5 - np.log((1 + s) / (1 - s)) / 4 / math.pi) * n
def get(t):
    f = name(t)
    if os.path.exists(f): return
    for a in range(4):
        try:
            c = urllib.request.urlopen(urllib.request.Request('https://cyberjapandata.gsi.go.jp/xyz/%s/%d/%d/%d.jpg' % (SET, Z, *t), headers={'User-Agent': 'Mozilla/5.0 (compatible; open-data-reader/1.0)'}), timeout=30).read(); open(f, 'wb').write(c); return
        except urllib.error.HTTPError as e:
            if e.code == 404: open(f, 'wb').close(); return
            time.sleep(20)
        except OSError: time.sleep(3)
J = []
for a in args:
    key, v = a.split(':'); x, z, deg, s0, s1 = [float(q) for q in v.split(',')]; r = math.radians(deg); S, O = np.meshgrid(np.arange(s0, s1, 1 / k), np.arange(-HO, HO, 1 / k)); U, V = px(x + math.cos(r) * S - math.sin(r) * O, z + math.sin(r) * S + math.cos(r) * O); J.append((key, s0, s1, U, V))
T = set()
for j in J:
    for a in (slice(None, None, 20), slice(-1, None)): T |= set(zip((j[3][a, ::20] // 256).astype(int).ravel().tolist(), (j[4][a, ::20] // 256).astype(int).ravel().tolist()))
with ThreadPoolExecutor(4) as ex: list(ex.map(get, sorted(T)))
rows = math.ceil(len(J) / cols); w = 24 / cols; f, ax = plt.subplots(rows, cols, figsize=(24, rows * w * float(np.mean([2 * HO / (j[2] - j[1]) for j in J])) + rows * .35), squeeze=False)
for i, (key, s0, s1, U, V) in enumerate(J):
    a = ax[i // cols][i % cols]; U0, V0, U1, V1 = int(U.min() // 256), int(V.min() // 256), int(U.max() // 256), int(V.max() // 256); im = np.zeros(((V1 - V0 + 1) * 256, (U1 - U0 + 1) * 256, 3), np.uint8)
    for p in range(U0, U1 + 1):
        for q in range(V0, V1 + 1):
            fn = name((p, q))
            if os.path.exists(fn) and os.path.getsize(fn): im[(q - V0) * 256:(q - V0 + 1) * 256, (p - U0) * 256:(p - U0 + 1) * 256] = plt.imread(fn, format='jpg')[..., :3]
    R = np.stack([map_coordinates(im[..., c].astype(float), [V - V0 * 256, U - U0 * 256], order=1) for c in range(3)], -1).clip(0, 255).astype(np.uint8); st = 10 if s1 - s0 > 60 else 5
    a.imshow(R, extent=(s0, s1, HO, -HO)); a.set_title(key, fontsize=10, pad=2); a.set_xticks(np.arange(math.ceil(s0 / st) * st, s1, st)); a.set_yticks(np.arange(-math.floor(HO / 5) * 5, HO, 5)); a.tick_params(labelsize=7); a.grid(alpha=.22, color='w', lw=.5)
for i in range(len(J), rows * cols): ax[i // cols][i % cols].axis('off')
plt.tight_layout(pad=.4); plt.savefig(out, dpi=68); print(len(T), 'tiles')
