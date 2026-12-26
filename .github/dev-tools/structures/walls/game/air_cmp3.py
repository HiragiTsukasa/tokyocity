import json
O='/tmp/claude-0/s/543019230490/scratchpad/ws/out/j08_%s.ndjson'
L=lambda t:{(d:=json.loads(l))['place']:d for l in open(O%t)}
A,U,B=L('base'),L('up'),L('new');K=[k for k in A if k in U and k in B];print(len(K),'places: baseline / now without walls / now')
for w,m in(('steps','n'),('gap','m2'),('holes','n'),('holes','m2')):print(w,m,*[round(sum(D[k][w][m] for k in K)) for D in(A,U,B)])
for k in sorted(K,key=lambda k:-B[k]['gap']['m2'])[:14]:print(B[k]['name'],'up',round(U[k]['gap']['m2']),'new',round(B[k]['gap']['m2']),U[k]['gap']['at'][:1],B[k]['gap']['at'][:3])
