// Pictures of the dressed buildings (?dense=1) and of the published ones from the same places, several views in one run of the browser.
//   node shot.js <checkout> <out dir> [name=value …]            (the checkout: an absolute path)
//     at=35.659497,139.700577   place where the game starts (this is the Shibuya crossing); the views are measured from it
//     q=mid  lite=0             quality; lite=1: the data-saver edition
//     dense=1                   the switch. 0: the published game, without any request for the dressed buildings
//     look=dress,pub            which looks to take of every view (dense=0: one picture, "off")
//     size=390x844  fov=        picture; fov: degrees, up and down (default: that of the game)
//     pack=<dir>                a folder that stands in for data/dense/ (index.json and the files it names); nothing has to be copied into the checkout
//     extra=&densesrc=1         added to the address
//     views=ring                or a list: name:east,south,up,heading,pitch[,fov] separated by ";": metres from the place, metres over the ground, degrees
//                               clockwise from north, degrees up (minus: down). ring = eight headings from the place; fronts = in front of B27, B23, B10, B18; all = both
//     ui=1                      pictures with the controls on them, as the player sees them (cars and people move in these)
//     sheet=1                   one picture of all (sheet.jpg, half size) besides the single ones
//     do=<file.js>              module.exports = async (H) => {…} runs after the views (tests); H: see open() below
// Cars, people, trains and the player are left out, clouds and ripples stand still: two runs can be compared with ../perf/pix.js cmp <dir> <dir>.
// The requests for the city are answered from the local cache (../perf/lib.js); one browser at a time, see the rules of the machine.
const SP = process.env.SCRATCH || '/tmp/claude-0/s/543019230490/scratchpad/', TO = SP + 'perfab/tools/', fs = require('fs'), path = require('path');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const RING = [0, 45, 90, 135, 180, 225, 270, 315].map((a) => ['yaw' + a, 0, 0, 2.2, a, 22, 75]);
// (metres from the crossing, 5 and 25 m in front of the face of each building that looks at it: from the inventory)
const FRONTS = [['B27_near', 19.9, -11.3, 1.7, 44, 8], ['B27_far', 5.9, 3, 1.7, 44, 20], ['B23_near', -13.5, -24.7, 1.7, 353, 8], ['B23_far', -11.1, -4.8, 1.7, 353, 28], ['B10_near', -45.8, 12.1, 1.7, 230, 8], ['B10_far', -30.6, -0.8, 1.7, 230, 28], ['B18_near', -37.5, -27, 1.7, 282, 8], ['B18_far', -18, -22.8, 1.7, 282, 25]];
const VIEWS = { ring: RING, fronts: FRONTS, all: [...RING, ...FRONTS] };

