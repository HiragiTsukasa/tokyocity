// writes shapes-roofs2.js from shapes.js: the roofs part only, with a successor paragraph; node mk-roofs2.mjs
import fs from 'fs'
const src = fs.readFileSync('shapes.js', 'utf8').split('\n')
const find = (re, from = 0) => { for (let i = from; i < src.length; i++) if (re.test(src[i])) return i; throw new Error('not found ' + re) }
const iSCR = find(/^const SCR = /), iFIND = find(/^const FIND = /)
let head = src.slice(iSCR, iFIND).join('\n')
const rep = (s, a, b) => { if (!s.includes(a)) throw new Error('missing: ' + a.slice(0, 60)); return s.replace(a, b) }
head = rep(head, "OTHER AGENTS at work right now, do not disturb them: cell-worker (${SCR}/wt/cell-worker, moves the building of map cells into a worker), sd-join (${SCR}/st/struct-data, data of roadmap item 5), soon struct-heights (in /home/user/tokyocity itself).",
  "OTHER AGENTS at work right now, do not disturb them: cell-worker (${SCR}/wt/cell-worker, moves the building of map cells into a worker; it also moves the survey of real models from js/plateau.js into js/openings.js and has written, in section 6 of its .github/dev-notes/progress/cell-worker.md, where the changes of wt-roofs go when the two branches are merged — it merges AFTER this release; you do not merge it), sd-join (${SCR}/st/struct-data, data of roadmap item 5), struct-heights (in /home/user/tokyocity itself, roadmap item 5).")
