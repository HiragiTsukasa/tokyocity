// Memory: 8 fast travels (4 places × 2 rounds) and 10 open/close cycles of the 全体地図.   usage: node t_mem.js mobile|desktop [q] [extra query]
const fs = require('fs'), path = require('path');
const { start, checker, GATE } = require('./g.js');
const { flows, HELPERS } = require('./flows.js');
const mode = process.argv[2] || 'mobile', mobile = mode === 'mobile', q = process.argv[3] || 'mid', extra = process.argv[4] || 'lite=0';
(async () => {
  const H = await start({ mobile, init: HELPERS, viewport: mobile ? undefined : { width: 960, height: 540 } });
  const C = checker('memory-' + mode + '-' + q);
  const pg = H.page, F = flows(H, mobile), rows = [];
  const measure = async (label) => {
    await pg.waitForTimeout(500);
    const h = await H.heap();
    let hu = {}; try { hu = await H.cdp.send('Runtime.getHeapUsage'); } catch (e) { /* older browser */ }
    const g = await pg.evaluate(() => { const G = window.__tw, i = G.renderer.info, p = G.plateau; let objs = 0, meshes = 0; G.scene.traverse((o) => { objs++; if (o.isMesh) meshes++; });
      const ws = (window.__workers || []); let alive = 0; for (const w of ws) if (w.alive) alive++;
      return { geo: i.memory.geometries, tex: i.memory.textures, programs: i.programs ? i.programs.length : 0, objs, meshes, cells: G.world.cells.size, tiles: G.world._tiles ? G.world._tiles.size : 0, plTiles: p ? p.tiles.size : 0, plTexMB: p ? +p.stats.texMB.toFixed(1) : 0, plRawMB: p && p.stats.rawMB != null ? +p.stats.rawMB.toFixed(1) : null, gl: window.__glLive().length, glAll: window.__glAll().length, workers: alive, workersEver: ws.length, lib: typeof window.maplibregl, scripts: document.scripts.length, links: document.querySelectorAll('link[rel=stylesheet],style').length, mapNodes: document.querySelectorAll('#map-canvas *').length, toasts: document.querySelectorAll('#toasts .toast').length }; });
    const r = Object.assign({ label, heapMB: h.heapMB, bufMB: hu.backingStorageSize != null ? +(hu.backingStorageSize / 1048576).toFixed(1) : null, nodes: h.nodes, listeners: h.listeners, docs: h.docs }, g);
    rows.push(r); console.log('NOTE ' + JSON.stringify(r));
    return r;
  };
  try {
    await H.boot(`autostart=1&nosave=1&q=${q}&${extra}`); await H.settle(240000, 5);
    await measure('start 東京駅');
    const places = [['shinjuku', '新宿区'], ['shibuya', '渋谷区'], ['setagaya', '世田谷区'], ['tokyo', '千代田区']];
    const at = {};
    for (let round = 1; round <= 2; round++) for (const [id, ward] of places) {
      await F.openMenu('travel');
      await pg.fill('#travel-filter', id === 'tokyo' ? 'toukyou' : id); await pg.waitForTimeout(400);
      await F.press(`#travel-list [data-st="${id}"]`);
      await F.tripDone(); await H.settle(240000, 5);
      const w = await F.where();
      if (!w.hudWard.includes(ward)) C.ok(false, `arrived in ${ward}`, w.hudWard);
      (at[id] = at[id] || []).push(await measure(`round ${round} ${id}`));
    }
    // each place: the second visit must look like the first
    for (const [id] of places) {
      const [a, b] = at[id];
      const dHeap = b.heapMB - a.heapMB, dBuf = (b.bufMB || 0) - (a.bufMB || 0);
      C.ok(dHeap < Math.max(12, a.heapMB * 0.15), `${id}: JS heap on the 2nd visit ${b.heapMB} MB vs ${a.heapMB} MB on the 1st (${dHeap >= 0 ? '+' : ''}${dHeap.toFixed(1)} MB)`);
      C.ok(dBuf < Math.max(40, (a.bufMB || 0) * 0.2), `${id}: array buffers ${b.bufMB} MB vs ${a.bufMB} MB (${dBuf >= 0 ? '+' : ''}${dBuf.toFixed(1)} MB)`);
      C.ok(Math.abs(b.geo - a.geo) <= Math.max(12, a.geo * 0.1) && Math.abs(b.tex - a.tex) <= Math.max(8, a.tex * 0.1), `${id}: GPU objects the same: geometries ${a.geo} → ${b.geo}, textures ${a.tex} → ${b.tex}, PLATEAU textures ${a.plTexMB} → ${b.plTexMB} MB`);
      C.ok(Math.abs(b.nodes - a.nodes) <= 40 && b.listeners - a.listeners <= 10, `${id}: DOM nodes ${a.nodes} → ${b.nodes}, event listeners ${a.listeners} → ${b.listeners}`);
      C.ok(b.gl === 1 && b.workers === a.workers && b.objs <= a.objs * 1.15 + 30, `${id}: 1 WebGL context, ${b.workers} workers, scene objects ${a.objs} → ${b.objs}`);
    }
    const afterTravel = rows[rows.length - 1];
    // ---- 10 × open the map, look around, choose a point, close
    const cyc = [];
    for (let i = 1; i <= 10; i++) {
      if (i % 2) await F.openMapFromMenu(); else await F.openMapFromMinimap();
      await F.mapIdle();
      if (i === 1) { const m = await measure('map open'); C.ok(m.gl === 2 && m.lib === 'object', 'while the map is open: 2 WebGL contexts, library loaded', { gl: m.gl, workers: m.workers }); }
      const vw = pg.viewportSize();
      if (mobile) { await H.drag(vw.width * 0.5, vw.height * 0.5, vw.width * 0.5 - 90, vw.height * 0.5 + 60, 8); } else { await pg.mouse.move(vw.width * 0.5, vw.height * 0.5); await pg.mouse.down(); await pg.mouse.move(vw.width * 0.5 - 90, vw.height * 0.5 + 60, { steps: 8 }); await pg.mouse.up(); }
      await F.mapIdle();
      await F.pressXY(Math.round(vw.width * 0.45), Math.round(vw.height * 0.42), 900);      // choose a point: the map glides and zooms in
      await F.mapIdle();
      await F.closeMap();
      cyc.push(await measure('map cycle ' + i));
    }
    const c2 = cyc[1], c10 = cyc[9];
    C.ok(cyc.every((c) => c.gl === 1 && c.lib === 'undefined' && c.mapNodes === 0), 'after every close: 1 WebGL context, the library is gone from memory, the map container is empty', cyc.map((c) => [c.gl, c.lib, c.mapNodes]));
    C.ok(cyc.every((c) => c.workers === afterTravel.workers), `after every close: the map's workers are gone (${afterTravel.workers} workers as before)`, cyc.map((c) => c.workers));
    C.ok(c10.heapMB - c2.heapMB < 6, `JS heap after the 10th cycle ${c10.heapMB} MB vs ${c2.heapMB} MB after the 2nd (${(c10.heapMB - c2.heapMB).toFixed(1)} MB; before any map ${afterTravel.heapMB} MB)`);
    C.ok((c10.bufMB || 0) - (c2.bufMB || 0) < 10, `array buffers after the 10th cycle ${c10.bufMB} MB vs ${c2.bufMB} MB after the 2nd`);
    C.ok(c10.nodes - c2.nodes <= 10 && c10.listeners - c2.listeners <= 4, `DOM nodes ${c2.nodes} → ${c10.nodes}, event listeners ${c2.listeners} → ${c10.listeners} between the 2nd and the 10th cycle (before any map: ${afterTravel.nodes} / ${afterTravel.listeners})`);
    C.ok(c10.scripts === c2.scripts && c10.links === c2.links, `script and style elements do not pile up (${c2.scripts}/${c2.links} → ${c10.scripts}/${c10.links})`);
    C.ok(c10.geo === afterTravel.geo && c10.tex === afterTravel.tex && c10.objs === afterTravel.objs, `the 3D scene is untouched by the map: geometries ${afterTravel.geo} → ${c10.geo}, textures ${afterTravel.tex} → ${c10.tex}, objects ${afterTravel.objs} → ${c10.objs}`);
    const w = await F.where();
    C.ok(!w.paused && !w.noRender && w.ready, 'the game runs on afterwards', { paused: w.paused, noRender: w.noRender });
  } catch (e) { C.ok(false, 'exception: ' + e.message.slice(0, 400)); try { await H.shot(path.join(GATE, 'shots', `mem_${mode}_FATAL.png`)); } catch (e2) { /* */ } }
  C.ok(H.log.errors.length === 0, 'no console / page errors', H.log.errors.slice(0, 6));
  C.ok(H.log.warns.length === 0, 'no console warnings', H.log.warns.slice(0, 6));
  const r = C.done(); r.rows = rows;
  fs.writeFileSync(path.join(GATE, 'out', `mem_${mode}_${q}.json`), JSON.stringify(r, null, 1));
  await H.close();
  process.exit(r.fail ? 1 : 0);
})();
