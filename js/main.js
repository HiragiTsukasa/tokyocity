// Tokyo Walk — boot sequence and main loop.
import { link } from './early.js?v=11';
import * as THREE from '../lib/three.module.min.js';
import { CONFIG, QUALITY, setQuality, defaultQuality } from './config.js?v=11';
import { lonLatToWorld } from './geo.js?v=11';
import { World } from './world.js?v=11';
import { Elevation } from './elevation.js?v=11';
import { Props } from './props.js?v=11';
import { Traffic } from './traffic.js?v=11';
import { Player } from './player.js?v=11';
import { Input } from './input.js?v=11';
import { FollowCamera } from './camera.js?v=11';
import { Sky } from './sky.js?v=11';
import { Skyline } from './skyline.js?v=11';
import { UI } from './ui.js?v=11';
import { Rail } from './rail.js?v=11';
import { Places } from './places.js?v=11';
import { Save } from './save.js?v=11';
import { Plateau, meteredConnection } from './plateau.js?v=11';
import { Structures } from './structures.js?v=11';
import { texturesReady, cellMaterials } from './meshers.js?v=11';
import { spread } from './step.js?v=11';
import { prepare, prepared } from './programs.js?v=11';

const qs = new URLSearchParams(location.search);
const canvas = document.getElementById('game');

const G = {
  THREE, scene: null, camera: null, renderer: null, config: CONFIG,
  world: null, terrain: null, props: null, traffic: null, player: null, input: null, followCam: null, sky: null, skyline: null,
  ui: null, rail: null, places: null, save: null, plateau: null,
  time: 0, dt: 0, paused: true,
  focus: null,        // {x,z}: where the world should load while the player is being moved (teleport / train)
  noRender: true,     // 3D rendering suspended (title screen, map, train ride, dark screen of a trip)
};
window.__tw = G;

const isMobile = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent) || (navigator.maxTouchPoints > 1 && /Macintosh/.test(navigator.userAgent));

function webglAvailable() {
  try {
    const c = document.createElement('canvas');
    return !!(window.WebGLRenderingContext && (c.getContext('webgl2') || c.getContext('webgl')));
  } catch (e) { return false; }
}

// ---------------------------------------------------------------- renderer / resize
let vw = 0, vh = 0;
function applyPixelRatio() {
  if (!G.renderer) return;
  const pr = Math.min(window.devicePixelRatio || 1, CONFIG.q.pixelRatioMax || 1);
  if (G.renderer.getPixelRatio() !== pr) G.renderer.setPixelRatio(pr);
}
function resize(force) {
  const w = Math.max(1, Math.round(window.innerWidth)), h = Math.max(1, Math.round(window.innerHeight));
  if (!force && w === vw && h === vh) return;
  vw = w; vh = h;
  if (!G.renderer) return;
  applyPixelRatio();
  G.renderer.setSize(w, h, false);
  G.camera.aspect = w / h;
  G.camera.updateProjectionMatrix();
}
function applyQuality() {
  applyPixelRatio();
  if (G.renderer) { G.renderer.setSize(vw, vh, false); G.renderer.shadowMap.enabled = true; G.renderer.shadowMap.needsUpdate = true; }
  if (G.camera) { G.camera.far = Math.max(1500, CONFIG.q.fogFar * 3); G.camera.updateProjectionMatrix(); }
  for (const m of [G.sky, G.traffic, G.props, G.world]) if (m && typeof m.applyQuality === 'function') m.applyQuality();
  if (G.plateau) G.plateau.setQuality(CONFIG.quality);
}

// ---------------------------------------------------------------- main loop
let last = 0, rafId = 0, running = false, prevX = 0, prevZ = 0;
const STEP_MAX = 0.1;       // s, largest simulation step handed to a module
const CATCHUP_MAX = 0.25;   // s, real time the player may cover in one frame (in STEP_MAX slices)

// one failing module must never stop the frame: report it once and carry on
const reported = new Set();
function guard(name, fn) {
  try { fn(); } catch (e) { if (!reported.has(name)) { reported.add(name); console.error('[' + name + ']', e); } }
}

