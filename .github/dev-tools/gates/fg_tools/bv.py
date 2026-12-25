# road edges and widths of the survey's vector tile (optimal_bvmap-v1, z16) along a north-south line through a place: python3 -I bv.py file.pbf z x y wx wz0 wz1
import sys, math
f, Z, X, Y, wx, z0, z1 = sys.argv[1], *map(int, sys.argv[2:5]), *map(float, sys.argv[5:8]); b = open(f, 'rb').read()
import gzip
if b[:2] == b'\x1f\x8b': b = gzip.decompress(b)
def vi(b, i):
    r = s = 0
    while True:
        c = b[i]; i += 1; r |= (c & 127) << s; s += 7
        if c < 128: return r, i
def fields(b):
    i = 0
    while i < len(b):
        t, i = vi(b, i); w = t & 7
        if w == 0: v, i = vi(b, i)
        elif w == 2: n, i = vi(b, i); v = b[i:i + n]; i += n
        elif w == 5: v = b[i:i + 4]; i += 4
        else: v = b[i:i + 8]; i += 8
        yield t >> 3, v
def packed(b):
    i = 0; o = []
    while i < len(b): v, i = vi(b, i); o.append(v)
    return o
import struct
def val(b):
    for k, v in fields(b):
        if k == 1: return v.decode('utf8', 'replace')
        if k == 2: return struct.unpack('<f', v)[0]
        if k == 3: return struct.unpack('<d', v)[0]
        if k == 6: return (v >> 1) ^ -(v & 1)
        return v
A, E2 = 6378137.0, 0.00669438002290; la0, lo0 = 35.681236, 139.767125; s0 = math.sin(math.radians(la0)); w0 = math.sqrt(1 - E2 * s0 * s0); MX = A / w0 * math.cos(math.radians(la0)) * math.pi / 180; MZ = A * (1 - E2) / w0 ** 3 * math.pi / 180
def world(px, py, ext):
    n = 2 ** Z; lon = (X + px / ext) / n * 360 - 180; lat = math.degrees(math.atan(math.sinh(math.pi * (1 - 2 * (Y + py / ext) / n)))); return (lon - lo0) * MX, -(lat - la0) * MZ
for k, v in fields(b):
    if k != 3: continue
    name = ''; keys = []; vals = []; feats = []; ext = 4096
    for q, u in fields(v):
        if q == 1: name = u.decode()
        elif q == 2: feats.append(u)
        elif q == 3: keys.append(u.decode())
        elif q == 4: vals.append(val(u))
        elif q == 5: ext = u
    if name not in ('RdEdg', 'RdCL', 'RdCompt', 'RailCL', 'StrctLine', 'TpgphLine'): continue
    print(name, len(feats), 'features; keys', keys)
    for ft in feats:
        tags = []; geo = []
        for q, u in fields(ft):
            if q == 2: tags = packed(u)
            elif q == 4: geo = packed(u)
        i = 0; x = y = 0; last = None
        while i < len(geo):
            c = geo[i] & 7; n = geo[i] >> 3; i += 1
            if c == 7: continue
            for _ in range(n):
                x += (geo[i] >> 1) ^ -(geo[i] & 1); y += (geo[i + 1] >> 1) ^ -(geo[i + 1] & 1); i += 2; p = world(x, y, ext)
                if c == 2 and last and (last[0] - wx) * (p[0] - wx) <= 0 and last[0] != p[0]:
                    zz = last[1] + (p[1] - last[1]) * (wx - last[0]) / (p[0] - last[0])
                    if z0 < zz < z1: print('   crosses at z %.1f' % zz, {keys[tags[j]]: vals[tags[j + 1]] for j in range(0, len(tags), 2) if keys[tags[j]] in ('vt_width', 'vt_rnkwidth', 'vt_rdctg', 'vt_code', 'vt_name', 'vt_lvorder')})
                last = p
