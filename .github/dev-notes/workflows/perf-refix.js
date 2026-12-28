export const meta = {
  name: 'item5-perf-refix',
  description: 'Fix what the independent review confirmed in the performance round of roadmap item 5: one fixer for start, arrivals and tile worker, one for the page side plus a wide same-output sweep',
  phases: [
    { title: 'Fix', detail: 'two fixers side by side in their own checkouts', model: 'opus' },
  ],
}

const S = '/tmp/claude-0/s/543019230490/scratchpad'
const REPO = '/home/user/tokyocity'
const BR = 'claude/dazzling-albattani-mkq9ta'

const COMMON = (me, other, wt, brief) => `
You are "${me}", one of two fixers working side by side on "Tokyo Walk", a static no-build browser game (three.js r160, ES modules in js/, Web Workers) that lets the player walk through real Tokyo; it is published by pushing to main (you never push to main). The owner has given the explicit go-ahead for this roadmap work, so the "wait for a start signal" rule of CLAUDE.md is satisfied for this task.

STATE
- The live site serves commit 631be4d = the verified release of roadmap item 5 (code of 246ce21, address query ?v=8). It starts slowly and uses more memory than the version before it (74a3aff, ?v=7).
- A performance round then made it lighter with the promise "nothing the player sees or touches differs from 246ce21": result = commit 99ce5d6 on the work branch ${BR} (logs: .github/dev-notes/progress/perf-start.md, perf-cells.md, perf-tiles.md, perf-memory.md; notes of that round: ${S}/perffix/COORD.md; measuring rules and the harness: ${S}/perffix/README.md — read that file, its rules bind you).
- One independent review (a reader and a sceptic per area) then found places where 99ce5d6 does NOT keep the promise. Your share, with the full text of every finding, the sceptic's reasons and fix hints: ${brief} — read it completely before you touch code. The whole review result: ${S}/wf/perfreview-result.json.
- "${other}" fixes the other share at the same time. Do not edit its files (listed below); if a fix of yours needs a change there, write what you need into ${S}/perffix/COORD.md (append only, one line with time and your name) and work around it or wait.

YOUR CHECKOUT
- Work only in your own checkout: ${wt} . If it does not exist: git -C ${REPO} worktree add -b wt-${me} ${wt} 99ce5d6 . If it exists (a run before you was cut off), read your log first and go on from there. Never edit ${REPO} itself, ${S}/perfab/pub, ${S}/perfab/now or ${S}/perfab/fix (reference trees: 74a3aff, 246ce21, 99ce5d6).
- Commit small steps: git -c user.name="Claude" -c user.email="noreply@anthropic.com" commit -m "WIP: <what changed, in plain words>" . After each milestone: git fetch origin ${BR} && git merge --no-edit FETCH_HEAD (resolve conflicts with care, never drop the other's work) && git push origin HEAD:${BR} . Never force, never push to main, never to another branch. No model names, no private data, no scratch paths in game files.
- The address query stays ?v=8 everywhere in this round (the release step raises it). New files you add to js/ carry it like the others; check with: grep -rhoE '\\?v=[0-9]+' index.html js css | sort | uniq -c  (one line only), and run node .github/dev-tools/perf/hints.mjs if you change imports.
- Your hand-over log: .github/dev-notes/progress/${me}.md in your checkout (what you changed and why, per finding; every check with its numbers; what is left). Keep it up to date as you go: a cut-off run must be able to continue from it.

THE RULE FOR EVERY FIX
1. Restore the behaviour of 246ce21 for the case the finding names, with the smallest change, and keep the speed-up of the round wherever the two do not contradict each other. Where they do, the behaviour wins; say what it costs.
2. Prove the regression is gone: a check that fails on 99ce5d6 and passes on your tree (a node check where one can be written — the sceptics name several; a browser check where only the browser can show it).
3. Prove nothing else moved, with the checks of the performance round that cover the files you touched (they are described in the four logs and live in .github/dev-tools/perf/ and ${S}/fo/tools/): cell checksums at the 11 places against ${S}/perfab/tools/sums_now.txt (the mesh part differs from it only by triangle order: .github/dev-tools/perf/meshsame.mjs), the 31 tile messages, queries.mjs, behave.js, pix.js, the join test, late / failing structure files, hints.mjs. State for each which trees were compared and the counts.
4. A fix you cannot prove, or a finding you conclude is wrong after following the code, is reported as such with the reason; do not "fix" by guessing.

THE MACHINE (4 cores; other work runs on it)
- Until about 07:15 UTC a timing measurement runs (driver "drv_fin.sh"). Before EVERY browser start check: pgrep -f drv_fin.sh . While it prints a process id: NO browser at all, and node only like this, one at a time on the whole machine: flock ${S}/perffix/node.lock nice -n 19 timeout 200 node <script> . Use that time for reading, editing and node checks.
- After the measurement has ended: browsers only under the shared browser lock exactly as ${S}/perffix/README.md says (one browser at a time on the whole machine, one locked command at most 235 s, started in the background and polled); node tools on one core may then run outside the lock, one per fixer at a time (keep using nice).
- Harness for timings (${S}/perfab/tools/run.js, read the README): make your tree visible to it with  ln -sfn ${wt} ${S}/perfab/${me}  and pass  now <place> <low|mid> <label> --root ${me} ; the tree of the round is --root fix (99ce5d6), the release before it is "now" without --root (246ce21). Start your labels with "${me}_". NEVER write to the labels fin or fin2 and never touch queue_fin.txt, drv_fin.sh or stop_fin.
- Keep every tool call under 4 minutes (start longer things in the background with nohup and poll), cut long output (| cut -c1-300 | head -80), print date -u before you write a time into a log. Never stop a process you did not start. Disk is short (about 4 GB free): no large copies; remove your throwaway copies when done.

WHEN YOU STOP
Return: finished (true only if every finding of your share is fixed and proven, or shown wrong, and everything is committed, merged and pushed), open (what is left and why, with numbers), report (per finding: what you changed, file and function; the proof of the fix; the same-output proofs; the cost in time or triangles, measured; the last commit). Aim at about two and a half hours; if time runs out, push what is proven and say exactly what is not.
`

