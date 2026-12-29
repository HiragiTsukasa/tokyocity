// Dressed buildings (?dense=1): the letters of their boards, painted with the fonts of the device into one picture with a single channel (0 board, 255 letter).
// The colours are not in it: the corners of a board carry them (js/densemat.js). Runs in js/denseworker.js, or on the page where no worker can paint.
//
// A plan (js/densemake.js: boards) is { w, h, items: [{ x, y, w, h, lines: [text], dir: 'h' | 'v', f: 'b' | 'r' }] }: rectangles in pixels from the upper left
// corner of the picture, the text to be fitted into each. Every text comes from a record; nothing is added to it and nothing left out.

/** Paints a plan on a 2D context of its size, one item per step. */
export function* paint(g, plan) {
  g.fillStyle = '#000'; g.fillRect(0, 0, plan.w, plan.h);
  for (const it of plan.items) yield it;      // (no letters yet)
}
/** The red channel of what has been painted → { w, h, data: Uint8Array }, rows from the top. */
export function channel(g, w, h) {
  const p = g.getImageData(0, 0, w, h).data, data = new Uint8Array(w * h);
  for (let i = 0; i < data.length; i++) data[i] = p[i * 4];
  return { w, h, data };
}
/** The letters of a plan in one go, or null where there is no canvas away from the page. */
export function letters(plan) {
  if (!plan || typeof OffscreenCanvas === 'undefined') return null;
  const g = new OffscreenCanvas(plan.w, plan.h).getContext('2d', { willReadFrequently: true });
  if (!g) return null;
  for (const s of paint(g, plan)) void s;
  return channel(g, plan.w, plan.h);
}
/** The same on the page, a generator that yields after every item (js/step.js); its value is the picture, or null. */
export function* lettersHere(plan) {
  if (!plan) return null;
  const c = document.createElement('canvas'); c.width = plan.w; c.height = plan.h;
  const g = c.getContext('2d', { willReadFrequently: true });
  if (!g) return null;
  yield* paint(g, plan);
  const out = channel(g, plan.w, plan.h);
  c.width = c.height = 1;
  return out;
}
