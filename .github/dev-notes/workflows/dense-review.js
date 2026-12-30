export const meta = {
  name: 'dense-review',
  description: 'Dense reproduction, prototype block (Shibuya scramble crossing): put the prototype onto the published version, its ONE review (fidelity against the photographs x3, walk-in rooms, safety without the switch, cost and phones), repair, final verification with the pictures and papers for the owner',
  phases: [
    { title: 'Base', detail: 'merge the prototype onto the published version, prove both still work, pictures for the reviewers', model: 'opus' },
    { title: 'Review', detail: 'six reviewers in parallel: fidelity of the outsides (three, by building), rooms, safety without the switch, cost and phones' },
    { title: 'Repair', detail: 'two fixers in parallel: facades | rooms, frame and hooks' },
    { title: 'Verify', detail: 'merge the repairs, final verification against the published version, pictures and papers for the owner', model: 'opus' },
  ],
}

const A = args || {}
const MAIN = A.main            // full hash of the published commit the prototype goes onto
const VQ = A.vq                // its address query, e.g. v=11
const REF = A.ref              // untouched tree of that commit
const JOIN = A.join || 'wt-dense-in'
const S = '/tmp/claude-0/s/543019230490/scratchpad'
const D = S + '/dense', B = D + '/build', IN = D + '/in', RC = D + '/rc', TREE = S + '/wt/dense-rc'
const GIT = 'git -c user.name="Claude" -c user.email="noreply@anthropic.com"'

const CONTEXT = `
"Tokyo Walk" is a static no-build browser game (three.js r160, plain ES modules in js/, Web Workers) in which the player walks through real Tokyo on a phone, third person, at street level. World frame: metres, +x east, +z south, y up. The Shibuya scramble crossing is about (x -6022, z 2408), address ending ?lat=35.6595&lon=139.7005.

THE OWNER'S ORDER (word for word in ${D}/order.md, the owner's later answer in ${D}/answers.md; read both): the aim is a dense reproduction of all of Tokyo done by AI; first a PROTOTYPE of one block to show the accuracy: the buildings that face the Shibuya scramble crossing. Never paste photographs onto walls; read photographs and rebuild from generic materials and standard parts (wall colour and material, number and layout of windows, text / colour / position of signs, entrances, canopies, balconies); shape and height from the real city data; ground floors are WALKED INTO from the start, with rooms from templates by kind of trade that agree with the entrances, the windows, the storey heights and the trade the signs name (no housing floor plans); only public photographs and data; nothing personal sent anywhere; the published game must not break, and the prototype must be comparable with it. Confirmed by the owner: signs are real names as plain lettering in the sign's colours, no logo artwork; big screens are neutral moving colour.

WHAT WAS BUILT, by two jobs, and their papers
- Outsides: ${D}/DESIGN.md (the plan; 5.2 = the limits), ${B}/INTERFACES.md (the contract between the files), ${B}/CHANGES.md (every change of the plan, dated), ${B}/HANDOVER.md, ${B}/READ-TABLE.md (per building what was read from which photograph and what is by rule), ${B}/NUMBERS.md, pictures ${B}/pic/.
- Rooms: ${IN}/INTERIORS.md (the contract; D13 = limits, D14 = truth marks), ${IN}/PLAN.md, ${IN}/RUN.md, ${IN}/UNITS.md, ${IN}/JOIN.md, ${IN}/ROOMS-TABLE.md, ${IN}/NUMBERS.md, ${IN}/HANDOVER-IN.md, pictures ${IN}/pic/, top views ${IN}/plan/.
- The material they worked from (working material, never shipped): ${D}/photos/ and ${D}/photos.json (83 public photographs with date, author, licence), ${D}/match.json (which photograph shows which building and face), ${D}/sheets/<label>.json (the facade sheets), ${D}/EXTRACTION.md (what could and could not be read), ${D}/inventory.json and ${D}/plan.png (29 buildings B01 to B29 with their faces F1…), ${D}/faces/<label>_<face>.jpg (the model's own blurred photograph per face: for measuring only).
- In the game: js/dense.js (the switch ?dense=1, tiles, the compare button 「試作 ⇄ 公開版」), js/densemake.js, js/denseworker.js, js/densetext.js, js/densemat.js, js/denseplan.js, js/denseroom.js, hook lines in published files, data/dense/ (the pack), tools in .github/dev-tools/dense/ (its README.md lists them).

HARD CONDITIONS of the prototype
1. Without the switch ?dense=1 the game is the published one: no request, no worker, no shader program, no work per frame or per tile beyond the test of one undefined field.
2. No photograph or part of one in the game or the repository; only numbers and text derived from photographs.
3. Shape and height come from the city model; walls are never moved or rebuilt.
4. Signs: only real names, read in a photograph or given by the map data, as plain lettering in the sign's colours. No logo artwork. A board whose text could not be read is a board without letters; advertising boards carry no word and no picture. Never an invented word. The invented station name signs that were removed from the game earlier do not come back.
5. Big screens: neutral moving colour, standing still with prefers-reduced-motion.
6. Rooms: only with the switch. The published collision of a dressed building gives way only at the doors and inside the unit polygons; inner walls, glass and furniture block; he never gets below the floor; the camera stays inside the unit while he is inside; no loading screen and no fade at a door; a unit that cannot be entered looks closed; a room's trade is the trade of the sign over its door; door and glass of the room are those of the front.
7. A broken or missing data file, no worker, no float texture, a building that does not match: the published building stays and the player sees no error.
8. The low quality preset and the data-saver edition of the city model both work.
9. No new host, no font download, no dependency, nothing personal anywhere (no name, e-mail address, account or repository address in any file or request).
10. Limits against the published game at the crossing: DESIGN 5.2 (at most 8 more draw calls, 27,700 more triangles, 18 MB graphics memory (low 7 MB), 100 KB download, no step on the page thread over 8 ms, arrival at most 10 % slower) and for the rooms INTERIORS D13 (at most 3 draw calls, 9,000 triangles, 1.5 MB, 12 KB of the pack; not drawn beyond 80 m).

THE PUBLISHED VERSION: commit ${MAIN} (address query ?${VQ}); its untouched tree: ${REF} (never edit; "published" means this tree). Do not request the public site.
RULES OF THIS MACHINE: read ${S}/rally/RULES.md first. Your class for the browser queue is dense. Plain English in notes; no model names, no scratch paths in game files.
`

