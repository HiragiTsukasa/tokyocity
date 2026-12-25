// The painting that is done away from the main thread (js/paintworker.js). ask(m) gives a slip { done, value }: value is there as soon
// as done is true, or null if the worker could not do it; ask() gives null when there is no such worker: a browser without a canvas
// in workers (Chrome before 69, Firefox before 105, Safari before 16.4), or one whose worker has failed or gone silent. Whoever asked
// then paints himself, in small steps.
const SILENT = 30000;            // ms without an answer while something is asked for
let w = null, gone = typeof OffscreenCanvas === 'undefined' || typeof Worker === 'undefined', last = 0, timer = 0;
const slips = new Map();

const settle = (s, value) => { s.done = true; s.value = value; if (s.on) s.on(value); };
function quit() {
  gone = true;
  if (w) { w.terminate(); w = null; }
  clearTimeout(timer);
  for (const s of slips.values()) settle(s, null);
  slips.clear();
}
function wait() { clearTimeout(timer); if (slips.size) timer = setTimeout(quit, SILENT); }

export function ask(m) {
  if (gone) return null;
  try {
    if (!w) {
      w = new Worker(new URL('./paintworker.js?v=5', import.meta.url), { type: 'module' });
      w.onerror = (e) => { if (e && e.preventDefault) e.preventDefault(); quit(); };
      w.onmessage = (e) => {
        const s = slips.get(e.data.id);
        if (!s) return;
        if (e.data.error) { quit(); return; }
        slips.delete(e.data.id); wait(); settle(s, e.data.value);
      };
    }
    const s = { done: false, value: null, on: null };
    slips.set(m.id = ++last, s); wait();
    w.postMessage(m);
    return s;
  } catch (e) { quit(); return null; }
}
/** The same as a promise (null: do it yourself). */
export const asked = (m) => new Promise((resolve) => { const s = ask(m); if (!s) resolve(null); else if (s.done) resolve(s.value); else s.on = resolve; });
