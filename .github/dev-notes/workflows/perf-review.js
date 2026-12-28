export const meta = {
  name: 'item5-perf-review',
  description: 'One independent review of the performance fix round (246ce21..99ce5d6): five readers by area look for changed behaviour that fresh-build checksums cannot show; a sceptic per area then tries to refute each finding',
  phases: [
    { title: 'Review', detail: 'five readers, one area each, reading only', model: 'opus' },
    { title: 'Verify', detail: 'one sceptic per area tries to refute the findings', model: 'opus' },
  ],
}

const S = '/tmp/claude-0/s/543019230490/scratchpad'
const REPO = '/home/user/tokyocity'

const COMMON = `
You are one of five independent reviewers of a finished round of performance work on "Tokyo Walk", a static no-build browser game (three.js, ES modules in js/, Web Workers) that lets the player walk through real Tokyo. The owner has given the explicit go-ahead for the roadmap work this belongs to; your task is a READ-ONLY review, so the "wait for a start signal" rule of CLAUDE.md is satisfied and you change nothing.

WHERE
- Repository: ${REPO} (HEAD 99ce5d6 = the merged result of the round). Do NOT edit, commit, stash, checkout or otherwise change anything in it.
- Base of the round: commit 246ce21 (the verified release of roadmap item 5, live on the public site). See your files with: git -C ${REPO} diff 246ce21 HEAD -- <file>   and the old text with: git -C ${REPO} show 246ce21:<file>
- What the four fixers changed and how they checked it: ${REPO}/.github/dev-notes/progress/perf-start.md, perf-cells.md, perf-tiles.md, perf-memory.md (read the one(s) for your area first), and their coordination notes ${S}/perffix/COORD.md.
- World frame: metres, +x east, -z north, y up, origin Tokyo Station; a z14 map tile = 8 x 8 cells of about 248 m; Tokyo reaches from about x = -75 km (奥多摩) to +20 km and z = -25 km to +25 km. View radius 280 / 380 / 520 m by quality (低 / 中 / 高).

THE PROMISE OF THE ROUND (what you test the code against)
Nothing the player sees or touches may differ from 246ce21: same geometry, same collisions, same places to stand, same behaviour of cars, trains and walkers, same pictures; only speed and memory may change. The arrival gate keeps its promise: a player is let go only when the cell under them and its neighbours stand, so nobody arrives in a void. The game must never stay blank when map data is late or fails (it retries).

WHAT IS ALREADY PROVEN (do not spend time re-proving it)
- Cells built fresh in node at 11 places (189 cells) have the same checksums as 246ce21 (the mesh part differs only in the order of triangles, shown equal by .github/dev-tools/perf/meshsame.mjs); 31 tile-worker messages at those places are equal; 1.14 million wall/deck/fence/column queries each at 東京駅 and 渋谷 give equal answers on a standing world; pictures at a handful of places are equal within 0.1 % of pixels; one-minute walks at 東京駅 and 渋谷 give equal camera and route sums.

WHAT YOU LOOK FOR
Changed behaviour that those checks do NOT exercise. They build every cell fresh, once, in one fixed order, at 11 places near the centre, with all data present. They say little about: caches that outlive what they were made from (cells unloaded and built again, data that arrives late, a quality setting changed while playing, a far journey); results that depend on the ORDER in which cells or tiles are built (the round changed that order: the cells of the arrival gate now come first); buffers that are reused or released while something still reads them; shortcuts ("only what is near gets the exact test") whose "near" is smaller than the true reach for some input shape that the 11 places do not contain (very long straight pieces of a way, things exactly on a cell or tile border, coordinates far from the origin or negative, empty lists); timing (two arrivals in a row, travel during the start, a worker ended while a request is under way, timers); error paths (a file late, failing once, never there).
A finding is a CONCRETE way in which the new code gives another result, an error, a hang or a visible difference where 246ce21 did not: name the input or state, follow the new code and the old code through it, and say what differs. Style, naming, speed ideas and "could be cleaner" are not findings. Behaviour that 246ce21 already had is not a finding (say so under clean if you looked at it). If you only suspect something, report it with a low confidence and say exactly what would settle it.

MACHINE RULES (a timing measurement is running on this machine for the next two hours)
- Reading only: git, grep, sed, cat, the Read tool. No browser, no node, no python computation, no network. You may write scratch notes under ${S}/perffix/review/ only.
- Keep every tool call under 4 minutes and cut long output (| cut -c1-300 | head -80).

YOUR ANSWER
Structured: findings (possibly empty; each with a short id like "A1", file, line in HEAD, title, what the old code did and what the new code does, the concrete scenario, severity "breaks" (error, hang, wrong collision, missing geometry) / "visible" (another picture or behaviour) / "minor", confidence 0-1, and how to prove it with a small node run or in the browser), answers to the numbered questions of your area, and clean: one line per thing you examined and found unchanged in behaviour (so that the next reader knows what was covered). Be exhaustive within your area; do not stop at the first finding.
`

