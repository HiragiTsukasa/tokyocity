// The PUBLISHED game, real keys: start at the crossing with ?dense=1, walk to a shop's door and try to walk in.
// node livewalk.js <room id part> [walk|run] [door index] [extra query] [WxH]
const { chromium } = require('playwright');
(async () => {
  const S = '/tmp/claude-0/s/543019230490/scratchpad', out = S + '/rally/r2/shots/';
  const want = process.argv[2] || 'starbucks', mode = process.argv[3] || 'walk', di = +(process.argv[4] || 0), extra = process.argv[5] || '', vp = (process.argv[6] || '960x600').split('x').map(Number);
  const base = process.env.BASE || 'https://laxiel.com/tokyo-walk/';
  const b = await chromium.launch({ proxy: /^https:\/\/laxiel/.test(base) ? { server: process.env.HTTPS_PROXY } : undefined, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const ctx = await b.newContext({ viewport: { width: vp[0], height: vp[1] }, deviceScaleFactor: 1 }); const pg = await ctx.newPage();
  let errs = 0; pg.on('console', (m) => { if (m.type() == 'error') { errs++; console.log('[err]', m.text().slice(0, 200)); } }); pg.on('pageerror', (e) => { errs++; console.log('[pageerror]', e.message.slice(0, 200)); });
  const t00 = Date.now();
  await pg.goto(base + '?dense=1&lat=35.6595&lon=139.7005' + extra);
  if (!/autostart/.test(extra)) { await pg.waitForSelector('#start-btns button:not(.hidden)', { state: 'visible', timeout: 150000 }); console.log('buttons', await pg.evaluate(() => [...document.querySelectorAll('#start-btns button')].map((b) => b.id + (b.classList.contains('hidden') ? '(hidden)' : '') + ':' + b.textContent.trim()).join(' | '))); await pg.click('#start-btns button:not(.hidden)'); }
  await pg.waitForFunction(() => { const G = window.__tw; return G && G.world && G.player && G.ui && !G.ui.busy && G.world.isReadyAt(G.player.pos.x, G.player.pos.z) && !G.paused; }, null, { timeout: 150000 });
  await pg.waitForFunction(() => { const D = window.__tw.dense; return D && D.rooms && D.rooms.list && D.rooms.list.length >= 10; }, null, { timeout: 90000 }).catch(() => console.log('rooms did not come'));
  await pg.evaluate(() => { window.__fr = 0; (function f() { window.__fr++; requestAnimationFrame(f); })(); });
  const info = await pg.evaluate(() => { const G = window.__tw, D = G.dense; return { rooms: D.rooms ? D.rooms.list.map((E) => E.id + ':' + (E.open ? 'open' : 'shut') + ':' + E.doors.length).join(' ') : 'none', p: [+G.player.pos.x.toFixed(1), +G.player.pos.z.toFixed(1)], shown: D.shown, noRooms: D.noRooms, dead: D.dead }; });
  console.log('ready after', ((Date.now() - t00) / 1000).toFixed(0), 's', JSON.stringify(info));
  // trials: "<room id>:<door>:<walk|run>" ..., each one straight from the arrival point towards a point 1.5 m behind the door
  const trials = want.split(',').map((t) => t.split(':'));
  const home = await pg.evaluate(() => { const P = window.__tw.player; return { x: P.pos.x, z: P.pos.z, y: P.groundY }; });
  const look = (id, di, aim) => pg.evaluate(([id, di, aim]) => { const G = window.__tw, D = G.dense, P = G.player, E = D.rooms.list.find((e) => e.id === id), d = E.doors[di]; const wx = E.ax + d.x, wz = E.az + d.z; const n = (P.pos.x - wx) * d.nx + (P.pos.z - wz) * d.nz, s = (P.pos.x - wx) * -d.nz + (P.pos.z - wz) * d.nx; const tx = wx + d.nx * aim, tz = wz + d.nz * aim; G.followCam.yaw = Math.atan2(tx - P.pos.x, -(tz - P.pos.z)); return { n: +n.toFixed(2), s: +s.toFixed(2), x: +P.pos.x.toFixed(2), z: +P.pos.z.toFixed(2), open: !!E.open, w: +d.w.toFixed(2), thick: +d.thick.toFixed(2), fr: window.__fr, dist: +Math.hypot(tx - P.pos.x, tz - P.pos.z).toFixed(2) }; }, [id, di, aim]);
  await pg.mouse.click(vp[0] / 2, vp[1] / 2).catch(() => {});
  let k = 0;
  for (const [id, dis, how] of trials) {
    const di = +dis; if (Date.now() - t00 > 200000) { console.log('no time left for', id, di); continue; }
    if (k++) await pg.evaluate((h) => { const G = window.__tw; G.player.teleport(h.x, h.z, 0, h.y); }, home);
    await pg.waitForTimeout(400);
    let st = await look(id, di, -1.5); const st0 = st;
    if (how === 'run') await pg.keyboard.down('ShiftLeft');
    await pg.keyboard.down('KeyW');
    let t0 = Date.now(), last = st.dist, lastT = Date.now(), trace = [];
    while (Date.now() - t0 < 80000) { await pg.waitForTimeout(140); st = await look(id, di, -1.5); trace.push(st.n + '/' + st.s); if (st.n < -st.thick - 1.0 && Math.abs(st.s) < st.w / 2 + 3) break; if (st.dist < last - 0.04) { last = st.dist; lastT = Date.now(); } if (Date.now() - lastT > 5000) break; }
    await pg.keyboard.up('KeyW'); if (how === 'run') await pg.keyboard.up('ShiftLeft');
    const inn = st.n < -st.thick - 1.0;
    console.log(inn ? 'WALKED IN' : 'STOPPED  ', id, 'door', di, how, 'from n/s', st0.n + '/' + st0.s, 'w', st.w, 'thick', st.thick, 'after', ((Date.now() - t0) / 1000).toFixed(0), 's; end n/s', st.n + '/' + st.s, 'at', st.x, st.z, '; last n/s:', trace.slice(-46).filter((v, i) => i % 5 === 0).join(' '));
    if (!inn) {
      await pg.screenshot({ path: out + 'direct_' + id + '_' + di + '_stop.jpg', type: 'jpeg', quality: 70 });
      const diag = await pg.evaluate(([id, di]) => { const G = window.__tw, D = G.dense, P = G.player, W = G.world, E = D.rooms.list.find((e) => e.id === id), d = E.doors[di], r = P.radius || 0.3, y = P.groundY; const wx = E.ax + d.x, wz = E.az + d.z, tx = wx - d.nx * 1.5, tz = wz - d.nz * 1.5, l = Math.hypot(tx - P.pos.x, tz - P.pos.z), sx = (tx - P.pos.x) / l * 0.14, sz = (tz - P.pos.z) / l * 0.14; let h; try { h = D.rooms.hop(P.pos.x, P.pos.z, sx, sz, r, y); } catch (e) { h = 'throws ' + e.message; } const f = D.rooms._find(P.pos.x, P.pos.z, y), f2 = D.rooms._find(P.pos.x + sx, P.pos.z + sz, y); let c; try { c = W.collide(P.pos.x + sx, P.pos.z + sz, r, y); } catch (e) { c = 'throws'; } const fmt = (q) => q && q.x !== undefined ? { dx: +(q.x - P.pos.x).toFixed(3), dz: +(q.z - P.pos.z).toFixed(3), stop: q.stop } : q; return { r, y: +(+y).toFixed(2), seat: +E.seat.toFixed(2), terr: +W.terrainY(P.pos.x, P.pos.z).toFixed(2), step: [+sx.toFixed(3), +sz.toFixed(3)], hop: h === undefined ? 'undef' : fmt(h), find: f ? f.id : null, findNext: f2 ? f2.id : null, collide: fmt(c), blockedTowardsDoorPlane: [0.1, 0.3, 0.6, 1, 1.5, 2, 3].map((k) => +W.isBlocked(P.pos.x - d.nx * k, P.pos.z - d.nz * k, r, false, y)).join(''), blockedOnWay: [0.14, 0.3, 0.6, 1, 1.5, 2, 3].map((k) => +W.isBlocked(P.pos.x + sx / 0.14 * k, P.pos.z + sz / 0.14 * k, r, false, y)).join('') }; }, [id, di]);
      console.log('  diag', JSON.stringify(diag));
    }
  }
  console.log('errors', errs); await b.close();
})();
