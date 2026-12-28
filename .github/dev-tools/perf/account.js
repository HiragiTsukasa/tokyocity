// What holds the memory of the page: an account by module and kind, and the triangles in view by mesh.
//   node account.js <pub|now> <place> <low|mid> [--root <dir under perfab>] [--turn 1] [--walk 1] [--out file.json]
// It walks the object graph from window.__tw and sorts every typed-array buffer (once, under the first owner that is found) and the plain
// objects (a rough size: 12 + 4 per field; numbers that are not small whole numbers 12 more) by owner. --turn: look round first, so that every mesh in range has been drawn once.
// It uses the net and the page probes of the harness (see /…/perfab/tools: net.js, init.js); set PERFAB to its folder.
const PA = process.env.PERFAB || '/tmp/claude-0/s/543019230490/scratchpad/perfab/', T = PA + 'tools/';
const { startNet } = require(T + 'net.js'), { STAT } = require('/tmp/claude-0/s/543019230490/scratchpad/gate/tools/g.js'), { chromium, devices } = require('playwright'), fs = require('fs');
const A = process.argv.slice(2), [ver, place, q] = A, opt = (k, d) => { const i = A.indexOf('--' + k); return i >= 0 ? A[i + 1] : d; }, sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const PL = { tokyo: null, shibuya: [35.6580, 139.7016], shinjuku: [35.6905, 139.6985], akihabara: [35.6984, 139.7731], setagaya: [35.6460, 139.6530], okutama: [35.8090, 139.0960] };
const ACC = () => {
  const G = window.__tw, B = {}, O = {}, seenB = new Set(), seen = new Set([window, document, G]);
  const add = (M, k, n, c) => { const e = M[k] || (M[k] = [0, 0]); e[0] += n; e[1] += c || 1; };
  const buf = (v, k) => { const b = v instanceof ArrayBuffer ? v : v.buffer; if (seenB.has(b)) return; seenB.add(b); add(B, k, b.byteLength); };
  const run = (root, name) => { const st = [[root, name]]; while (st.length) { const [x, k] = st.pop(); if (x === null || (typeof x !== 'object' && typeof x !== 'function')) continue; if (seen.has(x)) continue; seen.add(x);
    if (x instanceof ArrayBuffer || ArrayBuffer.isView(x)) { buf(x, k); add(O, k, 100); continue; } if (x instanceof Node || x instanceof WebGL2RenderingContext || x instanceof Worker) continue;
    if (x instanceof Map || x instanceof Set) { add(O, k, x.size * 28 + 60); for (const e of x instanceof Map ? x.entries() : x.values()) if (Array.isArray(e) && x instanceof Map) { st.push([e[0], k]); st.push([e[1], k]); } else st.push([e, k]); continue; }
    let n = 16; if (Array.isArray(x)) { n += x.length * 4; for (const y of x) if (typeof y === 'number') { if (y !== (y | 0)) n += 0; } else st.push([y, k]); } else for (const p in x) { if (!Object.prototype.hasOwnProperty.call(x, p)) continue; let y; try { y = x[p]; } catch (e) { continue; } n += 4; if (typeof y === 'number') { if (y !== (y | 0)) n += 12; } else if (typeof y === 'object') st.push([y, k]); }
    add(O, k, n); } };
  // cells first, field by field
  for (const c of G.world.cells.values()) seen.add(c);
  for (const c of G.world.cells.values()) for (const f in c) { const v = c[f];
    if (f === 'meshes') { for (const m of v || []) { const g = m.geometry, up = (a) => (a.array ? '' : ' (freed)'); for (const n in g.attributes) { const a = g.attributes[n]; if (a.array) buf(a.array, 'cell mesh ' + m.name + ' .' + n); add(O, 'cell mesh objects', 300); seen.add(a); } if (g.index && g.index.array) { buf(g.index.array, 'cell mesh ' + m.name + ' .index'); seen.add(g.index); } run(m.userData, 'cell mesh userData'); seen.add(m); seen.add(g); } } }
  for (const c of G.world.cells.values()) for (const f in c) if (f !== 'meshes' && f !== 'group' && f !== 'bldMesh' && f !== 'elevMesh' && f !== 'wallMesh' && f !== 'cutMat') run(c[f], 'cell.' + f);
  const sub = (o, name) => { if (!o) return; seen.add(o); for (const f in o) if (Object.prototype.hasOwnProperty.call(o, f) && f !== 'G') run(o[f], name + '.' + f); };
  { const L = G.world._look; if (L) { seen.add(L); const tx = (t, n) => { if (t && t.image && t.image.data) buf(t.image.data, n); }; tx(L.groundTex, 'texture data ground'); tx(L.facadeTex, 'texture data facade'); for (const m of L.cuts) tx(m.cut.tex.value, 'texture data masks of opened ground'); } }
  if (G.plateau) { G.plateau.group.traverse((o) => { if (!o.geometry) return; const ge = o.geometry; for (const n in ge.attributes) if (ge.attributes[n].array) buf(ge.attributes[n].array, 'plateau mesh .' + n); if (ge.index && ge.index.array) buf(ge.index.array, 'plateau mesh .index'); }); }
  if (G.plateau) { seen.add(G.plateau); for (const f in G.plateau) if (Object.prototype.hasOwnProperty.call(G.plateau, f) && f !== 'G') { const v = G.plateau[f]; if (v instanceof Map && f === 'tiles') { for (const t of v.values()) { seen.add(t); for (const g in t) { if (g === 'meshes') { for (const m of t.meshes || []) { const ge = m.geometry; for (const n in ge.attributes) if (ge.attributes[n].array) buf(ge.attributes[n].array, 'plateau mesh .' + n); if (ge.index && ge.index.array) buf(ge.index.array, 'plateau mesh .index'); } } run(t[g], 'plateau tile.' + g); } } } else run(v, 'plateau.' + f); } }
  for (const n of ['skyline', 'structures', 'traffic', 'props', 'terrain', 'rail', 'player', 'sky', 'ui', 'places', 'followCam', 'input', 'world']) sub(G[n], n);
  G.scene.traverse((o) => { if (o.geometry) { const g = o.geometry; for (const n in g.attributes) if (g.attributes[n].array) buf(g.attributes[n].array, 'scene ' + (o.name || o.type)); if (g.index && g.index.array) buf(g.index.array, 'scene ' + (o.name || o.type)); } run(o.userData, 'scene userData'); if (o.instanceMatrix) buf(o.instanceMatrix.array, 'scene instances'); for (const m of o.material ? [].concat(o.material) : []) for (const k in m) if (m[k] && m[k].isTexture && m[k].image) { const i = m[k].image; if (i.data) buf(i.data, 'texture data ' + (o.name || '')); } });
  for (const k in G) if (typeof G[k] === 'object' && G[k] && !['scene', 'camera', 'renderer', 'config'].includes(k)) run(G[k], 'G.' + k);
  run(G.scene, 'scene graph');
  return { B, O, gpu: window.__rp.gpu };
};
const TRI = () => { // triangles in view by mesh (frustum as the renderer tests it; the shadow pass counts apart)
  const G = window.__tw, c = G.camera, V = c.matrixWorldInverse.elements, P = c.projectionMatrix.clone().multiply(c.matrixWorldInverse).elements, out = {}, all = {};
  const pl = [[3, 0, 1], [3, 0, -1], [3, 1, 1], [3, 1, -1], [3, 2, 1], [3, 2, -1]].map(([w, r, s]) => { const v = [0, 1, 2, 3].map((k) => P[k * 4 + w] + s * P[k * 4 + r]), l = Math.hypot(v[0], v[1], v[2]); return v.map((x) => x / l); });
  G.scene.traverseVisible((o) => { if (!o.isMesh) return; const g = o.geometry, n0 = g.index ? g.index.count : g.attributes.position.count, r = g.drawRange, n = Math.max(0, Math.min(n0 - r.start, r.count)) / 3 * (o.isInstancedMesh ? o.count : 1); if (!n) return; const k = (o.name || '?').replace(/[-0-9,: ].*/, '') + (o.name ? '' : ' ' + (o.parent && o.parent.name));
    const e = all[k] || (all[k] = [0, 0, 0]); e[0] += n; e[1]++; if (o.castShadow) e[2] += n;
    if (o.frustumCulled) { let s = g.boundingSphere; if (!s) return; s = s.clone().applyMatrix4(o.matrixWorld); if (pl.some((p) => p[0] * s.center.x + p[1] * s.center.y + p[2] * s.center.z + p[3] < -s.radius)) return; }
    const i = out[k] || (out[k] = [0, 0]); i[0] += n; i[1]++; });
  const i = G.renderer.info.render; return { view: out, all, info: [i.triangles, i.calls] };
};
(async () => {
  const N = await startNet({ root: PA + (opt('root') || ver), kbps: 0, rtt: 0 }).catch(() => startNet({ root: PA + (opt('root') || ver), kbps: 200000, rtt: 1 }));
  const br = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-proxy-server', '--js-flags=--expose-gc', '--ignore-certificate-errors-spki-list=' + fs.readFileSync(T + 'spki.txt', 'utf8').trim()] });
  const ctx = await br.newContext({ ...devices['iPhone 13'], deviceScaleFactor: 1 }), pg = await ctx.newPage(), errs = []; await ctx.addInitScript({ path: T + 'init.js' });
  pg.on('pageerror', (e) => errs.push(e.message)); pg.on('console', (m) => { if (m.type() === 'error') errs.push(m.text().slice(0, 200)); });
  const cdp = await ctx.newCDPSession(pg), L = PL[place];
  await pg.goto(N.base + '?autostart=1&nosave=1&q=' + q + (L ? `&lat=${L[0]}&lon=${L[1]}` : '') + (opt('extra') || ''));
  let last = '', since = Date.now(); const t0 = Date.now();
  while (Date.now() - t0 < 150000) { await sleep(500); const s = await pg.evaluate(STAT).catch(() => null); if (!s) continue; const key = [s.cells, s.loading, s.pl && [s.pl.loaded, s.pl.rebuilt, s.pl.texMB, s.pl.tris]].join('|'); if (key !== last || s.loading || !s.cells) { last = key; since = Date.now(); } else if (Date.now() - since > 5000) break; }
  const tri = []; const y0 = await pg.evaluate(() => window.__tw.followCam.yaw);
  if (opt('turn', 1) !== '0') for (let k = 0; k < 4; k++) { await pg.evaluate((y) => { const f = window.__tw.followCam; f.yaw = y; f.snap(); }, y0 + k * Math.PI / 2); await sleep(900); await pg.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))); tri.push(await pg.evaluate(TRI)); }
  for (let i = 0; i < 3; i++) await cdp.send('HeapProfiler.collectGarbage');
  const h = await cdp.send('Runtime.getHeapUsage'), acc = await pg.evaluate(ACC), MB = (x) => (x / 1048576).toFixed(2);
  const sB = Object.values(acc.B).reduce((a, b) => a + b[0], 0), sO = Object.values(acc.O).reduce((a, b) => a + b[0], 0);
  console.log(`${ver}${opt('root') ? ' (' + opt('root') + ')' : ''} ${place} ${q}: heap ${MB(h.usedSize)} MB, buffers ${MB(h.backingStorageSize)} MB; accounted: buffers ${MB(sB)}, objects ~${MB(sO)}; graphics ${MB(acc.gpu.buf)} geometry, ${MB(acc.gpu.tex)} textures; errors ${errs.length} ${errs.slice(0, 2)}`);
  for (const [n, M] of [['BUFFERS', acc.B], ['OBJECTS (rough)', acc.O]]) { console.log(n); for (const [k, v] of Object.entries(M).sort((a, b) => b[1][0] - a[1][0]).slice(0, 45)) if (v[0] > 60000) console.log('  ' + MB(v[0]).padStart(7), String(v[1]).padStart(7), k); }
  const K = {}; tri.forEach((t) => { for (const k in t.view) { const e = K[k] || (K[k] = [0, 0]); e[0] += t.view[k][0] / tri.length; e[1] += t.view[k][1] / tri.length; } });
  if (tri.length) { console.log('TRIANGLES in view, mean of 4 directions; [all in range, meshes, of it casting a shadow]; whole frame', tri.map((t) => t.info.join('/')).join(' ')); for (const [k, v] of Object.entries(K).sort((a, b) => b[1][0] - a[1][0])) if (v[0] > 200) console.log('  ' + String(Math.round(v[0])).padStart(7), v[1].toFixed(1).padStart(5), k, JSON.stringify(tri[0].all[k])); }
  if (opt('out')) fs.writeFileSync(opt('out'), JSON.stringify({ ver, place, q, h, acc, tri }));
  await br.close(); N.close(); process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
