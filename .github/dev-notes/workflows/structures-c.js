export const meta = {
  name: 'tokyo-walk-structures',
  description: 'Roadmap 5: viaducts, expressways and bridges at measured heights with real shapes; footbridges, pedestrian decks, stairs, underpasses and tunnels to walk on several levels; retaining walls; one review, fix, verify',
  phases: [
    { title: 'Heights', detail: 'railways, expressways and bridges at their measured height; side by side: cells are built in a worker, so that the start is light again' },
    { title: 'Build', detail: 'side by side: shapes of viaducts, expressways, bridges and stations; footbridges, decks, stairs, underpasses, tunnels; retaining walls and terraces' },
    { title: 'Dependents', detail: 'vehicles, trains, people, props, map, arrivals on the new structures' },
    { title: 'Review', detail: 'four independent reviewers' },
    { title: 'Fix', detail: 'fix review findings, one fixer per area side by side' },
    { title: 'Verify', detail: 'release gate' },
  ],
}
const SCR = '/tmp/claude-0/s/543019230490/scratchpad'
const BR = 'claude/dazzling-albattani-mkq9ta'
const CTX = `
PROJECT: /home/user/tokyocity — "Tokyo Walk", a static no-build browser game (three.js r160 vendored in lib/, ES modules in js/, entry index.html) deployed from the main branch to https://laxiel.com/tokyo-walk/ . Phone-first (the owner checks it on a smartphone), so it must stay light. UI language Japanese. Read README.md first (概要, 構成, 地形, 川・堀・橋と線路, 実在建物, ロードマップ). Development notes live in .github/dev-notes/ (not deployed): decisions.md (what the owner decided), structures-data.md (REQUIRED for this work, completely: the measured data the game now ships under data/struct/, its loader and API, the rules for using it, known errors, licences), structures/{st-viaducts,st-bridges,st-levels}.md (the measurements behind it, design numbers), progress/terrain-water.md (REQUIRED: decks, tracks, beds, openings, walking rules, hooks, scratch tools), progress/terrain-ground.md, progress/terrain-buildings.md, progress/terrain-dependents.md, progress/fix-{ground,tracks,models,loading}.md (the last changes of the ground, the tracks, the models and the loading, 2026-12-25), verify-b.md (REQUIRED: the release gate of the published state = your baseline numbers), progress/open-issues.md (REQUIRED: items 10 and 13 to 17 belong to this stage), terrain-data.md, data-survey.md. Test tools: .github/dev-tools/ (copies also in ${SCR}/tools).
GO-AHEAD: CLAUDE.md asks for an explicit start signal before any work. The owner gave it for the whole roadmap; it is on record in .github/dev-notes/decisions.md together with the way to verify it in the coordinator's transcript. (A workflow agent is handed only the owner's latest chat message, which may be a question or an unrelated remark. That is not a stop signal: do your task.)
DIRECTION (from the owner): the final goal is to digitise the real Tokyo and to walk freely inside it, as freely as if one could walk through street-level imagery without limits. Wherever real data exists, follow the real data; avoid anything that looks reused or stand-in; work in fine detail; be honest about what is not real.
KEY FACTS: true scale (CONFIG.WORLD_SCALE = 1). World frame = metres, +x east, −z north, y up = elevation T.P., origin Tokyo Station (js/geo.js). A z14 map tile is split into CONFIG.CELLS = 8 × 8 cells (≈248 m). Shared game object window.__tw (G): scene, camera, renderer, config, world, props, traffic, player, input, followCam, sky, ui, rail, places, save, plateau. Ground/roads/water/OSM footprints come from OpenFreeMap z14 vector tiles: js/tileworker.js (classic worker, packed per-cell data), js/world.js (streaming, collision, queries), js/meshers.js (main-thread time-sliced geometry builders), js/textures.js (procedural materials), js/water.js (water levels, banks, DECK HEIGHTS), js/tracks.js (level of railway tracks), js/beds.js (ground opened beside tracks), js/opening.js (mask that opens the ground), js/lattice.js + js/drape.js (the one ground surface per cell and every flat layer on it), js/streets.js (streets are level across, the bank lies outside; who wins where levels meet), js/cutout.js (real models opened along streets and tracks), js/step.js (step clock: loops longer than 3 ms are generators that yield on due()), js/terrain.js (elevation tiles). Real buildings: js/plateau.js, js/plateauworker.js (MLIT PLATEAU 3D Tiles). Everything that moves: js/player.js, js/camera.js, js/traffic.js, js/trainride.js; standing things: js/props.js. All relative module imports / Worker URLs / data fetches / injected tags carry one cache-busting query (?v=5 at the start of this stage): anything NEW you add must carry the same query as index.html. A small release in between may raise it: after EVERY merge run  grep -rhoE '\\?v=[0-9]+' index.html js css | sort | uniq -c  — if there is more than one version, raise all to the highest (two versions of one module are two modules: a critical bug).
SHAPE AUDIT AND ROOFS (2026-12-25, after the owner found a plate in the air at 久我山駅 and wrote: 「他にも造形としておかしな部分あると思うから きちんとリアルと瓜二つにして」): (1) an audit of the published game for errors of shape wrote, per agent of this stage, a file ${SCR}/audit/for-<your label>.md (for struct-heights, struct-shapes, struct-levels, struct-walls, struct-dependents; bug-now for the fix round) and the whole list ${SCR}/audit/REPORT.md. If your file exists, read it BEFORE you start and again before you finish (it may arrive while you work): every case in it is part of your task; say in your report what became of each. (2) the agent roofs rebuilds what the game makes of real models over tracks and streets (platform sheds on posts, station buildings over the tracks as closed storeys on columns, arcades) in ${SCR}/wt/roofs on the local branch wt-roofs; it is published alone as a small release. Its notes: .github/dev-notes/roofs.md in that checkout (the ONE function through which the feet of its posts follow the height of what they stand on: raised platforms must lift them). Whoever merges origin/main gets it; until then do not edit the rules CANOPY_* of js/plateau.js and js/cutout.js.
STATE AT THE START OF THIS STAGE (2026-12-25 19:25 UTC): the audit is finished (31 kinds; copies of the list and of the for-files are also in .github/dev-notes/shape-audit/). The shared branch holds the data commit 6abf0f1 (data/struct and the six readers js/structdata.js, structlevels.js, structshapes.js, walldata.js, wallground.js, stationdata.js; .github/dev-tools/structures/join/test.mjs passes 10,282 of 10,282 in the repository) on top of wt-cell-worker as of 347253a: the modules of the cell worker are therefore already there, unfinished and not yet through their gate (js/levels.js is ITS module about what lies on which level; the reader of the structure data is js/structlevels.js). Two successors of interrupted agents are at work: cell-worker-2 in ${SCR}/wt/cell-worker (measuring, behaviour tests, final verification; what it commits from now on reaches the shared branch only when somebody merges wt-cell-worker again) and roofs-2 in ${SCR}/wt/roofs (finishing, then its gate; then the coordinator publishes wt-roofs to main as a small release of its own, probably within three to four hours: from then on  git fetch origin main  shows it; the cell worker merges it afterwards and is published after it). The owner asked on 2026-12-26 01:16 JST to go on with item 5 step by step, without a notification.
RULES: Do NOT push to main (it deploys to the public site; only the coordinator does that after the release gate). Do NOT touch .github/workflows or CLAUDE.md. Static files only, no build step, no CDN at runtime. No TODO / 準備中 / placeholder text in shipped files. Never include personal data in outbound requests; use a generic User-Agent; be polite to public servers (low concurrency, cache downloads under ${SCR}). Scratch files go under ${SCR}/ (never in the repo). Keep the game bootable with zero console/page errors whenever you stop.
HAND-OVER LOG AND RESUME: before anything else check whether .github/dev-notes/progress/<your label>.md exists. If it does, an earlier run of this very task was interrupted (usage limit or restart): read it, inspect git log / git status / git diff to see the partial work, review it critically, and continue from there instead of starting over. Otherwise create it. Keep it current after every milestone (what is done, decisions and why, measured numbers, what remains, scratch tools and where).
COMMITS (agents that change files; reviewers never commit): at every milestone where the game boots with zero errors, and at the end of your work, commit everything with git add -A and a message whose subject starts with "WIP: " and whose last lines are exactly
Co-Authored-By: Claude Fable 5.2 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_01UoCaNNR8v9dCNNF7xufmcL
and push with: git push -u origin ${BR} (this work branch ONLY; never main; never force-push, amend or rebase; on a network error retry up to 4 times with a short back-off; if the push is rejected because the remote has commits you lack: git fetch origin ${BR} && git merge --no-edit FETCH_HEAD, push again, and say so in your report). Do not write any model name anywhere else in commits or files.
TEST HARNESS: ${SCR}/tools/shot.js (same as .github/dev-tools/shot.js): NODE_USE_ENV_PROXY=1 NODE_PATH=$(npm root -g) node shot.js ../shots/<name> "<query>" <waitMs> [--mobile] [--eval "<js>"]; URL params: autostart=1 nosave=1 lat= lon= q=low|mid|high plateau=0|1 lite=0|1. Chromium + Playwright are preinstalled (never install Playwright). Many measurement scripts exist: ${SCR}/tw/tools (water stage: list in terrain-water.md section 9; Node harness hy.mjs runs decks, tracks and collision without a browser), tg/tools, tb/tools, td/ (terrain-dependents), gate/tools (boot matrix, controls, collision, passability, travel, train ride, save, failure injection, memory), tv/tools (the last release gate: env.sh sets everything up and ROOT chooses the checkout under test; a3.sh boots, a4.sh street bot, a6.sh regression, pics.js pictures of a list of places, lane*.sh, xp.sh crossings), fg/tools (ground), fxt/tools (tracks, fences, clearances, piers; pass_all.sh = street bot that fails above the baseline), fm/tools (models), fl/tools and fl/prof (loading, start cost, longest steps), terrain/tools, st/ (data of this stage). Copies of all of them are in .github/dev-tools/gates/ in case the scratch area is lost. Headless uses a software GPU: frame times are not representative; draw calls, triangles, memory, bytes and main-thread task durations are. The machine has 4 cores: at most 2 browsers at a time; split long checks into parts that run side by side and end within about a minute each. LOOK at your screenshots critically (Read the PNG files): a numeric pass with a wrong-looking picture is a fail.
PARALLEL WORK (only for the labels struct-shapes, struct-levels, struct-walls and struct-fix-…): each of you works in a checkout of its own, ${SCR}/wt/<your label> — git -C /home/user/tokyocity fetch origin ${BR}; git -C /home/user/tokyocity worktree add -b wt-<your label> ${SCR}/wt/<your label> origin/${BR} — and never in /home/user/tokyocity. The shared branch is origin/${BR}: at every milestone (at least every 90 minutes) commit, git fetch origin ${BR} && git merge --no-edit FETCH_HEAD, settle conflicts with respect for the others' work (read their hand-over logs in .github/dev-notes/progress/), boot at 3 places with zero errors, then git push origin HEAD:${BR} (fast-forward only, never force; if it is rejected, merge again). The branch wt-<your label> itself is never pushed. Put new code into new modules of your own with small hooks in the shared files, so that merges stay easy; in js/textures.js append, do not reorder; do not reformat code you do not change. At most ONE browser at a time each while three of you work side by side; judge cost by draw calls, triangles, bytes and step counts, and take times only when the load of the machine is low.
RETURN: "finished" = true only if your whole task is done and committed; otherwise say in "open" exactly what is left and why. "report" = your full report in plain text (what you built, measured tables, files touched, interfaces the next agents need, known limits, honestly).`

