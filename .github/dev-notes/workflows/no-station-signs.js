export const meta = {
  name: 'no-station-signs',
  description: 'Remove the invented station name signs (pole with line colours and name board, or board on a wall) from the game on the work branch; test; commit and push to the work branch',
  phases: [{ title: 'Remove', detail: 'one implementer in its own checkout: remove, test in the browser, commit, merge, push' }],
}
const SCR = '/tmp/claude-0/s/543019230490/scratchpad'
const BR = 'claude/dazzling-albattani-mkq9ta'
const OUT = { type: 'object', properties: {
  finished: { type: 'boolean' }, commit: { type: 'string' }, pushed: { type: 'boolean' },
  files_changed: { type: 'array', items: { type: 'string' } },
  evidence: { type: 'string' }, pictures: { type: 'array', items: { type: 'string' } }, open: { type: 'string' } },
  required: ['finished', 'commit', 'pushed', 'files_changed', 'evidence', 'pictures', 'open'] }
phase('Remove')
const r = await agent(`You make one small, careful change to a browser game and prove that nothing else broke.

PROJECT: /home/user/tokyocity — "Tokyo Walk", a static no-build browser game (three.js r160 vendored in lib/, ES modules in js/, entry index.html), a walking simulation of the real Tokyo; UI language Japanese; the owner checks it on a smartphone. Published from the main branch; work happens on the branch origin/${BR}, where roadmap item 5 (viaducts, footbridges, stairs, decks) is being repaired RIGHT NOW by three other agents in their own checkouts (${SCR}/wt/struct-fix-levels, struct-fix-stations, struct-fix-other). They commit to the same branch and merge it regularly, so your change reaches them through git: keep it small and clean, reformat nothing, touch no line you do not have to.

THE OWNER'S INSTRUCTION (2026-12-28 00:25 JST, after seeing a picture of the sign at 渋谷): 「駅の看板はなくして 実際にはそんなのないでしょ？」 — remove the station signs; no such thing exists in reality. The owner wants every building and object to match the real Tokyo; things the game invents are not wanted.

WHAT IS MEANT: the station NAME SIGN the game itself puts up at every station: a dark pole with one coloured band per line and a white double-sided board on top with the station name and "… Station", or, where the ground has no room, the same board on the nearest wall. Code (line numbers of the branch tip at 12:01 UTC, they may have moved): js/props.js — the records in this.pylons ('stationId#n'), this.stDirty, SIGN_CLEAR, the placing in update() (around lines 737–761), the handling of pylons when a cell is rebuilt or freed (around 698, 881, 909), the space kept free around a pylon for other props (around 1150), the marking of stations as dirty (around 1825), stationSign(), ensureStationSign(), _placeStation(), _placeSteps(), _signSpot(), _makeSign(), and helpers used by nothing else afterwards (check each: _anchors, _wallRoom, _realWall, boardFit, fitText … — remove a helper only if nothing else uses it). js/ui.js — the arrival code (around lines 689–720) asks ensureStationSign() and prefers a view with the sign in it: remove that preference, keep the rest of the choice of the heading as it is.
NOT meant, do not touch: the place name shown in the interface, the map, the boarding button, station buildings, platforms, roofs, platform furniture, signs on shops and buildings, traffic signs and signals, anything else.

AFTER THE CHANGE
- No station name sign is built anywhere, neither on a pole nor on a wall; no dead code, no stub that only returns null, no flag, no comment that speaks of a sign that no longer exists. If another module calls a removed method (search all of js/, index.html, README.md, .github/dev-tools and .github/dev-notes for stationSign, ensureStationSign, pylons, pylon, 駅名標, 看板, name sign), adapt the caller; tools under .github/dev-tools that look for the sign must not fail (adapt them or their notes).
- Everything else works as before: props of all other kinds are still placed (trees, poles, vending machines, signals …), cells load and unload without errors, boarding a train still works by distance (js/ui.js nearStation / _arrival do not depend on the sign — confirm), arriving by fast travel and by train still ends at a sensible spot facing the street.
- README.md and texts in the game: if any text mentions the station name sign as a feature, bring it in line (plain Japanese, no "TODO" / 「準備中」).
- .github/dev-notes/decisions.md: append one dated entry in the style of the file: the owner's words above verbatim, what was removed, and "real station signage (names on station buildings, subway entrance signs) is to be made per station from real material in the exterior stage; nothing invented stands in for it".

RULES
- Work ONLY in a checkout of your own: git -C /home/user/tokyocity fetch origin ${BR}; git -C /home/user/tokyocity worktree add -b wt-no-station-signs ${SCR}/wt/no-station-signs origin/${BR}. Never work in /home/user/tokyocity or in another agent's checkout. Scratch files, tools and pictures go to ${SCR}/nss/ (make it), never into the repository.
- HAND-OVER LOG: before anything else check whether ${SCR}/wt/no-station-signs/.github/dev-notes/progress/no-station-signs.md exists. If it does, an earlier run of this task was interrupted: read it, look at git log / status / diff, and continue instead of starting over. Otherwise create it and keep it current (what is done, what remains, where the tools are).
- COMMIT: when the game boots with zero console and page errors and your tests pass: git add -A; commit with author "Claude <noreply@anthropic.com>" (git -c user.name="Claude" -c user.email="noreply@anthropic.com" commit) and a message whose subject is "Remove the invented station name signs (owner's request)" and whose last two lines are exactly
Co-Authored-By: Claude Fable 5.2 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_01UoCaNNR8v9dCNNF7xufmcL
  then git fetch origin ${BR} && git merge --no-edit FETCH_HEAD (settle conflicts carefully: the others' changes win everywhere except in the sign code you removed; if they changed the sign code, remove their version too), boot the game once more with zero errors, and git push origin HEAD:${BR}. If the push is rejected, fetch, merge and push again. NEVER push to main, never force-push, amend or rebase, never touch .github/workflows or CLAUDE.md, never change the ?v= version strings.
- The machine has 4 cores and is heavily loaded by the other agents (load average above 20): at most ONE browser at a time, start heavy commands with nice -n 10, expect the game to load several times slower than usual and give waits generous limits. Every tool call must return within 4 minutes: start long jobs in the background (nohup … &) and poll with sleep of at most 200 seconds. Cut long outputs (| cut -c1-200 | head -40).
- Playwright and Chromium are pre-installed: require('playwright') works from any directory and chromium.launch() needs no options; install nothing. Serve your checkout with a static server on a free port of your own. Existing tools you may read and copy (do not change them in place): /home/user/tokyocity/.github/dev-tools/ (README files), ${SCR}/sd/tools, ${SCR}/shots5/tools (a picture tool written an hour ago: r.sh, d.js, g.js).
- No personal data in any outbound request.

TESTS (with evidence in your report)
1. Search: after the change, grep over js/, index.html, README.md finds no stationSign, ensureStationSign, pylon, SIGN_CLEAR, _makeSign, _signSpot, _placeSteps; node --check passes for every changed file.
2. Browser, BEFORE (origin/${BR} as you found it) and AFTER, at four stations: 渋谷 (35.6580,139.7016), 東京 (start), 久我山 (35.6881,139.5993), 赤坂見附 (35.6770,139.7370): wait until the surroundings are loaded; zero console errors and page errors; AFTER: no sign object in the scene (also check the scene graph, not only the picture); the number of other props per kind within 150 m is the same as BEFORE or differs only by props that now stand where a sign stood (list the differences).
3. Pictures: one eye-level picture at 渋谷 and one at 久我山 from the same camera BEFORE and AFTER (viewport 800 x 450, deviceScaleFactor 1), sign in view BEFORE; LOOK at them with the Read tool; save them under ${SCR}/nss/ and return the paths.
4. Arrival: fast travel to 渋谷 and to 久我山 through the game's own interface code path (the same function the map uses) and one train ride ending at a station: no error, the walker stands on walkable ground, the camera is not inside a wall, the boarding button appears.
5. Walk away and back so that cells unload and load again (or call the same code path): zero errors.

Aim to be done within 45 minutes. RETURN: finished (true only if committed, merged, pushed and all tests pass), commit (short id on the work branch), pushed, files_changed, evidence (numbers of the tests, plainly), pictures (full paths), open (anything not done or doubtful; empty if nothing).`, { label: 'no-station-signs', phase: 'Remove', schema: OUT, model: 'opus' })
return r
