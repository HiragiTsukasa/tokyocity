// the questions of js/world.js of two checkouts, asked of the same cells at the same places: node worldeq.mjs name…   (new3 against new4)
const S = '/tmp/claude-0/s/543019230490/scratchpad/'; process.env.ROOT = S + 'sm/snap/new4'; process.env.CR = S + 'sm/snap/new4'; await import(S + 'tv/ver.cjs').catch(() => {});
const { makeWorld } = await import(S + 'sh/tools/wnc.mjs'), { World: Old } = await import(S + 'sm/snap/new3/js/world.js?v=5');
const PL = { shibuya: [35.6595, 139.7005], tokyo: [35.6812, 139.7671], ueno: [35.7138, 139.7773], tama: [35.6250, 139.4240], hakozaki: [35.6822, 139.7870] };
let seed = 11; const R = (a, b) => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return a + (b - a) * seed / 0x7fffffff; };
for (const nm of process.argv.slice(2)) {
  const M = await makeWorld(), tl = await M.at(...PL[nm], 1), W = M.W, O = new Old({ config: W.G.config }); O.G.world = O; O.G.terrain = W.G.terrain;
  W.cells.clear(); let nd = 0; for (let cy = 0; cy < 8; cy++) for (let cx = 0; cx < 8; cx++) { const c = M.cell(tl.tx * 8 + cx, tl.ty * 8 + cy); W.cells.set(c.gx * 1048576 + c.gy, c); O.cells.set(c.gx * 1048576 + c.gy, c); nd += c.decks.length; } W._nDecks = O._nDecks = nd;
  const cs = [...W.cells.values()], x0 = Math.min(...cs.map((c) => c.x0)), x1 = Math.max(...cs.map((c) => c.x1)), z0 = Math.min(...cs.map((c) => c.z0)), z1 = Math.max(...cs.map((c) => c.z1));
  let n = 0, bad = 0, kerbs = 0, over = 0; const Q = []; for (let i = 0; i < 60000; i++) { let x = R(x0, x1), z = R(z0, z1); if (i % 3) { const c = cs[i % cs.length], r = c.roads[(i * 7) % (c.roads.length || 1)]; if (r) { const k = 2 * ((i * 3) % (r.pts.length >> 1)); x = r.pts[k] + R(-9, 9); z = r.pts[k + 1] + R(-9, 9); } } Q.push(x, z, R(-3, 25)); }
  const ask = (w, i) => { const x = Q[i], z = Q[i + 1], y = Q[i + 2], f = w.floorY(x, z), a = w._decksAt(x, z, y, 0.3), s = [a.top, a.street, a.slab, a.roof, a.deck, a.over], k = w.kerbAt(x, z, f), k2 = w.kerbAt(x, z, y), k3 = w.kerbAt(x, z), ro = w.roofY(x, z, y), c = w.collide(x, z, 0.35, f); return [f, ...s, k, k2, k3, ro, c && c.x, c && c.z]; };
  const t = [0, 0], A = []; for (let i = 0; i < Q.length; i += 3) { let q = performance.now(); const a = ask(O, i); t[0] += performance.now() - q; q = performance.now(); const b = ask(W, i); t[1] += performance.now() - q; n++; if (a.some((v, j) => !Object.is(v, b[j]))) bad++; if (a[7] > 0) kerbs++; if (a[1] > -Infinity || a[4] < Infinity) over++; }
  console.log(nm, 'places', n, 'on a pavement', kerbs, 'on or under a deck', over, 'DIFFERENT', bad, 'ms old', t[0].toFixed(0), 'new', t[1].toFixed(0));
}