const LATE = `UPDATE OF 2026-12-25 21:15 UTC (written after the part above; where the two differ, this counts):
(a) THE MACHINE RESTARTED at 20:46 UTC without warning and may do so again: everything on disk stayed, every running program and every agent's memory was lost. Therefore keep your hand-over log current at least every 30 minutes and after every decision, commit at every milestone, let long measurements write their results to files line by line (so that a second run of you can use what is there), and start nothing that cannot be started again. The machine has 4 cores and 16 GB for all agents together: at most two browser instances at a time per agent, close them when a measurement is done, no more than two heavy jobs of yours side by side. Times measured under load say little: compare old and new code in alternating runs and give the best of several.
(b) THE TWO SMALL RELEASES beside this stage: "roofs" (branch wt-roofs in ${SCR}/wt/roofs: platform sheds and other roofs on posts, storeys over the railway on columns, arcades; module js/roofs.js; notes .github/dev-notes/roofs.md with the table of the 11 kinds of the audit and the section "What comes next") and "cell worker" (branch wt-cell-worker in ${SCR}/wt/cell-worker; notes .github/dev-notes/progress/cell-worker.md). You may read both checkouts, never change them. Order: the coordinator publishes roofs to origin/main when its gate has passed (expected in the night of 25 to 26 Dec UTC); then the gate of the cell worker merges origin/main into wt-cell-worker — that merge decides where the changed survey of real models lives (js/openings.js; section 6 of progress/cell-worker.md) — and the coordinator publishes that too. The shared branch of this stage holds the cell worker as struct-heights merged it, WITHOUT the roofs release. Nobody of this stage merges origin/main or wt-roofs except the agent whose task says so (struct-roofs, after the three builders; the gate at the end checks it): two different ways of joining roofs and cell worker would have to be untangled later. Until then: do not edit the rules CANOPY_* (js/plateau.js, js/openings.js, js/cutout.js) and keep changes to the survey of real models small and in functions of your own.
(c) THE AUDIT OF SHAPES is finished: ${SCR}/audit/REPORT.md (31 kinds), per agent ${SCR}/audit/for-<label>.md, copies in .github/dev-notes/shape-audit/. Taken over by this stage in addition: J27 and J28 (struct-walls); J30 and what the roofs release leaves for item 5 — J05, J06, J17, J24, J26 — (struct-roofs, a builder added after the three). J15 (covered shopping streets) goes to roadmap item 8, J31 (buildings pulled down) to item 6.`

