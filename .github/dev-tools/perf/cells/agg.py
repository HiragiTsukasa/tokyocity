# summed over the six places: agg.py tag [n]  self and inclusive ms per function; -c tag func: children (inclusive) of a function
import json,sys,re,collections
PL='tokyo shibuya setagaya shinjuku akihabara okutama'.split();O='/tmp/claude-0/s/543019230490/scratchpad/perffix/perf-cells/out/'
lab=lambda n:(re.sub(r'\?.*','',n['callFrame']['url'].split('/')[-1]).replace('.js','') or '')+':'+n['callFrame']['functionName']+':'+str(n['callFrame']['lineNumber']+1)
def go(tag,child=None):
    S=collections.Counter();I=collections.Counter();F=collections.Counter();C=collections.Counter()
    for p in PL:
        try:P=json.load(open(O+tag+'_'+p+'.cpuprofile'))
        except: continue
        N={n['id']:n for n in P['nodes']};par={c:n['id'] for n in P['nodes'] for c in n.get('children',[])};T=collections.Counter()
        for i,d in zip(P['samples'],P['timeDeltas']):T[i]+=d/1000
        for i,ms in T.items():
            l=lab(N[i]);S[l]+=ms;F[l.split(':')[0] or l]+=ms;q=i;seen=set();path=[]
            while q is not None:
                k=lab(N[q]);path.append(k)
                if k not in seen:seen.add(k);I[k]+=ms
                q=par.get(q)
            if child:
                for j,k in enumerate(path):
                    if child in k:C[path[j-1] if j else 'SELF']+=ms;break
    return S,I,F,C
if sys.argv[1]=='-u':
    tag,fn,dep=sys.argv[2],sys.argv[3],int(sys.argv[4]);C=collections.Counter()
    for p in PL:
        P=json.load(open(O+tag+'_'+p+'.cpuprofile'));N={n['id']:n for n in P['nodes']};par={c:n['id'] for n in P['nodes'] for c in n.get('children',[])};T=collections.Counter()
        for i,d in zip(P['samples'],P['timeDeltas']):T[i]+=d/1000
        for i,ms in T.items():
            q=i;path=[]
            while q is not None:path.append(lab(N[q]));q=par.get(q)
            js=[j for j,k in enumerate(path) if fn in k]
            if js:C[' < '.join(path[js[-1]+1:js[-1]+1+dep])]+=ms
    print(fn,round(sum(C.values())),[(k,round(v)) for k,v in C.most_common(14)])
elif sys.argv[1]=='-c':
    C=go(sys.argv[2],sys.argv[3])[3];print(round(sum(C.values())),[(k,round(v)) for k,v in C.most_common(30)])
else:
    S,I,F,_=go(sys.argv[1]);n=int(sys.argv[2]) if len(sys.argv)>2 else 60
    print('FILE',round(sum(F.values())),' '.join(f'{k}={v:.0f}' for k,v in F.most_common(40)));print('SELF',' '.join(f'{k}={v:.0f}' for k,v in S.most_common(n)));print('INC',' '.join(f'{k}={v:.0f}' for k,v in I.most_common(n+30)))
