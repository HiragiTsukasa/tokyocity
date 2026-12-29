// The bench: sky, sun, haze and shadow of the game (js/sky.js) at noon, one test wall at a time (scenes.js), a camera in front of it.
//   bench.look(name, { d, h, x, at, q, t }) one picture · bench.sheet([[name, o, title], …], cols) several in one · bench.calm(…) the measure of flicker · bench.cost(…)
// By hand: serve the repository's root and open /.github/dev-tools/dense/bench/.
import * as THREE from '../../../../lib/three.module.min.js';
import { Sky } from '../../../../js/sky.js?v=10';
import { CONFIG } from '../../../../js/config.js?v=10';
import * as mat from '../../../../js/densemat.js?v=10';
import { letters, lettersHere } from '../../../../js/densetext.js?v=10';
import { run } from '../../../../js/step.js?v=10';
import { SCENES } from './scenes.js';

const canvas = document.getElementById('c'), renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true, stencil: false, alpha: false });
renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1;
renderer.debug.onShaderError = (gl, p, v, f) => { const s = [v, f].map((x) => gl.getShaderInfoLog(x)).join('\n'); const src = gl.getShaderSource(f).split('\n'), vs = gl.getShaderSource(v).split('\n'); console.error('SHADER ' + s + gl.getProgramInfoLog(p) + (s.match(/ERROR: 0:(\d+)/g) || []).map((e) => { const n = +e.split(':')[2]; return '\n' + n + ' F ' + src[n - 1] + ' | V ' + vs[n - 1]; }).join('')); };
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(60, 1, 0.3, 2000), made = new Map();
const G = { scene, renderer, camera, player: { pos: new THREE.Vector3(), groundY: 0 }, config: { q: { shadow: true, shadowSize: 1024, fogNear: 225, fogFar: 425 } } };
const sky = new Sky(G);
const ground = new THREE.Mesh(new THREE.PlaneGeometry(1600, 1600).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ color: 0x8c8c88 })); ground.receiveShadow = true; scene.add(ground);
const post = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 7), new THREE.MeshLambertMaterial({ color: 0x777777 })); post.position.set(-5, 3.5, 4.5); post.castShadow = true; scene.add(post);

