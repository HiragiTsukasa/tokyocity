# table of the paired harness runs: tab.py
import json,collections,statistics as st
O='/tmp/claude-0/s/543019230490/scratchpad/perfab/out/';R=collections.defaultdict(list)
for v in('pub','now','mine'):
    try:L=open(O+f'cells_{v}.ndjson').readlines()
    except:continue
    for l in L:
        try:d=json.loads(l)
        except:continue
        R[(d['place'],v)].append(d)
f=lambda a:'%g (%g-%g)'%(round(st.median(a),1),min(a),max(a))
for k in sorted(R):
    D=R[k];g=lambda fn:f([fn(d) for d in D if 'mem' in d])
    try:print(k,len(D),'play',g(lambda d:d['play']),'settle',g(lambda d:d.get('settle') or 0),'main',g(lambda d:d['mainPlay']),'| cw',g(lambda d:d['wcpu']['cellworker.js'][1]),'hw',g(lambda d:d['wcpu']['helperworker.js'][1]),'| cwmem',g(lambda d:round(sum(d['mem']['w']['cellworker.js']),1)),'wsum',g(lambda d:d['mem']['wsum']),'err',sum(len(d['err1']) for d in D))
    except Exception as e:print(k,'?',e,[x.get('FAILED') for x in D])
