import json, sys
def q(v, f):
    s = sorted(v); i = (len(s) - 1) * f; a = int(i); return s[a] + (s[min(len(s) - 1, a + 1)] - s[a]) * (i - a)
for f in sys.argv[1:]:
    D = json.load(open(f)); rows = D['rows']
    out = []
    for r in rows:
        b = r['base']; x = [(g - max(d, b)) / 100 for g, d in zip(r['g'], r['d'])]
        idx = [i for i, s in enumerate(r['fs']) if s <= 30]
        if len(idx) < 2: continue
        xf = [x[i] for i in idx]
        m = q(xf, .5)
        if abs(m) > 0.6: out.append((m, r['lat'], r['lon'], r['w'], r['dp'], r['top'], len(idx) / len(x), q(xf, .25), q(xf, .75), q(x, .25), q(x, .5), q(x, .75), min(r['fr']) / 10))
    print('==', D['place'], len(out), 'buildings whose street front is off by more than 0.6 m')
    for o in sorted(out, key=lambda o: -abs(o[0]))[:14]:
        print(f"   {o[1]},{o[2]}  {o[3]}x{o[4]} h{o[5]}  front share {o[6] * 100:3.0f} %  front x q25 {o[7]:+.2f} med {o[0]:+.2f} q75 {o[8]:+.2f} | all x q25 {o[9]:+.2f} med {o[10]:+.2f} q75 {o[11]:+.2f} | nearest track {o[12]:.0f} m")
