# step 8: ground beside the ways (for embankments, cuttings and abutments)  -> work/side.npz  tx tz (direction), hw (assumed half width), g (nv x 4: left near, left far, right near, right far: ground 2.5 m and 5.5 m outside the edge; NaN = none)
import sys; sys.path.insert(0, __file__.rsplit('/', 1)[0])
from common import *
import ground
t0 = time.time(); s = dict(np.load(WK + 'st.npz')); x, z = s['x'], s['z']; ea, eb, ew = s['ea'], s['eb'], s['ew']; CL = s['CL']; nv = len(x)
HW = {20: 8, 21: 3.5, 22: 7, 23: 3.5, 24: 6, 25: 3.5, 26: 4.5, 27: 3, 28: 2.8, 29: 2.2, 30: 1.8, 31: 3.5, 48: 1.2}; h_ = np.array([HW.get(int(c), 1.5) for c in range(60)]); hw = np.zeros(nv); np.maximum.at(hw, ea, h_[CL[ew]]); np.maximum.at(hw, eb, h_[CL[ew]])
dx, dz = x[eb] - x[ea], z[eb] - z[ea]; l = np.maximum(np.hypot(dx, dz), 1e-6); dx /= l; dz /= l; tx = np.zeros(nv); tz = np.zeros(nv); tx[eb] = dx; tz[eb] = dz; k = np.zeros(nv, bool)   # mean direction of the edges of the widest class
w_ = h_[CL[ew]]; tx[:] = 0; tz[:] = 0; m = w_ >= hw[ea] - 1e-6; np.add.at(tx, ea[m], dx[m]); np.add.at(tz, ea[m], dz[m]); m = w_ >= hw[eb] - 1e-6; np.add.at(tx, eb[m], dx[m]); np.add.at(tz, eb[m], dz[m]); l = np.hypot(tx, tz); q = l < .3; tx[ea[q[ea]]] = dx[q[ea]]; tz[ea[q[ea]]] = dz[q[ea]]; l = np.maximum(np.hypot(tx, tz), 1e-6); tx /= l; tz /= l
nx, nz = tz, -tx      # left of the direction seen from above (x east, z south)
G = np.full((nv, 4), np.nan, np.float32); X = np.concatenate([x + nx * (hw + 2.5), x + nx * (hw + 5.5), x - nx * (hw + 2.5), x - nx * (hw + 5.5)]); Z = np.concatenate([z + nz * (hw + 2.5), z + nz * (hw + 5.5), z - nz * (hw + 2.5), z - nz * (hw + 5.5)]); E, N = w2p(X, Z); co = sheet_code(E, N); o = np.argsort(co, kind='stable'); cs = co[o]; b = np.r_[np.nonzero(np.r_[True, cs[1:] != cs[:-1]])[0], len(cs)]; out = np.full(len(X), np.nan, np.float32); ng = 0
for i in range(len(b) - 1):
    j = o[b[i]:b[i + 1]]; a = ground.grid(int(cs[b[i]]))
    if a is None: continue
    ng += 1; E0, N0 = sheet_corner(int(cs[b[i]])); out[j] = ground.med3(a, (N0 + 300 - N[j]) * 2, (E[j] - E0) * 2)
    if i % 1000 == 0: print(i, len(b), '%.0f s' % (time.time() - t0), flush=True)
m = np.isnan(out); v = ground.z15(X[m], Z[m]); out[m] = v; G = np.column_stack([out[k * nv:(k + 1) * nv] for k in range(4)]); np.savez(WK + 'side.npz', tx=tx.astype(np.float32), tz=tz.astype(np.float32), hw=hw.astype(np.float32), g=G, fine=(~m).reshape(4, nv).T); print('sheets with a grid', ng, 'places from the grid %.3f' % (~m).mean(), 'without ground', int(np.isnan(out).sum()), '%.0f s' % (time.time() - t0))
