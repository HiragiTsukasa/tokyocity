// Dressed buildings (?dense=1), away from the main thread. It gets { id, job } (js/densemake.js: make) and answers { id, value }: what make() gives, and
import { make, buffers } from './densemake.js?v=12';
import { letters } from './densetext.js?v=12';
import { rooms } from './denseplan.js?v=12';

self.onmessage = (e) => {
  const { id, job } = e.data;
  try {
    const value = make(job);
    try { value.letters = letters(value.plan); } catch (err) { value.letters = null; }
    try { value.rooms = rooms(job.recs, job.low); } catch (err) { value.rooms = null; }      // (the ground floors one can walk into)
    self.postMessage({ id, value }, [...buffers(value)]);
  } catch (err) { self.postMessage({ id, error: String(err && err.message || err) }); }
};
