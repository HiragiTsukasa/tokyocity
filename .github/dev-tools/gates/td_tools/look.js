// Close-up pictures of props on the steepest ground (or beside water): one contact sheet per place.
// usage: node look.js <place> [--kinds signal,pole,…] [--n 2] [--q high] [--plateau 0|1] [--prefix p] [--old (baseline: no rec.items)] [--by slope|deck|water]
const { args, boot } = require('./lib.js');
const fs = require('fs'), { execFileSync } = require('child_process');
const o = args(process.argv), DIR = '/tmp/claude-0/s/543019230490/scratchpad/td/shots/';
(async () => {
  const name = o.pos[0], pre = o.opt('prefix', 'new'), H = await boot(name, o);
  try {
    const list = await H.page.evaluate(async ([kinds, N, by]) => {
      const G = window.__tw, W = G.world, P = G.props, K = ['?', 'signal', 'lamp', 'pole', 'vending', 'sign', 'tree', 'pylon', 'rail', 'hedge', 'wall'], wait = (ms) => new Promise((r) => setTimeout(r, ms));
      while (P.queue.length || P._job) await wait(200);
      const out = [], n = {};
      for (const rec of P.recs.values()) {
        if (!rec.items) continue;
        const I = rec.items;
        for (let k = 0; k < I.length; k += 11) {
          const x = I[k + 1], z = I[k + 2], y = I[k + 3], kind = K[I[k]];
          if (kinds && !kinds.includes(kind)) continue;
          if (Math.hypot(x - G.player.pos.x, z - G.player.pos.z) > 260) continue;
          let s = 0; for (let q = 0; q < 8; q++) { const a = q * 0.785; s = Math.max(s, Math.abs(W.terrainY(x + Math.cos(a) * 2, z + Math.sin(a) * 2) - W.terrainY(x, z)) / 2); }
          const water = W.shoreDist ? W.shoreDist(x, z, 12) : Infinity;
          out.push({ kind, x, z, y, s, deck: I[k + 4] === I[k + 4], score: by === 'water' ? (water < 12 ? 12 - water : -1) : by === 'deck' ? (I[k + 4] === I[k + 4] ? 1 : -1) : s });
        }
      }
      out.sort((a, b) => b.score - a.score);
      const pick = [];
      for (const e of out) { if (e.score < 0) break; if ((n[e.kind] || 0) >= N) continue; if (pick.some((p) => p.kind === e.kind && Math.hypot(p.x - e.x, p.z - e.z) < 12)) continue;
        // a free place for the camera round about
        const h = { signal: 4, lamp: 4.5, pole: 5, vending: 1, sign: 1.4, tree: 2.5, rail: 0.5, hedge: 0.4, wall: 3 }[e.kind] || 1.5, D = { signal: 9, lamp: 11, pole: 11, vending: 5, sign: 5.5, tree: 9, rail: 7, hedge: 7, wall: 9 }[e.kind] || 8;
        let best = null;
        for (let q = 0; q < 24; q++) { const a = q * 0.2618, cx = e.x + Math.cos(a) * D, cz = e.z + Math.sin(a) * D; if (W.isBlocked(cx, cz, 0.4) || W.isBlocked((cx + e.x) / 2, (cz + e.z) / 2, 0.2)) continue; const gy = W.terrainY(cx, cz), d = Math.abs(gy - W.terrainY(e.x, e.z)); if (!best || d > best.d) best = { x: cx, z: cz, y: gy + 1.7, d }; }
        if (!best) continue;
        n[e.kind] = (n[e.kind] || 0) + 1; pick.push(Object.assign(e, { cam: best, h }));
      }
      return pick;
    }, [o.opt('kinds', '') ? o.opt('kinds', '').split(',') : null, +o.opt('n', 2), o.opt('by', 'slope')]);
    const files = [];
    for (let i = 0; i < list.length; i++) {
      const e = list[i];
      await H.page.evaluate((e) => { const G = window.__tw; G.followCam.update = () => {}; G.camera.position.set(e.cam.x, e.cam.y, e.cam.z); G.camera.up.set(0, 1, 0); G.camera.lookAt(e.x, e.y + e.h, e.z); if (G.player.model) G.player.model.visible = false; }, e);
      await H.page.waitForTimeout(700);
      const f = DIR + `${pre}_${name}_${i}_${e.kind}.png`; await H.shot(f); files.push(f);
      console.log(i, e.kind, 'slope', e.s.toFixed(3), 'at', e.x.toFixed(1), e.z.toFixed(1), e.y.toFixed(2), e.deck ? 'on a bridge' : '');
    }
    execFileSync('python3', [__dirname + '/sheet.py', DIR + `${pre}_${name}.jpg`, '3', '640', ...files]);
    for (const f of files) fs.unlinkSync(f);
    console.log(DIR + `${pre}_${name}.jpg`, 'errors', H.errs().length, H.errs().slice(0, 3).join(' | '));
  } catch (e) { console.log('FAILED', e.stack, H.errs().slice(0, 4).join('\n')); }
  await H.close();
})();
