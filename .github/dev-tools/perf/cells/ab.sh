# worktree against 246ce21, run by run in turn (so that a busy machine counts for both): ab.sh [n] [places]
cd /tmp/claude-0/s/543019230490/scratchpad/perffix/perf-cells; S=/tmp/claude-0/s/543019230490/scratchpad; rm -f ab.tmp
for i in $(seq ${1:-3}); do for p in ${2:-tokyo shibuya setagaya shinjuku akihabara okutama}; do for r in perfab/pub perfab/now ${NEW:-perffix/perf-cells/t/A}; do echo "$p $r $(ROOT=$S/$r node --expose-gc cells.mjs cpu $p 1 2>&1 | tail -1 | awk '{print $4}')" >> ab.tmp; done; done; done
python3 - <<'P'
import collections,statistics as s
D=collections.defaultdict(lambda:collections.defaultdict(list))
for l in open('ab.tmp'):
    p,r,v=l.split();D[p][r.split("/")[-1]].append(float(v))
T=collections.Counter()
for p in D:
    m={k:s.median(v) for k,v in D[p].items()}
    for k in m:T[k]+=m[k]
    print(p.ljust(10),*[f"{k} {m[k]:.0f} ({min(D[p][k]):.0f}-{max(D[p][k]):.0f})" for k in m],f"| now/pub {m['now']/m['pub']:.2f} new/pub {m['A']/m['pub']:.2f}")
print('sum',dict(T),round(T['now']/T['pub'],2),round(T['A']/T['pub'],2))
P
