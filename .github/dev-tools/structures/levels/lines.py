# step 10: one list of all lines (railways, expressways, roads, footways, stairs)  -> work/lines.pkl
import sys; sys.path.insert(0, __file__.rsplit('/', 1)[0])
from common import *
import pickle
t0 = time.time(); on = lambda v: v not in (None, 'no'); W = pickle.load(open(WK + 'net.pkl', 'rb'))['ways']; s = dict(np.load(WK + 'st.npz')); x, z = s['x'], s['z']; CL, FL, wf = s['CL'], s['FL'], s['wflag']; KP = pickle.load(open(WK + 'prof.pkl', 'rb')); Kn = dict(np.load(WK + 'kind.npz')); sc, cf = Kn['sc'], Kn['cf']; G15 = Kn['G15']
KNAME = ['ground', 'viaduct', 'bridge', 'ramp', 'embankment', 'cutting', 'underpass', 'tunnel', 'footbridge', 'deck', 'indoor']; SNAME = ['none', 'measured', 'interpolated', 'model', 'assumed']
def lay(t):
    if 'layer' in t: return max(-9, min(9, intlayer(t['layer'])))
    if on(t.get('tunnel')) and t['tunnel'] not in ('building_passage', 'covered', 'passage', 'avalanche_protector'): return -1
    return 1 if on(t.get('bridge')) else 0
RC = {20: 'trunk', 22: 'primary', 24: 'secondary', 26: 'tertiary', 28: 'minor', 29: 'service', 30: 'track', 31: 'raceway'}
def cls(c, t):   # class and subclass as the map tiles name them
    if c < 40: r = RC.get(c, RC.get(c - 1)) if c in (21, 23, 25, 27) else RC[c]; return r, None
    return 'path', {40: 'footway', 41: 'path', 42: 'pedestrian', 43: 'cycleway', 44: 'corridor', 45: 'bridleway', 46: 'platform', 48: 'steps'}.get(c, 'path')
ow = lambda t: 1 if t.get('oneway') in ('yes', '1', 'true') or t.get('junction') == 'roundabout' else -1 if t.get('oneway') == '-1' else 0
OUT = []; drop = 0
for (w, vs, Y, L, cf_), k in zip(KP['P'], KP['K']):
    t = W[w]['t']; c = int(CL[w])
    if not wf[w]:   # plain ways: only the part that leaves the ground
        m = (np.abs(Y - G15[vs]) > .06) | np.isin(k, (3, 6, 7)); 
        if not m.any(): drop += 1; continue
        q = np.nonzero(m)[0]; a, b = max(0, q[0] - 1), min(len(vs), q[-1] + 2)
        if q[-1] - q[0] < 1 and not np.isin(k[q], (3, 6, 7)).any() and np.abs(Y - G15[vs]).max() < .12: drop += 1; continue
    else: a, b = 0, len(vs)
    v = vs[a:b]; C, Sb = cls(c, t)
    OUT.append(dict(g=3 if c == 48 else 2 if c >= 40 else 1, c=c, cls=C, sub=Sb, id=W[w]['id'], w=w, lay=lay(t), br=1 if FL[w] & 1 else 2 if on(t.get('tunnel')) else 0, ow=ow(t), ramp=int(c in (21, 23, 25, 27)), nm=t.get('name') or t.get('bridge:name'), wf=bool(wf[w]), x=x[v], z=z[v], y=Y[a:b].astype(float), s=(L[a:b] - L[a]).astype(float), k=k[a:b].copy(), sc=sc[v], cf=cf[v], v=v))
print('road and foot lines', len(OUT), 'plain pieces on the ground left out', drop, '%.0f s' % (time.time() - t0), flush=True)
# ---- railways and expressways: one line per way of the map
R = dict(np.load(WK + 'rail.npz')); RW = pickle.load(open(WK + 'rail_ways.pkl', 'rb')); n = len(R['x']); ch = R['ch']; w = R['w']; RT = np.array([0, 0, 4, 5, 1, 7], np.uint8)[R['t']]; rs = np.array([0, 1, 1, 2, 2, 2, 2, 3, 2, 2, 1, 4], np.uint8)[R['q']]; rc = np.array([0, .97, .92, .85, .8, .5, .5, .7, .6, .65, .8, .3], np.float32)[R['q']]
RT[np.isnan(R['y'])] = 7      # no height is known only inside of long tunnels and covered loops (subways, Ohashi junction)
a, b = runs(R['t'] == 4)
for p, q in zip(a, b):   # short structures are bridges
    e = np.r_[p, np.nonzero(np.diff(ch[p:q]))[0] + p + 1, q]
    for u, v in zip(e[:-1], e[1:]):
        if (v - u) * 2 < 150 and not ((u > 0 and ch[u - 1] == ch[u] and R['t'][u - 1] == 5) and False): RT[u:v] = 2
st = np.nonzero(np.r_[True, (ch[1:] != ch[:-1]) | (w[1:] != w[:-1])])[0]; en = np.r_[st[1:], n]; nr = 0; RCODE = {'rail': 0, 'narrow_gauge': 0, 'subway': 1, 'light_rail': 2, 'monorail': 3, 'tram': 4, 'funicular': 5, 'motorway': 10, 'motorway_link': 11}
for p, q in zip(st, en):
    e = q + 1 if q < n and ch[q] == ch[p] else q
    if e - p < 2: continue
    r = RW[w[p]]; t = r['t']; i = np.arange(p, e); c = r['cls']; k = RT[i].copy(); k[-1] = k[-2] if e > q else k[-1]
    OUT.append(dict(g=4 if r['kind'] == 'motorway' else 0, c=RCODE.get(c, 0), cls=c, sub=t.get('service'), id=r['id'], w=int(w[p]), lay=lay(t), br=1 if on(t.get('bridge')) else 2 if on(t.get('tunnel')) else 0, ow=(1 if t.get('oneway') != 'no' else 0) if r['kind'] == 'motorway' else 0, ramp=int(c == 'motorway_link'), nm=t.get('name'), wf=True, x=R['x'][i].astype(float), z=R['z'][i].astype(float), y=R['y'][i].astype(float), s=(R['s'][i] - R['s'][p]).astype(float), k=k, sc=rs[i], cf=rc[i], ch=int(R['c0'][p]), s0=float(R['s'][p]), i=i, l=R['l'][i], r=R['r'][i], wl=R['wl'][i], wr=R['wr'][i], cs=R['cs'][i])); nr += 1
print('rail and expressway lines', nr, '%.0f s' % (time.time() - t0), flush=True)
pickle.dump(OUT, open(WK + 'lines.pkl', 'wb'), 4)
