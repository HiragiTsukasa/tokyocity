# step 2b: which scan sheets hold the most raised ways (marked bridge or with a layer) that no scan points are known for  -> work/want.json, list of [sheet, metres without points], longest first
import sys; sys.path.insert(0, __file__.rsplit('/', 1)[0])
from common import *
import wards, glob
s = np.load(WK + 'st.npz'); c = np.load(WK + 'col.npz'); K = np.load(WK + 'lev.npz')['K']; x, z = s['x'], s['z']; ew, ea, eb, ed = s['ew'], s['ea'], s['eb'], s['ed']; pn = c['n']; wf = s['wflag']; cl = s['CL'][ew]
E, N = w2p(x, z); code = sheet_code(E, N); iw = wards.inside(x, z); up = wf[ew] & np.isin(K[ea], (1, 4)) & np.isin(K[eb], (1, 4)) & iw[ea]; em = up & (pn[ea] < 3) & (pn[eb] < 3)
print('raised ways without points: %.1f km' % (ed[em].sum() / 1000))
for nm, m in (('road', cl < 40), ('foot', (cl >= 40) & (cl != 48)), ('steps', cl == 48)): print(nm, '%.1f km of %.1f' % (ed[em & m].sum() / 1000, ed[up & m].sum() / 1000))
u, i = np.unique(code[ea[em]], return_inverse=True); q = np.bincount(i, ed[em]); o = np.argsort(-q); have = {f.split('/')[-1][:-4] for f in glob.glob(WK + 'pts/*.npz')}; J = json.load(open(L + 'data/sheets_grd50.json')); al = set(sum(J.values(), []))
names = [sheet_name(int(u[k])) for k in o]; out = [(n, float(q[k])) for n, k in zip(names, o) if n in al and n not in have]; json.dump(out, open(WK + 'want.json', 'w')); cu = np.cumsum([m for _, m in out]) / 1000
for n in (25, 50, 100, 200, 400, 800, len(out)):
    if n <= len(out): print(n, 'sheets: %.1f km, the last one %.0f m' % (cu[n - 1], out[n - 1][1]))