const BASE = `${CONTEXT}
YOU PREPARE THE TREE THAT IS REVIEWED AND LATER RELEASED (about 2.5 hours). Scratch folder ${RC}/base/ ; notes ${RC}/BASE.md ; pictures ${RC}/pic/.
The published version contains two repairs that were made beside the prototype: things stand on the ground and utility poles exist only with wires (js/props.js and the cell files), and a camera that keeps out of buildings (js/camera.js, js/plateau.js, js/plateauworker.js, js/world.js, js/structures.js, js/cellpack.js, js/cellmesh.js; their logs: .github/dev-notes/progress/rally1-seat.md and rally1-camera.md in ${REF}). The prototype is branch ${JOIN} (checkout ${S}/wt/dense-in; never edit it), built on the version before (address query ?v=10).
1. ${GIT.replace('git ', 'git -C /home/user/tokyocity ')} worktree add -b wt-dense-rc ${TREE} ${MAIN} ; in it merge ${JOIN}. Then look whether the outsides job went on after the rooms were joined (git -C /home/user/tokyocity log --oneline ${JOIN}..wt-dense): if branch wt-dense has commits that ${JOIN} lacks, merge wt-dense into the tree as well (its newest papers: ${B}/HANDOVER.md, CHANGES.md), bake again and run the node tests and walkin.js again, as ${IN}/HANDOVER-IN.md asks. Resolve by keeping both sides' intent: every published file is the published one plus the prototype's hook lines (INTERFACES.md, CHANGES.md, INTERIORS.md and RUN.md list every hook). js/camera.js is the delicate one: the published camera stays exactly as it is while he is outside a room or the switch is off; the rooms' one call decides only while he is inside a unit. js/props.js and js/plateau.js: the published versions plus the hooks. Every ?v=10 in files the prototype added becomes ?${VQ}. Then: one address query only in index.html, js and css; EXPECT=${VQ} node .github/dev-tools/gates/gate_tools/vercheck.js ${TREE} passes; node .github/dev-tools/perf/hints.mjs passes; every js file parses. Commit the merge with a message in plain words.
2. Bake the pack again with the units; the node tests of .github/dev-tools/dense/ pass.
3. Without the switch the tree is the published one: (a) git diff ${MAIN} -- index.html js css : list every changed file that existed before with its changed lines, and say for each hook why it does nothing without the switch; (b) .github/dev-tools/perf/behave.js at 渋谷 and 東京駅: sums equal to the published tree's; (c) one start at the crossing WITHOUT the switch with the network logged: no request for a dense file, no additional worker.
4. With the switch: walkin.js passes for every walk-in unit and every door on this tree (the new camera is in now: it stays inside the unit; outside it behaves as published); from the middle of the crossing the camera test of the camera repair gives the same result with and without the switch; the poles and wires that the published version no longer has at the crossing are not back.
5. Pictures for the reviewers into ${RC}/pic/ (phone size 390 x 844, device scale 1, file names that say what they show, and ${RC}/pic/INDEX.md with one line per file: what, from where, which look): (a) from the position and direction of EVERY photograph of match.json that shows a face of a dressed building: the dressed look, and one sheet with the photograph left and the game right (HANDOVER.md names the tool of the outsides job); (b) the eight headings from the middle of the crossing, dressed and published look; (c) each dressed building straight on from 25 m and its ground floor from 5 m; (d) each walk-in unit: from the pavement 6 m before the door, in the doorway, inside towards the back, inside looking out; (e) the eight headings once more on the low preset. As few runs as the tools allow (several views per run).
ANSWER: commit (full hash); report (what the merge needed; the results of 2 to 4 with numbers); pictures (how many of each kind; the index); tools (the exact commands: a picture from a photograph's position, a picture straight on, walkin, the numbers); open (what failed or is doubtful). finished = true only if 1 to 5 are done on your last commit.`