function get(name) {
  let g = made.get(name);
  if (g) return g;
  const R = SCENES[name]().result(); g = new THREE.Group();
  const body = mat.bodyMesh(R.body, R.table); body.castShadow = body.receiveShadow = true; g.add(body);
  if (R.boards) { const t = performance.now(), L = letters(R.plan); g.userData.textMs = performance.now() - t; g.userData.L = L; g.userData.plan = R.plan; const b = mat.boardMesh(R.boards, L); b.receiveShadow = true; g.add(b); }
  if (R.small.n) { const s = mat.smallMesh(R.small.n + 4); s.userData.data.set(R.small.data); mat.smallFilled(s, R.small.n); g.add(s); }
  g.userData.body = body; scene.add(g); made.set(name, g); g.visible = false;
  return g;
}
const plain = new THREE.MeshLambertMaterial({ color: 0xb0aca4 }); plain.userData.fade = { value: 1 };
let W = 390, H = 844, q = '';
function size(w, h) { W = w; H = h; renderer.setPixelRatio(1); renderer.setSize(w, h); camera.aspect = w / h; const a = w / h; camera.fov = a >= 1.3 ? 56 : a >= 1 ? 56 + (1.3 - a) / 0.3 * 6 : Math.min(72, 62 + (1 - a) * 18); camera.updateProjectionMatrix(); }
/** d: metres before the wall, h: height of the eye, x: aside, at: [x, y] looked at, q: quality, t: s on the screens, fade, src, fov. */
function look(name, o = {}) {
  const { d = 25, h = 1.7, x = 0, at = [0, 8], t = 10, fade = 1, src = 0, fov } = o;
  if (o.w) size(o.w, o.h2); else if (W !== 390 || H !== 844) size(390, 844);
  if (fov) { camera.fov = fov; camera.updateProjectionMatrix(); }
  if ((o.q || 'mid') !== q) { q = o.q || 'mid'; mat.setQuality(q); sky.sun.castShadow = q !== 'low'; }
  if (o.depthTo !== undefined) mat.shared.depthTo.value = mat.shared.roomTo.value = o.depthTo;
  for (const [n, g] of made) g.visible = n === name;
  const g = get(name); g.visible = true;
  post.visible = !o.nopost; mat.shared.time.value = t; mat.shared.src.value = src;
  g.children.forEach((m) => { m.material.userData.fade.value = fade; });
  camera.position.set(x, h, d); camera.lookAt(at[0], at[1], 0); camera.updateMatrixWorld();
  G.player.pos.set(0, 0, Math.min(d, 20)); sky.update(0);
  renderer.render(scene, camera);
  if (o.depthTo !== undefined) mat.setQuality(q);
  return g;
}
const shot = (name, o, type = 'image/png') => { look(name, o); return canvas.toDataURL(type, 0.9); };
/** Several pictures in one: list = [[scene, options, title]], cols wide, each at `k` of its size. */
function sheet(list, cols, k = 1) {
  const c = document.createElement('canvas'), g = c.getContext('2d'), w0 = (list[0][1].w || 390) * k, h0 = (list[0][1].h2 || 844) * k;
  c.width = cols * w0; c.height = Math.ceil(list.length / cols) * h0; g.font = '13px sans-serif';
  list.forEach(([n, o, title], i) => { look(n, o); const x = (i % cols) * w0, y = Math.floor(i / cols) * h0; const z = o.zoom || 1; g.imageSmoothingEnabled = z === 1; g.drawImage(canvas, W * (0.5 - 0.5 / z), H * (0.5 - 0.5 / z), W / z, H / z, x, y, w0, h0); if (title) { g.fillStyle = 'rgba(0,0,0,.6)'; g.fillRect(x, y, g.measureText(title).width + 10, 18); g.fillStyle = '#fff'; g.fillText(title, x + 5, y + 13); } });
  return c.toDataURL('image/jpeg', 0.9);
}
function pixels() { const gl = renderer.getContext(), p = new Uint8Array(W * H * 4); gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, p); const l = new Float32Array(W * H); for (let i = 0; i < l.length; i++) l[i] = 0.2126 * p[i * 4] + 0.7152 * p[i * 4 + 1] + 0.0722 * p[i * 4 + 2]; return l; }
/** Same wall from n places `step` m apart (sideways and a third of it upwards). Each picture is compared with the one before, the pixels of the wall only (a box in
 *  the middle that lies on it at all places): mean and 99th percentile of the difference in brightness (0 … 255), and how much 8 × 8 blocks change. raw: without averaging. */
