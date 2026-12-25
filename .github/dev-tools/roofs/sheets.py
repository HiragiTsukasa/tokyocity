# Top views of the models of the survey on the air photo of GSI (seamlessphoto), for labelling by eye:
#   python3 -I sheets.py survey.ndjson osmlab.json <cache dir> <out dir> [first] [count]
# yellow: the cells of the model, red: tracks of the game's map, cyan: its platforms, white: streets. 24 panels per sheet.
import json, sys, os, math, urllib.request, time, io
from PIL import Image, ImageDraw
sv, labf, cache, outd = sys.argv[1:5]
first = int(sys.argv[5]) if len(sys.argv) > 5 else 0; count = int(sys.argv[6]) if len(sys.argv) > 6 else 10**9
LAT0, LON0, MZ, MX = 35.6812, 139.7671, 110946.0, 90425.0
os.makedirs(cache, exist_ok=True); os.makedirs(outd, exist_ok=True)
L = {(r['place'], r['key'], r['i']): r for r in json.load(open(labf))}
M = [json.loads(l) for l in open(sv)]; M = [r for r in M if 'done' not in r]
seen = set(); U = []
for r in M:
    k = (r['key'], r['i'])
    if k in seen: continue
    seen.add(k); U.append(r)
U = U[first:first + count]
def tile(z, x, y):
    f = '%s/%d_%d_%d.jpg' % (cache, z, x, y)
    if not os.path.exists(f):
        try:
            q = urllib.request.Request('https://cyberjapandata.gsi.go.jp/xyz/seamlessphoto/%d/%d/%d.jpg' % (z, x, y), headers={'User-Agent': 'Mozilla/5.0 (compatible; static-site-test)'})
            d = urllib.request.urlopen(q, timeout=30).read(); open(f, 'wb').write(d); time.sleep(0.15)
        except Exception as e:
            return Image.new('RGB', (256, 256), (60, 60, 60))
    try: return Image.open(f).convert('RGB')
    except Exception: return Image.new('RGB', (256, 256), (60, 60, 60))
def merc(lon, lat, z):
    n = 2 ** z; r = math.radians(lat)
    return (lon + 180) / 360 * n * 256, (1 - math.log(math.tan(r) + 1 / math.cos(r)) / math.pi) / 2 * n * 256
PX = int(os.environ.get("PX", "300"))
def panel(r):
    S = max(70, min(420, max(r['bw'], r['bd']) + 36)); z = 18 if S <= 220 else 17
    lon, lat = LON0 + r['x'] / MX, LAT0 - r['z'] / MZ
    cx, cy = merc(lon, lat, z); mpp = 156543.03 * math.cos(math.radians(lat)) / 2 ** z; half = S / 2 / mpp
    x0, y0, x1, y1 = cx - half, cy - half, cx + half, cy + half
    im = Image.new('RGB', (int(x1 // 256 - x0 // 256 + 1) * 256, int(y1 // 256 - y0 // 256 + 1) * 256))
    for ty in range(int(y0 // 256), int(y1 // 256) + 1):
        for tx in range(int(x0 // 256), int(x1 // 256) + 1): im.paste(tile(z, tx, ty), ((tx - int(x0 // 256)) * 256, (ty - int(y0 // 256)) * 256))
    ox, oy = x0 - (x0 // 256) * 256, y0 - (y0 // 256) * 256
    im = im.crop((int(ox), int(oy), int(ox + 2 * half), int(oy + 2 * half))).resize((PX, PX), Image.LANCZOS)
    ov = Image.new('RGBA', (PX, PX), (0, 0, 0, 0)); d = ImageDraw.Draw(ov)
    def P(x, zz):   # world → panel
        px, py = merc(LON0 + x / MX, LAT0 - zz / MZ, z); return ((px - x0) / (2 * half) * PX, (py - y0) / (2 * half) * PX)
    wx0, wz0, nx, nz = r['win']; runs = r['runs']
    for k in range(0, len(runs), 3):
        a = P(wx0 + runs[k + 1], wz0 + runs[k] + 0.5); b = P(wx0 + runs[k + 2] + 1, wz0 + runs[k] + 0.5)
        d.line([a, b], fill=(255, 230, 0, 70), width=max(1, int(PX / S) + 1))
    for p in r['pls']:
        pts = [P(p[j], p[j + 1]) for j in range(0, len(p) - 1, 2)]
        if len(pts) > 1: d.line(pts + pts[:1], fill=(0, 255, 255, 220), width=1)
    st = r['st']
    for k in range(0, len(st), 6): d.line([P(st[k], st[k + 1]), P(st[k + 2], st[k + 3])], fill=(255, 255, 255, 150), width=1)
    tr = r['tr']
    for k in range(0, len(tr), 6): d.line([P(tr[k], tr[k + 1]), P(tr[k + 2], tr[k + 3])], fill=(255, 40, 40, 230), width=1)
    im = Image.alpha_composite(im.convert('RGBA'), ov).convert('RGB'); d = ImageDraw.Draw(im)
    lb = L.get((r['place'], r['key'], r['i']), {}); o = lb.get('osm', {}); t1 = max(o, key=o.get) if o else '?'
    return im, '%s k%d h%.1f %dx%d %s p%.1f' % (r['place'][:12], r['kind'], r['top'] - r['dip'], r['len'], r['wid'], t1[:7], lb.get('plat', 0))
COLS, ROWS = int(os.environ.get("COLS", "6")), int(os.environ.get("ROWS", "4"))
for s in range(0, len(U), COLS * ROWS):
    sheet = Image.new('RGB', (COLS * PX, ROWS * (PX + 14)), (0, 0, 0)); d = ImageDraw.Draw(sheet)
    for j, r in enumerate(U[s:s + COLS * ROWS]):
        im, txt = panel(r); x, y = (j % COLS) * PX, (j // COLS) * (PX + 14)
        sheet.paste(im, (x, y + 14)); d.text((x + 2, y + 1), '%d %s' % (first + s + j, txt), fill=(255, 255, 255))
    sheet.save('%s/lab_%03d.png' % (outd, first + s)); print('sheet', first + s)