/** Starts the game and waits until it is settled → { pg, errs, asked (addresses asked of the site), logs, settle(most, quiet), view(v), shot(file), look(dressed), info(), time() (s since the start), end() } */
exports.open = async (root, o = {}) => {
  const { startNet } = require(TO + 'net.js'), { chromium, devices } = require('playwright');
  const N = await startNet({ root: path.resolve(root), kbps: 200000, rtt: 1 });
  const br = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-proxy-server', '--js-flags=--expose-gc', '--ignore-certificate-errors-spki-list=' + fs.readFileSync(TO + 'spki.txt', 'utf8').trim()] });
  const [w, h] = (o.size || '390x844').split('x').map(Number), ctx = await br.newContext({ ...devices['iPhone 13'], viewport: { width: w, height: h }, deviceScaleFactor: +o.scale || 1 }), pg = await ctx.newPage(), errs = [], asked = [], logs = [], t0 = Date.now();
  await ctx.addInitScript({ path: TO + 'init.js' }); await ctx.addInitScript(require('../perf/still.js'));
  if (o.pack) await ctx.route('**/data/dense/**', (r) => { const f = path.join(o.pack, path.basename(new URL(r.request().url()).pathname)); return fs.existsSync(f) ? r.fulfill({ status: 200, contentType: 'application/json', body: fs.readFileSync(f) }) : r.fulfill({ status: 404, body: 'nf' }); });
  for (const [re, f] of o.routes || []) await ctx.route(re, f);
  ctx.on('request', (r) => asked.push(r.url())); pg.on('pageerror', (e) => errs.push(e.message));
  pg.on('console', (m) => { if (m.type() === 'error') errs.push(m.text().slice(0, 200)); else if (/\[dense\]/.test(m.text())) logs.push(m.text().slice(0, 300)); });
  const at = (o.at || '35.659497,139.700577').split(',').map(Number);
  await pg.goto(N.base + `?autostart=1&nosave=1&q=${o.q || 'mid'}&lite=${o.lite || 0}&lat=${at[0]}&lon=${at[1]}${o.dense === '0' ? '' : '&dense=1'}${o.extra || ''}`);
  const H = { pg, errs, asked, logs, N, opts: o, time: () => (Date.now() - t0) / 1000 };
  H.settle = async (most = 120000, quiet = 6000) => {
    let last = '', since = Date.now(); const s0 = Date.now();
    while (Date.now() - s0 < most) {
      await sleep(400);
      const s = await pg.evaluate(() => { const G = window.__tw, P = G.plateau, W = G.world; if (!P || !P.ready || G.noRender || !W.cells.size) return null; return { k: [W.cells.size, W.status && W.status.loading, P.stats.loaded, P.stats.rebuilt, P.stats.tris, P._queue.length, P.jobs.size, P._wallDirty.size, P._seatDirty.size, G.dense ? G.dense.asked.size : 0].join('|'), busy: P._queue.length + P.jobs.size + (W.status ? W.status.loading : 0) }; }).catch(() => null);
      if (!s || s.busy || s.k !== last) { last = s ? s.k : ''; since = Date.now(); } else if (Date.now() - since > quiet) return true;
    }
    return false;
  };
  H.hold = () => pg.evaluate(async (at) => {      // the camera is ours from now on
    const G = window.__tw, v = (document.documentElement.innerHTML.match(/[?]v=(\d+)/) || [0, 10])[1], g = await import('./js/geo.js?v=' + v);
    window.__o = g.lonLatToWorld(at[1], at[0]); G.followCam.update = () => {}; G.player.update = () => {}; if (G.player.object3D) G.player.object3D.visible = false; window.__still.settled = 1;
  }, at);
  H.view = async (v) => { await pg.evaluate((v) => { const G = window.__tw, c = G.camera, x = window.__o.x + v[1], z = window.__o.z + v[2]; if (window.__fov === undefined) window.__fov = c.fov; c.position.set(x, G.world.terrainY(x, z) + v[3], z); c.rotation.order = 'YXZ'; c.rotation.set(v[5] * Math.PI / 180, -v[4] * Math.PI / 180, 0); c.near = 0.3; c.fov = v[6] || window.__fov; c.updateProjectionMatrix(); c.updateMatrixWorld(); }, v); await H.frames(3); await sleep(+o.rest || 500); await H.frames(2); };
  H.frames = (n) => pg.evaluate((n) => new Promise((r) => { const f = () => (n-- > 0 ? requestAnimationFrame(f) : r()); f(); }), n);
  // (the walls change in one frame, the shop signs of the published look come and go within a second or two: waited for here)
  H.look = async (on) => { if (!await pg.evaluate((on) => { const D = window.__tw.dense; if (!D || D.shown === on) return false; D.show(on); return true; }, on)) return; await pg.waitForFunction(() => { const p = window.__tw.props; return !p.queue.length && !p._job; }, null, { timeout: 15000 }).catch(() => console.log('shop signs not ready')); await H.frames(3); };
  H.shot = async (file) => { fs.mkdirSync(path.dirname(file), { recursive: true }); if (o.ui) return void await pg.screenshot({ path: file }); const u = await pg.evaluate(() => window.__still.shot()); fs.writeFileSync(file, Buffer.from(u.split(',')[1], 'base64')); };
  H.info = () => pg.evaluate(() => { const G = window.__tw, D = G.dense, P = G.plateau, R = G.renderer.info, g = window.__rp.gpu; return { triangles: R.render.triangles, calls: R.render.calls, geometries: R.memory.geometries, textures: R.memory.textures, programs: R.programs.length, bufMB: +(g.buf / 1048576).toFixed(2), texMB: +(g.tex / 1048576).toFixed(2), tiles: P.tiles.size, plTris: P.stats.tris, dense: D ? { shown: D.shown, tiles: [...D.live].map((t) => [t.key, t.dress.who.join('/')].join(':')), ...D.stats } : null }; });
  H.end = async (code = 0) => { await br.close(); N.close(); process.exit(code); };
  return H;
};
exports.views = (s) => VIEWS[s || 'ring'] || s.split(';').filter(Boolean).map((v) => { const [n, l] = v.split(':'); return [n, ...l.split(',').map(Number)]; });
exports.sheet = (dir, files, cols, share = 0.5) => { if (files.length) require('child_process').execFileSync('python3', ['-c', `
import sys,os
from PIL import Image,ImageDraw
d,c,k=sys.argv[1],int(sys.argv[2]),float(sys.argv[3]);F=sys.argv[4:];I=[Image.open(os.path.join(d,f)).convert('RGB') for f in F];w,h=[int(v*k) for v in I[0].size]
S=Image.new('RGB',(c*w,-(-len(F)//c)*(h+14)));D=ImageDraw.Draw(S)
for i,(f,m) in enumerate(zip(F,I)): x,y=i%c*w,i//c*(h+14); S.paste(m.resize((w,h),Image.LANCZOS),(x,y+14)); D.text((x+3,y+1),f.rsplit('.',1)[0],fill=(255,255,255))
S.save(os.path.join(d,'sheet.jpg'),quality=84)`, dir, String(cols), String(share), ...files]); };

