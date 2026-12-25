// The sign boards of the shops and bus stops of a cell: how a name is set on a board, and how all boards of a cell are painted
// into one picture of SLOT_W × SLOT_H slots. g is the 2D context of a canvas or of an OffscreenCanvas: js/helperworker.js does both
// away from the main thread, js/props.js itself where no worker can.
export const FONT = "'Hiragino Sans','Hiragino Kaku Gothic ProN','Noto Sans JP','Yu Gothic','Meiryo',sans-serif";
export const SLOT_W = 256, SLOT_H = 64;
const ROT_CH = new Set(['ー', '-', '－', '−', '―', '〜', '～', '(', ')', '（', '）', '「', '」', '…', '=', '＝']);
const NO_HEAD = new Set(Array.from('ーぁぃぅぇぉっゃゅょゎァィゥェォッャュョヮ・、。，．）)」』】〉》ゝゞ々-'));

export function fitText(g, text, maxW, minScale) {
  let w = g.measureText(text).width, sx = 1;
  if (w > maxW) {
    sx = Math.max(minScale, maxW / w);
    if (w * sx > maxW + 0.5) {
      let chars = Array.from(text);
      while (chars.length > 2 && g.measureText(chars.join('') + '…').width * sx > maxW) chars.pop();
      text = chars.join('') + '…'; w = g.measureText(text).width;
    }
  }
  return { text, w, sx };
}
const isAl = (c) => /[A-Za-z0-9'&.]/.test(c);
function splitTwo(name) {
  const ch = Array.from(name), n = ch.length;
  let cut = -1, bd = Infinity;
  for (let i = 1; i < n - 1; i++) if (/[\s\u3000]/.test(ch[i])) { const d = Math.abs(i - n / 2); if (d < bd && d <= n * 0.3) { bd = d; cut = i; } }
  if (cut > 0) return [ch.slice(0, cut).join('').trim(), ch.slice(cut + 1).join('').trim()];
  let mid = Math.ceil(n / 2);
  if (isAl(ch[mid - 1]) && isAl(ch[mid])) {
    for (let k = 1; k <= 4; k++) {
      if (mid + k < n - 1 && !(isAl(ch[mid + k - 1]) && isAl(ch[mid + k]))) { mid += k; break; }
      if (mid - k > 1 && !(isAl(ch[mid - k - 1]) && isAl(ch[mid - k]))) { mid -= k; break; }
    }
  }
  while (mid < n - 1 && NO_HEAD.has(ch[mid])) mid++;
  return [ch.slice(0, mid).join(''), ch.slice(mid).join('')];
}

/**
 * A name on a horizontal board, in letters `big` px high: { w: its width in one line, one, two: the board where it may take one
 * slot or two of them side by side }, a board being { px: its width, font, lines: [{ text, w, sx: squeezed to }] }. A name that is
 * too long for its board is set in two lines.
 */
export function setName(g, name, big) {
  g.font = `bold ${big}px ${FONT}`;
  const w = g.measureText(name).width;
  const board = (maxPx) => {
    const avail = maxPx - 28;
    let lines, font = big;
    g.font = `bold ${font}px ${FONT}`;
    if (w * 0.84 <= avail) lines = [fitText(g, name, avail, 0.84)];
    else {
      font = Math.round(big * 0.66); g.font = `bold ${font}px ${FONT}`;
      const two = splitTwo(name);
      lines = [fitText(g, two[0], avail, 0.72), fitText(g, two[1], avail, 0.72)];
    }
    let lw = 0; for (const f of lines) lw = Math.max(lw, f.w * f.sx);
    return { px: Math.min(maxPx, Math.max(112, Math.ceil(lw) + 30)), font, lines };
  };
  return { w, one: board(SLOT_W), two: w > 228 ? board(2 * SLOT_W) : null };
}
/** A name on a vertical board (袖看板): { len: the length of the board in px, size of the letters, step from one to the next, letters }. */
export function setDown(name) {
  const letters = Array.from(name); if (letters.length > 12) { letters.length = 11; letters.push('…'); }
  const n = letters.length, size = Math.min(44, Math.floor(228 / n)), step = size + 3;
  return { len: Math.min(SLOT_W, Math.max(104, n * step + 26)), size, step, letters };
}

/** Paints the boards of a cell, one per step: boards = [{ sx, sy (its slot), across: a board of setName() | down: setDown(), bg, fg, band, stripes }]. */
export function* paintBoards(g, W, H, boards) {
  g.fillStyle = '#ffffff'; g.fillRect(0, 0, W, H);
  g.textAlign = 'center'; g.textBaseline = 'middle';
  for (const { sx, sy, across, down, bg, fg, band, stripes } of boards) {
    if (across) {
      const { px, font, lines } = across;
      g.font = `bold ${font}px ${FONT}`;
      g.fillStyle = bg; g.fillRect(sx, sy, px, SLOT_H);
      if (stripes) {
        g.fillStyle = stripes[0]; g.fillRect(sx, sy, px, 6); g.fillStyle = stripes[1]; g.fillRect(sx, sy + 6, px, 4); g.fillStyle = stripes[2]; g.fillRect(sx, sy + 10, px, 4);
        g.fillStyle = stripes[0]; g.fillRect(sx, sy + SLOT_H - 8, px, 8);
      } else { g.fillStyle = band; g.globalAlpha = 0.85; g.fillRect(sx + 5, sy + SLOT_H - 9, px - 10, 3); g.globalAlpha = 1; }
      const cy = stripes ? 35 : 29, gap = font + 2;
      g.fillStyle = fg;
      for (let i = 0; i < lines.length; i++) {
        const f = lines[i], y = cy + (lines.length === 2 ? (i - 0.5) * gap : 0);
        g.save(); g.translate(sx + px / 2, sy + y); g.scale(f.sx, 1); g.fillText(f.text, 0, 0); g.restore();
      }
      g.strokeStyle = 'rgba(0,0,0,.28)'; g.lineWidth = 2; g.strokeRect(sx + 1, sy + 1, px - 2, SLOT_H - 2);
    } else {
      const { len, size, step, letters } = down, n = letters.length;
      g.save(); g.translate(sx, sy + SLOT_H); g.rotate(-Math.PI / 2);
      g.fillStyle = bg; g.fillRect(0, 0, SLOT_H, len);
      g.fillStyle = band; g.fillRect(0, 0, SLOT_H, 6); g.fillRect(0, len - 6, SLOT_H, 6);
      g.fillStyle = fg; g.font = `bold ${size}px ${FONT}`;
      const y0 = (len - n * step) / 2 + step / 2;
      for (let i = 0; i < n; i++) {
        if (ROT_CH.has(letters[i])) { g.save(); g.translate(SLOT_H / 2, y0 + i * step); g.rotate(Math.PI / 2); g.fillText(letters[i], 0, 0); g.restore(); }
        else g.fillText(letters[i], SLOT_H / 2, y0 + i * step);
      }
      g.strokeStyle = 'rgba(0,0,0,.28)'; g.lineWidth = 2; g.strokeRect(1, 1, SLOT_H - 2, len - 2);
      g.restore();
    }
    yield;
  }
}
