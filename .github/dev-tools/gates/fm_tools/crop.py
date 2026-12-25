# crop of a plan: python3 -I crop.py plan.json out.png x0 z0 x1 z1 [n]
import json, sys
from PIL import Image, ImageDraw
L = json.load(open(sys.argv[1])); x0, z0, x1, z1 = map(float, sys.argv[3:7]); W = 1100; k = W / (x1 - x0); H = int((z1 - z0) * k)
im = Image.new('RGB', (W, H), (255, 255, 255)); d = ImageDraw.Draw(im); X = lambda x: (x - x0) * k; Z = lambda z: (z - z0) * k
for b in L:
    for w in b['ways']:
        col = {0: (235, 235, 190), 1: (238, 214, 242), 2: (210, 240, 240)}[w[5]]; d.line([X(w[0]), Z(w[1]), X(w[2]), Z(w[3])], fill=col, width=max(1, int(2 * w[4] * k)))
    for w in b['ways']:
        if w[5] == 0: d.line([X(w[0]), Z(w[1]), X(w[2]), Z(w[3])], fill=(215, 215, 140), width=max(1, int(2 * w[6] * k)))
pal = [(60, 170, 60), (60, 110, 220), (230, 130, 30), (0, 150, 150), (170, 90, 200)]
for b in L:
    for q, l in enumerate(b['lab']):
        if not l: continue
        c = q % b['nx']; r = q // b['nx']; res = b['res']; x, z = b['x0'] + c * res, b['z0'] + r * res
        if x < x0 - 1 or x > x1 or z < z0 - 1 or z > z1: continue
        d.rectangle([X(x + res * .2), Z(z + res * .2), X(x + res * .8), Z(z + res * .8)], fill=(165, 165, 165) if l < 0 else pal[(l - 1) % 5])
    for f in b['fps']:
        p = [(X(f[q]), Z(f[q + 1])) for q in range(0, len(f), 2)]; d.line(p + [p[0]], fill=(230, 60, 60), width=1)
    for s in b['segs']: d.line([X(s[1]), Z(s[2]), X(s[3]), Z(s[4])], fill=(120, 60, 160), width=1)
    for s in b['lines']: d.line([X(s[1]), Z(s[2]), X(s[3]), Z(s[4])], fill=(0, 0, 0) if s[0] == 1 else (220, 0, 0), width=4)
    for w in b['loops']:
        for p in w: p = [(X(p[q]), Z(p[q + 1])) for q in range(0, len(p), 2)]; d.line(p + [p[0]], fill=(0, 0, 0), width=1)
    for w in b['ways']: d.line([X(w[0]), Z(w[1]), X(w[2]), Z(w[3])], fill=(0, 120, 255) if w[5] == 0 else (200, 0, 200) if w[5] == 1 else (0, 160, 160), width=1)
im.save(sys.argv[2]); print(im.size)