const F1 = COMMON('perf-refix-start', 'perf-refix-page', `${S}/wt/perf-refix-start`, `${S}/perffix/refix/F1.md`) + `
YOUR FILES: js/plateau.js, js/ui.js, js/player.js, js/main.js, js/step.js, js/tileworker.js, js/celllink.js, js/cellbuilder.js, js/structdata.js, js/early.js (and tools under .github/dev-tools/perf/). NOT yours: js/structures.js, js/traffic.js, js/world.js, js/skyline.js, js/meshers.js, js/cellmesh.js, js/wallfaces.js.

YOUR FINDINGS AND WHAT HAS BEEN DECIDED ABOUT THEM (ids as in your briefing file)
Do TILE-A1 first and push it at once (the other fixer's wide sweep needs it), with a line in COORD.md.
- TILE-A1 (a small footprint touching both a lift and a stair to the underground lost its roof record): fix as the sceptic says in wayIn(); add tile 14549/6448 to the reference tiles. Then, once the measurement has ended, run the FULL comparison the sceptic asks for: the tile message hash of EVERY z14 tile that is in the local cache (the tools of perf-tiles in .github/dev-tools/perf/tiles/, w.cjs, show how tiles are worked out in node from ${S}/gate/cache), tree 246ce21 (${S}/perfab/now) against yours, in the background on one core, with a list of every tile that differs. Any difference is a finding of its own: fix it or report it.
- START-A1 (a cell built or rebuilt while an arrival waits is not waited for): fix along the sceptic's hint; prove with the count he names (cells within 250 m in _cellDirty with generated houses still shown over models at the moment whenSettled resolves: 0 as in 246ce21, at 東京駅, 渋谷, 新宿西口, 奥多摩, and with detailed elevation delayed).
- START-A2 = TILE-A3 (the second tile worker swallows a failed importScripts and then sends tiles without structure data for good): fix along the hints (the spare says when it is incomplete, is ended, and its tiles go back to the first worker); prove with request interception (503 for one of the scripts for the spare only): no tile with known === false stays.
- START-A3 (the 3 s rest holds up a second wait of the same trip): fix as hinted.
- START-A4 (place and first heading depend on timing when the standing place lies far from the point waited for): fix as hinted (one more wait at the spot only when it lies far away; ordinary arrivals pay nothing). Prove determinism: 5 cold starts each at 東京駅, 渋谷 and at an address in the middle of 皇居 and of 新宿御苑, with a random 0-3 s delay on the building files: player position and heading equal in all runs and equal to 246ce21 run the same way (where 246ce21 itself varies, say so with its spread).
- START-A5 (a failed early tile request is handed to the builder as its answer): fix as hinted; prove: map host failing for the first seconds and then recovering starts by itself as in 246ce21.
- START-A6 (when the ground is replaced, buildings farther than 40 m follow some frames later): DECIDED: no building in view may stand at its old height in a picture that already shows the new ground. Preferred: the sceptic's first way (move the far ones in the same frame by the change of ground height at their centre, keep them marked for the exact seat in slices). If that is not sound, enlarge SEAT_HERE to cover everything inside the fog and report the long task it costs. Prove with consecutive frames after a late elevation tile (largest |seat used - exact seat| per frame).
- START-A7 (things that 246ce21 mostly finished behind the dark screen can now change in view after it opens): DECIDED: take the sceptic's hint — within the SEE_MS window the first picture also waits for the walls and openings of the tiles already shown within SEE_R (not only WALLS_R); settleMs stays the upper bound. Then show what is left: on the harness's slow phone (main thread 4x) at 新宿西口, 渋谷, 東京駅 on 中 and 奥多摩, pictures at 0, 2 and 5 s after the screen opens, your tree against 246ce21, with the list of tiles shown or opened after the first picture and their distance. Report the cost in "ms until walkable" against 99ce5d6 (3 alternating pairs of --start 1 runs at 東京駅, 新宿西口, 奥多摩 with --root fix and --root perf-refix-start).
- START-A8 (the 1 s memory of "open ground" does not see walls that arrive meanwhile): fix as hinted.
- TILE-A2 (a cancelled earlier request can empty the structure data of a waiting tile; this one is OLDER than the round): fix it if the sceptic's small change ("stop the ghost") is safe, with a node test of the three timings he describes; otherwise leave it and describe it for the list of known faults.
- TILE-A4 (builder on the main thread: the second worker gets undefined instead of its init message): fix as hinted.
- From the doubted answers: (a) the place search now runs in pieces while models keep being shown and housekept between the pieces during the FIRST look of a trip (246ce21 searched in one go): make the search see one state of the world (for example by holding _apply and _housekeeping while a search is under way, as _rest does), unless you can show that the result cannot differ. (b) After START-A1: at 東京駅 the heading and place at the first step must equal 246ce21 in repeated runs (the arrow on the small map was once seen to differ) — covered by the START-A4 proof; say the result explicitly.
`