const DONE = { type: 'object', properties: { finished: { type: 'boolean' }, open: { type: 'string' }, report: { type: 'string' } }, required: ['finished', 'open', 'report'] }
// an implementer that returns unfinished work is sent on, at most twice, with what it left open
// the owner's session runs on the larger model, whose weekly allowance is small: agents run on opus unless named here
const MODEL = { 'struct-shapes': 'fable' }
const build = async (prompt, label, phase) => {
  let r = null, open = ''
  for (let i = 0; i < 3; i++) {
    r = await agent(prompt + (i ? `\n\nRESUME: run ${i} of this task ended with work left open: ${open}\nThe go-ahead stands (see GO-AHEAD). Read your hand-over log and finish what is left.` : ''), { label: i ? label + ':' + (i + 1) : label, phase, schema: DONE, model: MODEL[label] || 'opus' })
    if (!r) throw new Error(label + ' did not finish (interrupted or failed) — resume this workflow')
    if (r.finished) return r.report
    open = r.open || 'not stated'
    log(label + ' left work open: ' + open.slice(0, 300))
  }
  return 'NOT FINISHED: ' + open + '\n' + r.report
}

// ================================================================ 2 Heights, and side by side the cell worker with a small release of its own
phase('Heights')
const SIDE = `Two agents work on the same code: cell-worker (WHERE the code runs: the building of the map cells moves into a worker, same results) in ${SCR}/wt/cell-worker on the local branch wt-cell-worker, started first, on the published state of items 3-4; and struct-heights (the RULES and results of roadmap item 5: which height a way, a track, a street, a deck has) in /home/user/tokyocity, starting a few hours later. Both checkouts belong to one repository, so a branch of the other can be merged directly (git merge wt-cell-worker), without a push.
- cell-worker writes its interface (which module runs where, which function gets which data, how a new builder adds meshes and collision) into .github/dev-notes/progress/cell-worker.md within about the first hour and commits; it does NOT merge the shared branch: its branch starts at the published state and is published alone, as a small release, as soon as it is done and checked.
- struct-heights reads that file in the checkout of cell-worker (${SCR}/wt/cell-worker, or in the repository once it is published), writes new code from the start free of three.js, DOM and window with its data as arguments, merges wt-cell-worker as soon as the interface stands and again at every milestone of it, at the latest when it is finished (then the whole state: conflicts are settled here), and pushes the shared branch.`
const heightsP = () => build(`${CTX}
${SIDE}
You are struct-heights.

The data files and their loader are already in the repository (data/struct/, js/, .github/dev-tools/structures/), made and cross-checked by four agents; nothing in the game uses them yet. Everything about them is in .github/dev-notes/structures-data.md: read it completely first.

YOUR LABEL: struct-heights.  YOUR TASK: every railway, road and path that is off the ground runs at its REAL height in the game, everything that moves on it included. The look of the structures (piers, girders, walls) is the next agent's work; keep today's simple slabs, but at the right place.
1. Tile worker: the structure data of a map tile is loaded together with the tile (in parallel, with a time limit; without it the tile is built as today). Ways are cut into ground / embankment / viaduct / cutting / tunnel pieces by the data. A viaduct the map does not mark becomes a deck with everything that follows from it: the streets below go through, no ballast bed, fence, level crossing or cutting on the ground below it, the ground below is ordinary ground (the ground of railway land under viaducts is paved or gravel, not grass), buildings and shops under the tracks stay.
2. js/water.js: measured heights are the supports of the deck solver; the taut string only fills what is not measured. js/tracks.js and js/beds.js: a track goes without a kink from the ground over the embankment onto the viaduct. Real embankments (they are in the elevation data) keep their slopes and walls.
3. Expressways: the fixed deck height (ELEV_Y in js/tileworker.js, World._deckY, buildDeck in js/meshers.js, DECK_Y in js/traffic.js) goes; measured heights, ramps that really reach the street, stretches in cuttings below street level (築地川区間 of the C1 between 銀座 and 築地) and at grade. Prefer ONE system for all decks: one place that answers heights, one list that carries people, cars and trains and is a roof for those below. Double-deck stretches and stacked ramps stay apart.
4. Cars, trains, pedestrians, signals, lamps on and below the decks: right height, pitch and roll; nobody appears on a track or an expressway.
5. Real buildings (PLATEAU): some models stand below or around viaducts (shops under the tracks, station buildings) and some ARE decks. Measure where models and decks intersect (at least 有楽町, 秋葉原, 上野, 中目黒, 高円寺, 錦糸町, 渋谷, 蒲田) and settle it so that no track runs through a roof and no roof cuts a deck, without hiding real buildings that are visible.
6. Fallback without data: today's behaviour. Late data must not make the ground jump under the player.
7. Open points of the last stage that belong here (progress/open-issues.md, with coordinates): 15 (tracks on banks without a bridge in the map up to 3.3 m too high, humps at 秋葉原, spikes at the abutments of 駒込 and 池袋, the step in 有楽町高架下センター商店街, railway underpasses that the map has as tunnels), 16 (two streets above each other: the upper one becomes a deck, the lower one keeps its own level; the digging itself is done by struct-levels later), 10 a and c (carriageways of different height side by side; an expressway along a street that the data holds as ground), 13 (the end of a bridge with a short lead: abut).
VERIFY: drawn height against the data at 60 places (within 0.3 m) incl. 東京, 有楽町, 神田 (three levels), 秋葉原 (総武線 above 山手線), 御徒町, 上野, 両国, 錦糸町, 中目黒, 高円寺, 荻窪, 蒲田 (two levels), 品川, 日暮里, 王子, 西葛西, 渋谷 (銀座線, 首都高3号), 日本橋 (C1), 箱崎, 大橋JCT, レインボーブリッジ, 立川 (モノレール), 多摩センター, 八王子; gradients along 10 lines; every way across them still walkable (${SCR}/tv/tools/xp.sh, xpsum.py: at the last release 182 of 14,623 crossings could not be walked, 22 of them streets; now fewer); street bot at the eight areas (stalled streets at the last release: 丸の内 0, 銀座 0, 西新宿 0, 歌舞伎町 0, 渋谷 2, 世田谷 0, 八王子 0, 奥多摩 1); trains and cars sampled for 60 s; boots desktop and phone at 8 places with 0 errors; cost before and after (draw calls, triangles, heap, build steps, worker time, bytes). Pictures at eye level at 12 places, looked at critically against what you know of the place.
Return: what changed, API of the deck system, tables, what the next agents must know, known limits.`, 'struct-heights', 'Heights')

