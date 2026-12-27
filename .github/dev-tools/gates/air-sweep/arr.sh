# arr.sh <absolute path of a snapshot>: what the models are when one arrives directly, and from four sides
cd "$(dirname "$(readlink -f "$0")")"; export ROOT=$1; N=$(basename "$1"); . ./env.sh; rm -f res/arr_$N.*
for i in 0 1 2 3; do ( node ev.js pts_arr.json ${i}_0 kinds.js > res/arr_$N.$i.d; ) 
 node ev.js pts_arr.json ${i}_1,${i}_0,${i}_3,${i}_0,${i}_2,${i}_0 kinds.js > res/arr_$N.$i.s; done
python3 - $N <<'P'
import sys
for i in range(4):
    R=[]
    for s in 'ds':
        for l in open('res/arr_%s.%d.%s'%(sys.argv[1],i,s)):
            if l.startswith('%d_0 '%i): R.append(dict(q.rsplit(':',1) for q in l.split()[1:]))
    a=R[0]; print(i,len(a),[len(b) for b in R[1:]],[sum(1 for k in set(a)|set(b) if k in a and k in b and a.get(k)!=b.get(k)) for b in R[1:]], [ (k,a.get(k),R[1].get(k)) for k in a if k in R[1] and a.get(k)!=R[1].get(k)][:8])
P
