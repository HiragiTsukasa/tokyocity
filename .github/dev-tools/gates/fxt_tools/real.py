# real.py <tag>: levels of the tracks at the crossings (xing.mjs) against the measured ones (st-viaducts)
import json,glob,sys,math
D='/tmp/claude-0/s/543019230490/scratchpad/st/st-viaducts/tracks/'
G={}
def loadall():
    idx=json.load(open(D+'index.json'))
    for k in idx['tiles']:
        for t in json.load(open(D+k+'.json')):
            if t['k'] not in ('r','s','t','m') and t['k']!='r': pass
            x=z=y=0; P=[]
            for i in range(len(t['x'])):
                x+=t['x'][i]; z+=t['z'][i]; y+=t['y'][i]; P.append((x/10,z/10,y/100,t['t'][i] if i<len(t['t']) else 0))
            for i in range(len(P)-1):
                a,b=P[i],P[i+1]
                L=math.hypot(b[0]-a[0],b[1]-a[1])
                for q in range(int(L//25)+1):
                    f=min(1,q*25/L) if L else 0
                    k2=(int((a[0]+(b[0]-a[0])*f)//50),int((a[1]+(b[1]-a[1])*f)//50)); G.setdefault(k2,[]).append((a,b,t['k'],t.get('n')))
loadall()
def real(x,z,reach=3.0):
    best=reach; r=None; k=(int(x//50),int(z//50))
    for dx in(-1,0,1):
        for dz in(-1,0,1):
            for a,b,kk,n in G.get((k[0]+dx,k[1]+dz),[]):
                if kk not in KINDS: continue
                ex,ez=b[0]-a[0],b[1]-a[1]; l=ex*ex+ez*ez or 1; t=max(0,min(1,((x-a[0])*ex+(z-a[1])*ez)/l)); d=math.hypot(a[0]+ex*t-x,a[1]+ez*t-z)
                if d<best: best=d; r=(a[2]+(b[2]-a[2])*t,a[3],kk,n)
    return r
KINDS=set(kk for v in G.values() for _,_,kk,_ in v); print('kinds',KINDS)
KINDS-={'e','h','x'}
if __name__=='__main__':
    X=[]
    for f in sorted(glob.glob(f'../out/xing_{sys.argv[1]}*.json')): X+=json.load(open(f))
    for e in X: r=real(e['x'],e['z']); e['real']=round(r[0],2) if r else None; e['rt']=r[1] if r else None; e['rk']=r[2] if r else None
    json.dump(X,open(f'../out/xreal_{sys.argv[1]}.json','w'))
    S=[e for e in X if e['cls'] not in('path','service')]
    print('crossings',len(X),'streets',len(S),'with measured level',len([e for e in S if e['real'] is not None]))
    def tab(name,L):
        L=[e for e in L if e['real'] is not None]
        if not L: return print(name,0)
        d=sorted(e['real']-e['way'] for e in L); er=sorted(abs(e['track']-e['real']) for e in L); q=lambda A,p:A[min(len(A)-1,int(p*len(A)))]
        print(name.ljust(46),str(len(L)).rjust(5),' real track - street p10/50/90: %.1f %.1f %.1f'%(q(d,.1),q(d,.5),q(d,.9)),'| error of the drawn level p50/90: %.2f %.2f'%(q(er,.5),q(er,.9)))
    for a,b in [(-99,-1.5),(-1.5,-1),(-1,-.35),(-.35,.35),(.35,1),(1,1.5),(1.5,2.6),(2.6,3.5),(3.5,4.7),(4.7,6),(6,99)]:
        L=[e for e in S if a<=e['d']<b]
        for tb in (True,False):
            for wb in (True,False):
                tab(f'track-street {a}..{b} track bridge {int(tb)} street bridge {int(wb)}',[e for e in L if e['tb']==tb and e['wb']==wb])