const own = await heightsP()
// both lines together, before the builders start
const heights = own + '\n\n=== TOGETHER WITH THE CELL WORKER ===\n' + await build(`${CTX}
${LATE}
${SIDE}
struct-heights (measured heights) is done:
=== HEIGHTS ===
${own}
cell-worker has worked in ${SCR}/wt/cell-worker: its state is in progress/cell-worker.md there. Its builders are finished except for one thing they cannot do yet, the merge of the roofs release, which is not published (UPDATE (b)); its release gate runs or waits for that. Do NOT wait for it: merge the branch wt-cell-worker as it stands now (struct-heights has merged it several times; take what came since), unless its last commit is younger than 10 minutes and its log says a step is half done (then look again every 4 minutes, at most 5 times). Do not merge origin/main or wt-roofs; if wt-cell-worker already contains the roofs release (git merge-base --is-ancestor origin/main wt-cell-worker after git fetch origin main, and origin/main has js/roofs.js), it comes with it and you say so.

YOUR LABEL: struct-merge.  YOUR TASK: make sure that both are together in /home/user/tokyocity on the shared branch: merge wt-cell-worker (whole branch, its release version of the query included), settle what does not fit, one query version everywhere, results of struct-heights unchanged (its tables, by its tools), start cost as cell-worker left it plus at most 10 %, boots at 6 places on phone and desktop with 0 errors, street bot at 銀座, 渋谷 and 八王子. If struct-heights has already merged the final state of wt-cell-worker, only check and return. Write the interface for new builders (meshes, collision, queries, what runs where) into .github/dev-notes/progress/struct-merge.md, short and exact. Commit, push the shared branch. Return that interface and the numbers.`, 'struct-merge', 'Heights')

