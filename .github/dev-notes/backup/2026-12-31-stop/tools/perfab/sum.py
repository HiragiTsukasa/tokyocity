import json,glob,statistics as s,sys
R={}
for v in ['pub','A','B']:
    try: L=open('/tmp/claude-0/s/543019230490/scratchpad/perfab/out/tiles_x%s.ndjson'%v)
    except: continue
    for l in L:
        d=json.loads(l)
        if 'first' not in d: print('BAD',l[:200]);continue
        t=sum(x[2] for x in d['wl'] if 'tileworker' in x[0]); g=sum(x[1] for x in d['gone'])
        R.setdefault((d['place'],v),[]).append((d['first'],d['play'],t,g,t+g,len(d.get('errs') or d.get('errors') or [])))
f=lambda a:'%d (%d-%d)'%(s.median(a),min(a),max(a))
for k in sorted(R):
    r=list(zip(*R[k]));print(k,len(r[0]),'first',f(r[0]),'play',f(r[1]),'tile',f(r[2]),'spare',f(r[3]),'sum',f(r[4]),'err',sum(r[5]))
