import sys,re,collections
t=collections.Counter()
for f in sys.argv[1:]:
    s=open(f).read(); b=s[s.rindex('\n{'):]
    for k,v in re.findall(r"'?([a-z+ ]+)'?: (\d+)",b): t[k.strip()]+=int(v)
print(dict(t))
