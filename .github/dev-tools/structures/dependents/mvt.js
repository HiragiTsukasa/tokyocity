const zlib = require('zlib');
exports.layer = (buf, want) => { if (buf[0] === 0x1f && buf[1] === 0x8b) buf = zlib.gunzipSync(buf); let p = 0;
  const vi = () => { let r = 0, s = 1, b; do { b = buf[p++]; r += (b & 127) * s; s *= 128; } while (b & 128); return r; };
  const zz = (n) => (n % 2 ? -(n + 1) / 2 : n / 2), skip = (w) => { if (w === 0) vi(); else if (w === 2) { const l = vi(); p += l; } else if (w === 5) p += 4; else p += 8; };
  const out = [];
  while (p < buf.length) { const t = vi(); if (t !== 26) { skip(t & 7); continue; } const e = vi() + p, L = { name: '', keys: [], vals: [], f: [], ext: 4096 };
    while (p < e) { const t = vi(), k = t >> 3; if (k === 1) { const l = vi(); L.name = buf.toString('utf8', p, p + l); p += l; } else if (k === 3) { const l = vi(); L.keys.push(buf.toString('utf8', p, p + l)); p += l; } else if (k === 5) L.ext = vi();
      else if (k === 4) { const q = vi() + p; let v = null; while (p < q) { const t = vi(), k = t >> 3; if (k === 1) { const l = vi(); v = buf.toString('utf8', p, p + l); p += l; } else if (k === 2) { v = buf.readFloatLE(p); p += 4; } else if (k === 3) { v = buf.readDoubleLE(p); p += 8; } else if (k === 6) v = zz(vi()); else v = vi(); } L.vals.push(v); }
      else if (k === 2) { const q = vi() + p, F = { type: 0, props: null, g: null, tags: [] }; while (p < q) { const t = vi(), k = t >> 3; if (k === 2) { const r = vi() + p; while (p < r) F.tags.push(vi()); } else if (k === 3) F.type = vi(); else if (k === 4) { const r = vi() + p; F.g = []; while (p < r) F.g.push(vi()); } else skip(t & 7); } L.f.push(F); } else skip(t & 7); }
    if (L.name !== want) continue;
    for (const F of L.f) { const pr = {}; for (let i = 0; i < F.tags.length; i += 2) pr[L.keys[F.tags[i]]] = L.vals[F.tags[i + 1]]; const rings = []; let x = 0, y = 0, r = null, i = 0; const g = F.g || [];
      while (i < g.length) { const c = g[i++], id = c & 7, n = c >> 3; if (id === 7) continue; for (let k = 0; k < n; k++) { x += zz(g[i++]); y += zz(g[i++]); if (id === 1) rings.push(r = []); r.push(x / L.ext, y / L.ext); } } out.push({ type: F.type, props: pr, rings }); } }
  return out; };