// ---- automatic quality step-down (only while the player has not chosen a quality)
let autoQuality = false, aqT = 0, aqSlow = 0, aqN = 0;
function watchFrameRate(realDt) {
  const ui = G.ui;
  if (!autoQuality || CONFIG.quality === 'low' || G.paused || G.noRender || ui.holding || (G.world.status && G.world.status.loading > 0)) { aqT = 0; aqSlow = 0; aqN = 0; return; }
  aqT += realDt; aqN++;
  if (realDt > 0.05) aqSlow++;                    // slower than 20 fps
  if (aqT < 6) return;
  const slow = aqN >= 12 ? aqSlow / aqN : 1;
  aqT = 0; aqSlow = 0; aqN = 0;
  if (slow < 0.8) return;
  const to = CONFIG.quality === 'high' ? 'mid' : 'low';
  setQuality(to);
  if (G.save && !G.dense) G.save.setQuality(to);
  applyQuality();
  ui._markQuality();
  ui.toast(`画質を「${to === 'mid' ? '中' : '低'}」に下げました`, '動作が重いため ・ メニューで変更できます', 4200);
}

function frame(now) {
  rafId = requestAnimationFrame(frame);
  const real = Math.min((now - last) / 1000, CATCHUP_MAX);
  last = now;
  if (!(real > 0)) return;
  // Modules get at most STEP_MAX per frame; the player catches up in several slices so that the walking speed
  // stays true to the clock even at a low frame rate.
  const dt = Math.min(real, STEP_MAX);
  G.dt = dt; G.time += dt;
  const { player, world, input, ui } = G;

  if (input && input.update) input.update(dt);
  if (!G.paused) {
    prevX = player.pos.x; prevZ = player.pos.z;
    for (let rem = real; rem > 1e-4; rem -= STEP_MAX) player.update(Math.min(rem, STEP_MAX));
    // never walk in an area whose map has not arrived yet
    let holding = false;
    const m = input.move;
    if (m.x * m.x + m.y * m.y > 0.01) {
      const here = world.isReadyAt(player.pos.x, player.pos.z);
      if (!here) {
        player.pos.x = prevX; player.pos.z = prevZ;
        if (player.object3D) { player.object3D.position.x = prevX; player.object3D.position.z = prevZ; }
        holding = true;
      } else {
        const yaw = G.followCam.yaw, s = Math.sin(yaw), c = Math.cos(yaw), l = Math.hypot(m.x, m.y) || 1;
        const ax = (c * m.x + s * m.y) / l, az = (s * m.x - c * m.y) / l;
        holding = !world.isReadyAt(player.pos.x + ax * 1.2, player.pos.z + az * 1.2);
      }
    }
    ui.holding = holding;
  } else ui.holding = false;

  // the background work of a frame takes turns: whoever comes later waits for the next frame once this one has had enough of it
  // (js/plateau.js, js/props.js, js/skyline.js; nobody waits more than two frames)
  G.workT = performance.now();
  const f = G.focus, swaps = world.terrainStats.rebuilds;
  if (G.still) { guard('ui', () => ui.update(dt)); return; }      // (somebody is just looking for his place in the city, in pieces: js/ui.js _still)
  world.update(f ? f.x : player.pos.x, f ? f.z : player.pos.z);
  // a cell rebuilt on better elevation data replaces its ground in this step: the player stands on the new one at once, on the
  // bridge that carried him if it was one (World.beforeSwap → player.hold)
  if (world.terrainStats.rebuilds !== swaps) player.reseat();
  if (G.plateau) guard('plateau', () => G.plateau.update(f ? f.x : player.pos.x, f ? f.z : player.pos.z));
  if (G.structures) guard('structures', () => G.structures.update(dt, f ? f.x : player.pos.x, f ? f.z : player.pos.z));
  if (G.dense) guard('dense', () => G.dense.update(dt));

  if (!G.noRender) {
    G.followCam.update(dt);
    if (G.props && G.props.update) guard('props', () => G.props.update(dt));
    if (!G.paused && G.traffic) guard('traffic', () => G.traffic.update(dt));
    guard('sky', () => { G.sky.update(dt); G.skyline.update(dt); });
  } else {
    if (G.props) guard('props', () => G.props.work(f ? f.x : player.pos.x, f ? f.z : player.pos.z, ui.asking));
    if (world.hurry) guard('programs', () => { prepare(G, now, coming); prepared(G, 3, 2000); });
  }
  guard('ui', () => ui.update(dt));
  if (!G.noRender) G.renderer.render(G.scene, G.camera);
  watchFrameRate(real);
}
// what a cell, or the things standing in it, may be drawn with, whether there is any at the start or not (js/programs.js)
const coming = () => cellMaterials().concat(G.props && G.props.mats ? Object.values(G.props.mats) : [], G.dense ? G.dense.materials() : []);
// everything the first picture is drawn with is there: the painted textures, the programs (after READY_MS it starts without)
const READY_MS = 8000;
async function drawable() {
  const end = performance.now() + READY_MS, sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  await Promise.race([texturesReady(), sleep(READY_MS)]);
  prepare(G, Infinity, coming);
  while (performance.now() < end && !prepared(G, 32)) await sleep(4);
}
function startLoop() { if (running) return; running = true; last = performance.now(); rafId = requestAnimationFrame(frame); }
function stopLoop() { running = false; cancelAnimationFrame(rafId); }

