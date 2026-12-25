import json, sys
for f in sys.argv[1:]:
    D = json.load(open(f)); rows = D['rows']; n = len(rows)
    full = [r for r in rows if r['seat'] + r['top'] * 100 < min(r['g']) + 30]
    part = [r for r in rows if r['seat'] + r['top'] * 100 < max(r['g']) + 30 and r not in full]
    deep = [r for r in rows if min(r['g']) - r['seat'] > 200]
    print(f"== {D['place']} n {n}: roof below the lowest ground along its walls (invisible): {len(full)}; roof below the highest ground (covered on one side): {len(part)}; floor more than 2 m under the lowest ground: {len(deep)}")
    for r in full[:5]: print(f"     buried: {r['lat']},{r['lon']} {r['w']}x{r['dp']} h{r['top']} seat {r['seat'] / 100:.2f} ground {min(r['g']) / 100:.2f}..{max(r['g']) / 100:.2f} data {min(r['d']) / 100:.2f}..{max(r['d']) / 100:.2f} base {r['base'] / 100:.2f}")
    for r in part[:5]: print(f"     one side: {r['lat']},{r['lon']} {r['w']}x{r['dp']} h{r['top']} seat {r['seat'] / 100:.2f} ground {min(r['g']) / 100:.2f}..{max(r['g']) / 100:.2f} data {min(r['d']) / 100:.2f}..{max(r['d']) / 100:.2f}")
