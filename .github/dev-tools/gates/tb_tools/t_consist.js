// Consistency of the real buildings on the terrain after a boot (and optionally after walking on):
//  boxes   every mesh's bounding box / sphere contains what it draws (culling) and is not loose
//  shown   meshes with something to draw are visible, fades have ended, empty meshes are hidden
//  seats   seating every building again from scratch changes nothing (the sliced / kept / pre-seat paths agree)
//  gaps    no wall foot above the ground without a foundation wall under it; no model wholly under the ground
//  ground  buildings without ground or on stand-in ground only where no final cell is drawn
// usage: node t_consist.js <name> <place|lat,lon> [--q mid] [--mobile] [--lite 0|1] [--walk secs]
const { start, checker } = require('/tmp/claude-0/s/543019230490/scratchpad/gate/tools/g.js');
const P = require('/tmp/claude-0/s/543019230490/scratchpad/tg/tools/places.js');
const a = process.argv.slice(2), name = a[0], place = a[1];
const opt = (k, d) => { const i = a.indexOf('--' + k); return i >= 0 ? a[i + 1] : d; };
(async () => {
  const [lat, lon] = P[place] || place.split(',').map(Number);
  const H = await start({ mobile: a.includes('--mobile') });
  const C = checker('consistency-' + name);
  try {
    const lite = opt('lite', null);
    await H.boot(`autostart=1&nosave=1&q=${opt('q', 'mid')}&plateau=1&lat=${lat}&lon=${lon}` + (lite != null ? '&lite=' + lite : ''), 300000);
    await H.settle(300000, 5);
    const walk = +opt('walk', 0);
    if (walk) {
      await H.page.evaluate((secs) => new Promise((res) => { const G = window.__tw, pl = G.player, x0 = pl.pos.x, z0 = pl.pos.z, T0 = performance.now(); const iv = setInterval(() => { const s = (performance.now() - T0) / 1000; if (s >= secs) { clearInterval(iv); res(); return; } pl.teleport(x0 + 14 * s, z0 - 9 * s, 1); }, 250); }), walk);
      await H.settle(300000, 5);
    }
    await H.page.waitForTimeout(2500);
    const r = await H.page.evaluate(() => {
      const G = window.__tw, pl = G.plateau, w = G.world, out = { tiles: pl._shown.length, meshes: 0, buildings: 0, lod1Tiles: 0, boxBad: [], boxLoose: 0, looseMax: 0, visBad: [], fadeBad: 0, gapBad: [], buried: [], lostGround: [], reseatChanged: [], skirts: pl.stats.skirts, skirtCut: pl.stats.skirtCut, seating: pl.seating(), dirty: pl._seatDirty.size, queue: pl._queue.length };
      for (const t of pl._shown) {
        if (!t.textured) out.lod1Tiles++;
        // boxes
        for (let k = 0; k < t.meshes.length; k++) {
          const m = t.meshes[k], geo = m.geometry, P = geo.attributes.position.array, idx = geo.index ? geo.index.array : null, bb = geo.boundingBox, bs = geo.boundingSphere;
          const first = geo.drawRange.start, n = idx ? idx.length : P.length / 3;
          let x0 = Infinity, y0 = Infinity, z0 = Infinity, x1 = -Infinity, y1 = -Infinity, z1 = -Infinity, cnt = 0;
          for (let q = first; q < n; q++) { const v = idx ? idx[q] : q, x = P[v * 3], y = P[v * 3 + 1], z = P[v * 3 + 2]; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; if (z < z0) z0 = z; if (z > z1) z1 = z; cnt++; }
          out.meshes++;
          const empty = cnt === 0;
          if (empty !== !!m.userData.empty && !(empty && !m.visible)) out.visBad.push([t.key, k, 'empty flag', empty, !!m.userData.empty]);
          if (!empty && !m.visible) out.visBad.push([t.key, k, 'hidden but has geometry', t.fading]);
          if (empty && m.visible) out.visBad.push([t.key, k, 'visible but empty']);
          const f = m.material.userData.fade; if (f && f.value < 1) out.fadeBad++;
          if (empty) continue;
          const e = 0.03;
          if (x0 < bb.min.x - e || y0 < bb.min.y - e || z0 < bb.min.z - e || x1 > bb.max.x + e || y1 > bb.max.y + e || z1 > bb.max.z + e) out.boxBad.push([t.key, k, 'outside box', +(bb.min.y - y0).toFixed(2), +(y1 - bb.max.y).toFixed(2), +(bb.min.x - x0).toFixed(2), +(x1 - bb.max.x).toFixed(2), +(bb.min.z - z0).toFixed(2), +(z1 - bb.max.z).toFixed(2)]);
          const loose = Math.max(y0 - bb.min.y, bb.max.y - y1); if (loose > 1) { out.boxLoose++; if (loose > out.looseMax) out.looseMax = +loose.toFixed(2); }
          const r = Math.hypot(Math.max(Math.abs(x0 - bs.center.x), Math.abs(x1 - bs.center.x)), Math.max(Math.abs(y0 - bs.center.y), Math.abs(y1 - bs.center.y)), Math.max(Math.abs(z0 - bs.center.z), Math.abs(z1 - bs.center.z)));
          if (r > bs.radius + 0.05) out.boxBad.push([t.key, k, 'outside sphere', +(r - bs.radius).toFixed(2)]);
        }
        // gaps / buried / ground
        const B = t.bld, nb = B.length / 12, sk = t.skirt;
        // foundation walls present per wall line: gather the quads written (by position match of their top edge)
        const have = new Set();
        if (sk) { const Pm = t.meshes[sk.k].geometry.attributes.position.array; for (let q = sk.cap - sk.used; q < sk.cap; q++) { const o = q * 18; have.add(Math.round(Pm[o + 3] * 20) + ',' + Math.round(Pm[o + 5] * 20)); } }
        for (let i = 0; i < nb; i++) {
          const o = i * 12, cv = t.cv ? t.cv[i] : 0;
          out.buildings++;
          let glo = Infinity, ghi = -Infinity;
          for (let k = B[o + 8], e = k + B[o + 9]; k < e; k++) {
            const lo = t.runLo[k], hi = t.runHi[k]; if (lo < glo) glo = lo; if (hi > ghi) ghi = hi;
            if (cv >= 2) continue;
            const foot = t.seat[i] + t.segb[k];
            if (lo < Infinity && foot - lo > 0.05 && sk && !have.has(Math.round(t.segs[k * 4] * 20) + ',' + Math.round(t.segs[k * 4 + 1] * 20))) out.gapBad.push([t.key, i, +(foot - lo).toFixed(2)]);
          }
          if (ghi > -Infinity && t.seat[i] + B[o + 4] < glo - 0.3 && B[o + 4] >= 2.2) out.buried.push([t.key, i, +(glo - t.seat[i] - B[o + 4]).toFixed(2), +B[o + 4].toFixed(1)]);
          if (t.how[i] === 0 || t.how[i] === 3) { const c = w.cellAt(B[o + 5], B[o + 6]); if (c && c.terrainQuality === 3 && t.how[i] === 0) out.lostGround.push([t.key, i, t.how[i]]); }
        }
      }
      // from scratch
      for (const t of pl._shown) {
        const before = Float32Array.from(t.seat), how = Uint8Array.from(t.how);
        t.sd.fill(1); pl._seat(t, false, 0);
        for (let i = 0; i < before.length; i++) if (Math.abs(before[i] - t.seat[i]) > 0.005 || how[i] !== t.how[i]) out.reseatChanged.push([t.key, i, +before[i].toFixed(3), +t.seat[i].toFixed(3), how[i], t.how[i]]);
      }
      for (const k of ['boxBad', 'visBad', 'gapBad', 'buried', 'lostGround', 'reseatChanged']) { out[k + 'N'] = out[k].length; out[k] = out[k].slice(0, 6); }
      return out;
    });
    C.note('tiles / meshes / buildings / LOD1 or shape-only tiles', [r.tiles, r.meshes, r.buildings, r.lod1Tiles]);
    C.note('seating', r.seating);
    C.ok(r.tiles > 0 && r.buildings > 0, 'real buildings are shown', { tiles: r.tiles });
    C.ok(r.boxBadN === 0, 'every culling box and sphere contains what the mesh draws', { n: r.boxBadN, first: r.boxBad });
    C.note('boxes looser than 1 m in height', { n: r.boxLoose, max: r.looseMax });
    C.ok(r.visBadN === 0 && r.fadeBad === 0, 'meshes with geometry are visible, fades have ended, empty meshes are hidden', { n: r.visBadN, first: r.visBad, fading: r.fadeBad });
    C.ok(r.reseatChangedN === 0 && r.dirty === 0, 'seating every building again from scratch changes nothing', { n: r.reseatChangedN, first: r.reseatChanged, dirty: r.dirty });
    C.ok(r.gapBadN === 0 && r.skirtCut === 0, 'no wall foot above the ground without a foundation wall', { n: r.gapBadN, first: r.gapBad, skirts: r.skirts, cut: r.skirtCut });
    C.ok(r.buriedN === 0, 'no model wholly under the ground', { n: r.buriedN, first: r.buried });
    C.ok(r.lostGroundN === 0, 'no building without ground where a final cell is drawn', { n: r.lostGroundN, first: r.lostGround });
  } catch (e) { C.ok(false, 'exception: ' + e.message.slice(0, 300)); }
  C.ok(H.log.errors.length === 0, 'no console / page errors', H.log.errors.slice(0, 5));
  const res = C.done();
  await H.close();
  process.exit(res.fail ? 1 : 0);
})();