// ---------------------------------------------------------------- boot
// (between two pieces of the start this thread is free for a moment: what has been touched or typed meanwhile is heard)
const breath = () => document.hidden ? null : new Promise((go) => setTimeout(go));
async function boot() {
  const ui = G.ui = new UI(G);
  ui.setBoot('起動しています…', 0.05);

  if (!webglAvailable()) {
    window.__bootOK();
    await ui.showError('このブラウザまたは端末では WebGL（3D 表示）を利用できません。Safari や Chrome の最新版でお試しください。',
      { title: '3D 表示を開始できません', retry: true, retryLabel: '再読み込み' });
    location.reload();
    return;
  }

  // --- saved settings
  await breath();
  const save = G.save = new Save(G);
  const qParam = qs.get('q');
  setQuality(QUALITY[qParam] ? qParam : (save.quality || defaultQuality()));
  // no explicit choice yet: step the quality down automatically if this device cannot keep up
  // (not in the pinned test modes ?q= / ?nosave=1)
  autoQuality = !QUALITY[qParam] && !save.quality && !qs.has('nosave');

  // --- renderer
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: !isMobile || CONFIG.quality !== 'low', powerPreference: 'high-performance', alpha: false, stencil: false });
  } catch (e) {
    window.__bootOK();
    await ui.showError('3D 表示の初期化に失敗しました。ほかのタブやアプリを閉じてから、もう一度お試しください。',
      { title: '3D 表示を開始できません', detail: String(e && e.message || e).slice(0, 160), retryLabel: '再読み込み' });
    location.reload();
    return;
  }
  G.renderer = renderer;
  await breath();
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  G.scene = new THREE.Scene();
  G.camera = new THREE.PerspectiveCamera(60, 1, 0.3, 2000);
  G.scene.add(G.camera);
  resize(true);
  window.addEventListener('resize', () => resize());
  window.addEventListener('orientationchange', () => setTimeout(() => resize(), 250));
  if (window.visualViewport) window.visualViewport.addEventListener('resize', () => resize());
  canvas.addEventListener('webglcontextlost', (e) => {
    e.preventDefault(); stopLoop();
    ui.showError('3D 表示が中断されました。再読み込みすると、保存された現在地から再開できます。', { title: '表示が中断されました', retryLabel: '再読み込み' }).then(() => location.reload());
  });

  // --- modules
  await breath();
  ui.setBoot('データを読み込んでいます…', 0.15);
  G.places = new Places(G);
  G.rail = new Rail(G);
  G.input = new Input(G);
  G.input.enabled = false;
  // what the world is made from (elevation data 地理院タイル, map tiles) is fetched and worked out in workers (at work since js/early.js)
  G.terrain = new Elevation(G);
  G.world = new World(G, link);
  G.world.start();
  G.world.hurry = true;
  await breath();
  G.sky = new Sky(G);
  G.skyline = new Skyline(G);
  await breath();
  G.player = new Player(G);
  G.world.beforeSwap = () => G.player.hold();
  G.followCam = new FollowCamera(G);
  await breath();
  G.props = new Props(G);
  G.traffic = new Traffic(G);
  G.structures = new Structures(G);                         // landmark bridges, and what of the viaducts is only seen from near by
  ui.onQuality = () => { autoQuality = false; applyQuality(); };   // an explicit choice ends the automatic step-down
  window.__bootOK();          // from here on failures are handled with in-game dialogs

  // --- static data (wards, railway network), with retry
  for (;;) {
    try { await Promise.all([G.places.init(), G.rail.init()]); break; }
    catch (e) {
      await ui.showError('ゲームデータを取得できませんでした。通信環境を確認して、もう一度お試しください。', { detail: String(e && e.message || e).slice(0, 160) });
    }
  }
  ui.setBoot('街の準備をしています…', 0.35);
  for (const m of [G.world, G.sky, G.player, G.input, G.followCam, G.props, G.traffic]) {
    if (m && typeof m.init === 'function') {
      for (;;) {
        try { await m.init(); break; }
        catch (e) {
          await ui.showError('地図の初期化に失敗しました。通信環境を確認して、もう一度お試しください。', { title: '地図データの取得に失敗しました', detail: String(e && e.message || e).slice(0, 160) });
          if (G.world.retry) G.world.retry();
        }
      }
    }
  }
  // --- real buildings (PLATEAU). Optional: without them the generated buildings of the map layer are shown.
  // (the data saver follows the saved choice; without one it is on for metered connections; ?lite=1 / ?lite=0 force it)
  const lite = qs.has('lite') ? qs.get('lite') !== '0' : save.plateauLite != null ? save.plateauLite : meteredConnection();
  G.plateau = new Plateau(G, { enabled: save.plateau !== false && qs.get('plateau') !== '0', lite });
  // (?dense=1: some of them with walls drawn anew, for comparing: js/dense.js, loaded for that only)
  if (qs.get('dense') === '1') { try { const D = await Promise.race([import('./dense.js?v=11'), new Promise((r) => setTimeout(r, 8000))]); if (D) G.plateau.dense = G.dense = D.start(G); } catch (e) { G.dense = null; } }
  G.plateau.init().catch(() => { G.plateau.failed = true; /* index unavailable: generated buildings only */ });
  ui.onPlateau = (on) => { G.plateau.setEnabled(on); };
  applyQuality();

  // --- where to start
  const tokyoSt = G.rail.byId(CONFIG.START.stationId);
  const tokyo = lonLatToWorld(CONFIG.START.lon, CONFIG.START.lat);
  const stationPos = tokyoSt ? { x: tokyoSt.x, z: tokyoSt.z } : null;
  const pLat = parseFloat(qs.get('lat')), pLon = parseFloat(qs.get('lon'));
  const hasParam = isFinite(pLat) && isFinite(pLon);
  const auto = hasParam || qs.has('autostart');
  let start = { x: tokyo.x, z: tokyo.z, heading: null, away: stationPos };
  const saved = !hasParam && save.existed && save.pos ? save.pos : null;
  if (hasParam) { const p = lonLatToWorld(pLon, pLat); start = { x: p.x, z: p.z, heading: null, away: null }; }
  else if (saved) { const p = lonLatToWorld(saved.lon, saved.lat); start = { x: p.x, z: p.z, heading: saved.heading, away: null, exact: true, low: saved.low, y: saved.y }; }

  // preload the map around the likely start while the title is shown
  G.focus = { x: start.x, z: start.z };
  G.player.pos.x = start.x; G.player.pos.z = start.z;
  startLoop();
  document.addEventListener('visibilitychange', () => { if (document.hidden) stopLoop(); else startLoop(); });
  const preload = G.world.whenReadyAt(start.x, start.z);
  if (preload && preload.catch) preload.catch(() => {});
  ui.setBoot('東京の地図を読み込んでいます…', 0.55);
  const progTimer = setInterval(() => {
    let ready = false;
    try { ready = G.world.isReadyAt(G.focus ? G.focus.x : start.x, G.focus ? G.focus.z : start.z); } catch (e) { /* loading */ }
    if (ready) ui.setBoot('準備ができました', 1);
  }, 300);

  let trip = { t: 0, b: 0 };                              // (what is here has been on its way since the page was opened: js/early.js)
  if (!auto) {
    const choice = await ui.askStart(!!saved, saved && saved.label ? saved.label : '');
    if (choice === 'tokyo' && saved) trip = undefined;       // (another place than the one that has been loaded so far)
    if (choice === 'tokyo') start = { x: tokyo.x, z: tokyo.z, heading: null, away: stationPos };
  }
  G.focus = { x: start.x, z: start.z };
  ui.setBoot('東京の地図を読み込んでいます…', 0.7);
  const waited = { trip };
  await ui.waitWorld(start.x, start.z, waited);
  clearInterval(progTimer);
  ui.setBoot('準備ができました', 1);

  // --- spawn
  let low = start.low ? G.world.terrainY(start.x, start.z) : undefined;      // the height of his feet if he was below a bridge
  if (typeof start.y === 'number' && Math.abs(G.world.floorY(start.x, start.z, start.y + 0.1) - start.y) < 1) low = start.y + 0.1;      // … or as it was stored: in a tunnel, on one of several decks
  const floor = start.exact ? G.world.floorY(start.x, start.z, low) : 0;
  if (start.exact && !G.world.isBlocked(start.x, start.z, CONFIG.PLAYER_RADIUS, false, low) && !G.world.barred(start.x, start.z, CONFIG.PLAYER_RADIUS - 0.05, floor + 0.1) && !G.world.isAstray(start.x, start.z, floor) && !G.player._penned(start.x, start.z, floor)
    && (floor > G.world.terrainY(start.x, start.z) + 0.5 || ui._offTracks(start.x, start.z, 2.2))) {      // (not between rails: they are fenced in now)
    G.player.teleport(start.x, start.z, start.heading, low);
    G.followCam.yaw = G.player.heading; G.followCam.snap();
    await spread(G.traffic.resetSteps(), 40);
  } else if (start.away) {
    // stand on the street in front of the station, looking away from it
    const p = G.world.nearestWalkable(start.x, start.z) || G.world.collide(start.x, start.z, CONFIG.PLAYER_RADIUS) || start;
    const dx = p.x - start.away.x, dz = p.z - start.away.z;
    const h = dx * dx + dz * dz > 4 ? Math.atan2(dx, -dz) : Math.PI * 1.5;
    G.player.teleport(p.x, p.z, h); G.player._free();
    G.followCam.yaw = h; G.followCam.snap();
    await spread(G.traffic.resetSteps(), 40);
    if (tokyoSt) ui.setArrival(tokyoSt);
  } else await ui.arriveNear(start.x, start.z, start.heading, await ui.startSpot(start.x, start.z, waited.trip.slow));   // no heading: it picks one with a free view
  G.focus = null;
  if (tokyoSt && !hasParam) save.visitStation(tokyoSt.id);

  // render a few frames behind the title so the first visible frame is complete
  try { await drawable(); } catch (e) { console.error(e); }
  G.noRender = G.world.hurry = false;
  await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r())));
  ui.beginPlay();

}

boot().catch((e) => {
  console.error(e);
  const detail = String(e && e.message || e).slice(0, 160);
  if (G.ui && G.renderer) {
    G.ui.showError('ゲームの起動中に問題が発生しました。再読み込みしてお試しください。', { title: '起動できませんでした', detail, retryLabel: '再読み込み' }).then(() => location.reload());
  } else if (window.__bootFail) window.__bootFail(null, detail);
});