const REVIEW = `${CONTEXT}
YOU ARE ONE OF THE REVIEWERS of the prototype, and this is its ONLY review (after it come the repair and the final verification): what the owner would notice on a phone, what breaks a hard condition and what could break the published game must be found NOW. You change nothing in ${TREE} (branch wt-dense-rc: no edit, no commit there). The base job answered:
__BASE__
Its pictures: ${RC}/pic/ with INDEX.md. Make more pictures only where those do not answer your question: the browser is scarce (__RUNS__).
A FINDING has: id (your letter and a number), where (building label and face, or unit, or file:line), what (one or two sentences, concrete), evidence (photograph number and what it shows against picture file and what it shows; or the command and its output), severity (high = the owner sees it at once on a phone, or a hard condition is broken, or the game without the switch can break; medium = seen when one compares; low = small), repair (the smallest change that puts it right, in the words of the sheet or the code). No finding about taste alone, none without evidence, none about things the order excludes. Write them all into your notes file as well, and at its end: what you checked and found right (short), and what you could not check.
`

const FID = (letter, list, extra) => `${REVIEW.replace('__RUNS__', 'at most 2 runs for you')}
YOUR PART (reviewer ${letter}; scratch folder ${RC}/${letter.toLowerCase()}/ ; notes ${RC}/REVIEW-${letter}.md): FIDELITY OF THE OUTSIDES of ${list}.
For every face of these buildings that is seen from the crossing or from the streets that lead into it:
1. Lay side by side: the sheet (${D}/sheets/<label>.json), every photograph that shows the face (match.json, ${D}/photos/), the straight-on picture and the pictures of the game from the photographers' positions. Compare storey by storey: wall material and colour (hue, not the shade a different light explains); the number of windows across and up, their sizes and rhythm, where the grid begins and ends, the corners; signs: for EVERY sign of the photographs: is it there, the text exactly (kanji, kana, Latin, upper and lower case), upright or lying, colours of ground and letters, place and size on the wall; signs in the game that no photograph and no map entry supports (invented = high); entrances, canopies, balconies, fins, bars, what stands on the roof; the ground floor (glass, doors, the band over them); screens (place, size, neutral moving colour). Where photographs of different dates disagree the newest decides (the sheet's own note on dates holds).
2. How it reads on a phone: lettering legible from 25 m and from the middle of the crossing; nothing flickers or crawls when the camera moves a little (two pictures half a metre apart where a fine pattern is suspected); the low preset; the joins to neighbours that still carry the published blurred photographs; faces no photograph shows (by rule: plausible, not a second front?).
3. The rules: nothing photographic on a dressed wall (look, and search data/dense and the dense js files for image data); no logo artwork: a shape that is a company's emblem instead of plain lettering on a ground of the sign's colour is a finding; a board whose text could not be read carries no word; advertising boards carry neither word nor picture.
4. READ-TABLE.md: is it true, per building and face, about what was read and what is by rule? Name every line that claims more than the photographs support and every thing read that the game does not show.${extra}
ANSWER: findings; right; not_checked; summary (how close these buildings are to the photographs, in three sentences, for the owner's report).`

const WHOLE = `
5. The place as a whole, from the eight headings and the photographers' positions: does it read as this crossing? Name the five things that hurt the likeness most, whoever owns them (also outside the prototype: neighbours with blurred photographs, the road surface and the crossing stripes, street furniture, trees, the station side). These go into your summary as limits; they are findings only where they belong to the prototype.`

const ROOMS = `${REVIEW.replace('__RUNS__', 'at most 14 runs for you')}
YOUR PART (reviewer R; scratch folder ${RC}/r/ ; notes ${RC}/REVIEW-R.md): THE WALK-IN GROUND FLOORS (UNITS.md, ROOMS-TABLE.md).
1. Function, with the test driver and by steering him in the page yourself (keys and touch): into every unit through every door and out again; along every inner wall, the glass and the furniture (blocked; no sliding through at corners; no getting stuck: try the narrowest ways); his height at the threshold (no step over 3 cm, never under the floor, no jump when the tile's dress is made or dropped); the camera inside (never outside the unit, never in a wall or a shelf; a full turn in the narrowest unit; walking in and out: no jump, no dark frame); the doors (do the leaves open in time; can he be shut in); the compare button pressed inside a room; fast travel away from inside a room and back to the crossing; walking in while the dress is still being made (slow the page) and after it was dropped and made again (400 m away and back); walkers and cars of the published game never pass through a room or a door; the low preset; the data-saver edition; reduced motion.
2. Agreement with the fronts, the owner's words 「出入口・窓の位置、階高、看板の業種と矛盾しない」: for every unit, from the street and from inside: door and glass at the same place and size as on the front; the room's trade is the trade of the sign over it; the ceiling where the front shows the first storey line; through the glass one sees the real room; units that cannot be entered look closed, never an open hole or an inviting open door.
3. The look on a phone: each room reads as its trade at a glance; light neither black nor flat white; nothing in a doorway or within 1.5 m inside it; goods carry no invented brand or word; nothing photographic.
4. The limits of INTERIORS D13 near a room and far from it: check two numbers of ${IN}/NUMBERS.md yourself.
5. Truth: ROOMS-TABLE.md says for every unit what rests on something seen and what on a rule: name every claim that is too strong, and list the doubts the owner must decide (a tenant named by the map only, a sign that names another trade than the room, doors placed by rule).
ANSWER: findings; right; not_checked; summary (three sentences for the owner's report).`