const AREAS = [
  {
    key: 'A', label: 'review:start',
    files: 'js/main.js, js/ui.js, js/early.js, js/step.js, js/programs.js, js/onward.js, js/leads.js, js/stairfeet.js, index.html, js/celllink.js, js/tileworker.js (the page side: who asks for tiles, the life of the two tile workers), js/plateau.js, js/deckcut.js, js/player.js, js/props.js',
    focus: `
YOUR AREA: the start, arrivals and scheduling on the page.
Numbered questions (answer each from the code, with file:line):
1. During the round another fixer saw that right after the start at 東京駅 the walker looked another way than in 246ce21 (the arrow on the small map pointed north-west instead of west); the author of the start changes later wrote "arrow and place at 東京駅 are those of 246ce21". Is the walker's first heading, the camera's first direction and the place where they first stand now decided exactly as in 246ce21, at the first start, at an arrival by the travel list, by a tap on the map, by train, and at the restore of a saved place? If anything in it now depends on timing (which cell or model happens to be ready first), say where.
2. The start report says that at 渋谷 "the start point is 11 m farther east" than in the version before item 5 and that one more building tile is fetched for it. Find how the first standing place is chosen now (ui.placePlayerNear and whatever it calls, now "on the step clock") and compare with 246ce21: can the chosen place differ from 246ce21 for the same address? Is it deterministic?
3. js/plateau.js: the arrival used to wait for nearly every building model on screen; now whenSettled waits for models within 80 m, walls within 130 m, and models within 250 m for at most 2 s more. State the old and the new rule exactly. In which situations can the player now SEE something change after the screen has opened (a model appearing, generated houses replaced by models, the ground being replaced, a wall opening) that 246ce21 hid behind the dark screen? Is there still an upper bound when model files are late or fail (no hang)? Also the new slices (_seat, _refreshCell, _plain, _shift, G.workT in main.js): can a slice run on a cell or tile that was removed or rebuilt meanwhile, can two runs overlap, can a slice be starved so that the ground under the player is never replaced?
4. The page now asks for the first map tile itself, and a second tile worker lives only while more than one tile is waited for. What happens when that first request fails, is slow (25 s), or the player travels elsewhere before it returns; when a tile arrives twice; when the second worker is ended while it works on a tile or holds a request; when the first worker fails to start? Is the "never blank, retry" behaviour of 246ce21 kept on every one of these paths?
5. The 40 ms pieces (js/step.js spread, programs.js prepared, traffic.js resetSteps, props.js) run "while the screen is dark". Can the player be let go, or a second arrival begin, before all pieces of the first have run? What does each consumer do then (half set-up traffic or props, errors)? Are the pieces also used where the screen is not dark?
6. index.html modulepreload hints and js/onward.js: does every hinted address exist and equal, character for character, the address the importing module uses (a mismatch downloads the file twice)? Is anything that 246ce21 loaded at the start now loaded late, and what happens when that late import fails (offline, 503)?
Beyond the questions: read every changed line of your files.`,
  },
  {
    key: 'B', label: 'review:cell-caches',
    files: 'js/cellbuilder.js, js/cellworker.js, js/meshwriter.js, js/cellwalls.js, js/wallground.js, js/walldata.js, js/wallsquares.js, js/water.js, js/terrain.js, js/drape.js, js/lattice.js, js/grid.js, js/textures.js',
    focus: `
YOUR AREA: caches, reused memory and keys in the cell worker (and the helper worker's textures).
Numbered questions:
1. ORDER: is the result of building a cell independent of which cells of the same tile and of neighbour tiles were built before it and of what the caches hold? Look at everything "remembered" or "taken over" (wall marks of the neighbour cells in cellwalls.js / wallground.js, wall pieces per square in walldata.js, Hydro.cook and forget() in water.js, nearby decks, lattice coordinates in drape.js, latitude in terrain.js). The checksums were made in one fixed order; in the browser the nine cells of the arrival gate now come first and cells come and go while walking.
2. LATE DATA: structure files (data/struct/…) and elevation tiles can arrive after the first cells of a tile were built, or fail once and come at a retry. Can any cache keep a result that was worked out without them (water levels, wall marks, heights), so that later cells or rebuilt cells differ from a fresh build? Compare with what 246ce21 did in the same case.
3. js/meshwriter.js now reuses writer buffers in workers, and cell arrays are sent to the page as transferables. Can a buffer be reused while an earlier cell's arrays still look at the same memory (subarray views instead of copies), or after it was transferred (detached)? What happens when a cell is larger than every earlier one?
4. js/cellbuilder.js rest(), called by js/cellworker.js after 2.5 s without work: list what it gives back. What happens when a request arrives while or right after it runs; when a standing cell is asked again (quality changed, cell left and entered again); when a neighbour's kept data ("a standing cell keeps only the heights of its surface") is needed by a later cell? Timers in the worker: can several be pending, can one fire in the middle of a multi-step build?
5. js/grid.js sq(u, v) small whole-number keys: the exact range in which two different squares get different keys, for negative and for far coordinates (x to -75 km, z to ±25 km, and beyond for the sea), and every caller's unit (metres? cells? 8 m squares?). Is there any caller whose key can collide or lose precision where the old key could not?
Beyond the questions: read every changed line of your files.`,
  },
  {
    key: 'C', label: 'review:near-tests',
    files: 'js/streets.js, js/beds.js, js/opening.js, js/railhouses.js, js/stairs.js, js/terraces.js, js/housetops.js, js/skirts.js, js/lowways.js, js/cellmesh.js (function raise and the loops; byQuarters belongs to another reviewer but read it if you need it)',
    focus: `
YOUR AREA: the shortcuts in the cell builder: "only what is near gets the exact test", hot loops moved out of generators into plain functions, fewer throw-away objects.
For EVERY such shortcut in your files do this and report it (as a finding if it can fail, under clean with the reason if it cannot):
- what the exact test is and what its true reach is (include widths, clearances, heights, slopes, the length of a piece between two points of a way);
- what the cheap pre-test is (a box? a distance between points? a grid of squares?) and its margin;
- an input for which the exact test says yes but the pre-test says no, or the proof that none exists. Think of: a long straight piece whose end points are both far while its middle is near; closed ways; ways that leave and enter the cell again; pieces exactly on the cell border or on the border of the pre-test's squares; negative coordinates and rounding (floor against truncation); empty lists and a single point; bridges and tunnels on several levels above each other; very wide things (station halls, decks) whose centre line is far.
- For loops moved out of generators: the steps used to give way after a time budget; is the order of work, and every value carried from one step to the next, the same? Is anything now skipped when the loop is left early or entered again?
- For removed throw-away objects (typed arrays, sorting changed to a merge sort, lists replaced by running values): is the order of equal elements the same as before (stable against unstable sort, ties), are sizes enough for the largest cell, is any number now stored with less precision (Float32 against a plain number)?
Also say for each changed function whether its result can now depend on the order in which cells are built.`,
  },
  {
    key: 'D', label: 'review:page-memory',
    files: 'js/meshers.js, js/cellmesh.js (byQuarters and what buildCellMeshes sends), js/wallfaces.js (byQuads, ballOf), js/structures.js, js/skyline.js, js/world.js, js/traffic.js',
    focus: `
YOUR AREA: memory and drawing on the page, the look-up squares of the world, traffic.
Numbered questions:
1. js/meshers.js letGo releases the arrays of a cell's attributes (and of some indices) once they are on the GPU. Find EVERY reader of cell geometry after that moment in the whole of js/ (grep for .array, getAttribute, attributes.position, .index, needsUpdate, computeBounding, Raycaster, raycast, intersectObject, toNonIndexed, mergeGeometries, clone(), applyHiddenBuildings, deckcut, _refreshCell, disposeCellMeshes, anything that edits or re-uploads a cell mesh, shadow or picking code, the map view). For each: is the array it reads one that letGo emptied? What happens (three.js r160: an upload of an empty array, count against length)? Note that a lost graphics context is not restored in place by this game (it shows a reload message), so that case is not a finding.
2. piece() draws parts of a mesh as meshes of their own that share the arrays. For each kind of piece: is its bounding sphere right for culling (ballOf, a.sphere), does a piece that is out of view still cast its shadow into the view when the whole mesh did, do render order, materials (also materials swapped later: night, quality, updateMaterials), visibility switches (real buildings on/off, hidden buildings, the map view) and removal (userData.pieces, disposeCellMeshes: leaks, double dispose, pieces left in the scene after the cell is gone) follow the parent as before?
3. js/structures.js _details hides parts "wholly beyond the fog" unless they are more than 28 m above ground; _quads draws near details by squares; _roofs keeps no copy of the index. Where does the fog distance come from, and is the hidden state brought up to date when the player walks, travels far, changes the quality or the time of day changes the fog? Can a hidden part have been visible in 246ce21 as a shape against the sky, the skyline or water (fog colours a far thing but it still covers what is behind it)? On which side of every limit does equality fall?
4. js/skyline.js: a ring of 36 parts, only "the directions in view" are drawn. From which camera values is that decided? Check a wide window (PC, landscape phone), a tall one, looking steeply up or down, the camera turned fast (is a part missing for a frame?), the first frame after an arrival, and any second camera or mirror (map view, reflections, shadow pass).
5. js/world.js: the 8 m squares for decks, fences, columns and walls (Squares, Look, Around), "remembered neighbours and last answer", anyBar and the counter _bars ("whoever changes cell.columns must count up world._bars"). Find every place that adds, removes or changes what these squares index (cells taken, cells dropped, deck openings cut later by js/deckcut.js, late structure data, rebuilt cells) and check that the squares and the remembered answers are brought up to date on each. Can a remembered "last answer" be given for another position, another height or after the data changed? Negative coordinates and rounding, things longer than one square, things on a square's border, far coordinates.
6. js/traffic.js: _narrow (cars look for piers only where one stands near their way) and the ground under waiting cars and standing walkers being "rechecked only now and then". What is "near", what is "now and then"? Can a car now pass through a pier or a wall, or a car or walker hang in the air or sink for a visible time after the ground under it is replaced (js/plateau.js replaces ground after arrival), after a cell is rebuilt, or on a slope, deck or stair?
Beyond the questions: read every changed line of your files.`,
  },
  {
    key: 'E', label: 'review:tile-worker',
    files: 'js/tileworker.js (the worker side), js/wallfit.js, js/structlevels.js, js/waysplit.js, js/structdata.js, and the tile-related parts of js/celllink.js and js/cellbuilder.js',
    focus: `
YOUR AREA: the tile worker.
Numbered questions:
1. "Per-tile work only for asked cells": what is now worked out only for the cells that were asked for? When the player later walks into the other cells of the same tile, is the missing part worked out then, from the same inputs, giving exactly what the old all-at-once code gave (also along the borders between a part done earlier and a part done later)? Is any state left half done when a tile is dropped and asked again?
2. Structure data is now unpacked and the search grid of the ways built "while the map tile is on its way", stopping "as soon as a map tile is waiting". Follow an interruption at every point: is the state afterwards complete and equal to the uninterrupted one? What if the structure file comes after the map tile, fails once, never comes, or comes while the tile is being worked out; what is sent then, is it sent again or patched later, and does the receiver (cell worker, its caches) end with the same data as with files on time? Compare with 246ce21.
3. Two tile workers at times, each with its own unpacked data and caches: can a tile's message depend on which worker made it or on what that worker did before? What happens to requests held by the second worker when it is ended?
4. The worker's script files are now fetched in parallel: is the order in which they are evaluated still fixed, and what happens when one of them fails to load (246ce21: importScripts threw as a whole)?
5. js/wallfit.js, js/structlevels.js, js/waysplit.js were rewritten for speed with equal messages at 11 places. Read the old and new text side by side and look for inputs outside those places where they differ: ties in sorting and "first one wins" rules, typed arrays that round (Float32, Int16, Int32 overflow with far coordinates in centimetres or millimetres), search grids whose reach is smaller than the exact test's (a wall or way piece longer than a grid square, pieces on a border), early exits, values that were recomputed and are now carried along, empty tiles (sea, mountains with no ways), tiles on the edge of the data.
Beyond the questions: read every changed line of your files.`,
  },
]

