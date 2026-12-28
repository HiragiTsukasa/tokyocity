export const meta = {
  name: 'item5-perf-gate',
  description: 'Release gate for the lighter version of roadmap item 5: one verifier, alone on the machine, raises the address query to v=9 and proves in the browser that the tip behaves and looks like the verified release 246ce21',
  phases: [
    { title: 'Gate', detail: 'final verification in the browser, then PASS or FAIL', model: 'opus' },
  ],
}

const S = '/tmp/claude-0/s/543019230490/scratchpad'
const REPO = '/home/user/tokyocity'
const BR = 'claude/dazzling-albattani-mkq9ta'
const TIP = (args && args.tip) || 'ab09b99'

const PROMPT = `
You are the release gate (the final verification) for the lighter version of roadmap item 5 of "Tokyo Walk", a static no-build browser game (three.js r160, ES modules in js/, Web Workers) that lets the player walk through real Tokyo on a phone. It is published by pushing to main; YOU NEVER PUSH TO MAIN — the coordinator does that after your PASS. The owner has given the explicit go-ahead for this roadmap work, so the "wait for a start signal" rule of CLAUDE.md is satisfied for this task. You are ALONE on the machine (4 cores, no GPU: software rendering); nobody else runs a browser or node while you work.

STATE
- The live site serves commit 631be4d = the verified release of roadmap item 5 (code of 246ce21, address query ?v=8): viaducts, expressways, footbridges, stairs, underpasses, retaining walls at their real heights, to walk on and under. It starts slowly and uses much memory.
- A performance round made it lighter under the promise "nothing the player sees or touches differs from 246ce21" (commit 99ce5d6; logs .github/dev-notes/progress/perf-start.md, perf-cells.md, perf-tiles.md, perf-memory.md). One independent review then found 15 places where the promise was broken (${S}/wf/perfreview-result.json; briefings ${S}/perffix/refix/F1.md and F2.md), and two fixers repaired them: commit ${TIP} on the work branch ${BR} (logs perf-refix-start.md and perf-refix-page.md in the same folder — READ THESE TWO COMPLETELY FIRST: they say what was changed, which tools prove it, what was not repeated after the last merges and what is still open).
- Reference trees (never edit them): ${S}/perfab/now = 246ce21 (what the tip must equal), ${S}/perfab/pub = 74a3aff (the version before item 5). The gate of item 5 itself: .github/dev-notes/progress/struct-verify.md and ${S}/wf/verify-report.txt (its places, tools and the faults known since then).
- Speed and memory are measured separately by the coordinator. You do not judge them and you do not review the code again (the owner's rule: one review round per stage; it has been done). Your subject is: does the tip, in the browser, behave and look like 246ce21?

YOUR CHECKOUT
- git -C ${REPO} worktree add -b wt-perf-gate ${S}/wt/perf-gate ${TIP}   (if it exists, a run before you was cut off: read your log and git log first and go on). Work only there. Never edit ${REPO} itself.
- Commits: git -c user.name="Claude" -c user.email="noreply@anthropic.com" commit -m "WIP: <plain words>". After each milestone: git fetch origin ${BR} && git merge --no-edit FETCH_HEAD && git push origin HEAD:${BR}. Never force, never another branch. No model names, no private data, no scratch paths in game files.
- Your log: .github/dev-notes/progress/perf-gate.md in your checkout: every check with trees, settings, counts and file names of pictures, written AS YOU GO (a cut-off run must be able to continue from it).

STEP 1 — THE ADDRESS QUERY
The live site already serves ?v=8 with other files (browsers cache them for 7 days), so this release must carry a new query. Raise ?v=8 to ?v=9 everywhere it is used by the game (index.html, js/, css/, and whatever else carries it: grep the whole checkout outside data/ and .github/dev-notes/); tools under .github/dev-tools/ that hard-code v=8 follow if they must match the tree they run on. Afterwards exactly one version: grep -rhoE '\\?v=[0-9]+' index.html js css | sort | uniq -c ; node .github/dev-tools/perf/hints.mjs passes; every js file passes node --check. Commit ("WIP: address query raised to v=9 for the lighter version of roadmap item 5") and push. ALL checks below run on this v=9 tree, served from your checkout, against ${S}/perfab/now served the same way. Note: the measuring harness ${S}/perfab/tools/run.js imports './js/geo.js?v=8' for trees other than "pub"; if you use it on the v=9 tree, pass through that or copy the script under your own name — do not edit the coordinator's copy.

STEP 2 — THE CHECKS (both trees side by side with the same tool and settings unless a record of 246ce21 from the item-5 gate already exists for exactly that check; reuse the tools of the two rounds in .github/dev-tools/perf/ — pix.js, behave.js, near.js, haze.js, ring.js, the arrival tools of perf-refix-start, queries.mjs, meshsame.mjs, sweep.mjs, lookups.mjs, traffic.mjs, tiles/, cells/ — and those of the item-5 gate; write a new tool only where none fits)
a. STARTS. The six harness places (東京駅, 渋谷, 新宿西口, 秋葉原, 世田谷, 奥多摩) and six places of item 5 (有楽町の高架下, 日本橋 under the expressway, a 渋谷 footbridge, the deck at 立川, the stone stairs of 愛宕神社, 勝鬨橋) on 低 and 中, 東京駅 and 渋谷 also on 高, on a phone viewport: walkable; 0 console errors, 0 page errors, 0 failed requests; the place and heading at the first step equal to 246ce21 (3 cold starts each at 東京駅, 渋谷, 新宿西口; one each elsewhere).
b. THE FIRST PICTURE. At the moment the screen opens and 2 s and 5 s later, at the six harness places on 中, once with the harness's slow-phone settings (main thread slowed 4 times, every worker thread a quarter core: run.js shows how) and once without slowing: (i) generated map houses standing inside real models in the first picture: 0, as in 246ce21 (3 cold starts per place and setting; the arrival tool of perf-refix-start counts them); (ii) the pictures against those of 246ce21 at the same moments: list everything that is in one and not in the other (models, openings of halls, ground, railings, stairs, walls). One difference is known and accepted: facade photos that arrive up to about 2 s after the first picture at 新宿西口 with the slow settings (open point 2 of perf-refix-start) — say where else it happens and for how long. Anything else is a failure of the promise: report it with the picture pair.
c. ARRIVALS. By the travel list (東京駅 → 渋谷 → 新宿 → 奥多摩 → お台場 → 東京駅), by a tap on the map (four places, among them a spot on a footbridge at 渋谷 and one under the viaduct at 有楽町), by train (銀座 → 表参道 and one JR ride), by reload at a saved place: position, heading and floor (on the deck or under it) equal to 246ce21; the cell under the player and its neighbours stand when the screen opens (nobody arrives in a void); two arrivals started one right after the other, and a travel started during the very first start, end at the right place without an error.
d. WALKS. The routes of the item-5 gate and of behave.js: over a footbridge (渋谷), up and down the stone stairs (愛宕神社), under the viaduct (有楽町), along a retaining wall (目白台), over 勝鬨橋, across the deck at 立川, through an underpass, plus one mixed session of ten minutes with three travels: no fall through a floor, no walking through a wall or pier that 246ce21 blocks, no error; camera and way sums equal to 246ce21 where the tool gives them; cars keep clear of piers; railings, steps and wall fittings are there in every frame also right after a cell is built again (near.js); nothing hangs in the air or sinks after the ground is replaced (elevation delayed).
e. SETTINGS WHILE PLAYING. Quality 低 → 中 → 高 → 低, real buildings off and on, data saver off and on, each while standing at 東京駅 and at 渋谷: after every switch the picture equals that of 246ce21 after the same switches (the pieces of the meshes, the near details and the skyline must follow), 0 errors.
f. LATE AND FAILING DATA (the tools of perf-refix-start for late and failing data, and those of the earlier gates): map host answering after 25 s; failing for 3 s and then fine (starts by itself); failing for good (the message with the retry button appears, the retry works once the host is back; never a blank screen, never a hang); structure files late, failing once, missing; elevation late by 5 s; building files late and failing; one script of the second tile worker failing: in every case the end state (pictures, tile data known, standing place) equals that of the same tree with data on time, and behaves as 246ce21 does in the same case.
g. MEMORY OVER TIME. In the ten-minute session of d: renderer.info.memory (geometries, textures), the JS heap and the number of meshes in the scene after coming back to the first place, against the first visit and against 246ce21 doing the same: no growth that 246ce21 does not have (leaks of mesh pieces, look-up squares, caches).
h. PICTURES. Clock and clouds frozen (the fixers' tools show how), twelve landmarks of item 5 (the six of a. plus 万世橋, 錦糸町, レインボーブリッジ from お台場, 日暮里, 新宿サザンテラス, 箱崎) in two directions each, on 低 and 中, against 246ce21: share of differing pixels per picture; every difference above what two runs of 246ce21 differ by is looked at and explained. Known and accepted: 9 pixels at a platform strip at 渋谷 低, 8 pixels at 東京駅 中 (perf-refix-page, open points 1 and 2).
i. THE AIR SWEEP of the item-5 gate (real buildings floating above or sunk into the ground; struct-verify.md says how and where its record lies): at least 60 of its places, all 30 known cases among them: the counts equal the record of the item-5 gate (the seating of the models was reworked in js/plateau.js).
j. WHAT THE FIXERS DID NOT REPEAT AFTER THEIR LAST MERGES, now on the v=9 tree: pix.js and behave.js (東京駅, 渋谷), cell checksums at the 11 places against ${S}/perfab/tools/sums_now.txt with meshsame.mjs for the mesh part, the 32 tile messages, queries.mjs at two places, the join test (10,287 of 10,287), lookups.mjs, traffic.mjs with and without arriving piers.

STEP 3 — WHEN A CHECK FAILS
Find the cause before you call it a failure of the tree (a tool or timing artefact is not one: show it by running 246ce21 twice). A small, clear repair that restores the behaviour of 246ce21 you make yourself: commit it, repeat every check it touches (and j. if it touches what builds cells or tiles), and name it in the report. Anything larger or doubtful: describe it exactly (place, address line, tree, picture) and give FAIL; do not ship a guess.

RULES OF WORK
- Browsers: one at a time, each command at most 235 s (start longer suites in the background with nohup and poll; a tool call of yours never lasts longer than 4 minutes). Cut long output (| cut -c1-300 | head -80). Print date -u before you write a time. Never stop a process you did not start. Disk is short (about 4 GB free): keep pictures small (viewport of a phone, deviceScaleFactor 1), delete throwaway copies.
- The local cache ${S}/gate/cache answers the outside hosts (map tiles, elevation, building models); the harness server ${S}/perfab/tools/net.js and the tools of the rounds use it. No request to the outside world is needed; make none.
- Look at pictures yourself (Read tool) where a number alone cannot tell whether something is wrong.

YOUR ANSWER
verdict PASS only if every check a.-j. was run on the final tree and passed, or failed only in ways listed as known and accepted above or already present in 246ce21 (then they go into known_faults). Otherwise FAIL with the list. commit = the last pushed commit (v=9 tree). report = per check: what was run (trees, places, counts), the result, file names of the evidence; repairs you made. known_faults = short plain sentences for the owner (what a player could notice), separately those inherited from item 5 and those new with this version. open = what you could not run and why. Aim at about two and a half hours; if time runs out, say exactly which checks are missing — that is a FAIL with a list, not a PASS.
`

const DONE = {
  type: 'object',
  properties: {
    verdict: { type: 'string', enum: ['PASS', 'FAIL'] },
    commit: { type: 'string' },
    report: { type: 'string' },
    known_faults: { type: 'array', items: { type: 'string' } },
    open: { type: 'string' },
    finished: { type: 'boolean' },
  },
  required: ['verdict', 'commit', 'report', 'finished'],
}

let last = null
for (let i = 1; i <= 3; i++) {
  const note = i === 1 ? '' : `\n\nRESUME (run ${i} of at most 3): a run before you was cut off or returned with checks not yet run. Read your log .github/dev-notes/progress/perf-gate.md in ${S}/wt/perf-gate and git log first; do NOT repeat checks whose results are in the log for the current tree; go on with what is missing:\n${last && last.open ? last.open : '(the earlier run returned nothing: look at the log)'}`
  const r = await agent(PROMPT + note, { label: i === 1 ? 'perf-gate' : `perf-gate:${i}`, phase: 'Gate', schema: DONE, model: 'opus' })
  if (!r) { if (i === 3) throw new Error('the gate returned nothing three times'); continue }
  last = r
  if (r.finished) break
  log(`gate run ${i} not finished: ${(r.open || '').slice(0, 300)}`)
}
return last