function calm(name, d, { n = 8, step = 0.04, raw = false, fine = 1, box = [0.35, 0.65, 0.42, 0.52], at = [0, 12], ...o } = {}) {
  const g = get(name), m = g.userData.body.material;
  if (raw) { m.defines.TW_RAW = ''; m.needsUpdate = true; }
  size(390 * fine, 844 * fine);                // (fine: drawn so many times finer and brought down: what an ideal picture would change)
  if (fine > 1) o = { ...o, w: W, h2: H };
  let last = null, lastB = null, sum = 0, cnt = 0, hist = new Uint32Array(256), bs = 0, bc = 0, bm = 0;
  const w = 390, h = 844, x0 = Math.floor(box[0] * w), x1 = Math.floor(box[1] * w), y0 = Math.floor(box[2] * h), y1 = Math.floor(box[3] * h);
  for (let i = 0; i < n; i++) {
    look(name, { d, x: i * step, h: 1.7 + i * step / 3, at: [at[0] + i * step, at[1] + i * step / 3], nopost: true, ...o });
    let l = pixels(); const B = [];
    if (fine > 1) { const q = new Float32Array(w * h); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) q[Math.floor(y / fine) * w + Math.floor(x / fine)] += l[y * W + x] / fine / fine; l = q; }
    for (let y = y0; y + 8 <= y1; y += 8) for (let x = x0; x + 8 <= x1; x += 8) { let s = 0; for (let j = 0; j < 8; j++) for (let k = 0; k < 8; k++) s += l[(y + j) * w + x + k]; B.push(s / 64); }
    if (last) { for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) { const e = Math.abs(l[y * w + x] - last[y * w + x]); sum += e; cnt++; hist[Math.min(255, Math.round(e))]++; } B.forEach((b, j) => { const e = Math.abs(b - lastB[j]); bs += e; bc++; bm = Math.max(bm, e); }); }
    last = l; lastB = B;
  }
  if (raw) { delete m.defines.TW_RAW; m.needsUpdate = true; }
  let c = 0, p99 = 0; while (p99 < 255 && (c += hist[p99]) < cnt * 0.99) p99++;
  return { mean: +(sum / cnt).toFixed(2), p99, block: +(bs / bc).toFixed(2), blockMax: +bm.toFixed(1) };
}
/** Milliseconds per picture (the software renderer: only the ratios mean something), variants by turns: list = { title: [scene, options, defines] }. */
function cost(list, rounds = 6) {
  const out = {}, gl = renderer.getContext(), one = new Uint8Array(4), names = Object.keys(list);
  for (const n of names) out[n] = [];
  for (let r = 0; r <= rounds; r++) for (const n of names) {
    const [name, o, defs = []] = list[n], m = get(name).userData.body.material;
    if (defs[0] === 'LAMBERT') { const b = get(name).userData.body, was = b.material; b.material = plain; look(name, o); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, one); const t = performance.now(); look(name, o); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, one); if (r) out[n].push(performance.now() - t); b.material = was; continue; }
    const change = Object.keys(m.defines).filter((k) => k !== 'TW_LOW').sort().join() !== [...defs].sort().join();
    if (change) { for (const k of Object.keys(m.defines)) if (k !== 'TW_LOW') delete m.defines[k]; defs.forEach((k) => { m.defines[k] = ''; }); m.needsUpdate = true; look(name, o); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, one); }
    const t = performance.now(); look(name, o); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, one);
    if (r) out[n].push(performance.now() - t);
  }
  for (const n of names) { const a = out[n].sort((x, y) => x - y); out[n] = +a[a.length >> 1].toFixed(1); }
  for (const n of names) { const m = get(list[n][0]).userData.body.material; for (const k of Object.keys(m.defines)) if (k !== 'TW_LOW') { delete m.defines[k]; m.needsUpdate = true; } }
  return out;
}
/** The letter picture of a scene as it was painted (the worker's way), and whether the page's way gives the same. */
function lettersOf(name) {
  const g = get(name), L = g.userData.L, c = document.createElement('canvas'); c.width = L.w; c.height = L.h; const x = c.getContext('2d'), im = x.createImageData(L.w, L.h);
  for (let i = 0; i < L.data.length; i++) { im.data[i * 4] = im.data[i * 4 + 1] = im.data[i * 4 + 2] = L.data[i]; im.data[i * 4 + 3] = 255; } x.putImageData(im, 0, 0);
  const P = run(lettersHere(g.userData.plan)); let diff = 0; for (let i = 0; i < P.data.length; i++) if (Math.abs(P.data[i] - L.data[i]) > 8) diff++;
  return { url: c.toDataURL('image/png'), diff, ms: Math.round(g.userData.textMs), items: g.userData.plan.items.length, w: L.w, h: L.h };
}
size(390, 844);
window.bench = { look, shot, sheet, calm, cost, lettersOf, names: Object.keys(SCENES), programs: () => renderer.info.programs.length, coming: () => { const s = new THREE.Scene(); for (const m of mat.coming()) s.add(new THREE.Mesh(new THREE.BufferGeometry(), m)); renderer.compile(s, camera, scene); }, drop: (n) => { const g = made.get(n); g.children.forEach(mat.dispose); scene.remove(g); made.delete(n); return renderer.info.memory; } };
const bar = document.getElementById('bar');
for (const n of Object.keys(SCENES)) { const b = document.createElement('button'); b.textContent = n; b.onclick = () => look(n, { d: 25 }); bar.append(b); }
look('house', { d: 28, at: [0, 11] });
document.documentElement.dataset.ready = '1';
