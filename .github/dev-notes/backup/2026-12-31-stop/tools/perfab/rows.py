import json,statistics as st
R=[];
for f in('main','main2'):
    for l in open(f'/tmp/claude-0/s/543019230490/scratchpad/perfab/out/{f}.ndjson'):
        d=json.loads(l)
        if d.get('FAILED') not in(None,'STARTONLY'): print('BAD',d['ver'],d['place'],d['q'],d['FAILED']); continue
        if d.get('errs') or d.get('err1'): print('ERR',d['ver'],d['place'],d['err1'])
        R.append(d)
def lmax(w): return w['lt']['max'] if w['lt']['n'] else 50
def per(d): return d['walk']['lt']['n']*60/d['walk']['secs']
M=[('start until walkable','s',1000,lambda d:d['play'],lambda p,n:n-p<=max(.15*p,1.0)),
('start until settled','s',1000,lambda d:d['settle'],lambda p,n:n-p<=max(.15*p,1.0)),
('last cell of the range on screen','s',1000,lambda d:d['cellsT'],lambda p,n:n-p<=max(.15*p,1.0)),
('main thread CPU during the start (4x)','s',1000,lambda d:d['mainPlay'],lambda p,n:n<=1.2*p),
('longest task during the start (4x)','ms',1,lambda d:max(d['ltPlay']['max'],50),None),
('tile worker CPU for the arrival','ms',1,lambda d:d['wcpu']['tileworker.js'][1],None),
('cell worker CPU for the arrival','ms',1,lambda d:d['wcpu']['cellworker.js'][1],None),
('tasks over 50 ms per minute, walk (GPU wait removed)','per min',1,lambda d:per(d),lambda p,n:n-p<=max(.2*p,2)),
('longest task, walk (GPU wait removed; 50 = none over 50)','ms',1,lambda d:lmax(d['walk']),lambda p,n:n-p<=max(.2*p,30)),
('main thread total, walk (GPU wait removed), per minute','s',1,lambda d:d['walk']['main']/1000*60/d['walk']['secs'],None),
('frame time median, walk (drawn)','ms',1,lambda d:d['drawn']['p50'],lambda p,n:n<=1.2*p+.05),
('frame time mean, walk (drawn)','ms',1,lambda d:d['drawn']['mean'],None),
('frame time p95, walk (drawn)','ms',1,lambda d:d['drawn']['p95'],lambda p,n:n<=1.2*p+.05),
('triangles in view (4 directions)','k',1000,lambda d:st.mean(d['view']['tris']),None),
('draw calls in view','',1,lambda d:st.mean(d['view']['calls']),None),
('memory after arrival (page+workers+geometry)','MB',1,lambda d:d['mem']['total'],lambda p,n:n<=1.15*p),
('memory after walk (page+workers+geometry)','MB',1,lambda d:d['mem2']['total'],lambda p,n:n<=1.15*p),
('texture memory after arrival (not in the bar)','MB',1,lambda d:d['mem']['gpuTexMB'],None),
('network, cold start, all bytes','MB',1,lambda d:sum(v['sent'] for v in d['net'].values())/1048576,lambda p,n:n-p<=1.0),
('requests, cold start','',1,lambda d:sum(v['req'] for v in d['net'].values()),None)]
T=[]
for q in('mid','low'):
    for p in('tokyo','shibuya','setagaya','shinjuku','akihabara','okutama'):
        for name,u,div,f,bar in M:
            v={}
            for w in('pub','now'):
                x=[]
                for d in R:
                    if (d['place'],d['q'],d['ver'])==(p,q,w):
                        try: x.append(f(d)/div)
                        except (KeyError,TypeError): pass
                v[w]=x
            a,b=v['pub'],v['now']
            if not a or not b: continue
            P,N=st.median(a),st.median(b); T.append(dict(metric=name,place=p,preset=q,published=round(P,2),now=round(N,2),unit=u,change_pct=round((N-P)/P*100,1) if P else 0,runs=min(len(a),len(b)),spread=f"pub {min(a):.4g}-{max(a):.4g}; now {min(b):.4g}-{max(b):.4g}",within_bar=bool(bar(P,N)) if bar else None))
json.dump(T,open('/tmp/claude-0/s/543019230490/scratchpad/perfab/out/table.json','w'),ensure_ascii=False)
for t in T: print(t['preset'],t['place'],t['metric'][:46].ljust(46),t['published'],t['now'],t['unit'],f"{t['change_pct']:+}%",'n',t['runs'],t['spread'],{True:'ok',False:'OUT',None:'-'}[t['within_bar']])
