// walls.mjs: real buildings for the tests of js/densemake.js, without a browser. Reads a dump of tiles as the game has built them (a JSON file made in the
// page: tiles[{ key, ox, oz, seat, bld, cut, skirt, meshes[{ map, pos, idx, idxT, bid }] }], arrays as base64) and gives them back as js/plateau.js has
// them right after _build: y above the lowest point of each building. The path of the dump is given by the caller; it is not part of the repository.
//   DENSE_DUMP=<dump.json> node .github/dev-tools/dense/walls.mjs [13113:151]     lists what is in it
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';

const bytes = (s) => { const b = Buffer.from(s, 'base64'); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength); };
/** → Map(key → { key, ox, oz, bld: Float64Array, seat, cut: [numbers of buildings opened by the game], parts: [{ pos, index, bid, skip, photo }] }), parts as collect() takes them */
export function tiles(file = process.env.DENSE_DUMP) {
  if (!file) throw new Error('DENSE_DUMP: the path of the dump is missing');
  const out = new Map();
  for (const t of JSON.parse(fs.readFileSync(file, 'utf8')).tiles) {
    const parts = t.meshes.map((m, k) => {
      const pos = new Float32Array(bytes(m.pos)), bid = new Uint16Array(bytes(m.bid)), skip = t.skirt && t.skirt.k === k ? t.skirt.cap * 6 : 0;
      for (let v = skip; v < bid.length; v++) if (bid[v] < t.seat.length) pos[v * 3 + 1] -= t.seat[bid[v]];
      return { pos, bid, skip, photo: m.map, index: m.idx ? new (m.idxT === 'Uint32Array' ? Uint32Array : Uint16Array)(bytes(m.idx)) : null };
    });
    out.set(t.key, { key: t.key, ox: t.ox, oz: t.oz, bld: Float64Array.from(t.bld), seat: t.seat, cut: t.cut, parts });
  }
  return out;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  for (const t of tiles().values()) if (!process.argv[2] || process.argv[2] === t.key) console.log(t.key, t.bld.length / 12, 'buildings, opened below:', t.cut.join(' ') || '-', t.parts.map((p) => (p.photo ? 'photo ' : 'plain ') + (p.index || p.bid).length / 3).join(', '));
}
