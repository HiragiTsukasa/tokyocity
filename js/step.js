// The build of a cell is spread over many frames in small steps (js/world.js). One clock serves everything that takes part
// in it: the builder calls begin() when a step starts, and whatever does the work hands back (yield) as soon as due() says
// that the step has lasted long enough, however many parts have shared it. Outside of a build due() is always true.
const SLICE = 3;             // ms
let t0 = -Infinity;
export function begin() { t0 = performance.now(); }
export function due() { return performance.now() - t0 > SLICE; }
/** Runs a generator to its end in one go and returns its value. */
export function run(g) { for (;;) { const r = g.next(); if (r.done) return r.value; } }
/**
 * The same spread out: pieces of about `ms`, and between two of them this thread is free for frames, input and what the workers have to say. For
 * work whose place nobody else changes meanwhile (an arrival that is still dark). Resolves with the value.
 */
export async function spread(g, ms = 12) {
  for (let t = performance.now(); ;) {
    begin();
    const r = g.next();
    if (r.done) return r.value;
    // (in the background a timer would take a second)
    if (performance.now() - t < ms || (typeof document !== 'undefined' && document.hidden)) continue;
    await new Promise((go) => setTimeout(go));
    t = performance.now();
  }
}
