import sys,re,glob
def rd(p):
    R={};b=[]
    for f in sorted(glob.glob(p+'_?.log')):
        for l in open(f):
            if l[0] in 'DH' and ('DIP' in l or 'HUMP' in l): b.append(l.strip())
            elif l.startswith('done ') : R[l.split()[1]]=b;b=[]
    return R
A,B=rd(sys.argv[1]),rd(sys.argv[2]);k=[t for t in B if t in A]
S=lambda L:sum(1 for l in L if ' service ' not in l)
M=lambda L:sum(1 for l in L if re.search('trunk|primary|secondary|tertiary',l))
print(len(k),'tiles; all',sum(len(A[t]) for t in k),sum(len(B[t]) for t in k),'streets',sum(S(A[t]) for t in k),sum(S(B[t]) for t in k),'main',sum(M(A[t]) for t in k),sum(M(B[t]) for t in k))
