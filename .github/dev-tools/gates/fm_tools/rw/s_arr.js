// arrivals through ui.travelTo…: is a prop (stop sign, pole, tree) or anything drawn between camera and player; the open view ahead
module.exports = async (H, page, u, args) => {
  const tag = u.opt('tag', 'arr'), L = (u.opt('list', '') || '奥多摩湖*,東京タワー*,お台場海浜公園*,等々力渓谷*,皇居 二重橋前*,日暮里,王子,御茶ノ水,等々力,御嶽,自由が丘,浅草,中野,三鷹,八王子,武蔵五日市,葛西臨海公園,巣鴨,高円寺,蒲田,青梅,立川,赤羽,錦糸町').split(',');
  let n = 0, cov = 0, drawn = 0; const T0 = Date.now();
  for (const name of L) {
    const r = await page.evaluate(async (name) => {
      const G = window.__tw, ui = G.ui, lm = name.endsWith('*'), nm = name.replace('*', ''); let ok = false, stall = 0;
      const o = lm ? G.places.landmarks.find((l) => l.name === nm) || G.places.landmarks.find((l) => l.name.startsWith(nm)) : G.rail.stations.find((s) => s.name === nm); if (!o) return { name, miss: true };
      if (!window.__st) { window.__st = 1; const P = G.props; if (P.standing) { const f = P.standing.bind(P); P.standing = (...a) => { const t = performance.now(), r = f(...a); window.__stall = performance.now() - t; window.__posts = r.length / 4; return r; }; } }
      window.__stall = 0; window.__posts = 0; ok = await (lm ? ui.travelToLandmark(o) : ui.travelToStation(o)); stall = window.__stall;
      const y0 = G.followCam.yaw; for (let i = 0; i < 200 && (G.props.queue.length || G.props._job); i++) await new Promise((r) => setTimeout(r, 100)); await new Promise((r) => setTimeout(r, 1500));
      const P = G.player, C = G.followCam, c = G.camera.position, x = P.pos.x, z = P.pos.z, y = P.groundY, T = G.THREE; let props = 0; const far = [];
      const objs = []; G.scene.traverse((m) => { if (m.isMesh && m.visible) { let q = m, pr = false; while (q) { if (G.props.recs && [...G.props.recs.values()].some((r) => r.group === q)) { pr = true; break; } q = q.parent; } if (pr) objs.push(m); } });
      const RC = new T.Raycaster(), hits = []; for (const dy of [1.6, 1.2, 0.8, 0.4]) for (const s of [-0.18, 0, 0.18]) { const fx = Math.sin(C.yaw), fz = -Math.cos(C.yaw), t = new T.Vector3(x - fz * s, y + dy, z + fx * s), d = t.clone().sub(c), l = d.length(); RC.set(c.clone(), d.normalize()); RC.near = 0; RC.far = l - 0.3; if (RC.intersectObjects(objs, false).length) props++; }
      const rw = window.__rw, h = [1.5, 0.9].map((q) => rw.seg([c.x, c.y, c.z], [x, y + q, z], { back: 0.25 })); let ahead = 3; for (; ahead < 60; ahead += 3) if (G.world.isBlocked(x + Math.sin(C.yaw) * ahead, z - Math.cos(C.yaw) * ahead, 0.6)) break;
      return { name, ok, x: +x.toFixed(1), z: +z.toFixed(1), yaw: +C.yaw.toFixed(2), boom: +C._cur.toFixed(1), propRays: props + '/12', drawn: h[0] && h[1] ? h[0].name : 0, ahead, stall: +stall.toFixed(0), posts: window.__posts };
    }, name);
    n++; if (parseInt(r.propRays) >= 3) cov++; if (r.drawn) drawn++; console.log(tag, JSON.stringify(r)); if (n <= +u.opt('pics', 1) || parseInt(r.propRays) >= 3) await H.shot(u.shots + `${tag}_${n}.png`);
  }
  console.log(tag, 'arrivals', n, 'player covered by a prop (3+ of 12 rays)', cov, 'hidden by something drawn', drawn, ((Date.now() - T0) / 1000).toFixed(0), 's');
};