const FINDINGS = {
  type: 'object',
  properties: {
    findings: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          id: { type: 'string' },
          file: { type: 'string' },
          line: { type: 'integer' },
          title: { type: 'string' },
          old_behaviour: { type: 'string' },
          new_behaviour: { type: 'string' },
          scenario: { type: 'string' },
          severity: { type: 'string', enum: ['breaks', 'visible', 'minor'] },
          confidence: { type: 'number' },
          how_to_prove: { type: 'string' },
        },
        required: ['id', 'file', 'title', 'old_behaviour', 'new_behaviour', 'scenario', 'severity', 'confidence', 'how_to_prove'],
      },
    },
    answers: { type: 'array', items: { type: 'object', properties: { question: { type: 'string' }, answer: { type: 'string' } }, required: ['question', 'answer'] } },
    clean: { type: 'array', items: { type: 'string' } },
    not_read: { type: 'string' },
  },
  required: ['findings', 'answers', 'clean'],
}

const VERDICTS = {
  type: 'object',
  properties: {
    verdicts: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          id: { type: 'string' },
          verdict: { type: 'string', enum: ['confirmed', 'refuted', 'unclear'] },
          reason: { type: 'string' },
          evidence: { type: 'string' },
          was_in_246ce21: { type: 'boolean' },
          fix_hint: { type: 'string' },
          browser_check_needed: { type: 'string' },
        },
        required: ['id', 'verdict', 'reason', 'evidence'],
      },
    },
    doubted_answers: { type: 'array', items: { type: 'object', properties: { question: { type: 'string' }, problem: { type: 'string' } }, required: ['question', 'problem'] } },
  },
  required: ['verdicts'],
}

