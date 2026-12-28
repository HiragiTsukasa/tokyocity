// Shader programs, ready before they are needed. A graphics driver takes tens of milliseconds to make one, on a phone more, and a program
// that is asked for together with the picture that needs it holds up this thread until it is there. So the driver is asked behind the
// title, as soon as something has come in that is drawn with a program it has not made yet, and works on it while the rest of the
// place is being loaded: the programs of what stands in the scene, those of its shadows, and those of what is bound to turn up at the
// next corner (`coming`).
import * as THREE from '../lib/three.module.min.js';

const EVERY = 150;                     // ms between two looks at the scene
const done = new WeakMap();            // material → the kinds of objects its program has been asked for with (bits)
const shades = new Map();              // side → what shadows are drawn with: a material inside three.js, of which this is a twin (the same program)
const SHADE = { [THREE.FrontSide]: THREE.BackSide, [THREE.BackSide]: THREE.FrontSide, [THREE.DoubleSide]: THREE.DoubleSide };   // (as in three.js: WebGLShadowMap)
const shade = (side) => { let m = shades.get(side); if (!m) shades.set(side, m = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side })); return m; };
// what else decides which program a material is drawn with
const kindOf = (o) => 1 << ((o.isInstancedMesh ? o.instanceColor ? 2 : 1 : 0) + (o.isSkinnedMesh ? 3 : 0));
const EMPTY = new THREE.BufferGeometry();
const since = new WeakMap();           // program → when it was first seen
const known = new WeakSet();           // programs whose variables have been looked up
let at = 0, target = null, small = false;

/** Called in every frame behind the title. coming(): materials that are not in the scene yet. */
export function prepare(G, t, coming) {
  if (t < at) return;
  at = t + EVERY;
  const lit = [], dark = [], shadows = G.renderer.shadowMap.enabled && G.sky.sun.castShadow;
  const once = (m, kind) => { const k = done.get(m) | 0; if (k & kind) return false; done.set(m, k | kind); return true; };
  G.scene.traverse((o) => {
    if (!o.material) return;
    const kind = kindOf(o), M = [].concat(o.material);
    if (M.filter((m) => once(m, kind)).length) lit.push(o);
    if (!shadows || !o.castShadow) return;
    const own = o.customDepthMaterial, side = SHADE[M[0].side], m = own || shade(side);
    if (own) own.side = side;
    if (once(m, kind)) dark.push(Object.create(o, { material: { value: m } }));
  });
  if (!lit.length && !dark.length) { const m = coming().find((k) => once(k, 1)); if (m) lit.push(new THREE.Mesh(EMPTY, m)); }
  const all = (l) => ({ traverse: (f) => l.forEach(f), traverseVisible() {} }), R = G.renderer;
  if (lit.length) R.compile(all(lit), G.camera, G.scene);
  const into = () => R.setRenderTarget(target || (target = new THREE.WebGLRenderTarget(1, 1)));
  if (!lit.length && !dark.length && !small && G.plateau && G.plateau.ready) {   // what photos are drawn smaller with, into a target, too
    small = true; const B = G.plateau.blit();
    into(); R.compile(B.scene, B.cam); R.setRenderTarget(null);
  }
  if (dark.length) {
    // (as the shadows are drawn: into a target, without the haze of the scene)
    into();
    R.compile(all(dark), G.camera, { traverseVisible: (f) => G.scene.traverseVisible((o) => { if (o.isLight) f(o); }) });
    R.setRenderTarget(null);
  }
}
/** Has the driver made everything it was asked for? What is asked of a program before its first use is asked here, too: a few ms each, for about
    `ms`; age: only of those that were asked for so many ms ago (where the driver does not say how far it is, asking for a new one would wait for it). */
export const prepared = (G, ms, age = 0) => {
  let all = true;
  const t = performance.now();
  for (const p of G.renderer.info.programs) {
    if (known.has(p)) continue;
    if (age) { const s = since.get(p); if (s === undefined) since.set(p, t); if (!(t - s > age)) { all = false; continue; } }
    if (!p.isReady()) { all = false; continue; }
    if (performance.now() - t > ms) return false;
    known.add(p); p.getUniforms(); p.getAttributes();
  }
  return all;
};
