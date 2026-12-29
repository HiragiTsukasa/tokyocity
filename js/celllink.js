// Connects the main thread (js/world.js) with the builder of the map cells (js/cellbuilder.js).
//
// The builder runs in a worker of its own (js/cellworker.js). The workers that fetch and decode its data, js/tileworker.js (map) and
// js/terrainworker.js (elevation), are started here as well, because not every browser lets a worker start another one, and get a
// direct line to it (MessageChannel): neither map tiles nor elevation tiles pass through this thread.
// Where the cell worker cannot be started (a browser without module workers: Safari before 15, Firefox before 114, Chrome before 80)
// the same builder runs on this thread in small steps: run() is called in every frame.
//
// The end of a worker. One that could not be loaded, or that breaks, says so. One that was shut down says nothing: it is asked for a
// sign of life after some seconds of silence. If none comes, all three are started again with the cells that stand (World._standing);
// after a second time the builder moves to this thread.
//
// It is at work before there is a world (js/early.js), and must be here quickly: this file imports nothing.
const ASK = 5000, DEAD = 15000;      // ms without a word until the cell worker is asked for a sign of life, and until it counts as dead
const LOAD = 90000;                  // … while it has not said hello yet (it is being downloaded)
const now = () => performance.now();
// What js/tileworker.js loads with importScripts, one after the other: asked for here all at once, it finds them in the cache of the browser.
const PARTS = ['structdata', 'structlevels', 'structshapes', 'walldata', 'stationdata', 'waysplit', 'wallfit'];

export class CellLink {
  constructor() {
    this._early = [];                        // what the builder has said before anybody listened (attach)
    this.say = (m) => this._early.push(m); this.standing = null; this.codec = null;
    this.mode = 'off';                       // 'worker', 'here' (the builder runs on this thread), 'lost' (it could not even be loaded)
    this.worker = this.tiles = this.dem = null;
    this.spare = null;                       // a second worker for map tiles while the builder has a use for one (_more)
    this.builder = null;                     // … on this thread
    this.restarts = 0;
    this._queue = [];                        // for a builder that is still being loaded
    this._up = false; this._still = 0; this._asked = false; this._at = 0;
    this._online = () => this.post({ type: 'online' });
  }
  /**
   * say(message): takes what the builder has to tell (World._onBuilder); standing(): the cells that stand, { list, last (the highest
   * id so far) }; codec: js/cellpack.js.
   */
  attach(say, standing, codec) {
    this.say = say; this.standing = standing; this.codec = codec; this._at = now();
    for (const m of this._early.splice(0)) if (m.type === 'cell') this._hear(m); else say(m);
  }
  start() {
    if (this.mode !== 'off') return;
    if (typeof window !== 'undefined' && window.addEventListener) window.addEventListener('online', this._online);
    this._begin(false);
    for (const f of PARTS) fetch(new URL('./' + f + '.js?v=10', import.meta.url)).then((r) => r.blob()).catch(() => { /* the worker asks itself */ });
  }
  stop() {
    this._end();
    this.mode = 'off'; this.builder = null; this._queue.length = 0;
    if (typeof window !== 'undefined' && window.removeEventListener) window.removeEventListener('online', this._online);
  }
  /** The map tile the game begins in, asked for before the builder is there to do it (init: what it tells the tile worker). */
  ahead(init, tx, ty) { if (this.tiles) { this.tiles.postMessage(init); this.tiles.postMessage({ type: 'ahead', tx, ty }); } }
  post(m) {
    if (this.mode === 'worker') this.worker.postMessage(m);
    else if (this.builder) this.builder.hear(m);
    else if (this.mode === 'here') this._queue.push(m);
    else if (this.mode === 'lost' && m.type === 'retry') { this.mode = 'here'; this._here(true); }
  }
  /** Called in every frame: does the work itself where there is no cell worker (for about `budget` ms), else sees whether it is alive. */
  run(budget) {
    if (this.builder) { this.builder.run(budget); return; }
    if (this.mode !== 'worker' || (typeof document !== 'undefined' && document.hidden)) return;
    const t = now();
    this._still += Math.min(250, t - this._at); this._at = t;
    if (this._still > ASK && !this._asked) { this._asked = true; this.worker.postMessage({ type: 'ping' }); }
    if (this._still > (this._up ? DEAD : LOAD)) this._gone('no sign of life');
  }