const SAFE = `${REVIEW.replace('__RUNS__', 'at most 12 runs for you')}
YOUR PART (reviewer S; scratch folder ${RC}/s/ ; notes ${RC}/REVIEW-S.md): THE PUBLISHED GAME MUST NOT BREAK.
1. Read every hook in published files (git -C ${TREE} diff ${MAIN} -- index.html js css, the files that existed before): for each, what runs without the switch (must be the test of one undefined field), what runs with it, and what happens if the dense code throws there (must be: the published path goes on). Read js/dense.js and js/denseroom.js from start to end for what touches shared state (the game object, the scene, materials of published buildings, the tile objects, collision, camera, saving) and for leaks (geometries, materials, textures, workers, listeners) when tiles are dropped or the compare button is pressed many times.
2. Without the switch: the base job's proofs (requests, workers, behave sums): check its output, repeat only what is doubtful; add: the same number of shader programs, draw calls and triangles as the published tree from one spot at the crossing.
3. WITH the switch break it on purpose, one thing at a time (request interception in a test driver, or a copy of the tree served by the harness; never edit ${TREE}): data/dense/index.json missing, not JSON, naming a pack that is missing; the pack cut off in the middle, with a building whose wall count does not match the model, with a unit whose polygon lies outside its building; the worker file missing; OffscreenCanvas missing; float textures refused; the graphics context lost and restored while dressed; the model tile arriving before and after the pack; the data-saver edition; the switch together with every other address option the game knows (q=low, nosave, autostart, a place far from the block: is anything dense loaded there?). Each time: the published building stays or comes back, the player sees no error, no uncaught error in the console, he can still walk and travel.
4. The address and the files: the switch is read from the address only and is not saved; the compare button exists only with the switch; nothing of sheets, photographs, cut-outs or scratch paths in the tree (search), no personal data, no new host, no font download; the dense files and data/dense are published with the game while .github is not (read .github/workflows).
The six phone-size suites and the timing pairs are left to the final verification.
ANSWER: findings; right; not_checked; summary (three sentences for the owner's report).`

const COST = `${REVIEW.replace('__RUNS__', 'at most 10 runs for you')}
YOUR PART (reviewer P; scratch folder ${RC}/p/ ; notes ${RC}/REVIEW-P.md): COST, AND WHETHER IT WILL WORK ON REAL PHONES (the owner checks on a phone; this machine draws in software and proves nothing about a phone's graphics chip).
1. Numbers at the crossing with and without the switch (phone size; mid and low; from the middle of the crossing looking at B23, and inside the bookshop): draw calls, triangles, texture and geometry memory (the renderer's counts and the sizes of what the dense code allocates), bytes downloaded for the dense files and the pack (as sent and unpacked), the longest steps on the page thread while the tile's dress is made and while walking a loop round the block and into two rooms, seconds from start to walkable with and without the switch (two alternating pairs: an indication). Against DESIGN 5.2 and INTERIORS D13 item by item: within, or over by how much. Two limits are known to be in doubt and need their CAUSE from you, by CPU profile of the page thread and not by guessing: the outsides job measured about 15 % more seconds until he can walk with the switch (limit 10 %) and a longest single wait on arrival up to 2 s longer, and suspects the making of three more shader programs; the rooms job saw single steps of 12 to 17 ms (limit 8 ms) while walking in and out, always in the first shop of a run. Say for each what the time is spent on and what would bring it within the limit (compile the programs ahead in idle time, share one program, spread the work over frames, …).
2. Read the shaders and the code that feeds them (js/densemat.js, js/densetext.js, the wall program, the table texture, the instanced parts, js/denseroom.js) for what works here and fails or looks wrong on phones (Safari on an iPhone, Chrome on Android, WebGL2): precision (medium-precision floats in fragment shaders: world-size numbers, table lookups by index, time growing for hours); float textures (sampled with NEAREST only, never filtered, never rendered into); texelFetch or exact texel centres; integer attributes; loops with constant bounds; the number of varyings and uniforms; texture sizes against a limit of 4096; the letter picture (size, format, unpack alignment, how and how often it is uploaded: megabytes per frame?), its mip levels; colours (are the sheets' colours treated like the published materials' colours: compare one known colour on screen); fog, tone mapping and light the same as for the published buildings beside them; the shadow pass; depth fighting of boards and parts against the wall at 300 m; the order of transparent panes against the published transparent things; back faces; what happens when the phone takes the graphics context away.
3. Cost per pixel cannot be measured here: name the three most expensive things per pixel of the wall program (texture reads and branches per fragment in the worst zone) and what the low preset switches off.
ANSWER: findings; right; not_checked; summary (three sentences for the owner's report: within the limits or not, and the risks on real phones).`

