import json, sys
from PIL import Image, ImageDraw
src, dst = sys.argv[1], sys.argv[2]
L = json.load(open(src)); W = int(sys.argv[4]) if len(sys.argv) > 4 else 620; tiles = []
for b in L:
    res = b['res']; k = min(W / (b['nx'] * res), W / (b['nz'] * res))
    im = Image.new('RGB', (W, W + 16), (255, 255, 255)); d = ImageDraw.Draw(im)
    X = lambda x: (x - b['x0']) * k
    Z = lambda z: (z - b['z0']) * k + 16
    for w in b['ways']:
        col = {0: (235, 235, 190), 1: (238, 214, 242), 2: (210, 240, 240)}[w[5]]
        d.line([X(w[0]), Z(w[1]), X(w[2]), Z(w[3])], fill=col, width=max(1, int(2 * w[4] * k)))
    for w in b['ways']:
        if w[5] == 0: d.line([X(w[0]), Z(w[1]), X(w[2]), Z(w[3])], fill=(215, 215, 140), width=max(1, int(2 * w[6] * k)))
    pal = [(60, 170, 60), (60, 110, 220), (230, 130, 30), (0, 150, 150), (170, 90, 200), (120, 140, 20)]
    for q, l in enumerate(b['lab']):
        if not l: continue
        c = q % b['nx']; r = q // b['nx']; x, z = X(b['x0'] + c * res), Z(b['z0'] + r * res); e = res * k
        d.rectangle([x + e * .2, z + e * .2, x + e * .8, z + e * .8], fill=(165, 165, 165) if l < 0 else pal[(l - 1) % 6])
    for f in b['fps']:
        p = [(X(f[q]), Z(f[q + 1])) for q in range(0, len(f), 2)]; d.line(p + [p[0]], fill=(230, 60, 60), width=1)
    for s in b['segs']:
        if not s[0]: d.line([X(s[1]), Z(s[2]), X(s[3]), Z(s[4])], fill=(120, 60, 160), width=1)
    for s in b['lines']: d.line([X(s[1]), Z(s[2]), X(s[3]), Z(s[4])], fill=(0, 0, 0) if s[0] == 1 else (220, 0, 0), width=3)
    for w in b['loops']:
        for p in w:
            p = [(X(p[q]), Z(p[q + 1])) for q in range(0, len(p), 2)]; d.line(p + [p[0]], fill=(0, 0, 0), width=1)
    for w in b['ways']: d.line([X(w[0]), Z(w[1]), X(w[2]), Z(w[3])], fill=(0, 120, 255) if w[5] == 0 else (200, 0, 200) if w[5] == 1 else (0, 160, 160), width=1)
    d.rectangle([0, 0, W, 15], fill=(0, 0, 0)); d.text((3, 2), '%s %s cv%d top %.1f seat %.1f res %.2f %s x%.0f z%.0f' % (b['n'], b['key'], b['cv'], b['top'], b['seat'], res, ' '.join('/'.join(str(v) for v in l) for l in b['lv'][:3]), b['x0'], b['z0']), fill=(255, 255, 0))
    tiles.append(im)
cols = int(sys.argv[3]) if len(sys.argv) > 3 else 4; rows = (len(tiles) + cols - 1) // cols
S = Image.new('RGB', (cols * W, rows * (W + 16)), (255, 255, 255))
for i, im in enumerate(tiles): S.paste(im, ((i % cols) * W, (i // cols) * (W + 16)))
S.save(dst); print(dst, S.size)
