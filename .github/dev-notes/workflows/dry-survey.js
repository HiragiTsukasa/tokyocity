// dry run of stn-survey.js with stand-in answers: node dry-survey.js <mode>   mode = mixed | allok
const fs = require('fs'), crypto = require('crypto')
const S = '/tmp/claude-0/s/543019230490/scratchpad'
const mode = process.argv[2] || 'mixed'
const body = fs.readFileSync(S + '/wf/stn-survey.js', 'utf8').replace(/^export const meta = /, 'const meta = ')
const inv = JSON.parse(fs.readFileSync(S + '/stn/stn-inventory/inventory.json', 'utf8'))
const rows = Array.isArray(inv) ? inv : (inv.stations || Object.values(inv))
const allIds = rows.map(r => r.id)
const calls = []; let bad = 0
const pick = id => { let h = 0; for (const c of id) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h % 100 }
const agent = async (p, o) => {
  const h = crypto.createHash('sha256').update(p + '\u0000' + JSON.stringify(o)).digest('hex').slice(0, 12)
  calls.push({ label: o.label, model: o.model, effort: o.effort, phase: o.phase, len: p.length, h })
  const m = p.match(/.{50}(\$\{|undefined|\[object Object\]).{50}/s)
  if (m) { bad++; console.log('LEFTOVER in', o.label, JSON.stringify(m[0])) }
  const pr = (o.schema && o.schema.properties) || {}
  if (pr.ids) return { finished: true, open: '', report: 'REPORT ' + o.label, ids: allIds.join(',') }
  if (pr.finished) return { finished: true, open: '', report: 'REPORT ' + o.label }
  if (pr.exterior && pr.gates) {
    const id = o.label.replace('judge-', ''); const k = mode === 'allok' ? 10 : pick(id)
    if (k < 3) return null
    const ex = k < 70 ? 'enough' : k < 85 ? 'partly' : 'none'
    const gap = ex === 'enough' ? 'ok' : ex === 'none' ? 'none' : (k < 78 ? 'side_missing' : k < 82 ? 'old_only' : 'unclear')
    return { id, exterior: ex, gap, changed_year: k % 5 === 0 ? 2015 : 0, gates: 'none', platforms: 'none', missing_ja: 'x', note: 'n' }
  }
  if (pr.results) {
    const mm = p.match(/(?:The stations|for these stations, now with what Wikimedia Commons has|\(or a second look disagreed with a judge\)): ([a-z0-9, -]+)/)
    const ids = (mm ? mm[1] : '').split(',').map(s => s.trim()).filter(Boolean)
    const it = o.schema.properties.results.items.properties
    if (it.names) return { results: ids.map((id, i) => ({ id, names: i % 3 === 0 ? 'likely' : i % 3 === 1 ? 'unclear' : 'nothing', picks: 'a.jpg | b.jpg', note: '' })) }
    if (it.commons) return { results: ids.map((id, i) => ({ id, exterior: i % 3 === 0 ? 'enough' : 'none', gap: i % 3 === 0 ? 'ok' : 'none', commons: i % 2 ? 'seen' : 'names_only', missing_ja: 'm', note: '' })) }
    return { results: ids.map((id, i) => it.agree ? { id, exterior: 'enough', gap: 'ok', agree: i % 7 !== 0, note: '' } : it.on_list ? { id, on_list: i % 2 === 0, exterior: 'none', gap: 'none', have_ja: 'h', need_ja: 'n', sure: 'sure', note: '' } : { id, exterior: i % 3 === 0 ? 'enough' : 'none', gap: i % 3 === 0 ? 'ok' : 'none', commons: 'checked', missing_ja: 'm', note: '' }) }
  }
  return 'R'
}
const parallel = async a => Promise.all(a.map(f => f().catch(e => { console.error('thunk threw', e.message); return null })))
const F = new (Object.getPrototypeOf(async function () {}).constructor)('agent', 'parallel', 'phase', 'log', 'args', 'budget', body)
F(agent, parallel, () => {}, m => console.log('  log:', m.slice(0, 210)), undefined, { total: null }).then(r => {
  const by = {}
  for (const c of calls) { const k = c.label.replace(/^judge-.*/, 'judge').replace(/-\d+$/, '') + ' [' + c.model + '/' + c.effort + ']'; by[k] = (by[k] || 0) + 1 }
  console.log('calls:', calls.length, 'leftovers:', bad); console.log(JSON.stringify(by))
  for (const l of ['sv-commons-index', 'sv-package', 'judge-tokyo', 'spot-1', 'sv-commons-tool', 'names-1', 'sv-commons-run', 'cj-1', 'final-1', 'sv-report']) { const c = calls.find(x => x.label === l); if (c) console.log('  ', l, c.phase, c.len, c.h) }
  console.log('return keys:', Object.keys(r).join(', '), '| on_list', r.on_list.length, 'unchecked', r.unchecked.length, 'disagreed', r.disagreed.length)
}).catch(e => console.log('ERROR', e.message))
