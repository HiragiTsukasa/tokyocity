export const meta = {
  name: 'item5-perf-ab',
  description: 'Quiet-machine A/B measurement of the published version against the verified item-5 code on phone settings: start time, main-thread work, frame time, memory, network; read-only towards the project',
  phases: [{ title: 'Measure', detail: 'one agent, alone on the machine: two worktrees, alternating runs, medians, where the extra cost comes from' }],
}
const SCR = '/tmp/claude-0/s/543019230490/scratchpad'
const OUT = { type: 'object', properties: {
  summary: { type: 'string' },
  table: { type: 'array', items: { type: 'object', properties: {
    metric: { type: 'string' }, place: { type: 'string' }, preset: { type: 'string' },
    published: { type: 'number' }, now: { type: 'number' }, unit: { type: 'string' }, change_pct: { type: 'number' }, runs: { type: 'number' }, spread: { type: 'string' }, within_bar: { type: 'boolean' } },
    required: ['metric', 'place', 'preset', 'published', 'now', 'unit', 'change_pct', 'runs', 'spread', 'within_bar'] } },
  bar_met: { type: 'boolean' }, misses: { type: 'string' }, causes: { type: 'string' }, cheap_fixes: { type: 'string' }, method: { type: 'string' }, doubts: { type: 'string' } },
  required: ['summary', 'table', 'bar_met', 'misses', 'causes', 'cheap_fixes', 'method', 'doubts'] }
