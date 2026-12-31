# usage: python3 rows2.py <ref labels,comma> <new labels,comma> <out txt> [title]
import json,statistics as st,sys,os
O='/tmp/claude-0/s/543019230490/scratchpad/perfab/out/'
def load(labels):
    R=[]
    for f in labels.split(','):
        p=O+f+'.ndjson'
        if not os.path.exists(p): continue
        for l in open(p):
            try: d=json.loads(l)
            except Exception: continue
            if d.get('FAILED') not in(None,'STARTONLY'): print('BAD',f,d.get('place'),d.get('q'),str(d.get('FAILED'))[:80]); continue
            if d.get('errs') or d.get('err1'): print('ERR',f,d.get('place'),str(d.get('err1'))[:120])
            R.append(d)
    return R
A,B=load(sys.argv[1]),load(sys.argv[2])
def lmax(w): return w['lt']['max'] if w['lt']['n'] else 50
def per(d): return d['walk']['lt']['n']*60/d['walk']['secs']
M=[('start until walkable','s',1000,lambda d:d['play']),
('start until settled','s',1000,lambda d:d['settle']),
('main thread CPU until walkable (4x)','s',1000,lambda d:d['mainPlay']),
('longest task during the start (4x)','ms',1,lambda d:max(d['ltPlay']['max'],50)),
('tasks over 50 ms during the start','',1,lambda d:d['ltPlay']['n']),
('tasks over 50 ms walkable..settled','',1,lambda d:d['ltSettle']['n']),
('longest task walkable..settled','ms',1,lambda d:max(d['ltSettle']['max'],50)),
('tasks over 50 ms per minute, walk','/min',1,lambda d:per(d)),
('longest task, walk (50 = none)','ms',1,lambda d:lmax(d['walk'])),
('main thread per minute, walk','s',1,lambda d:d['walk']['main']/1000*60/d['walk']['secs']),
('frame time median, walk','ms',1,lambda d:d['drawn']['p50']),
('frame time p95, walk','ms',1,lambda d:d['drawn']['p95']),
('triangles in view','k',1000,lambda d:st.mean(d['view']['tris'])),
('draw calls in view','',1,lambda d:st.mean(d['view']['calls'])),
('memory after arrival','MB',1,lambda d:d['mem']['total']),
('memory after walk','MB',1,lambda d:d['mem2']['total']),
('network, cold start','MB',1,lambda d:sum(v['sent'] for v in d['net'].values())/1048576)]
out=[sys.argv[4] if len(sys.argv)>4 else 'table', 'preset place metric | reference | new | change | runs | spread (reference; new)']
for q in('mid','low'):
    for p in('tokyo','shibuya','shinjuku','akihabara','setagaya','okutama'):
        for name,u,div,f in M:
            v=[]
            for R in(A,B):
                x=[]
                for d in R:
                    if (d['place'],d['q'])==(p,q):
                        try: x.append(f(d)/div)
                        except (KeyError,TypeError,ZeroDivisionError): pass
                v.append(x)
            a,b=v
            if not a or not b: continue
            P,N=st.median(a),st.median(b)
            out.append(f"{q} {p:9s} {name:38s} | {P:8.2f} | {N:8.2f} {u:4s} | {((N-P)/P*100 if P else 0):+6.1f}% | {len(a)}/{len(b)} | {min(a):.4g}-{max(a):.4g}; {min(b):.4g}-{max(b):.4g}")
open(sys.argv[3],'w').write('\n'.join(out)+'\n'); print('\n'.join(out))
