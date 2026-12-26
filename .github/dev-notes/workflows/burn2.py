# cost of every agent in the last N minutes, at list prices (yardstick for the limits), with cache misses counted
import json,glob,collections,sys,os
from datetime import datetime,timezone
P='/root/.claude/projects/-home-user-tokyocity'
PR={'claude-opus-5-6':(4,20,.2,5,8),'claude-fable-5-2':(8,40,.2,10,16),'claude-sonnet-5-6':(2,10,.1,2.5,4),'claude-haiku-5-5':(.1,.5,.01,.125,.2)}
N=float(sys.argv[1]) if len(sys.argv)>1 else 60
now=datetime.now(timezone.utc).timestamp()
names={}
for f in glob.glob(P+'/**/*.meta.json',recursive=True):
    try: d=json.load(open(f))
    except Exception: continue
    names[os.path.basename(f).replace('.meta.json','')]=(d.get('label') or d.get('description') or d.get('agentType') or '?')
seen={}
for f in glob.glob(P+'/**/*.jsonl',recursive=True):
    if now-os.path.getmtime(f)>N*60+600: continue
    a=os.path.basename(f).replace('.jsonl','') if 'subagents' in f else 'main'
    for l in open(f,encoding='utf-8',errors='replace'):
        if '"usage"' not in l: continue
        try: d=json.loads(l)
        except Exception: continue
        m=d.get('message') or {}
        if d.get('type')!='assistant' or m.get('model') not in PR: continue
        t=datetime.fromisoformat(d['timestamp'].replace('Z','+00:00')).timestamp()
        if now-t>N*60: continue
        u=m.get('usage') or {}
        cc=u.get('cache_creation') or {}
        w5=cc.get('ephemeral_5m_input_tokens',0); w1=cc.get('ephemeral_1h_input_tokens',0)
        if not cc: w5=u.get('cache_creation_input_tokens',0)
        p=PR[m['model']]
        parts=(u.get('input_tokens',0)*p[0]/1e6,u.get('output_tokens',0)*p[1]/1e6,u.get('cache_read_input_tokens',0)*p[2]/1e6,(w5*p[3]+w1*p[4])/1e6)
        c=sum(parts); k=m.get('id'); o=seen.get(k)
        if not o or c>o[0]: seen[k]=(c,parts,m['model'],a,u.get('cache_read_input_tokens',0)+w5+w1+u.get('input_tokens',0),w5+w1)
by=collections.defaultdict(lambda:[0,0,0,0,0,0,'',0,0])
for c,parts,mod,a,ctx,wr in seen.values():
    b=by[a]; b[0]+=c
    for i in range(4): b[1+i]+=parts[i]
    b[5]+=1; b[6]=mod; b[7]=max(b[7],ctx)
    if wr>60000: b[8]+=1
tot=sum(b[0] for b in by.values())
print('last %d min: $%.1f = $%.1f per hour'%(N,tot,tot*60/N))
for a,b in sorted(by.items(),key=lambda x:-x[1][0]):
    print('  %-22s %-6s $%6.1f  (in %.1f out %.1f read %.1f write %.1f)  msgs %3d  ctx max %4dk  big rewrites %d'%(str(names.get(a,a))[:22],b[6].split('-')[1],b[0],b[1],b[2],b[3],b[4],b[5],b[7]//1000,b[8]))
