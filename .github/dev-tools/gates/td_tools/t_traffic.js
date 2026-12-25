// Do cars, pedestrians and trains stay on what is drawn? Drives traffic.update(1/60) for N simulated seconds at a place and
// measures every vehicle from its instance matrix: wheel contacts against the drawn road / deck / rail, pitch and roll steps.
// usage: node t_traffic.js place[,place…] [--q high] [--secs 60] [--seed 1] [--plateau 0] [--mobile] [--list]     (ROOT=… for the baseline)
const { args, boot } = require('./lib.js');
const o = args(process.argv);
(async () => {
  for (const name of o.pos[0].split(',')) {
    let H;
    try {
      H = await boot(name, o);
      const run = async (what) => H.page.evaluate(async ([secs, seedN, what]) => {
        const G = window.__tw, W = G.world, T = G.traffic, S = window.__surf, D = 180 / Math.PI;
        G.noRender = true; if (!T._real) { T._real = T.update.bind(T); T.update = () => {}; }
        S.seed(seedN); T.update = T._real; T.reset(); T.update = () => {};   // (reset() fills the street through update())
        const HT = [0.75, 0.65, 0.75, 0.82, 1.09], WZ = [[-1.38, 1.4], [-1.18, 1.2], [-1.38, 1.4], [-1.65, 1.95], [-2.9, 2.75]];
        const pt = (m, k, x, y, z) => [m[k] * x + m[k + 4] * y + m[k + 8] * z + m[k + 12] + T._bx, m[k + 1] * x + m[k + 5] * y + m[k + 9] * z + m[k + 13], m[k + 2] * x + m[k + 6] * y + m[k + 10] * z + m[k + 14] + T._bz];
        const res = { car: { jump: [], gap: [], pit: [], rol: [], dy: [], bad: [], miss: 0, water: 0, deck: 0, ey: 0, frames: 0 }, ped: { gap: [], dy: [], bad: [], miss: 0, water: 0, frames: 0 }, train: { jump: [], gap: [], pit: [], dy: [], yaw: [], bad: [], miss: 0, frames: 0, cars: 0 } };
        const steps = [], name = (s, i) => s.cls + '/' + s.sub + (s.ey ? '/ey' : s.on && s.on[i] ? '/deck' : '') + ':' + (s.road.name || '-');
        const last = new Map(), N = Math.round(secs * 60), every = 6, times = [];
        const groups = new Map(), group = (kind, x, z, g, nm, extra) => { const k = kind + Math.round(x / 8) + ',' + Math.round(z / 8) + nm; let e = groups.get(k); if (!e) groups.set(k, e = [kind, 0, 0, 0, 0, nm, '']); e[1]++; if (Math.abs(g) > Math.abs(e[2])) { e[2] = +g.toFixed(3); e[3] = +x.toFixed(1); e[4] = +z.toFixed(1); e[6] = extra; } };
        for (let f = 0; f < N; f++) {
          G.time = (G.time || 0) + 1 / 60;
          if (what === 'train' && T.trains.every((t) => !t.on) && T._trainTimer > 0.1) T._trainTimer = 0;
          const t0 = performance.now(); T._real(1 / 60); times.push(performance.now() - t0);
          if (f % 240 === 239) await new Promise((r) => setTimeout(r, 0));
          if (what !== 'train') {
            const cnt = [0, 0, 0, 0, 0];
            for (const c of T.cars) {
              if (c.st === 0) { last.delete(c); continue; }
              const mesh = T.carMeshes[c.type], k = cnt[c.type]++ * 16, m = mesh.instanceMatrix.array;
              const sc = Math.hypot(m[k + 8], m[k + 9], m[k + 10]); if (sc < 0.98) { last.delete(c); continue; }
              const pit = Math.asin(Math.max(-1, Math.min(1, m[k + 9] / sc))) * D, rol = Math.asin(Math.max(-1, Math.min(1, m[k + 1] / Math.hypot(m[k], m[k + 1], m[k + 2])))) * D, y = m[k + 13];
              const L = last.get(c);
              if (L && L.f === f - 1 && (Math.abs(y - L.y) > 0.12 || Math.abs(pit - L.pit) > 1.95)) steps.push(['car', +c.x.toFixed(1), +c.z.toFixed(1), 'dy ' + (y - L.y).toFixed(3), 'dpit ' + (pit - L.pit).toFixed(2), 'st' + c.st, name(c.seg, c.i), 'v ' + c.v.toFixed(1)]);
              if (L && L.f === f - 1) { res.car.pit.push(Math.abs(pit - L.pit)); res.car.rol.push(Math.abs(rol - L.rol)); res.car.dy.push(Math.abs(y - L.y)); }
              if (L && L.f === f - 1) { const mv = Math.hypot(c.x - L.x, c.z - L.z), way = Math.max(c.v, L.v) / 60; res.car.jump.push(mv - way); if (mv - way > 0.12) steps.push(['car', +c.x.toFixed(1), +c.z.toFixed(1), 'moved ' + mv.toFixed(2) + ' m at', 'v ' + c.v.toFixed(1), 'st' + c.st, name(c.seg, c.i)]); }
              last.set(c, { f, pit, rol, y, x: c.x, z: c.z, v: c.v }); res.car.frames++;
              if ((f + c.id) % every) continue;
              if (c.seg && c.seg.ey) res.car.ey++; else if (c.seg && c.seg.on && c.seg.on[c.i]) res.car.deck++;
              for (const sx of [-1, 1]) for (const z of WZ[c.type]) {
                const q = pt(m, k, sx * HT[c.type], 0, z), d = S.at(q[0], q[2], q[1] - 3, q[1] + (c.seg && c.seg.ey ? 0.5 : 1));   // (the railing of a joining ramp stands 0.9 m above a motorway)
                if (d !== d) { res.car.miss++; continue; }
                const g = q[1] - d; res.car.gap.push(g);
                if (Math.abs(g) > 0.05) group('car', q[0], q[2], g, c.seg ? name(c.seg, c.i) : '', 'type ' + c.type + ' pit ' + pit.toFixed(1) + ' rol ' + rol.toFixed(1) + ' res ' + (c.res || 0).toFixed(2) + ' st ' + c.st + ' v ' + c.v.toFixed(1));
                if (Math.abs(g) > 0.05 && res.car.bad.length < 60) res.car.bad.push([+q[0].toFixed(1), +q[2].toFixed(1), +g.toFixed(3), c.seg ? c.seg.cls + (c.seg.ey ? '/ey' : c.seg.on && c.seg.on[c.i] ? '/deck' : '') : '', c.type, f, +pit.toFixed(1), +rol.toFixed(1)]);
              }
              if (!(c.seg && c.seg.ey) && W.isWater(c.x, c.z)) { res.car.water++; group('carwet', c.x, c.z, c.y, c.seg ? name(c.seg, c.i) : '', 's ' + c.s.toFixed(1) + '/' + c.seg.len.toFixed(1) + ' i ' + c.i + ' st ' + c.st); }
            }
            for (const p of T.peds) {
              if (p.st === 0 || p.scale < 0.98) { last.delete(p); continue; }
              const L = last.get(p); if (L && L.f === f - 1) { res.ped.dy.push(Math.abs(p.gy - L.y)); if (Math.abs(p.gy - L.y) > 0.06) steps.push(['ped', +p.x.toFixed(1), +p.z.toFixed(1), 'dy ' + (p.gy - L.y).toFixed(3), 'dpit 0', name(p.seg, p.i) + ' s ' + p.s.toFixed(1) + '/' + p.seg.len.toFixed(1), 'from ' + (L.nm || '')]); }
              last.set(p, { f, y: p.gy, nm: name(p.seg, p.i) }); res.ped.frames++;
              if ((f + p.id) % every) continue;
              const d = S.at(p.x, p.z, p.gy - 2, p.gy + 0.6); if (d !== d) { res.ped.miss++; continue; }
              const g = p.gy - d; res.ped.gap.push(g);
              if (Math.abs(g) > 0.05) group('ped', p.x, p.z, g, name(p.seg, p.i), (p.idle > 0 ? 'idle' : 'walks') + ' k ' + (p.k || 0).toFixed(2) + ' fy ' + (p.fy === undefined ? '' : (p.fy || 0).toFixed(2)) + ' off ' + p.off.toFixed(1));
              if (Math.abs(g) > 0.05 && res.ped.bad.length < 60) res.ped.bad.push([+p.x.toFixed(1), +p.z.toFixed(1), +g.toFixed(3), p.seg.cls + '/' + p.seg.sub + (p.seg.on && p.seg.on[p.i] ? '/deck' : ''), f, p.idle > 0 ? 'idle' : '']);
              if (W._wetAt(p.x, p.z) && !(W._decksAt(p.x, p.z, p.gy, 0).top >= p.gy - 0.7)) res.ped.water++;
            }
          } else {
            const m = T.trainMesh.instanceMatrix.array; let k = 0;
            for (const t of T.trains) {
              if (!t.on) continue;
              res.train.frames++;
              const cl = t.clen, ls = cl / 20;
              for (let c = 0; c < t.ncars; c++) {
                const id = t.ncars * 1000 + c + (T.trains.indexOf(t) + 1) * 1e6;
                let j, e0 = -99, e1 = 99;
                if (t.cD) {
                  const mid = t.T - (c + 0.5) * cl, end = t.ended ? t.E : Infinity;
                  if (mid - cl * 0.5 - 1 > end) continue; if (mid + cl * 0.5 + 1 < 0) break;
                  j = t.n - 1; while (j > 0 && mid < t.cD[j]) j--; e0 = -mid / ls; e1 = (end - mid) / ls;
                } else {
                let d0 = c * cl + cl * 0.5 - t.over; if (d0 < 0) continue;
                let avail = t.t; j = t.n - 1; while (j >= 0 && d0 > avail) { d0 -= avail; j--; if (j >= 0) avail = t.cDir[j] > 0 ? t.cSeg[j].len - t.cA[j] : t.cA[j]; }
                if (j < 0) continue;
                }
                const o = (k++) * 16; if (k > T.trainMesh.count) break;
                const pit = Math.asin(Math.max(-1, Math.min(1, m[o + 9] / Math.hypot(m[o + 8], m[o + 9], m[o + 10])))) * D, y = m[o + 13], yaw = Math.atan2(m[o + 8], m[o + 10]) * D, L = last.get(id);
                if (L && L.f === f - 1 && (Math.abs(y - L.y) > 0.05 || Math.abs(pit - L.pit) > 0.5 || (Math.abs(yaw - L.yaw) > 1 && Math.abs(yaw - L.yaw) < 300))) steps.push(['train', +(m[o + 12] + T._bx).toFixed(1), +(m[o + 14] + T._bz).toFixed(1), 'dy ' + (y - L.y).toFixed(3), 'dpit ' + (pit - L.pit).toFixed(2), 'dyaw ' + (yaw - L.yaw).toFixed(2), 'car' + c]);
                if (L && L.f === f - 1) { res.train.pit.push(Math.abs(pit - L.pit)); res.train.dy.push(Math.abs(y - L.y)); let dy = Math.abs(yaw - L.yaw); if (dy > 180) dy = 360 - dy; res.train.yaw.push(dy); }
                { const tx = m[o + 12] + T._bx, tz = m[o + 14] + T._bz; if (L && L.f === f - 1 && t.T > L.T) { const mv = Math.hypot(tx - L.x, tz - L.z); res.train.jump.push(Math.abs(mv - (t.T - L.T))); if (Math.abs(mv - (t.T - L.T)) > 0.12) steps.push(['train', +tx.toFixed(1), +tz.toFixed(1), 'moved ' + mv.toFixed(2) + ' m for', (t.T - L.T).toFixed(2), 'car' + c]); } last.set(id, { f, pit, y, yaw, x: tx, z: tz, T: t.T }); } res.train.cars++;
                if ((f + c) % every) continue;
                for (const b of [-7.1 , 7.1]) {
                  if (b < e0 || b > e1) continue;
                  let best = NaN, ref = pt(m, o, 0, 0, b), top = 6;
                  // (where tracks pass over one another: the drawn track that is nearest to the wheels)
                  for (let lay = 0; lay < 8; lay++) {
                    let hi = NaN;
                    for (let u = 0.45; u <= 0.85; u += 0.02) for (const s of [-1, 1]) { const q = pt(m, o, s * u, 0, b), d = S.at(q[0], q[2], ref[1] - 6, ref[1] + top, ['roads', 'elevated']); if (d === d && !(hi > d)) hi = d; }
                    if (hi !== hi) break;
                    if (best !== best || Math.abs(ref[1] - hi) < Math.abs(ref[1] - best)) best = hi;
                    top = hi - ref[1] - 0.3; if (top < -6) break;
                  }
                  if (best !== best) { res.train.miss++; continue; }
                  const g = ref[1] - best; res.train.gap.push(g);
                  if (Math.abs(g) > 0.05) group('train', ref[0], ref[2], g, name(t.cSeg[j], 0), 'pit ' + pit.toFixed(1));
                  if (Math.abs(g) > 0.05 && res.train.bad.length < 60) res.train.bad.push([+ref[0].toFixed(1), +ref[2].toFixed(1), +g.toFixed(3), t.cSeg[j].sub + (t.cSeg[j].on ? '/deck' : ''), f, c]);
                }
              }
            }
          }
        }
        const P = S.pct, tm = P(times), out = { ms: { p50: tm.p50, p95: tm.p95, max: tm.max, mean: +(times.reduce((a, b) => a + b, 0) / times.length).toFixed(4) } };
        const over = (a, l) => a.length ? +(a.filter((v) => Math.abs(v) > l).length / a.length * 100).toFixed(2) : null;
        if (what !== 'train') {
          out.car = { frames: res.car.frames, gap: P(res.car.gap), over5: over(res.car.gap, 0.05), miss: res.car.miss, onDeck: res.car.deck, onMotorway: res.car.ey, water: res.car.water, pitStep: P(res.car.pit), rolStep: P(res.car.rol), yStep: P(res.car.dy), jump: P(res.car.jump) };
          out.ped = { frames: res.ped.frames, gap: P(res.ped.gap), over5: over(res.ped.gap, 0.05), miss: res.ped.miss, water: res.ped.water, yStep: P(res.ped.dy) };
        } else out.train = { frames: res.train.frames, cars: res.train.cars, gap: P(res.train.gap), over5: over(res.train.gap, 0.05), miss: res.train.miss, pitStep: P(res.train.pit), yStep: P(res.train.dy), yawStep: P(res.train.yaw), jump: P(res.train.jump) };
        steps.sort((a, b) => Math.abs(+b[3].slice(3)) - Math.abs(+a[3].slice(3))); out.steps = steps.length; out.stepList = steps.slice(0, 14);
        out.where = [...groups.values()].sort((a, b) => b[1] * Math.abs(b[2]) - a[1] * Math.abs(a[2])).slice(0, 40);
        out.bad = what === 'train' ? res.train.bad : { car: res.car.bad, ped: res.ped.bad };
        return out;
      }, [+o.opt('secs', 60), +o.opt('seed', 1), what]);
      const only = o.opt('only', ''), n0 = +o.opt('where', 0);
      const show = (w, st) => { if (!n0) return; for (const b of st.slice(0, 8)) console.log('   step', b.join(' ')); for (const b of w.slice(0, n0)) console.log('   at', b.join('  ')); };
      if (only !== 'train') { const r = await run('road'); const bad = r.bad, st = r.stepList, wh = r.where; delete r.bad; delete r.stepList; delete r.where; console.log(name, 'ROAD', JSON.stringify(r)); show(wh, st); if (o.flag('list')) { for (const b of st) console.log('   step', b.join(' ')); for (const b of bad.car) console.log('   car', JSON.stringify(b)); for (const b of bad.ped) console.log('   ped', JSON.stringify(b)); } }
      if (only !== 'road') { const r = await run('train'); const bad = r.bad, st = r.stepList, wh = r.where; delete r.bad; delete r.stepList; delete r.where; console.log(name, 'RAIL', JSON.stringify(r)); show(wh, st); if (o.flag('list')) for (const b of st) console.log('   step', b.join(' ')); if (o.flag('list')) for (const b of bad) console.log('   train', JSON.stringify(b)); }
      const er = H.errs(); console.log(name, 'errors', er.length, er.slice(0, 3).join(' | '));
    } catch (e) { console.log(name, 'FAILED', e.stack || e.message, H ? H.errs().slice(0, 4).join('\n') : ''); }
    if (H) await H.close();
  }
})();
