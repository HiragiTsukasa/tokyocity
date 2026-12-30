// units.mjs: the rooms one can walk into, as they go into the pack. Input: units-shibuya.json (one line per room: whose front, what trade, which door, from
// where that is known). The baker calls apply() for each building; called by hand it checks the table against its sources and writes a list.
//   DENSE_DUMP=<dump.json> DENSE_SHEETS=<folder> DENSE_INVENTORY=<inventory.json> node .github/dev-tools/dense/units.mjs [--out units.json] [--ground]
// --ground measures the ground in the dump again and writes it into units-shibuya.json (g of the doors, ground).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { tiles } from './walls.mjs';

const here = path.dirname(fileURLToPath(import.meta.url)), FILE = path.join(here, 'units-shibuya.json');
export const load = (file = FILE) => JSON.parse(fs.readFileSync(file, 'utf8'));
export const KINDS = ['drugstore', 'books', 'cafe', 'restaurant', 'cosmetics', 'fruit', 'fashion', 'cake', 'toys', 'lobby', 'event', 'department'];
const WALL = 0.3, PARTY = 0.1;                            // m: thickness of an outer wall, half of a wall between two tenants
const ROOM = { drugstore: 3, books: 4, cafe: 2, restaurant: 2, cosmetics: 1, fruit: 1, fashion: 5, cake: 2, toys: 5, lobby: 7, event: 4, department: 1 };      // the calculated room behind the glass while the real one is shut (js/densemat.js: ROOM)
const DOORS = ['open', 'glass_auto', 'glass_swing'], r2 = (v) => Math.round(v * 100) / 100, r4 = (v) => Math.round(v * 1e4) / 1e4;

// ---- where a face stands (from `at` of its building)
export function line(b, f) {
  const F = b.faces[f]; if (!F) throw new Error(`${b.id}: there is no face ${f}`);
  const [p, q] = [F.path[0], F.path[F.path.length - 1]], l = Math.hypot(q[0] - p[0], q[1] - p[1]), d = [(q[0] - p[0]) / l, (q[1] - p[1]) / l], n = [-d[1], d[0]];
  return { l, d, n, at: (u, o = 0) => [p[0] + d[0] * u + n[0] * o, p[1] + d[1] * u + n[1] * o] };
}
/** The polygon of a unit: what the lines of its `cut` leave of the plane.
 *  ["face", f] 0.3 m inside of a face · ["party", f, x, side] at right angles to face f at x, side 1: what is right of it · ["back", f, depth] · ["between", [f, x], [g, y], side] along the line through two points of faces */
export function polygon(b, cut) {
  const [x0, z0, x1, z1] = [b.box[0] - b.at[0] - 9, b.box[1] - b.at[1] - 9, b.box[2] - b.at[0] + 9, b.box[3] - b.at[1] + 9];
  let P = [[x0, z0], [x1, z0], [x1, z1], [x0, z1]];
  const keep = (q, m) => { const o = [], s = (p) => (p[0] - q[0]) * m[0] + (p[1] - q[1]) * m[1]; P.forEach((a, i) => { const c = P[(i + 1) % P.length], x = s(a), y = s(c); if (x >= 0) o.push(a); if ((x < 0) !== (y < 0)) o.push([a[0] + (c[0] - a[0]) * x / (x - y), a[1] + (c[1] - a[1]) * x / (x - y)]); }); P = o; };
  for (const c of cut) {
    if (c[0] === 'between') {
      const p = line(b, c[1][0]).at(c[1][1]), q = line(b, c[2][0]).at(c[2][1]), l = Math.hypot(q[0] - p[0], q[1] - p[1]), m = [(q[1] - p[1]) / l * c[3], -(q[0] - p[0]) / l * c[3]];
      keep([p[0] + m[0] * PARTY, p[1] + m[1] * PARTY], m); continue;
    }
    const s = line(b, c[1]);
    if (c[0] === 'face') keep(s.at(0, -WALL), [-s.n[0], -s.n[1]]);
    else if (c[0] === 'party') keep(s.at(c[2] + c[3] * PARTY), [s.d[0] * c[3], s.d[1] * c[3]]);
    else if (c[0] === 'back') keep(s.at(0, -c[2]), s.n);
    else throw new Error(`${b.id}: "${c[0]}" is not a way to cut`);
  }
  // corners closer than 5 cm are one
  P = P.map((p) => p.map(r2)).filter((p, i, A) => { const q = A[(i + 1) % A.length]; return Math.hypot(p[0] - q[0], p[1] - q[1]) > 0.05; });
  const e = line(b, cut[0][1]), first = P.findIndex((p, i) => { const q = P[(i + 1) % P.length], l = Math.hypot(q[0] - p[0], q[1] - p[1]); return ((q[0] - p[0]) * e.d[0] + (q[1] - p[1]) * e.d[1]) / l < -0.99; });
  return first > 0 ? [...P.slice(first), ...P.slice(0, first)] : P;
}

