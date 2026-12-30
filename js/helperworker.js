// Works beside the main thread (js/helper.js) on what is not a map cell. A module worker; for painting it has a canvas of its own
// (OffscreenCanvas). It gets { id, … } and answers { id, value }, pixels being handed over without a copy, or { id, error }:
//   set: name                 → one of the generated texture sets (js/textures.js), while the title is shown
//   names: [[name, px], …]    → how the names are set on sign boards, one answer for each (js/signs.js: setName)
//   boards: […], w, h         → the pixels (RGBA) of a picture with all of these boards
//   survey: job               → what the real models of a tile over streets and tracks are (js/openings.js: surveyAll)
//   posts: job                → what stands under those that are opened (js/openings.js: postsAll)
import { SETS } from './textures.js?v=12';
import { setName, paintBoards } from './signs.js?v=12';
import { surveyAll, postsAll } from './openings.js?v=12';
import { run } from './step.js?v=12';

let cv = null, g = null;
const ctx = (w, h) => {
  if (!cv) { cv = new OffscreenCanvas(w, h); g = cv.getContext('2d', { willReadFrequently: true }); } else if (w > 1) { cv.width = w; cv.height = h; }
  return g;
};
self.onmessage = (e) => {
  const m = e.data, id = m.id;
  try {
    if (m.set) { const value = run(SETS[m.set]()); self.postMessage({ id, value }, [value.data.buffer]); }
    else if (m.survey) { const value = surveyAll(m.survey); self.postMessage({ id, value }, value.filter((C) => C && C.plan).map((C) => C.plan.lab.buffer)); }
    else if (m.posts) self.postMessage({ id, value: postsAll(m.posts) });
    else if (m.names) { const c = ctx(1, 1); self.postMessage({ id, value: m.names.map(([name, px]) => setName(c, name, px)) }); }
    else { const c = ctx(m.w, m.h); run(paintBoards(c, m.w, m.h, m.boards)); const value = c.getImageData(0, 0, m.w, m.h).data; self.postMessage({ id, value }, [value.buffer]); }
  } catch (err) { self.postMessage({ id, error: String(err && err.message || err) }); }
};
