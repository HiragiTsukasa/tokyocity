// arrive.js [desktop] : arrivals through the real UI (list, map picker, train) at varied places; measured against the drawn triangles.
const fs = require('fs'); const S = '/tmp/claude-0/s/543019230490/scratchpad';
const { start } = require(S + '/gate/tools/g.js'), { flows, HELPERS } = require(S + '/gate/tools/flows.js');
const mobile = !process.argv.includes('desktop'), only = (process.argv.find((v) => v.startsWith('--only=')) || '').slice(7).split(',').filter(Boolean);
const CASES = [
  ['list', '日暮里'], ['list', '王子'], ['list', '上中里'], ['list', '御茶ノ水'], ['list', '等々力'], ['list', '高尾山口'], ['list', '鳩ノ巣'], ['list', '御嶽'],
  ['lm', '東京タワー'], ['lm', '等々力渓谷'], ['lm', '奥多摩湖'], ['lm', 'お台場海浜公園'], ['lm', '皇居 二重橋前'],
  ['map', '夢の島 (reclaimed)', 35.6502, 139.8262], ['map', '隅田川 middle of the river', 35.6893, 139.7905], ['map', '市ヶ谷の堀 moat', 35.6928, 139.7378], ['map', '多摩丘陵 hillside 桜ヶ丘', 35.6428, 139.4462], ['map', '氷川渓谷 奥多摩 river', 35.8078, 139.0982], ['map', '青梅 mountain 御岳山', 35.7829, 139.1498], ['map', '葛西海浜公園 beach', 35.6379, 139.8590], ['map', '六郷 riverbank 多摩川', 35.5452, 139.7135],
  ['train', '御茶ノ水', '飯田橋', '中央・総武線'], ['train', '青梅', '奥多摩', '青梅線'], ['train', '北野', '高尾山口', '高尾線'],
];
(async () => {
  const H = await start({ mobile, init: HELPERS + fs.readFileSync(__dirname + '/page.js', 'utf8') }), pg = H.page, F = flows(H, mobile), rows = [];
  const lively = async (f) => { await pg.evaluate(() => { window.__live = true; window.__frames = 0; }); for (let w = 0; w < 60; w++) { await pg.waitForTimeout(120); if ((await pg.evaluate(() => window.__frames)) >= 3) break; } await H.shot(f); await pg.evaluate(() => { window.__live = false; }); };
  const measure = async (label, tx, tz) => pg.evaluate(async ([label, tx, tz]) => {
    const G = window.__tw, W = G.world, P = G.player, C = G.followCam, rw = window.__rw, x = P.pos.x, z = P.pos.z, y = P.groundY, cam = G.camera.position;
    const top = rw.top(x, z, y - 3, y + 0.6), body = rw.layers(x, z, y + 0.35, y + 1.65), over = rw.layers(x, z, y + 1.7, y + 60).filter((l) => l.up <= 0);
    // walls round about (1 m above the feet), real 8 directions
    const wall = []; for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4, w = rw.seg([x, y + 1, z], [x + Math.sin(a) * 30, y + 1, z - Math.cos(a) * 30], { names: ['elevated', 'buildings', 'plateau'] }); wall.push(w ? +w.d.toFixed(1) : 99); }
    // free walking with the real step
    const fd = []; let max = 0; for (let k = 0; k < 16; k++) { const a = k * Math.PI / 8; let px = x, pz = z, py = P.terrainY, d = 0; for (let s = 0; s < 150; s++) { const n = P._hop(px, pz, Math.sin(a) * 0.2, -Math.cos(a) * 0.2, py); if (!n || Math.hypot(n.x - px, n.z - pz) < 0.05) break; px = n.x; pz = n.z; py = n.y; d += 0.2; } fd.push(+d.toFixed(0)); max = Math.max(max, d); }
    const above = rw.layers(cam.x, cam.z, cam.y - 0.05, cam.y + 80), low = above[above.length - 1];
    const c = [cam.x, cam.y, cam.z], h1 = rw.seg(c, [x, y + 1.5, z], { back: 0.25 }), h2 = h1 && rw.seg(c, [x, y + 0.9, z], { back: 0.25 });
    // inside a building? count the faces of real models above the head
    const lid = rw.seg([x, y + 1.8, z], [x, y + 80, z], { names: ['buildings', 'plateau'] });
    // the way ahead of the player: distance to the first wall in the direction in which he looks
    const f = P.heading, look = rw.seg([x, y + 1.4, z], [x + Math.sin(f) * 60, y + 1.4, z - Math.cos(f) * 60], {});
    let lane = null; for (const cc of W.cells.values()) for (const r of cc.roads) { if (r.tunnel || r.elev || ['path', 'service', 'rail', 'transit'].includes(r.cls)) continue; const p = r.pts; for (let i = 0; i + 3 < p.length; i += 2) { const ax = p[i], az = p[i + 1], ex = p[i + 2] - ax, ez = p[i + 3] - az, l = ex * ex + ez * ez || 1, t = Math.max(0, Math.min(1, ((x - ax) * ex + (z - az) * ez) / l)), d = Math.hypot(ax + ex * t - x, az + ez * t - z) - r.width / 2; if (d < -0.3 && (!lane || d < lane[0])) lane = [+d.toFixed(1), r.cls, r.name || '-']; } }
    const geo = await import('./js/geo.js?' + (globalThis.VQ || 'v=4')), ll = geo.worldToLonLat(x, z);
    return { label, hud: document.getElementById('hud-place') ? document.getElementById('hud-place').textContent.trim().replace(/\s+/g, ' ') : '', x: +x.toFixed(1), z: +z.toFixed(1), y: +y.toFixed(2), lat: +ll.lat.toFixed(5), lon: +ll.lon.toFixed(5), dist: tx === null ? null : Math.round(Math.hypot(x - tx, z - tz)), gap: top === top ? +(y - top).toFixed(3) : 'NO FLOOR', body: body.length ? [body[0].name, +(body[0].y - y).toFixed(2)] : 0, over: over.length ? +(over[over.length - 1].y - y).toFixed(1) : 0, wet: W._wetAt(x, z), blocked: W.isBlocked(x, z, 0.35, true, P.terrainY), wall: Math.min(...wall), wallsNear: wall.filter((d) => d < 1.2).length, free: fd.filter((d) => d >= 5).length, freeMax: +max.toFixed(0), camUnder: low && low.up > 0 ? [low.name, +(low.y - cam.y).toFixed(2)] : 0, hidden: h1 && h2 ? [h1.name, +h1.d.toFixed(1)] : 0, boom: +C._cur.toFixed(1), lift: +(C._lift || 0).toFixed(2), inside: lid ? [lid.name, +lid.d.toFixed(1)] : 0, look: look ? [+look.d.toFixed(1), look.name] : '>60', lane, toasts: (window.__toasts || []).slice(-2) };
  }, [label, tx, tz]);
  try {
    await H.boot('autostart=1&nosave=1&q=mid&plateau=1'); await pg.evaluate(() => { const G0 = window.__tw, R = G0.renderer, r0 = R.render.bind(R); window.__live = false; window.__frames = 0; R.render = (s, c) => { if (window.__live) r0(s, c); else { s.updateMatrixWorld(); c.updateMatrixWorld(); } window.__frames++; }; const G = window.__tw, t = G.ui.toast && G.ui.toast.bind(G.ui); if (t) { window.__toasts = []; G.ui.toast = (m, ...a) => { window.__toasts.push(m); return t(m, ...a); }; } });
    let i = 0;
    for (const c of CASES) {
      i++; if (only.length && !only.includes(String(i))) continue;
      const label = i + ' ' + c[0] + ' ' + c[1] + (c[0] === 'train' ? '→' + c[2] : ''), t0 = Date.now(); let tx = null, tz = null, note = null;
      try {
        await pg.evaluate(() => { window.__toasts = []; });
        if (c[0] === 'list') { await F.openMenu('travel'); await pg.fill('#travel-filter', c[1]); await pg.waitForTimeout(300); [tx, tz] = await pg.evaluate((n) => { const s = window.__tw.rail.stations.find((s) => s.name === n); return [s.x, s.z]; }, c[1]); const k = await pg.evaluate((n) => { const L = [...document.querySelectorAll('#travel-list .trow')]; return L.findIndex((b) => b.textContent.trim().startsWith(n + '駅')); }, c[1]); await F.press(`#travel-list .trow >> nth=${Math.max(0, k)}`); await F.tripDone(); }
        else if (c[0] === 'lm') { await F.openMenu('travel'); await pg.fill('#travel-filter', ''); await pg.waitForTimeout(200); if (!(await pg.evaluate(() => !!document.querySelector('#travel-list [data-acc="lm"]').closest('.tacc').classList.contains('open')))) await F.press('#travel-list [data-acc="lm"]', { wait: 500 }); const id = await pg.evaluate((n) => { const l = [...document.querySelectorAll('#travel-list .tacc.open [data-lm]')].find((e) => e.textContent.includes(n)); return l ? l.dataset.lm : null; }, c[1]); [tx, tz] = await pg.evaluate((id) => { const l = window.__tw.places.landmarkById(id); return [l.x, l.z]; }, id); await F.press(`#travel-list .tacc.open [data-lm="${id}"]`); await F.tripDone(); }
        else if (c[0] === 'map') { await F.openMapFromMinimap(); await F.mapJump(c[3], c[2], 15.6); await F.mapTap(c[3], c[2]); const s = await F.sheet(); note = [s.title, s.note, s.disabled]; [tx, tz] = await pg.evaluate(async ([lat, lon]) => { const g = await import('./js/geo.js?' + (globalThis.VQ || 'v=4')), p = g.lonLatToWorld(lon, lat); return [p.x, p.z]; }, [c[2], c[3]]); if (s.disabled) { console.log(label, 'REFUSED', JSON.stringify(note)); await F.closeMap(); continue; } await F.press('#ms-go', { wait: 60 }); await F.tripDone(300000); }
        else { // train: travel to the station first (list), then board with the button
          await F.openMenu('travel'); await pg.fill('#travel-filter', c[1]); await pg.waitForTimeout(300); const k = await pg.evaluate((n) => { const L = [...document.querySelectorAll('#travel-list .trow')]; return L.findIndex((b) => b.textContent.trim().startsWith(n + '駅')); }, c[1]); await F.press(`#travel-list .trow >> nth=${Math.max(0, k)}`); await F.tripDone(); await pg.waitForTimeout(500);
          [tx, tz] = await pg.evaluate((n) => { const s = window.__tw.rail.stations.find((s) => s.name === n); return [s.x, s.z]; }, c[2]);
          await F.press('#btn-board'); const li = await pg.evaluate((n) => [...document.querySelectorAll('#train-body .lrow')].findIndex((b) => b.textContent.includes(n)), c[3]); if (li < 0) { console.log(label, 'LINE NOT LISTED', await pg.evaluate(() => [...document.querySelectorAll('#train-body .lrow')].map((b) => b.querySelector('b').textContent).join(','))); await F.press('#train .btn-close'); continue; }
          await F.press(`#train-body .lrow >> nth=${li}`, { wait: 500 }); const di = await pg.evaluate((n) => [...document.querySelectorAll('#train-body .drow')].findIndex((r) => r.querySelector('b').textContent.startsWith(n)), c[2]); await F.press(`#train-body .drow >> nth=${di}`, { wait: 900 }); try { await F.press('#btn-skip', { wait: 200 }); } catch (e) { /* no skip */ } await F.tripDone(240000, 1000); }
        const T1 = Date.now(); const a = await measure(label, tx, tz); const f = `${S}/rw/shots/arr_${mobile ? 'm' : 'd'}_${String(i).padStart(2, '0')}.png`; await lively(f);
        const set = await H.settle(60000, 2); await pg.waitForTimeout(800); const b = await measure(label, tx, tz); await lively(f.replace('.png', 'b.png'));
        // a few steps with the real stick, straight on
        const x0 = 90, y0 = 560, s0 = await pg.evaluate(() => [window.__tw.player.pos.x, window.__tw.player.pos.z]); if (mobile) { await H.touch('touchStart', [[x0, y0]]); for (let q = 1; q <= 4; q++) await H.touch('touchMove', [[x0, y0 - q * 14]]); await pg.waitForTimeout(3000); await H.touch('touchEnd', []); } else { await pg.keyboard.down('KeyW'); await pg.waitForTimeout(3000); await pg.keyboard.up('KeyW'); }
        const s1 = await pg.evaluate(() => [window.__tw.player.pos.x, window.__tw.player.pos.z]); const walked = +Math.hypot(s1[0] - s0[0], s1[1] - s0[1]).toFixed(1);
        rows.push({ a, b, walked, note, ms: T1 - t0 }); console.log(JSON.stringify(a)); const D = {}; for (const k in b) if (JSON.stringify(b[k]) !== JSON.stringify(a[k])) D[k] = b[k]; console.log('    ', (T1 - t0) + ' ms', 'settled', set, 'later', JSON.stringify(D), 'walked 3 s:', walked, note ? JSON.stringify(note) : '');
      } catch (e) { console.log(label, 'FAILED', e.message.slice(0, 300)); await H.shot(`${S}/rw/shots/arr_fail_${i}.png`); await pg.evaluate(() => { const c = document.querySelector('#menu .btn-close'); if (window.__tw.ui._open === 'menu' && c) c.click(); }); }
    }
  } catch (e) { console.log('EXC', e.stack.slice(0, 500)); }
  console.log('errors', H.errs().length, H.errs().slice(0, 4).join(' | ')); fs.writeFileSync(S + '/rw/out/arrive.json', JSON.stringify(rows)); await H.close(); process.exit(0);
})();