// ================================================================ 3 Shapes, levels, walls side by side
phase('Build')
const built = await parallel([
  () => build(`${CTX}
${LATE}
Railways, expressways and bridges now run at their measured heights as plain slabs. Report of that stage:
=== HEIGHTS ===
${heights}

Three agents now work side by side (see PARALLEL WORK; your builders run in the cell worker, interface: progress/struct-merge.md): struct-shapes (viaducts, expressways, road and railway bridges, landmark bridges, stations above the ground), struct-levels (footbridges, pedestrian decks, stairs, underpasses, tunnels: forms and walking) and struct-walls (retaining walls, terraces, the ground beside them). You are struct-shapes.

YOUR LABEL: struct-shapes.  YOUR TASK: the structures look like the real ones, from below, from beside, from above and from afar. Somebody who knows 有楽町, 中目黒 or 日本橋 must recognise the place. New module(s) of your own (for example js/spans.js); hook: buildSpan / buildDeck in js/meshers.js.
1. RAILWAY VIADUCTS by type, following the data (width, number of tracks, piers) and what you know of the line: brick arches (1910) between 新橋, 有楽町, 東京 and 神田 with the later concrete and Shinkansen viaducts beside them; reinforced-concrete rigid frames with rows of columns (most lines); steel girder bridges with their paint over streets and rivers, with abutments of brick, stone or concrete; monorail beams on T piers (東京モノレール, 多摩モノレール), guideways (ゆりかもめ, 日暮里・舎人ライナー). Side walls, noise barriers (concrete, clear, panels), slab edges with drain pipes, undersides with beams, catenary masts and wires, walkways, signals where they belong. The space below: open, fenced, parked or closed with fronts (the shops themselves are roadmap item 7: leave a clean interface for them).
2. EXPRESSWAYS: steel box and plate girders, concrete boxes, portal frames and single columns at the real piers (never in a carriageway, on a track or in a doorway), double decks, noise barriers, parapets, lamps, joints, sign gantries only where they stand, drain pipes; the C1 over 日本橋川 on its piers in the river.
3. ROAD AND FOOT BRIDGES: girder depth, abutments, piers and parapets from the data; forms by span and age; railings that differ from bridge to bridge as in reality (by name and known design where there is one: 日本橋 with its lamps and stone arches, 聖橋, 万世橋, 常盤橋, 二重橋, 吾妻橋 red, 駒形橋, 厩橋, 蔵前橋 yellow, 両国橋, 新大橋, 清洲橋, 永代橋, 佃大橋, 勝鬨橋, レインボーブリッジ, 東京ゲートブリッジ, かつしかハープ橋, 音無橋 …): the baked shapes in their true colours; those seen from far (レインボーブリッジ from お台場) are drawn beyond the loaded cells.
4. STATIONS above the ground: platforms with edges and tactile strips, roofs on columns, screens and walls, at the true height and length, so that a train stops at a real platform; the way up belongs to roadmap 12–13 (no open holes, no stairs that lead nowhere).
5. SURFACES that hold at 2 m distance: concrete with formwork joints, stains, patches; painted steel with rivets or welds and dust; brick; stone; asphalt joints. Generated materials as in js/textures.js (atlas layers), each structure with its own colour, age and wear. Nothing that looks like the same block repeated.
6. COLLISION with piers, columns, abutments and walls at every height; the camera stays out of them; nobody can be trapped between columns and buildings.
7. SHADOWS and light below decks (darker, no light leaks), night lights where the game has them.
8. COST: merge into the existing meshes per cell; simple forms in the distance. Limits at the worst places (東京駅, 秋葉原, 日本橋, 渋谷, 箱崎, preset mid): at most 8 more draw calls and 60,000 more triangles than before your work, no main-thread step above 50 ms on the phone profile (4x throttle), start cost at 東京駅 at most 10 % up; report real numbers.
9. ROOFS OVER PLATFORMS, ONE SOURCE: where a real model holds the roof of a platform, the roofs release draws it, on posts (UPDATE (b); which stations: the survey in ${SCR}/wt/roofs, js/roofs.js and its notes). You build a roof from p.roofs of t.stations only where no model has one, and ask that through ONE function of your own, so that struct-roofs can switch it over to the real answer after the merge. Never both.
VERIFY: pictures at eye level, from below, from 60 m beside and from above at 20 places, each judged against the real place (name what differs); piers against the data (distance), none in a carriageway or on a track; ramming 30 piers and walls; passability bot; boots; cost table before and after.
Return: types and rules, tables, interfaces (ground floor below viaducts for item 7, stations for 12–13), known limits.`, 'struct-shapes', 'Build'),
  () => build(`${CTX}
${LATE}
Railways, expressways and bridges now run at their measured heights as plain slabs. Report of that stage:
=== HEIGHTS ===
${heights}

Three agents now work side by side (see PARALLEL WORK; your builders run in the cell worker, interface: progress/struct-merge.md): struct-shapes (viaducts, expressways, road and railway bridges, landmark bridges, stations above the ground), struct-levels (footbridges, pedestrian decks, stairs, underpasses, tunnels: forms and walking) and struct-walls (retaining walls, terraces, the ground beside them). You are struct-levels.

YOUR LABEL: struct-levels.  YOUR TASK: walking on several levels, everywhere the map and the data say that people walk there.
1. FOOTBRIDGES: decks at the measured height (typical values and rules in structures-data.md), stairs with real steps, landings and turns, ramps for bicycles and prams, railings, lifts as closed shafts; feet of the stairs on the pavement, never in a carriageway or a house front. The typical Tokyo form: steel box girder, painted, with the name plate of the crossing and the patrol number.
2. PEDESTRIAN DECKS (ペデストリアンデッキ) and plazas on an upper level: 上野, 立川, 八王子, 多摩センター, 北千住, 新宿サザンテラス, 汐留, 大崎, 品川港南口, 天王洲, 豊洲, 町田, 錦糸町, 蒲田 … as real surfaces with edges, railings, columns, stairs, planting where mapped, and the ground level below them walkable.
3. STAIRS in the streets and parks: steps in their real number (height difference / 15–18 cm), side walls or stringers, handrails in the middle of wide ones; 愛宕神社 出世の石段, 日暮里 夕やけだんだん, 神楽坂, 赤坂, 目黒, 湯島, 高尾山 …
4. UNDERPASSES AND TUNNELS: road underpasses with their ramps, walls, ceiling, lights and the narrow footway beside the road; passages below railways; pedestrian subways between their mapped mouths; road tunnels that can be walked or driven through; long expressway and railway tunnels get a real portal and darkness, and cars and trains vanish inside without popping. Which can be opened is told by the rule in structures-data.md. Stairs down to subway stations are closed neatly until roadmap 12–13.
5. WALKING: the player always stays on the level where the feet are; stairs are climbed smoothly (feet on the steps, no jitter, right speed), no falling through or off, no invisible walls at the joints, no level change by walking below or above something; the camera works below decks, in tunnels and on narrow stairs; the rescue of js/player.js still works. Arrivals by map: a tap on a deck or bridge puts the player there; otherwise on the ground. Pedestrians use stairs, bridges and decks; cars use underpasses and tunnels.
6. MINIMAP: ways above and below are told apart.
7. Cost as before: no more than 4 extra draw calls and 25,000 triangles at the worst place; built in the cell worker.
8. Open points of the last stage that belong here (progress/open-issues.md, with coordinates): 14 (steps at お台場 across a footway), 16 (the lower one of two streets above each other is dug: 汐留, 環七, 平和島, 新河岸, 中川, 台場 …), 17 (steps of 0.7 to 3.5 m at the ends of footbridges), 10 (ramps to underpasses that are filled up to the street beside them today: 中目黒の山手通り, 昭和通り, 多摩モノレール通り) and 10 d (narrow ways without a level of their own: 奥多摩駅).
VERIFY: all test places of ${SCR}/st/st-levels/places.json with the real player (what should be possible there is possible, up and down, both directions, walking and running, touch input too); a bot over every mapped footbridge, deck, stair, underpass and pedestrian tunnel of 110 map tiles (tools of the water stage: xpass, roam, holes): share that can be walked from end to end, list of the rest with causes; pictures at 20 places; boots; costs.
Return: what was built, tables, share that works, known limits with coordinates.`, 'struct-levels', 'Build'),
  () => build(`${CTX}
${LATE}
Railways, expressways and bridges now run at their measured heights as plain slabs. Report of that stage:
=== HEIGHTS ===
${heights}

Three agents now work side by side (see PARALLEL WORK; your builders run in the cell worker, interface: progress/struct-merge.md): struct-shapes (viaducts, expressways, road and railway bridges, landmark bridges, stations above the ground), struct-levels (footbridges, pedestrian decks, stairs, underpasses, tunnels: forms and walking) and struct-walls (retaining walls, terraces, the ground beside them). You are struct-walls.

YOUR LABEL: struct-walls.  YOUR TASK: retaining walls (擁壁). Tokyo's hills are terraces held by walls; in the game they are still smooth slopes, because the ground is levelled 8 m beside streets and blended over 8 m more on a grid of 7.75 m. Houses therefore sink into slopes or stand on foundations.
1. Use the way recommended and measured in structures-data.md (walls from the 0.5 m ground grid, from the 1 m elevation tiles near the player, or derived from streets, lots and building footprints), with its data files.
2. The ground gets real steps: level lots, a wall between lot and street or between two lots, the right height on both sides; opening and faces as js/opening.js / js/beds.js do it for tracks and water. Walls follow lot lines and building sides, have copings, corners and gaps at entrances, garages, stairs and gates.
3. Looks by place and height: 間知石 in cement (diagonal pattern), stacked concrete blocks, cast concrete with drain pipes, 大谷石, tiles, rubble in the hills, dry stone at temples, plants hanging over; every wall with its own size, colour and age.
4. Buildings (PLATEAU and generated), street furniture, trees, stairs and arrivals follow the new ground: sills at the real height; compare the distribution of the base of buildings against ground and pavement before and after at 道玄坂, 宮益坂, 神楽坂, 九段坂, 目白台, 本郷, 麻布, 田園調布, 多摩センター, 八王子.
5. Walking: walls stop the player from both sides; nobody is caught on a lot without a way out: lots that are closed in reality (houses) stay reachable only where a mapped way or an open entrance leads. The camera does not look through walls.
6. Cost: within 3 draw calls and 20,000 triangles at the worst place, built in the cell worker, bytes per km² stated.
7. Open points of the last stage that belong here (progress/open-issues.md, with coordinates): 10 a (a wall between two carriageways of different height: 多摩センター, 赤坂見附, 職安通り …), 10 e (上野 中央通り: a grass bank 2 to 3 m high before the ground floor of UENO3153), 13 (the edge of the embankment at 上野駅公園口), and the humpy ground in gaps and yards between buildings (seen behind 道玄坂 at (−6327.7, 2585.2): dunes of 1 to 2 m between two houses, where in reality there is level paving with a wall or steps).
8. Two faults of the ground from the audit that nobody owned (${SCR}/audit/for-bug-now.md, kinds J27 and J28, with places, pictures and what is known of the cause): straight bright hairlines in the dark ground of woods and hillsides (the light base surface shows between pieces of the wood surface; most woods of Tokyo), and woods that end along a dead straight edge (新宿御苑, 代々木公園: the outline of the landcover ends at the border of the map tile). Find the causes and remove them where they arise; gone when the cameras named there and 20 random cameras in woods show none.
VERIFY: walls against the 0.5 m grid of the sample sheets (position within 1 m, height within 0.3 m, share found, false ones); pictures at 14 places against the real ones; passability bot; stairs still join; boots; costs before and after.
Return: what was built, tables, known limits.`, 'struct-walls', 'Build'),
])
if (built.some(b => !b)) throw new Error('a parallel build agent did not finish — resume this workflow')
const [shapes, levels, walls] = built