// ---- into the pack
// a shop front nobody can walk through must not look open for business: the calculated room behind its glass is the dark, empty one, whatever its trade was
const CLOSED = 9;
const close = (b) => { for (const F of b.faces || []) for (const z of F.zones || []) if (z.k === 'shop' && z.u == null && z.v[0] < 1.5 && z.win != null) { z.room = CLOSED; } return b; };
const number = (id) => id.replace(/^.*-/, '');
/** Makes the rooms of one baked building: writes b.units, `u` of the zones, the doors. wins = the list of windows of the pack (new ones are added). Throws with building and face. → b */
export function apply(b, table, wins) {
  const mine = table.units.filter((u) => u.id.startsWith(number(b.id) + '-') && !u.later), shut = (table.shut || []).filter((s) => s.id === number(b.id));
  if ((table.trees || {})[number(b.id)]) b.trees = table.trees[number(b.id)];      // (m: so near to it js/props.js leaves the trees: the photographs show some)
  if (b.skip || (!mine.length && !shut.length && !(table.glaze || []).some((s) => s.id === number(b.id)))) return close(b);
  let where = b.id; const stop = (t) => { throw new Error(`${where}: ${t}`); };
  if (b.units) stop('has rooms already');
  if (!wins) stop('the list of windows of the pack is missing');
  const lengthOf = (f) => line(b, f).l, foot = (F, x, l) => F.foot[0] + (F.foot[1] - F.foot[0]) * Math.min(1, Math.max(0, x / l));
  const once = (w) => { const k = JSON.stringify(w), i = wins.findIndex((q) => JSON.stringify(q) === k); return i >= 0 ? i : wins.push(w) - 1; };
  for (const s of shut) { where = `${b.id} F${s.f}`; const d = (b.faces[s.f].doors || []).find((q) => Math.abs(q.x - s.x) < 0.6 && q.k === s.was); if (!d) stop(`no door of kind ${s.was} at ${s.x}`); d.k = s.k; if (s.n) d.n = s.n; }
  // an open porch nobody can walk into: a glass front with a shut door
  for (const s of (table.glaze || []).filter((q) => q.id === number(b.id))) {
    where = `${b.id} F${s.f}`; const F = b.faces[s.f], z = F.zones.find((q) => q.k === 'open' && q.v[0] < 1.5 && q.x[0] < s.x && q.x[1] > s.x), g = b.faces.flatMap((q) => q.zones).find((q) => q.k === 'shop' && q.win != null && q.v[0] < 1.5); if (!z || !g) stop(`no open porch at ${s.x}`);
    z.k = 'shop'; z.win = g.win; z.cols = Math.max(1, Math.round((z.x[1] - z.x[0]) / 1.5)); z.rows = 1; z.room = s.room; delete z.deep;
    F.doors = [...(F.doors || []), { ...s.door, k: 'glass_swing', n: 2, s: 'r' }].sort((p, q) => p.x - q.x);
  }
  // one zone = one tenant: cut at the given places
  for (const s of (table.split || []).filter((q) => q.id === number(b.id))) {
    where = `${b.id} F${s.f}`; const Z = b.faces[s.f].zones, i = Z.findIndex((z) => (z.k === 'shop' || z.k === 'open') && z.v[0] < 1.5 && z.x[0] < s.x - 0.05 && z.x[1] > s.x + 0.05);
    if (i < 0) stop(`no shop front to be cut at ${s.x}`);
    const z = Z[i], cell = (z.x[1] - z.x[0]) / z.cols || 1.2, cols = (w) => Math.max(1, Math.round(w / cell));
    Z.splice(i, 1, { ...z, x: [z.x[0], s.x], ...(z.cols ? { cols: cols(s.x - z.x[0]) } : {}) }, { ...z, x: [s.x, z.x[1]], ...(z.cols ? { cols: cols(z.x[1] - s.x) } : {}) });
  }
  b.units = mine.map((u, i) => {
    where = `${b.id} ${u.key}`;
    if (!KINDS.includes(u.k)) stop(`kind "${u.k}" is not known`);
    const poly = u.cut ? polygon(b, u.cut) : u.poly, ceil = u.v + u.h;
    for (const [f, x0, x1] of u.fronts) {
      where = `${b.id} F${f} ${u.key}`; const F = b.faces[f], l = lengthOf(f), Z = F.zones;
      const list = Z.filter((z) => (z.k === 'shop' || z.k === 'open') && z.v[0] < u.v + 1 && (z.x[0] + z.x[1]) / 2 > x0 - 0.1 && (z.x[0] + z.x[1]) / 2 < x1 + 0.1);
      if (!list.length) stop('no shop front there');
      for (const z of list) {
        if (z.u != null) stop('two rooms behind one front');
        if (z.x[0] < x0 - 0.4 || z.x[1] > x1 + 0.4) stop(`the front ${z.x} is not cut to ${x0} to ${x1}`);
        if (z.k === 'open') {                              // a porch of unknown depth: its openings are doors, glass beside them like the front next to it
          const g = b.faces.flatMap((q) => q.zones).find((q) => q.k === 'shop' && q.win != null && Math.abs(q.v[1] - z.v[1]) < 0.3 && q.v[0] < 1.5); if (!g) stop('no glass front to take the window from');
          z.k = 'shop'; z.win = g.win; z.cols = Math.max(1, Math.round((z.x[1] - z.x[0]) / 1.2)); z.rows = 1; delete z.deep;
        }
        z.room = ROOM[u.k]; z.u = i;
        const w = z.win == null ? null : wins[z.win], H = z.v[1] - z.v[0];
        if (w && z.v[0] + (w.sill + w.w[1]) * H > ceil + 0.3) {      // glass over more than this storey: cut at the ceiling, the upper part keeps the calculated room
          const lo = z.v[0] + w.sill * H, hi = z.v[0] + (w.sill + w.w[1]) * H, h = ceil - z.v[0], k = Z.indexOf(z), top = { ...z, v: [r2(ceil), z.v[1]] }; delete top.u;
          z.v = [z.v[0], r2(ceil)]; z.win = once({ ...w, w: [w.w[0], r4((ceil - 0.05 - lo) / h)], sill: r4((lo - z.v[0]) / h) });
          const H2 = top.v[1] - top.v[0]; top.win = once({ ...w, w: [w.w[0], r4((hi - top.v[0] - 0.05) / H2)], sill: r4(0.05 / H2) }); Z.splice(k + 1, 0, top);
        }
      }
      F.doors = (F.doors || []).filter((d) => !list.some((z) => d.x >= z.x[0] && d.x <= z.x[1]));
      for (const d of u.doors.filter((q) => q.f === f)) {
        const z = list.find((q) => d.x - d.w / 2 >= q.x[0] && d.x + d.w / 2 <= q.x[1]), g = foot(F, d.x, l); if (!z) stop(`the door at ${d.x} does not lie in one front`);
        if (!DOORS.includes(d.k)) stop(`door "${d.k}" is not known`);
        if (g + d.h > z.v[1] + 1e-6 || g + d.h > ceil) stop(`the door at ${d.x} is higher than its front`);
        for (const p of [...(F.parts || []), ...(F.signs || []).filter((q) => q.k !== 'window')]) if (p.r && p.k !== 'projecting' && p.r[0] < d.x + d.w / 2 - 0.02 && p.r[0] + p.r[2] > d.x - d.w / 2 + 0.02 && p.r[1] < g + d.h - 0.02 && p.r[1] + p.r[3] > g) stop(`${p.k} ${JSON.stringify(p.t || '')} at ${p.r} hangs into the door at ${d.x}`);
        F.doors.push({ x: d.x, w: d.w, h: d.h, k: d.k, n: d.n || (d.k === 'open' ? 1 : 2), s: d.s, ...(d.g == null ? {} : { g: d.g }) });
      }
      for (const z of list) if (F.doors.filter((d) => d.x >= z.x[0] && d.x <= z.x[1]).length > 4) stop('more than 4 doors in one front');
      F.doors.sort((p, q) => p.x - q.x);
    }
    return { id: u.id, n: u.n, k: u.k, poly, v: u.v, h: u.h, seed: u.seed, kf: u.kf, nf: u.nf };
  });
  if (!b.units.length) delete b.units;
  b.faces.forEach((F, f) => { for (const d of F.doors || []) if (d.k === 'open' && !(F.zones || []).some((z) => z.u != null && d.x >= z.x[0] && d.x <= z.x[1])) { where = `${b.id} F${f}`; stop(`an open door without a room at ${d.x}`); } });
  return close(b);
}
/** All buildings of a pack. */
export function applyAll(pack, table = load()) { for (const b of pack.buildings) apply(b, table, pack.wins); return pack; }

