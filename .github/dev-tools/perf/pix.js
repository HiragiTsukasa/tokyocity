// Pictures from fixed places in two checkouts, compared pixel by pixel.
//   node pix.js <root dir under perfab> <place> <low|mid> <out dir>          takes the views of VIEWS[place] as <place>_<q>_<name>.png
//   node pix.js cmp <dir a> <dir b>                                          → for each picture: pixels that differ by more than 8 / 32 of 255, and a picture of them (needs python3 with PIL)
// Cars, people, trains and the player are hidden, the water stands still, the camera is set by hand (x, z east/south of the place in metres, height over the ground, yaw°, pitch°).
const A = process.argv.slice(2), fs = require('fs'), path = require('path');
if (A[0] === 'cmp') { console.log(require('child_process').execFileSync('python3', ['-c', `
import sys,os
from PIL import Image,ImageChops
a,b=sys.argv[1:3]
for f in sorted(os.listdir(a)):
    if not f.endswith('.png') or f.startswith('diff') or not os.path.exists(os.path.join(b,f)): continue
    A=Image.open(os.path.join(a,f)).convert('RGB');B=Image.open(os.path.join(b,f)).convert('RGB');D=ImageChops.difference(A,B);r,g,bl=D.split();M=ImageChops.lighter(ImageChops.lighter(r,g),bl);h=M.histogram();n=A.size[0]*A.size[1]
    print('%-34s >8: %6d (%.3f%%)  >32: %6d  max %d box %s'%(f,sum(h[9:]),100*sum(h[9:])/n,sum(h[33:]),max(i for i in range(256) if h[i]) if D.getbbox() else 0,M.point(lambda v:255 if v>8 else 0).getbbox()))
    if sum(h[9:]): M.point(lambda v:min(255,v*4)).save(os.path.join(b,'diff_'+f))
`, A[1], A[2]]).toString()); process.exit(0); }
const PA = process.env.PERFAB || '/tmp/claude-0/s/543019230490/scratchpad/perfab/', T = PA + 'tools/', { startNet } = require(T + 'net.js'), { STAT } = require('/tmp/claude-0/s/543019230490/scratchpad/gate/tools/g.js'), { chromium, devices } = require('playwright'), sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const PL = { tokyo: [35.6812, 139.7671], shibuya: [35.6580, 139.7016], shinjuku: [35.6905, 139.6985], akihabara: [35.6984, 139.7731], setagaya: [35.6460, 139.6530], okutama: [35.8090, 139.0960], nihombashi: [35.6840, 139.7744], tachikawa: [35.6980, 139.4137] };
const V8 = [[0, 0, 1.7, 0, 4], [0, 0, 1.7, 90, 4], [0, 0, 1.7, 180, 4], [0, 0, 1.7, 270, 4], [30, 40, 12, 45, 8], [-60, 30, 12, 225, 8], [0, 0, 45, 135, 20], [0, 0, 45, 315, 20]];
(async () => {
  const [root, place, q, out] = A; fs.mkdirSync(out, { recursive: true });
  const N = await startNet({ root: PA + root, kbps: 200000, rtt: 1 }), br = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-proxy-server', '--ignore-certificate-errors-spki-list=' + fs.readFileSync(T + 'spki.txt', 'utf8').trim()] });
  const ctx = await br.newContext({ ...devices['iPhone 13'], deviceScaleFactor: 1 }), pg = await ctx.newPage(), errs = [], L = PL[place]; await ctx.addInitScript({ path: T + 'init.js' });
  pg.on('pageerror', (e) => errs.push(e.message)); pg.on('console', (m) => { if (m.type() === 'error') errs.push(m.text().slice(0, 200)); });
  await pg.goto(N.base + `?autostart=1&nosave=1&q=${q}&lat=${L[0]}&lon=${L[1]}`);
  let last = '', since = Date.now(); const t0 = Date.now();
  while (Date.now() - t0 < 150000) { await sleep(500); const s = await pg.evaluate(STAT).catch(() => null); if (!s) continue; const key = [s.cells, s.loading, s.pl && [s.pl.loaded, s.pl.rebuilt, s.pl.texMB, s.pl.tris]].join('|'); if (key !== last || s.loading || !s.cells) { last = key; since = Date.now(); } else if (Date.now() - since > 12000) break; }
  await pg.addStyleTag({ content: 'body > *:not(canvas):not(:has(canvas)) { visibility: hidden !important; }' });
  await pg.evaluate(async ([lat, lon]) => { const G = window.__tw, g = await import('./js/geo.js?v=' + (document.documentElement.innerHTML.match(/[?]v=(\d+)/) || [0, 8])[1]), w = g.lonLatToWorld(lon, lat); window.__o = w; for (const k of ['traffic', 'props', 'sky']) { const o = G[k]; if (k === 'traffic') { o.update = () => {}; G.scene.traverse((m) => { if (m.isInstancedMesh && m.parent === (o.group || m.parent) && [o.pedBox, o.pedHead, o.trainMesh, o.cabMesh, o.beamMesh, o.wayMesh, ...(o.carMeshes || [])].includes(m)) m.visible = false; }); } } if (G.traffic.group) G.traffic.group.visible = false; G.followCam.update = () => {}; G.player.update = () => {}; if (G.player.object3D) G.player.object3D.visible = false; const n = performance.now; }, L);
  const views = JSON.parse(process.env.VIEWS || 'null') || V8;
  for (let i = 0; i < views.length; i++) { const v = views[i], name = v[5] || 'v' + i;
    await pg.evaluate((v) => { const G = window.__tw, c = G.camera, x = window.__o.x + v[0], z = window.__o.z + v[1]; c.position.set(x, G.world.terrainY(x, z) + v[2], z); c.rotation.order = 'YXZ'; c.rotation.set(-v[4] * Math.PI / 180, -v[3] * Math.PI / 180, 0); c.near = 0.3; c.updateProjectionMatrix(); c.updateMatrixWorld(); if (G.player.object3D) G.player.object3D.visible = false; }, v);
    await sleep(900); await pg.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))); await pg.screenshot({ path: path.join(out, `${place}_${q}_${name}.png`) }); }
  console.log(root, place, q, 'errors', errs.length, errs.slice(0, 3), await pg.evaluate(() => { const r = window.__tw.renderer.info.render; return [r.triangles, r.calls]; }));
  await br.close(); N.close(); process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
