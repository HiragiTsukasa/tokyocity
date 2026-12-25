# usage per hour of all agents and the main session, priced with the public list prices (only a yardstick for the weekly limit)
import json,glob,collections,sys
from datetime import datetime,timezone
P='/root/.claude/projects/-home-user-tokyocity'
PR={'claude-opus-5-6':(4,20,.2,5,8),'claude-fable-5-2':(8,40,.2,10,16)}
seen={}
for f in glob.glob(P+'/**/*.jsonl',recursive=True):
    for l in open(f,encoding='utf-8',errors='replace'):
        if '"usage"' not in l: continue
        try: d=json.loads(l)
        except Exception: continue
        m=d.get('message') or {}
        if d.get('type')!='assistant' or m.get('model') not in PR: continue
        u=m.get('usage') or {}
        cc=u.get('cache_creation') or {}
        w5=cc.get('ephemeral_5m_input_tokens',0); w1=cc.get('ephemeral_1h_input_tokens',0)
        if not cc: w5=u.get('cache_creation_input_tokens',0)
        p=PR[m['model']]
        c=(u.get('input_tokens',0)*p[0]+u.get('output_tokens',0)*p[1]+u.get('cache_read_input_tokens',0)*p[2]+w5*p[3]+w1*p[4])/1e6
        k=m.get('id'); t=datetime.fromisoformat(d['timestamp'].replace('Z','+00:00')).timestamp()
        o=seen.get(k)
        if not o or c>o[1]: seen[k]=(t if not o else o[0],c,m['model'],f.split('/')[-1][:14] if 'subagents' in f else 'main')
W0=datetime(2026,12,22,20,tzinfo=timezone.utc).timestamp()
now=datetime.now(timezone.utc).timestamp()
by=collections.Counter(); mod=collections.Counter(); who=collections.Counter(); tot=0
for t,c,m,a in seen.values():
    if t<W0: continue
    tot+=c; by[int((t-W0)//3600)]+=c; mod[m]+=c
    if now-t<7200: who[a]+=c
print('since the window began: $%.0f'%tot, {k:round(v) for k,v in mod.items()})
hrs=int((now-W0)//3600)
print('per hour:',' '.join('%s:%d'%(datetime.fromtimestamp(W0+h*3600,timezone.utc).strftime('%d/%H'),by[h]) for h in range(max(0,hrs-30),hrs+1)))
last2=sum(who.values()); print('last 2 h: $%.0f = $%.0f per hour'%(last2,last2/2)); 
for a,c in who.most_common(8): print('  ',a,'$%.1f'%c)
if len(sys.argv)>1:
    u=float(sys.argv[1]); per=tot/(u*100); print('1 %% = $%.1f; at this pace %.1f %% per hour; %.1f h left'%(per,last2/2/per,(100-u*100)*per/(last2/2)))
