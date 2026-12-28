// Are the meshes of the cells the same but for the order of the triangles of 'elevated' within each of its sections?
//   ROOT=<checkout> node meshsame.mjs [places]   → one line per place (compare the lines of two checkouts); checks also that m.parts cover the body, each
//   sphere holds its triangles, and that the roofs at the head lie one behind the other
import crypto from 'crypto';
const H = await import('/home/user/tokyocity/.github/dev-tools/structures/levels/game/h.mjs');
for (const p of process.argv.length > 2 ? process.argv.slice(2) : ['tokyo', 'shibuya', '35.6905,139.6985', '35.8090,139.0960', '35.6984,139.7731', '35.6460,139.6530', '35.7295,139.7109', '35.6980,139.4137']) {
  const { cells } = await H.place(p, 250), h = crypto.createHash('md5'); let bad = 0, parts = 0, tris = 0, roofs = 0;
  for (const c of cells.slice().sort((a, b) => a.x0 - b.x0 || a.z0 - b.z0)) for (const m of c.meshes) {
    const I = m.a.index, P = m.a.position; h.update(m.name);
    for (const k in m.a) if (k !== 'index' && m.a[k].buffer) h.update(Buffer.from(m.a[k].buffer, m.a[k].byteOffset, m.a[k].byteLength));
    const from = m.roofEnd || 0, to = m.near === undefined ? I.length : m.near, body = []; for (let k = from; k < to; k += 3) body.push(I[k] + ',' + I[k + 1] + ',' + I[k + 2]);
    h.update(Array.from(I.subarray(0, from)).join()); h.update(m.name === 'elevated' || m.name === 'roads' ? body.sort().join(';') : body.join(';')); h.update(Array.from(I.subarray(to)).join());
    h.update(JSON.stringify([m.near, m.quads, m.roofEnd, m.roofs])); tris += I.length / 3;
    if (m.roofs) { let at = 0; for (let k = 0; k < m.roofs.length; k += 6) { roofs++; if (m.roofs[k + 2] !== at) bad++; at = m.roofs[k + 3]; } if (at !== m.roofEnd) bad++; }
    if (m.parts) { let at = from; for (let q = 0; q < m.parts.length; q += 11) { const [f, n, x, y, z, r] = m.parts.slice(q, q + 6); parts++; if (f !== at) bad++; at += n; for (let k = f; k < f + n; k++) if (Math.hypot(P[I[k] * 3] - x, P[I[k] * 3 + 1] - y, P[I[k] * 3 + 2] - z) > r + 0.01) bad++; } if (at !== to) bad++; }
  }
  console.log(p, h.digest('hex'), 'tris', tris, parts ? `(parts ${parts}, roofs ${roofs}, wrong ${bad})` : `(roofs ${roofs}, wrong ${bad})`);
}
process.exit(0);
