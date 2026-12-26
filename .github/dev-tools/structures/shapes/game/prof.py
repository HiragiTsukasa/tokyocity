# python3 -I prof.py <a.cpuprofile> [<b.cpuprofile>] : self time on the main thread by file, and what the upkeep of the real models spends its time in
import json, sys, collections, os
def load(f):
    P = json.load(open(f)); N = {n['id']: n for n in P['nodes']}
    par = {}
    for n in P['nodes']:
        for c in n.get('children', []): par[c] = n['id']
    self_t = collections.Counter()
    for s, d in zip(P['samples'], P['timeDeltas']): self_t[s] += d
    return N, par, self_t
def base(u): return os.path.basename(u.split('?')[0]) or '(native)'
def report(f):
    N, par, st = load(f)
    by = collections.Counter(); fn = collections.Counter()
    for i, t in st.items():
        cf = N[i]['callFrame']; by[base(cf['url'])] += t; fn[(base(cf['url']), cf['functionName'] or '(anon)', cf['lineNumber'] + 1)] += t
    tot = sum(st.values())
    # total under the first frame of plateau.update on the way to the root
    under = collections.Counter(); upd = 0
    for i, t in st.items():
        j = i; chain = []
        while j in par or j == i:
            cf = N[j]['callFrame']; chain.append((base(cf['url']), cf['functionName'] or '(anon)'))
            if j not in par: break
            j = par[j]
        for k, (u, n) in enumerate(chain):
            if u == 'plateau.js' and n == 'update':
                upd += t; child = chain[k - 1] if k else ('plateau.js', 'update (self)'); under[child] += t; break
    return tot, by, fn, upd, under
R = [report(f) for f in sys.argv[1:]]
for f, (tot, by, fn, upd, under) in zip(sys.argv[1:], R):
    print('==', os.path.basename(f), 'total ms', round(tot / 1000), '(idle and program time included)')
    print(' by file:', ', '.join('%s %d' % (k, v / 1000) for k, v in by.most_common(16)))
    print(' mine:', {k: round(by.get(k, 0) / 1000, 1) for k in ('spans.js', 'platforms.js', 'structures.js')})
    print(' plateau.update total ms', round(upd / 1000), '| under it:', ', '.join('%s:%s %d' % (u, n, v / 1000) for (u, n), v in under.most_common(10)))
    print(' top functions:', ', '.join('%s:%s:%d %d' % (u, n, l, v / 1000) for (u, n, l), v in fn.most_common(14)))