// ================================================================ 5 Stations and buildings at the structures: join with the roofs release, and what it left for this stage (added 2026-12-25)
const roofs = await build(`${CTX}
${LATE}
Reports so far:
=== HEIGHTS ===
${heights}
=== SHAPES ===
${shapes}
=== LEVELS ===
${levels}
=== WALLS ===
${walls}

YOUR LABEL: struct-roofs.  You work alone in /home/user/tokyocity (the three builders are finished; nobody else changes game files now).  YOUR TASK has two parts.

PART 1, JOIN.
(1) Update /home/user/tokyocity to origin/${BR} (fast-forward) and make sure that everything of the three checkouts ${SCR}/wt/struct-shapes, struct-levels and struct-walls is in it (git log, git diff); boots at 4 places with 0 errors.
(2) Bring in the two small releases (UPDATE (b)): git fetch origin main. You need the roofs release (origin/main has js/roofs.js and .github/dev-notes/roofs.md) and the cell-worker release (origin/main has .github/dev-notes/verify-cell-worker.md; it contains the roofs release, joined to the cell worker by its gate). Both on origin/main: git merge origin/main. Only roofs published: look at the cell worker (${SCR}/wt/cell-worker/.github/dev-notes/progress/cell-worker.md, git log wt-cell-worker): when its gate has merged the roofs release (git merge-base --is-ancestor origin/main wt-cell-worker) merge the local branch wt-cell-worker; while it has not, look again every 4 minutes for at most 60 minutes and do meanwhile what needs no roofs code (reading, the lists and measurements of part 2); after that merge origin/main yourself along section 6 of progress/cell-worker.md and say so in your report. Roofs not published either after those 60 minutes: merge the local branch wt-roofs in the state its notes call ready for the gate, the same way, and say so.
(3) Settle what does not fit. This stage has changed the same functions (js/openings.js, js/plateau.js, js/cutout.js, and js/deckcut.js of struct-heights: the room for trains and cars taken out of real models that a raised way passes). After the merge: ONE query version everywhere (the higher of the two; the gate at the end raises it), node --check on all js, the tables of struct-heights unchanged (its tools), the tools of the roofs release (.github/dev-tools/roofs/ and .github/dev-tools/gates/air-sweep/ with its baseline) give what .github/dev-notes/verify-roofs.md states — better where this stage has put a track at its real height, nowhere worse —, boots at 6 places on phone and desktop with 0 errors, and the cost of opening a tile of real models as the cell worker left it. Switch the question of struct-shapes "does a real model hold the roof of this platform" over to the real answer (never two roofs over one platform, never none where there is one in reality).

PART 2, WHAT THE ROOFS RELEASE LEFT FOR THIS STAGE. Read .github/dev-notes/roofs.md completely (the rule, the constructions, the ONE function for the feet of posts, the table of the 11 kinds, "What comes next": data, code, construction and check for each kind, written by the agent who built it), ${SCR}/audit/for-roofs.md and ${SCR}/audit/for-bug-now.md (J30 only). Every way now runs at its real height and the piers of the lines stand. Finish, in this order:
1. J05, a track runs into the wall of a closed real building or through its rooms (stations on viaducts; 120 to 150 stations in the audit). Check at 葛西, 浮間舟渡, 高島平, 石神井公園, 青砥, 亀戸, 二子玉川, 京王多摩川, 自由が丘, 王子, 上野, 高尾山口, 山下 and 30 more elevated stations of the audit's list: the opening is at the height of the real deck; the rooms under the deck stand and are closed (a floor at the underside of the deck, walls down to the ground); columns of roofs and storeys stand on the platform or the deck (the function for the feet) and not on the street 8 m below; platform roofs sit on the platforms struct-shapes has built. A train rides through each without touching anything.
2. J17, parts of buildings over a street or a wide zone of tracks where no column of their own finds a place (39 cases, 5,750 m2: 石神井公園, 多摩センター, 万願寺, 舎人, 舎人公園, 西新井大師西, 東京国際クルーズターミナル …): a pier of the line (t.shapes, as struct-shapes draws it) counts as a support; where there is none, a portal across the carriageway with its columns at the kerbs.
3. J06, a track or a street runs into a block that the game invents from the map (55 to 60 stations of the audit and every station outside the real models: 中野 platform, 亀有 deck, 八幡山, 五反野, 小菅, 神田, and 久我山 with plateau=0): the part of the footprint over the railway zone becomes a storey on columns over the tracks, or over the deck for an elevated line with rooms under it; the rest stays on the ground; sheds become shelters. If the rule alone is not enough, a small list of footprints from the OpenStreetMap extract (building=train_station, building=roof, layer) as a data file under data/ (format, source and credit in the notes).
4. J24, a public street runs into a closed real building (48 places: 新富町, 大森海岸, 汐留, 葛西臨海公園, 羽田 第3 …): with the heights of the streets (t.ways kinds 1, 2, 6) a street above the roof or below the floor needs no opening; one that runs through at ground level is opened whatever its share.
5. J26, generated buildings that hang low over the ground beside a viaduct (梅屋敷, 片倉): their base from the real height of the deck.
6. J30, a real building ends in the air above a railway cutting (日暮里 13118:3#261, 川井): the cause is found (the function that answers the ground under a model reads the lattice of the cell and not the ground that knows the cut beds of the tracks).
7. What is left of J01 after the release (verify-roofs.md and the table in roofs.md name it: small shelters at tram stops whose posts stand beside them, roofs with posts under a part of their length only), where the data of this stage (platforms of t.stations, heights) settles it.
Not yours: J15 (covered shopping streets: roadmap item 8) and J31 (buildings pulled down: item 6). Write both, with what roofs.md says about their data and code, into .github/dev-notes/progress/open-issues.md.
THE RULES OF THE ROOFS RELEASE STAY: one source per piece; never a roof without what carries it; never a column in a carriageway, on a track or in a doorway; what is not known stays as it is; nothing that is visible and real is hidden. Cost: within +3 % triangles and +2 draw calls at a station, no new step above 8 ms on the main thread (the survey runs in the helper worker).
VERIFY: the air sweep (438 places) before and after, by kind: nothing hangs in the air that did not before; "track into real", "into gen", "street into real", "plate: part of a real model", "plate: generated building" as low as the data allows, with the list of what is left and why; pictures at eye level at 40 stations (20 on viaducts, 10 at ground level with generated buildings, 10 of the audit's worst), each judged against the real station; a train through 20 of them; walking under 10 opened buildings; boots at 6 places; costs at five stations.
Return: what was merged and how, what was built, tables by kind (before, after), files touched, what the next agent must know, known limits with coordinates.`, 'struct-roofs', 'Build')