const FIX = (who, own, other, tree, branch, notes) => `${CONTEXT}
YOU REPAIR WHAT THE ONE REVIEW FOUND (about 4 hours); you are fixer ${who}. There is no second review: the final verification checks each repair against the reviewer's evidence. The reviewers' notes: ${RC}/REVIEW-F1.md to REVIEW-F10.md (fidelity of the outsides, building by building; F10 = the place as a whole), REVIEW-R.md (rooms), REVIEW-S.md (safety), REVIEW-P.md (cost and phones). Their findings in short (the evidence of each stands in its reviewer's notes file: read it there when you take the finding up):
__FINDINGS__
The base job answered: __BASE__
Checkout: git -C /home/user/tokyocity worktree add -b ${branch} ${tree} wt-dense-rc   (scratch folder ${RC}/${branch}/ ; notes ${notes}). Class for the browser queue: dense, at most 16 runs.
YOU OWN: ${own}. The other fixer owns: ${other}. A finding whose repair needs a file of the other: write at once into ${RC}/FOR-THE-OTHER.md who needs what for which finding, and do your own part; read that file every half hour and do what is asked of you.
For every finding that falls to your files, highest severity first: repair it and prove it (node test, or a picture from the reviewer's spot); or show that it is no fault (evidence); or leave it and say why (too large for this stage, or the owner must decide). Add no feature. The hard conditions and limits hold. Keep in your notes a table: finding id | done / no fault / left | how | proof.
After the repairs: bake the pack again; the node tests pass; every js file parses; hints.mjs and vercheck pass; walkin for the units you touched; pictures of what you changed (after) beside the reviewers' (before), looked at by yourself. Commit often (${GIT} commit -m "WIP: <plain words>").
ANSWER: commit (full hash); table (counts: done, no fault, left, and the ids left with the reason); report; open; finished = true only if every high and medium finding of your files is done or answered.`

const VERIFY = `${CONTEXT}
YOU ARE THE FINAL VERIFICATION, and you make the pictures and papers for the owner (about 4 hours). Scratch folder ${RC}/verify/ ; notes ${RC}/VERIFY.md. The fixers answered:
FACADES: __FIXOUT__
ROOMS AND FRAME: __FIXIN__
1. In ${TREE} (branch wt-dense-rc): merge wt-dense-fix-out and wt-dense-fix-in (conflicts: both intents; data/dense by baking again); node tests; every js file parses; vercheck with EXPECT=${VQ}; hints.mjs. Commit.
2. WITHOUT the switch the tree is the published one: the changed published files and their hook lines listed; requests and workers of a start at the crossing equal; behave.js sums equal at 渋谷 and 東京駅; the phone-size suites on the tree (${S}/rally/land2/suite with ROOT=${TREE} VQ=${VQ}; ${S}/rally/gate14/GATE.md shows how the last gate ran them): controls, travel list, map travel (in parts), train, save, failing data (in parts), each with the counts the last gate had; cost in alternating pairs (published, tree, tree, published), main thread slowed 4 times: starts on mid at the crossing and at 東京駅, 3 pairs each (seconds until he can walk, main-thread time, longest task, network bytes and requests, memory), a walk of 60 s at 渋谷, 2 pairs. For this chain only: first read the end of ${S}/perffix/COORD.md, and if it shows a MEASURING of another job without its MEASURING DONE after it, wait for that DONE (look again every few minutes); then write   <HH:MM> coordinator: MEASURING (final verification of the prototype without the switch; about 40 minutes)   at the end of ${S}/perffix/COORD.md (time from date -u; the coordinator allows you these two lines), start the chain as   nohup flock -w 12000 ${S}/perffix/browser.lock bash <chain> > <log> 2>&1 &   and when it has ended in ANY way write   <HH:MM> coordinator: MEASURING DONE (final verification of the prototype)   at once; never leave MEASURING standing.
3. WITH the switch: walkin for every unit and door; the repaired failure cases of the safety review once more; the limits (DESIGN 5.2, INTERIORS D13) on mid and low: every item within, or over by how much.
4. Every finding a fixer marked done: check it yourself against the reviewer's evidence (the picture from the same spot, or the test); list those that are not really done.
5. FOR THE OWNER into ${RC}/final/ (phone size, device scale 2, JPEG): (a) the eight headings from the middle of the crossing, published look and dressed look side by side; (b) photograph beside game from the photographers' positions for the ten photographs that show the block best (every dressed building at least once), each sheet with the photograph's credit under it (author, licence, Wikimedia Commons, file name, from photos.json; a photograph without author and licence there is not used); (c) each dressed building from 25 m and its ground floor from 5 m; (d) each walk-in unit: from the pavement, in the doorway, inside to the back, inside looking out; (e) the walk from the middle of the crossing into the bookshop and out in 8 frames; (f) the top views of the rooms. ${RC}/final/INDEX.md: file, what it shows (one line each, in Japanese). Look at every picture yourself.
6. The papers in their final state, plain words: ${RC}/READ-TABLE.md (per building and face: read from photograph no. / by rule / not readable; the share of wall area of each kind), ${RC}/ROOMS-TABLE.md, ${RC}/NUMBERS.md (the limits; with and without the switch; download; and what the prototype cost to make as far as the notes say: hours and number of agents of survey, build, rooms, review, repair), ${RC}/HANDOVER-RC.md (what is built; how to look: address endings and where to walk; what is not done; every doubt the owner must decide).
You do not raise the address query and you do not push.
ANSWER: commit (full hash); verdict (release / release with remarks / do not release, and why); function (per check passed or failed with numbers); cost (a table with every reading and the medians, published against tree, and per item of "start time, hitches, memory, network" not worse / worse by how much); findings_check (how many done really, which not); pictures (the index and the count); open; finished = true only if 1 to 6 are done on your last commit.`

