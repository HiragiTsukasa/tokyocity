import json, sys
from PIL import Image, ImageDraw
src, dst = sys.argv[1], sys.argv[2]
L = json.load(open(src)); W = 620; tiles = []
for b in L:
    H = len(b['cells']); C = len(b['cells'][0]); res = b['res']; k = min(W / (C * res), W / (H * res))
    im = Image.new('RGB', (W, W + 16), (255, 255, 255)); d = ImageDraw.Draw(im)
    X = lambda x: (x - b['x0']) * k
    Z = lambda z: (z - b['z0']) * k + 16
    for w in b['ways']:
        col = {0: (225, 225, 170), 1: (230, 200, 235), 2: (200, 235, 235)}[w[5]]
        d.line([X(w[0]), Z(w[1]), X(w[2]), Z(w[3])], fill=col, width=max(1, int(2 * w[4] * k)))
    for w in b['ways']:
        if w[5] == 0: d.line([X(w[0]), Z(w[1]), X(w[2]), Z(w[3])], fill=(205, 205, 130), width=max(1, int(2 * w[6] * k)))
    lim = round((b['top'] + 0.3) * 10) + 1
    for r, row in enumerate(b['cells']):
        for c, (v, o, s) in enumerate(row):
            if not v: continue
            x, z = X(b['x0'] + c * res), Z(b['z0'] + r * res); e = res * k
            low = b['seat'] + (v - 1) / 10 < b['y0'] + 0.4
            col = (60, 170, 60) if o == 1 else (60, 110, 220) if o == 2 else (150, 150, 150) if v <= lim else (90, 90, 90)
            if o and low: col = (240, 140, 0)
            d.rectangle([x + e * .15, z + e * .15, x + e * .85, z + e * .85], fill=col)
    for f in b['fps']:
        p = [(X(f[q]), Z(f[q + 1])) for q in range(0, len(f), 2)]; d.line(p + [p[0]], fill=(230, 60, 60), width=1)
    for s in b['segs']: d.line([X(s[1]), Z(s[2]), X(s[3]), Z(s[4])], fill=(0, 0, 0) if s[0] else (120, 60, 160), width=3 if s[0] else 1)
    for w in b['ways']: d.line([X(w[0]), Z(w[1]), X(w[2]), Z(w[3])], fill=(0, 120, 255) if w[5] == 0 else (200, 0, 200) if w[5] == 1 else (0, 160, 160), width=1)
    d.rectangle([0, 0, W, 15], fill=(0, 0, 0)); d.text((3, 2), '%s %s cv%d top %.1f y0 %.1f seat %.1f res %.2f  x%.0f z%.0f' % (b['n'], b['key'], b['cv'], b['top'], b['y0'], b['seat'], res, b['x0'], b['z0']), fill=(255, 255, 0))
    tiles.append(im)
cols = int(sys.argv[3]) if len(sys.argv) > 3 else 4; rows = (len(tiles) + cols - 1) // cols
S = Image.new('RGB', (cols * W, rows * (W + 16)), (255, 255, 255))
for i, im in enumerate(tiles): S.paste(im, ((i % cols) * W, (i // cols) * (W + 16)))
S.save(dst); print(dst, S.size)
