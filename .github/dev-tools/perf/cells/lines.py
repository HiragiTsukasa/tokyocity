# hottest lines of all profiles of a tag, with their source: lines.py tag n [file.js]
import json,sys,re,collections,glob
R={'warm-new':'/tmp/claude-0/s/543019230490/scratchpad/wt/perf-cells/js/','perf-cells':'/tmp/claude-0/s/543019230490/scratchpad/wt/perf-cells/js/','now':'/tmp/claude-0/s/543019230490/scratchpad/perfab/now/js/','pub':'/tmp/claude-0/s/543019230490/scratchpad/perfab/pub/js/'}[sys.argv[1]]
L=collections.Counter();S={}
for f in glob.glob(f'out/{sys.argv[1]}_*.cpuprofile'):
    p=json.load(open(f));dt=sum(p['timeDeltas'])/1000/len(p['samples'])
    for n in p['nodes']:
        u=re.sub(r'\?.*','',n['callFrame']['url'].split('/')[-1])
        for t in n.get('positionTicks',[]):L[(u,t['line'])]+=t['ticks']*dt
def src(u,l):
    if u not in S:
        try:S[u]=open(R+u).read().split('\n')
        except Exception:S[u]=[]
    return S[u][l-1].strip()[:int(sys.argv[4]) if len(sys.argv)>4 else 150] if l<=len(S[u]) else ''
k=0
for (u,l),v in L.most_common():
    if len(sys.argv)>3 and sys.argv[3]!='-' and u!=sys.argv[3]:continue
    print(f'{v:.0f} {u}:{l} {src(u,l)}');k+=1
    if k>=int(sys.argv[2]):break