// ---- the sources again: sheets (read from photographs), inventory (model and map)
/** What the words of the sheets for the use of a ground floor can mean. An unknown word stops. */
const WORDS = { drugstore: ['drugstore'], bookstore: ['books', 'event'], restaurant: ['restaurant'], cafe: ['cafe', 'cake', 'event', 'fruit'], 'cosmetics shop (nearest: drugstore)': ['cosmetics'], fashion: ['fashion', 'toys', 'department'], lobby: ['lobby'], unknown: KINDS };
/** What the map calls a trade. */
const MAP = { chemist: 'drugstore', pharmacy: 'drugstore', books: 'books', cafe: 'cafe', restaurant: 'restaurant', cosmetics: 'cosmetics', clothes: 'fashion', sports: 'fashion', toys: 'toys', pastry: 'cake', confectionery: 'cake', bakery: 'cake', department_store: 'department' };
const plain = (s) => String(s || '').normalize('NFKC').toLowerCase().replace(/[\s'’・.]/g, '');
export function sources(table, sheets, inventory, pack) {
  return table.units.map((u) => {
    const stop = (f, t) => { throw new Error(`${u.label} ${f}: ${t}`); }, S = sheets(u.label), I = inventory.buildings.find((b) => b.building_id === '13113-bldg-' + u.id.split('-')[0]), b = pack.buildings.find((q) => q.id === I.building_id);
    // the trade: every word the sheet uses for this place must fit
    const G = S.ground_floor || {}, words = [], list = [...(G.by_part || []), ...(G.units || []).map((q) => ({ ...q, interior_template: q.template }))];
    for (const w of [G.interior_template, ...list.map((q) => q.interior_template)]) if (w && !WORDS[w]) stop('ground_floor', `the word "${w}" for the use of a ground floor is not known`);
    const fits = list.filter((q) => WORDS[q.interior_template].includes(u.k)), said = list.length ? fits.length : WORDS[G.interior_template].includes(u.k);
    if (!said) stop('ground_floor', `no part of the sheet fits "${u.k}" (${u.n})`);
    words.push(...new Set(list.length ? fits.map((q) => q.interior_template) : [G.interior_template]));
    // the name: on a sign of the pack on one of its fronts, or a point of the map
    const signs = u.fronts.flatMap(([f, x0, x1]) => (b.faces[f].signs || []).filter((s) => s.r[0] + s.r[2] > x0 - 0.5 && s.r[0] < x1 + 0.5 && s.r[1] < 26).map((s) => s.t.map((t) => (Array.isArray(t) ? t[0] : t)).join(''))).filter(Boolean);
    const name = plain(u.sign || u.n), short = [name, name.slice(0, 5), name.slice(0, 3)], onSign = signs.find((t) => plain(t).includes(name)) || signs.find((t) => plain(t).length > 1 && (name.includes(plain(t)) || short.some((q) => q.length > 2 && plain(t).includes(q))));
    const points = [...I.points, ...(I.tile_points || [])].filter((p) => p.name && (plain(p.name).includes(name) || name.includes(plain(p.name)))), P = points[0];
    if (u.nf === 's' && !onSign) stop(u.fronts.map((q) => 'F' + q[0]).join(','), `"${u.n}" is on no sign of its front (there: ${[...new Set(signs)].join(', ')})`);
    if (u.nf === 'm' && !P) stop('map', `"${u.n}" is not on the map`);
    const trade = P && String(P.kind || '').split(/[=/]/).pop(), storey = S.ground_storey_height_m;
    return { u, sign: onSign || null, map: P ? { name: P.name, kind: P.kind, level: P.level, edit: P.last_edit, fits: !MAP[trade] || MAP[trade] === u.k } : null, words, storey, below: storey == null ? null : r2(storey - 0.35 - u.h) };
  });
}

// ---- the ground in the dump of the page
export function grounds(file = process.env.DENSE_DUMP) {
  const G = JSON.parse(fs.readFileSync(file, 'utf8')).ground, T = tiles(file), g = (i, j) => G.y[j * G.n + i];
  const y = (x, z) => { const u = (x - G.x0) / G.step, v = (z - G.z0) / G.step, i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j; return (g(i, j) * (1 - a) + g(i + 1, j) * a) * (1 - b) + (g(i, j + 1) * (1 - a) + g(i + 1, j + 1) * a) * b; };
  /** seat of a building (y of the lowest point of its model), found by its box */
  const seat = (b) => { for (const t of T.values()) for (let i = 0; i < t.seat.length; i++) if (Math.abs(t.bld[i * 12] - b.box[0]) + Math.abs(t.bld[i * 12 + 1] - b.box[1]) + Math.abs(t.bld[i * 12 + 2] - b.box[2]) < 2) return { t, i, y: t.seat[i] }; throw new Error(`${b.id} is not in the dump`); };
  return { y, seat };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const arg = (n) => { const i = process.argv.indexOf('--' + n); return i < 0 ? null : process.argv[i + 1]; }, table = load(), read = (f) => JSON.parse(fs.readFileSync(f, 'utf8'));
  const pack = read(process.env.DENSE_PACK || path.join(here, '../../../data/dense/16_58199_25811.json')), of = (u) => pack.buildings.find((b) => b.id.endsWith('-' + u.id.split('-')[0]));
  if (process.argv.includes('--ground')) {
    const G = grounds();
    for (const u of table.units) {
      const b = of(u), S = G.seat(b).y, P = polygon(b, u.cut), xs = P.map((p) => p[0]), zs = P.map((p) => p[1]), into = (x, z) => P.every((p, i) => { const q = P[(i + 1) % P.length]; return (q[0] - p[0]) * (z - p[1]) - (q[1] - p[1]) * (x - p[0]) >= -1e-6; });
      let hi = -9; for (let x = Math.min(...xs); x <= Math.max(...xs); x += 0.25) for (let z = Math.min(...zs); z <= Math.max(...zs); z += 0.25) if (into(x, z)) hi = Math.max(hi, G.y(x + b.at[0], z + b.at[1]) - S);
      u.ground = r2(hi); u.poly = P;
      for (const d of u.doors) { const s = line(b, d.f); let g = -9; for (let k = 0; k <= 8; k++) { const [x, z] = s.at(d.x + (k / 8 - 0.5) * d.w, 0.6); g = Math.max(g, G.y(x + b.at[0], z + b.at[1]) - S); } d.g = r2(g); }
    }
    const rows = (l) => '[\n' + l.map((q) => JSON.stringify(q)).join(',\n'); fs.writeFileSync(FILE, `{"note":${JSON.stringify(table.note)},\n"shut":${rows(table.shut)}],\n"glaze":${rows(table.glaze || [])}],\n"split":${rows(table.split)}],\n"trees":${JSON.stringify(table.trees || {})},\n"units":${rows(table.units)}\n]}\n`);
  }
  const done = structuredClone(pack); applyAll(done, table);
  const rooms = done.buildings.flatMap((b) => (b.units || []).map((u) => ({ b, u }))), size = JSON.stringify(done).length - JSON.stringify(pack).length;
  console.log(`${rooms.length} rooms in ${new Set(rooms.map((r) => r.b.id)).size} buildings, ${size} bytes more in the pack (units alone ${JSON.stringify(rooms.map((r) => r.u)).length}), ${done.wins.length - pack.wins.length} new windows`);
  if (arg('out')) { fs.writeFileSync(arg('out'), JSON.stringify(done.buildings.filter((b) => b.units).map((b) => ({ id: b.id, units: b.units, faces: b.faces.map((f, i) => ({ f: i, zones: f.zones.filter((z) => z.u != null), doors: f.doors || [] })).filter((f) => f.zones.length) })), null, 1)); console.log('written:', arg('out')); }
  if (process.env.DENSE_SHEETS) for (const s of sources(table, (l) => read(path.join(process.env.DENSE_SHEETS, l + '.json')), read(process.env.DENSE_INVENTORY), pack)) console.log([s.u.id, s.u.n, s.u.k, 'sign: ' + (s.sign || '-'), 'map: ' + (s.map ? `${s.map.name} ${s.map.kind} level ${s.map.level} ${s.map.edit || ''}${s.map.fits ? '' : ' OTHER TRADE'}` : '-'), 'sheet: ' + s.words.join(', '), `storey ${s.storey}, ceiling lower than storey - 0.35 by ${s.below}`].join(' | '));
}