phase('Measure')
const r = await agent(`You measure, carefully and honestly, how much heavier a browser game became. Your numbers decide whether a release goes out today, so a wrong number is worse than no number: test your measuring tool on a case with a known answer before you trust it, alternate the two versions, repeat, and report spreads.

THE GAME: "Tokyo Walk", a static no-build browser game (three.js r160, ES modules in js/, Web Workers, entry index.html), a walking simulation of the real Tokyo, in the git repository /home/user/tokyocity. The owner plays it on a smartphone; it must stay light there.
- PUBLISHED = origin/main (commit 74a3aff, query ?v=7).
- NOW = the verified code of roadmap item 5 (立体構造: viaducts, expressways, bridges, footbridges, decks, stairs, underpasses, retaining walls, platforms at real heights) = origin/claude/dazzling-albattani-mkq9ta at commit 246ce21 (query ?v=8). Its release gate passed tonight, but its load numbers were taken while four other jobs ran on the machine, and they show more triangles (+15 to +46 %), a slower start (+12 to +44 %) and more memory (+6 to +24 %). The earlier reports: /home/user/tokyocity/.github/dev-notes/progress/struct-verify.md, struct-fix-other.md, open-issues.md; README.md section 「処理の重さと通信量」.

YOUR TASK: a clean A/B measurement, PUBLISHED against NOW, on phone settings, on a quiet machine — you are the only heavy job now. Then say where the extra cost comes from.

RULES
- Read-only towards the project: no commit, no push, no edit in /home/user/tokyocity or in ${SCR}/wt/*. Your space: ${SCR}/perfab (make it). Two detached worktrees: git -C /home/user/tokyocity worktree add --detach ${SCR}/perfab/pub 74a3aff and ... ${SCR}/perfab/now 246ce21. Serve each on a free port of your own with a static server that sends no cache headers that differ between the two (same server program for both). Remove nothing but your own files; leave the worktrees in place at the end; stop your servers and browsers.
- The machine: 4 cores, 16 GB, no GPU (Chromium renders in software, so frame times are far above a phone's; only the RATIO between the versions means something, and more triangles cost more here than on a real GPU — say so wherever it matters). Check with uptime before every batch that the load average is below 1.5; if something else is running, wait and say so. ONE browser at a time, one page at a time.
- Every tool call must return within 4 minutes: start a batch in the background (nohup … &) writing results to files, and poll with sleep of at most 200 seconds. Cut long outputs (| cut -c1-200 | head -40).
- Playwright and Chromium are pre-installed: require('playwright') works from any directory and chromium.launch() needs no options; install nothing. Existing tools you may read and copy, not change in place: /home/user/tokyocity/.github/dev-tools/ (gates/, cells/, README files: boot, load numbers, phone emulation, walking by key or touch, the game's ready signals), ${SCR}/sv/tools (the verifier's tools of tonight: boots.py and the boot jobs), ${SCR}/fo/tools (the performance fixer's tools).
- Network: the game fetches map tiles, elevation tiles, building models and (NOW only) its own structure files. Both versions must see the same network: use the same cache or proxy set-up for both and say which (the gate tools have an HTTP cache under ${SCR}/gate/cache — read their README before using it; if you use it, warm it for both versions first and report cold-network numbers separately only if you can do them fairly). No personal data in any request; generic User-Agent apart from the phone emulation.

SETTINGS: iPhone emulation as the gate tools do it (viewport, touch, user agent), the game's quality presets 低 and 中 (the game picks its own default on a phone: say which one that is and measure it), real building models ON as on a phone by default, daylight. CPU throttling through CDP (Emulation.setCPUThrottlingRate) at 4x for the main-thread numbers, to stand in for a phone's processor; say if the workers are throttled as well or not (test it).

PLACES: 東京駅 (the start), 渋谷 (35.6580,139.7016), 新宿西口 (35.6905,139.6985), 秋葉原 (35.6984,139.7731), 世田谷の住宅地 (35.6460,139.6530), 奥多摩 (35.8090,139.0960).

MEASURE, each at least 3 times per version, alternating pub / now / pub / now …, fresh browser context every run; report median and min–max:
1. START: from navigation until the player can walk (the game's own signal), and until the surroundings are complete for the preset (the game's own "settled" state the gate tools wait for). At 東京駅 by a fresh start; at the other places by a fresh start with the game's saved position or by the map travel function right after the start (same way for both versions).
2. MAIN THREAD during the start and during a 60-second walk along a main street away from the arrival point (same route by coordinates in both versions): total time in tasks, number of tasks over 50 ms, the longest task (PerformanceObserver 'longtask' or a CDP trace — check the tool against a busy-loop of known length first).
3. FRAME TIME during that walk: median, 95th percentile, share of frames over 50 ms (requestAnimationFrame intervals).
4. WORKERS: CPU time of the tile worker and the cell worker for the arrival (the code has counters, or use CDP per-thread times); time from the arrival until the last cell of the preset's range is on screen.
5. MEMORY after the arrival has settled and after the walk: JS heap of page and workers (CDP), three.js renderer.info (geometries, textures, triangles, draw calls), and the bytes of the typed arrays held if the game counts them.
6. NETWORK at a cold start (empty browser cache) at 東京駅 and 渋谷: requests and bytes by kind (scripts, the game's own data files, map tiles, elevation, models).

THE BAR the coordinator set BEFORE seeing your numbers (mark each row; do not bend it):
- start until walkable, and until settled: median at most +15 % or at most +1.0 s, whichever is larger;
- main thread while walking: tasks over 50 ms per minute at most +20 % or +2, longest task at most +20 % or +30 ms; main thread during the start: total at most +20 %;
- frame time median and 95th percentile while walking: at most +20 % (software rendering: say how far triangles explain it);
- memory (page heap + workers + geometry) at 中: at most +15 %;
- network at a cold start: at most +1.0 MB.

WHERE IT COMES FROM: for every row outside the bar, find the cause with a profile or by switching parts off through flags the code already has or by timing its phases (structure files, js/structures.js, spans, stairs, platforms, lowways, wallfaces, deckcut, railhouses, plates, more script files at the start …): which part costs how much. Then list CHEAP FIXES you are confident of (what, where in the code, the gain you measured or expect, the risk) — do not make them; you are read-only.

Aim to be done within 80 minutes; if time runs short, 東京駅, 渋谷 and 世田谷 at 中 come first, then 低, then the other places. RETURN: summary (plain English, the verdict first), table (one row per metric, place and preset; change_pct = (now - published) / published * 100; within_bar by the bar above), bar_met (true only if every row is within the bar), misses, causes, cheap_fixes, method (how each number was taken, throttling, cache), doubts (anything that makes a number less trustworthy).`, { label: 'item5-perf-ab', phase: 'Measure', schema: OUT, model: 'opus' })
return r
