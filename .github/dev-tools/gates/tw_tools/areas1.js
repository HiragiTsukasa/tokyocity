const w = require('./w.js').load(), WT = require('./watertiles.js');
const KN = 15; const st = {};
const inR = (r, x, z) => { let c = false; for (let i = 0, n = r.length >> 1, j = n - 1; i < n; j = i++) { if ((r[i*2+1] > z) !== (r[j*2+1] > z) && x < (r[j*2]-r[i*2])*(z-r[i*2+1])/(r[j*2+1]-r[i*2+1])+r[i*2]) c = !c; } return c; };
let tot = 0;
for (const p of WT.list) {
  const d = w.tile(p.tx, p.ty), g = d.dbg;
  for (let ci = 0; ci < 64; ci++) { const o = d.idx[(ci * KN + 7) * 2], n = d.idx[(ci * KN + 7) * 2 + 1];
    for (let i = o; i < o + n; i += 6) { tot++; const a = d.nums, fl = a[i + 3], kind = d.strs[a[i + 2]]; if (!fl) { st[kind + ' 0'] = (st[kind + ' 0'] || 0) + 1; continue; }
      if (fl > 1) { st[kind + ' deck'] = (st[kind + ' deck'] || 0) + 1; continue; }
      const r = d.coords.subarray(a[i], a[i] + a[i + 1] * 2); let x0=1e9,z0=1e9,x1=-1e9,z1=-1e9; for (let k = 0; k < r.length; k += 2) { x0=Math.min(x0,r[k]);x1=Math.max(x1,r[k]);z0=Math.min(z0,r[k+1]);z1=Math.max(z1,r[k+1]); }
      let wet = 0, all = 0; const s = Math.max(0.5, Math.sqrt((x1-x0)*(z1-z0))/40); for (let x = x0; x < x1; x += s) for (let z = z0; z < z1; z += s) if (inR(r, x, z)) { all++; if (g.waterAt(x, z) >= 0) wet++; }
      const f = wet / Math.max(1, all), b = f < 0.05 ? '<5%' : f < 0.3 ? '<30%' : f < 0.8 ? '<80%' : '>80%'; const k = kind + ' 1 ' + b; st[k] = (st[k] || 0) + 1;
      if (kind !== 'pier' && f > 0.05 && wet * s * s > 40) console.log(p.name, kind, 'wet', (wet * s * s).toFixed(0), 'of', (all * s * s).toFixed(0), 'contact', a[i + 4].toFixed(0), a[i + 5].toFixed(0)); } }
}
console.log(tot, st);
