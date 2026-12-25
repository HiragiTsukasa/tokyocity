// page-side probes: GPU memory accounting, rAF / long task log, worker message accounting
(() => {
  const P = window.__rp = { gpu: { buf: 0, tex: 0, rb: 0, bufN: 0, texN: 0, up: 0, upTex: 0 }, lt: [], fr: [], keepFr: false, w: {}, t0: performance.now() };
  const C = window.WebGL2RenderingContext && WebGL2RenderingContext.prototype;
  if (C) {
    const g = P.gpu, bufs = new WeakMap(), texs = new WeakMap(), rbs = new WeakMap();
    const bindB = new Map(), bindT = new Map(); let unit = 0, bindR = null;
    const wrap = (n, f) => { const o = C[n]; if (!o) return; C[n] = function (...a) { return f.call(this, o, a); }; };
    wrap('bindBuffer', function (o, a) { bindB.set(a[0], a[1]); return o.apply(this, a); });
    wrap('bufferData', function (o, a) { const b = bindB.get(a[0]); const sz = typeof a[1] === 'number' ? a[1] : a[1] ? (a[4] ? a[4] * a[1].BYTES_PER_ELEMENT : a[1].byteLength) : 0; if (b) { const old = bufs.get(b) || 0; if (!old) g.bufN++; g.buf += sz - old; bufs.set(b, sz); } g.up += sz; return o.apply(this, a); });
    wrap('bufferSubData', function (o, a) { const d = a[2]; if (d && d.byteLength) g.up += a[4] ? a[4] * (d.BYTES_PER_ELEMENT || 1) : d.byteLength; return o.apply(this, a); });
    wrap('deleteBuffer', function (o, a) { const s = bufs.get(a[0]); if (s !== undefined) { g.buf -= s; g.bufN--; bufs.delete(a[0]); } return o.apply(this, a); });
    const BPP = { 0x8058: 4, 0x8C43: 4, 0x8229: 1, 0x822B: 2, 0x8051: 3, 0x8C41: 3, 0x881A: 8, 0x8814: 16, 0x822D: 2, 0x822E: 4, 0x822F: 4, 0x8230: 8, 0x81A5: 2, 0x81A6: 4, 0x8CAC: 4, 0x88F0: 4, 0x8C3A: 4, 0x8D62: 2, 0x8D70: 16, 0x8D76: 8, 0x8D7C: 4, 0x8232: 1, 0x8238: 2, 0x823A: 4, 0x8236: 4 };
    const FMT = { 0x1908: 4, 0x1907: 3, 0x1903: 1, 0x8227: 2, 0x1902: 4 };
    const tkey = (t) => unit + '/' + ((t >= 0x8515 && t <= 0x851A) ? 0x8513 : t);
    const setT = (t, bytes) => { if (!t) return; const old = texs.get(t); if (old === undefined) g.texN++; g.tex += bytes - (old || 0); texs.set(t, bytes); };
    wrap('activeTexture', function (o, a) { unit = a[0]; return o.apply(this, a); });
    wrap('bindTexture', function (o, a) { bindT.set(unit + '/' + a[0], a[1]); return o.apply(this, a); });
    const mips = (w, h, d, l, bpp) => { let s = 0; for (let i = 0; i < l; i++) { s += Math.max(1, w >> i) * Math.max(1, h >> i) * d * bpp; } return s; };
    wrap('texStorage2D', function (o, a) { const bpp = BPP[a[2]]; if (!bpp) (P.unk || (P.unk = {}))[a[2]] = 1; setT(bindT.get(tkey(a[0])), mips(a[3], a[4], a[0] === 0x8513 ? 6 : 1, a[1], bpp || 4)); return o.apply(this, a); });
    wrap('texStorage3D', function (o, a) { const bpp = BPP[a[2]]; if (!bpp) (P.unk || (P.unk = {}))[a[2]] = 1; setT(bindT.get(tkey(a[0])), mips(a[3], a[4], a[5], a[1], bpp || 4)); return o.apply(this, a); });
    wrap('texImage2D', function (o, a) { let w, h, f = a[2]; if (a.length >= 9) { w = a[3]; h = a[4]; } else { const s = a[5]; w = s.width || s.videoWidth || 1; h = s.height || s.videoHeight || 1; } const t = bindT.get(tkey(a[0])); if (a[1] === 0) setT(t, w * h * (BPP[f] || FMT[f] || 4)); return o.apply(this, a); });
    wrap('texImage3D', function (o, a) { const t = bindT.get(tkey(a[0])); if (a[1] === 0) setT(t, a[3] * a[4] * a[5] * (BPP[a[2]] || FMT[a[2]] || 4)); return o.apply(this, a); });
    wrap('texSubImage2D', function (o, a) { const d = a[a.length - 1]; let n = 0; if (a.length >= 9) { n = a[4] * a[5] * 4; } else if (a[6]) n = (a[6].width || 0) * (a[6].height || 0) * 4; g.upTex += n; return o.apply(this, a); });
    wrap('deleteTexture', function (o, a) { const s = texs.get(a[0]); if (s !== undefined) { g.tex -= s; g.texN--; texs.delete(a[0]); } return o.apply(this, a); });
    wrap('bindRenderbuffer', function (o, a) { bindR = a[1]; return o.apply(this, a); });
    const rb = (s) => { if (!bindR) return; g.rb += s - (rbs.get(bindR) || 0); rbs.set(bindR, s); };
    wrap('renderbufferStorage', function (o, a) { rb(a[2] * a[3] * (BPP[a[1]] || 4)); return o.apply(this, a); });
    wrap('renderbufferStorageMultisample', function (o, a) { rb(a[3] * a[4] * (BPP[a[2]] || 4) * Math.max(1, a[1])); return o.apply(this, a); });
    wrap('deleteRenderbuffer', function (o, a) { const s = rbs.get(a[0]); if (s !== undefined) { g.rb -= s; rbs.delete(a[0]); } return o.apply(this, a); });
  }
  try { new PerformanceObserver((l) => { for (const e of l.getEntries()) P.lt.push([Math.round(e.startTime), Math.round(e.duration)]); }).observe({ type: 'longtask', buffered: true }); } catch (e) { /* */ }
  const raf = window.requestAnimationFrame.bind(window);
  window.requestAnimationFrame = (f) => raf((t) => { const a = performance.now(); try { return f(t); } finally { if (P.keepFr) P.fr.push([Math.round(a), +(performance.now() - a).toFixed(1)]); } });
  // workers: how many messages, how many bytes come back
  const sizeOf = (d, seen = new Set()) => { let n = 0; const st = [d]; while (st.length) { const x = st.pop(); if (!x || typeof x !== 'object' || seen.has(x)) continue; seen.add(x); if (x instanceof ArrayBuffer) n += x.byteLength; else if (ArrayBuffer.isView(x)) { if (!seen.has(x.buffer)) { seen.add(x.buffer); n += x.buffer.byteLength; } } else if (typeof ImageBitmap !== 'undefined' && x instanceof ImageBitmap) n += x.width * x.height * 4; else if (Array.isArray(x)) { if (x.length < 5000) for (const y of x) st.push(y); } else for (const k in x) st.push(x[k]); } return n; };
  const NW = window.Worker; P.workers = [];
  window.Worker = function (url, opts) { const w = new NW(url, opts), nm = String(url).replace(/^.*\//, '').replace(/\?.*$/, ''); const rec = P.w[nm] || (P.w[nm] = { started: 0, terminated: 0, posted: 0, got: 0, bytes: 0, rt: [], errors: 0 }); rec.started++;
    const open = new Map();
    const pm = w.postMessage.bind(w); w.postMessage = (m, t) => { rec.posted++; if (m && m.id !== undefined) open.set(m.id, performance.now()); return t === undefined ? pm(m) : pm(m, t); };
    w.addEventListener('message', (e) => { rec.got++; if (P.sizes) rec.bytes += sizeOf(e.data); const id = e.data && e.data.id; if (id !== undefined && open.has(id)) { rec.rt.push(Math.round(performance.now() - open.get(id))); open.delete(id); } });
    w.addEventListener('error', () => rec.errors++);
    const tm = w.terminate.bind(w); w.terminate = () => { rec.terminated++; tm(); }; P.workers.push(w); return w; };
  window.Worker.prototype = NW.prototype;
  // time spent per module and frame (installed after the boot): __rp.watch()
  P.mod = {};
  P.watch = () => { const G = window.__tw; if (P.watched) return; P.watched = true;
    const w = (o, k, n) => { if (!o || typeof o[k] !== 'function') return; const f = o[k]; P.mod[n] = { n: 0, sum: 0, max: 0, over: [], h: [] }; const m = P.mod[n]; o[k] = function (...a) { const t = performance.now(); try { return f.apply(this, a); } finally { const d = performance.now() - t; m.n++; m.sum += d; if (d > m.max) m.max = d; if (d > 8) m.over.push([Math.round(t), +d.toFixed(1)]); } }; };
    w(G.world, 'update', 'world'); w(G.plateau, 'update', 'plateau'); w(G.props, 'update', 'props'); w(G.traffic, 'update', 'traffic'); w(G.sky, 'update', 'sky'); w(G.ui, 'update', 'ui'); w(G.player, 'update', 'player'); w(G.followCam, 'update', 'camera'); w(G.renderer, 'render', 'render'); };
  P.modReset = () => { for (const k in P.mod) { const m = P.mod[k]; m.n = 0; m.sum = 0; m.max = 0; m.over = []; } P.lt.length = 0; P.fr.length = 0; };
})();
