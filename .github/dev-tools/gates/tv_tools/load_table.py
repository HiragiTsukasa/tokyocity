import json,glob,os,sys
G='/tmp/claude-0/s/543019230490/scratchpad/gate/out/'
order=['tokyo','shibuya','ochanomizu','setagaya','hachioji','okutama']; prof=['low_m','mid_m','high_m','mid_lite','low_d','mid_d','high_d']
print('place | profile | calls | triangles | PLATEAU tiles | texture MB | heap MB | wire MB | plateau | map | dem | site')
for p in order:
    for q in prof:
        f=G+f'tv_{p}_{q}.json'
        if not os.path.exists(f): continue
        d=json.load(open(f)); h=d['net'].get('hosts',{}) if isinstance(d.get('net'),dict) else {}
        st=d['stat']
        def mb(*keys):
            s=0
            for k,v in h.items():
                if any(x in k for x in keys):
                    s+= v if isinstance(v,(int,float)) else (v.get('mb') or v.get('wireMB') or v.get('MB') or 0)
            return round(s,2)
        print(p,q,d.get('maxCalls'),d.get('maxTris'),st['pl']['shown'],st['pl']['texMB'],st.get('heapMB'),d['net'].get('totalWireMB'),mb('plateau'),mb('openfreemap'),mb('gsi'),round(d['local'].get('wireMB',0) if isinstance(d.get('local'),dict) else 0,2),sep=' | ')
