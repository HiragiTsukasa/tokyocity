import json,glob,sys
tags=sys.argv[1:] or ['base','new1']
D={}
order=[]
for t in tags:
    for f in glob.glob('../out/meas_%s_*.json'%t):
        for r in json.load(open(f)):
            D.setdefault(r['place'],{})[t]=r
            if r['place'] not in order: order.append(r['place'])
cols=('through','closed','railThrough','hang','open','slant','nSlant','drawnNotBlocking','blockingNotDrawn','solidNotBlocking','lineBlocked','liner','extra')
print('%-12s'%'place',' '.join('%-19s'%c for c in cols))
S={t:{c:0 for c in cols} for t in tags}
for p in order:
    d=D[p]
    if any(t not in d for t in tags): print(p,'missing',[t for t in tags if t not in d]); continue
    print('%-12s'%p,' '.join('%-19s'%('→'.join(str(d[t][c]) for t in tags)) for c in cols))
    for t in tags:
        for c in cols: S[t][c]+=d[t][c]
print('%-12s'%'SUM',' '.join('%-19s'%('→'.join(str(S[t][c]) for t in tags)) for c in cols))
print(len(order),'places')
