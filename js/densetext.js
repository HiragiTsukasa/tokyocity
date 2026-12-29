// Dressed buildings (?dense=1): the letters of their boards, painted with the fonts of the device into one picture with a single channel (0 board, 255 letter).
// The colours are not in it: the corners of a board carry them (js/densemat.js). Runs in js/denseworker.js, or on the page where no worker can paint.
//
// A plan (js/densemake.js: boards) is { w, h, items: [{ x, y, w, h, lines: [text], dir: 'h' | 'v', f: 'b' | 'r' }] }: rectangles in pixels from the upper left
// corner of the picture, the text to be fitted into each. Every text comes from a record; nothing is added to it and nothing left out.
// Letters differ from device to device, so every text is measured here: too long for its board, it is squeezed to 0.72 of its width at most, then set smaller.

const FONT = "'Hiragino Sans','Hiragino Kaku Gothic ProN','Noto Sans JP','Yu Gothic','Meiryo',sans-serif";      // (as in js/signs.js)
// upright text turns these …
const ROT_CH = new Set(['ー', '-', '－', '−', '―', '—', '–', '〜', '～', '~', '(', ')', '（', '）', '「', '」', '『', '』', '【', '】', '〈', '〉', '[', ']', '…', '=', '＝', '：', ':']);
// … and moves these to the upper right of their square
const HIGH_CH = new Set(Array.from('、。，．')), SMALL_CH = new Set(Array.from('ぁぃぅぇぉっゃゅょゎァィゥェォッャュョヮ'));
const JA = /[\u3000-\u9fff\uf900-\ufaff\uff01-\uff9f]/;
const SQUEEZE = 0.72, PROBE = 100;      // px: every text is measured at this size and scaled from there

const face = (it, px) => `${it.f === 'r' ? '' : 'bold '}${px}px ${FONT}`;
/** The ink of a text at PROBE px: width of the line, how far the letters rise and sink. */
function ink(g, it, text) {
  g.font = face(it, PROBE);
  const m = g.measureText(text), up = m.actualBoundingBoxAscent, down = m.actualBoundingBoxDescent;
  return { w: Math.max(m.width, 1), up: Number.isFinite(up) && up + down > 1 ? up : 72, down: Number.isFinite(down) && up + down > 1 ? down : 8 };
}
/** One line along a strip of w × h with its middle at 0, 0 (the context is moved there). high: share of the strip's height that the letters fill. */
function along(g, it, text, w, h, high) {
  const m = ink(g, it, text), pad = Math.min(h * 0.3, w * 0.06), room = w - 2 * pad;
  // (kanji and kana fill their square, capitals only two thirds of it: both may fill the board alike, but a line of small letters keeps to its size)
  let px = h * high / Math.max(m.up + m.down, 62) * PROBE, sx = 1;
  const wide = m.w * px / PROBE;
  if (wide > room) { sx = Math.max(SQUEEZE, room / wide); px *= Math.min(1, room / (wide * sx)); }
  g.font = face(it, px);
  g.save(); g.scale(sx, 1); g.fillText(text, 0, (m.up - m.down) / 2 * px / PROBE); g.restore();
}
/** One line down a strip of w × h, letter under letter, its middle at 0, 0. */
function down(g, it, text, w, h) {
  const ch = Array.from(text).map((c) => (/\s/.test(c) ? null : c)), many = ch.reduce((n, c) => n + (c ? 1 : 0.4), 0) || 1;
  const pad = Math.min(w * 0.12, h * 0.04), room = h - 2 * pad;
  let px = w * 0.84, step = px * 1.04, sy = 1;
  if (many * step > room) { sy = Math.max(SQUEEZE, room / (many * step)); const k = Math.min(1, room / (many * step * sy)); px *= k; step *= k; }
  g.font = face(it, px);
  // (a word in Latin letters stands on one line with the rest: every letter by its own middle, the height by the capitals)
  let y = -many * step * sy / 2;
  for (const c of ch) {
    const s = step * (c ? 1 : 0.4) * sy;
    if (c) {
      const m = g.measureText(c), ja = JA.test(c), up = m.actualBoundingBoxAscent, dn = m.actualBoundingBoxDescent;
      g.save(); g.translate(0, y + s / 2);
      if (ROT_CH.has(c)) { g.rotate(Math.PI / 2); g.scale(sy, 1); g.fillText(c, 0, px * 0.36); }
      else {
        g.scale(1, sy);
        if (HIGH_CH.has(c)) g.fillText(c, px * 0.6, -px * 0.24);
        else if (SMALL_CH.has(c)) g.fillText(c, px * 0.08, px * 0.28);
        else g.fillText(c, 0, ja || !Number.isFinite(up) ? px * 0.36 : /[a-z]/.test(c) ? px * 0.34 : (up - dn) / 2);
      }
      g.restore();
    }
    y += s;
  }
}
/** Down a board, but in Latin letters that nobody would set one under the other: the whole line lies on its side. */
const lies = (it, text) => (typeof it.turn === 'boolean' ? it.turn : !JA.test(text) && (/[a-z]{2}/.test(text) || Array.from(text).length > 9));

/** Paints a plan on a 2D context of its size, one item per step. */
export function* paint(g, plan) {
  g.fillStyle = '#000'; g.fillRect(0, 0, plan.w, plan.h);
  g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'alphabetic';
  for (const it of plan.items) {
    const lines = (it.lines || []).map((t) => String(t).trim()).filter(Boolean), n = lines.length;
    if (n) {
      g.save(); g.beginPath(); g.rect(it.x, it.y, it.w, it.h); g.clip();
      g.translate(it.x + it.w / 2, it.y + it.h / 2);
      if (it.dir === 'v') {
        const w = it.w / n;
        lines.forEach((t, i) => {                    // the first line at the right
          g.save(); g.translate(((n - 1) / 2 - i) * w, 0);
          if (lies(it, t)) { g.rotate(Math.PI / 2); along(g, it, t, it.h, w, 0.62); } else down(g, it, t, w, it.h);
          g.restore();
        });
      } else {
        const all = it.h * (n > 1 ? 0.92 : 1), h = all / n;
        lines.forEach((t, i) => { g.save(); g.translate(0, (i + 0.5) * h - all / 2); along(g, it, t, it.w, h, n > 1 ? 0.76 : 0.68); g.restore(); });
      }
      g.restore();
    }
    yield;
  }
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
  try {
    const g = new OffscreenCanvas(plan.w, plan.h).getContext('2d', { willReadFrequently: true });
    if (!g) return null;
    for (const s of paint(g, plan)) void s;
    return channel(g, plan.w, plan.h);
  } catch (e) { return null; }                       // (some browsers have the canvas, but not for writing on: the page does it)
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
