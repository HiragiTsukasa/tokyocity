# look.py: what a record says about a wall, drawn flat and straight on, beside the cut-out of the model's own picture (and a photograph, if one is given):
# for readers and reviewers, without the game. No light, no depth: only what is where, in which colour, with which text.
#   python3 .github/dev-tools/dense/look.py <pack.json> <folder of the cut-outs> <folder for the pictures> [B23 | B23_F1 …] [--photo B23_F1=<file>] [--all] [--px 24]
# Cut-outs: <label>_<face>.jpg, 24 pixels per metre, bottom edge = bottom of the face. Default: every face that is seen from the crossing.
# The pictures are working material: they hold cut-outs and photographs, they never go into the repository.
import json, os, sys
from PIL import Image, ImageDraw, ImageFont

args = [a for a in sys.argv[1:] if a != '--src']
opts = {}
while '--px' in args:
    i = args.index('--px'); opts['px'] = int(args[i + 1]); del args[i:i + 2]
photos = {}
while '--photo' in args:
    i = args.index('--photo'); k, v = args[i + 1].split('=', 1); photos[k] = v; del args[i:i + 2]
every = '--all' in args
args = [a for a in args if a != '--all']
pack, cuts, out, only = json.load(open(args[0])), args[1], args[2], args[3:]
block = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'block-shibuya.json')))
os.makedirs(out, exist_ok=True)
FONT = next((f for f in ('/usr/share/fonts/opentype/ipafont-gothic/ipag.ttf', '/usr/share/fonts/truetype/wqy/wqy-zenhei.ttc') if os.path.exists(f)), None)
font = lambda s: ImageFont.truetype(FONT, max(5, int(s))) if FONT else ImageFont.load_default()
col = lambda c: tuple(int(c[i:i + 2], 16) for i in (1, 3, 5))
mix = lambda a, b, t: tuple(int(x + (y - x) * t) for x, y in zip(a, b))
ROOM = {0: '#5a6066', 1: '#8a7a5c', 2: '#8f6a45', 3: '#a9b5b0', 4: '#8a7f62', 5: '#a08c86', 6: '#7d8ea6', 7: '#9c9a90', 8: '#8d8478', 9: '#3c4044', 10: '#a8aaa8'}
LARGE = ('canopy', 'sign_box', 'slab', 'balcony', 'column', 'arcade', 'parapet')
TINT = {0: (40, 160, 60), 1: (40, 110, 220), 2: (220, 170, 30), 3: (220, 60, 50)}


def text(img, box, lines, d, fg):
    x0, y0, x1, y1 = box; w, h = x1 - x0, y1 - y0
    if w < 3 or h < 3 or not lines: return
    L = [(l, fg) if isinstance(l, str) else (l[0], l[1]) for l in lines]
    big = Image.new('L', (max(1, int(w)), max(1, int(h))), 0); lay = Image.new('RGB', big.size); g, c = ImageDraw.Draw(big), ImageDraw.Draw(lay)
    for i, (t, f) in enumerate(L):
        if d == 'v':
            cw = w / len(L); n = len(t); s = min(cw * .86, h * .94 / n); fo = font(s); cx = w - cw * (i + .5)
            c.rectangle([cx - cw / 2, 0, cx + cw / 2, h], fill=col(f))
            for j, ch in enumerate(t): g.text((cx, h / 2 + (j - (n - 1) / 2) * s), ch, font=fo, fill=255, anchor='mm')
        else:
            lh = h / len(L); s = lh * .82; fo = font(s); tw = fo.getlength(t) or 1
            if tw > w * .94: s = max(5, s * max(w * .94 / tw, .1) ** (1 if w * .94 / tw > .72 else 1)); fo = font(s)
            c.rectangle([0, lh * i, w, lh * (i + 1)], fill=col(f)); g.text((w / 2, lh * (i + .5)), t, font=fo, fill=255, anchor='mm')
    img.paste(lay, (int(x0), int(y0)), big)


