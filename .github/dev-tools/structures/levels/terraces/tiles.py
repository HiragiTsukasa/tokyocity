import sys,glob,os,math
s=open('/tmp/claude-0/s/543019230490/scratchpad/c-rf/acc.py').read().split("tot={}")[0]
exec(compile(s,'t','exec'))
I=Transformer.from_crs(6677,4326,always_xy=True);T_={}
for n in sorted({os.path.basename(f)[:-4] for f in glob.glob(S+'st-viaducts/data/pts/*.npz')+glob.glob(S+'st-bridges/pc/*.npz')}):
    try:e,m=corner(n)
    except Exception as x:print(n,x,file=sys.stderr);continue
    for a in(5,395):
        for b in(5,295):
            lo,la=I.transform(e+a,m+b);k='%d_%d'%((lo+180)/360*2**14,(1-math.asinh(math.tan(math.radians(la)))/math.pi)/2*2**14);T_[k]=T_.get(k,0)+1
print('\n'.join(sorted(T_)))