head = rep(head, 'MACHINE: 4 cores shared with five other agents.', 'MACHINE: 4 cores shared with two or three other agents.')
const iR = find(/^  const done = await build\(`\$\{CTX\}$/), iRe = find(/'roofs', 'Roofs'\)$/, iR)
const iG = find(/^  const gate = await build\(`\$\{CTX\}$/), iGe = find(/'roofs-gate', 'Roofs gate', 'opus'\)$/, iG)
let roofs = src.slice(iR + 1, iRe + 1).join('\n'), gate = src.slice(iG + 1, iGe + 1).join('\n')
roofs = rep(roofs, "`, 'roofs', 'Roofs')", `

YOU ARE THE SUCCESSOR (label roofs-2). The first agent with the label roofs worked from 13:05 to 15:42 UTC on 2026-12-25 and was stopped by the coordinator only because the usage window of the account was nearly used up, not because of a fault. Nothing is lost: branch wt-roofs, tip f24bac7, clean working tree (check with git -C \${SCR}/wt/roofs status and log; go on in that checkout, do not make a new one). Read in this order:
 (1) the hand-over log .github/dev-notes/progress/roofs.md in the checkout: its last entry (15:40) lists what remains;
 (2) \${SCR}/roofs/handover/summary.md: the first agent's own summary of its context at 15:29 (33 KB: decisions, tools, errors and their fixes, facts about the code);
 (3) \${SCR}/roofs/handover/last-steps.md: its 54 steps after that summary (it was analysing detector results, for example 上野 with one roof nobody owns and two posts far from their roof, with the tool \${SCR}/roofs/tmp/t25.mjs);
 (4) \${SCR}/audit/for-roofs.md (17 KB) and \${SCR}/audit/REPORT.md: the audit is FINISHED. 31 kinds of errors of shape, 11 of them are yours: J01 roof plates in the air (484 plates at about 240 of 650 stations: the worst kind of all, and what the owner saw), J05 track runs into the wall of a closed real building, J06 track or street runs into a block invented from the map, J14 opened station is a tunnel between blank walls, J17 part of a building hangs in the air over the way, J15 covered shopping streets are open to the sky, J23 shed or shelter drawn as a block of flats, J24 public street runs into a closed real building, J22 ceiling too low over the rails, J26 generated building hangs low over the ground, J31 building that has been pulled down.
MACHINE RUNS ALREADY DONE FOR YOU: the stop killed the two runs of the first agent; the coordinator started them again without an agent at 15:44 UTC, on commit f24bac7: \${SCR}/roofs/tmp/run_final.sh (pictures of the 20 models into \${SCR}/roofs/shots/after2, walks, boots, late elevation, textured pictures; progress in \${SCR}/roofs/out/final/queue.log, last line "queue finished") and run_det2.sh over the 80 audit places (\${SCR}/roofs/out/det_audit.ndjson, "finished" in its .log; the rows from before the stop are in det_audit.part1.ndjson). Check that they have ended ( pgrep -af 'run_final|run_det2' ), use their results, and run again only what your own later changes make stale.
WHAT IS LEFT: (i) the list "Remaining" of the hand-over log (tables, sheets before|after, which you look at, costs, notes, merge of origin/main if it has moved, report); (ii) the open cases the first agent was on; (iii) THE AUDIT LIST: for each of your 11 kinds one row in .github/dev-notes/roofs.md and in your report: gone (with the proof: the audit's own check "Gone when" in for-roofs.md, run by you; for J01 that is the air sweep at the places of \${SCR}/audit/air/plates.json — copy \${SCR}/audit/air into a folder of your own first, so that the audit's results stay as they are), partly (what is left, how many cases, where), or not in this release (why, and exactly what is needed). Fix now what belongs to this small release: everything about J01, J22 and J23, and of the other kinds what your rule covers with small changes. Do NOT begin large new constructions here: tracks on viaducts through buildings (most of J05) need the heights of roadmap item 5, which are being built now; blocks invented from the map (J06, code in js/tileworker.js) and arcades that the real models do not contain at all (J15) are pieces of work of their own. Describe each of those exactly (what data exists, where in the code, what to build, how to check) in a section "What comes next" of .github/dev-notes/roofs.md: the coordinator plans them right after this release.
TIME: the owner is waiting for this small release (they reported the plate at 久我山). Hand over to the gate within about 90 minutes if you can; say honestly what is left.\`, 'roofs-2', 'Roofs', 'opus')`)
gate = rep(gate, "`, 'roofs-gate', 'Roofs gate', 'opus')", `

ADDITIONS (2026-12-25 evening): (a) the work was done by two agents one after the other (the first was stopped at 15:42 UTC by the usage window of the account; its hand-over: \${SCR}/roofs/handover/). (b) The audit is finished: \${SCR}/audit/REPORT.md and \${SCR}/audit/for-roofs.md (11 kinds belong to roofs). This release must make J01 disappear (roof plates in the air: 484 plates at about 240 of 650 stations) and what the report above calls gone; for the kinds it calls partly or not in this release, point 2's "every case in it must be gone" does not hold: check instead that the claim is true and that .github/dev-notes/roofs.md says exactly what is left (the coordinator plans that work right after this release). (c) The branch wt-cell-worker (\${SCR}/wt/cell-worker) is NOT published and will merge this release afterwards: do not merge it, and do not make that merge harder than needed (no reformatting of js/plateau.js outside the changed places). If origin/main has not moved, point 1 is only the proof of one query version. (d) From now on every release is checked with the air sweep of the audit ("nothing hangs in the air"): put a copy of the tool (\${SCR}/audit/air: sweep.js, measure.js, agg.py, the point lists) with a short README into .github/dev-tools/gates/air-sweep/ and write the numbers of this release into it as the new baseline (run it on a copy of the folder, so that the audit's results stay as they are).\`, 'roofs-gate', 'Roofs gate', 'opus')`)
const out = `export const meta = {
  name: 'tokyo-walk-roofs-2',
  description: 'Station roofs, station buildings over tracks and arcades, second part: a successor finishes the rebuilt forms against the finished audit list; then one independent review and release gate',
  phases: [{ title: 'Roofs', detail: 'finish and prove: nothing hangs in the air; every audit case answered' }, { title: 'Roofs gate', detail: 'independent review and release check' }],
}
${head}
phase('Roofs')
const done = await build(\`\${CTX}
${roofs}
phase('Roofs gate')
const gate = await build(\`\${CTX}
${gate}
return { done, gate }
`
fs.writeFileSync('shapes-roofs2.js', out)
console.log('written', out.length)