// ================================================================ 6 Dependents
phase('Dependents')
const deps = await build(`${CTX}
${LATE}
Reports so far:
=== HEIGHTS ===
${heights}
=== SHAPES ===
${shapes}
=== LEVELS ===
${levels}
=== WALLS ===
${walls}
=== STATIONS AND BUILDINGS AT THE STRUCTURES (struct-roofs: join with the roofs release and the cell-worker release, and what they left) ===
${roofs}

YOUR LABEL: struct-dependents.  YOUR TASK: struct-roofs has brought the three lines of work and the two small releases together in /home/user/tokyocity and has worked there after them. First make sure that the checkout is at origin/${BR}, that everything of the three checkouts under ${SCR}/wt is in it (git log, git diff) and that origin/main is contained (git fetch origin main; git merge-base --is-ancestor origin/main HEAD; if a small release was published since, merge it and repeat the checks struct-roofs names for that), remove what is doubled, and check the joints between the parts (stairs at walls, footbridges below viaducts, station platforms on decks, walls at abutments, underpasses below tracks). Then everything else that must fit the new structures; go through the game as a player would.
- TRAINS: on viaducts and through elevated stations at the right height, stopping at the platforms; the ride scene (js/trainride.js) shows the city from the real height of the line, passes over streets and rivers and into tunnels where the line does; boarding from the street below a viaduct station still works.
- CARS: expressway traffic with ramps, underpasses, tunnels; no car on a pedestrian deck; signals and stop lines where streets pass below a viaduct; no lamp, tree, pole, wire, vending machine or sign inside a pier, stair, deck or wall; wires do not cross viaducts.
- PEOPLE on stairs, bridges, decks and in passages, in the right numbers; they do not walk through piers and walls (open-issues.md 15).
- ARRIVALS (list, map, train, saved places) at stations below viaducts and beside decks: on the right level, free, with room for the camera. Old saves whose place is now inside a structure are put beside it.
- MINIMAP and the full map: levels readable, the player marker right.
- SOUND, light at night, shadows below decks if the game has them.
- README: sections on the structures, limits, sources; ロードマップ item 5 stays ◐ until the release gate.
VERIFY: a walk of 1.5 km each at 東京駅→有楽町→新橋, 秋葉原→上野, 中目黒, 渋谷, 新宿 (大ガード, 南口, サザンテラス), 日本橋→箱崎, 立川, 多摩センター, お台場 with pictures every 150 m, looked at one by one: list and fix what is wrong, whichever part it belongs to; four train rides; boots at 10 places; costs against the state before this stage.
Return: findings and fixes, tables, known limits.`, 'struct-dependents', 'Dependents')

// ================================================================ Review (one round, by the owner's decision)
const FIND = { type: 'object', properties: { findings: { type: 'array', items: { type: 'object', properties: { title: { type: 'string' }, severity: { type: 'string', enum: ['critical', 'major', 'minor'] }, area: { type: 'string', enum: ['shapes', 'levels', 'walls', 'stations', 'other'] }, evidence: { type: 'string' }, suggestion: { type: 'string' } }, required: ['title', 'severity', 'area', 'evidence'] } }, checked_ok: { type: 'array', items: { type: 'string' } } }, required: ['findings'] }
const BUILT = `=== HEIGHTS ===
${heights}
=== SHAPES ===
${shapes}
=== LEVELS ===
${levels}
=== WALLS ===
${walls}
=== STATIONS AND BUILDINGS AT THE STRUCTURES ===
${roofs}
=== DEPENDENTS ===
${deps}`
const LENSES = [
  ['fidelity', `Does it match the REAL Tokyo? Take the independent truth of ${SCR}/st (laser scan, bridge models, 0.5 m ground grid, raw OpenStreetMap) and your knowledge of the places. Check numerically: heights of 60 viaduct, bridge, footbridge and deck places, widths, piers, walls; then with pictures at eye level, from below and from above at 30 places: 東京駅〜有楽町〜新橋 (煉瓦アーチ), 神田, 秋葉原, 御茶ノ水 (聖橋, 松住町架道橋), 上野 (デッキ, パンダ橋), 両国, 錦糸町, 日本橋 and 江戸橋 (C1), 箱崎, 渋谷 (銀座線, 3号線, 歩道橋), 新宿 (大ガード, 甲州街道, サザンテラス), 中目黒, 目黒川 (大橋JCT), 高円寺, 蒲田, 品川, お台場 (ゆりかもめ, レインボーブリッジ), 勝鬨橋, 永代橋, 清洲橋, 隅田川 bridges, 王子, 赤羽, 立川, 多摩センター, 八王子, 愛宕神社, 日暮里, 目白台, 神楽坂, 田園調布. Look for wrong forms, colours and heights, floating or cut structures, holes, light leaks, flicker, repeated or stand-in looking parts where real data exists.`],
  ['walk', `Walking and motion on several levels. With keyboard and real CDP touch events (iPhone 13 emulation): up and down 40 stairs, footbridges, decks, underpasses and tunnels in both directions, walking and running; below viaducts between columns; along retaining walls; ram piers, walls, railings; try to fall off, to get below the ground, onto tracks or an expressway, to be trapped; the camera below decks, in tunnels, on stairs, between columns; cars, people and trains on and below every kind of structure (height, pitch, no mid-air, no popping); arrivals by list, map and train at 15 places with structures. Street-passability bot (tools under ${SCR}/gate/tools, ${SCR}/tb/tools/pass_all.sh) at 丸の内, 銀座, 西新宿, 歌舞伎町, 渋谷, 世田谷, 八王子, 奥多摩 against the last release. Report every place where the player gets stuck, jitters, floats, sinks or the camera misbehaves, with coordinates and a picture.`],
  ['perf', `Performance, memory and data on phones. Per preset (low/mid/high; iPhone emulation and desktop): draw calls, triangles, geometries, textures, JS heap at 東京駅, 有楽町, 秋葉原, 日本橋, 渋谷, 新宿, 中目黒, 立川, 世田谷, 奥多摩 against the state before this stage (git worktree of origin/main in a scratch folder); longest main-thread steps while streaming at 4x CPU throttle; tile-worker time; bytes per place and per km by host incl. the new files; leaks over a long session (1 km walk + 10 travels + 2 train rides); 1.5 Mbit/s network. Read the new code for dispose paths, unbounded caches, allocations per frame and accidental O(n²).`],
  ['robust', `Correctness and robustness. Read the new and changed code closely (git diff origin/main -- js data index.html css) and hunt for bugs. Then test: every new data file missing, truncated, slow, arriving late, from an older version; elevation, map and PLATEAU hosts down, slow, recovering; quality change at runtime; data saver; travel back and forth between far places; old saves; tile and cell borders through viaducts, bridges, decks, tunnels, walls; places without any structure data; the 2D map picker; cache-busting query consistent everywhere; licences and attribution of every new source with the wording it asks for; no TODO/placeholder text; README true; number and size of the deployed files.`],
]
phase('Review')
const reviews1 = await parallel(LENSES.map(([k, p]) => () => agent(`${CTX}
${LATE}
Roadmap item 5 (structures) was just built. Reports of the implementing agents:
${BUILT}

YOUR LABEL: review-${k}.  You are an INDEPENDENT REVIEWER. Do NOT edit repo files and do not commit (keep your hand-over log at ${SCR}/progress/c-review-${k}.md instead of the repo, and check there first whether an earlier run of you was interrupted). Do not trust the reports: reproduce. Your lens — ${p}
If ${SCR}/audit/REPORT.md exists (the audit of errors of shape, see SHAPE AUDIT AND ROOFS), every kind of error in it that touches your lens and is still there counts as a finding of yours (say which are gone). Report only real, reproduced problems with evidence (numbers, coordinates, screenshot paths, file:line), ranked critical / major / minor, each with a concrete suggestion and its area: shapes (heights and looks of viaducts, expressways, bridges, stations), levels (footbridges, decks, stairs, underpasses, tunnels, walking and camera), walls (retaining walls, ground), stations (roofs on posts, station buildings and other real or generated buildings over or beside tracks and streets, what is opened in real models), other (loading, cost, data files, trains, cars, people, texts). Also list briefly what you checked and found fine (checked_ok).`, { label: 'review:' + k, phase: 'Review', schema: FIND, model: 'opus' })))
// a reviewer that died must not be dropped silently: stop here, the finished ones stay cached for the resume
if (reviews1.some(r => !r)) throw new Error('a reviewer did not finish — resume this workflow')
const findings1 = reviews1.flatMap(r => r.findings)
log(findings1.length + ' review findings')