const DONE = { type: 'object', properties: { commit: { type: 'string' }, report: { type: 'string' }, pictures: { type: 'string' }, tools: { type: 'string' }, table: { type: 'string' }, open: { type: 'string' }, finished: { type: 'boolean' } }, required: ['commit', 'report'] }
const FOUND = { type: 'object', properties: { findings: { type: 'array', items: { type: 'object', properties: { id: { type: 'string' }, where: { type: 'string' }, what: { type: 'string' }, evidence: { type: 'string' }, severity: { type: 'string' }, repair: { type: 'string' } }, required: ['id', 'where', 'what', 'severity'] } }, right: { type: 'string' }, not_checked: { type: 'string' }, summary: { type: 'string' } }, required: ['findings', 'summary'] }
const VERDICT = { type: 'object', properties: { commit: { type: 'string' }, verdict: { type: 'string' }, function: { type: 'string' }, cost: { type: 'string' }, findings_check: { type: 'string' }, pictures: { type: 'string' }, open: { type: 'string' }, finished: { type: 'boolean' } }, required: ['commit', 'verdict'] }

if (!MAIN || !VQ || !REF) return { error: 'args.main, args.vq and args.ref are needed' }

phase('Base')
const base = await agent(BASE, { label: 'base', phase: 'Base', schema: DONE, model: 'opus' })
if (!base) return { base: null }
log('base: ' + (base.finished ? 'finished' : 'NOT finished') + ' at ' + (base.commit || '').slice(0, 8))
const baseText = JSON.stringify(base, null, 1).slice(0, 9000)
const put = (t) => t.replace('__BASE__', () => baseText)

// ---- cost rule: the first start of this review (three large fidelity parts) used a third of the five-hour window in twenty minutes; since then small parts, fresh workers in turn, few pictures
const LEAN = `
COST RULE, binding: this account's usage is limited by a five-hour window, and a worker who fills its context with pictures uses the window up for everybody (every picture you read is paid again with every later step). So: compare numbers and text first (the sheets, dumps of the pack, READ-TABLE.md, match.json, logs): they answer most questions without a picture. Before you look at a picture, cut it to what you need and scale it to at most 1,000 px on the long side (python3 with PIL; files you make for others keep their full size, what you LOOK at is a reduced copy); look at each picture ONCE, write what you saw into your notes at once and never read it a second time; at most __PICS__ pictures in all. Write every finding and every result into your notes file THE MOMENT you have it: the job can be stopped at any time, and only the files survive. If your notes file or your scratch folder already holds work of an earlier, interrupted run of this same job (notes, scripts, logs, crops), read that first and go on from there instead of repeating it. Aim at about __STEPS__ steps; when you reach them, finish with what you have and name what is left.`
const lean = (pics, steps) => LEAN.replace('__PICS__', pics).replace('__STEPS__', steps)
const EARLIER = `
An earlier run of this review in three larger parts was stopped after twenty minutes, before it wrote notes. What it left may save you work: ${RC}/a/ (B23.pack.json, B24.pack.json, B17.pack.json, matswins.json: dumps of the pack), ${RC}/b/ (B10.txt, B18.txt: dumps; crops of photographs c11, c22, c32, c39), ${RC}/c/ (pack_B27.txt, dump.py, crop.py; crops z01, z03, z06).`
const FIDS = [
  ['F1', 'B23 (QFRONT), every face'],
  ['F2', 'B24 (the Seibu store) and B17 (the glass hut on the square)'],
  ['F3', 'B18, three of its five fronts: the drugstore, the fruit parlour and the monja restaurant (the two other fronts have a reviewer of their own)'],
  ['F4', 'B18, two of its five fronts: the pharmacy and the bookshop, and the faces of B18 that belong to no front (the three other fronts have a reviewer of their own)', 'opus', true],
  ['F5', 'B10, the building 大外ビル (渋谷駅前ビル beside it has a reviewer of its own)', 'opus', true],
  ['F6', 'B10, the building 渋谷駅前ビル (大外ビル beside it has a reviewer of its own)', 'opus', true],
  ['F7', 'B27, MAGNET (栄来ビル has a reviewer of its own)'],
  ['F8', 'B27, 栄来ビル, and B04 (the advertising scaffold)', 'opus'],
  ['F9', 'B07, B03 and B01 (the station side and the police box) as far as they are dressed, and the glass houses over the underground stairs', 'opus'],
]
const WHOLE10 = `${REVIEW.replace('__RUNS__', 'at most 2 runs for you')}
YOUR PART (reviewer F10; scratch folder ${RC}/f10/ ; notes ${RC}/REVIEW-F10.md): THE PLACE AS A WHOLE. Nine other reviewers (F1 to F9) compare each building with its photographs; you do not repeat that.
1. From the eight headings at the middle of the crossing and from the photographers' positions (the base job's pictures; at most twelve photographs of ${D}/photos/): does it read as this crossing? Name the five things that hurt the likeness most, whoever owns them (also outside the prototype: neighbours with blurred photographs, the road surface and the crossing stripes, street furniture, trees, the station side). These go into your summary as limits; they are findings only where they belong to the prototype.
2. The joins: every place where a dressed building meets a neighbour that still carries the published blurred photograph, and where two dressed buildings meet: a gap, a step in colour or scale, a wall drawn twice.
3. The low preset and the data-saver edition from the middle of the crossing: what is lost, and is what stays still this place?
4. The rules over the whole block: nothing photographic on a dressed wall (search data/dense and the dense js files for image data); no logo artwork (a shape that is a company's emblem instead of plain lettering); advertising boards carry neither word nor picture; a board whose text could not be read carries no word.
ANSWER: findings; right; not_checked; summary (how close the place as a whole is, in three sentences, for the owner's report, and the five things).`
const AGAIN = `
Your scratch folder holds the scripts and logs of an earlier run of this same review, stopped after twenty minutes before it wrote notes: read its logs before you repeat a browser run.`

