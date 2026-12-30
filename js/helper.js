// What is worked out away from the main thread beside the map cells (js/helperworker.js): the generated textures, the sign boards, and
// what a real model over a street or tracks is and what stands under it. ask(m) gives a slip { done, value }: value is there as soon as done is true, or null
// if the worker could not do it. ask() gives null when there is no such worker: a browser without module workers (Chrome before 80,
// Firefox before 114, Safari before 15) or one whose worker has failed or gone silent, and for painting also a browser that has no
// canvas in workers (Chrome before 69, Firefox before 105, Safari before 16.4). Whoever asked then does it himself, in small steps.
const SILENT = 30000;            // ms without an answer while something is asked for
const CANVAS = typeof OffscreenCanvas !== 'undefined';
let w = null, gone = typeof Worker === 'undefined', last = 0, timer = 0, due = 0;
const slips = new Map();

const settle = (s, value) => { s.done = true; s.value = value; if (s.on) s.on(value); };
function quit() {
  gone = true;
  if (w) { w.terminate(); w = null; }
  clearTimeout(timer);
  const all = [...slips.values()];
  slips.clear();
  for (const s of all) settle(s, null);
}
// (a page that has been in the background gets its timers and the answers at once, in any order: a timer that comes late starts again)
const silent = () => { if (Date.now() - due > 2000 || (typeof document !== 'undefined' && document.hidden)) wait(); else quit(); };
function wait() { clearTimeout(timer); if (slips.size) { due = Date.now() + SILENT; timer = setTimeout(silent, SILENT); } }

/** m: what js/helperworker.js takes; transfer: buffers in it that are handed over. */
export function ask(m, transfer) {
  if (gone || (!CANVAS && !m.survey && !m.posts)) return null;
  try {
    if (!w) {
      w = new Worker(new URL('./helperworker.js?v=11', import.meta.url), { type: 'module' });
      w.onerror = (e) => { if (e && e.preventDefault) e.preventDefault(); quit(); };
      w.onmessage = (e) => {
        const s = slips.get(e.data.id);
        if (!s) return;
        slips.delete(e.data.id); wait();
        settle(s, e.data.error ? null : e.data.value);
      };
    }
    const s = { done: false, value: null, on: null };
    slips.set(m.id = ++last, s); wait();
    w.postMessage(m, transfer || []);
    return s;
  } catch (e) { quit(); return null; }
}
/** The same as a promise (null: do it yourself). */
export const asked = (m) => new Promise((resolve) => { const s = ask(m); if (!s) resolve(null); else if (s.done) resolve(s.value); else s.on = resolve; });
