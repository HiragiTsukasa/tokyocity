# step 3: ground height and scan points (within 2.2 m) of every vertex of the station graph, from all point caches of the preparation.
#   -> work/col.npz  g (ground), gq (2 grid 0.5 m, 1 tiles z15, 0 none), g15 (tiles z15), start, n, tot ; work/col_z.npy (cm above g), col_d.npy (cm / 2), col_c.npy (class)
import sys; sys.path.insert(0, __file__.rsplit('/', 1)[0])
from common import *
import ctypes as C, ground, glob, warnings
warnings.filterwarnings('ignore'); t0 = time.time(); lib = C.CDLL(WK + 'libscan.so'); lib.gather.restype = C.c_int64; P = lambda a: a.ctypes.data_as(C.c_void_p); R, MX_ = 2.2, 90
def points(code):
    """all points the caches hold of a sheet: x, y (m from the south-west corner), z, class"""
    n = sheet_name(code); o = []
    for f in (V + 'data/pts/' + n, V + 'alt/data/pts/' + n, B + 'cor/' + n, B + 'cor2/' + n, B + 'fam/' + n):
        if os.path.exists(f + '.npz'):
            try: p = np.load(f + '.npz')['p']; o.append((p['x'] / 100., p['y'] / 100., p['z'] / 100., p['c'] & 31))
            except Exception as e: print(f, repr(e)[:80])
    f = B + 'pc/' + n + '.npz'
    if os.path.exists(f): z = np.load(f); o.append((z['E'], 300 - z['S'], z['H'], np.full(len(z['E']), 3, np.uint8))); o.append((z['E1'], 300 - z['S1'], z['H1'], np.full(len(z['E1']), 1, np.uint8)))
    for d in ('lasdeck/', 'las/'):
        f = L + 'data/' + d + n + '.npz'
        if os.path.exists(f): p = np.load(f)['p']; o.append((p[:, 0], 300 - p[:, 1], p[:, 2], p[:, 3].astype(np.uint8)))
    for d in ('pts/', 'pts2/'):       # morepoints.py, pathpoints.py
        f = WK + d + n + '.npz'
        if os.path.exists(f): p = np.load(f)['p']; o.append((p[:, 0], 300 - p[:, 1], p[:, 2], p[:, 3].astype(np.uint8)))
    if not o: return None
    return [np.ascontiguousarray(np.concatenate([q[k] for q in o]), np.float32 if k < 3 else np.uint8) for k in range(4)]
if __name__ == '__main__':
    st = np.load(WK + 'st.npz'); x, z = st['x'], st['z']; n = len(x); E, N = w2p(x, z); code = sheet_code(E, N); g = np.full(n, np.nan, np.float32); gq = np.zeros(n, np.uint8); g15 = np.zeros(n, np.float32)
    for a in range(0, n, 200000): g15[a:a + 200000] = ground.z15(x[a:a + 200000], z[a:a + 200000])
    print('z15 heights', '%.0f s' % (time.time() - t0), 'without', int(np.isnan(g15).sum()), flush=True)
    o = np.argsort(code, kind='stable'); u, s = np.unique(code[o], return_index=True); e = np.r_[s[1:], n]; start = np.zeros(n, np.int64); num = np.zeros(n, np.int32); tot = np.zeros(n, np.int32); Zs = []; Ds = []; Cs = []; off = 0; nsh = [0, 0]
    for k, c in enumerate(u):
        i = o[s[k]:e[k]]; E0, N0 = sheet_corner(c); a = ground.grid(c)
        if a is not None: v = ground.med3(a, (300 - (N[i] - N0)) * 2, (E[i] - E0) * 2); ok = np.isfinite(v); g[i[ok]] = v[ok]; gq[i[ok]] = 2; nsh[0] += 1
        m = np.isnan(g[i]); g[i[m]] = g15[i[m]]; gq[i[m & np.isfinite(g15[i])]] = 1
        p = points(c)
        if p is None: continue
        nsh[1] += 1; q = [np.ascontiguousarray(v, np.float32) for v in (E[i] - E0, N[i] - N0, np.nan_to_num(g[i], nan=0.))]; oz = np.zeros(len(i) * MX_, np.int16); od = np.zeros(len(i) * MX_, np.uint8); oc = np.zeros(len(i) * MX_, np.uint8); on = np.zeros(len(i), np.int32); ot = np.zeros(len(i), np.int32)
        w = lib.gather(len(p[0]), P(p[0]), P(p[1]), P(p[2]), P(p[3]), len(i), P(q[0]), P(q[1]), P(q[2]), C.c_float(R), MX_, P(oz), P(od), P(oc), P(on), P(ot), int(c) & 0x7fffffff)
        start[i] = off + np.r_[0, np.cumsum(on)[:-1]]; num[i] = on; tot[i] = ot; Zs.append(oz[:w].copy()); Ds.append(od[:w].copy()); Cs.append(oc[:w].copy()); off += w
        if k % 500 == 0: print(k, 'of', len(u), 'sheets', 'points', off, '%.0f s' % (time.time() - t0), flush=True)
    np.savez(WK + 'col.npz', g=g, gq=gq, g15=g15, start=start, n=num, tot=tot); np.save(WK + 'col_z.npy', np.concatenate(Zs)); np.save(WK + 'col_d.npy', np.concatenate(Ds)); np.save(WK + 'col_c.npy', np.concatenate(Cs))
    print('sheets', len(u), 'with ground grid', nsh[0], 'with points', nsh[1], 'points', off, 'vertices with points', int((num > 0).sum()), 'without ground', int(np.isnan(g).sum()), '%.0f s' % (time.time() - t0))
