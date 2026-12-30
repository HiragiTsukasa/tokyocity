// Persistent progress (localStorage): visited station / landmark ids, last position, quality, real-building switch.
import { CONFIG, QUALITY } from './config.js?v=12';

/** What is stored, as it is: an object, or null (nothing, unreadable, or no storage to be had). */
export function readSave() {
  try { const d = JSON.parse(localStorage.getItem(CONFIG.SAVE_KEY)); return d && typeof d === 'object' ? d : null; } catch (e) { return null; }
}

export class Save {
  constructor(G) {
    this.G = G;
    const qs = new URLSearchParams(location.search);
    this.disabled = qs.get('nosave') === '1';
    this.stations = new Set();
    this.landmarks = new Set();
    this.pos = null;          // {lon, lat, heading, label}
    this.quality = null;      // 'low' | 'mid' | 'high' | null (= automatic)
    this.plateau = true;      // real building models (PLATEAU) on / off
    this.plateauLite = null;  // their data saver: true | false | null (= automatic: on for metered connections)
    this.existed = false;     // a save with a position was found at boot
    this._dirty = false;
    this._last = 0;
    this._load();
    const flush = () => this.flush();
    window.addEventListener('pagehide', flush);
    document.addEventListener('visibilitychange', () => { if (document.hidden) flush(); });
  }

  _load() {
    const d = this.disabled ? null : readSave();
    if (!d) return;
    if (Array.isArray(d.stations)) for (const id of d.stations) if (typeof id === 'string') this.stations.add(id);
    if (Array.isArray(d.landmarks)) for (const id of d.landmarks) if (typeof id === 'string') this.landmarks.add(id);
    if (d.pos && isFinite(d.pos.lon) && isFinite(d.pos.lat)) {
      this.pos = { lon: +d.pos.lon, lat: +d.pos.lat, heading: isFinite(d.pos.heading) ? +d.pos.heading : 0, label: typeof d.pos.label === 'string' ? d.pos.label : '', low: !!d.pos.low, y: typeof d.pos.y === 'number' && isFinite(d.pos.y) ? d.pos.y : null };
      this.existed = true;
    }
    if (typeof d.quality === 'string' && QUALITY[d.quality]) this.quality = d.quality;
    if (d.plateau === false) this.plateau = false;
    if (typeof d.plateauLite === 'boolean') this.plateauLite = d.plateauLite;
  }

  hasStation(id) { return this.stations.has(id); }
  hasLandmark(id) { return this.landmarks.has(id); }
  /** @returns {boolean} true when newly visited */
  visitStation(id) { if (this.stations.has(id)) return false; this.stations.add(id); this._dirty = true; this.flush(); return true; }
  visitLandmark(id) { if (this.landmarks.has(id)) return false; this.landmarks.add(id); this._dirty = true; this.flush(); return true; }

  setQuality(name) { if (QUALITY[name]) { this.quality = name; this._dirty = true; this.flush(); } }
  setPlateau(on) { this.plateau = !!on; this._dirty = true; this.flush(); }
  setPlateauLite(on) { this.plateauLite = !!on; this._dirty = true; this.flush(); }

  /** Remember the current position (cheap; written to storage at most every few seconds). low: below a bridge, not on it; y: the height of the feet. */
  setPos(lon, lat, heading, label, low, y) {
    if (!isFinite(lon) || !isFinite(lat)) return;
    if (!this.pos) this.pos = { lon, lat, heading: heading || 0, label: label || '', low: !!low };
    else { this.pos.lon = lon; this.pos.lat = lat; this.pos.heading = heading || 0; this.pos.label = label || ''; this.pos.low = !!low; }
    this.pos.y = isFinite(y) ? y : null;
    this._dirty = true;
  }

  /** Call regularly; writes when dirty and at least `minGap` seconds passed. */
  tick(now, minGap = 4) { if (this._dirty && now - this._last >= minGap) { this._last = now; this.flush(); } }

  flush() {
    if (this.disabled || !this._dirty) return;
    this._dirty = false;
    try {
      localStorage.setItem(CONFIG.SAVE_KEY, JSON.stringify({
        v: 1,
        stations: [...this.stations],
        landmarks: [...this.landmarks],
        pos: this.pos ? { lon: +this.pos.lon.toFixed(6), lat: +this.pos.lat.toFixed(6), heading: +(+this.pos.heading).toFixed(3), label: this.pos.label || '', low: this.pos.low ? 1 : undefined, y: this.pos.y === null || this.pos.y === undefined ? undefined : +this.pos.y.toFixed(1) } : null,
        quality: this.quality,
        plateau: this.plateau,
        plateauLite: this.plateauLite,
      }));
    } catch (e) { /* storage full / private mode: progress simply is not persisted */ }
  }
}
