// one line per map tile and per cell: checksum of all their data. node dump.mjs place|lat,lon …   env ROOT, R
import crypto from 'crypto'; import * as H from '/tmp/claude-0/s/543019230490/scratchpad/sh/tools/h.mjs';
const { packCell } = await import(process.env.ROOT + '/js/cellpack.js?v=5');
const sum = (root) => { const h = crypto.createHash('md5'), seen = new Map(); let n = 0; const w = (v) => {
  if (typeof v === 'number') { h.update(Object.is(v, NaN) ? 'NaN' : String(v)); n++; } else if (typeof v !== 'object' || v === null) { if (typeof v !== 'function') h.update(String(v)); }
  else if (seen.has(v)) h.update('#' + seen.get(v)); else { seen.set(v, seen.size); if (ArrayBuffer.isView(v)) { h.update(Buffer.from(v.buffer, v.byteOffset, v.byteLength)); n += v.length; } else if (Array.isArray(v)) { h.update('['); v.forEach(w); } else for (const k of Object.keys(v)) { if (k === 'buildMs' || k === 'ms' || k === 'struct' || k === 'id' || k === 'serial') continue; h.update(k); w(v[k]); } } }; w(root); return h.digest('hex').slice(0, 12) + ' ' + n; };
const done = new Set();
for (const p of process.argv.slice(2)) { const P = await H.place(p, +(process.env.R || 250));
  for (const [k, d] of H.cache) if (d && !done.has(k)) { done.add(k); console.log('tile', k, sum(d)); }
  for (const c of P.cells) { const k = c.key; let r; try { r = sum(packCell(c)); } catch (e) { r = 'ERR ' + e.message; } console.log('cell', p, k, r); } }
