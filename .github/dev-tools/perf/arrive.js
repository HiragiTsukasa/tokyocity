// What an arrival looks like from inside, in a browser: node arrive.js <root dir under perfab> <place | lat,lon> <low|mid|high> [options]      → one JSON line
//   --delay 3000      every file of the building models comes up to so many ms later (chance, --seed n)
//   --dem hold        the detailed elevation is held back until 2 s after the first step; --dem 7000: it comes so many ms later than asked for (with --trip: only then)
//   --mapdown 3000    the map host answers 503 for so long; --slowcell 5000: js/cellbuilder.js comes so many ms later
//   --lame 3          the n-th request for js/waysplit.js and all later ones get 503 (1: the page, 2: the first tile worker, 3: the second one), nothing is kept by the browser
//   --noworker 1      the cell worker cannot be started: the builder runs on the page
//   --trip lat,lon    then a trip to there by the map (point), told in `trip`
//   --rebuild 1       at the moment when a wait for the models would end, the nearest map cell under models is built anew (as after better elevation data, or new water)
//   --unsure 1        … whose second look at the place is made to say that it is not sure (then the models are waited for twice)
//   --cpu 4           the main thread 4 times and each worker thread a quarter of a core, as run.js does; --pics <dir>: pictures 0, 2, 5 s after the first step
//   --stills <dir>    the first picture itself and those 2 s and 5 s later, drawn without what moves by chance (still.js), and .json lists of what stood there; --tag x: in the file names
//   --wait 6          so many seconds more after the first step
//   (start.unready: models within 50 m of the place where one is put that are not there yet or have no walls yet)
//   --frames 20       after the first step: so many seconds of frames, and how far the houses in view stand from where they belong (with --dem hold)
// Told: place and direction of the first step; left: at the end of each wait for the models (whenSettled), map cells within 250 m not yet compared that show houses under
// models; bare: such houses within 250 m in the first picture and 0.25, 0.5, 1, 2, 3, 5 s later; after: what was shown and opened after the first step, with its distance; tiles: map tiles without structure data
const PA = process.env.PERFAB || '/tmp/claude-0/s/543019230490/scratchpad/perfab/', fs = require('fs'), path = require('path'), Module = require('module'), { chromium, devices } = require('playwright');
const A = process.argv.slice(2), [root, place, q] = A, opt = (k, d) => { const i = A.indexOf('--' + k); return i >= 0 ? A[i + 1] : d; }, sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const PL = { shibuya: [35.6580, 139.7016], shinjuku: [35.6905, 139.6985], akihabara: [35.6984, 139.7731], okutama: [35.8090, 139.0960], setagaya: [35.6460, 139.6530], yurakucho: [35.67460, 139.76270], nihombashi: [35.68420, 139.77390], shibuyabridge: [35.65790, 139.70290], tachikawa: [35.69900, 139.41300], atago: [35.66485, 139.74950], kachidoki: [35.66270, 139.77420], palace: [35.6852, 139.7528], gyoen: [35.6852, 139.7100] };
// the server of the harness, with two hooks: how much later an answer comes, and what the site refuses
const src = path.join(PA, 'tools/net.js'), M = new Module(src); M.filename = src; M.paths = module.paths.concat(Module._nodeModulePaths(path.dirname(src)));
const put = (s, a, b) => { if (!s.includes(a)) throw new Error('net.js: ' + a); return s.replace(a, b); };
const PROBE = 'var g = r[1] ? known.give(m.tx, m.ty) : null;';
M._compile(put(put(put(put(fs.readFileSync(src, 'utf8'), 'let d = fs.readFileSync(f);', 'let d = fs.readFileSync(f); if (opts.patch) d = opts.patch(p, d);'), 'await new Promise((z) => setTimeout(z, rtt));\n    let stallAt', 'await new Promise((z) => setTimeout(z, rtt)); if (opts.hold) { const no = await opts.hold(host, url); if (no) { r.writeHead(no, cors); r.end(); return; } }\n    let stallAt'),
  "if (p.endsWith('/')) p += 'index.html';", "if (p.endsWith('/')) p += 'index.html'; if (opts.site) { const no = await opts.site(p); if (no) { s.writeHead(no, { 'cache-control': 'no-store' }); s.end(); return; } }"),
"'cache-control': /\\.html$/.test(f)", "'cache-control': opts.store === false && /tilew|struct|way|wall|station/.test(f) ? 'no-store' : /\\.html$/.test(f)"), src);
let seed = +opt('seed', 1) * 7919 + 1; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const INIT = (O) => {
  window.__noDraw = true; const T = window.__ar = { left: [], after: [], gap: [], tiles: [], waits: 0 };
  { const C = WebGL2RenderingContext.prototype; for (const n of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced', 'drawRangeElements']) { const o = C[n]; C[n] = function (...a) { if (!window.__noDraw) return o.apply(this, a); }; } }
  { const W = window.Worker; let n = 0; window.Worker = function (u, o) { if (O.noworker && /cellworker/.test(String(u))) throw new Error('no'); const w = new W(u, o); if (/tileworker/.test(String(u))) { const k = ++n; w.addEventListener('message', (e) => { if (e.data && e.data.type === 'probe') T.tiles.push([k, e.data.tile, e.data.known, e.data.struct]); }); w.addEventListener('error', (e) => T.tiles.push([k, 'error ' + e.message])); } return w; }; window.Worker.prototype = W.prototype; }
  { const P = MessagePort.prototype, o = P.postMessage; P.postMessage = function (m, t) { if (m === undefined) T.undef = (T.undef || 0) + 1; return o.call(this, m, t); }; }
  const rect = (x, z, r) => Math.hypot(Math.max(r.x0 - x, 0, x - r.x1), Math.max(r.z0 - z, 0, z - r.z1));
  const iv = setInterval(() => {
    const G = window.__tw, P = G && G.plateau; if (!P) return; clearInterval(iv);
    const begun = () => G.ui.started && !G.paused && !G.noRender, here = () => G.focus || G.player.pos, t = () => Math.round(performance.now());
    const ws = P.whenSettled.bind(P); P.whenSettled = (x, z, ...a) => { const t0 = t(), was = P.stats.loaded; T.half = 0; setTimeout(() => { T.half = P.stats.loaded - was; }, 1500); return ws(x, z, ...a).then(() => { let cells = 0, houses = 0; for (const k of P._cellDirty) { const c = G.world.cells.get(k); if (!c || rect(x, z, c) > 250) continue; let n = 0; for (const b of c.buildings) if (!b.hidden && P._covers(b.src || b) > 0) n++; if (n) { cells++; houses += n; } } T.left.push({ x: Math.round(x), z: Math.round(z), far: a[1], ms: t() - t0, loaded: [T.half, P.stats.loaded - was], cells, houses, dirty: P._cellDirty.size, walls: P._wallDirty.size }); }); };
    if (O.rebuild) { const sa = P._settledAt.bind(P); let done = false; P._settledAt = (x, z, ...a) => { const v = sa(x, z, ...a); if (!v || done) return v; const W = G.world, mine = (L) => L.filter((f) => /_cellDirty/.test(String(f)));
      const c = [...W.cells.values()].filter((c) => c.buildings.filter((b) => b.hidden).length > 5).sort((p, q) => rect(x, z, p) - rect(x, z, q))[0]; if (!c) return v; done = true; for (const f of mine(W._disposedCbs)) f(c); let n = 0; for (const b of c.buildings) { if (b.hidden) n++; b.hidden = false; b.pass = undefined; } c.rebuilt = true; for (const f of mine(W._builtCbs)) f(c);
      T.anew = { d: Math.round(rect(x, z, c)), hid: n, walls: P._wallDirty.size }; return sa(x, z, ...a); }; }
    const mc = P._markCells.bind(P); P._markCells = (r, soon) => { if (begun()) T.after.push([t(), P._shown.length && P._shown[P._shown.length - 1].hm === r && !P._shown[P._shown.length - 1].__told ? (P._shown[P._shown.length - 1].__told = 'shown') : 'opened', Math.round(rect(G.player.pos.x, G.player.pos.z, r))]); else if (P._shown.length) P._shown[P._shown.length - 1].__told = 'shown'; return mc(r, soon); };
    const tp = G.player.teleport.bind(G.player); G.player.teleport = (x, z, h, y) => { T.at = { x, z, h, walls: [...P._wallDirty].map((w) => Math.round(rect(x, z, w.leaf))).filter((d) => d < 60).length, unready: [...P._want].filter((l) => rect(x, z, l) < 50).filter((l) => { const w = P.tiles.get(l.key); return !w || w.state !== 3 || P._wallDirty.has(w); }).length }; return tp(x, z, h, y); };
    const up = P.update.bind(P); let first = 0;
    P.update = (...a) => { const r = up(...a); if (!begun()) return r; if (!first) { first = 1; T.bare = []; const look = () => { let n = 0; for (const c of G.world.cells.values()) if (rect(G.player.pos.x, G.player.pos.z, c) <= 250) for (const b of c.buildings) if (!b.hidden && P._covers(b.src || b) > 0) n++; T.bare.push(n); }; look(); for (const k of [250, 500, 1000, 2000, 3000, 5000]) setTimeout(look, k); T.play = t(); T.start = T.at && { ...T.at }; }
      return r; };
    // (at the moment of the picture: the camera has been moved)
    const R = G.renderer, rr = R.render; R.render = function (s, c) { if (T.stillAt && T.stillAt.length && T.play && c === G.camera && begun() && t() - T.play >= T.stillAt[0]) { const k = T.stillAt.shift(); (T.stills = T.stills || []).push({ k, at: t() - T.play, inv: window.__still.inv(), url: window.__still.shot(rr) }); } if (T.watch && c === G.camera && begun()) measure(G, P, T); return rr.call(this, s, c); };
  }, 5);
  function measure(G, P, T) {
    if (!P._seatDirty.size) return; const c = G.camera, d = c.getWorldDirection(new (c.position.constructor)()), half = Math.atan(Math.tan(c.fov * Math.PI / 360) * Math.hypot(1, c.aspect)), far = G.scene.fog.far, was = performance.now(); let n = 0, m = 0, max = 0, all = 0, at = 0;
    for (const t of P._seatDirty) { if (!t.seat || t.state !== 3) continue; const B = t.bld, w = P._ways(t, 30), keep = [t.how.slice(), t.glo.slice(), t.runLo.slice(), t.runHi.slice()]; P._gc = null;
      for (let i = 0, o = 0; o < B.length; o += 12, i++) { if (!t.sd[i] && t.ns[i] !== t.ns[i]) continue; const x = (B[o] + B[o + 2]) / 2 - c.position.x, y = t.seat[i] + B[o + 4] / 2 - c.position.y, z = (B[o + 1] + B[o + 3]) / 2 - c.position.z, r = Math.hypot(B[o + 2] - B[o], B[o + 3] - B[o + 1], B[o + 4]) / 2, l = Math.hypot(x, y, z);
        const y0 = P._trueY(t, i), e = Math.abs(y0 + P._shift(t, i, y0, w) - t.seat[i]); n++; if (e > all) all = e; if (l > r && (Math.hypot(x, z) - r > far || Math.acos((x * d.x + y * d.y + z * d.z) / l) - Math.asin(r / l) > half)) continue; m++; if (e > max) { max = e; at = Math.round(l); } }
      t.how.set(keep[0]); t.glo.set(keep[1]); t.runLo.set(keep[2]); t.runHi.set(keep[3]); P._gc = null; }
    T.gap.push([Math.round(was), G.world.terrainStats.rebuilds, n, +all.toFixed(3), m, +max.toFixed(3), at]);
  }
};
(async () => {
  let open = null; const held = new Promise((go) => { open = go; }), T0 = Date.now(), D = +opt('delay', 0), dem = opt('dem'), down = +opt('mapdown', 0), lame = +opt('lame', 0), CPU = +opt('cpu', 0), row = { root, place, q, at: new Date().toISOString().slice(11, 19) }; let ways = 0, up0 = 0, off = false;
  const { startNet } = M.exports, N = await startNet({ root: PA + root, kbps: +opt('kbps', 50000), rtt: 40, store: lame ? false : undefined,
    hold: async (host, url) => { if (host === 'plateau' && D) await sleep(rnd() * D); if (host === 'dem' && dem && (dem === 'hold' || !opt('trip') || off) && /dem1a|dem5/.test(url)) await (dem === 'hold' ? held : sleep(+dem)); if (host === 'map') { up0 = up0 || Date.now(); if (Date.now() - up0 < down) return 503; } return 0; },
    patch: (p, d) => (p === '/js/tileworker.js' ? Buffer.from(put(d.toString('utf8'), PROBE, PROBE + " self.postMessage({ type: 'probe', tile: m.tx + '/' + m.ty, id: m.id, known: !!known, struct: !!g });")) : d),
    site: async (p) => { if (/\/waysplit\.js$/.test(p) && lame && ++ways >= lame) return 503; if (/\/cellbuilder\.js$/.test(p)) await sleep(+opt('slowcell', 0)); return 0; } });
  const br = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-proxy-server', '--ignore-certificate-errors-spki-list=' + fs.readFileSync(PA + 'tools/spki.txt', 'utf8').trim()] });
  const ctx = await br.newContext({ ...devices['iPhone 13'], deviceScaleFactor: 1 }), errs = []; await ctx.addInitScript(INIT, { noworker: +opt('noworker', 0), rebuild: +opt('rebuild', 0) });
  await ctx.addInitScript(require('./still.js')); if (opt('stills')) await ctx.addInitScript(() => { window.__ar.stillAt = [0, 2000, 5000]; }); { const a = [], b = []; row.failed = a; row.bad = b; ctx.on('requestfailed', (r) => a.push(r.url().slice(-70) + ' ' + (r.failure() || {}).errorText)); ctx.on('response', (r) => { if (r.status() >= 400) b.push(r.status() + ' ' + r.url().slice(-70)); }); } const pg = await ctx.newPage(); pg.on('pageerror', (e) => errs.push('PAGEERROR ' + e.message)); pg.on('console', (m) => { if (m.type() === 'error') errs.push(m.text().slice(0, 160)); });
  const G = [], seen = new Set(); let poll = null;
  if (CPU) { const cdp = await ctx.newCDPSession(pg), bs = await br.newBrowserCDPSession(); await cdp.send('Emulation.setCPUThrottlingRate', { rate: CPU }); const ids = (await bs.send('SystemInfo.getProcessInfo')).processInfo.filter((x) => x.type === 'renderer').map((x) => x.id);
    poll = setInterval(() => { for (const id of ids) { let l = []; try { l = fs.readdirSync('/proc/' + id + '/task'); } catch (e) { /* gone */ } for (const t of l) { if (seen.has(t)) continue; let c = ''; try { c = fs.readFileSync(`/proc/${id}/task/${t}/comm`, 'utf8'); } catch (e) { continue; } if (/^chrom|headless/i.test(c) && t !== String(id)) continue; seen.add(t); if (!/Dedicated/.test(c)) continue;
      const g = '/sys/fs/cgroup/cpu/perfab/' + t; try { fs.mkdirSync(g, { recursive: true }); fs.writeFileSync(g + '/cpu.cfs_period_us', '10000'); fs.writeFileSync(g + '/cpu.cfs_quota_us', String(Math.round(10000 / CPU))); fs.writeFileSync(g + '/tasks', t); G.push(g); } catch (e) { row.cg = e.message; } } } }, 25); }
  try {
    const L = PL[place] || (/,/.test(place) ? place.split(',').map(Number) : null);
    await pg.goto(N.base + '?autostart=1&nosave=1&q=' + q + (L ? `&lat=${L[0]}&lon=${L[1]}` : ''));
    const w = Date.now(); while (Date.now() - w < 100000 && !(await pg.evaluate(() => window.__ar && window.__ar.play).catch(() => 0))) { if (await pg.evaluate(() => { const e = document.querySelector('#error, .error, #err'); return e && !e.classList.contains('hidden') && e.offsetParent ? e.textContent : ''; }).catch(() => '')) row.dialog = true; await sleep(100); }
    const pic = async (n) => { if (!opt('pics')) return; fs.mkdirSync(opt('pics'), { recursive: true }); await pg.evaluate(() => { window.__noDraw = false; return new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))); }); await pg.screenshot({ path: path.join(opt('pics'), `${root}_${place}_${q}_${n}.png`) }); await pg.evaluate(() => { window.__noDraw = true; }); };
    await pic(0); if (opt('pics')) { await sleep(2000 - 0); await pic(2); await sleep(3000); await pic(5); }
    if (opt('stills')) { await pg.waitForFunction(() => !window.__ar.stillAt.length, null, { timeout: 60000 }); const L = await pg.evaluate(() => window.__ar.stills), f = path.join(opt('stills'), `${opt('tag', '')}${place}_${q}`); fs.mkdirSync(opt('stills'), { recursive: true }); row.stills = L.map((s) => { fs.writeFileSync(`${f}_${s.k}_${root}.png`, Buffer.from(s.url.split(',')[1], 'base64')); fs.writeFileSync(`${f}_${s.k}_${root}.json`, JSON.stringify(s.inv)); return s.at; }); }
    if (dem === 'hold') { await sleep(2000); await pg.evaluate(() => { window.__ar.watch = true; window.__ar.gap.length = 0; }); open(); }
    if (opt('wait')) await sleep(+opt('wait') * 1000);
    if (opt('frames')) await sleep(+opt('frames') * 1000);
    off = true;
    if (opt('trip')) { const [la, lo] = opt('trip').split(',').map(Number); row.trip = await pg.evaluate(async ([la, lo, unsure]) => { if (unsure) { const U = window.__tw.ui, f = U._streetSpotSteps; let k = 0; U._streetSpotSteps = function* (...a) { const v = yield* f.apply(this, a); if (++k === 2 && v) v.sure = false; return v; }; } const g = await import('./js/geo.js?v=' + (document.documentElement.innerHTML.match(/[?]v=(\d+)/) || [0, 9])[1]), p = g.lonLatToWorld(lo, la), G = window.__tw, t = performance.now(), ok = await G.ui.travel({ x: p.x, z: p.z, point: true }); return { ok, ms: Math.round(performance.now() - t), x: G.player.pos.x, z: G.player.pos.z, h: G.player.heading }; }, [la, lo, +opt('unsure', 0)]); }
    Object.assign(row, await pg.evaluate(() => { const T = window.__ar, G = window.__tw; return { play: T.play, start: T.start, left: T.left, after: T.after.map((a) => [a[0] - T.play, a[1], a[2]]), gap: T.gap, undef: T.undef || 0, tiles: T.tiles, anew: T.anew, bare: T.bare, heading: G.player.heading, foot: G.player.groundY, cam: [G.camera.position.x, G.camera.position.y, G.camera.position.z], here: (() => { let n = 0; const p = G.player.pos; for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) { const c = G.world._cellAt(p.x + i * 120, p.z + j * 120); if (c && c.meshes) n++; } return n; })(), pos: { x: G.player.pos.x, z: G.player.pos.z }, rebuilds: G.world.terrainStats.rebuilds, longest: Math.round(G.plateau.stats.msSeatNow) }; }));
  } catch (e) { row.FAILED = e.message.slice(0, 300); }
  if (poll) clearInterval(poll);
  row.ways = ways; row.errs = errs.length; row.err = errs.slice(0, 3); console.log(JSON.stringify(row)); await br.close().catch(() => {}); N.close(); await sleep(200); for (const g of G) try { fs.rmdirSync(g); } catch (e) { /* */ } process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