phase('Review')
const CONT = `
AN EARLIER RUN OF THIS VERY PART was cut off by the usage limit after about eighty steps. Its notes file exists and is detailed, and its scratch folder holds its crops and scripts. Do NOT start over: read the notes file first, list which faces and which of the points 1 to 4 it has not covered yet, cover only those (about 40 steps at most), then answer with ALL findings: those that stand in the notes already (as they stand there) and your own.`
const fidUnit = (u) => () => agent(put(FID(u[0], u[1], '')) + lean('30', '90') + EARLIER + (u[3] ? CONT : ''), Object.assign({ label: 'fidelity-' + u[0], phase: 'Review', schema: FOUND }, u[2] ? { model: u[2] } : {}))
const fidAll = async () => {
  const out = []
  for (let i = 0; i < FIDS.length; i += 3) out.push(...(await parallel(FIDS.slice(i, i + 3).map(fidUnit))))
  let w = null
  try { w = await agent(put(WHOLE10) + lean('20', '60'), { label: 'fidelity-F10-whole', phase: 'Review', schema: FOUND }) } catch (e) { w = null }
  out.push(w)
  return out
}
const rv = await parallel([
  () => agent(put(ROOMS) + lean('25', '160') + AGAIN, { label: 'rooms', phase: 'Review', schema: FOUND, model: 'opus' }),
  () => agent(put(SAFE) + lean('15', '160') + AGAIN, { label: 'safety', phase: 'Review', schema: FOUND, model: 'opus' }),
  () => agent(put(COST) + lean('15', '160') + AGAIN, { label: 'cost-phones', phase: 'Review', schema: FOUND, model: 'opus' }),
  fidAll,
])
const fid = rv[3] || []
const names = FIDS.map((u) => u[0]).concat(['F10', 'R', 'S', 'P'])
const reviews = FIDS.map((u, i) => fid[i] || null).concat([fid[FIDS.length] || null, rv[0], rv[1], rv[2]])
const count = (r, s) => (r && r.findings ? r.findings.filter((f) => (f.severity || '').toLowerCase().indexOf(s) === 0).length : 0)
reviews.forEach((r, i) => log('review ' + names[i] + ': ' + (r ? r.findings.length + ' findings (' + count(r, 'high') + ' high, ' + count(r, 'medium') + ' medium)' : 'no answer')))
if (reviews.some((r) => !r)) return { base, reviews, names, fixes: null, verify: null, note: 'a reviewer gave no answer (stopped or refused): resume this run; the reviewers that answered come from the cache' }
const short = (r) => r.findings.map((f) => f.id + ' [' + f.severity + '] ' + f.where + ': ' + String(f.what).slice(0, 280) + ' | repair: ' + String(f.repair || '').slice(0, 220)).join('\n')
const findingsText = reviews.map((r, i) => 'REVIEWER ' + names[i] + ' (notes ' + RC + '/REVIEW-' + names[i] + '.md), ' + r.findings.length + ' findings:\n' + short(r)).join('\n').slice(0, 70000)
const withF = (t) => put(t).replace('__FINDINGS__', () => findingsText)