if (require.main === module) (async () => {
  const [root, out, ...rest] = process.argv.slice(2);
  if (!out) { console.error(fs.readFileSync(__filename, 'utf8').split('\n').filter((l) => l.startsWith('//')).join('\n')); process.exit(2); }
  const o = Object.fromEntries(rest.map((a) => [a.slice(0, a.indexOf('=')), a.slice(a.indexOf('=') + 1)])), H = await exports.open(root, o), files = [], V = exports.views(o.views), looks = o.dense === '0' ? ['off'] : (o.look || 'dress,pub').split(',');
  fs.mkdirSync(out, { recursive: true });
  console.log('settled', await H.settle(), H.time());
  await H.hold();
  for (const l of looks) {
    if (l !== 'off') await H.look(l === 'dress');
    for (const v of V) {
      if (H.time() > 205) { console.log('no time left for', v[0], l); break; }
      await H.view(o.fov && !v[6] ? [...v.slice(0, 6), +o.fov] : v);
      await H.shot(path.join(out, v[0] + '_' + l + '.png'));
    }
  }
  for (const v of V) for (const l of looks) if (fs.existsSync(path.join(out, v[0] + '_' + l + '.png'))) files.push(v[0] + '_' + l + '.png');
  console.log(JSON.stringify(await H.info()));
  if (o.do) await require(path.resolve(o.do))(H);
  if (o.sheet) exports.sheet(out, files, Math.min(8, looks.length > 1 ? looks.length * 4 : 4));
  console.log('errors', H.errs.length, H.errs.slice(0, 4), H.logs.slice(0, 8), 'requests with "dense":', H.asked.filter((u) => /dense(?!=1)|dense=1&dense/.test(u.replace('dense=1', ''))).map((u) => u.replace(/^.*?(js|data)\//, '$1/')).join(' ') || 'none', H.time());
  await H.end();
})().catch((e) => { console.error(e); process.exit(1); });
