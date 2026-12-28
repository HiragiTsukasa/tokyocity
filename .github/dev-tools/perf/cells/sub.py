# time below one function, by self function: sub.py profile function n
import json,sys,os,collections
d=json.load(open(sys.argv[1]));N={n['id']:n for n in d['nodes']};S=collections.Counter()
for s,t in zip(d['samples'],d['timeDeltas']):S[s]+=t
R=collections.Counter()
def go(i):
    c=N[i]['callFrame'];R[os.path.basename(c['url']).split('.')[0]+':'+c['functionName']+':%d'%(c['lineNumber']+1)]+=S[i]
    for k in N[i].get('children',[]):go(k)
def walk(i):
    if N[i]['callFrame']['functionName']==sys.argv[2]:go(i);return
    for k in N[i].get('children',[]):walk(k)
walk(d['nodes'][0]['id']);print(sys.argv[2],round(sum(R.values())/1000),' '.join('%s=%.0f'%(k,v/1000) for k,v in R.most_common(int(sys.argv[3]))))
