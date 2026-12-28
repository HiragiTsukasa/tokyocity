# lines.py <n> <part of a file name|-> profiles…: CPU by line (ROOT=checkout)
import json,sys,collections,os
FN=os.environ.get('FN')
n=int(sys.argv[1]);filt=sys.argv[2];C=collections.Counter();fs=sys.argv[3:]
for fn in fs:
    p=json.load(open(fn));tot=sum(p['timeDeltas'])/1000/len(p['samples'])
    for x in p['nodes']:
        u=x['callFrame']['url'].split('/js/')
        if len(u)<2: continue
        if FN and x['callFrame']['functionName']!=FN: continue
        for t in x.get('positionTicks',[]): C[u[1],t['line']]+=t['ticks']*tot/len(fs)
root=fs[0].split('/')[1].split('-')[0]
src={}
for (f,l),v in C.most_common(4000):
    if filt!='-' and filt not in f: continue
    if f not in src: src[f]=open(os.path.join(os.environ.get('ROOT','.'),'js',f)).read().split('\n')
    print('%6.1f %s:%d %s'%(v,f,l,src[f][l-1].strip()[:190]));n-=1
    if not n: break
