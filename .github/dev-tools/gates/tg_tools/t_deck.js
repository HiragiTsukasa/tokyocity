// elevated motorway decks against the ground: clearance of the drawn structure, deck height against the stored profile,
// cars on decks. usage: node t_deck.js place,place… [--q high]
const G = require('/tmp/claude-0/s/543019230490/scratchpad/gate/tools/g.js'), P = require('./places.js');
const q = process.argv.includes('--q') ? process.argv[process.argv.indexOf('--q') + 1] : 'mid';
(async () => {
  for (const place of process.argv[2].split(',')) {
    const [lat, lon] = P[place]; const H = await G.start({ mobile: true });
    try {
      await H.boot(`autostart=1&nosave=1&q=${q}&plateau=0&lat=${lat}&lon=${lon}`, 240000); await H.settle(180000, 4);
      await H.page.waitForTimeout(6000);
      const r = await H.page.evaluate(() => {
        const G = window.__tw, w = G.world, T = G.traffic;
        const out = { cellsWithDeck: 0, deckRoads: 0, deckPts: 0, relMin: Infinity, relMax: 0, clearMin: Infinity, clearMed: 0, underGround: 0, profileVsGroundMax: 0, verts: 0, vertBelowGround: 0, vertDeepest: 0, hist: {} };
        const clr = [];
        for (const c of w.cells.values()) {
          let any = false;
          for (const rd of c.roads) {
            if (!rd.elev) continue; any = true; out.deckRoads++;
            const n = Math.min(rd.elev.length, rd.pts.length >> 1);
            for (let i = 0; i < n; i++) {
              const x = rd.pts[i * 2], z = rd.pts[i * 2 + 1], y = rd.elev[i], rel = rd.elevRel ? rd.elevRel[i] : NaN, g = w.terrainY(x, z);
              out.deckPts++; if (rel < out.relMin) out.relMin = rel; if (rel > out.relMax) out.relMax = rel;
              const cl = y - g; clr.push(cl); if (cl < out.clearMin) out.clearMin = cl;
              if (rel >= 4 && cl < 2) out.underGround++;
              const dv = Math.abs(cl - rel); if (rel === rel && dv > out.profileVsGroundMax) out.profileVsGroundMax = dv;
            }
          }
          if (any) out.cellsWithDeck++;
          for (const m of c.meshes || []) {
            if (m.name !== 'elevated') continue;
            const a = m.geometry.attributes.position.array; m.updateWorldMatrix(true, false); const e = m.matrixWorld.elements;
            for (let k = 0; k < a.length; k += 3) {
              const x = a[k] + e[12], y = a[k + 1] + e[13], z = a[k + 2] + e[14], d = y - w.terrainY(x, z);
              out.verts++; if (d < -0.7) out.vertBelowGround++; if (d < out.vertDeepest) out.vertDeepest = d;
              const hk = d < -1.2 ? '<-1.2' : d < -0.7 ? '-1.2..-0.7' : d < 0 ? '-0.7..0' : d < 3 ? '0..3' : d < 8 ? '3..8' : d < 14 ? '8..14' : '>14'; out.hist[hk] = (out.hist[hk] || 0) + 1;
            }
          }
        }
        // pier columns = vertical edges longer than the girder's own faces (2.05 m): where does their foot stand?
        out.piers = { columns: 0, floating: 0, footMax: -Infinity, footMin: Infinity, hist: {} };
        for (const c of w.cells.values()) for (const m of c.meshes || []) {
          if (m.name !== 'elevated') continue;
          const a = m.geometry.attributes.position.array; m.updateWorldMatrix(true, false); const e = m.matrixWorld.elements, col = new Map();
          for (let k = 0; k < a.length; k += 3) { const x = a[k] + e[12], y = a[k + 1] + e[13], z = a[k + 2] + e[14], key = Math.round(x * 50) + ',' + Math.round(z * 50); const v = col.get(key); if (!v) col.set(key, [x, z, y, y]); else { if (y < v[2]) v[2] = y; if (y > v[3]) v[3] = y; } }
          for (const v of col.values()) { if (v[3] - v[2] < 2.3) continue; const d = v[2] - w.terrainY(v[0], v[1]); out.piers.columns++; if (d > 0.02) out.piers.floating++; if (d > out.piers.footMax) out.piers.footMax = d; if (d < out.piers.footMin) out.piers.footMin = d;
            const hk = d < -1.5 ? '<-1.5' : d < -0.9 ? '-1.5..-0.9' : d < -0.3 ? '-0.9..-0.3' : d <= 0.02 ? '-0.3..0' : d < 0.5 ? '0..0.5 (floating)' : '>0.5 (floating)'; out.piers.hist[hk] = (out.piers.hist[hk] || 0) + 1; }
        }
        out.piers.footMax = Number.isFinite(out.piers.footMax) ? +out.piers.footMax.toFixed(2) : null; out.piers.footMin = Number.isFinite(out.piers.footMin) ? +out.piers.footMin.toFixed(2) : null;
        clr.sort((a, b) => a - b); out.clearMed = clr.length ? +clr[clr.length >> 1].toFixed(2) : null;
        for (const k of ['relMin', 'relMax', 'clearMin', 'profileVsGroundMax', 'vertDeepest']) out[k] = Number.isFinite(out[k]) ? +out[k].toFixed(2) : null;
        // cars on decks: height against the deck profile of the world's road records
        let carsOnDeck = 0, carOff = 0, carMax = 0;
        for (const c of (T && T.cars) || []) {
          if (!c.st || !c.seg || !c.seg.ey) continue; carsOnDeck++;
          const g = w.terrainY(c.x, c.z), d = c.y - g; if (d < 1) carOff++; if (d > carMax) carMax = d;
        }
        out.carsOnDeck = carsOnDeck; out.carsOnDeckNearGround = carOff; out.carHighest = +carMax.toFixed(2);
        return out;
      });
      console.log(place.padEnd(10), JSON.stringify(r), 'errors', H.errs().length);
    } catch (e) { console.log(place, 'FAILED', e.message, H.errs().slice(0, 3).join('\n')); }
    await H.close();
  }
})();
