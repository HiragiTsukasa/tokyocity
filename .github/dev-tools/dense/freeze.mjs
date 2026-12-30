// freeze.mjs: the shapes of the buildings of a block as the baker needs them, out of the inventory (inventory.json: planes of the city model's walls) and
// the dump of the page (walls.mjs; its boxes, inner points and ground heights). Numbers only. Run once per block; from then on its labels stand still.
//   node .github/dev-tools/dense/freeze.mjs <inventory.json> <dump.json> > .github/dev-tools/dense/block-shibuya.json
import fs from 'node:fs';

const [inv, dump] = process.argv.slice(2).map((f) => JSON.parse(fs.readFileSync(f, 'utf8')));
const r = (x, n = 2) => Math.round(x * 10 ** n) / 10 ** n, T = new Map(dump.tiles.map((t) => [t.key, t])), G = dump.ground;
const ground = (x, z) => { const a = (x - G.x0) / G.step, b = (z - G.z0) / G.step, i = Math.floor(a), j = Math.floor(b), f = a - i, g = b - j, Y = (n, m) => G.y[n * G.n + m]; return (Y(j, i) * (1 - f) + Y(j, i + 1) * f) * (1 - g) + (Y(j + 1, i) * (1 - f) + Y(j + 1, i + 1) * f) * g; };
const out = inv.buildings.filter((b) => b.faces_the_crossing || b.seen_solid_angle > 0).map((b) => {
  const B = T.get(b.tile).bld.slice(b.number_in_tile * 12, b.number_in_tile * 12 + 12), fl = b.floor_y;
  return {
    label: b.label, id: b.building_id, name: b.name || b.data.name || null, tile: b.tile, number: b.number_in_tile, cut: !!b.cut_open_by_game, at: [r(B[5]), r(B[6])], box: B.slice(0, 4).map((x) => r(x)), h: r(B[4]), floor: fl,
    ground: b.ground_y.median, usage: b.data.usage, storeys: b.data.storeys_above, weight: b.seen_solid_angle,
    faces: b.faces.map((f) => {
      const a = f.corners.bottom_left, c = f.corners.bottom_right, n = f.normal, m = f.measured || {}, y = (p) => r(ground(p[0] + n[0] * 1.5, p[2] + n[2] * 1.5) - fl), R = (x) => (x ? [r(x.period_m), x.sure] : null);
      return { id: f.id, path: [[a[0], a[2]], [c[0], c[2]]], w: f.width, v: [r(a[1] - fl), r(a[1] - fl + f.height)], foot: [y(a), y(c)], area: f.area, full: f.filled_share_of_rectangle, looks: f.looks_to_deg, seen: f.seen_share, colour: m.mean ? m.mean.hex : null, across: R(m.rhythm_across), up: R(m.rhythm_up) };
    }),
  };
});
const row = (o) => JSON.stringify(o);
console.log('{ "v": 1, "set": "13113", "edition": "2025", "file": "16_58199_25811.json",\n"buildings": [\n' + out.map((b) => { const { faces, ...h } = b; return row(h).slice(0, -1) + ',"faces":[\n' + faces.map((f) => '  ' + row(f)).join(',\n') + ']}'; }).join(',\n') + '\n]}');