const results = await pipeline(
  AREAS,
  (a) => agent(`${COMMON}\nYOUR FILES: ${a.files}\n${a.focus}`, { label: a.label, phase: 'Review', schema: FINDINGS, model: 'opus' }),
  (rev, a) => {
    if (!rev) return { area: a.key, review: null, verdicts: null }
    const doubtful = (rev.answers || []).length
    if (!rev.findings.length && !doubtful) return { area: a.key, review: rev, verdicts: [] }
    return agent(`
You are the sceptic for one area of an independent review of performance work on "Tokyo Walk", a static browser game (three.js, ES modules in js/, Web Workers). The owner has given the explicit go-ahead for this work; your task changes nothing in the repository, so the "wait for a start signal" rule of CLAUDE.md is satisfied.

Repository: ${REPO} (HEAD 99ce5d6 = result of the round; base 246ce21 = the verified release before it). Read with git -C ${REPO} diff 246ce21 HEAD -- <file> and git -C ${REPO} show 246ce21:<file>. Do NOT edit, commit, stash or checkout anything there. The fixers' logs: ${REPO}/.github/dev-notes/progress/perf-start.md, perf-cells.md, perf-tiles.md, perf-memory.md; their notes: ${S}/perffix/COORD.md.

The promise of the round: nothing the player sees or touches differs from 246ce21 (geometry, collisions, standing places, behaviour of cars, trains, walkers, pictures); only speed and memory change; the arrival gate still lets a player go only when the cell under them and its neighbours stand; the game never stays blank when data is late or fails.

A reviewer of the area "${a.label}" (files: ${a.files}) reported the findings and answers below. TRY TO REFUTE EVERY FINDING: follow the new and the old code through the reviewer's scenario yourself, line by line; look for the guard, the caller or the invariant that makes the scenario impossible; check whether 246ce21 behaved the same (then it is no regression of this round: say was_in_246ce21 = true). Give "confirmed" only when you have followed the path yourself and it does differ; "refuted" when you can point to the code that prevents it; "unclear" when only a run can decide, and then say exactly which run (browser_check_needed, or a node check you could not make within the rules). For a confirmed finding add a fix_hint: the smallest change that restores the old behaviour while keeping the speed-up where possible. Also read the reviewer's answers to the numbered questions and list under doubted_answers those you find wrong or unproven, with the reason. Missing a verdict for a finding counts as unverified, so give one for each id.

MACHINE RULES (a timing measurement is running on this machine)
- No browser, no network. Reading with git, grep, sed, cat, the Read tool.
- A small node check is allowed only when it settles a finding, and only like this (one at a time on the whole machine, low priority, at most 20 s): flock ${S}/perffix/node.lock nice -n 19 timeout 20 node <your script>   — write your scripts under ${S}/perffix/review/${a.key}/ and import the game's modules from ${REPO}/js read-only (the fixers' node tools in ${REPO}/.github/dev-tools/perf/ show how cells and tiles are built in node; ${S}/fo/tools/sums.mjs builds cells and prints checksums: ROOT=<checkout> node ${S}/fo/tools/sums.mjs cells — that one takes longer than 20 s, do not run it whole). The old tree for comparison is checked out at ${S}/perfab/now (246ce21, read-only).
- Keep every tool call under 4 minutes and cut long output.

FINDINGS OF THE REVIEWER
${JSON.stringify(rev.findings, null, 1)}

ANSWERS OF THE REVIEWER TO THE AREA'S QUESTIONS
${JSON.stringify(rev.answers, null, 1)}
`, { label: 'verify:' + a.key, phase: 'Verify', schema: VERDICTS, model: 'opus' })
      .then((v) => ({ area: a.key, review: rev, verdicts: v ? v.verdicts : null, doubted: v ? (v.doubted_answers || []) : null }), (e) => ({ area: a.key, review: rev, verdicts: null, error: String(e && e.message || e) }))
  },
)
return results