  // ------------------------------------------------------------------
  _begin(again) {
    this._data();
    if (this.restarts > 1) { this.mode = 'here'; this._here(again); return; }
    try {
      const w = this.worker = new Worker(new URL('./cellworker.js?v=10', import.meta.url), { type: 'module' });
      w.onmessage = (e) => { if (this.worker === w) this._hear(e.data); };
      w.onerror = (e) => { if (e && e.preventDefault) e.preventDefault(); if (this.worker === w && !this._up) this._gone(String((e && e.message) || 'not loaded')); };
      const a = this._line(this.tiles), b = this._line(this.dem);
      this.mode = 'worker'; this._up = false; this._still = 0; this._asked = true; this._at = now();
      w.postMessage({ type: 'init', tiles: a, dem: b }, [a, b].filter((p) => p));
      if (again) this._adopt();
    } catch (e) { this._stopWorker(); this.mode = 'here'; this._here(again); }
  }
  // the workers that fetch the data
  _data() {
    const make = (name) => {
      try {
        const w = new Worker(new URL(name === 'dem' ? './terrainworker.js?v=10' : './tileworker.js?v=10', import.meta.url));
        // (it could not be loaded, or something went wrong in it. The builder then decodes map tiles itself; the elevation it can only do
        // without, so that worker is left alone: if it runs at all, it goes on after an error, see Terrain.lost)
        w.onerror = (e) => { if (e && e.preventDefault) e.preventDefault(); if (this[name] !== w) return; if (name === 'tiles') { this.tiles = null; w.terminate(); } this.post({ type: 'lost', what: name }); };
        return w;
      } catch (e) { return null; }
    };
    if (!this.tiles) this.tiles = make('tiles');
    if (!this.dem) this.dem = make('dem');
  }
  _line(w) {
    if (!w) return null;
    const c = new MessageChannel();
    w.postMessage({ type: 'port' }, [c.port2]);
    return c.port1;
  }
  // The builder waits for more than one map tile (on), or has no more use for the second worker: each takes seconds of work on a phone, and they
  // do not need each other.
  _more(on) {
    const old = this.spare;
    this.spare = null;
    if (old) { old.onerror = null; old.terminate(); }
    if (!on) return;
    let port = null;
    try {
      const w = this.spare = new Worker(new URL('./tileworker.js?v=10', import.meta.url));
      w.onerror = (e) => { if (e && e.preventDefault) e.preventDefault(); if (this.spare === w) { this._more(false); this.post({ type: 'spare', port: null }); } };
      w.postMessage({ type: 'spare' });
      port = this._line(w);
    } catch (e) { this.spare = null; }
    const m = { type: 'spare', port };
    if (this.mode === 'worker') this.worker.postMessage(m, port ? [port] : []); else this.post(m);
  }
  _adopt() {
    this.say({ type: 'anew' });
    if (!this.standing) return;              // (nobody has been here yet)
    const s = this.standing(), p = this.codec.pack(s.list);
    const m = { type: 'adopt', data: p.data, lats: p.lats, last: s.last };
    if (this.mode === 'worker') this.worker.postMessage(m, p.transfer); else this.post(m);
  }
  _hear(m) {
    this._still = 0; this._asked = false;
    if (m.type === 'hello') this._up = true;
    else if (m.type === 'more') this._more(m.on);
    else if (m.type === 'broken') this._gone(m.error);
    else if (m.type === 'cell' && this.codec) this.say({ type: 'cell', cell: this.codec.unpack(m), step: m.step });
    else if (m.type !== 'pong') this.say(m);
  }
  // the cell worker is no more
  _gone(why) {
    const up = this._up;
    console.warn('[world] cell worker unavailable (' + why + ')');
    this._stopWorker();
    if (!up) { this.mode = 'here'; this._here(true); return; }          // (it never ran: it will not the next time either)
    this._end(); this.restarts++;
    this._begin(true);
  }
  _stopWorker() { const w = this.worker; this.worker = null; this._up = false; if (w) { w.onmessage = w.onerror = null; w.terminate(); } }
  _end() {
    this._stopWorker();
    for (const k of ['tiles', 'dem', 'spare']) { const w = this[k]; this[k] = null; if (w) { w.onerror = null; w.terminate(); } }
  }
  // the builder on this thread
  _here(again) {
    this.builder = null; this._queue.length = 0;
    if (again) this._adopt();
    import('./cellbuilder.js?v=10').then((M) => {
      if (this.mode !== 'here' || this.builder) return;
      const send = (m) => { if (m.type === 'more') { this._more(m.on); return; } if (m.type !== 'cell') { this.say(m); return; } const C = this.codec, p = C.packCell(m.cell); this.say({ type: 'cell', cell: C.unpack(p), step: m.step }); };
      const B = this.builder = M.startBuilder({ send, wake: null, tiles: this._line(this.tiles), dem: this._line(this.dem) });
      for (const m of this._queue.splice(0)) B.hear(m);
    }).catch((e) => {
      this.mode = 'lost';
      console.error('[world] the map cannot be built', e);
      this.say({ type: 'lost', error: '地図の処理を始められませんでした。通信環境を確認してください' });
    });
  }
}