phase('Repair')
const OUT = 'the facade sheets (working material), .github/dev-tools/dense/bake.mjs, fixes-shibuya.json and the facade tools, js/densemake.js, js/densemat.js, js/densetext.js, the facade part of data/dense/'
const INN = 'js/dense.js, js/denseworker.js, js/denseplan.js, js/denseroom.js, the hook lines in published files, .github/dev-tools/dense/units.mjs, walkin.js and the room tests, the units of data/dense/'
const STAGE = (k, max, notes, prev) => `
YOU ARE STAGE ${k} OF AT MOST ${max} OF THIS REPAIR. Each stage is a fresh worker, so that nobody's context grows large (the cost rule). ${k === 1 ? 'Begin your notes file ' + notes + ' with the table of ALL findings that fall to your files (id | severity | state: open, done, no fault, left | how | proof), then work.' : 'The checkout and its branch exist already: do not add them again; go into the checkout and read git log and git status first. Your notes file ' + notes + ' holds the table and what the stages before you did. The stage before you answered: ' + prev}
Take the open findings, highest severity first and building by building: repair, prove, mark in the table, commit. After about 110 steps, or earlier when no finding is open, stop with everything committed and the table true: the next stage goes on from the table. In your ANSWER finished = true only when NO finding of your files is open any more (each one done, no fault, or left with its reason) AND the closing checks of the brief are done on your last commit; otherwise finished = false and "open" names the ids still open.`
const relay = async (label, max, mk, opts) => {
  let last = null
  for (let k = 1; k <= max; k++) {
    let r = null
    try { r = await agent(mk(k, last ? JSON.stringify(last, null, 1).slice(0, 5000) : ''), Object.assign({ label: label + '-' + k, phase: 'Repair', schema: DONE }, opts)) } catch (e) { r = null }
    if (!r) { log(label + ', stage ' + k + ': no answer'); return { broken: true, last } }
    last = r
    log(label + ', stage ' + k + ': ' + (r.finished ? 'finished' : 'goes on') + ' at ' + (r.commit || '').slice(0, 8))
    if (r.finished) break
  }
  return { broken: false, last }
}
const fx = await parallel([
  () => relay('fix-facades', 5, (k, prev) => withF(FIX('FACADES', OUT, INN, S + '/wt/dense-fix-out', 'wt-dense-fix-out', RC + '/FIX-OUT.md')) + lean('40', '110') + STAGE(k, 5, RC + '/FIX-OUT.md', prev), { model: 'opus' }),
  () => relay('fix-rooms-frame', 4, (k, prev) => withF(FIX('ROOMS AND FRAME', INN, OUT, S + '/wt/dense-fix-in', 'wt-dense-fix-in', RC + '/FIX-IN.md')) + lean('30', '110') + STAGE(k, 4, RC + '/FIX-IN.md', prev), { model: 'opus' }),
])
const fixes = fx.map((f) => (f ? f.last : null))
if (fx.some((f) => !f || f.broken || !f.last)) return { base, reviews, names, fixes, verify: null, note: 'a repair stage gave no answer (stopped or refused): resume this run; finished stages come from the cache' }

phase('Verify')
const VSTAGE = (k, prev) => `
YOU ARE STAGE ${k} OF AT MOST 4 OF THE FINAL VERIFICATION. Each stage is a fresh worker (the cost rule). Keep ${RC}/VERIFY.md true as you go: for each of the steps 1 to 6 its state (open / done) and its results with the commands that gave them. ${k === 1 ? '' : 'Stages before you have worked: read VERIFY.md and git log of ' + TREE + ' first and go on at the first step that is not done; never repeat a finished measuring block or a finished suite. The stage before you answered: ' + prev}
After about 130 steps, or when step 6 is done, stop with everything committed and VERIFY.md true. If steps remain, answer verdict = "continue" and finished = false. The stage that finishes step 6 gives the real verdict over ALL steps, with the earlier stages' results taken from VERIFY.md.`
let verify = null
for (let k = 1; k <= 4; k++) {
  let r = null
  const prev = verify ? JSON.stringify(verify, null, 1).slice(0, 5000) : ''
  try { r = await agent(VERIFY.replace('__FIXOUT__', () => JSON.stringify(fixes[0], null, 1).slice(0, 7000)).replace('__FIXIN__', () => JSON.stringify(fixes[1], null, 1).slice(0, 7000)) + lean('45', '130') + VSTAGE(k, prev), { label: 'verify-' + k, phase: 'Verify', schema: VERDICT, model: 'opus' }) } catch (e) { r = null }
  if (!r) return { base, reviews, names, fixes, verify, note: 'a verification stage gave no answer (stopped or refused): resume this run' }
  verify = r
  log('verify, stage ' + k + ': ' + String(r.verdict).slice(0, 60))
  if (r.finished || (r.verdict && String(r.verdict).toLowerCase().indexOf('continue') !== 0)) break
}
return { base, reviews, names, fixes, verify }