phase('Fix')
const AREAS = [['shapes', 'heights and looks of viaducts, expressways, bridges, platforms'], ['levels', 'footbridges, decks, stairs, underpasses, tunnels, walking, camera'], ['walls', 'retaining walls and the ground'], ['stations', 'roofs on posts, station buildings and other real or generated buildings over or beside tracks and streets, what is opened in real models'], ['other', 'loading, cost, data files, trains, cars, people, map, texts']]
const known = f => ['shapes', 'levels', 'walls', 'stations'].includes(f.area) ? f.area : 'other'
const work = AREAS.map(([k, d]) => [k, d, findings1.filter(f => known(f) === k)]).filter(([, , f]) => f.length)
// at most three fixers at a time: the machine has four cores. The first three start together; the others start as
// soon as two of the first three are done, so they do not wait for the slowest one
const fixer = ([k, d, list]) => build(`${CTX}
${LATE}
Roadmap item 5 (structures) was built; reports:
${BUILT}

Independent reviewers found ${findings1.length} problems. ${work.length} fixers work on them, one per area, at most three at a time, the others after them (see PARALLEL WORK; your checkout is ${SCR}/wt/struct-fix-${k}; fixers before you may have pushed to the shared branch: start from it). All findings (area | severity | title): ${JSON.stringify(findings1.map(f => known(f) + ' | ' + f.severity + ' | ' + f.title))}
YOURS (${d}):
${JSON.stringify(list, null, 1)}

YOUR LABEL: struct-fix-${k}.  YOUR TASK: fix every critical and major finding of yours and every minor one that takes less than about 20 minutes, at the root cause (no hiding, no special-casing a test location); aim to be done within about three hours. Re-test each fix with evidence and make sure the fixes do not undo each other. If a finding is wrong, show why. You may touch any game file, with small edits where it belongs to another area. Return in the report: finding → fixed (how, evidence) / not a bug (why) / deferred (why; entry in progress/open-issues.md), files changed, anything new you noticed.`, 'struct-fix-' + k, 'Fix')
let done1 = 0, open2 = () => {}
const gate = new Promise(res => { open2 = res })
const tick = () => { if (++done1 >= 2) open2() }
const first = parallel(work.slice(0, 3).map(w => () => fixer(w).then(r => { tick(); return r }, e => { tick(); throw e })))
let rest = []
if (work.length > 3) {
  await gate
  for (let i = 0; i < 50; i++) await null
  rest = await parallel(work.slice(3).map(w => () => fixer(w)))
}
const fixes = [...await first, ...rest]
if (fixes.some(r => !r)) throw new Error('a fixer did not finish — resume this workflow')
const fix1 = work.map(([k], i) => '=== FIX ' + k + ' ===\n' + fixes[i]).join('\n\n')

phase('Verify')
const verify = await build(`${CTX}
${LATE}
Roadmap item 5 is implemented; one independent review round and its fixes are done (by the owner's decision there is no second review round, so this gate is the last check). You work alone in /home/user/tokyocity; bring it up to origin/${BR} first, make sure that everything of the fixers' checkouts under ${SCR}/wt is contained, and that the published state is contained (git fetch origin main; git merge-base --is-ancestor origin/main HEAD: the two small releases of UPDATE (b); if one was published after the last merge, merge it before anything else; if one is still not published, say so at the top of your report, because then this release brings it along). Reports of the fixers:
${fix1}
All review findings (severity: title): ${JSON.stringify(findings1.map(f => f.severity + ': ' + f.title))}

YOUR LABEL: struct-verify.  YOUR TASK — release gate. Be skeptical; do not trust the reports.
1. Bump the cache-busting query to the next number after the published one (git show origin/main:index.html) everywhere consistently (index.html script + css, every relative import in js/, dynamic imports, Worker URLs, importScripts, lazily injected script/css tags, data fetches that carry it) and prove no mixed versions remain.
2. Re-check on the final code EVERY critical and major finding above, and a sample of the minor ones; look for regressions the fixes may have introduced.
3. Full regression: node --check all js; boot desktop + iPhone emulation at low/mid/high with 0 console/page errors at 東京駅, 渋谷, 秋葉原, 日本橋, 世田谷, 立川, 奥多摩; keyboard and CDP-touch walking incl. stairs, footbridges, decks, underpasses; collision (10 buildings, 10 piers, 10 retaining walls, water); street bot at 丸の内, 銀座, 西新宿, 歌舞伎町, 渋谷, 世田谷, 八王子, 奥多摩 (stalled streets at most 0, 0, 0, 0, 2, 0, 0, 1; count them yourself); fast travel by list and by map (8 varied points incl. a deck and refused ones); train ride surface + subway + elevated through the 乗車 UI; save/restore incl. an old-format save; failures of every host and of the new data files; memory steady over 8 travels and 10 map open/close cycles; load numbers per preset at 東京駅, 渋谷, 秋葉原, 世田谷, 奥多摩; heights at 20 known structures; the air sweep of .github/dev-tools/gates/air-sweep/ (438 places) against its baseline, by kind: nothing hangs in the air that did not before, and no track or street runs into a closed building where the reports say it is settled; attribution line, 出典 menu, help text; README accuracy (ロードマップ item 5 to ☑ only if this gate passes).
4. Fix defects you find (small and medium); report anything larger precisely.
5. Final screenshots (iPhone viewport, mid) into ${SCR}/shots/final-c/: 有楽町 高架下, 秋葉原, 日本橋と首都高, 渋谷 歩道橋, 新宿 大ガード, 中目黒, 立川 デッキ, 愛宕神社の石段, 勝鬨橋, レインボーブリッジ from お台場, a retaining wall at 目白台, an underpass — list the paths.
Return a clear PASS/FAIL report: what you verified with numbers, what you changed, remaining known issues (honest), the commit id you pushed to the work branch, and anything that must not be shipped.`, 'struct-verify', 'Verify')
return { heights, shapes, levels, walls, roofs, deps, findings: findings1.length, fix1, verify }