def draw(f, g, px, src=False):
    W, v0, v1 = g['w'], g['v'][0], g['v'][1]; M = 1.2
    img = Image.new('RGB', (int((W + 2 * M) * px), int((v1 - v0 + 2 * M) * px)), (236, 238, 240)); dr = ImageDraw.Draw(img)
    X = lambda u: (u + M) * px
    Y = lambda v: (v1 + M - v) * px
    R = lambda u, v, w, h: [X(u), Y(v + h), max(X(u) + 1, X(u + w)), max(Y(v + h) + 1, Y(v))]
    dr.rectangle(R(0, v0, W, v1 - v0), fill=(200, 60, 200))          # nothing may stay in this colour
    for z in f['zones']:
        m = pack['mats'][z['mat']] if z.get('mat') is not None else {'m': 'plain', 'c': '#999999'}; c = col(m['c']); u0, u1 = z['x']; a, b = z['v']
        dr.rectangle(R(u0, a, u1 - u0, b - a), fill=c)
        j = col(m.get('j', '#000000')) if 'j' in m else mix(c, (0, 0, 0), .3); mw, mh = m.get('mod', [0, 0])
        if m['m'] in ('fins', 'louver', 'mesh'):
            if m.get('dir') == 'v' or m['m'] == 'mesh':
                u = u0
                while u < u1: dr.line([X(u), Y(a), X(u), Y(b)], fill=j); u += max(mw or .3, 3 / px)
            if m.get('dir') != 'v':
                v = a
                while v < b: dr.line([X(u0), Y(v), X(u1), Y(v)], fill=j); v += max(mh or .3, 3 / px)
        else:
            if mw * px > 3:
                u = u0
                while u < u1: dr.line([X(u), Y(a), X(u), Y(b)], fill=j); u += mw
            if mh * px > 3:
                v = a
                while v < b: dr.line([X(u0), Y(v), X(u1), Y(v)], fill=j); v += mh
        if z['k'] == 'open': dr.rectangle(R(u0, a, u1 - u0, b - a), fill=(38, 36, 34))
        if z.get('win') is not None:
            w = pack['wins'][z['win']]; cw, ch = (u1 - u0) / z.get('cols', 1), (b - a) / z.get('rows', 1); t = col(w['tint'])
            if z.get('room') is not None and z['k'] == 'shop': t = mix(t, col(ROOM[z['room']]), .5)
            for r in range(z.get('rows', 1)):
                for q in range(z.get('cols', 1)):
                    ww, hh = w['w'][0] * cw, w['w'][1] * ch; q0 = R(u0 + (q + .5) * cw - ww / 2, a + (r + w['sill']) * ch, ww, hh)
                    dr.rectangle(q0, fill=t, outline=col(w['frame'])); n = w['panes'][0]
                    for k in range(1, n): xx = q0[0] + (q0[2] - q0[0]) * k / n; dr.line([xx, q0[1], xx, q0[3]], fill=col(w['frame']))
        if src: s = Image.new('RGB', img.size, TINT[z.get('src', 3)]); box = [int(k) for k in R(u0, a, u1 - u0, b - a)]; img.paste(Image.blend(img.crop(box), s.crop(box), .35), box[:2])
    for p in [p for p in f.get('parts', []) if p['k'] in LARGE and 'r' in p]:
        dr.rectangle(R(*p['r']), fill=col(p.get('c', '#888888')), outline=(30, 30, 30))
    for d in f.get('doors', []):
        gr = f['foot'][0] + (f['foot'][1] - f['foot'][0]) * d['x'] / W
        dr.rectangle(R(d['x'] - d['w'] / 2, gr, d['w'], d['h']), fill=(30, 26, 24) if d['k'] == 'open' else (120, 150, 160), outline=(255, 210, 0), width=max(1, px // 8))
        if d['k'] != 'open': dr.line([X(d['x']), Y(gr), X(d['x']), Y(gr + d['h'])], fill=(255, 210, 0))
    for s in sorted(f.get('screens', []), key=lambda s: s['z']):
        q = R(*s['r']); dr.rectangle(q, fill=(23, 24, 26)); k = .12 * px
        for i in range(12): dr.rectangle([q[0] + k + (q[2] - q[0] - 2 * k) * i / 12, q[1] + k, q[0] + k + (q[2] - q[0] - 2 * k) * (i + 1) / 12, q[3] - k], fill=mix((40, 70, 150), (190, 80, 140), (i % 6) / 6))
    for s in sorted(f.get('signs', []), key=lambda s: s.get('z', 0)):
        u, v, w, h = s['r']
        if s['k'] == 'projecting':                                    # seen from the front only as thin as it is; its text beside it for reading
            q = R(u - s['z'] / 2, v, s['z'], h); dr.rectangle(q, fill=col(s['bg']), outline=(255, 0, 255)); q = R(u + .3, v, w, h)
        else: q = R(u, v, w, h)
        if s.get('bg'): dr.rectangle(q, fill=col(s['bg']), outline=mix(col(s['bg']), (0, 0, 0), .35))
        of = s.get('of')
        if of:                                                         # a piece of a board round a corner: its share of the letters
            full = (q[2] - q[0]) / (of[1] - of[0]); t = Image.new('RGB', (max(1, int(full)), max(1, int(q[3] - q[1]))), col(s['bg']) if s.get('bg') else (0, 0, 0)); bgd = t
            if not s.get('bg'): bgd = img.crop([int(q[0] - of[0] * full), int(q[1]), int(q[0] - of[0] * full) + t.size[0], int(q[1]) + t.size[1]])
            text(bgd, [0, 0, *t.size], s['t'], s['d'], s['fg']); img.paste(bgd.crop([int(of[0] * full), 0, int(of[1] * full), t.size[1]]), (int(q[0]), int(q[1])))
        else: text(img, q, s['t'], s['d'], s['fg'])
    for p in [p for p in f.get('parts', []) if p['k'] == 'beam']:
        u, v, w, h = p['r']; dr.line([X(u), Y(v), X(u + w), Y(v + h)], fill=col(p['c']), width=max(1, int(p['s'] * px)))
    for p in [p for p in f.get('parts', []) if p['k'] not in LARGE and p['k'] != 'beam']:
        for i in range(p.get('n', 1)):
            u, v, w, h = p['r']; n = p.get('n', 1)
            if n > 1 and w >= h: e = min(.35, w / n * .6); u += (w - e) * i / (n - 1); w = e
            elif n > 1: e = min(.35, h / n * .6); v += (h - e) * i / (n - 1); h = e
            dr.rectangle(R(u, v, w, h), outline=(0, 230, 230), fill=col(p['c']))
    gl, gr = Y(f['foot'][0]), Y(f['foot'][1]); dr.line([X(0), gl, X(W), gr], fill=(255, 0, 0), width=2)
    for v in range(0, int(v1) + 1, 5): dr.line([X(0) - 6, Y(v), X(0), Y(v)], fill=(0, 0, 0)); dr.text((2, Y(v) - 6), str(v), font=font(11), fill=(0, 0, 0))
    for u in range(0, int(W) + 1, 5): dr.line([X(u), Y(v0), X(u), Y(v0) + 6], fill=(0, 0, 0)); dr.text((X(u) - 5, Y(v0) + 8), str(u), font=font(11), fill=(0, 0, 0))
    return img


for b in pack['buildings']:
    B = next(x for x in block['buildings'] if x['id'] == b['id'])
    for f in b['faces']:
        g = min(B['faces'], key=lambda g: sum(abs(g['path'][i][k] - b['at'][k] - f['path'][i][k]) for i in (0, 1) for k in (0, 1)) + abs(g['v'][0] - f['v'][0]) + abs(g['v'][1] - f['v'][1])); name = B['label'] + '_' + g['id']
        if only and name not in only and B['label'] not in only: continue
        if not every and name not in only and (g['seen'] or 0) < .3: continue
        px = opts.get('px') or (24 if g['w'] < 20 and g['v'][1] - g['v'][0] < 36 else 16); a = draw(f, g, px, src='--src' in sys.argv); M = int(1.2 * px); L = [a]
        cut = os.path.join(cuts, name + '.jpg')
        if os.path.exists(cut):
            c = Image.open(cut).convert('RGB'); c = c.resize((int(c.width * px / 24), int(c.height * px / 24))); k = Image.new('RGB', (c.width + 2 * M, a.height), (236, 238, 240)); k.paste(c, (M, M)); L.insert(0, k)
        if name in photos: c = Image.open(photos[name]).convert('RGB'); L.append(c.resize((int(c.width * a.height / c.height), a.height)))
        o = Image.new('RGB', (sum(i.width for i in L), a.height), (255, 255, 255)); x = 0
        for i in L: o.paste(i, (x, 0)); x += i.width
        if o.width > 2600: o = o.resize((2600, int(o.height * 2600 / o.width)))
        ImageDraw.Draw(o).text((6, 4), name + ': city model | record', font=font(14), fill=(0, 0, 0)); o.save(os.path.join(out, name + '.jpg'), quality=82); print(name, o.size)
