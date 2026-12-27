import json,glob
def L(p,k):
    r={}
    for f in glob.glob(p):
        for l in open(f):
            try:d=json.loads(l)
            except:continue
            if d['k']==k and 'at' in d and (k!='B low' or d['low']): r[(round(d['at'][0]/4),round(d['at'][1]/4))]=d
    return r
for k in('F track','B low'):
    a,b=L('j0.ndjson',k),L('k6_*.nd',k); print(k,len(a),len(b))
    near=lambda q,s:any(abs(q[0]-v[0])<=2 and abs(q[1]-v[1])<=2 for v in s)
    for q in b:
        if not near(q,a): print(' new',b[q])
    for q in a:
        if near(q,b):
            v=min((b[w] for w in b if abs(q[0]-w[0])<=2 and abs(q[1]-w[1])<=2),key=lambda d:d['room'])
            if v['room']<a[q]['room']-0.3: print(' less',a[q]['room'],'->',v['room'],v['at'],v['floor'])