const F2 = COMMON('perf-refix-page', 'perf-refix-start', `${S}/wt/perf-refix-page`, `${S}/perffix/refix/F2.md`) + `
YOUR FILES: js/structures.js, js/traffic.js, js/world.js, js/skyline.js, js/meshers.js, js/cellmesh.js, js/wallfaces.js (and tools under .github/dev-tools/perf/). NOT yours: js/plateau.js, js/ui.js, js/player.js, js/main.js, js/step.js, js/tileworker.js, js/celllink.js, js/cellbuilder.js, js/structdata.js, js/early.js.

YOUR FINDINGS AND WHAT HAS BEEN DECIDED ABOUT THEM (ids as in your briefing file)
- PAGE-A1 (railings, stair steps and wall fittings vanish for up to 0.25 s whenever a cell is built again): fix as the sceptic says (the near squares exist in the first picture of a mounted cell); prove per frame after a rebuild beside a footbridge and beside a retaining wall (visible "near" meshes above 0 in the first frame), once the measurement has ended.
- PAGE-A2 (pieces beyond the haze no longer cover clouds, skyline towers and far bridges behind them): DECIDED: the picture must equal 246ce21. Take the sceptic's rule (a piece is hidden only if it also does not rise above the camera's level) ONLY if you can show it exact: with the time of day frozen, on 低 and 中, at four or more places where a viaduct, deck or bridge stands 250-600 m away against sky, skyline or water (for example 首都高 over 日本橋川, レインボーブリッジ from お台場, a viaduct seen from a hill), from eye level, from a footbridge and from a high deck: your tree against the same tree with every piece shown — 0 different pixels apart from what two runs of the same tree differ by. If you cannot reach that, show every piece again (give the saving back) and say what it costs in triangles and frame time.
- PAGE-A3 (a waiting car does not avoid piers that arrive while it waits; a car stopped at once keeps the shy of its former speed): fix as hinted; prove in node with the traffic tool of the round (.github/dev-tools/perf/traffic.mjs): same sums of positions as 246ce21 in the cases the old tool ran, plus a case with a pier arriving while a car waits.
- PAGE-A4 (drawing order of half-transparent skyline shapes changed from file order to ring order): DECIDED: accepted unless pictures show it. Once the measurement has ended, compare 246ce21 and your tree with time frozen at 新宿西口 and 東京駅, yaw in 10 degree steps (36 pictures each), 低 and 高; report the largest share of differing pixels and attach the worst pair's file names. If any skyline shape visibly changes, restore file order for the shapes concerned (or for the whole ring) and report the cost.
- PAGE-A5 (_fencePush can skip the walker's own cell after a neighbour's fence has pushed him out): fix as hinted (exactly the old rule). Then extend the sceptic's node check into a property test for ALL reworked look-ups of js/world.js: _fencePush, _columnPush, _decksAt, wallAt, _inShut, anyBar and whatever else the round rewrote there: random made-up cells (two to four neighbours, barriers, walls, decks, columns crossing and touching the borders, negative and far coordinates such as x = -60000, things longer than one 8 m square, things added and removed between questions with _bars counted as the code does), old tree against new, at least 200 layouts x 5000 places: 0 different answers, or each difference followed to its cause and fixed.
- From the doubted answers: js/structures.js reorder() relies on the roofs lying "without gaps" in the index; show that nothing writes to the pen between two roofs (follow js/platforms.js and js/spans.js), or count the cells where it is not so in the sweep below and handle them.

THE WIDE SAME-OUTPUT SWEEP (yours, node only, in the background on one core; start it as soon as the tile fix TILE-A1 of perf-refix-start is on the work branch — until then prepare it; if it is not there within an hour, apply its one changed line by hand in the throwaway copy you sweep)
The round proved equal cells at only 11 places (189 cells). Widen that: choose, with a fixed seed, at least 60 z14 map tiles from those in the local cache (${S}/gate/cache; the tools ${S}/fo/tools/sums.mjs and .github/dev-tools/perf/cells/ show how cells are built in node) spread over the whole of Tokyo — centre, bay with bridges and water, 山手 with slopes and retaining walls, 多摩 hills, 奥多摩 mountains, tile and data edges — and build ALL 64 cells of each with the tree 246ce21 (${S}/perfab/now) and with the merged tip, in the order the tools use and, for 10 of the tiles, in two other orders (reverse; the nine cells round a middle cell first, as an arrival does) and with a rest() between cells. Compare records and meshes (meshes with meshsame.mjs's rule: same triangles, order free). Report: tiles, cells, how many equal; every difference followed to its cause — a real difference is a finding: fix it if it lies in your files, otherwise describe it exactly in COORD.md for perf-refix-start and in your report. Write the list of tiles and the result into your log.

COST: after your fixes, triangles in view and frame time (drawn walk) at 東京駅 中 and 低 against --root fix (3 alternating pairs after the measurement has ended), and say what PAGE-A2 gave back.
`

const DONE = {
  type: 'object',
  properties: { finished: { type: 'boolean' }, open: { type: 'string' }, report: { type: 'string' } },
  required: ['finished', 'report'],
}

async function build(label, prompt) {
  let last = null
  for (let i = 1; i <= 3; i++) {
    const note = i === 1 ? '' : `\n\nRESUME (run ${i} of at most 3): a run before you was cut off or stopped with work open. Read your log .github/dev-notes/progress/${label}.md in your checkout and git log first, check what is committed and pushed, then go on with what is open:\n${last && last.open ? last.open : '(the earlier run returned nothing: look at the checkout)'}`
    const r = await agent(prompt + note, { label: i === 1 ? label : `${label}:${i}`, phase: 'Fix', schema: DONE, model: 'opus' })
    if (!r) { if (i === 3) throw new Error(label + ' returned nothing three times'); continue }
    last = r
    if (r.finished) return { label, ...r }
    log(`${label} left work open: ${(r.open || '').slice(0, 300)}`)
  }
  return { label, ...last }
}

const out = await parallel([
  () => build('perf-refix-start', F1),
  () => build('perf-refix-page', F2),
])
return out
