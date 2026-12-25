// Paints away from the main thread (js/painter.js): the generated textures (js/textures.js) while the title is shown, later on the
// sign boards of the cells (js/signs.js). A module worker with a canvas of its own (OffscreenCanvas). It gets { id, … } and answers
// { id, value }, pixels being handed over without a copy, or { id, error }:
//   set: name                 → one of the texture sets
//   names: [[name, px], …]    → how the names are set on boards, one answer for each (signs.js: setName)
//   boards: […], w, h         → the pixels (RGBA) of a picture with all of them
import { SETS } from './textures.js?v=5';
import { setName, paintBoards } from './signs.js?v=5';
import { run } from './step.js?v=5';

let cv = null, g = null;
const ctx = (w, h) => {
  if (!cv) { cv = new OffscreenCanvas(w, h); g = cv.getContext('2d', { willReadFrequently: true }); } else if (w > 1) { cv.width = w; cv.height = h; }
  return g;
};
self.onmessage = (e) => {
  const m = e.data, id = m.id;
  try {
    if (m.set) { const value = run(SETS[m.set]()); self.postMessage({ id, value }, [value.data.buffer]); }
    else if (m.names) { const c = ctx(1, 1); self.postMessage({ id, value: m.names.map(([name, px]) => setName(c, name, px)) }); }
    else { const c = ctx(m.w, m.h); run(paintBoards(c, m.w, m.h, m.boards)); const value = c.getImageData(0, 0, m.w, m.h).data; self.postMessage({ id, value }, [value.buffer]); }
  } catch (err) { self.postMessage({ id, error: String(err && err.message || err) }); }
};
