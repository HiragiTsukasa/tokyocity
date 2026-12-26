// dry run of stn-survey2.js with stand-in answers: node dry-survey2.js <mode>   mode = mixed | allok | nulls
const fs = require('fs'), crypto = require('crypto')
const S = '/tmp/claude-0/s/543019230490/scratchpad'
const mode = process.argv[2] || 'mixed'
const body = fs.readFileSync(S + '/wf/stn-survey2.js', 'utf8').replace(/^export const meta = /, 'const meta = ')
const calls = []; let bad = 0
const agent = async (p, o) => {
  const h = crypto.createHash('sha256').update(p + '\u0000' + JSON.stringify(o)).digest('hex').slice(0, 12)
  calls.push({ label: o.label, model: o.model, effort: o.effort, phase: o.phase, len: p.length, h })
  const m = p.match(/.{50}(\$\{|undefined|\[object Object\]|NaN).{50}/s)
  if (m) { bad++; console.log('LEFTOVER in', o.label, JSON.stringify(m[0])) }
  const pr = (o.schema && o.schema.properties) || {}
  if (pr.results) {
    const mm = p.match(/The stations: ([a-z0-9, -]+)/)
    const ids = (mm ? mm[1] : '').split(',').map(s => s.trim()).filter(Boolean)
    const it = o.schema.properties.results.items.properties
    const n = +o.label.split('-')[1]
    if (mode === 'nulls' && n % 9 === 0) return null
    if (it.main_shown) return { results: ids.map((id, i) => ({ id, exterior: 'partly', gap: 'side_missing', main_shown: mode === 'allok' ? true : i % 9 !== 0, missing_side_ja: 'x', note: '' })) }
    return { results: ids.map((id, i) => ({ id, exterior: 'enough', gap: 'ok', agree: mode === 'allok' ? true : (i + n) % 25 !== 0, carried_by: 'article 1', note: '' })).slice(0, mode === 'nulls' ? ids.length - 1 : ids.length) }
  }
  if (pr.pages_read) {
    const id = o.label.replace(/^dig-/, '').replace(/:2$/, '')
    if (mode === 'nulls' && id === 'shibuya') return null
    if (mode !== 'allok' && id === 'chidoricho' && !/:2$/.test(o.label)) return { finished: false, open: 'host rested', id, on_list: true, exterior: 'partly', gap: 'old_only', have_ja: 'h', need_ja: 'n', sure: 'fairly', use_files: '', pages_read: 1, pictures_seen: 0, note: '' }
    return { finished: true, open: '', id, on_list: id.length % 2 === 0, exterior: 'partly', gap: 'old_only', have_ja: 'h', need_ja: 'n', sure: 'fairly', use_files: '', pages_read: 2, pictures_seen: 4, note: 'n' }
  }
  if (pr.counts) return { finished: true, open: '', report: 'REPORT', on_list: 'a,b', counts: 'c' }
  return 'R'
}
const parallel = async a => Promise.all(a.map(f => f().catch(e => { console.error('thunk threw', e.message); return null })))
const F = new (Object.getPrototypeOf(async function () {}).constructor)('agent', 'parallel', 'phase', 'log', 'args', 'budget', body)
F(agent, parallel, () => {}, m => console.log('  log:', m.slice(0, 260)), process.argv[3] ? { mode: process.argv[3] } : undefined, { total: null }).then(r => {
  const by = {}
  for (const c of calls) { const k = c.label.replace(/^dig-.*?(:2)?$/, 'dig$1').replace(/-\d+$/, '') + ' [' + c.model + '/' + c.effort + '/' + c.phase + ']'; by[k] = (by[k] || 0) + 1 }
  console.log(by)
  console.log('calls', calls.length, 'leftovers', bad, 'max prompt', Math.max(...calls.map(c => c.len)), 'labels unique', new Set(calls.map(c => c.label)).size === calls.length)
  console.log('return keys', Object.keys(r).join(','), 'dig', r.dig.length, 'on_list', r.on_list.length, 'not_done', r.not_done, JSON.stringify(r.look || '').slice(0, 200))
}).catch(e => console.log('THREW', e.stack.slice(0, 600)))
