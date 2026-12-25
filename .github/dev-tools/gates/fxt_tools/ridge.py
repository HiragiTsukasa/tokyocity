import json,sys
sys.argv=['x','r3']
exec(open('real.py').read().split("if __name__")[0])
X=json.load(open('../out/ridge_0of2.json'))+json.load(open('../out/ridge_1of2.json'))
import os; PATHS=bool(os.environ.get('PATHS')); S=[]
for e in X:
    if (e['cls'] in('path',)) != PATHS or not e['br']: continue
    r=real(e['x'],e['z'])
    if not r: continue
    e['real']=r[0]; S.append(e)
print('streets below mapped bridges with measured level',len(S))
def feats(e,a=16,b=64):
    g=e['g']; c=len(g)//2
    L=[g[c-k] for k in range(a//8,b//8+1)]; R=[g[c+k] for k in range(a//8,b//8+1)]
    return min(L),min(R)
import collections
def show(nm,f):
    A=[e for e in S if f(e)]
    if not A: print(nm,0); return
    d=sorted(e['real']-e['y'] for e in A); q=lambda p:d[min(len(d)-1,int(p*len(d)))]
    er0=[abs(e['v']-e['real']) for e in A]; 
    raised=[max(e['v'],e['y']+e['room']) for e in A]
    er1=[abs(r-e['real']) for r,e in zip(raised,A)]
    print(nm.ljust(44),str(len(A)).rjust(5),'measured track - street p5/25/50/75/95 %.1f %.1f %.1f %.1f %.1f'%tuple(q(p) for p in(.05,.25,.5,.75,.95)),'| error: at its own level %.2f, raised %.2f'%(sum(er0)/len(A),sum(er1)/len(A)),'better raised',len([1 for a,b in zip(er0,er1) if b<a-0.1]),'worse',len([1 for a,b in zip(er0,er1) if b>a+0.1]))
grade=lambda e:e['v']-e['y']<=1
show('all',lambda e:True); show('apart already',lambda e:not grade(e)); show('at grade',grade)
for a,b in((16,40),(16,64),(24,96)):
  for t in(.5,1,1.5,2,3):
    def ridge(e):
        l,r=feats(e,a,b); return e['y']-max(l,r)>t
    show(f'at grade, ridge > {t} over {a}..{b}',lambda e:grade(e) and ridge(e)); 
  show(f'at grade, no ridge {a}..{b} (1.5)',lambda e:grade(e) and not (e['y']-max(feats(e,a,b))>1.5))
