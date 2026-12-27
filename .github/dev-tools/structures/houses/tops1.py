# 1 m grids of the tops (cm->dm) of every sheet of the scan: tops/<sheet>.npy int16 [col E][row N from south], -9999 none ; and lows
import sys,os,numpy as np
from concurrent.futures import ProcessPoolExecutor
S='/tmp/claude-0/s/543019230490/scratchpad/st/';O='/tmp/claude-0/s/543019230490/scratchpad/fs/tops/';os.makedirs(O,exist_ok=True)
def corner(s):
    a=ord(s[2])-65;b=ord(s[3])-65;r5,c5,r,c=[int(k) for k in s[4:8]];N1=300000-a*30000-r5*3000-r*300;return -160000+b*40000+c5*4000+c*400,N1-300
def do(n):
    if os.path.exists(O+n+'.npy'):return n
    P=[];e0,n0=corner(n);f=S+'st-viaducts/data/pts/%s.npz'%n
    try:
        if os.path.exists(f):
            p=np.load(f)['p'];P.append(np.c_[p['x']/100.,p['y']/100.,p['z']/100.])
        f=S+'st-bridges/pc/%s.npz'%n
        if os.path.exists(f):
            d=np.load(f)
            for k in('','1'):P.append(np.c_[d['E'+k]+float(d['E0'])-e0,float(d['N0'])-d['S'+k]-n0,d['H'+k]])
        P=np.concatenate(P);i=np.floor(P[:,0]).astype(int);j=np.floor(P[:,1]).astype(int);k=(i>=0)&(i<400)&(j>=0)&(j<300);z=P[k,2];q=i[k]*300+j[k]
        o=np.lexsort((z,q));q=q[o];z=z[o];u,s,c=np.unique(q,return_index=True,return_counts=True)
        G=np.full((2,120000),-9999,'i2');G[0,u]=np.round(z[s+((c-1)*.92).astype(int)]*10);G[1,u]=np.round(z[s+((c-1)*.03).astype(int)]*10);np.save(O+n+'.npy',G.reshape(2,400,300))
    except Exception as e:return n+' ERR '+str(e)[:80]
    return n+' %d'%len(u)
if __name__=='__main__':
    L=sorted({f[:-4] for d in('st-viaducts/data/pts','st-bridges/pc') for f in os.listdir(S+d) if f[2:3]!='s' and len(f)==12})
    with ProcessPoolExecutor(3) as ex:
        for r in ex.map(do,L,chunksize=8):print(r,flush=True)
