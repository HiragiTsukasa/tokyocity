# how much of an arrival is spent in (or below) modules the published version does not have: need.py
import json,os,collections
S='/tmp/claude-0/s/543019230490/scratchpad/';old=set(os.listdir(S+'perfab/pub/js'))
G=collections.Counter()
for p in 'tokyo shibuya setagaya shinjuku akihabara okutama'.split():
    row=[]
    for tag in('pub','perf-cells'):
        d=json.load(open(f'out/{tag}_{p}.cpuprofile'));N={n['id']:n for n in d['nodes']};s=collections.Counter()
        for a,t in zip(d['samples'],d['timeDeltas']):s[a]+=t/1000
        tot=new=gc=ins=0
        st=[(d['nodes'][0]['id'],None)]
        while st:
            i,mod=st.pop();c=N[i]['callFrame'];f=os.path.basename(c['url']).split('?')[0];v=s[i]
            if c['functionName'] in('(idle)','(program)','post'):v=0
            if c['functionName']=='(garbage collector)':gc+=v
            if mod is None and f.endswith('.js') and f not in old:mod=f
            tot+=v
            if mod:new+=v;G[mod]+=v
            for k in N[i].get('children',[]):st.append((k,mod))
        row+=[round(tot),round(new),round(gc)]
    print(p,'pub total',row[0],'gc',row[2],'| mine total',row[3],'in new modules',row[4],'gc',row[5],'| rest',row[3]-row[4]-row[5],'vs',row[0]-row[2])
print(' '.join('%s=%d'%(k,v) for k,v in G.most_common(30)))
