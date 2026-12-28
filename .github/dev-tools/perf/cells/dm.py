import re,sys,collections
s=open(sys.argv[1]).read().split('@@MARK')[1].split('@@END')[0]
D=re.findall(r'bailout \(kind: ([\w-]+), reason: ([^)]*\)?)\): begin\. deoptimizing 0x\w+ <JSFunction ([^(]*)\(sfi = (0x\w+)\)>, \S+ <Code (\w+)>, opt id (\d+), bytecode offset (\d+)',s)
O=re.findall(r'completed optimizing 0x\w+ <JSFunction ([^(]*)\(sfi = (0x\w+)\)>',s)
print('deopts',len(D),'optimised',len(O),'distinct functions',len(set(o[1] for o in O)))
C=collections.Counter(d[1][:40] for d in D);print(C.most_common(8))
F=collections.Counter((d[2].strip(),d[3]) for d in D);print(' '.join('%s=%d'%(k[0] or '?'+k[1][-4:],v) for k,v in F.most_common(70)))
