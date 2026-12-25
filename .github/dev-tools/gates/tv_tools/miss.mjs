// where the ground drawn under a street misses the level that js/streets.js has for it. TWROOT=<checkout> node miss.mjs [names|lat,lon …]; default all 110 tiles; env PART=i/n
import { makeWorld, WT, geo } from '/tmp/claude-0/s/543019230490/scratchpad/tw/tools/wn.mjs';
const { Streets } = await import((process.env.TWROOT || '/home/user/tokyocity') + '/js/streets.js?' + (globalThis.VQ || 'v=5'));
const made = []; const old = Streets.prototype._dives; Streets.prototype._dives = function () { made.push(this); return old.call(this); };
const args = process.argv.slice(2), [pi, pn] = (process.env.PART || '0/1').split('/').map(Number), K = 8, KEYM = 1048576;
const use = args.length ? args : WT.list.map((p) => p.name).filter((_, i) => i % pn === pi), T = { m: 0, h: 0, one: 0, two: 0, tri: 0, cells: 0, ms: 0 }, seen = new Set();
for (const nm of use) {
  const lp = WT.list.find((q) => q.name === nm), p = lp ? [lp.lat, lp.lon] : nm.split(',').map(Number); let M, tl;
  try { M = await makeWorld(); tl = await M.at(p[0], p[1], 1); } catch (e) { console.log(nm, 'ERR', e.message.slice(0, 80)); continue; }
  const id = tl.tx + ',' + tl.ty; if (seen.has(id)) continue; seen.add(id); const W = M.W, rows = [];
  for (let cy = 0; cy < K; cy++) for (let cx = 0; cx < K; cx++) {
    made.length = 0; let c; const t0 = process.hrtime.bigint(); try { c = M.cell(tl.tx * K + cx, tl.ty * K + cy); } catch (e) { console.log(nm, 'cell', e.message.slice(0, 60)); continue; } T.ms += Number(process.hrtime.bigint() - t0) / 1e6; T.cells++; T.tri += c.lat.blocks * 2; const st = made[0]; if (!st) continue;
    for (const w of st.list) { if (w.rd.width < 5 && w.rd.cls !== 'minor') continue; const done = new Set();
      for (let s = 2; s < w.len - 2; s += 4) { const q = st._place(w, s), x = q.x, z = q.z; if (x < c.x0 || x >= c.x1 || z < c.z0 || z >= c.z1) continue; const g = c.lat.heightAt(x, z), y = st.level(w, s), lv = st.levelAt(x, z), e = Math.min(Math.abs(g - y), Math.abs(g - lv)); T.m += 4; if (e > 0.5) T.h += 4; if (e > 1) { T.one += 4; rows.push([e, x, z, w.rd.cls, w.rd.name || '', g, y]); } if (e > 2) T.two += 4; } }
  }
  rows.sort((a, b) => b[0] - a[0]); const out = []; for (const r of rows) if (!out.some((o) => Math.hypot(o[1] - r[1], o[2] - r[2]) < 40)) out.push(r);
  for (const r of out.slice(0, 8)) { const ll = geo.worldToLonLat(r[1], r[2]); console.log(nm, '|', r[0].toFixed(1), 'm |', r[3], r[4], '|', r[1].toFixed(0) + ',' + r[2].toFixed(0), '|', ll.lat.toFixed(5) + ',' + ll.lon.toFixed(5), '| ground', r[5].toFixed(1), 'street', r[6].toFixed(1)); }
}
console.log('TOTAL', JSON.stringify(Object.fromEntries(Object.entries(T).map(([k, v]) => [k, Math.round(v)])))); process.exit(0);
