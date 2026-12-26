// Dry run of a workflow script with stubs: prints label | model | prompt length | hash of prompt and options | leftovers
const fs = require('fs'), crypto = require('crypto')
const run = async file => {
  const body = fs.readFileSync(file, 'utf8').replace(/^export const meta = /, 'const meta = ')
  const calls = []
  const agent = async (p, o) => {
    const h = crypto.createHash('sha256').update(p + '\u0000' + JSON.stringify(o)).digest('hex').slice(0, 12)
    calls.push({ label: o.label, model: o.model, len: p.length, h, bad: /\$\{|undefined|\[object Object\]/.test(p) ? 'LEFTOVER' : '', late: p.includes('UPDATE OF 2026-12-25 21:15') })
    const props = (o.schema && o.schema.properties) || {}
    if (props.findings) return { findings: ['shapes', 'levels', 'walls', 'stations', 'other', 'nonsense'].map((a, i) => ({ title: 't' + i + ' ' + o.label, severity: 'major', area: a, evidence: 'e' })), checked_ok: [] }
    if (props.finished) return { finished: true, open: '', report: 'REPORT OF ' + o.label }
    return 'R'
  }
  const parallel = async a => Promise.all(a.map(f => f().catch(e => { console.error('thunk threw', e.message); return null })))
  const pipeline = async (items, ...st) => Promise.all(items.map(async (it, i) => { let v = it; for (const f of st) v = await f(v, it, i); return v }))
  const F = new (Object.getPrototypeOf(async function () {}).constructor)('agent', 'parallel', 'pipeline', 'phase', 'log', 'args', 'budget', body)
  const ret = await F(agent, parallel, pipeline, () => {}, m => console.log('  log:', m), undefined, { total: null, spent: () => 0, remaining: () => Infinity })
  return { calls, keys: Object.keys(ret || {}) }
}
;(async () => {
  const out = {}
  for (const f of process.argv.slice(2)) {
    console.log('=====', f)
    try {
      const r = await run(f); out[f] = r
      for (const c of r.calls) console.log([c.label, c.model, c.len, c.h, c.late ? 'late' : '-', c.bad].join(' | '))
      console.log('returns:', r.keys.join(', '))
    } catch (e) { console.log('ERROR', e.message) }
  }
  const [a, b] = process.argv.slice(2)
  if (a && b && out[a] && out[b]) {
    const ha = out[a].calls.find(c => c.label === 'struct-heights'), hb = out[b].calls.find(c => c.label === 'struct-heights')
    console.log('struct-heights identical:', ha.h === hb.h, ha.h, hb.h)
  }
})()
