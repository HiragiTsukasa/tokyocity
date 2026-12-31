# Coordinator state (Tokyo Walk roadmap)

- 2026-12-23 19:20 UTC: roadmap 1-2 shipped. Commit 8a3aff3 on work branch and main; deploy run 51417514644 success;
  live files byte-identical; live touch walk OK (54.5 m, 63 calls); laxiel.com root still LOGIN.
- 2026-12-23 19:3x UTC: Workflow B (roadmap 3-4 terrain + water) launched.
  - script: /tmp/claude-0/s/543019230490/scratchpad/wf/terrain-b.js (copy: .github/dev-notes/workflows/terrain-b.js)
  - run id: wf_5edf7ab0-866, task id wzzezi1id
  - transcripts: /root/.claude/projects/-home-user-tokyocity/435895fa-f4e7-5925-8bc4-92e34a1798de/subagents/workflows/wf_5edf7ab0-866
  - agents: terrain-ground -> terrain-buildings -> terrain-water -> terrain-dependents -> 4 reviewers -> terrain-fix1 -> terrain-verify
  - agents commit WIP to the work branch themselves; hand-over logs in .github/dev-notes/progress/
  - resume after a limit: Workflow({scriptPath, resumeFromRunId:'wf_5edf7ab0-866'}) with the script UNCHANGED (prompts are resume-safe)
- On completion: read verify report, own checks (node --check, single ?v=5, screenshots), save reports to .github/dev-notes,
  commit, push work branch + main, wait for deploy, verify live (files, touch walk, root LOGIN), then write Workflow C (roadmap 5 structures).
- User decisions: one review round per stage (12/23); no routine reports; answer in Japanese when asked; tell when ALL done.
- 2026-12-24 04:41 UTC: wf_5edf7ab0-866 stopped by the the largest model usage limit during terrain-buildings (ground done). User switched to the standard model and said 再開して.
- 2026-12-24 04:51 UTC: CONTINUATION launched. script wf/terrain-b2.js (copy .github/dev-notes/workflows/terrain-b2.js, commit 4ee92fa), run id wf_5320ee77-cb0, task w91jzdh2x.
  order: terrain-buildings (lean finish) -> terrain-water -> terrain-dependents -> 4 reviewers -> terrain-fix1 -> terrain-verify
  resume after a limit: Workflow({scriptPath:'.../wf/terrain-b2.js', resumeFromRunId:'wf_5320ee77-cb0'}) with the script UNCHANGED.
- 2026-12-24: user asked why walls look so blurry (東京駅). Measured at 丸の内, preset mid, saver off: source photos 15-17 cm/px;
  in game walls 22 cm (0-40 m), 34 cm (40-100 m), 55 cm (100-250 m). Showing the source at full size looks almost the same close up
  (picture blur/cmp.png). Root fix = roadmap 6 (and 9 for landmarks): build walls from data, photos only for roofs / good faces.
- 2026-12-24 05:00 UTC: terrain-buildings (run wf_5320ee77-cb0) returned WITHOUT finishing: the harness relays only the user's latest message (the wall question) as "user request", and the agent took that as no go-ahead. terrain-water found the go-ahead in the transcript and works normally (lid approach confirmed).
  Fix: go-ahead quotes recorded in .github/dev-notes/decisions.md; open checks of the buildings stage in progress/terrain-buildings.md section 7 (must be covered by review / terrain-verify; otherwise run them before the release).
  LESSON for new workflow scripts: point CTX at .github/dev-notes/decisions.md for the go-ahead, and check results for "NOT finished".
- open issues to check before the release: .github/dev-notes/progress/open-issues.md (wavy tracks 市ケ谷/御茶ノ水, deck seams, streams, buildings checks)
- 2026-12-24 13:11 UTC: terrain-water DONE (HEAD 7f1f767, report reports/terrain-water.md). Mask instead of lid; 239 of 14,812 crossings blocked; boots 0 errors; longest step 4x throttle ~50 ms. Limits in its log section 7. terrain-dependents (a33062dbf259c365d) started 13:11.
- 2026-12-24 13:15 UTC: PREPARATION for roadmap 5 launched in parallel (no repo changes): script wf/structures-prep.js (copy .github/dev-notes/workflows/), run id wf_c83390ea-adf, task wvroh42ao; agents st-bridges, st-viaducts, st-levels -> outputs in st/<label>/ (decks.ndjson, places.json, LOG.md). Use their reports to write Workflow C (implementation of item 5) after items 3-4 are released.
- 2026-12-24 13:20 UTC: findings of the preparation agents worth keeping: (1) laser scan LAS class 3 = bare surface ON structures (track deck without trains/wires/roofs), class 2 ground;
  (2) prefecture set 13_brid_lod2 (2023) has the PIERS as own features (BridgeConstructionElement); (3) full raw OSM for Kanto can be downloaded:
  https://download.openstreetmap.fr/extracts/asia/japan/kanto-latest.osm.pbf (605 MB, ODbL) -> st/st-viaducts/dl/osm/kanto.osm.pbf . KEEP a filtered copy for roadmap 6-8 and 11-16
  (building:levels/colour/material, shops with brand and level, vending machines, street lamps, trees, crossings, entrances, indoor=*).
- draft of workflow C: wf/structures-c.draft.js (CTX + build() with finished flag; stage prompts to be written when the st-* reports are in).
- 13:22 UTC: kanto OSM extract hard-linked to scratchpad/osm/kanto-latest.osm.pbf (survives if the st-viaducts agent deletes its copy).
- draft of the roadmap 6 research workflow: wf/facade-prep.draft.js (fp-data, fp-photo, fp-draw, fp-join). Launch only after items 3-4 are released (usage), e.g. together with workflow C.
- 14:53 UTC: st-levels DONE (report reports/st-levels.md; journal wf_c83390ea-adf). I started its wall bake for all of Tokyo (st/st-levels/tools/bake_all.py -> walls_all/<x>_<y>.bin, resumable, 393 tiles, about 1.8 h of one core, log walls_all/run.log).
- 2026-12-24 17:20 UTC: st-bridges DONE (reports/st-bridges.md, 97.1 % of 1,830 km with heights). Wall bake for all of Tokyo DONE: st/st-levels/walls_all/*.bin, 393 tiles, 12,262 km, 21 MB (15.7 MB gzip), median 17 KB, p90 90 KB per tile; the big ones are mountain tiles (natural scarps: keep only walls near roads/houses).
- PLAN: as soon as st-viaducts reports, launch the data bake (stage "struct-data" of the draft of workflow C) as its own workflow that works in the scratch folder only (st/struct-data/), in parallel with review/fix/verify of items 3-4. Workflow C then starts with "Heights" and copies the files into the repo.
- 2026-12-24 18:33 UTC: st-viaducts DONE (reports/st-viaducts.md; 98.2 % of 2,996 km with heights). Workflow wf_c83390ea-adf complete.
- 18:33 UTC: launched the DATA BAKE workflow: script wf/structures-data.js, run ID wf_815acaec-1ec, task wautk4eyv (sd-levels, sd-shapes, sd-walls in parallel, then sd-join; scratch only, outputs st/sd-*/ and st/struct-data/out/). Resume after a limit: Workflow({scriptPath:'/tmp/claude-0/s/543019230490/scratchpad/wf/structures-data.js', resumeFromRunId:'wf_815acaec-1ec'}), script UNCHANGED.
- After it: copy st/struct-data/out into the work branch (only when items 3-4 are released), then launch workflow C WITHOUT its Data stage (data = report of sd-join).
- 18:40 UTC: FINAL script of workflow C: wf/structures-c.js (made by wf/mk_c.py from the draft; dry run OK): struct-heights -> [struct-shapes, struct-levels, struct-walls side by side in own checkouts st wt/<label>, trunk = origin work branch] -> struct-dependents -> 4 reviewers -> struct-fix1 -> struct-verify (v=5 -> v=6). BEFORE launching: items 3-4 released (v=5 live), st/struct-data/out/ copied into the repo and pushed to the work branch (incl. .github/dev-notes/structures-data.md).
- 2026-12-24 22:26 UTC: the container was restarted (disk kept, processes gone). Both workflows (wf_5320ee77-cb0 = task w91jzdh2x, wf_815acaec-1ec = task wautk4eyv) were resumed automatically with new agents that read their logs: terrain-dependents = agent-a22314a64e3fd2637, sd-walls = agent-aac6b90c9ef7eeb7f, sd-levels = agent-a35a9a76f4a33b263, sd-shapes = agent-ae47a9fa004765833.
- 2026-12-25 02:17 UTC USER RULE for progress reports: 「進捗報告は変化したものだけ教えて。なかったら変化なしでいい。懸念点や巻きや押しも変化のうちだから一応教えて」 -> only what changed since the last report, else 「変化なし」 alone; concerns and ahead/behind schedule count as changes.
- 2026-12-25 02:19 UTC: I STOPPED wf_5320ee77-cb0 (task w91jzdh2x) because the dependents stage kept polishing after "DONE"; took over its last tested fix (td/stage8 js/traffic.js), 4 boots 0 errors, commit 0973e26. Its report = .github/dev-notes/progress/terrain-dependents.md.
- NEXT: script wf/terrain-b3.js (4 reviewers with the open points named -> terrain-fix1 -> terrain-verify), launched with resumeFromRunId wf_5320ee77-cb0 (buildings and water come from the cache). Never resume terrain-b2.js again.
- 2026-12-25 02:21 UTC: LAUNCHED terrain-b3.js: task wbj9um21n, run id wf_5320ee77-cb0 (same id). Resume after a limit: Workflow({scriptPath:'/tmp/claude-0/s/543019230490/scratchpad/wf/terrain-b3.js', resumeFromRunId:'wf_5320ee77-cb0'}), script UNCHANGED.
- 2026-12-25 04:21 UTC: REVIEW of items 3-4 done: 37 findings (1 critical, 17 major, 19 minor), saved in .github/dev-notes/progress/review-3-4.md. I stopped the single fixer and split the fixes over FOUR fixers side by side (own checkouts scratchpad/wt/fix-ground, fix-tracks, fix-models, fix-loading; trunk = origin work branch), then terrain-verify.
- 04:27 UTC: LAUNCHED wf/terrain-b4.js: task w4v8hb62n, run id wf_5320ee77-cb0 (same id). Resume after a limit: Workflow({scriptPath:'/tmp/claude-0/s/543019230490/scratchpad/wf/terrain-b4.js', resumeFromRunId:'wf_5320ee77-cb0'}), script UNCHANGED. Never resume b2 or b3 again.
- sd-walls DONE (03:24 UTC, report reports/sd-walls.md); sd-shapes still running, then sd-join.
- 2026-12-25 ~06:55 UTC: user asked whether the largest model instead of the standard model changes accuracy/speed (usage does not matter to them). Facts: the notice of 12/24 04:41 said "the largest model limit, resets Dec 29, 8pm (UTC)" = 12/30 05:00 JST; own records (wf/speed.py): long answers the largest model 102 tok/s, the standard model 125 tok/s (median), 51 % of the agents' time is tools/tests. Proposed: session stays on the standard model, only the hard stages (item 5 onward) with agent opts model:'the largest model', first a small trial whether the largest model works at all; WAIT for the user's yes before using model:'the largest model'.
- 2026-12-25 ~06:50 UTC: USER WANTS A NOTIFICATION WHEN ITEM 5 STARTS: before launching wf/structures-c.js call PushNotification (Japanese, one line: 3・4番を公開した、5番に入る). Then start without waiting, unless the user said 待って (they may want to switch the model first). Estimate given: tonight 22:00-01:00 JST, at the latest the morning of 12/26.
- 2026-12-25 06:57 UTC: WEEKLY LIMIT: 92 % used (list_events kinds rate_limit_event: seven_day utilization 0.92, resets 12/29 20:00 UTC = 12/30 05:00 JST; the separate the largest model limit is at 100 %, same reset; usage credits are OFF). Yardstick wf/burn.py: 1 % = about $16.5 at list prices, all agents together used 3 % per hour. -> STOPPED the data bake wf_815acaec-1ec (task wautk4eyv) at 06:57 to leave the rest for publishing items 3-4. Its long run (all.sh chains, work/all12.out) goes on without an agent. Resume the bake after 12/30 05:00 JST: Workflow({scriptPath: wf/structures-data.js, resumeFromRunId:'wf_815acaec-1ec'}) unchanged; sd-shapes continues from its LOG.md. SAVE st/sd-*/out + LOG.md to the work branch (.github/dev-notes/struct-wip/) because the container may be reclaimed.
- Phone notification: PushNotification said "Mobile push requested.", did not arrive while the app was open. Second test about 07:02 UTC with the app closed. If that fails too: iPhone Settings > Notifications > Claude, focus mode; else offer e-mail.
- 07:05 UTC: PLAN until the limit: let the four fixers of b4 end (they were told about 3 h, so 07:30-08:20 UTC). When all four are back, or at 08:20 UTC, or when wf/left.py says 95.8: TaskStop w4v8hb62n (b4; its long final check must not run), `python3 -I wf/mk_b5.py <left %> "<hours>"` (reads their reports from the journal) and launch wf/terrain-b5.js (one lean release gate). After PASS: push main, check the live site, README, notes. The results for item 5 are saved in .github/dev-notes/struct-wip (commit d0949fd); copy st/sd-shapes/out again when all12 has ended.
- 07:0x UTC: the second test notification ARRIVED (app closed). PushNotification works; it may not show while the app is open. Use it right before item 5 starts (earliest 12/30 05:00 JST).
- the user: notifications may be sent at any hour, they can answer any time
- 08:22 UTC: fix-models is back (all 8 done); fix-ground, fix-tracks, fix-loading are in their last checks (35-36 of 37 done; left: brooks beside their valley = open-issues 11, tree density 12, edge at 上野駅公園口 13, slab at お台場 14). Waiting until 08:38, then b5. The long data run (all12) stopped at its test step: 1 of 4,679 tests failed, see st/sd-shapes/work/test.log; check and contradictions still to run (`out/dev-tools/all.sh check`).
- 08:35 UTC: THE WEEKLY ALLOWANCE IS BACK (seven_day 0.01, the largest model.00 at 08:33:57; five_hour 0.05, resets 12:40 UTC) although the reset was announced for 12/29. So: no lean check, no pause any more.
  * Workflow b4 stopped after all four fixers had returned (its heavy check was replaced). RUNNING: wf/terrain-b5.js = one release gate with the full list (blocks A and B), run wf_1b88c5ef-108, task wmlvpg30z. Resume: Workflow({scriptPath:'.../wf/terrain-b5.js', resumeFromRunId:'wf_1b88c5ef-108'}), script UNCHANGED.
  * RUNNING again: wf/structures-data.js, run wf_815acaec-1ec, task wrotq1582 (sd-shapes finishes, then sd-join).
  * After PASS: release 3-4 (push main, live check, README, notes). After sd-join: copy st/struct-data/out into the repo, push, PushNotification, start item 5 (wf/structures-c.js). Expected this evening (UTC 13-16).
- 11:48 UTC: gate b5 PASS on 1fe1fc4 (work branch). Repeating what was not repeated after the last ground changes (rel/again.sh -> rel/out, pictures rel/shots, snapshot rel/v5). Then: push main, wait for the deployment, live check, remove the fixers' worktrees, task #17 done.
- 12:15 UTC: ITEMS 3-4 PUBLISHED: main = 29bf321 (?v=5), deployed, 34 changed files byte-identical on the site, touch walk on the live site ok, top page still LOGIN. Fixers' worktrees removed. Task #17 done.
- 12:25 UTC: RUNNING: wf/cell-worker.js (start and streaming light again: cells built in a worker, same results; then its own gate; branch wt-cell-worker, checkout wt/cell-worker, based on main). When its gate says PASS: I publish that branch alone (git push origin wt-cell-worker:main after fast-forward check), live check. Then struct-heights / struct-merge take it over.
  wf/structures-c.js REWRITTEN (12-25): heights -> struct-merge (joins the cell worker) -> shapes | levels | walls -> dependents -> 4 reviewers -> fixers per area -> verify. Still needs: st/struct-data/out in the repository (from sd-join), then PushNotification, then launch.
  After that alongside: wf/facade-prep.draft.js (roadmap 6 preparation).
- facade-prep.js is ready (final); launch together with item 5

## 2026-12-25 13:00 UTC (22:00 JST) — owner's report: slab in the air at 久我山駅
- Owner (21:35 JST, with screenshot ${SCR}/kg/owner_kugayama.png): 「久我山駅、天板みたいなのがある。おかしい 他にも造形としておかしな部分あると思うから きちんとリアルと瓜二つにして」. Owner switched the session model to the largest model (/model) before that message -> agents inherit it from now on; commit trailer is now "Co-Authored-By: Claude the largest model <noreply@anthropic.com>".
- Cause found (kg/ray.js, kg/ray_all.json): PLATEAU models of the platform shed and the station building over the tracks are "opened as a whole" (js/plateau.js CANOPY_* rules, `whole`, about line 1463; clearance() about line 1972): what is left is a plate without posts or walls, underside 5-6 m (shed) and 9-10 m (station building) above the ground, band 110 m x 20 m along the Inokashira line. Same rule for arcades and decks -> all over Tokyo.
- NAME COLLISION to settle when the struct data is copied into the repo: cell-worker created js/levels.js (levels of water/tracks/beds/streets), sd-join ships a reader js/levels.js too -> rename the struct reader to js/structlevels.js in st/struct-data/out (imports, tools, tests, doc), run its test.mjs again.
- 13:10 UTC launched wf/shapes.js (run wf_b78e9d4c-7ea, task wezrxt26n): audit-air | audit-eye-rail | audit-eye-city (the standard model) -> audit-join (the standard model) writes ${SCR}/audit/REPORT.md + for-<label>.md; in parallel roofs (the largest model, checkout ${SCR}/wt/roofs, branch wt-roofs, no push) -> roofs-gate (the standard model). After roofs-gate PASS: coordinator checks fast-forward/merge with main, quick checks, publishes as small release, live check.
- MODELS: the largest model weekly scope (usage scope 264d05e766ec in rate_limit_event) is small: about $500 a week at list prices; 2 % used in the first 25 min of the coordinator alone. All agents get model 'the standard model' explicitly except: roofs, struct-shapes, review:fidelity of item 5 (the largest model). Watch the scope at every check; at 80 % send a PushNotification asking the owner to switch the session back to the standard model (otherwise the session and the hourly auto-resume stop when the scope is used up).
- structures-c.js updated: trailer the largest model, CTX paragraph SHAPE AUDIT AND ROOFS (agents read ${SCR}/audit/for-<label>.md), MODEL map, reviewers get REPORT.md.

## 2026-12-25 14:30 UTC — usage plan, cell-worker PAUSED
- Scheduled check 14:23: all six agents active, but: five_hour 0.50 (window 12:40–17:40 UTC), seven_day 0.13, the largest model scope 0.08; machine load 23–31 (eight browsers).
- Measured with wf/burn2.py (last 75 min, list prices): roofs (the largest model) $18.4/h, sd-join $12.7/h, cell-worker $11.8/h, audit-air $6/h, audit-eye-rail $4.9/h, audit-eye-city $3/h, main $2.2/h = $59/h.
  Yardsticks: five-hour window 100 % ≈ $219 (1 point ≈ $2.2) -> sustainable fleet ≈ $43/h ≈ 3.5 the standard model agents or roofs + 2 the standard model. Weekly 1 % ≈ $16.5; 87 % left = about 34 h at the five-hour cap -> enough for roofs, cell worker, audit and item 5 until its release, NOT for roadmap 6 (weekly reset 12/29 20:00 UTC = 12/30 05:00 JST).
- Without a change the five-hour window would have been used up at about 16:15 UTC and ALL agents would have died 85 min before the reset. Decision: STOPPED the cell-worker workflow (task w6b1lilq6, run wf_87104c90-974) at 14:30, right after the agent's own context summary (saved: cw/HANDOVER-summary.md, 42 KB; pending tasks 1–7 in its section 7). Its rest is measuring and verifying, which needs a quiet machine anyway. Worktree wt/cell-worker: tip cc5b45a (pushed to the remote work branch), uncommitted: index.html (4 modulepreload links) and js/cellworker.js (13 bare imports) = pending task 1, unfinished, not booted.
- RESUME the cell worker after 17:40 UTC: Workflow({scriptPath: wf/cell-worker.js, resumeFromRunId: 'wf_87104c90-974'}) with a hand-over paragraph at the top of the cell-worker prompt (read cw/HANDOVER-summary.md first; machine quieter now; roofs lands first or later: section 6 of progress/cell-worker.md). Check model: 'the standard model' on both agents.
- Item 5 (structures-c.js) starts only after 17:40 UTC (02:40 JST), later than told to the owner (23:30–01:00 JST): tell them. sd-join may go on polishing until then; if the window gets tight (check 16:23), stop sd-join first (its pack of 14:05 in st/struct-data/out is complete and tested).
- Fleet rule from now on: at most about $43/h in sum (see yardstick); gates and parallel phases one after the other, facade-prep only when a slot is free.

## 2026-12-25 15:45 UTC — audit DONE, roofs agent PAUSED until the window reset
- 15:40: five_hour 0.85 (reset 17:40 UTC), seven_day 0.17, the largest model scope 0.14. Measured: 1 five-hour point ≈ $1.9 (window ≈ $190–220). Left ≈ $27: enough for ONE the standard model agent until 17:40, not for roofs (the largest model, $21/h) as well.
- AUDIT FINISHED 15:42 (audit-air, audit-eye-rail, audit-eye-city, audit-join all returned finished): audit/REPORT.md (42 KB, 31 kinds), audit/findings.json, audit/for-<owner>.md for roofs, struct-heights, struct-shapes, struct-levels, struct-walls, struct-dependents, bug-now, roadmap-6/8/9/10.
- STOPPED the shapes workflow (task wezrxt26n, run wf_b78e9d4c-7ea) at 15:42 to keep sd-join alive (it is in the middle of a new step `descend.py` of the levels stage: ways and expressway ramps that end metres above the ground; its context is worth more right now).
  roofs state: branch wt-roofs tip f24bac7 (clean tree), hand-over log .github/dev-notes/progress/roofs.md (entry 15:40 lists what remains: tables, sheets, costs, notes, merge, report). It was still analysing detector results (上野: ownless 1, far 2; tool roofs/tmp/t25.mjs).
  Saved for the successor: roofs/handover/summary.md (its own context summary of 15:29) and roofs/handover/last-steps.md (its 54 steps after that).
  I restarted its two machine runs WITHOUT an agent at 15:44 (they were killed by the stop): roofs/tmp/run_final.sh (pictures after2, walks, boots, late, textured; progress roofs/out/final/queue.log, stdout roofs/out/final/coordinator_run.out) and run_det2.sh over the 80 audit places (roofs/out/det_audit.ndjson; the part from before the stop is det_audit.part1.ndjson). They test commit f24bac7.
- RESUME after 17:40 UTC with a NEW script wf/shapes-roofs2.js (roofs successor on the standard model, then roofs-gate on the standard model; the audit part is finished, so no resumeFromRunId).
- Still stopped: cell-worker (see 14:30). Running: only sd-join (wf_815acaec-1ec).
- 15:47 UTC: READY for 17:41: wf/shapes-roofs2.js (roofs-2 then roofs-gate, both the standard model, fresh run) and wf/cell-worker-2.js (cell-worker-2 then gate, both the standard model, fresh run); generators wf/mk-roofs2.mjs, wf/mk-cw2.mjs; copies in wf/keep/. sd-join: if its workflow died at the limit, resume with the UNCHANGED script and resumeFromRunId 'wf_815acaec-1ec' (it reads st/struct-data/LOG.md).
  The coordinator itself cost $24/h while active (context 274k tokens): few, large steps; no big outputs into the context.
  Audit headline for the owner: 31 kinds; plates in the air at about 240 of 650 stations (484 plates); tracks into closed real buildings at 120–150 stations, into invented blocks at 55–60; flat lids on houses where PLATEAU is LOD1; decks without piers; grass cliffs; subway entrances as mini towers; skyline cut at 425 m. Copy audit/REPORT.md to .github/dev-notes/shape-audit.md with the next commit.
  Leftover roofs kinds after the small release (J05 elevated, J06, J15, perhaps J14/J17/J24): plan as an extra builder of item 5 ("struct-roofs") once roofs-2 has written "What comes next" in .github/dev-notes/roofs.md.

## 2026-12-25 16:16 UTC — OWNER: 「通知はなしで。順次5番を進めて」
- No PushNotification when item 5 starts (the earlier wish for it is withdrawn). Go on with item 5 step by step as soon as it is possible (data in the repo, usage window).
- The 17:41 reminder text is changed accordingly. Nothing else changes: roofs release first as its own small release, cell worker resumed, item 5 starts when sd-join's data is in.

## 2026-12-25 17:42 UTC — new five-hour window: roofs-2 and cell-worker-2 LAUNCHED
- sd-join survived the old window (only $8 in its last hour) and is in its second full rerun of the chain (started 17:08; new modules descend.py and joints.py of the levels stage); after it: pictures, LOAD, documents, tree.sh, tests, report. Expected end about 19:00 UTC. The roofs machine runs finished at 16:12 (queue finished; detector finished).
- LAUNCHED 17:42: wf/shapes-roofs2.js = task wfjp181k7, run wf_71c5da5f-4ea (roofs-2 then roofs-gate, the standard model); wf/cell-worker-2.js = task w00valj9b, run wf_dff12c4e-53a (cell-worker-2 then cell-worker-gate, the standard model).
- Next: when sd-join returns -> data into the repo (rename js/levels.js of the struct readers to js/structlevels.js: the cell worker has its own js/levels.js), commit, push work branch, launch wf/structures-c.js WITHOUT a notification (owner 16:16 UTC). When roofs-gate returns PASS -> publish wt-roofs to main as the small release, live check, tell the owner.

## 2026-12-25 19:27 UTC — DATA IN THE REPO, ITEM 5 LAUNCHED (no notification, as the owner asked)
- sd-join returned 19:12 (workflow wf_815acaec-1ec completed; its report: st/struct-data/REPORT-join.txt). out/ copied into /home/user/tokyocity after a fast-forward to the remote work branch (wt-cell-worker as of 347253a); struct-wip removed; notes added (decisions.md in Japanese, shape-audit/, workflows/). Test in the repo layout: 10,282 of 10,282. `?v=6` in comments of the readers changed to `?v=N` (one version check stays clean: 158 × ?v=5).
- Commit 6abf0f1 "Structure data for roadmap 5 and the shape audit" pushed to the work branch (NOT main). From now on wt-cell-worker can no longer be pushed there fast-forward: expected.
- LAUNCHED 19:27: wf/structures-c.js = task wdrzzcr82, run wf_8b2f859b-dd5. First agent struct-heights (the standard model) in /home/user/tokyocity. Do NOT commit in /home/user/tokyocity while it works (notes wait in wf/).
- Running now: roofs-2 (wfjp181k7 / wf_71c5da5f-4ea), cell-worker-2 (w00valj9b / wf_dff12c4e-53a), struct-heights (wdrzzcr82 / wf_8b2f859b-dd5). All the standard model. Budget rule: sum at most about $40/h; when the three builders of item 5 start (struct-shapes on the largest model), nothing else heavy may run.
- TO DO when roofs-2 has written "What comes next" in wt/roofs/.github/dev-notes/roofs.md: plan the leftover roofs kinds (J05 elevated tracks through closed buildings, J06 tracks and streets through invented blocks, J15 arcades the models lack, …) as an extra builder of item 5 or a second roofs round.

## 2026-12-25 20:46 UTC — THE MACHINE RESTARTED (cause unknown); all three workflows resumed by themselves
- Uptime before: about 22 h 20 min (booted 12/24 22:26 UTC). Load was 18-21 with three agents and their browsers; memory was not measured, so running out of memory is possible but not shown. From now on wf/memlog.txt gets one line every 30 s (wf/memlog.sh, started detached by me; start it again after a restart).
- Nothing lost on disk: git fsck clean, no lock files, scratch files and both worktrees there. Lost: the agents' contexts and their background runs. New agents started at 20:46 with the same labels: roofs-2:2 (afdde7f…), cell-worker-2:3 (a44d044…), struct-heights (ac24b11…). struct-heights committed the unfinished files of its predecessor (d8c689d) and noted the restart in its hand-over log.
- BEFORE the restart: roofs-2 pass 1 returned 19:51 finished=false ("can go to the gate", 484 → 17 unsupported plates on the audit's detector; open: 10 small tram-stop roofs, 12 roofs with posts under a part only, J17 39 cases need the piers of item 5, time at 東京 11.3 ms). cell-worker-2 passes 1 and 2 returned finished=false only because the roofs release is not on main yet (plus: photo upload step 66-77 ms on the software GPU; start not faster when the workers are slowed too).
- Usage 20:24 UTC: five-hour window 25 % (resets 22:40 UTC), week 22 % (resets 12/29 20:00 UTC; +5 % in 4.7 h with three the standard model agents → the week, not the window, is what limits us: about 73 h of this fleet), the largest model scope 16 %.
- ORDER stays: roofs gate → I publish roofs → cell worker merges it (its gate waits 40 min per pass, three passes) → I publish the cell worker. Item 5 runs beside them.

## 2026-12-25 21:20 UTC — ITEM 5 GETS ONE MORE BUILDER; the swap waits for the end of struct-heights
- WHY: three kinds of the audit had no owner (bug-now: J27, J28, J30) and the roofs release leaves kinds that need the heights and piers of item 5 (J05 viaduct stations, J06 invented blocks at tracks, J17 pieces over streets, J24 streets into closed buildings, J26). Also: the old text of struct-merge waits for the cell worker's gate, which itself waits for the roofs release → would stall item 5 for hours.
- PREPARED, NOT ACTIVE: wf/structures-c.next.js (made by wf/mk-c-next.py from structures-c.js; dry run wf/dry-c.js: the call of struct-heights is byte-identical, so its result stays cached). Changes, all in calls after struct-heights: a note LATE in every later prompt (machine restarted, at most two browsers per agent; order of the two small releases; who merges origin/main; audit kinds taken over); struct-merge does not wait for the cell worker's gate and does not merge origin/main; struct-shapes asks "does a model hold this platform roof" through one function; struct-walls also takes J27 and J28; NEW struct-roofs after the three builders (alone in /home/user/tokyocity: joins the three checkouts, merges the roofs and cell-worker releases, then J05, J17, J06, J24, J26, J30, rest of J01); struct-dependents starts from that; review and fix get an area "stations"; at most three fixers at a time; the gate at the end runs the air sweep and checks that origin/main is contained. J15 → roadmap 8, J31 → roadmap 6.
- HOW TO SWAP (do it when wf_8b2f859b-dd5/journal.jsonl shows "label":"struct-merge" started; a background watcher tells me): 1. TaskStop wdrzzcr82 (needs ToolSearch select:TaskStop). 2. cp wf/structures-c.js wf/keep/structures-c.old.js; cp wf/structures-c.next.js wf/structures-c.js; copy it to .github/dev-notes/workflows/ only when nobody works in /home/user/tokyocity… (struct-merge works there: leave the copy for later). 3. Workflow({ scriptPath: wf/structures-c.js, resumeFromRunId: 'wf_8b2f859b-dd5' }). 4. Check in the journal that struct-heights came from the cache and struct-merge started with the new text (prompt contains "UPDATE OF 2026-12-25 21:15").
- If struct-merge or even the three builders have already run a while under the OLD text when I notice: struct-merge old text is harmless if it has finished (swap then: its result is NOT cached under the new text → it would run again; acceptable, it is short). If the three builders have started long ago: do NOT swap (it would throw their work away); instead run struct-roofs as a workflow of its own between that workflow's end and the release… better: stop only after weighing the loss.
- Usage note: with the extra builder item 5 costs about $800 at list prices from here; week left about 77 % ≈ $1,270 → enough with about 15 % to spare; if my estimate is 30 % too low, the allowance ends during the fix or verify stage and the work pauses until 12/29 20:00 UTC. Tell the owner at the next progress report.

## 2026-12-25 23:36 UTC — ITEM 5: SCRIPT SWAPPED AT THE BOUNDARY struct-heights -> struct-merge
- struct-heights returned finished=true at 23:35:02 (HEAD e12e6fe pushed to the work branch; wt-cell-worker merged up to 739ee82; 98.4 % of 29,272 points within 0.3 m of the data; its own tool isect.js had a fault, earlier "0 models over a deck" numbers invalid, corrected). Open points handed to the next agents are in its report (journal of wf_8b2f859b-dd5).
- Old workflow task wdrzzcr82 stopped at 23:35 (struct-merge had run 20 s under the old text); `wf/structures-c.js` is now the extended script (old one: `wf/keep/structures-c.old.js`); resumed as task **wl0n33oiu**, same run id wf_8b2f859b-dd5. Checked: no second start of struct-heights (cache hit), struct-merge started with the new text (agent ab50a221dee06b839, prompt has "UPDATE OF 2026-12-25 21:15").
- Still to copy into the repository when nobody works in /home/user/tokyocity: wf/structures-c.js -> .github/dev-notes/workflows/.
- roofs: builder finished=true at 22:01 (tip b49dbf8), roofs-gate running since 22:01 (has set query version 6, fixes posts/portals itself). cell worker: builder pass 3 returned 22:17 (merge with roofs open), cell-worker-gate running since 22:17 (waits for origin/main to move, 3 passes of at most 40 min each).
- Usage 22:23 UTC: five-hour 41 % (window ends 22:40), week 24 % (+1 %/h), the largest model scope 17 %.

## 2026-12-26 00:48 UTC — ROOFS RELEASE PUBLISHED (v=6), main = 1f52d84
- roofs-gate returned PASS at 00:35 (workflow wfjp181k7 / wf_71c5da5f-4ea finished). The gate fixed three faults itself (posts above the roof at 東村山/上石神井, posts through a roof at 仙川, portals across the carriageway at 小岩/大森).
- My own checks before the push: fast-forward of 29bf321, clean tree, 87 x ?v=6 and nothing else, no workflow/CLAUDE.md change, no private strings; pictures at 久我山 from four camera positions on v5 and v6 (rel/next/pre/kuga_v5_top_v6_bottom.png): slab gone, station building over the tracks with windows on columns, shed on posts.
- Pushed 00:41:40 (git push origin wt-roofs:main), deploy run 51872389206 success at 00:42:26.
- Live: 25 of 25 changed files identical to the commit, index.html has only ?v=6, top page laxiel.com unchanged (sha 3233e0c347936e30, 2,480 bytes, LOGIN), notes/CLAUDE.md/README.md/.git/workflow 404; phone boots at 東京駅 (title, start button, touch walk 53.7 m) and 久我山 (autostart, 55.0 m): 0 errors, 0 failed requests; the 4 warnings are the test browser's "GPU stall due to ReadPixels" from my screenshots.
- Tools for the next releases: rel/next/livefiles.sh <checkout> <old> <new>, rel/next/livewalk.js <tag> "<query>" [settle s].
- Open after this release (owners): J05/J06/J17/J24/J26/J30 -> struct-roofs of item 5; J15 -> roadmap 8; J31 -> roadmap 6; 東京: longest step for one model 9.0 ms (aim 8).
- NEXT: the cell-worker gate (task w00valj9b) should now see origin/main moved, merge it and finish; then publish wt-cell-worker (must contain 1f52d84; version 7). Task #25 completed.

## 2026-12-26 03:00 UTC — ITEM 5: struct-merge DONE, THE THREE BUILDERS RUN
- struct-merge returned finished=true at 02:43 (work branch 044b96f, pushed; query version 7 in 183 places; contains wt-cell-worker 57ec4d5 and with it the published roofs release 1f52d84). Its report: .github/dev-notes/progress/struct-merge.md (sections A to F = interface for new builders). Start cost against the cell worker alone: 東京 -1..+2 %, 渋谷 +6..+8 % (allowance 10 %, "treat it as mostly used"). Conflicts with roofs in js/openings.js and js/plateau.js settled (a model over tracks is judged by its height over the measured deck; stations on viaducts keep rooms and walls; 葛西 and 石神井公園 had turned into roofs on 81 and 65 posts in its first version, put back). Not run on the merged code: the air sweep, the roofs train rides, a real phone.
- Started 02:43: struct-shapes (a11f63d…, checkout wt/struct-shapes), struct-levels (af38242…, wt/struct-levels), struct-walls (aa9589b…, wt/struct-walls), all from 044b96f. Nobody works in /home/user/tokyocity until struct-roofs starts, so wf/structures-c.js (the extended script), wf/keep/mk-c-next.py and wf/dry-c.js were copied into .github/dev-notes/workflows/ now.
- cell-worker-gate (task w00valj9b) still running at 02:57: it merged main 1f52d84 as 53cb610, added 57ec4d5 (station name signs before the street furniture of far cells; air sweep waits for the props), is repeating its lanes; one check (double tap on the map) failed once and is being measured against the roofs release (0 missed of 48 on each side in the calm setup). Anything it commits after 57ec4d5 reaches item 5 through struct-roofs PART 1 (merge of origin/main once I have published the cell worker).
- Usage 02:57 UTC: five-hour 38 % (window ends 03:40), week 29 % (+5 % in 4.5 h), larger-model scope 20 %.
- Told the owner at 10:03 JST (question 「どれくらいかかる」): cell worker release around midday to early afternoon 12/26 JST; item 5 done about the night of 12/27 JST; the whole roadmap 6 to 8 weeks.

## 2026-12-26 03:16 UTC — CELL WORKER RELEASE PUBLISHED (v=7), main = 74a3aff
- cell-worker-gate returned PASS at 03:05 (workflow w00valj9b / wf_dff12c4e-53a finished). It merged main 1f52d84 (roofs), moved the planning of the roofs' posts into the helper worker (0.6-1.1 s of main thread at 東京 -> about 30 ms), put station name signs first, made the helper worker ask again after a late timer. Its own numbers: start until one can walk, main thread, phone profile: 東京 2.41 -> 0.69 s, 八王子 1.96 -> 0.64 s; map work per new cell on a walk with the CPU 4 times slower 119-141 -> 17-18 ms; upkeep of real models: no gain; nothing measured on a real phone; "double tap zooms the map" failed in 2 of 5 runs, counted as load (66 double taps side by side on each version missed none; map code unchanged).
- My checks before the push: tip 74a3aff, clean tree, fast-forward of 1f52d84 (23 commits), 161 x ?v=7 and nothing else, .github/workflows and CLAUDE.md unchanged, no private strings, 52 scripts pass the syntax check, after 57ec4d5 only notes/tools/README changed; pictures at 久我山 from four positions v6 against v7 (rel/v7/pre/kuga_v6_top_v7_bottom.png): same shapes; local boot through the title screen with a touch walk at 東京駅: 54.3 m, 0 errors.
- Pushed 03:10:17 (git push origin wt-cell-worker:main, 1f52d84..74a3aff), deploy run 51888504060 success at 03:11:30.
- Live: 44 of 44 changed files identical to the commit, index.html has only ?v=7, top page laxiel.com unchanged (http 200, 2,480 bytes, sha 3233e0c347936e30, LOGIN), notes/CLAUDE.md/README.md/deploy.yml/.git 404; phone boots at 東京駅 (title, start, touch walk 54.5 m) and 久我山 (autostart, 18.2 m, stopped by the fence along the tracks; the same start on v6 and v7 locally: 17.3 m and 20.2 m): 0 errors, 0 failed requests, versions seen: 7.
- My tool kg/pics.js read W._wanted, which the new world.js no longer has; made tolerant.
- Item 5: the work branch holds 57ec4d5 (same game code as 74a3aff; the rest is notes, tools, README). struct-roofs PART 1 merges origin/main = 74a3aff. Task #23 completed.

## 2026-12-26 08:40 UTC — ITEM 5: FIRST PASSES OF WALLS AND SHAPES RETURNED "NOT FINISHED", SECOND PASSES RUN
- Run wf_8b2f859b-dd5 (task wl0n33oiu) still running. Journal: struct-walls pass 1 ended 07:53 UTC (finished:false,
  tip cf6d586), struct-shapes pass 1 ended 08:10 UTC (finished:false, tip 89cf588); second passes started at once:
  struct-walls:2 = agent ae5dc6a646fefeac2, struct-shapes:2 = agent ae01864e189a1c5e1 (the largest model).
  struct-levels pass 1 (af382422f1e35bb0d) still running (final measurements at 08:33).
- The three builders merge each other through origin/claude/dazzling-albattani-mkq9ta (89cf588 holds all three up to cf6d586).
- Open after pass 1 (from the returned "open" texts; full texts in the journal lines 10 and 12):
  walls: pits before ~24 of 1,107 bridge heads; 奥多摩 bot 2 stalls (1 allowed); triangle limit 20,000 broken at
  麻布 33,822 and 田園調布 22,266; 赤坂見附 no wall; 上野 points 10e/13; J08 21,766 undrawn step samples left (49,042);
  J27 streak pixels 1,168 -> 458.
  shapes: J16 (pavement roofs / raised walkways as solid walls) not built -> open-issues item 19; sign gantries not built;
  J07 110 plates/69,734 m2 -> 58 plates/2,533 m2; ~400 measured piers inside carriageway bands; street bot A on the
  merged tree fails at 銀座 (4), 西新宿 (3), 歌舞伎町 (2) at fences and level edges; 中目黒 boot view 80-83 -> 91-101 draw calls.
- Usage at 08:37 UTC: five-hour window 72 % (ends 08:40 UTC), seven_day 41 % (29 % at 02:57 -> ~2.1 %/h with the three
  builders, one of them on the larger model), larger-model scope 36 % (20 %). New estimate: item 5 ends at ~75-80 % of the week.
- Told the user at 17:40 JST (their "進捗報告"): the above in plain words; completion of item 5 now late night 12/27 to
  early morning 12/28 JST.

## 2026-12-26 10:05 UTC — ITEM 5: ALL THREE BUILDERS IN THEIR SECOND PASS
- struct-levels pass 1 ended 09:17 UTC (finished:false, merge 7f323b2; journal line 14): stairs, escalators, lift shafts,
  footbridge girders, underpass ramps, tunnels, underground station entrances (closed gate at the foot), walking on levels.
  Real player at 79 places: 4,646 walks, 93.1 % arrive, 4.4 % fail; crossing bot 33,577 walks, 99.6 % walkable.
  Open: decks/stairs ending at buildings (need item 11: 立川, 上野駅前, 大崎, 汐留, 多摩センター, 四ツ谷, 王子), open point 16
  (lower of two stacked streets: no level in the data), 代田橋/道玄坂/目黒 underpasses still filled, J09 (銀座四丁目 44 left).
  struct-levels:2 = agent aa869b41b29c345f1 (started 09:17 UTC).
- Second passes so far by commit message (no final numbers yet): walls 6011871/946cd62 (abutments under bridge ends,
  triangle limit kept), shapes bedf7c0 (raised walkways of the real models are no walls across what lies below = J16 begun).
- Usage 10:03 UTC: five-hour 24 % (new window to 13:40 UTC), seven_day 44 %, larger-model scope 41 %.
- Told the user at 19:05 JST (their "進捗報告").

## 2026-12-26 10:45 UTC — USER DECISIONS: STATION MATERIAL READING ADDED; MODEL MIX FROM ITEM 6 ON
- User (19:2x JST): proposed reading pictures/maps of all stations to get their layouts; asked whether it takes long.
  I answered: possible, about +3 days; sources = operators' station maps, ja.wikipedia "駅構造", free photos (Commons);
  no Street View; operators' sites only where terms allow; facts only, no pictures copied. User (19:4x JST): 「追加はしたい」.
  -> recorded in README roadmap ("外装と並行して進める準備") and decisions.md, commit 9724770 on the work branch.
- User asked about models ("is the lightest model ok where it fits, need not all be the standard model/the largest model?"). Told them the plan, applied from item 6:
  the largest model = shape-critical building + fidelity review; the standard model = implementation, merges, reviews, final verification;
  the lighter model = narrow fixes, running fixed test suites and tabulating, tools, docs; the lightest model = bulk simple work (first reading of
  station material, pre-sorting wall photos) with the standard model spot checks; escalate to the stronger model when a check fails;
  before each launch look at the allowance and move the largest model work to the standard model when the the largest model scope is short. Item 5 is not changed.
  the lighter model/the lightest model are untested in this project's workflows: try in the first small jobs (opts.model 'the lighter model' / 'the lightest model').
- TO DO when the three builders of item 5 have finished (struct-roofs running = one agent only): launch
  (a) wf/facade-prep.js (roadmap 6 preparation; add model:'the standard model' to every agent call),
  (b) a station-material trial workflow: terms + robots.txt of every operator's site, inventory of sources per station
      (650 stations, data/rail.json), draft format of the station sheet (what 6/9/12/13 need), read ~20 stations of mixed
      kinds with the lightest model and with the standard model, compare with each other and with the real geometry (data/struct, js/stationdata.js),
      measure minutes and allowance per station, report. Read-only in the repository; output under scratchpad/stn/.
  A self-reminder is scheduled for this (send_later).

## 2026-12-26 11:00 UTC — USER: 「では職人は順次切り替えるように」 (model mix approved, apply to workers as they are launched)
- Coordinator stays on the larger model (user asked; I recommended keeping it). Workers: apply the mix of the 10:45 entry to
  every workflow launched from now on. First use: tonight's preparation workflows (station-material trial: the lightest model readers
  with the standard model checks; facade-prep: the standard model). Item 5's running workflow is NOT edited: what is left in it (merge of the three
  checkouts + roofs, dependents, review, fixes, final verification) belongs to the strong models in the mix anyway, and a
  stop now would throw away the running second passes.
- No extra agents before 13:40 UTC: the five-hour window (24 % at 10:03, three builders) would run out.
- Fold this line into .github/dev-notes/decisions.md with the next notes commit (not pushed now, to spare the builders a merge).

## 2026-12-26 12:40 UTC — WHERE THE ALLOWANCE GOES: WAITS OVER 5 MINUTES (workers) AND COLD CHECKS (coordinator); MEASURES
- Journal: struct-walls:2 ended 10:26 UTC, finished:false -> struct-walls:3 = agent a53015620b368a622 (the last pass of walls).
  struct-shapes:2 (ae01864e189a1c5e1) and struct-levels:2 (aa869b41b29c345f1) still running at 12:30.
- Usage 12:28 UTC: five-hour 69 % (resets 13:40 UTC), seven_day 50 % (44 % at 10:03), larger-model scope 51 % (41 % at 10:03).
- YARDSTICK (wf/burn2.py, list prices incl. cache writes): last 580 min $302.7 for 21 points of the week and 31 points of the
  larger-model scope -> one point of the week = about $14.4 (week = about $1,440), one point of the scope = about $5.5 (about $556).
  The last 150 min agree ($84.9 for 6 and 10 points). Burn with three builders: $34 an hour.
- FINDING 1 (workers): their prompt cache lives 5 MINUTES (all cache writes are ephemeral_5m). Every tool call longer than that
  (sleep 560, foreground tests with 600 s timeouts) makes the whole context (200-350k) be written again: shapes:2 17 times
  ($44 of its $82), levels:2 11 times, walls:3 9 times in 2 h. In the last 150 min cache writes were $62 of $85.
  SendMessage to a running workflow agent is refused ("still running in a workflow and takes no messages").
  MEASURE: wf/WAITNOTE.md ("keep every tool call under 4 minutes; background + sleep 240") is now at the top of every file the
  stage's agents are told to read before they start and before they finish: scratchpad/audit/for-{struct-shapes,struct-levels,
  struct-walls,struct-dependents,bug-now,roofs}.md and REPORT.md, and new files for-{struct-roofs,struct-verify,review-*,
  struct-fix-*}.md. Originals: wf/keep/audit-before-waitnote/. It reaches running agents only when they read their file again
  (before finishing), and every agent that starts from now on. PUT THE SAME RULE INTO THE CTX OF EVERY NEW WORKFLOW SCRIPT.
- FINDING 2 (coordinator): this conversation's cache lives 1 HOUR (ephemeral_1h). Gaps up to 60 min were hits, gaps of 67 min
  and more cost a rewrite of 63-257k tokens at the 1-hour write price: 13 times in 24 h = about $37 a day = 6.7 points of the
  larger-model scope a day, almost all from the two-hourly check. MEASURE: the check now runs every hour (cron 23 * * * *,
  trig_01RbhityntYDNarbQS2pJek2): each check then reads the warm cache (about $0.1-0.2). Expected about $4 a day. Not yet measured.
- ESTIMATE (rough): item 5 still needs $330-730 without the wait rule, $230-500 with it; $720 are left in the week.
  -> ends at 75-95 % of the week; the weekly limit before the end is possible. Larger-model scope at the end: 70-85 %.
- RESUME CAUTION: the tool text says the resume cache is positional and breaks at a "reordered" call. With the three parallel
  builders and their passes the order of issue after a resume differs from the first run. NOT TESTED whether their results
  still come from the cache. Before any deliberate stop of wf_8b2f859b-dd5 after the builders: test with a throw-away workflow,
  or be ready to hand-write a continuation script from the journal (it holds every finished report).
- 12:42 UTC: test workflow wjy9fvxzc (run wf_d28e4a1a-402, script .../workflows/scripts/resume-order-test-wf_d28e4a1a-402.js):
  three labels with 2-3 passes each in parallel on the lightest model, then a tail call on the lighter model. When it has
  ended: change the tail prompt (tail-v1 -> tail-v2), relaunch with resumeFromRunId and see in the journal whether any of the
  seven pass calls runs again. Told the user at 21:45 JST (their "進捗報告").
- 12:50 UTC, RESULT OF THE TEST (wf_d28e4a1a-402, resumed as w5o7m8bnr with only the tail prompt changed): "7 of the journal's
  8 saved results served from cache", the tail ran fresh. In the first run the second passes were issued in the order
  z:2, y:2, x:2; after the resume the script issues them x:2, y:2, z:2: the cache does NOT mind the order of calls that run side
  by side. -> A stop of wf_8b2f859b-dd5 after the builders keeps every finished builder pass (same prompts, same opts).
  Also proven: opts.model 'the lightest model' and 'the lighter model' are accepted for workflow agents (8 agents, 0 errors). A workflow agent
  starts with about 60k tokens of context whatever it does.
- 12:55 UTC: PREPARED, NOT LAUNCHED: wf/stn-trial.js (station sheets, trial: stn-terms the standard model, stn-format the standard model, stn-inventory the lighter model
  -> stn-fetch the lighter model -> 34 readers (22 stations on the lightest model; six of them also on the two stronger ones) -> stn-check
  the standard model; 39 agents, all small except five; output scratchpad/stn/). Before launch: make the read-only copy
  git -C /home/user/tokyocity archive origin/claude/dazzling-albattani-mkq9ta | tar -x -C scratchpad/stn/snap   (mkdir first).
  wf/facade-prep.js now names model 'the standard model' for every agent and holds the wait rule (old: wf/keep/facade-prep.before-models.js).
  Both pass wf/dry-c.js. LAUNCH RULE (told the user 21:45 JST): only when the three builders have ended AND the week leaves room
  for the rest of item 5 (rest of item 5 after the builders: about $200-450; the two preparations: about $70-110 and $100-150).
  Known before the start: www.jreast.co.jp and www.tokyometro.jp answer 403 (Akamai "Access Denied") to a plain client even for
  robots.txt -> their station maps are out unless stn-terms finds an allowed way; Wikimedia hosts answer; keio.co.jp answers.
  wf/burn2.py now also prices the two light models.

## 2026-12-26 13:50 UTC — WALLS ENDED (3 PASSES, NOT FINISHED); WIKIMEDIA NEEDS A CONTACT IN THE CLIENT NAME -> QUESTION TO THE USER
- Journal line 19: struct-walls:3 (a53015620b368a622) returned 13:40 UTC, finished:false = the last pass of walls. Its open list
  goes on to the reviewers through the report: height within 0.3 m 80.9 %; walls touch driven lanes at 23 places on 215 km
  (13 -> 21 in three areas through this run's abutments); 380 of 1,092 bridge heads with a pit over 0.6 m (392 without walls);
  宮下公園 34 m2 enter-but-not-leave; J08 17,802 undrawn steps (49,042 at first); J27 98 streak pixels (472); no comparison with
  street photos because Wikimedia Commons answered 429. Solved in pass 3: 赤坂見附 ramp (10a), 中川 ramp, changing results at 上中里.
  Its question about the commit trailer: an agent follows the attribution lines of ITS OWN session settings (the harness
  prescribes them); the fixed trailer in the task text of structures-c.js is wrong for agents on another model. In new scripts
  write "the attribution lines your session settings prescribe" instead of a fixed line.
- struct-shapes:2 and struct-levels:2 still running at 13:45 -> nothing launched; self-reminder again in 2 h (send_later).
- SOURCES TESTED FROM THIS MACHINE (single requests, generic client name "station-facts-reader/0.1"):
  ja.wikipedia.org/wiki/<title>?action=raw -> 200 (wikitext); commons.wikimedia.org/wiki/Category:<x> (HTML) -> 200;
  /w/api.php on both -> 429 "You are making too many requests to the API" (retry-after counts down from a shared window:
  the outgoing address is shared); REST api -> 429; commons File page ?action=raw -> 429 "Too many requests";
  upload.wikimedia.org thumbnails -> 429 "Your request does not comply with our robot policy, https://w.wiki/4wJS"
  (= the User-Agent policy: a client must name itself WITH contact information, a URL or an e-mail); a width of 1024 px -> 400
  "Use thumbnail sizes listed on https://w.wiki/GHai" (960 and 1280 are in the list). dumps.wikimedia.org -> 200.
  robots.txt of ja.wikipedia and commons for general clients: Disallow /w/, /api/, /wiki/Special: ; /wiki/<page> allowed.
  www.jreast.co.jp, www.tokyometro.jp: 403 Akamai "Access Denied" even for robots.txt. www.keio.co.jp 200.
- => Without a contact in the client name: no photos from Commons, the API closed. The privacy rule of this session: no
  project or personal detail in requests unless the user explicitly asks -> ASKED THE USER (22:55 JST) whether the game's public
  address may be named as contact towards Wikimedia. Until the answer: the trial is not launched with photos.
  If yes: client name "TokyoWalkStationFacts/0.1 (<that address>)", API allowed at its documented rate, test first with single
  requests. If no: text only (article pages at a low rate or a mirror of the dumps), no photos; say so in the trial's CTX.

## 2026-12-26 15:50 UTC — LEVELS FINISHED (PASS 2); ONLY SHAPES:2 STILL BUILDING; USAGE; TOLD THE USER (00:50 JST 12/27)
- Journal line 20: struct-levels:2 (aa869b41b29c345f1) returned 13:58 UTC, finished:TRUE (pushed 3edd551). Left open in its report:
  street bot fails at 4 of 8 areas (丸の内 1, 銀座 1, 西新宿 3, 歌舞伎町 2; 0 allowed; all passed on 12/25 before the structures;
  measured before the walls merge); real player 86 of 4,644 walks fail (1.85 %; 4.0 % before), 95.8 % arrive; crossing test
  111 of 33,412 blocked (0.33 %), among them 環七通り, 奥多摩あきる野線, 目白通り; five of seven new ones came with the walls;
  falls/climbs over 1.8 m at 7 spots; 上野 roof model 1 m above the measured deck; 立川 stairs out of a dark block.
  Its correction: run 1's Node numbers (100 of 33,577) were measured WITHOUT the retaining walls.
- struct-shapes:2 (ae01864e189a1c5e1, the larger model) still running at 15:49 (since 08:10 UTC); merged the shared head at 14:31; now
  waits with sleep 200 (560 before): it seems to have read the wait note. Burn last 110 min: $18.5/h, all of it shapes:2
  (writes $24.6 of $33, 8 big rewrites).
- Usage 15:49 UTC: five-hour 30 % (resets 18:40 UTC), seven_day 57 % (50 % at 12:28), larger-model scope 63 % (51 % at 12:28).
- Coordinator's checks since the hourly schedule: 3 checks, 9 requests, $0.9 together = about $0.3 a check (about $2.8 before).
- LARGER-MODEL SCOPE: about 18 points are left for workers if 16 are kept for the coordinator until the reset. If shapes goes to a
  third pass (about 7 points with the wait rule, 13 without) and review-fidelity (5-10) both stay on the larger model it is
  tight. RULE: at the Review boundary, if the scope is at 80 % or more, set review-fidelity to the standard model (stop, edit only that
  call's model, resume: the test of 12:50 shows finished calls stay cached).
- The user has not yet answered the question about naming the game's address towards Wikimedia (asked 22:55 JST).

## 2026-12-26 16:05 UTC — OWNER ALLOWS THE GAME'S ADDRESS AS CONTACT TOWARDS WIKIMEDIA; STATION TRIAL LAUNCHED (text only)
- Owner (00:55 JST 12/27): 「laxiel.com/tokyo-walk/で名乗って良い 決して個人情報を出す選択はしないように」. Recorded in decisions.md
  (notes commit 402a5b3 on the work branch, with the log up to 15:50, WAITNOTE.md, stn-trial.js, facade-prep.js, burn2.py).
- Tested with the client name  TokyoWalkStationFacts/0.1 (https://laxiel.com/tokyo-walk/)  (single requests): /w/api.php of
  ja.wikipedia and commons still 429 (also after honouring Retry-After twice), upload.wikimedia.org 960 px and 500 px still 429
  "does not comply with our robot policy". Ordinary pages /wiki/<title> of ja.wikipedia and commons: 200. Their Robot policy
  (wikitech Robot_policy) asks robots to read /wiki/<title> without query parameters; higher limits need an authenticated
  account -> not done (personal data). So: NO PHOTOS from this machine; text by ordinary page views.
- wf/stn-trial.js adapted (old copy wf/keep/stn-trial.before-wikimedia.js): contact only towards Wikimedia hosts, generic
  name elsewhere, never personal data; inventory fetches the 650 article pages once into stn/cache/jawiki/; no photos;
  stn-terms also reports other lawful photo sources (report only, the coordinator decides with the owner).
- LAUNCHED 16:04 UTC: task w1c27dwyt, run wf_99343738-991, snapshot scratchpad/stn/snap = 402a5b3. Standard model: stn-terms,
  stn-format, stn-check; lighter model: stn-inventory, stn-fetch; readers: 22 lightest + 6 lighter + 6 standard. No use of
  the larger model. Launched while only struct-shapes:2 builds: one builder = the load the launch rule was written for.
- wf/facade-prep.js is NOT launched: week 57 %, the rest of item 5 may need up to 37 points; decide at the Review boundary
  of item 5 (or when the week has clearly room).
- When it ends: measure time and cost per station from the transcripts (burn2.py), read stn/stn-check/REPORT.md, tell the
  owner the measured forecast for all 650 stations (promised: 「最初の20駅ほどで実際の所要を測って、見込みを出し直します」).

## 2026-12-26 16:32 UTC — OWNER ASKS HOW THE LOOK CAN BE MADE ACCURATE; A PHOTO ROUTE WITHOUT PERSONAL DATA FOUND AND STARTED
- Owner: 「写真とれなくても正確に再現できるの？」 -> answered: shape and layout yes, look of the walls no. Then 「どうすれば正確にできるの？」.
- Found (single requests, client name with the allowed contact): Wikimedia's own download server carries the offline package
  of the Japanese Wikipedia WITH pictures: dumps.wikimedia.org/other/kiwix/zim/wikipedia/wikipedia_ja_all_maxi_2026-12.zim
  (29.6 GB, 18 Dec 2026). Range requests work (206); no robots.txt (404). Header: ZIM 6.3, 4,523,057 entries, 55,733
  clusters, urlPtrPos 29,558,570,679, clusterPtrPos 29,594,755,135. Wikimedia's robot policy rule 1 asks robots to prefer
  dumps to live requests -> this is the channel they ask for, not a way around the refusal. Pictures are the small sizes an
  article shows.
- LAUNCHED 16:32 UTC: wf/stn-zim.js = task wgrpo4yfg, run wf_a554e3cb-432 (two agents on the standard model: zim-tool builds the
  reader and takes out articles + pictures of the 22 trial stations into scratchpad/stn/zim/<id>/; zim-verify re-runs it on
  other stations, audits the requests and says what the pictures tell). Cap 3 GB of download, one connection, 2 requests/s.
- PLAN: the running trial (wf_99343738-991) stays the text-only baseline. When both are done: a PHOTO PASS over the same 22
  stations (readers get photos/ as well; the check measures what the pictures add) -> the owner gets "without / with
  pictures" as measured numbers. Script for that pass: to be written then (needs READERS.md and the schema of stn-format).
- Options told to the owner that need the owner: own photos of places that matter; full-size photos through another
  machine (not chosen: the owner's line would show its address; GitHub's machines would need a test file in the deploy
  folder and may be refused as well) -> only if the small pictures prove too little. Not recommended: Google's 3D tiles
  (cannot become own data, needs an account with billing).

## 2026-12-26 16:52 UTC — CORRECTION: PHOTOS OF WIKIMEDIA CAN BE FETCHED (thumb.wikimedia.org); TRIAL RESUMED WITH PHOTOS
- The owner offered to collect photo addresses and gave one to test:
  https://thumb.wikimedia.org/wikipedia/commons/thumb/1/1d/Tokyo-STA_Marunouchi-Entrance_2023.jpg/500px-… -> 200, JPEG 500x333.
  The pages of Wikipedia and Commons point to thumb.wikimedia.org for all thumbnails (330, 960, 1280 px seen); 久我山 at 1280 px
  and 330 px -> 200. The host has no robots.txt (redirects to the Commons main page). MY EARLIER CONCLUSION WAS WRONG: I had
  tested only the old address upload.wikimedia.org (429 "robot policy") and the APIs (429). Told the owner plainly (01:48 JST).
- Told the owner: no need to collect addresses for stations that have photos on Wikimedia; welcome are places without or
  with old photos, buildings that matter to the owner, own photos; one line per item "place (which side) + address"; sites
  that refuse robots -> attach the picture; NOT usable: screenshots of Google Street View or map apps, photos from blogs / SNS.
- wf/stn-zim.js (run wf_a554e3cb-432) FINISHED 16:49 UTC, both agents: the reader for the offline package works and was
  checked independently (scratchpad/stn/zim/: tools/zim.fixed.mjs, SUMMARY.md, VERIFY.md). 22 stations: 315 pictures, median
  180 px wide; station recognisable from the side shown: yes 14, partly 8, no 0. All 650: about 2,600 requests, 190 MB,
  26 minutes. 178 requests in all, every one 206. Stays as the fallback and as the source of "which pictures an article shows".
- stn-trial so far: stn-terms done (fetch yes: 東急, 西武, 京成, 多摩都市モノレール, ゆりかもめ, りんかい線 = 187 stations; unclear = no:
  京王, 東武, 小田急, 京急, 東京モノレール, 首都圏新都市鉄道, 北総; refuse: JR東日本, 東京メトロ, 都営 — 318 stations have only these three).
  stn-format done (schema v1, READERS.md, examples 上野 and 久我山, measured.mjs, validate.mjs). stn-inventory: all 650 have an
  article with 駅構造 (643 articles); ja.wikipedia ordinary pages answered 429 four times (last at 10 s spacing) -> crawl
  stopped, wikitext of all 643 articles taken from the public dump of 2026-12-01 (stn/cache/jawiki-wikitext/).
- STOPPED w1c27dwyt at 16:50 (stn-fetch was 9 minutes in) and RESUMED 16:51 as task wvsj5g0uo, same run wf_99343738-991, with
  the script edited (old copy wf/keep/stn-trial.before-photos.js): CTX and the three finished calls untouched; NEWS block for
  all later calls; Fetch phase = stn-fetch (text + maps), stn-photos (chooses and fetches up to 14 photos per station at
  1280 px from thumb.wikimedia.org, file pages for author and licence), stn-photoguide (READERS-PHOTOS.md) side by side;
  readers read photos too; stn-check scores what the photos add and whether the small package pictures would do.
- Points of stn-terms for the owner, to bring up with the trial's result: 7 operators with unclear terms (asking them, or
  the owner's decision, would raise stations with an operator's map from 187 to 332); らくらくおでかけネット (93 stations by
  name; terms unclear); ODPT open data needs a registration (not made).
- (The NEWS block in the script is dated 16:55 UTC, four minutes ahead of the real time; left as it is so that the prompts of the running calls stay unchanged.)

## 2026-12-26 17:14 UTC — all-stations photo survey launched (owner's request)

- Owner (about 01:50–01:55 JST 12/27), verbatim: 「全ての駅精査して、無理な駅だけまとめて教えてくれ。こっちで用意して渡す」「無理っていうのは自己補完がね」「大丈夫？」
  → examine ALL 650 stations and report, as ONE list, only the stations whose look we cannot complete ourselves; the owner
  prepares material for exactly those. Answered: yes, started.
- Reading of "cannot complete ourselves": no usable present-day picture of the OUTSIDE (station building / entrance; an exit for
  underground stations; the stop for tram stops), neither in the station's ja.wikipedia article nor on Wikimedia Commons.
  Stations that lack only a further side are counted, not listed (their list on request). Gates and platforms: numbers only
  (the look there is mostly the operator's standard; the exact need comes with the interior stages).
- Workflow: S/wf/stn-survey.js, task w3a72w5fd, run wf_0ed69a23-f7d (launched 17:14 UTC). No worker on the largest model.
  Package (the lighter model: articles + pictures of all 650 from the offline package → S/stn/all/<id>/judge.txt, sheets)
  → Judge (650 × the lightest model, one station each → S/stn/survey/judge/<id>.json)
  → Commons (index of Commons from the download server's tables, built beside the first stages by the standard model;
    thumbnails for the stations without an outside picture; second judgement by the lighter model)
  → Check (standard model: second look at every "enough" station with a change since 2008 and at a sample of 40 of the others;
    final check of every station that would go on the list; report → S/stn/survey/LIST.md in Japanese, list.json, all.json).
- Why the index comes from tables: commons.wikimedia.org refused 5 of 13 page requests of the trial's photo agent
  (429, Retry-After 1), also after minutes of silence → category pages for hundreds of stations are not possible.
  The Commons tables of the download server: the run of 2026-10-01 is the newest with categorylinks (12.55 GB) and
  linktarget (2.15 GB); page 7.38 GB; later runs lack the first two. Speed measured: 4.6 MB/s per connection
  (150 MB sample, status 206). The ja.wikipedia package does not carry the link to the Commons category (0 of 22 articles).
- New tool S/stn/tools/wmget.py: the one guarded door to commons.wikimedia.org (Category/File pages) and thumb.wikimedia.org
  (sizes 330/500/960/1280): allow-list in code, one request at a time for the whole machine, gap 3 s / 1.2 s, cache, log
  (S/stn/wm-requests.log), growing waits after refusals (5, 20, 80, 320 s), host closed after five refusals in a row.
  Tested: three wrong addresses refused locally, one category page 200, one thumbnail 200, second fetch from cache.
- Dry runs (S/wf/dry-survey.js mixed | allok): 738 / 677 calls, no leftovers. Old copy: S/wf/keep/stn-survey.before-dumps.js.
- Expected: about 3.5–4 hours (package 40 min, judges 60 min, index 80–100 min beside them, thumbnails 50 min, second
  judgement 30 min, final check and report 30 min). Told the owner: the list comes in the morning (JST).

## 2026-12-26 18:01 UTC — the thumbnail host refuses too; the survey's later stages rebuilt and the run resumed

- Check of 17:51 UTC (self-reminder): item 5: struct-shapes ended in pass 3 (finished: true), struct-roofs started (17:4x).
  Station trial: stn-photoguide and stn-fetch done, stn-photos still running. facade-prep NOT launched (week 63 % at 17:14).
- Usage at 17:14 UTC: five-hour 73 % (resets 18:40 UTC), week 63 % (resets 12/29 20:00 UTC), largest-model scope 73 %.
  Last 90 minutes before 17:15: $79 = $53/h — coordinator $21, struct-shapes:2 $19, struct-shapes:3 $13, trial and package
  tools $26. Told the owner (02:20 JST) with the note that the coordinator's share was the preparation of the survey.
- FINDING: thumb.wikimedia.org answers "429 Too many requests" to 17 of 40 requests (commons.wikimedia.org 10 of 27), also
  after a 13-minute rest; the error page names the outgoing address of this machine, which is shared with other users →
  the limit is per address, a request is a lottery ticket whatever our own pace. The trial's photo agent (which had adopted
  the shared door's state files on its own) closed the host after five refusals in a row at 17:27; no 1280 px picture was
  fetched for the trial.
- tools/wmget.py is version 2: rests 10/20/40/80/160/300/300 s after refusals, 20 minutes at the 8th in a row, closed after
  three long rests in a row; gaps 4 s (thumb) and 15 s (commons); never holds the lock while resting; own state file
  locks/<host>.v2.json (the older .stopped/.refusals files of the trial's script are ignored, its .pause is respected).
  Tested with simulated refusals (S/stn/tools/test-wm/harness.py): 14 requests over the whole ladder, then closed;
  a success or a 4xx answer ends a run of refusals; wrong addresses are refused locally.
- Survey script changed (old copy S/wf/keep/stn-survey.before-lottery.js): after the index, a tool step (the standard model)
  rebuilds commons.py (--rank offline for all 650, --fetch only picked files, --file), names judges (the lighter model, six
  stations each, no network) pick at most two to four files per station from the NAMES, one patient loop fetches the picks
  in three passes (cap 150 minutes), the second judges look; a station whose picks could not be fetched is judged from
  names and reported apart ("names_only"). The first three calls (index, package, judges) are byte-identical
  (fingerprints 007fa03cd248, 985915032802, 70ca97136e3a): the resume reused the package and 130 finished judges.
- Stopped task w3a72w5fd at 17:59 UTC, resumed the same run wf_0ed69a23-f7d as task waikpn5yc at 18:00 UTC. The index
  agent's transfers were detached and kept running; a coordinator note in its log tells the new instance to skip the
  48-picture test. Judges: 160 of 650 at 18:01 (10.5 a minute → done about 18:50 UTC).
- New estimate for the list: about 22:45 UTC = 07:45 JST (told the owner "about 06:00" at 02:20 JST: tell them the slip
  when they ask or with the list).

## 2026-12-26 20:10 UTC — survey finished (6 stations), follow-up checks launched; station trial finished

- Survey run wf_0ed69a23-f7d completed 19:57 UTC (718 agents, 0 errors, 46 M tokens, 2 h). First result: enough 590
  (498 first judge + 88 after Commons + 4 after the final check), no outside of its own 2 (monorail Haneda T1, T2),
  only a further side missing 52, ON THE LIST 6: shibuya, tokyo-skytree, keisei-tateishi, chidoricho,
  haneda-airport-terminal-1-2 (Keikyu), shinozaki. Commons fetch: 222 picks of 99 stations, 302 requests, 82 refused
  (27 %), host never closed. Files: S/stn/survey/LIST.md, list.json, all.json (first versions kept in S/stn/survey/v0/).
- GAPS the first run left (found by its reporter and by me):
  1. My script capped the second look at 150 changed stations: 27 with a change since 2008 got none (the owner had been
     told all would). 311 "enough" stations in all had one look only (sample: 0 of 40 disagreed; changed ones 3 of 150,
     all three ended "enough").
  2. The 88 "enough after Commons" rest on one judge (the lighter model) and 330 px thumbnails; some name files that were
     never fetched (kokubunji, miyanomae, sasazuka, tobu-nerima, toyoda), four rest on panoramas 52–81 px high.
  3. The 50 "side only" stations had one look (naka-meguro: no entrance shown at all?).
  4. For three listed stations Commons has candidates nobody looked at (shibuya 3, tokyo-skytree 1, keisei-tateishi 11);
     the index is of 2026-10-01 and never read sub-categories (354 at 110 stations).
  5. sengawa: final check said "enough" though the fetched pictures show only part of a wall.
- Checked myself: the Keikyu Haneda article does name two stand-alone street exits beside the car parks (so its listing
  follows the criteria; the monorail stations have none in their articles).
- FOLLOW-UP (script S/wf/stn-survey2.js, one script, two jobs, launched 20:08 UTC, all workers the standard model/high):
  job "first" (task wxtb1d9a9, run wf_3688fd75-0cb): one searcher per station for the 6 listed + sengawa — live category
  pages of Commons through the door (at most 5 pages per station), two rounds of up to 6 picks, 960 px copy where one
  picture decides; job "rest" (task wamjec27q, run wf_f2258088-57d): second look at the 311 (32 agents), at the 50
  side-only (5), independent check of the 88 (11); one more round for stations without an answer; a searcher for every
  disagreement; then the reporter rewrites LIST.md, list.json, all.json (it waits for the files of job "first").
  Dry runs (S/wf/dry-survey2.js): 49 / 69 / 85 calls, no leftovers. Expected: 40–60 minutes, about 3 points of the week.
- STATION TRIAL finished 20:01 UTC (run wf_99343738-991, 43 agents, 3 h 11 min; report S/stn/stn-check/REPORT.md).
  Measured per station sheet: light reader $0.1 and 5 min, middle $0.4–1.0 (mean 0.63) and 2.6 min, strongest $0.8–1.9
  (mean 1.1) and 2.7 min. Quality on 291 + 349 checked facts: light reader 2 % wrong from text but 25 % wrong (and 27 %
  missing) from pictures; middle 94 % right, 1 % wrong (3 % for pictures); strongest no error found (upper limit).
  Automatic check catches 2 of 75 errors (39 with the checker's extra rules). A building drawn from the best sheet would
  be recognisable for 17 of 22 stations, partly for 5. Recommendation: text by the light reader, every picture and map
  by the middle one, the strongest for stations with 3+ operators, disputes and audits; the pictures of the offline
  package are enough as the base for all 650 (5,025 pictures are on disk already from the survey).
  Forecast for all 650 (mine, from these numbers): about $560–630 = roughly 40 points of a week, 4–5 hours of reading with
  8 workers plus preparation and repairs. Operator maps: 6 operators usable (187 stations, about 580 requests, 40 min);
  7 unclear, 3 refuse. NOT launched: the week stands at 67 % (19:23 UTC) and item 5 comes first.
- Usage 19:23 UTC: five-hour 12 % (resets 23:40 UTC), week 67 %, largest-model scope 75 %. Last 4 h: $45/h.

## 2026-12-26 20:40 UTC — final photo list: 6 stations; notes pushed (d1ba840)

- Follow-up finished: job "first" 20:30 UTC (7 searchers, 22 min), job "rest" 20:32 UTC (56 agents, 24 min). 311 second
  looks: 2 disagreements (futako-tamagawa, rokugodote → both "enough" after a search); 50 side-only: main side shown at
  all, 21 are in fact complete; 88 Commons verdicts: 5 disagreements (nishi-nippori, myogadani, tsurukawa, oyama →
  enough; daitabashi → side only). Searches of the listed stations: shibuya OFF the list (clear picture of the temporary
  Hachiko entrance of 2026-03; I looked at it), sengawa ON (no full front after the renewal of 2018-08).
- FINAL: enough 609, side only 33, no outside of its own 2, list 6 = tokyo-skytree, haneda-airport-terminal-1-2,
  shinozaki, chidoricho (△ only if the fronts changed), sengawa (△ fallback exists), keisei-tateishi (temporary state).
  Recounted by me from all.json (650 rows, every station at least two verdicts). Door traffic of the follow-up: 59
  category pages (14 refused), 156 thumbnails (28 refused), never closed.
- Repo notes d1ba840 on the work branch: stations/photo-survey-list.md, -list.json, -all.json, stations/trial-report.md
  (reader names made neutral), workflows/stn-survey2.js, dry-survey2.js, STATE.md (model names replaced by neutral words
  in the repo copy; this scratch copy keeps them), decisions.md (results of survey and trial).
- Usage 20:33 UTC: five-hour 44 % (resets 23:40 UTC), week 71 %, largest-model scope 76 %.
- Told the owner at 05:40 JST: the list, how to hand photos over, trial result and forecast, plan (reading of all 650
  after the weekly reset; item 5 first).

## 2026-12-26 20:50 UTC — the owner handed over six Wikimedia addresses (collected by a helper); judged: none fills a gap

- One 500 px thumbnail per listed station, fetched through the door (6 requests, no refusal), looked at by me
  (S/stn/user-photos/20261227/sheet.jpg). All six are pictures the survey already had or knew:
  1 tokyo-skytree west entrance 2022-12-03 = temporary hoarding passage, before the change of 2025-12 (was on our sheet);
  2 shinozaki station building 2008-01 = the article's own picture, entrance hidden by trees and a bus (on our sheet);
  3 haneda-airport-terminal-1-2 gates (2021) = inside, good for the interior stage only (a newer one of 2026-06 is in
  the index); 4 chidoricho exit (uploaded about 2019, Kamata side) = before the renewal (on our sheet);
  5 sengawa (uploaded about 2014) = before the renewal of 2018-08 (on our sheet); 6 keisei-tateishi entrance 2017-01-04
  = the old building closed in 2023 (the article's picture).
- Told the owner: these stations are on the list BECAUSE Wikimedia has nothing newer (category pages read on 12/27);
  what helps are photos from elsewhere (their own, taken on site); without them each station is built from the fallback
  named in the list. Credit lines are not needed as long as no photo itself goes into the game (we only read facts).

## 2026-12-27 00:30 UTC — item 5: roofs finished (53bb0ee), dependents running; fidelity review will move to the standard model

- struct-roofs: run 1 ended 21:42 UTC unfinished, run 2 finished 00:11 UTC (53bb0ee on the work branch, v=7 everywhere).
  Sweep of 438 places, 0 errors: elevated track into closed real building 73 -> 4 cases, into generated 37 -> 0; track on
  the ground into buildings 28 -> 1; public street into buildings 39 -> 5; train touches 1,800 -> 10 of 237,539 points;
  floating real 60 -> 20, generated 33 -> 22; service road into real 135 -> 127 (unchanged in substance).
  Its own doubts: single main-thread steps up to 18.3 ms (23.1 before), total time while a station loads HIGHER than
  before (open-issues 31: move bands/cut/lining into the helper worker); 40 pictures were taken before the last fix;
  roofs flat below where the real ones are vaults (経堂, 豪徳寺, 祖師ヶ谷大蔵); glazed walls dark or open (武蔵境, 立川南);
  西武新宿 open instead of a hall; 台場 narrow stepped roof; platforms of stations on the ground level with the ground
  (real: about 1.1 m).
- struct-dependents started 00:12 UTC (agent aec7aa040e9b02b73, standard model).
- Usage 00:24 UTC: five-hour 3 % (new window, resets 04:40 UTC), week 73 %, largest-model scope 77 %. Last 240 min:
  $44.1 ($11/h); the coordinator itself $7.6 (about 1.4 scope points in 4 h with real work; idle checks about 0.06/h).
- DECISION: review:fidelity goes to the standard model although the scope is below 80 %: 23 points must carry the
  coordinator until the reset (12/29 20:00 UTC, 67 h); a review on the largest model would take 4–7 of them. Also:
  the reviewers' results pass through .filter(Boolean), so a reviewer that dies would be dropped silently -> at the
  swap add a throw for a missing reviewer.
- HOW: background watcher b9ztvwndo (bash, 2 h) ends when journal.jsonl of wf_8b2f859b-dd5 shows "label":"review:".
  Then: 1. ToolSearch select:TaskStop; TaskStop wl0n33oiu. 2. cp structures-c.js keep/structures-c.before-review.js;
  edit ONLY the reviewers' call (model: 'the standard model' for all; null reviewer -> throw). 3. dry check (node --check).
  4. Workflow({scriptPath: wf/structures-c.js, resumeFromRunId: 'wf_8b2f859b-dd5'}) (no args). 5. check the journal:
  no second start of struct-dependents, four review:* started, fidelity's meta.json names the standard model.
- Told the owner at 09:30 JST (進捗報告): roofs done with numbers, remaining differences, forecast for item 5
  = late night 12/27 to noon 12/28 JST (before: noon to night 12/28), week 73 %, scope 77 %, fidelity review moved.

## 2026-12-27 00:40 UTC — owner asked about Mapillary (「Mapillaryっていうのがあるらしいんだが、それは検討した？」)

- Status before the question: named as a candidate in wf/facade-prep.js line 44 (item 6 preparation, NOT launched:
  "openly licensed street-level photos, that is KartaView and Mapillary"), never examined; not part of the station
  trial or the photo survey.
- Read today (pages saved in S/mly/: terms.txt, api.txt; no key, generic client name):
  terms effective 2024-02-15: other users' pictures are under CC BY-SA unless stated otherwise; scraping and any access
  other than through the published interfaces is forbidden; developers MUST register an application to get a
  client_id (= an account); an application must supplement, not redistribute or replicate; attribution: Mapillary logo
  + link when serving downloaded images or when integrating data Mapillary extracted (map features, signs);
  commercial use only for development of products/applications/datasets etc.; no re-identification or unblurring.
  API: every request to graph.mapillary.com and tiles.mapillary.com needs a token (query ?access_token= for tiles,
  header "Authorization: OAuth <token>" for the entity API — "OAuth" is NOT among the prefixes the credential form can
  save, so a key would have to be added in the environment's settings). Limits: entity 60,000/min, search 10,000/min,
  tiles 50,000/day. Tiles: coverage mly1_public (z0–5 overview, 6–13 sequences, 14 images), map features
  mly_map_feature_point and _traffic_sign (z14). Hosts www/graph/tiles answer from here; the image hosts are untested.
- I do not register (owner's rule on personal information). If the owner registers and supplies a key: first a small
  measurement (the 6 listed stations + the 22 trial stations: is there a picture, how new, what can be read), then
  decide on folding it into the station reading and items 6–8. Nothing started.

## 2026-12-27 00:45 UTC — owner's decision on Mapillary: 「それならいったん現行のまま進めて」

- Mapillary is not used for now; no account, no key, no requests. The plan stays as it is (item 5 -> review -> fix ->
  verify -> publish; station reading after the weekly reset; items 6–10, 11–16).
- wf/facade-prep.js line 44 changed accordingly (not launched yet): KartaView terms only, Mapillary not to be touched.
- TO DO at the next notes commit: add this decision to .github/dev-notes/decisions.md (owner's words, what was read
  in the terms, why I do not register) and copy facade-prep.js to .github/dev-notes/workflows/.

## 2026-12-27 03:56 UTC — machine restarted at 03:52; item 5 resumed as task wk6bys2m2 with the reviewers' swap done

- 03:10 UTC struct-dependents run 1 ended unfinished (f22d23a), run 2 started. 03:52 UTC the machine restarted
  (disk kept: scratchpad, checkout with run 2's uncommitted changes in js/footways.js, props.js, stairs.js, traffic.js,
  world.js and its log). The harness resumed the workflow by itself (task wl0n33oiu, struct-dependents:2 as agent
  a2f0adf7525718c5d). The watcher btazv9za3 died with the restart; it is not needed any more.
- Used the moment for the swap (the fresh agent was only reading): TaskStop wl0n33oiu at 03:54; old script kept as
  wf/keep/structures-c.before-review.js; wf/structures-c.js now = reviewers all on the standard model, a reviewer
  without a result stops the run ("a reviewer did not finish — resume this workflow") instead of being dropped.
  Dry run (wf/dry-c.js old new): 17 calls each, the only difference is review:fidelity (model and hash); syntax ok.
- Resumed: Workflow({scriptPath: wf/structures-c.js, resumeFromRunId: 'wf_8b2f859b-dd5'}) -> task **wk6bys2m2**.
  Checked 03:54:39: no second start of any finished step; struct-dependents:2 goes on as the same agent
  a2f0adf7525718c5d (its transcript keeps growing).
- Usage 02:44 UTC: five-hour 11 %, week 74 %, largest-model scope 77 %.
- TO DO at the next notes commit: decisions.md (Mapillary decision; fidelity review moved at 77 %), copy
  structures-c.js and facade-prep.js to .github/dev-notes/workflows/.

## 2026-12-27 07:25 UTC — item 5: dependents finished (1286ce8), the four reviewers started at 07:12 UTC

- struct-dependents: run 1 unfinished at 03:10, run 2 finished about 07:12 UTC (commits 47a7a24, 7c23606, 1286ce8).
  Open points it names: (1) the street bot FAILS in two areas: 西新宿 3 and 歌舞伎町 2 stalled streets (0 and 0 in the
  published release); cause: a ramp or passage mouth on the mapped middle line of a street; needs true street widths
  (open-issues 24) -> DECISION FOR THE RELEASE GATE. (2) 首都高3号 ramp over 玉川通り (-6165, 2700): cars up to 0.75 m
  below the ramp deck. (3) frame time on a real phone cannot be measured here. (4) on the 110 test tiles: 208 of about
  20,900 stair walks stop; 83 posts or piers stand through a stair or floor; more in its report (journal line 33).
- Reviewers (all on the standard model, checked in their meta.json): review:fidelity a0525ca802cb65487, review:walk
  a4d8c6b697da919bd, review:perf a25336fe85ac65148, review:robust abdaf1cae343d9b64. Task wk6bys2m2.
- Usage 06:49 UTC: week 76 %, largest-model scope 78 %.

## 2026-12-27 10:25 UTC — item 5: review done (40 findings), first three fixers at work since 09:28 UTC

- Reviews: robust 6 (2 critical, 2 major, 2 minor) at 08:16; fidelity 13 (2, 9, 2) at about 08:50; perf 9 (0, 4, 5) at
  09:17; walk 12 (1, 7, 4) at 09:28. Sum 40 = 5 critical, 22 major, 13 minor. Titles: journal lines 38-43.
  Fidelity criticals: 新宿サザンテラス about 10 m too low; 万世橋 a guessed office block on posts over the 中央線 viaduct.
  Robust criticals: ?v=7 unchanged (bump at release); the Tokyo point cloud (CC BY 4.0) and the PLATEAU bridge model
  are not credited.
- Fixers (standard model, at most three at a time): struct-fix-shapes a9736b83f86ba1c11, struct-fix-levels
  a82f6f67278492809, struct-fix-walls a5c6bbe543f7015a9; then stations and other. First fix commit 697d965 (10:20).
- Told the owner at 17:55 JST: review started, 19 findings so far with the main ones, the street bot's 3 + 2 stalled
  streets in 西新宿 and 歌舞伎町 as a concern for the release gate, week 78 %, scope 78 %, forecast unchanged
  (dawn to afternoon of 12/28 JST).

## 2026-12-27 14:45 UTC — fix step re-ordered: the waiting fixers start at once; resumed as task wabwkp2lx

- State before: struct-fix-walls done 11:13 UTC, struct-fix-shapes done about 11:30, struct-fix-levels run 1 ended
  unfinished 12:02, run 2 (a5443d5254fd4b634) at work since. MY FAULT IN THE SCRIPT: fixers ran in fixed groups of
  three, so stations and other waited for the slowest of the first group (three hours idle).
- Change (wf/structures-c.js; old one: wf/keep/structures-c.before-fixpool.js): `fixer`, a gate that opens when two of
  the first three fixers are done, then the rest starts; prompts byte-identical (dry run wf/dry-c.js: 17 calls, same
  hashes; wf/dry-c2.js with UNFINISHED=struct-fix-levels: same order of calls in the stub).
- 14:40 UTC TaskStop wk6bys2m2, swap, resume -> task **wabwkp2lx**. Result: shapes, walls, levels run 1 from cache;
  struct-fix-stations (a0b17616b0c2e0854) and struct-fix-other (ac111d286dc2f9584) started; struct-fix-levels:2 was
  NOT re-attached (the engine issued stations and other before it, other than in my stub): a fresh agent
  ab70d61382957faa6 goes on from the hand-over log (commits up to d05fe38 of 13:47 UTC are kept; the old agent's
  untracked tools lie in wt/struct-fix-levels). LESSON: a stopped agent is re-attached only when the order of calls
  is the same; cached results do not come back in the order of the calls.
- Usage 14:35 UTC: five-hour 20 %, week 81 %, largest-model scope 79 %.
- Open after the fixers so far: levels: 36 of 794 walks end early (秋葉原 pier in a deck, 新宿西口, 府中/豊洲/蒲田 model
  walls, 昭島 1 m step, 町田), hairlines of sky 31 of 5,081 rays, steps of 1–1.8 m at 赤坂見附 and 六本木; shapes: cars
  jump at three joints (お台場, 湾岸, 四面道), 渋谷 井の頭線 platforms too near the track, 大橋 ventilation building keeps a
  guessed front (exterior stage); walls: hole in the pavement at 西新宿 (35.69086,139.69466) not fixed, about 20 stairs
  without height data hang in the air, piers across a street (2 at 新宿, 9 of 60 at 品川/大橋).

## 2026-12-27 15:24 UTC — owner: pictures of item 5 (4 sent, then "no more pictures"); owner's instruction: remove the station name signs

- 14:45 UTC owner asked for screenshots of item 5 -> workflow item5-pictures (wt4e47n7c, run wf_b20be2b9-bb5). 15:15 sent four
  labelled pictures of the work branch (shots5sup/01..04: 有楽町, 渋谷 footbridge from below and on it, 日本橋). Owner asked
  whether the blurred walls (aerial photo textures) get fixed -> yes: item 6 (walls), 7 (signs), 9 (major buildings).
- 15:17 UTC OWNER'S INSTRUCTION, verbatim: 「そういえばや駅の看板はなくして 実際にはそんなのないでしょ？」 -> the invented station
  name signs (pole with line colours and name board, or board on a wall; js/props.js pylons/_makeSign, js/ui.js arrival view)
  are removed on the work branch and published together with item 5. Workflow no-station-signs: task wax76fknx, run
  wf_4abf3879-2d0, one implementer (standard model) in wt/no-station-signs, scratch nss/. Task #28. AFTER IT RETURNS: I check
  grep for leftovers, zero errors, sign gone at 渋谷; real station signage comes per station in the exterior stage.
- 15:19 UTC owner: 「スクショはもう撮らなくていいよ。なんとなくわかったから。引き続き作業をよろしく」 -> picture workflow stopped
  (TaskStop wt4e47n7c), its driver and browser killed, its two worktrees removed (shots5/new, shots5/old); raw pictures stay
  in shots5/raw. No more pictures for the owner unless asked.
- DISK: 6.5 GB free at 15:21 UTC (63.9 GB used; was about 12 GB free earlier today). Largest: st/ 21.5 GB (data builders'
  work, READ by the fixers in the last 24 h — do not delete), gate/cache 7.8 GB (test cache, in use). Nothing safe to delete
  found; shots/, tw/, audit/ are referenced by the item-5 script and tools. WATCH at every hourly check; below 3 GB free:
  look again (candidates only after item 5 is published: st/*/work, st-levels/cache, survey/, osm/).
- Machine load 20–29 on 4 cores: the three fixers run several browsers each (stations 3 sweeps, other 3 traffic runs).
  Performance numbers measured by the fixers under this load are not reliable; the final verification runs alone.

## 2026-12-27 15:31 UTC — roadmap: boarding at the platform (owner's go-ahead 「追加して」)

- Owner asked 「内装を進めたら駅という括りじゃなく電車での乗り降りになるんじゃないの？」; I answered yes (the station-wide
  「乗る」 button is a stand-in until station interiors exist) and asked whether to write it into items 12/13; owner: 「追加して」.
- README.md roadmap: items 12 and 13 extended, new block 「電車の乗り降り」 under the interior items (flow, button removed
  station by station, fast travel stays, two points to decide before item 12: scenery while riding, length of the ride).
  Commit c8b43e9 on the work branch (pushed; reaches main with the item-5 release).
- TO DO at the next notes commit (after the sign agent has pushed, to avoid a clash at the end of decisions.md): add to
  .github/dev-notes/decisions.md: (1) this roadmap decision with the owner's words, (2) Mapillary decision, (3) fidelity
  review moved at 77 %; copy wf/structures-c.js and wf/facade-prep.js to .github/dev-notes/workflows/; STATE.md copy with
  neutral model words.

## 2026-12-27 16:06 UTC — station name signs removed on the work branch (a741876), checked; notes commit

- Workflow no-station-signs finished 16:04 UTC (44 min): removal a741876, merge 3996f43, note 498932b, pushed. 39 lines
  added, 348 removed (js/props.js about 300 fewer); helpers used only by the sign went too. Tests by the worker: sign
  groups 渋谷 1 -> 0, 東京 2 -> 0, 久我山 1 -> 0, 赤坂見附 3 -> 0; other props within 150 m identical (97, 113, 142, 195);
  0 errors in three runs; arrival by map and by train works, boarding button shows; unload and reload identical.
- My checks: no leftover of the sign code in js/, index.html, css, README.md; pictures at 渋谷 and 久我山 before/after
  looked at (sign gone, place name and boarding button still shown). Task #28 completed. Published with item 5.
- KEPT (my decision, to tell the owner at the next report): js/plates.js of item 5 — the name plate over the stairs down
  into a station (kind 'exit') and the name plate on a footbridge girder (kind 'bridge'). Both exist in reality; their
  look (lettering, colours, exit numbers) is not the real style yet -> exterior stage / item 13.
- Side effect noticed by the worker: before the removal, at 東京 and at an arrival in 吉祥寺 the props did not come to
  rest within 400 s on the loaded machine; after the removal within seconds (the sign placing kept them busy).
- Version strings are still ?v=7 everywhere (300) — the bump belongs to struct-fix-other / the release.
- Notes commit: decisions.md (Mapillary, fidelity review moved at 77 %, pictures, boarding at the platform, kept
  plates; time of the sign instruction corrected to 0:17), workflows/structures-c.js, facade-prep.js,
  no-station-signs.js, STATE.md.

## 2026-12-27 21:30 UTC — item 5: release gate PASS (246ce21); my pre-publish checks; quiet-machine A/B of the load running

- Fixers: levels:2 finished about 15:35, stations and other about 17:15 (all finished=true). struct-verify 17:20–21:25 UTC:
  VERDICT PASS, commit 246ce21 (its own changes: js/railhouses.js — trains ran through generated houses under viaducts
  at 中野, 北千住, 亀戸, found by the air sweep; js/cellmesh.js bridge slab; README item 5 done; test tools). Report:
  wf/verify-report.txt; log: .github/dev-notes/progress/struct-verify.md. Workflow wabwkp2lx completed (25 agents).
- Known faults left in (verifier): real buildings floating 30 cases (20 in the baseline); 上野 stair (825,-3496) gap to
  the sky; 目白台 (-3997,-3539) wall end, drop of 1.8 m; 代田橋 cars 0.25–0.63 m off at the underpass mouth; cars jump at
  three deck joints (お台場, 湾岸, 四面道); about 15 of 750 stair/deck walks end early; 大橋 ventilation building has a
  guessed brick front; 蒲田 one train contact point (as in the baseline); no real phone measured.
- Load (verifier, measured while four other lanes ran — noisy): triangles phone 東京 low 137k -> 200k, mid 219k -> 279k;
  渋谷 low 222k -> 259k, mid 288k -> 332k; draw calls +2..+8; start 5.7 -> 8.2 s, 7.9 -> 10 s, 7.4 -> 8.3 s, 8.1 -> 11.2 s;
  heap 86 -> 100, 108 -> 134, 99 -> 93, 134 -> 142 MB; tile worker CPU 1.4–1.5x (fixer's figure).
- I TOLD THE OWNER (12/27 20:06 JST): performance is measured at the final verification; below the bar, no release but a
  fix. So: workflow item5-perf-ab (task wsp2z9b81, run wf_1e063c57-4bc, one agent, standard model, scratch perfab/):
  clean A/B published (74a3aff) against 246ce21 on phone settings, alone on the machine. BAR set before the numbers:
  start (walkable, settled) median at most +15 % or +1.0 s; main thread while walking: tasks over 50 ms per minute at
  most +20 % or +2, longest task +20 % or +30 ms; main thread during the start +20 %; frame time median and 95th +20 %
  (software rendering); memory at 中 +15 %; network at a cold start +1.0 MB. DECISION AFTER IT RETURNS: all within ->
  publish; outside -> fix round on the named causes, verify the fix, then publish. NO browser of mine while it runs.
- My pre-publish checks on 246ce21 (21:28 UTC): tip = local HEAD = 246ce21, tree clean, main 74a3aff is an ancestor;
  one version ?v=8 (301 places); .github/workflows and CLAUDE.md unchanged; 0 private strings in the diff; 0 model names
  in shipped files; no placeholder text (one css ::placeholder rule); 89 js files parse; 出典 menu credits the point
  cloud, the PLATEAU bridge model and data/struct; data/struct 588 files, data 15.9 MB; 674 shipped files changed.
- Shape spot check with my own eyes (the fidelity review ran on the standard model): verifier's pictures of the findings
  (sv/shots/find_*.png) and the 22 final pictures (shots/final-c): 万世橋, 錦糸町 tracks free; レインボーブリッジ plain
  towers; 日暮里 hall with body and roof (a small black box on the tracks below it — minor); 大橋 ring with lawn, the
  brick ventilation building remains (deferred); サザンテラス there. NOT judged from pictures (camera blocked):
  新橋, 箱崎 T-CAT, 渋谷 国道246 (measured: largest step 0.13 m) -> look once more from the street after the A/B run.
- Usage 21:29 UTC: five-hour 7 %, week 85 %, largest-model scope 81 % (over my 80 % line: TELL THE OWNER).
- Disk 5.7 GB free.

## 2026-12-28 00:43 UTC — item 5: A/B says NOT within the bar -> performance fix round started (no release yet)

- item5-perf-ab (wsp2z9b81) finished 00:28 UTC after 3 h (asked: 80 min). Result: wf/perfab-result.json. bar_met = false,
  41 of 84 rows outside. Start until walkable outside at all 9 measured place/preset pairs (中: 東京駅 9.7 -> 11.9 s,
  渋谷 11.4 -> 15.6, 世田谷 7.6 -> 9.5, 新宿西口 11.3 -> 15.9, 秋葉原 11.1 -> 13.5, 奥多摩 4.7 -> 9.8); main thread until
  walkable +24..+82 %; memory +16..+28 % at 東京駅, 渋谷, 新宿西口, 奥多摩; walking mostly within (東京駅 p95 frame +31 %,
  0 -> 5 tasks over 50 ms per minute; 渋谷 longest task 100 ms); cold network 渋谷 +1.18 MB; settled within except 奥多摩.
  Causes: CPU in the cell worker (+20..+150 %) and the tile worker (+18..+130 %), plateau.js fitting steps and
  ui.placePlayerNear on the main thread. Four small trials gave no gain. Its GATE_SLACK trial says nothing: arrivals
  use world._arrived, which ignores GATE_SLACK. Observation of mine: walkable comes with the LAST cell (first 4.3 s,
  last 10.95 s, walkable 10.8 s, published, 東京駅 中) although the gate needs at most 9 of 16 cells -> order.
- DECISION (as promised to the owner on 12/27 20:06 JST and 12/28 07:57 JST): no release; fix, measure again, then gate.
- Workflow item5-perf-fix (task w2z2qxjh0, run wf_63fbaff9-a24, script copy wf/perf-fix.js), four fixers side by side,
  standard model: perf-start (order, gate, main thread, loading), perf-cells (cell + helper worker, same output),
  perf-tiles (tile worker, same output), perf-memory (page memory, triangles, per-frame). Checkouts wt/perf-*.
  Shared rules: perffix/README.md (ONE browser at a time on the machine: flock perffix/browser.lock; harness
  perfab/tools/run.js; checksums fo/tools/sums.mjs; COORD.md). Invariants: nothing the player sees or touches changes;
  the arrival gate's promise stays; ?v=8 stays.
- AFTER IT RETURNS (my steps): (1) mechanical checks of the merged tip (one version, node --check, sums, boots);
  (2) the A/B batch myself in the background with the harness (fresh worktree perfab/fix at the tip; queue through
  perfab/tools/drv.sh; rows.py copy for the table) — about 2 h, machine quiet, no agent; (3) if within the bar: a
  functional gate workflow (one agent) on what changed, then publish; if not: another fix round on the misses.
- Live host check (00:34 UTC): HTTP/2, brotli, cache-control max-age 7 days.
- Usage 00:40 UTC: five-hour 0 %, week 86 %, largest-model scope 82 %. Disk 5.6 GB free.
- Told the owner at 09:45 JST (進捗報告): result, the fix round, new forecast 12/28 night – 12/29 morning.

## 2026-12-28 01:04 UTC — item 5 PUBLISHED at the owner's wish (heavy start known); performance fix goes on

- Owner 10:1x JST: 「ずいぶん時間かかるなぁそんなものなのか」 -> I explained (size, slow checks, my faults: performance measured
  only at the end, scheduling, optimistic forecasts; from item 6 on: measure per stage) and offered to publish the
  verified code now. Owner: 「とりあえずみせて。裏で軽くする処理は続けてて」 -> published.
- Commit 631be4d = 246ce21 (verified, release gate PASS) + README note of mine (measured load at release; README is not
  deployed). git push origin 631be4d:main (74a3aff..631be4d, fast-forward) at 00:47 UTC; same commit pushed to the work
  branch (246ce21..631be4d). Deploy run 52197450644: success, 00:47:23 – 00:55:11 UTC (FTP, 674 files).
- Live checks: 674 of 674 changed deployable files identical on the live site, 0 different; index.html serves ?v=8 only;
  top page http 200, 2,480 bytes, sha 3233e0c347936e30 (LOGIN intact); README.md, CLAUDE.md, .github/*, .git/HEAD -> 404.
  Live walk under the browser lock: 東京駅 (title -> start -> touch walk 56 m; 16 cells; 0 errors; 0 http >= 400; versions
  seen: 8); 渋谷 (autostart; 18 cells; 0 errors; the fixed walk direction ran into a pier: collision works).
  Logs rel/pub5out/, pictures rel/next/shots/v8_*.png.
- CONSEQUENCE FOR THE FIX ROUND: ?v=8 is live now. The fixers keep ?v=8 (told in perffix/COORD.md); the release gate
  after them MUST raise the query to ?v=9 everywhere (cache life on the live host is 7 days). Baseline for the bar stays
  perfab/pub = 74a3aff (the version before item 5).
- Tasks: #19 completed (published); new task: make item 5 lighter and replace the published version.
- Not yet looked at from the street by me: 新橋, 箱崎 T-CAT, 渋谷 国道246 (measured by the verifier; pictures blocked).

## 2026-12-28 05:30 UTC — fix round finished (bar not met everywhere); my A/B and one review are running
- Fix workflow item5-perf-fix (wf_63fbaff9-a24) ended 05:17 UTC: 6 agents (perf-tiles ran 3 times), 1.32 M tokens, 4.6 h. Full reports: S/wf/perffix-result.json (from the journal). Tip of the work branch = 99ce5d6 (all four merged; ?v=8 x350; 90 js files pass node --check). Main checkout fast-forwarded to it.
- Fixers' own figures (busy machine; published v=7 -> new): walkable 東京駅 9.6 -> 9.1 s, 渋谷 10.5 -> 10.6, 新宿西口 9.3 -> 11.8 (+27 %, OUT), 奥多摩 4.6 -> 7.8 (+68 %, OUT), 東京駅 低 8.6 -> 9.2, 秋葉原 11.8 -> 10.2, 世田谷 6.5 -> 5.9. Settled: 東京駅 17.9 -> 11.9, 渋谷 24.9 -> 16.8, 新宿西口 18.0 -> 13.1, 奥多摩 5.2 -> 8.5. Main thread until walkable still over the bar (+39..+84 %) except 東京駅 中. Memory after arrival: 東京駅 +3 %, 渋谷 +8 %, 新宿西口 +14 %, 奥多摩 0 % (inside). Triangles 東京駅 248k -> 206k. Cell worker CPU 1.74x -> 1.49x of v=7 (node); tile worker inside +15 % in node except 奥多摩 (+89 %: measured walls). Network 渋谷 +1.29 MB (bar 1.0). Traffic per frame 1.5x, camera +22..28 %.
- What is left according to them: the remaining seconds are item 5's own work in the cell worker (walls, spans, stairs, low ways) after the first cell; ideas not built: second cell worker during an arrival, a second message per cell, weaker gate (not wanted).
- Behaviour changes to watch (asked in the review): the arrival now waits for models within 80 m / walls 130 m / models 250 m for 2 s at most (js/plateau.js whenSettled); cell arrays are released after upload (meshers.js letGo; context loss shows a reload message in both versions, so no regression there); parts beyond the fog hidden (structures.js _details); skyline ring by direction; world.js look-up squares with a manual counter (_bars); traffic rechecks; arrow on the small map at 東京駅 (reported changed, then reported restored); 渋谷 start point 11 m farther east than v=7.
- Usage 05:18 UTC: week 91 %, largest-model scope 83 %, five-hour 37 %. Reset 12/29 20:00 UTC. Plan for the 9 points left: review (~1), fixes (~0.5-1), gate + release (~1-1.5), supervisor turns (~1-2). No second big fix round before the reset.
- RUNNING: (1) my A/B queue, detached: S/perfab/tools/drv_fin.sh, queue_fin.txt (76 lines: pub against now --root fix, alternating; full runs --draws 15 --walk 30 at tokyo/shibuya/setagaya mid+low x3 pairs -> out/fin.ndjson; start-only at shinjuku/akihabara/okutama mid -> fin.ndjson and tokyo/shibuya/setagaya mid -> fin2.ndjson), log fin.log, started 05:22 UTC, about 105 min; stop with `touch S/perfab/tools/stop_fin`. Table: copy rows.py and read fin + fin2. (2) Review workflow item5-perf-review (task wuwc1wmoa, run wf_14143bb0-d5f): five readers by area (start, cell caches, near tests, page memory, tile worker), reading only, then one sceptic per area; result = confirmed findings.
- NEXT: read A/B table and review verdicts -> one fixer for confirmed findings (if any; same-output checks) -> release gate (one agent alone on the machine: functional checks, raise to ?v=9 everywhere, README figures from my A/B) -> push main -> live checks -> tell the owner. The remaining misses (新宿西口, 奥多摩 walkable; main thread at start) go on after the reset, measured per stage with item 6.

## 2026-12-28 05:50 UTC — review done (15 confirmed), two fixers running; owner got a progress report
- Review workflow (wf_14143bb0-d5f, 10 agents, 2.55 M tokens, 10.5 min): result S/wf/perfreview-result.json; script copy S/wf/perf-review.js. Areas "cell caches" and "near tests": 0 findings (55 things listed as clean). Confirmed (sceptic followed the code): START A1 (rebuilt cell not waited for at an arrival: generated houses over models), A2 = TILE A3 (spare tile worker swallows a failed importScripts: flat tiles for good), A3 (3 s rest holds a second wait), A4 (place/heading timing-dependent far from the waited point), A5 (failed early tile request replayed), A6 (far buildings follow replaced ground some frames late), A7 (weaker wait: things change in view after the screen opens), A8 (1 s open-ground memory); PAGE A1 (near squares missing up to 0.25 s after a cell rebuild), A2 (pieces beyond the fog hidden: clouds/skyline show through), A3 (waiting car and late piers), A4 (skyline order; accepted unless pictures show it), A5 (_fencePush skips own cell; node check 756 of 7080 differ on made-up cells); TILE A1 (lift + stair footprint lost its roof record; real tile 14549/6448), A2 (ghost request empties structure data; older than the round), A4 (builder on the main thread: spare gets undefined). Refuted: START A9, TILE A5.
- My decisions: fix all; A7 = sceptic's hint (walls/openings of shown tiles waited for within SEE_R during SEE_MS); A6 = same-frame move by estimate, else larger SEAT_HERE; PAGE A2 = exact picture or give the saving back; PAGE A4 accepted unless pictures show it; TILE A2 optional.
- Fix workflow item5-perf-refix (task w6qfh1ebk, run wf_d20db254-f3a; script copy S/wf/perf-refix.js): perf-refix-start (S/wt/perf-refix-start; briefing S/perffix/refix/F1.md) and perf-refix-page (S/wt/perf-refix-page; briefing F2.md; also the wide same-output sweep: 60+ cached z14 tiles x 64 cells, 246ce21 against the merged tip, several build orders). No browser while drv_fin.sh runs.
- Owner asked 進捗報告 at 05:38 UTC (14:38 JST): answered (fixers done; interim table of my A/B; concern 新宿西口 and 奥多摩 not back; 15 findings to fix first; lighter version 「12/28の夜遅く〜12/29の朝」; week 91 %, largest-model scope 83 %). NEXT REPORT: only changes after this.
- Interim A/B rows (pub -> fix, one pair): 東京駅 中 8.59 -> 9.04 s (fin2: 8.47 -> 9.77), 新宿西口 10.60 -> 11.98, 渋谷 11.08 -> 10.87, 秋葉原 10.19 -> 10.17, 世田谷 6.31 -> 6.26, 奥多摩 4.50 -> 7.29, 東京駅 低 8.38 -> 9.07; memory 東京駅 157.5 -> 162.9, 新宿西口 185.9 -> 212.1, 渋谷 201.2 -> 217.3, 世田谷 138.4 -> 125.0, 奥多摩 86.6 -> 86.8.
- AFTER the fixers: mechanical checks of the tip; start-only A/B again (pub against the new tip, 6 places 中 + 3 低, 3 pairs, ~30 min, machine quiet); then the gate workflow (one agent: functional checks, ?v=9 everywhere, README figures from my tables, skyline/haze pictures) -> push main -> live checks -> tell the owner.

## 2026-12-28 06:27 UTC — my A/B stopped early (fixers' niced node jobs spoiled it from row 23 on); interim table from the 28 clean rows
- Lesson: nice -n 19 does NOT protect a timing run (rows at load 5-9 were 15-50 % slower). The final A/B must run with NO agent on the machine: between the fix workflow and the gate.
- Clean rows (load <= 2.6; out/fin.ndjson, fin2.ndjson), published 74a3aff -> 99ce5d6, medians (n = 1-3):
  walkable s: 東京駅 中 8.6 -> 9.5, 渋谷 10.5 -> 10.4, 新宿西口 9.9 -> 12.1 (OUT), 秋葉原 10.2 -> 10.2, 世田谷 6.6 -> 6.7, 奥多摩 4.5 -> 7.3 (OUT); 低: 東京駅 8.4 -> 9.1, 渋谷 9.8 -> 10.1, 世田谷 6.5 -> 6.2.
  settled s: 16.8 -> 11.6, 25.6 -> 17.2, 19.2 -> 13.3, 22.6 -> 15.5, 13.6 -> 9.3, 奥多摩 5.1 -> 7.9.
  main thread until walkable s: 2.5 -> 3.3, 2.8 -> 4.2, 2.7 -> 4.6, 2.6 -> 4.0, 2.1 -> 3.1, 2.0 -> 3.1 (all over +20 %: work moved in front of the first picture).
  memory after arrival MB: 157.6 -> 162.9, 201.2 -> 217.4, 185.9 -> 212.1 (+14 %), 208.4 -> 203.5, 138.4 -> 125.1, 86.6 -> 86.8; after walk 東京駅 181.9 -> 182.8, 渋谷 253.6 -> 259.7.
  drawn walk frame ms p50/p95: 東京駅 中 166.6/183.4 -> 183.2/208.3, 渋谷 中 183.4/216.7 -> 216.6/266.6 (p95 +23 %, n = 2), 東京駅 低 100/116.7 -> 116.6/133.4. Tasks over 50 ms per minute, walk: 東京駅 中 0 -> 3, 渋谷 中 4 -> 0.
  network MB: 東京駅 19.8 -> 20.4, 渋谷 29.5 -> 30.7 (+1.2, OUT), others +0.5..0.8.
- Final A/B plan after the fixers: queue of ~76 min (start-only 9 configs x 3 pairs; full runs tokyo/shibuya mid+low and setagaya mid x 2 pairs), `--root` = a fresh worktree of the new tip; announce in COORD.md (MEASURING … MEASURING DONE).

## 2026-12-28 08:55 UTC — review fixes done (tip ab09b99); final A/B running; gate script prepared
- Fix workflow item5-perf-refix (wf_d20db254-f3a) ended 08:45 UTC: 2 agents, 468 k tokens, 3 h. Reports: S/wf/perfrefix-result.json. Tip ab09b99 (main checkout fast-forwarded; ?v=8 x351; 90 js files pass node --check; hints ok).
  - perf-refix-start: all 12 changed; proven fail-then-pass: TILE A1 (all 832 cached z14 tiles give the messages of 246ce21), START A1 (map houses inside models at the first picture with a forced rebuild: 渋谷 0/46/0, 新宿 0/119/0 for 246ce21/99ce5d6/new), A2 = TILE A3, TILE A4, START A5, A6 (seat error in view 0 / 6.77 m / 0 at 渋谷), A7 (nearest tile shown or opened after the first picture: 新宿 167 -> 302 m, 渋谷 240 -> 271, 東京駅 151 -> 261), A8, TILE A2. A3 and A4 changed as hinted but the faults were not reproduced on 99ce5d6 (kept: harmless). The place search now sees one state of the city. Cost: about +0.7 s until walkable at 東京駅 and 新宿西口 against 99ce5d6 (busy machine).
  - Open from it: facade photos missing in the first picture at 新宿西口 with the slow settings (there within 2 s; 246ce21 opens 2.6 s later and has them; no tree waits for photos) = accepted, to be told; 1 of 5 cold starts at 新宿御苑 with late building files hit the time limit with 25 map houses inside models (246ce21 0 of 5); pix, behave, cell sums not repeated after the last merge (gate does).
  - perf-refix-page: PAGE A1 fixed (near parts in the first picture: 6 of 8 cells failing -> 0), A2: hiding beyond the haze removed altogether (no exact rule; +5 % triangles 中, +3 % 低), A3 fixed (traffic sums equal 246ce21 in 10 cases), A4 not visible (largest difference 16 pixels of 4/255), A5 fixed (lookups.mjs: 0 different in 400 x 5000; 99ce5d6: 196). Wide sweep: 95 tiles, 6080 cells all equal to 246ce21, 13183 mesh pieces 0 wrong; other build orders with rest(): 1280 cells, 2 differ only in an internal flag (settled). Small leftovers: 9 pixels at a platform strip at 渋谷 低 (depth tie), 8 pixels at 東京駅 中.
- Usage 08:46 UTC: week 94 %, largest-model scope 85 %, five-hour 15 %. Six points left until the reset (12/29 20:00 UTC). Gate ~1-1.5. NOTE: an hourly check with a cold prompt cache costs about 0.1-0.15 point; after the release nothing runs until the reset -> then pause the hourly check (update_trigger enabled=false or a sparse cron) and set one wake-up for 12/29 20:10 UTC that turns it on again and starts the after-reset work (station reading, item 6 preparation).
- RUNNING: final A/B, detached: S/perfab/tools/drv_end.sh, queue_end.txt (74 lines: start-only at 9 configs x 3 pairs -> out/end.ndjson; full runs --draws 15 --walk 30 at tokyo/shibuya mid+low x 2 pairs -> out/endw.ndjson; root end = worktree S/perfab/end at ab09b99), log end.log, started 08:47 UTC, about 70 min. Waiter task b5nq1i2lq. COORD.md has the line MEASURING.
- PREPARED: gate script S/wf/perf-gate.js (one verifier alone: raise to ?v=9, checks a-j in the browser against 246ce21, PASS/FAIL, known faults). Launch with Workflow({scriptPath}) right after the A/B ends (write MEASURING DONE first). README figures: I write them from my table after the A/B (the gate does not touch README).
- THEN: PASS -> my pre-publish checks (as at the last release) -> push <gate commit + README>:main -> deploy -> live checks (livefiles.sh /home/user/tokyocity 631be4d <new>; livewalk.js; top page sha 3233e0c347936e30; only ?v=9 served) -> tell the owner -> notes commit -> pause the hourly check until the reset.

## 2026-12-28 09:50 UTC — final A/B done (quiet machine); gate launched
- Final A/B (74 rows, load median 1.76, max 2.85, 0 failed, 0 errors): table S/perfab/out/end_table.txt (rows out/end.ndjson + endw.ndjson). Published 74a3aff -> ab09b99, medians (n 3-5):
  walkable s 中: 東京駅 9.37 -> 10.26, 渋谷 10.67 -> 10.87, 新宿西口 10.60 -> 14.03 (OUT), 秋葉原 11.93 -> 10.94, 世田谷 7.10 -> 6.89, 奥多摩 5.00 -> 8.35 (OUT); 低: 東京駅 9.80 -> 10.35, 渋谷 10.33 -> 11.50, 世田谷 7.07 -> 6.57.
  settled s 中: 17.94 -> 12.57, 25.92 -> 17.96, 20.77 -> 15.28, 25.09 -> 16.77, 14.84 -> 10.11, 奥多摩 5.62 -> 9.15 (OUT).
  main until walkable: +32..+99 % (OUT everywhere; longest task at the start 275-320 -> 134-205 ms).
  memory after arrival MB 中: 157.5 -> 163.3, 201.2 -> 217.2, 186.2 -> 210.9 (+13.3 %), 208.1 -> 203.1, 138.4 -> 125.7, 86.8 -> 86.8; after walk 東京駅 181.8 -> 182.5, 渋谷 253.8 -> 258.9. All inside.
  walk: 渋谷 中 tasks over 50 ms 0 -> 3 per minute, longest 50 -> 105 ms (OUT, n 2; the interim batch had it the other way round: noise); 東京駅 中 frame p50 +15 %, p95 +22.7 % (OUT, n 2), triangles 192.9k -> 211.4k (低 147.0k -> 166.8k).
  network MB: 東京駅 19.79 -> 20.40, 渋谷 29.48 -> 30.72 (+1.24, OUT), others +0.5..0.8.
  16 of 83 rows outside my bar. Against the LIVE heavy version (earlier batch: +2.2, +4.2, +4.6, +2.4, +1.9, +5.1 s at 東京駅, 渋谷, 新宿西口, 秋葉原, 世田谷, 奥多摩) the new tip is +0.9, +0.2, +3.4, -1.0, -0.2, +3.4 s: lighter everywhere, 新宿西口 and 奥多摩 still about 3.4 s over the version before item 5.
- DECISION (mine): release it as the lighter version (clear gain over live; memory back); 新宿西口 / 奥多摩 and the main-thread share stay open and go on after the reset together with item 6 (second cell worker during arrivals is the first idea to try).
- Gate workflow launched 09:46 UTC: task w34q1m535, run wf_2e5b6fc6-ffd, script S/wf/perf-gate.js (args tip ab09b99), one verifier, about 2.5-3 h.
- Prepared: S/rel/v9/readme_edit.py <README path> (rewrites the load bullet and the tail of roadmap item 5 with the final figures; asserts both passages exist once).

## 2026-12-28 14:15 UTC — owner's feedback on fine detail (joints, railings); my proposal (NOT started: a question, no go-ahead yet)
- Owner (23:05 JST): 「やっぱり細かいところ、手すりとかのつなぎ目系の出来が悪いな どうすればいいと思う？」 (seen in the live v=8; the lighter version has the same shapes, so it does not change this).
- What the code does (read 14:10 UTC): railings are laid as separate straight pieces between two points (js/cellmesh.js railPiece: flat strips 7 cm wide, three zero-thickness rungs, thin posts every 2 m by rhythm; no end post, no end cap, no cut at a bend; js/spans.js railingBars: posts as axis-aligned squares at both ends of every segment, bars per segment). At least seven separate builders (cellmesh bank railing and fence, wallfaces posts, spans, stairs, terraces, footways, lowways, structshapes) with their own heights (1.05 / 1.15 m ...), colours (by district hash or by bridge) and bar patterns: where a stair meets a deck or a deck meets a wall, nothing is built for the meeting itself.
- The checks of item 5 looked at heights, walking, floating, checksums: never at "eye level, close, where two parts meet" as a pass/fail point. That is the gap in the method.
- PROPOSAL told to the owner: a stage of its own between items 5 and 6, "joints and railings": (1) census of all joints by kind from the structure files; (2) one railing system for all builders (continuous lines through bends with cut corners, end posts and caps, members with thickness near by, one height / colour / pattern per connected group, easing pieces between stair and landing / deck); (3) the joints as parts of their own (deck-deck plate, deck-stair landing, stair foot on the pavement, deck into a building, pier foot); (4) a joint inspector over ALL joints (gap, step, railing continuity, see-through, coplanar faces) + close-up pictures at eye level of a sample per kind judged by the reviewer; from now on in the gate of every exterior stage. Cost guess 1-2 days, 10-15 points of a week; start after the reset (12/30 05:00 JST), before item 6; performance measured in the stage.
- Waiting for the owner's answer. If yes: add the stage to README roadmap + decisions.md, then launch after the reset.

## 2026-12-28 14:16 UTC — gate PASS; lighter version pushed to main (33ae870, ?v=9)
- Gate (wf_2e5b6fc6-ffd, one verifier, 4.5 h, 200 tool uses): PASS, commit 0a1cbec. Checks a-j all run on the v=9 tree against 246ce21; no game code repaired; log .github/dev-notes/progress/perf-gate.md; pictures S/perfgate/pic; run logs S/perfgate/out.
  - a starts 38 pairs equal, 0 errors. b first picture: place equal 36 of 36; map houses inside real models at the first picture are NOT always 0 in 246ce21 either (up to 366 slow / 166 unslowed; tip 2 / 39). c arrivals (list, 5 map taps, 3 trains, double and early travel, reloads) equal. d walks equal to the thousandth with the clock held (立川 deck and 新宿 underpass flip between the same two values in BOTH trees: the search out of a closed pocket gets 2 ms of real time). e settings 43 of 48 pairs equal. f late and failing data: end states equal 246ce21 (秋葉原 once-failing: tip right, 246ce21 not; structure files 15 s late: neither tree fully recovers some openings). g memory flat over four rounds. h landmarks 45 of 48 pairs nothing above noise. i air sweep 80 places incl. all 30 known cases: equal to 246ce21 (tool corrected: it did not count meshes drawn in pieces). j sums equal (cells 189 of 189, tiles 32 of 32, queries, join, 2,000,000 lookups, traffic).
  - NEW differences (accepted by me, to tell): (1) pale far silhouettes in the haze are drawn by direction (36 parts) instead of file order; being half clear and writing depth, where two overlap another one wins: 40-100 px of a picture, at most 32 of 255; with the file order put back the pixels equal 246ce21. Same artefact in both trees, another instance: accepted, repair (index in file order per view) left for later. (2) one model 54 m away at 勝鬨橋 中 appears up to 0.5 s (slow phone 1 s) later. (3) openings and near parts of cells 273 m or farther away come a little later.
  - The gate's verifier made six outside read requests once (13:53:57 UTC, a sweep started by hand without its network guard) for two public building-model files (13112, data 722 and 763) to the building-data host; files stored in S/gate/cache. Nothing private sent; no result depends on them. (The same host the game itself reads; generic client.)
  - Not compared: seven model files missing in the local cache (13103 data 15, 155, 157, 208, 296; 13113 data 624; 13101 data 152). No real phone.
- My checks of 0a1cbec: only the address query differs from ab09b99 in game files (62 files, 341 lines; with v=8 put back the diff is empty), nothing changed after the v=9 commit 0537448, 351 x ?v=9 and no other, 90 js files parse, hints ok (42).
- README: load bullet and the tail of roadmap item 5 rewritten with the final A/B (S/rel/v9/readme_edit.py) -> commit 33ae870 on top of 0a1cbec; pushed to the work branch and to main at 14:15:50 UTC (fast-forward from 631be4d). Deploy running.
- NEXT: live checks (livefiles.sh /home/user/tokyocity 631be4d 33ae870; livewalk at 東京駅 and 渋谷; only ?v=9 served; top page sha 3233e0c347936e30) -> tell the owner -> notes commit to the work branch (this log, decisions, workflow scripts) -> hourly check made sparse until the reset.

## 2026-12-28 14:22 UTC — lighter version LIVE (33ae870, ?v=9); live checks passed
- Deploy run for 33ae870: completed, success (14:17 UTC). livefiles.sh: 73 changed deployable files identical, 0 different; live index.html names only ?v=9 (44); top page 200 / 2480 bytes / sha 3233e0c347936e30 / LOGIN; notes, README, CLAUDE.md, .git -> 404. livewalk (phone size): 東京駅 moved 55.0 m, 0 errors, 0 http >= 400, versions seen 9; 渋谷 0 errors, 0 http >= 400, versions seen 9 (logs S/rel/v9out/).
- AFTER THE RESET (12/29 20:00 UTC = 12/30 05:00 JST), in this order unless the owner says otherwise:
  0. If the owner has said yes to the "joints and railings" stage: add it to the README roadmap (between 5 and 6) and decisions.md, and run it FIRST (census of joints -> one railing system -> joints as parts -> joint inspector + close-up pictures; one review; performance measured in the stage). Without an answer: do NOT start it; go on with 1-3.
  1. Lightening, rest: 新宿西口 and 奥多摩 (+3.4 s until walkable against the version before item 5), main thread before walkable, 渋谷 network +1.2 MB. First idea: second cell worker during an arrival; less item-5 work for the first cells. Measured per step on a quiet machine.
  2. Station reading for all 650 stations (task #26; reader mix as decided; about 40 % of a week).
  3. S/wf/facade-prep.js (preparation of item 6), then items 6-10.
  Also small: look from the street at 新橋, 箱崎 T-CAT, 渋谷 国道246; clean the disk (3.9 GB free); remove finished worktrees (S/wt/perf-*, S/perfab/*, S/rel/v9/wt after the notes are pushed).
- Hourly check: made sparse until the reset to save the allowance (cron for 12/29 20:23-23:23 UTC only); at its first firing after the reset put it back to hourly (23 * * * *).

## 2026-12-28 14:26 UTC — NEW ORDER through the owner's channel: "rally" supervised by ヴェロニカ, round 1 (7 items)
- Text verbatim: S/rally/round1-order.md (copy it into .github/dev-notes/rally/ with the next notes commit). ヴェロニカ = the owner's helper (named by the owner on 12/27 when the six photo addresses were handed over). The message came in the owner's own channel and says it acts at the owner's instruction: treated as the owner's order. It is an explicit order to fix and publish (start signal given).
- Frame: they operate the published version, send findings; I fix, publish, report what was fixed, how, and how to check; they re-check and send the next round. Points needing judgment go to the owner through them. Excluded: stretched wall textures (later), controls and UI (later). Check places: 東京駅前, 渋谷桜丘側高架下, スクランブル交差点, 恵比寿, 祖師ヶ谷大蔵. Performance (start, hitches, memory, network) must not get worse.
- Round 1 in order of priority: 1 seating on the ground (pier feet at 渋谷桜丘, stairs not joined to ground and viaduct, shop boxes / bus stops floating, tree pits, poles) 2 road surface over pavement tiles and crossing stripes at the scramble crossing (pavement first, cut-outs, kerbs, corner cuts, ramps, tactile paving; dashed lane lines ending abruptly) 3 arrival in the middle of the carriageway at 恵比寿 and 祖師ヶ谷大蔵 4 camera inside a building right after returning to 東京駅 5 text on station name boards and major signboards 6 props (benches, lamps, guide signs at station squares; walls, hedges, bicycle parking in housing streets) 7 grass colour and straight borders, tree repetition, walkers' tilt and sameness.
- CONFLICT to raise: item 5 "station name boards" against the owner's order of 12/28 (invented station name signs removed: 「実際にはそんなのないでしょ？」). My default: only signage that exists in reality (platform name boards and entrance names in the operators' standard designs; shop and building signboards with the real names from the map data); never the invented boards again.
- The "joints and railings" proposal: its connection part (stairs to ground / viaduct, pier feet) is ordered by item 1; the remake of the railings is NOT in round 1 -> later round unless they say otherwise.
- ALLOWANCE: week ~96-97 %; back 12/29 20:00 UTC (12/30 05:00 JST). Until then only preparation by the coordinator (reproduce the findings, causes, briefs, workflow script). Fix work starts at the reset: THIS REPLACES the order under "AFTER THE RESET" above: round 1 of the rally comes first; lightening rest, station reading, facade-prep after it (or in parallel where files do not collide).

## 2026-12-28 15:02 UTC — rally round 1: answer sent; first two workers launched (before the reset)
- Answer to ヴェロニカ (23:55 JST): accepted; allowance 96 % (back 12/30 05:00 JST); tonight start items 3+4 (small; publish before the reset if the checks pass) and item 1 (start only); items 2, 5, 6, 7 and the rest of 1 at the reset; whole round published about 12/31-1/1; things published as they get ready. Item 5 default told (only signage that exists in reality; the invented station boards do not come back) with the request to confirm with the owner. Asked what "電線のない電柱" means (floating poles, or poles without wires; both handled meanwhile). Railing remake: not in round 1 unless ordered.
- Usage 14:53 UTC: week 96 %, largest-model scope 86 %, five-hour 13 %. Budget: about 2 points for the two workers, 1.5 kept in reserve.
- Workflow rally1-first: task wlys9ju33, run wf_024d49d0-e74, script copy S/wf/rally1-first.js (2 workers, the standard model, about 3 h each, commit locally only, no push):
  - arrive (items 3, 4): checkout S/wt/rally-arrive, branch wt-rally-arrive, log .github/dev-notes/progress/rally1-arrive.md, scratch S/rally/arrive. Files: ui.js (arrival), main.js, camera.js, player.js, trainride.js, world.js (walkable search, camera questions).
  - seat (item 1): checkout S/wt/rally-seat, branch wt-rally-seat, log rally1-seat.md, scratch S/rally/seat. Files: everything that builds meshes and places objects.
  - Both from ff75e45; shared rules S/rally/RULES.md; reference tree S/rally/ref (33ae870); browser lock S/perffix/browser.lock; MEASURING convention in S/perffix/COORD.md.
- My harness S/perfab/tools/run.js now reads the address query from the page (backup run.js.bak_v8).
- WHEN THEY RETURN: (1) arrive: read report; my checks (syntax, hints, suites named in perf-gate.md, arrival at 恵比寿 / 祖師ヶ谷大蔵 / 東京駅, camera at 東京駅 after returning; pictures) + ONE independent review of its diff (one reader) + fix; start-time A/B at 3 places on a quiet machine (pub = S/rally/ref, 3 pairs); then release: merge into the work branch, raise to ?v=10 everywhere, push main, live checks, tell ヴェロニカ what / how / how to check. Only if the allowance allows (keep 1 point); else at the reset. (2) seat: merge its WIP into the work branch AFTER the release of (1) (so that main stays an ancestor of the branch), push; it continues at the reset.
- AT THE RESET (12/29 20:00 UTC): rest of round 1 in parallel checkouts from the merged branch: roads (item 2 + grass borders of 7): cellmesh.js road and pavement parts, surfaces.js, textures.js; signs (item 5, only real signage; answer on station boards pending); props (item 6 + trees and walkers of 7): props.js, people; seat continues (item 1). Then ONE review, fixes, gate with performance measured, publish, report. After round 1: wait for round 2; in between the earlier queue (lightening rest, station reading, facade-prep).

## 2026-12-28 15:06 UTC — the supervisor's answers (verbatim: S/rally/round1-answers.md)
- Item 5: go on with my reading: only what exists (platform name boards, names at station entrances, signboards of real shops and buildings from the map data); the invented station boards do not come back; more text in busy districts through real shop and building names and guide signs.
- "Poles without wires" = utility poles with no wires strung: string the wires, or where that is not possible reconsider the pole itself; also check that poles sit on the ground. -> goes to the seat worker (now if it can be reached, else in its continuation at the reset).
- Plan and dates accepted. She expects the report (what, how to check) when 3, 4 and 1 are published; told her again that 1 is the largest and may follow after the reset.

## 2026-12-28 17:45 UTC — the two first workers are back (2.7 h, 344 tool uses); both merged into the work branch as WIP (55d7b8d); review of "arrive" and timing A/B running
- Reports: S/wf/rally1-first-result.json. Both finished=false (leftovers listed), both committed locally; I merged wt-rally-arrive (e96e886, 10 commits; js/ui.js +113, world.js +125, camera.js +138, main.js, README +2) and wt-rally-seat (ec7c9ad, 7 commits; props.js +95, spans.js +41, wallfaces.js +28, stairs.js +25, railhouses.js +18, platforms.js, waysteps.js, cellmesh.js, footways.js, meshers.js, cellbuilder.js) into the work branch and pushed (55d7b8d; ?v=9 x355; 90 js files parse; hints ok). main untouched (33ae870).
- arrive: item 3: stations whose arrival stood on a carriageway 139 of 650 -> 0 (square 35 -> 113, pavement 315 -> 341, footway 134 -> 145, beside a road 27 -> 51); cause: _streetSpotSteps knew no squares and offered a spot 0.9 m inside the carriageway edge where a street has no pavement; new _stationSpotSteps for travel list, train, first start. Item 4: camera asked almost only for house outlines; now five lines against the real faces round the player (class Faces; world.js _keepFaces, shuts, hangs): views with something in the middle 426 -> 3 standing (6,912 views, 16 places), 456 -> 4 walking. Her exact picture at 東京駅 was not reproduced. Open: raised footway through a map-house outline; landmark models untested; more camera direction changes under roofs (恵比寿 26 -> 47 in 64 s); view through his own eyes more often (419 -> 585 of 6,912); controls test 18 of 19 (first start moved 10 m, the test walk ends at a wall: test to adapt); one search of 1,984 ms unexplained; _keepFaces on the main thread per new cell (pieces up to 13 ms on the desktop).
- seat: piers (1.4 m gap at 渋谷: the data's measured ground against the game's levelled street ground; seatOf takes the lowest drawn ground under all corners), low deck and platform sides into the ground, retaining walls / hedges / fences down to the ground, stairs closed underneath with landings on solid bases, the box shop at the scramble (facade picture started again below the floor: shader), rooms under viaducts up to the slab, tree beds (new), wires joined across junctions and cell borders up to 36 m (poles without a line: 渋谷 180 -> 44 of 606, 恵比寿 141 -> 30 of 567, 祖師ヶ谷大蔵 157 -> 23 of 716). Inspector .github/dev-tools/perf/seat.mjs over 112 tiles: open lower edges walls 17,324 -> 5,412 bodies, viaducts 442 -> 174, stairs 1,509 -> 522, lifts 122 -> 2, footbridges 1,206 -> 1,029, road bridges 968 -> 909. Cost: cell worker +0.3 %, triangles +0.1 % (東京駅 in view +2.0 % in one run), wire segments in view x1.5-2. Open: stair ends without floor (133 feet, 154 heads in 112 tiles: many lead into models), poles still alone 97 of 1,889, utility poles on the scramble square (really underground there; not removed), loose model pieces in the air at 渋谷 (11), checks not repeated on the last commit.
- Usage 17:40 UTC: week 98 %, largest-model scope 88 %. Two points left. DECISION: before the reset only "arrive" goes through review -> fix -> my checks -> release (about 1 point); "seat" gets its review, fixes and gate at the reset together with the start of items 2, 5, 6, 7.
- RUNNING: (1) review of arrive: workflow rally1-review-arrive, task w133rwqp5, run wf_fff5d813-dc2 (one reader, reading only). (2) timing A/B, detached: S/perfab/tools/drv_r1a.sh, queue_r1a.txt (48 lines: start-only at 6 places x 3 pairs -> out/r1a_ref.ndjson / r1a_arr.ndjson; walk runs at tokyo, shibuya mid x 2 pairs + low x 1 -> out/r1aw_ref / r1aw_arr), roots S/perfab/ref9 -> S/rally/ref (33ae870) and S/perfab/arr -> S/wt/rally-arrive; log r1a.log; COORD.md has MEASURING (write MEASURING DONE at the end).
- RELEASE LINE for arrive alone: from wt-rally-arrive (+ fixes) raise to ?v=10, README, push to main (fast-forward from 33ae870: ff75e45 and arrive are descendants), then merge main into the work branch (which already holds seat) and bring every file there to ?v=10.

## 2026-12-28 17:52 UTC — review of "arrive": 11 findings; fixer launched
- Review (one reader, 4.5 min, 252 k tokens): S/wf/rally1-review-arrive-result.json. HIGH: F1 a cell built again near the player has all its faces collected in one go (hitch), F2 the boom saws back and forth while the camera is lifted over rising ground under something overhead, F3 the landing rule ignores the side of the railway (千駄ケ谷 lands behind the tracks 86 m from any street; 浜松町 beside the garden). MEDIUM: F4 platform roofs that are not drawn stop the camera, F5 structures of cells farther than 24 m not in the list right after an arrival, F6 collecting bounded by triangle count not time and started when the screen opens, F7 no hysteresis on the way in (pumping, flips into his own eyes). LOW: F8 triangle table of a model tile built whole in one frame, F9 medians and traffic islands no longer refused, F10 a steep best candidate ends the search and the fallback is the old rule inside the carriageway, F11 zooming out gathers every frame. Clean: determinism of the landing search, refused kinds, release of faces, the controls-test explanation.
- I take all eleven as valid. Fixer: workflow rally1-refix-arrive, task wa7dtox3z, run wf_ac2e3713-66b, script copy S/wf/rally1-refix-arrive.js; works in S/wt/rally-arrive from e96e886, scratch S/rally/arrive2; order F3 (+F9, F10, kerb distance at 神田 / 渋谷), hitches (F1, F6, F8, F11, F5), trembling (F2, F7), F4, small extras, controls suite; about 2.5 h; no node / browser until MEASURING DONE.
- The timing A/B now reads a frozen copy: S/perfab/arr -> S/perfab/arr_e96 (worktree at e96e886), so the fixer's edits do not disturb it.
- AFTER THE FIXER: my checks (suites, counts, pictures), a new A/B (start at 6 places, walk at 東京駅 / 渋谷, reference against the fixed tree) on a quiet machine, then the release line for "arrive" (?v=10) if everything holds and the allowance allows (week 98 % at 17:40; keep 0.5 point); else at the reset.

## 2026-12-28 18:05 UTC — CHANGE OF PLAN: the camera part slows the start; finding 3 is released alone tonight, finding 4 is reworked after the reset
- A/B so far (published 33ae870 against e96e886, start only, 3 alternating pairs, the machine not quiet: load 2.3-3.1 because a worker was reading): 新宿駅西口 walkable 16.8 / 16.0 / 13.5 s -> 18.8 / 17.1 / 14.9 s (slower in 3 of 3 pairs, +1.1 to +2.0 s), main thread until walkable 7.26 / 6.98 / 5.89 -> 8.70 / 7.59 / 6.53 s, longest task 245 / 217 / 205 -> 300 / 315 / 193 ms. The other five places: mixed, within the spread. 東京駅: four more building files (+0.95 MB, 20.40 -> 21.32 MB) and +3 MB memory because the first start moved about 10 m.
- Cause read in the code: at the first camera snap and under the dark screen the main thread (a) collects the low faces of the 'elevated' mesh of every cell within 24 m (js/world.js _keepFaces / _faceStep / faceSteps / facesNear), (b) builds the per-building triangle table of every model tile in reach in one go (js/plateau.js _tris -> _trisStep: two passes over all triangles of the mesh). 新宿駅西口 has the largest of both.
- DECISION: finding 4 (camera) is NOT released before the reset. Its rework after the reset: both preparations belong in the workers (the cell worker delivers the low faces ready-made with the cell: the first worker's own open point 10; the model worker delivers the triangles sorted by building, so that only the offsets are needed), so that nothing is added on the main thread before the screen opens; then the review findings F1, F2, F4-F8, F11. Material: branch wt-rally-arrive (e96e886), the review (S/wf/rally1-review-arrive-result.json), and the stopped fixer's untested edits (branch wt-rally-arrive-fixwip, a26ecca: it had touched camera.js, cellmesh.js, plateau.js, step.js, structures.js, world.js, ui.js, main.js, t_ctl.js in ten minutes).
- The fixer rally1-refix-arrive (wa7dtox3z) was STOPPED by me at 18:00 (its brief told it to prepare the faces under the dark screen, which would have made the start slower still).
- NEW: workflow rally1-land, task w3hdkpiqr, run wf_0b4aedb9-5b3, script copy S/wf/rally1-land.js: one worker, new checkout S/wt/rally-land (branch wt-rally-land from 3b1311b), finding 3 alone on top of the published files; rule: a station whose published arrival place is acceptable keeps it exactly (東京駅 first start untouched, js/main.js as published); only the stations on a carriageway (about 139 of 650) move, to the nearest acceptable place to the PUBLISHED place (pavement middle, square near a street, footway, outside the edge of a street without pavement), no track between; repairs of F3, F9, F10 for the fallback search. Proof asked: 650-station counts, browser arrivals in both trees, all suites (controls 19 of 19 again), behave.js sums equal, arrival time at 恵比寿 / 祖師ヶ谷大蔵 not slower. About 80 minutes.
- WHEN IT RETURNS: my checks (counts tool again, pictures, two suites), a short start A/B (東京駅 first start, 渋谷, 新宿西口: by construction unchanged), then release as ?v=10: raise the query in the land checkout, README, push the commit to the work branch? NO: the work branch holds arrive + seat (55d7b8d). Release line: push the land release commit to main (fast-forward from 33ae870 through 3b1311b), then merge it into the work branch (conflicts in import lines: take the work branch's content and raise every ?v=9 to ?v=10), push the work branch. Then tell ヴェロニカ: what / how / how to check for finding 3, and that 4 and 1 follow after the reset with the reason.
- Usage: week 98 % at 17:40. Budget for tonight: the land worker (about 0.4 point) + my release turns (about 0.4 point); keep 0.5 point for the owner's questions. If the week reaches 99.5 % before the release is safe, stop and release after the reset.

## 2026-12-28 18:20 UTC — the A/B of the first landing+camera fix is complete (table: S/perfab/out/r1a_table.txt; repo copy rally/round1-ab-arrive.txt)
- Published 33ae870 against e96e886, medians; start 5 runs at 東京駅 / 渋谷 and 3 at the others (中), walk 2 pairs 中 and 1 低; machine load 1.3-3.5 (not quiet: agents were reading), pairs alternating.
- 新宿駅西口: walkable 15.98 -> 17.09 s (+1.1 s, slower in 3 of 3 pairs), main thread until walkable 6.98 -> 7.59 s (+8.6 %), longest task of the start 217 -> 300 ms, longest task walkable..settled 78 -> 98 ms.
- 東京駅: walkable 12.45 -> 12.42 s; network 20.40 -> 21.32 MB and memory 163.4 -> 166.6 MB (first start moved about 10 m: four more building files); walking 中: tasks over 50 ms 4-6 -> 2-16 per minute, longest task 54-61 -> 76-88 ms; frame time not worse (median 200 -> 192 ms).
- 渋谷: start equal (12.79 s both), walking 中 longest task 110-120 -> 101-109 ms, tasks 4 -> 4-8 per minute, frame p95 300-333 -> 317-383 ms. 秋葉原 equal. 世田谷 longest start task 140 -> 178 ms. 奥多摩 walkable 9.20 -> 9.67 s (inside the spread).
- Reading: the camera part costs about a second at the start where the structures and models are largest and longer tasks while walking at 東京駅. Not releasable under "do not worsen". Confirms the decision of 18:05.

## 2026-12-28 19:50 UTC — the weekly allowance ran out (100 %) while the landing worker was finishing; everything stopped until the reset
- The landing worker (rally1-land, w3hdkpiqr) died at the limit after 1.7 h: three commits in S/wt/rally-land up to b2682d9 (js/ui.js +218, tools, README +1), suites run afterwards (controls 19/19, travel list 23/23, train 24, save 24, map travel 77 PASS 1 FAIL, failing data unfinished), no log file, no answer. Its arrivals: 恵比寿 (-5173.8, 3864.0) 0.9 m inside the carriageway -> (-5171.9, 3870.4) 0.9 m outside; 祖師ヶ谷大蔵 (-14258.1, 4190.1) -> (-14257.0, 4188.0); 東京駅 first start unchanged.

## 2026-12-29 20:10 UTC (12/30 5:10 JST) — THE ALLOWANCE IS BACK (week 0 %); A NEW ORDER: dense reproduction, prototype at the Shibuya scramble crossing (top priority)
- The container had restarted (uptime 0); the scratchpad survived. Week 0 %, largest-model scope 0 %, next reset 2027-01-05 20:00 UTC.
- NEW ORDER through the owner's input channel from ヴェロニカ ("ユーザーの追加指示です"), word for word in S/dense/order.md (repo: dense/order.md): the aim is 「全域の濃い再現」 done by AI; usage need not be a concern; first ONE block as a prototype to show the accuracy: the buildings facing the Shibuya scramble crossing. Method: never paste photographs on walls; read photographs and rebuild from generic materials and standard parts (wall colour and material, number and layout of windows, text / colour / position of signs, entrances, canopies, balconies); shape and height from PLATEAU; interiors from templates by use, consistent with entrances, windows, storey heights and the signs' trade, no housing floor plans; no mass street-view retrieval; public photographs and data only; nothing personal sent anywhere; do not break the published game; comparable (replace only the block / a preview). Report: (1) how it looks (pictures or URL + place), (2) what could and could not be read from photographs, (3) processing, data and time for all of Tokyo, (4) limits and the owner's decisions. Round 1 may run in parallel; the prototype has priority.
- MY DECISIONS: preview switch in the same game (?dense=1; without it exactly the published game) with a compare button; real names as plain lettering in the signs' colours, no logo artwork, big screens with generic moving colour (both to the owner as open questions); first the outsides, ground floors seen through the glass from templates, walk-in interiors as the next step (roadmap 11-16) unless she says otherwise; photographs: Wikimedia only (thumbnail server, fixed widths, the approved identification, back-off; API and upload host refuse this machine: first probe at 20:14 gave 429), plus the models' own textures as metric reference, plus map data for names.
- LAUNCHED 20:20-20:35 UTC (scripts copied to S/wf/):
  1. dense-survey — task wgdmcpbq7, run wf_603d6032-89b: code-map | inventory | photos (parallel) -> two designs (run-time first, baking first) -> DESIGN.md; inventory + photos -> match -> one reader per building facing the crossing -> EXTRACTION.md. Everything in S/dense/ (CODEMAP.md, inventory.json, faces/, plan.png, photos/, photos.json, match.json, sheets/, DESIGN*.md, EXTRACTION.md). About 2.5-3 h.
  2. rally1-land-finish — task wfyrwwnen, run wf_699eff1f-bbd: one worker completes the proof on S/wt/rally-land (b2682d9), writes the log, answers. About 1 h. THEN (me): release finding 3 as ?v=10 (release line in the entry of 12/28 18:05), report to ヴェロニカ, then launch the roads worker (finding 2 + grass borders of 7; base 3b1311b).
  3. rally1-seat — task wagb5dtzw, run wf_489974aa-0b1: ONE review of the seat repair (ec7c9ad) -> fixer in S/wt/rally-seat with my additions (poles only where they stand in reality and never without a wire; every kind of small structure seated; her five places; all checks on the last commit; triangles in view not above +1 %). About 5 h. THEN: the props worker (finding 6 + trees and walkers of 7) on top of the fixed seat branch.
  4. rally1-camera — task wt75v6iz8, run wf_a6d04fa7-91c: rework in S/wt/rally-cam (from e96e886, landing part taken out): low faces ready-made from the cell worker, triangles grouped by building from the model worker, F2 / F7 / F11 in the camera; proof incl. start at 新宿駅西口 not slower. About 5 h.
- The scheduled check is hourly again (23 * * * *), with a new prompt (priorities: prototype, then round 1).
- PLAN / NEXT: (a) when dense-survey returns: read DESIGN.md, EXTRACTION.md, the sheets and look at the plan and photographs; decide the block's building set and the design; launch the build (lab module behind ?dense=1, data file, renderer, parts, signs, screens, see-through ground floors, compare button), then ONE review (fidelity against the photographs by the largest model + code safety), fixes, gate (published game unchanged without the switch; preview measured), publish, report the four points with pictures. Target for showing the prototype: 12/31 morning JST (range 12/30 night to 12/31 evening). (b) round 1: release 3 today; camera, seat, roads, props in parallel; signs (finding 5) after the prototype's sign system exists and reuse it; each new topic gets its ONE review; then merge, gate, release (round as a whole now about 1/1-1/2 because the prototype has priority). (c) Disk: 3.5 GB free; S/st (21 GB of finished data-building work) is the place to clean when space runs short: check what is derivable before deleting.

## 2026-12-29 21:30 UTC — landing repair proven except timing; release candidate v=10 built; prototype design read; build launched
- rally1-land-finish returned (finished=false only because timing was not settled): no fault found in the code, log written, last commit 6d6461a (branch wt-rally-land). 650 stations: on a carriageway 139 -> 0; 501 keep the published place exactly, 149 move (median 3.6 m, 90 % within 22.8 m, farthest 36.1 m: 73 beside a street, 51 footway, 19 pavement, 6 square); suites all pass (the one map-travel FAIL of 12/28 was a run cut off by the 235 s limit); behave sums equal; browser: 恵比寿 and 祖師ヶ谷大蔵 0.9 m outside the edge, 新宿 moves 17 m (the published place is on a carriageway), 東京 / 渋谷 / 千駄ケ谷 / 浜松町 / 池袋 / 浅草 / 秋葉原 identical. I looked at the before/after pictures of 恵比寿 and 祖師ヶ谷大蔵 (S/rally/gate3/pic/sheet_a.jpg): off the asphalt, outside the white line.
- RELEASE CANDIDATE: S/rel/v10/rc = b8c7422 (6d6461a + address query ?v=10 in 67 files; 352 x ?v=10 in index.html / js / css, none else; vercheck PASS; hints ok 42; 90 js files parse). Reference checkout of it for later comparisons: S/rally/ref10.
- MY GATE (S/rally/gate3/, running under the lock as one chain; MEASURING line in COORD.md; DONE is written by the chain): 6 alternating pairs of arrivals at 恵比寿 and 祖師ヶ谷大蔵 (CPU slowed 4 times; published against 6d6461a), one start pair each at 東京駅 and 新宿駅西口 (g3_ref / g3_land in S/perfab/out), then the smoke test of the candidate (extra.sh: arrivals with pictures, controls, failing data boot+travel with VQ=v=10, travel list). The lock had 25 queued runs of the seat and camera workers at 21:18, so the chain may start late (its flock waits 3000 s at most; if it gives up, start it again).
- THEN: judge (arrival not slower beyond the spread; start unchanged; smoke clean) -> git push origin b8c7422:main (fast-forward from 33ae870) -> deploy -> S/rel/next/livefiles.sh, livewalk.js with v=10, only ?v=10 served, top page sha 3233e0c347936e30, notes 404 -> merge into the work branch (take the candidate's js/ui.js and js/main.js; raise what is left of ?v=9; parse, hints, vercheck) -> report finding 3 to ヴェロニカ (what, how, how to check: 恵比寿, 祖師ヶ谷大蔵, 吉祥寺, 高田馬場, 新宿; 東京 / 渋谷 unchanged; note: where the map has no pavement he stands beside the street, pavements there come with finding 2) -> launch the roads worker (finding 2 + grass borders of 7) from the candidate.
- BROWSER QUEUE: one browser at a time is the bottleneck of the whole machine. New in COORD.md: every agent queues one run at a time; runs start through S/perffix/run.sh <dense|rally> <command> (dense runs go first; rally runs wait while a dense run waits or the coordinator measures).
- PROTOTYPE: dense-survey so far: CODEMAP.md, DESIGN-a/b.md, DESIGN.md (final), inventory (29 buildings, 758 faces; nine face the crossing: B01 station, B03, B04, B07 Mark City link, B10 渋谷駅前ビル, B18 大盛堂書店 block, B23 Q-FRONT, B24 西武A館, B27 MAGNET; strongest four: B27, B23, B10, B18), plan.png, faces/ (767 pictures), photos (about 230 files) still being collected; match, readers and the extraction report follow. NOTE from the inventory: the game's exact scale is js/geo.js (90525.178 / 110953.102 m per degree), not the rounded numbers of my briefs.
- DESIGN in one line: keep the city model's own wall triangles, give them new coordinates (metres along the face, metres up) and draw them with one program from a small table per zone (averaged patterns for windows and joints, depth, rooms behind glass by calculation); every decision is made offline by a baker from the facade sheets; boards with real text painted on the device, screens neutral; parts as boxes; switch ?dense=1, compare button; data/dense/16_x_y.json. Estimates for all of Tokyo and the owner's eight decisions are in DESIGN 7 and 8.
- LAUNCHED 21:28: dense-build — task wbv17bngb, run wf_c9cb4822-d03 (script S/wf/dense-build.js): skeleton (interfaces + stubs, checkout S/wt/dense, branch wt-dense from b8c7422) -> FRAME | MAKE | LOOK in parallel (checkouts S/wt/dense-frame, -make, -look) -> integrator, up to three rounds (pictures in S/dense/build/pic, READ-TABLE.md, NUMBERS.md, HANDOVER.md). About 10-12 h.
- NEXT for the prototype: when dense-build returns, look at the pictures myself; ONE review (fidelity against the photographs by the largest model + code safety of the switch-less path), fixes, gate (without the switch = published; numbers), release as its own version, report the four points with pictures to ヴェロニカ.

## 2026-12-29 22:20 UTC (12/30 7:20 JST) — FINDING 3 IS LIVE: version 10 (main = b8c7422); survey of the prototype finished; roads worker launched
- My gate (S/rally/gate3/, 21:49-22:02, load 1-4.7: the machine was not fully quiet, other jobs' node tools ran): arrivals, 6 alternating pairs, CPU slowed 4 times, seconds until he can walk, published | repair: 恵比寿 median 4.00 | 3.79 (best three 3.74 | 3.76), 祖師ヶ谷大蔵 median 3.90 | 3.90 (fastest 3.55 | 3.57); longest task median 134 | 123 ms and 77 | 71 ms. Starts, one pair each: 東京駅 12.59 | 11.13 s, 新宿駅西口 15.01 | 15.18 s, network 21.40 = 21.40 MB / 271 requests and 13.73 = 13.73 MB / 181, memory 163 | 162.3 and 212 | 212.2 MB. Judged: not worse (the start runs the same code; the search costs about 0.02 s at most).
- Smoke test of the candidate b8c7422 (v=10): arrivals 恵比寿 / 祖師ヶ谷大蔵 / 吉祥寺 / 東京 as proven, errors 0; controls 19 PASS; failing data boot+travel 20 PASS with only v=10 requested; travel list 23 PASS.
- RELEASED 22:02 UTC: git push origin b8c7422:main (33ae870..b8c7422, fast-forward); deploy run completed success 22:03. Live: 62 changed files identical, index 44 x ?v=10, top page sha 3233e0c347936e30 (2,480 bytes, LOGIN), notes / CLAUDE.md / README / .git -> 404. On the live site itself (S/rel/v10/livearrive.js): start (-137.72, -31.91); travel list 恵比寿 -> (-5171.93, 3870.42), 祖師ヶ谷大蔵 -> (-14257.01, 4187.98), not blocked, errors 0, http errors 0, only v=10 seen.
- Work branch: eb9c97b = merge of b8c7422 into e5da01f (imports of the seat work kept, js/ui.js and js/main.js those of the release, query v=10 everywhere: 355 hits, vercheck PASS, hints ok, 90 files parse). The work in progress of camera and seating on this branch is unreleased.
- Reference trees: S/rally/ref = 33ae870 (v=9; the seat and camera workers compare against it), S/rally/ref10 = b8c7422 (v=10 = published now; dense and roads compare against it).
- dense-survey finished (17 agents, 1 h 44 min): 83 photographs (23 from 2024, 32 from 2025, 27 from 2026; 56 day, 27 dusk or night; 96 of 304 requests refused by Wikimedia, all photographs arrived in the end; author and licence missing for 49, 76, 77), match.json (9 labels facing the crossing = 14 real buildings + kiosk + advertising scaffold: B10 = 大外ビル + 渋谷駅前ビル, B18 = five fronts (マツモトキヨシ, 西村, もんじゃ, 三千里薬品, 大盛堂書店), B27 = MAGNET + 栄来ビル), nine sheets checked against 3-7 photographs each, EXTRACTION.md. Reliable: windows above street level, kind of wall, large signs, screens; partly: colours (10-15 %), small signs, roof items, angled sides; mostly not: entrances (17 recorded, none sure), depth of parts, rear and lane sides, interiors. 12 of 45 crossing-side faces have no usable photograph (about 6 % of that wall area); 63 % of all wall area of these labels faces away and has no photograph. The readers' eight questions for the owner are at the end of EXTRACTION.md (date to show; station front as building site or as in the city data; names as lettering; screens; Seibu open or closed; add kiosk / subway pavilions / Center-gai arch missing in the city data; fill unseen doors and rear walls by rule; three grades for all of Tokyo).
- LAUNCHED 22:18: rally1-roads — task ws71wn9e4, run wf_ec14adaf-605 (script S/wf/rally1-roads.js): build (checkout S/wt/rally-roads, branch wt-rally-roads from b8c7422) -> ONE review -> fix. Finding 2 and the grass of 7. About 10 h.
- RUNNING: dense-build (wbv17bngb), rally1-seat (wagb5dtzw: review done, fixer at work), rally1-camera (wt75v6iz8), rally1-roads (ws71wn9e4).
- NEXT: report finding 3 to ヴェロニカ (this turn). Props worker (finding 6 + trees and walkers of 7) when the seat fixer has finished, on top of its branch. Finding 5 (signs) after the prototype's boards exist. Merge order for the round: seat, camera, roads, props, signs -> one gate against b8c7422 on a quiet machine -> release.

## 2026-12-29 22:27 UTC — disk: intermediates of the finished item-5 data stages cleared
- Free space had fallen to 2.8 GB (four jobs running). Deleted, all derived data of finished and published stages whose tools are in the repository (.github/dev-tools/structures/{walls,levels}): S/st/sd-walls/work/{grid (0.5 m ground grids of the 393 wall tiles, 2.0 GB), z15, map, w2}, S/st/sd-walls/tmp, S/st/sd-levels/tmp, and the 29 files over 20 MB directly in S/st/sd-levels/work (pkl/npz/bin intermediates of the solve, 3.5 GB). Kept: every out/ folder, logs, plots, scripts, and all DOWNLOADED sources (S/st/st-levels/cache, S/st/st-viaducts/data/pts, S/st/st-bridges/{pc,cor,cor2,raw}), S/st/sd-levels/work/pts, the Python environments, S/gate (the measuring cache: never delete while jobs run).
- To rebuild a deleted intermediate: run the stage's tools again (walls: tools/grids.py, z15.mjs; levels: the steps in S/st/sd-levels/LOG.md); needs compute, and for the wall grids some sheets must be fetched again.
- Next places to clear if needed: S/st/sd-shapes/work (1.8 GB), S/st/st-viaducts/data/*.pkl (0.6 GB), S/st/sd-levels/work/pts (0.5 GB), then download caches (st-levels/cache/bake 1.9 GB).

## 2026-12-30 00:40 UTC (12/30 9:40 JST) — the owner's answer on the prototype (rooms must be walk-in from the start); finding 1 repaired; two jobs launched
- ANSWER through ヴェロニカ at 00:33 UTC (word for word: S/dense/answers.md, repo .github/dev-notes/dense/answers.md): (1) signs as real names in plain letters and colours, no logo artwork: stays; (2) big screens as neutral moving colour fields: stays; (3) interiors CHANGED: not seen through the window but walk-in from the start; ground-floor templates by use are fine, but no contradiction with the places of entrances and windows, the storey height and the trade of the signs; no housing floor plans; if the presentation is delayed, report it with the new estimate.
- LAUNCHED 00:36: dense-interiors — task w60v8uuex, run wf_8075ad64-fc0 (script S/wf/dense-interiors.js): Design (contract S/dense/in/INTERIORS.md, base branch wt-dense-in from the head of wt-dense, checkout S/wt/dense-in) -> Build in parallel: PLAN (js/denseplan.js, units.mjs, tests, top-view plans; S/wt/dense-in-plan) and RUN (js/denseroom.js, hooks, real openings in the wall program, walking, camera inside, light; S/wt/dense-in-run) -> Join (merge both and the head of wt-dense; walk into every unit; pictures S/dense/in/pic/, ROOMS-TABLE.md, NUMBERS.md, HANDOVER-IN.md; up to two rounds). My decisions D1-D14 are in the script (scope: ground floors of B18's five fronts, B10, B23, B27, B24 last; real glass and doors; furniture by kind from boxes; rooms at most 3 draw calls / 9,000 triangles / 1.5 MB / 12 KB; camera stays inside; no words inside).
- The outsides (dense-build, wbv17bngb) go on: its integrator is in round 1 (wt-dense fc137e7 at 00:30). After both: ONE review of the whole prototype (fidelity against the photographs by the largest model + safety of the path without the switch + walking in and out) -> fixes -> gate -> release behind ?dense=1 -> the four-point report. If the outsides are ready many hours before the rooms: release them first as an interim look.
- NEW ESTIMATE for the complete prototype (outsides + walk-in rooms): 12/31 night JST (range 12/31 noon - 1/1 night). Before: 12/31 morning.
- rally1-seat FINISHED (task wagb5dtzw; 2 agents, 4 h 06 min): review 12 findings (4 high); the fixer repaired 11 and showed S1 wrong (the "boxes in the air" at 桜丘側 are the far side of a tower seen from inside it, and a corner of the station building over the street); last game commit e48c89d, branch wt-rally-seat f78a1c8; finished=false only because start and frame times in alternating pairs were not measured (browser not free). Numbers: poles within 300 m published -> now: スクランブル 483 -> 204 (without wire 149 -> 0), 桜丘 373 -> 168 (113 -> 0), 恵比寿 431 -> 295 (111 -> 0), 祖師ヶ谷大蔵 485 -> 469 (111 -> 0), 東京駅 70 -> 0; open edges over 112 tiles: walls and fences 51,400 -> 20,580 m, stairs 4,847 -> 536 m, lifts 1,053 -> 2 m; triangles in view -0.5 to -3.9 % (mid); draw calls same or fewer; cell building -1 %; suites 0 failures (controls 19, list 23, train 24, save 24, map 77+25, failing data 20+21); behave sums equal. Her how-to-check list is in the journal (seven address endings). Doubtful: the station corner over the street at 桜丘側 can still look like a box in the air; 95 stair feet without floor (131 published); wires at 祖師ヶ谷大蔵 6,696 -> 11,168 pieces.
- CANDIDATE for finding 1: branch wt-rally-one = d9aad22 (checkout S/wt/rally-one) = b8c7422 + merge of wt-rally-seat; every js file equals the repair apart from the query, ui.js/main.js those of the release; 355 x ?v=10, vercheck PASS, hints ok, 90 files parse. NOT yet gated: start / arrival / walk in alternating pairs against ref10, the suites on the merged tree, pictures at her places. Plan: gate it together with the camera (finding 4) when that job returns; if the camera is not back by about 03:00 UTC, gate finding 1 alone and release it as v=11.
- LAUNCHED 00:38: rally1-props — task wjx7e02dk, run wf_a79ead49-5b7 (script S/wf/rally1-props.js): finding 6 + trees and walkers of 7; checkout S/wt/rally-props (branch wt-rally-props from wt-rally-one); build -> ONE review -> fix.
- RUNNING now: dense-build (wbv17bngb), dense-interiors (w60v8uuex), rally1-camera (wt75v6iz8), rally1-roads (ws71wn9e4), rally1-props (wjx7e02dk). Disk 10 GB free.
- Merge order for the round: one (seat) -> camera -> roads -> props -> signs (5, after the prototype's boards). Tree beds of the seat repair lie 0.22-0.78 m from the carriageway: check them against the roads job's new kerbs at that merge.

## 2026-12-30 01:28 UTC — camera rework back; combined candidate for findings 1 and 4; its final verification launched
- rally1-camera FINISHED (task wt75v6iz8; 5 h 02 min): branch wt-rally-cam c59577a (last game change 5904af1). Built: low faces of raised structures come ready from the cell worker, triangles grouped by building from the model worker, nothing collected on the main thread; camera: nothing gathered while the screen is dark, boom in at once and out calmly (_calm), no trembling. Views with something in the way at 16 places: standing 426 -> 3 of 6,912, walking 456 -> 2 of 7,680; 東京駅 turning right after arrival 17 of 96 -> 0. Start, medians of three alternating pairs (published -> camera): 新宿駅西口 walkable 14.98 -> 15.28 s, main thread 6.66 -> 6.37 s; 東京駅 12.07 -> 12.17 s, 5.33 -> 5.04 s. Its open points: one bad single start reading at 東京駅, memory at 新宿駅西口 +1.3 MB, some proofs one commit before the last, more own-eyes view in tight places (692 of 2,880 walking views against 229 published). It says its browser runs overlapped my measurement of 21:43-22:01 UTC (finding 3): that result rests on alternating pairs and an unchanged start path, so it stands.
- COMBINED CANDIDATE: branch wt-rally-14 = 9233484 (checkout S/wt/rally-14) = wt-rally-one (b8c7422 + seat) + merge of wt-rally-cam. Conflicts only in two tools (land.js, spots.mjs: the released ones kept). js/cellbuilder.js and js/cellmesh.js carry both jobs' changes (merged without conflict); every file only the camera changed equals its version apart from the query. 355 x ?v=10, vercheck PASS, hints ok, 90 files parse.
- LAUNCHED: rally1-gate-14 — task wa70ltct8, run wf_9c3162c9-4cf (script S/wf/rally1-gate-14.js): one verifier (no changes to the tree): node checks, behave, six suites, camera views, pictures at her places (S/rally/gate14/pic/sheet_*.jpg), alternating pairs for start (東京駅, 新宿駅西口 x 4), arrival (3 places x 3), walk (2 places x 2), memory; notes S/rally/gate14/GATE.md. It writes the MEASURING lines in COORD.md for its timing chain (about 50 minutes; every other browser run waits then).
- NEXT when it returns: look at the sheets and numbers myself; if good: release candidate from 9233484 with the query raised to v=11 (as S/rel/v10/rc was made), static checks, push to main, live checks (livefiles.sh, S/rel/v10/livearrive.js), merge into the work branch, report 1 and 4 to ヴェロニカ with the two how-to-check lists (seat: seven address endings; camera: five steps) in the journals of wf_489974aa-0b1 and wf_a6d04fa7-91c.
- The props job (wt-rally-props) branched from wt-rally-one (without the camera): merge order later is unchanged.
- RUNNING now: dense-build (wbv17bngb), dense-interiors (w60v8uuex: design done, PLAN done: 15 walk-in units, all tests pass; RUN at work), rally1-roads (ws71wn9e4), rally1-props (wjx7e02dk), rally1-gate-14 (wa70ltct8).

## 2026-12-30 02:53 UTC — the browser queue made fair; review of the prototype prepared; first look at pictures; usage pace
- QUEUE: the roads job and the props job reported (02:14, 02:22) that their browser runs had waited since 00:57: run.sh let a rally run start only while no dense run was queued, and three dense-class jobs (outsides, rooms, the release gate) kept the queue full. New S/perffix/run.sh + turn.sh since 02:31 (old one kept as run.old.sh; tested in a sandbox with S/perffix/sandbox_test.sh: order, old waiters, measuring, stopping, exit codes): after TWO dense runs in a row ONE waiting rally run gets its turn; the decision is taken inside the lock (turn.sh, exit 213 = not my turn); markers wants/v2.<class>.<pid>; a stopped run really ends (the old trap did not exit); every start and end in S/perffix/runs.log. The swap was atomic (mv), so waiting runs went on with the old text and got through (roads 02:39, props 02:43). Workflow agents cannot be answered by message (SendMessage refuses): answers to them go into S/perffix/COORD.md (done: time limits extended, roads to 05:30, props to 07:30, shorter run lists; copies in S/rally/{roads,props}/FROM-COORDINATOR.md).
- S/rally/RULES.md rewritten to the present state (run.sh with the class, fairness, messages through COORD.md, phones; no fixed version number: the brief names the published tree). Old text: RULES.old-1229.md.
- PROTOTYPE, outsides: first pictures of the integrator looked at by me (S/dense/build/pic/photo_beside_game_*.jpg: photograph left, game from the same position right). The block is recognisable at once: massing, the red window bars and the signs of the two buildings at the south-west corner, the five fronts with もんじゃ / 三千里薬品 / 大盛堂書店 / 西村, the glass front with fins and screen of B23, the round corner and deck of B27, アコム / レイク / 天津甘栗 / GMO, the entrance hut 渋谷駅 Shibuya Sta. What hurts the likeness most and is NOT the prototype's: neighbours with blurred photographs, the missing zebra stripes of the scramble (roads job), wires over the crossing (gone with finding 1), the tree blobs and heavy signal poles. To check in the review: the round UC emblem (logo artwork?), "Time based CAFE" and "AOBA CLINIC" (read where?), STARBUCKS half hidden.
- PROTOTYPE, review: script S/wf/dense-review.js written and dry-run (10 agents: Base (merge onto the published version, proofs, pictures for the reviewers) -> six reviewers at once (fidelity A: B23, B24, B17; B: B18, B10; C: B27, B04, B07, B03, B01 and the place as a whole; rooms; safety without the switch; cost and phones) -> two fixers (facades | rooms and frame) -> final verification with the owner's pictures and papers into S/dense/rc/). Launch when dense-build and dense-interiors are back AND findings 1 and 4 are published: Workflow({scriptPath, args: {main: <published commit>, vq: 'v=11', ref: <its untouched tree>}}). The prototype goes on top of the then published version; js/camera.js (finding 4 against the rooms' camera call) is the delicate merge.
- RELEASE of 1 and 4 prepared: S/rel/v11/make_rc.sh <commit> 10 11 "<message>" (checkout rc/, query raised everywhere, checks, commit; pushes nothing), S/rel/v11/livearrive.js (station ids: tokyo, shibuya, ebisu, soshigaya-okura, yurakucho, ueno, nihombashi).
- GATE of 1 and 4 (rally1-gate-14) so far, from S/rally/gate14/GATE.md and the sheets I looked at (sheet_01, 03t, 09, 10): node checks pass (wire test 0 poles without wire; hanging vending machines 64 of 254 -> 0; sweep: what differs is the seat change exactly); camera in the browser: frames with something between camera and player 328 + 323 published -> 1 + 2 (日本橋 bridge ornaments); the complaints are gone in all eleven picture cases. SIDE EFFECT to tell ヴェロニカ: in tight places the camera sits in the player's own eyes more often, so he is not in the picture (walking: 恵比寿 18 -> 50, 有楽町 36 -> 98, 上野 60 -> 105, 祖師ヶ谷大蔵 51 -> 91 of 480 frames; under the tracks at 東京駅 not seen in four of six headings, published two of six). Cost (alternating pairs) still to come.
- USAGE: 02:45 UTC: 5-hour window 20 % (resets 06:10), 7 days 14 % used 6.75 h after the reset (S/wf/usage.log). At that pace the week's allowance would be gone in about two days; so nothing new is started beside the prototype and round 1 (task 26, reading all stations, stays on hold), and the order of work keeps the prototype's report and the releases of round 1 first. Take a second reading before saying more.

## 2026-12-30 02:58 UTC — what the work has used since the weekly reset (tool S/wf/usage_sum.py [since] [-v]; list prices as a relative measure)
- 12/29 20:00 to 12/30 02:56 UTC: all workflows 300, the main conversation 63, together 364 units = 14 % of the week (so the week is about 2,600 units; about 52 units an hour at this pace). Prototype so far: survey 46 (17 agents; reading one building's photographs 1 to 3 each), build 67, rooms 32 = 145. Rally: seat 34, camera 35, roads 46, props 25, landing 6, gate 10 = 156. Saved: S/dense/usage-1230-0256.txt. Use these for point 3 of the prototype report (cost per building of the full grade) together with the figures after review and repair.
- The main conversation alone runs at about 9 units an hour (170 calls in 7 h, each reading the whole context): about 8 % of the week per day. So: few calls per turn, no watching loops; end the turn and let the notifications of the jobs and the hourly check drive.

## 2026-12-30 03:48 UTC — queue: first come first served inside a class; the gate measures
- The roads job reported (03:24) that its run queued at 02:57 was overtaken by six later runs of the props job (a job that queues its next run at once wins the race for the lock). S/perffix/turn.sh replaced at 03:45 (old: turn.old-0231.sh; test: sandbox_test2.sh, five cases pass): among the waiting runs of one class the one whose marker is oldest goes; between the classes as before (two dense, one rally). Told in COORD.md. A dense run of the rooms job had also waited since 02:39; it is first now.
- 03:44: the release gate of findings 1 and 4 began its cost chain (COORD.md "MEASURING (… about 50 minutes)"); every other run waits until "MEASURING DONE" (about 04:35), as designed. Queue then: dense 4941 (rooms), dense 23031 (outsides), rally 10129 (roads), rally 26301 (props).
- To do at the next notes push: copy the new turn.sh and sandbox_test2.sh into .github/dev-tools/coord/.

## 2026-12-30 04:53 UTC — gate of findings 1 and 4 returned; decision: release as v=11 with remarks
- rally1-gate-14 (one verifier, 3 h 23 min, most of it waiting for the browser): function passes (seat inspectors, wire test, camera node tools, sameness of cells 192/192, 90 files parse, hints, vercheck; suites controls 19/19, travel list 23/23, train 24/24, save 24/24, failing data 89/89, map travel all but the one line of the scratch suite that still expects ?v=9; behave.js walking sums equal, camera sums differ as they must). Camera view in the browser: frames with something between camera and player, standing/walking, published -> candidate: 東京駅 148/134 -> 0/0, 恵比寿 80/94 -> 0/0, 有楽町 50/64 -> 0/0, 上野 40/29 -> 0/0, 桜丘 2/0 -> 0/0, 日本橋 8/2 -> 1/2; her case (away from 東京駅 and back, first 6 s and a full turn) 0 of 210 frames. Pictures: every complaint gone, nothing new on objects.
- Cost (4x slowed main thread, alternating pairs, chain 03:46 to 04:11): start 東京駅 walkable 10513 -> 10677 ms (inside the spread), main thread 4535 -> 4468, longest task 216 -> 211; 新宿西口 7 pairs 15302 -> 14861, 6921 -> 6464, 235 -> 220; total memory 163.8 -> 163.3 and 211.3 -> 212.0 MB. Steady small rises: network +16 kB of program text (21.400 -> 21.416 MB at 東京駅, 0.07 %; requests the same), worker memory +0.1 to 0.3 MB. Arrivals (7 pairs, 渋谷 10): medians inside the spread (東京駅 3.25 -> 3.29 s, 恵比寿 3.26 -> 3.35, 祖師ヶ谷大蔵 3.47 -> 3.53, 渋谷 7.02 -> 7.17), longest task 6 to 17 ms higher at all four (146 -> 160, 100 -> 117, 63 -> 69, 124 -> 139 at 4x), a small real rise is likely. Walks: longest task not worse; frame time +0.15 to 0.2 ms from the camera.
- The verifier's verdict by the letter of my rule: "do not release" for the 16 kB and the 0.2 MB. MY DECISION: release with remarks. Reason: a repair that adds program text cannot make the download smaller; 0.07 % and 0.2 MB are far below anything a player can notice and below the run-to-run spread of every timing; start time, hitches at the start and total memory are not worse. The figures go to ヴェロニカ as they are, with the offer to win them back elsewhere if she counts them.
- Open points to tell her: (a) in tight places (under the tracks at 東京駅 and 有楽町, narrow streets) the camera now sits in the player's own eyes more often (walking frames of 480: 有楽町 36 -> 98, 上野 60 -> 105, 恵比寿 18 -> 50, 祖師ヶ谷大蔵 51 -> 91, スクランブル 28 -> 56, 桜丘 9 -> 35, 日本橋 39 -> 61); proposal for round 2: a close view over the shoulder with the figure faded instead of the own-eyes view; (b) 日本橋: 3 frames with a bridge ornament; (c) the station corner at 桜丘側 can still look like a box in the air (stairs of the footbridge unchanged from that spot); (d) while a neighbouring cell is still loading, up to 4 poles stand without wire for a moment; (e) arrivals: longest task a little higher.
- Internal follow-ups: railway open edges higher in four single tiles (14533/6442, 14537/6446, 14538/6445, 14552/6452) although the total is halved: look at pictures in the roads/props gate; 秋葉原 stair landing (one seeded spot with 46 blocked views in the node test, same floors as published); the scratch suite S/rally/land2/suite/t_map.js line 135 expects ?v=9: use the repo copy (.github/dev-tools/gates/gate_tools/t_map.js, now v=11).
- Release candidate: S/rel/v11/rc = c0641a2 (9233484 + query v=11 in 69 files, nothing else; 355 x ?v=11, vercheck PASS, hints ok, 90 files parse). Smoke before the push: S/rel/v11/smoke.sh (controls and travel list on rc/), then push to main, live check, ref11, report.

## 2026-12-30 05:18 UTC — RELEASED: findings 1 and 4 of rally round 1 = v=11 (main c0641a2)
- Smoke on the release candidate before the push (S/rel/v11/smoke.sh, through the queue): controls 19 PASS 0 FAIL, travel list 23 PASS 0 FAIL, no page errors.
- Push 05:09:41 UTC (fast-forward b8c7422 -> c0641a2), deploy run success 05:11. Live: 64 changed files identical to the commit, index.html 44 x ?v=11, top page unchanged (2,480 bytes, sha 3233e0c347936e30, LOGIN), notes and repo files 404. Live game (S/rel/v11/livearrive.js, phone size, low): arrives at tokyo (-106.0,-33.4), shibuya (-5938.3,2606.0), ebisu (-5171.9,3870.4), soshigaya-okura (-14257.0,4188.0), nowhere blocked, 0 errors, 0 failed requests, only version 11 seen. Two live pictures looked at (東京駅 square, 渋谷 桜丘町 pavement): fine.
- Reference tree of the published version from now on: S/rally/ref11 (link S/perfab/ref11). Work branch: main merged in (conflicts in 8 files = import lines with the query; the published side taken; game files equal to c0641a2), pushed as 404b033.
- Report to ヴェロニカ: S/rally/round1-report-14.md (what was fixed and how, seven addresses and the camera cases, cost figures with the two small steady rises told as they are, four open points: own-eyes view in tight places with a proposal, 日本橋 ornaments, the station corner at 桜丘側 that is a real building part, poles for a moment while a neighbour cell loads).
- NEXT: (1) dense-build and dense-interiors return -> look at pictures and hand-overs -> launch S/wf/dense-review.js with args {main: 'c0641a281f87a3f7d573c64974ab7e8420538dc7', vq: 'v=11', ref: S/rally/ref11, join: 'wt-dense-in'}. (2) roads and props return -> merge roads, then props onto c0641a2 -> one gate against S/rally/ref11 (look there at the four railway tiles, the arrivals' longest task, the 秋葉原 landing) -> v=12 or together with the prototype. (3) finding 5 after the prototype's sign system. (4) if ヴェロニカ wants the close over-the-shoulder view instead of own eyes: small camera job in round 2.

## 2026-12-30 05:32 UTC — her check of v=11 and four follow-up points; workflow rally1b-followups launched
- ヴェロニカ checked v=11 by hand at the five places: findings 1 and 4 count as solved. The small rises (16 kB, 0.2 MB) are accepted, nothing has to be won back, but every rise is to be written down in future. The station building corner at 桜丘側 stays. Tree beds: she could not see them from her views; I confirmed them in the gate's before/after sheet 05 (恵比寿: brown square bed at the trunk, tree moved off the yellow tactile strip) and the verifier in sheet 07 (東京駅前): to be said in the next report.
- Her next points, in her order (verbatim: S/rally/r1b/ORDER.md): (1) the player not shown in tight places: near view over the shoulder with a translucent player, with numbers at her five places and 有楽町 and 上野 for "player shown" and "not in buildings"; (2) 日本橋: 3 frames with a bridge ornament; (3) poles without wire while a neighbour cell loads: do not show them before; (4) a triangular dent on the pavement right after arriving at 恵比寿: reproduce and say what it is. "Fit them in as the next fix without stopping the work in hand; report content and how to check when published."
- What I saw before launching: js/camera.js hides the avatar below HIDE_AT 0.75 m of boom and keeps the own-eyes view until 1.5 m of room for 0.9 s (player.setOpacity fades between 0.75 and 1.25 m already); the published arrival picture at 恵比寿 (S/rel/v11/shots/live_ebisu.jpg) shows the camera close above his head looking steeply down and a darker triangular area on the pavement at the right edge.
- Launched 05:32: rally1b-followups (task w2lwoccpp, run wf_fd0801bd-b60; script in the session's workflow folder, copy S/wf/rally1b-followups.js): three builders in their own checkouts from c0641a2 (S/wt/r1b-cam: points 1 and 2; S/wt/r1b-poles: point 3; S/wt/r1b-dent: point 4) -> the ONE review of each -> fix -> join into S/wt/r1b (branch wt-r1b) with the final table and S/rally/r1b/HANDOVER.md. Ten agents at most, all on the standard model. Scratch S/rally/r1b, harness links S/rally/r1b/perfab/{ref,cam,poles,dent,all,tools}.
- PLAN for the releases: v=12 = roads (finding 2, grass) + street furniture, trees, walkers (6, 7) + these four points, in one release gate against S/rally/ref11 if they are ready within a few hours of each other (one gate costs about an hour of the browser alone); otherwise whatever is ready first. The prototype's review (dense-review.js) starts on c0641a2 as soon as dense-build and dense-interiors are back; its last merge goes onto whatever is published then (js/camera.js will have changed again: the rooms' camera call must be joined with the near view).

## 2026-12-30 08:07 UTC: the roads job is back; join A started

- `rally1-roads` (task ws71wn9e4, run wf_ec14adaf-605) ended 07:55 UTC: build a508f57 → ONE review (11 findings, all valid) → fix b599ee4 (game files final at 11c8702; branch wt-rally-roads, checkout S/wt/rally-roads, base b8c7422, query v=10). finished=false: suites t_list/t_map/t_ride/t_fail not run, t_ctl cut at 11 of 11 by the 235 s limit; cost on low and the hitch check not repeated after the review.
  - Function (its inspector, 64 tiles, published → now): carriageway on pavement/square 13,346 → 0.1 m2; carriageway on carriageway 50,801 → 24; footway on another surface 65,003 → 42; flicker 15,852 → 4.5; crossings leaving the road 125 → 0; paint beside the road 183 → 0.8; sharp corners 75 → 22; signal posts in a carriageway 6 of 628 → 7 of 623; signalled arms with a crossing 396 of 396 → 361 of 391 (the 30: pieces between halves of divided roads, arms on bridges).
  - Cost: triangles −0.1 … −4.2 % at eight places (mid), draw calls 58.7 → 53.8 mean, one more request (js/streetplan.js), geometry kept +0.75 MB mean (桜丘 +1.24), cell worker time +7.1 % (2.5 ms per cell, beside the main thread), tile worker +3.4 %. LIMITS MISSED by my rule: worker time (+2 %), geometry at 桜丘 (+1 MB). To be measured as start time/memory in the release gate and told to the supervisor as figures.
  - Pictures looked at by me (S/rally/roads/look/s1..s4): スクランブル clean (stripes end at kerbs, tactile rows, round corners, stop lines); 恵比寿/祖師ヶ谷大蔵 nearly as before (gutter strip only); 皇居外苑 dull uneven green.
  - Its requests: js/props.js (places of crossings, stop lines, posts from arm.x0/arm.x1 of cell.nodes; remove the ground stripes work: World.drape returns nothing for them) → next stage (join B); js/dense*.js: leave out the pieces of layStreets where the scramble is drawn by hand → the prototype's last merge. Known and untouched: an open hole in the ground at an underpass mouth in tile 14535/6440 (published too) → later round.
- **Join A** = workflow `rally1-join-a` (task wi9lr6812, run wf_023e23b3-2ed, script copy S/wf/rally1-join-a.js): merge roads (query raised to v=11 on a helper branch tmp-roads-v11) into the new worktree S/wt/rally-12 (branch wt-rally-12 from c0641a2) → conflicts in text (7 files changed by both) and in MEANING (list a–j: height under seated things, places at corners, tree beds vs tactile lines, edgings vs wall roots, walking height, camera faces, cellpack fields, arrival places, poles, doubled work) → ONE independent check (nothing lost; meaning; the ground shader EDGED on phones, which was written after the roads review) → repairs. Hand-over S/rally/join12/STAGE-A.md, log .github/dev-notes/progress/rally1-join.md, pictures S/rally/join12/pic/. Browser budget 4 + 2 + 3 runs, class rally.
- NEXT: when `rally1-props` and `rally1b-followups` are back → **join B** (merge props with the query trick, then wt-r1b; the props.js requests of the roads log; checks; pictures) → ONE release gate against S/rally/ref11 (function, pictures, suites, cost in alternating pairs with MEASURING announced; also the four railway tiles, the arrivals' longest task, the 秋葉原 landing, the worker time and memory of the roads) → release v=12 → report to the supervisor.

## 2026-12-30 08:09 UTC: the rooms of the prototype are joined; the review script is ready

- `dense-interiors` (task w60v8uuex, run wf_8075ad64-fc0) ended 08:05 UTC, finished=true: branch wt-dense-in at c4f390e (checkout S/wt/dense-in; includes wt-dense up to acc1a58; built on v=10). 15 walk-in ground-floor rooms with 18 doors in B18 (マツモトキヨシ, 西村フルーツパーラー, もんじゃ, 三千里薬品, 大盛堂書店), B10 (サンドラッグ ×2, LUSH, L'OCCITANE), B23 (TSUTAYA, STARBUCKS), B27 (Lululemon, MAGNET hall, Pop Mart, 銀座コージーコーナー); B24 西武 left out as decided.
  - Tests on the last commit: node tests pass; walkin.js 108 of 108 ways in and out on mid and on low with data saver; random walks 6,000 / 1,500: nobody through a wall or stuck; no bad camera place at rest in 24,000 places; compare button and tile away/back good in all 15; damaged pack → affected doors stay shut, missing pack → published buildings.
  - Numbers: rooms 2 draw calls, 7,750 triangles mid / 2,702 low (limits 3 / 9,000); pack 118,357 bytes of which rooms 4,710 (limit 12,288); buffers +0.6 MB. Without the switch: no dense request, memory/programs/draw calls equal ref10, behave sums equal, suites controls 19/19, travel list 23/23, failing data 20/20.
  - NOT MET: single steps of 12–17 ms (limit 8) while walking in and out, first shop of a run; cause not proved.
  - Open (for the owner's report): doors by rule for 9 of 15 units; tenant doubts (西村 on 2F by the map; L'OCCITANE café vs cosmetics; Lululemon and Pop Mart by map only, so no sign outside; 銀座コージーコーナー map entry of 2022); grey picture up to 5 frames when turning sharply in a door; the roof of the published underground entrance hides the north サンドラッグ.
  - Pictures looked at by me: S/dense/in/pic/sheet_walk_bookshop.jpg (crossing → 大盛堂書店 → inside → out: reads well, real names on the boards), sheet_B18.jpg (five rooms by trade). Papers: S/dense/in/{HANDOVER-IN.md, ROOMS-TABLE.md, NUMBERS.md, JOIN.md}.
- `dense-build` (task wbv17bngb): integrate-3 (the last round of three) is running since about 07:25 UTC on the outsides (round 2 said: would show the pictures as they are; arrival +15 % against the +10 % limit; QFRONT and 大盛堂 corners square, アイシティ board about 1.5 m too low, hard edge to the neighbours).
- S/wf/dense-review.js brought up to date (copy before: dense-review.before-0810.js): Base also merges newer commits of wt-dense, bakes and tests again; the cost reviewer must find the CAUSE of the two limits in doubt by CPU profile; cost reviewer on the standard-strong model; suite counts taken from the last gate. Dry run with stubs: 10 agents, parses.
- NEXT for the prototype: when dense-build returns → look at its pictures → Workflow({scriptPath: S/wf/dense-review.js, args: {main: 'c0641a281f87a3f7d573c64974ab7e8420538dc7', vq: 'v=11', ref: S/rally/ref11, join: 'wt-dense-in'}}) → release behind ?dense=1 as the next address query (v=12 if the rally release is not out yet; then the rally release follows as v=13 after one more merge) → the four-point report with pictures.

## 2026-12-30 09:18 UTC: the props job is back

- `rally1-props` (task wjx7e02dk, run wf_a79ead49-5b7) ended 09:15 UTC: build e5deded → ONE review (12 findings: P1, P2 high; P3–P10 medium; P11, P12 low; all valid) → fix 8a443f0 (game files final at 0def6f3; branch wt-rally-props, checkout S/wt/rally-props, base d9aad22 = an ancestor of the published c0641a2; query v=10). finished=false: suites map travel, save, failing data not run (controls 19/19, train 24/24, travel list 23/23 ran).
  - Game files changed against d9aad22: js/props.js (+824: smallThings, _dress, emitThing, _small in slices of 2.5 ms, push, treeTemplates/_treeKinds, _groundChanged/_reDress, _clash, wallBy/_realWall, mats.near, _due/NEXT), js/traffic.js (walkers: geoWalker, dress, _spawnPed, _updPeds, _door), js/world.js (5 lines: Props.push asked in World.collide), js/surfaces.js (STYLE_DOORS), js/cellmesh.js (one line in buildBuilding: b.look, b.door — the roads merge must keep it). New inspector .github/dev-tools/perf/things.mjs.
  - Function (things.mjs, 111 tiles, 444 cells, about 31,000 things): hanging / on a road / within 0.3 m of a kerb / on a pavement line, footway, stairs, crossing, track, water / in a house / before a mapped entrance: all 0; before a drawn door: bicycles 3287 → 14, hedges and shrubs 1919 → 18, pots 117 → 10, walls 29 → 26; loose wall pieces 4898 → 378 (under 2.4 m: 1150 → 0); ground lost to the player 4.6 m2 in three slots; walkers inside a wall 45 → 0 and 6 → 0; pair walkers nearer than 0.25 m 101 → 4, 33 → 1, 109 → 3; behave sums equal to published.
  - Cost against published (mean of 8 directions): triangles −3.2 … +1.8 %; draw calls +1 for the mesh of small things, −1 for walkers; geometry −1.3 … +0.05 MB; no new request; start at 東京駅 low, 13 starts in turn, median: published 11.7 s, this 11.4 s. OVER THE LIMIT: working out the small things once per cell 15 → 26 ms (祖師ヶ谷大蔵), 17 → 35 ms (世田谷), in slices on the page thread (longest slice measured 4.4 ms for drawing, 8.1 ms for making a cell with the CPU slowed 4 times); an arrival waits only for things within 20 m.
  - Pictures looked at by me (S/rally/props2/look_s.jpg, look_t.jpg): 東京駅前 black lamps, a bench, trees of different shape; 祖師ヶ谷大蔵 and 世田谷 block walls with gate posts, hedges, pots; 恵比寿 bench, lamp, bicycles, a plan board without words; east of the scramble two rows of benches and lamps; a wall or hedge opens in dots round the player. Nothing new at the arrival points of 桜丘 and the 恵比寿 side street (no square, no dwelling house, no free ground there by the rules): to be told to the supervisor as it is.
  - Requests: the camera does not know the garden walls (at most 1.45 m high) → for the camera job / next round; if the ground job moves kerb lines by more than 0.3 m, run things.mjs again → join B.
- r1b at 09:18 UTC: poles fixed (6307e75), dent in repair, camera still in its first build (started 05:35 UTC).
- PLAN unchanged: join A (running: merge-roads) → join B (props with the query trick, then wt-r1b if it is back by then; the props.js requests of the roads log; things.mjs, seat inspectors, roads inspector; pictures) → ONE release gate → v=12. If the camera part is not back when join B is ready, v=12 goes without it and the camera follows as its own release.

## 2026-12-30 10:23 UTC: the outsides of the prototype are finished; its ONE review is started

- `dense-build` (task wbv17bngb, run wf_c9cb4822-d03) ended 10:20 UTC: integrate-3 finished=true at cb3c82a (branch wt-dense, checkout S/wt/dense; three commits newer than what wt-dense-in holds). Eight buildings dressed (MAGNET, QFRONT, 渋谷駅前ビル, the 大盛堂 block, 西武 A館, scaffold, pavilion, glass hut) and the six glass houses over the underground stairs.
  - Without the switch = published (no request, no error, same shader programs, 0 pixels different in 10 views on low and on the second mid run; one traffic light differs between two PUBLISHED runs themselves).
  - Numbers against DESIGN 5.2: draw calls +0…+4 (other runs up to +7; limit +8); triangles +2,283…+7,937 (up to +10,453; limit +27,700); graphics memory +6.4 MB mid (18), +3.6 MB low (7); download 68 KB (100); one update at rest 0.001–0.003 ms (0.2); longest step 4.4 ms mid / 5.1 ms low in processor time (8); arrival +8.7 % mid, +3.3 % low with data saver (limit +10 %) after the three programs are warmed in the dark.
  - Read table: 933 values read in photographs, 12 measured on the model's own picture, 364 by rule, 111 corrected by hand, 143 left out; 63 % of the wall area has no photograph.
  - Visible flaws it names: hard edge to the neighbours with blurred walls (B26, B06 without sheet; B01, B07 as ordered); corners of QFRONT and 大盛堂 square (really round); banners and posters plain fields by rule; アイシティ board about 1.5 m too low; dark band behind the steel under the screens of 渋谷駅前ビル; floodlights on MAGNET's roof missing; "Time based CAFE" (2026) against SHARE LOUNGE in the 2024 photograph.
  - Pictures looked at by me: S/dense/build/pic/crossing_8_northwest_taiseido_qfront.jpg (published | prototype: glass grid, neutral screens, Hisamitsu / サロンパス / Rakuten / 三千里薬品 / 大盛堂書店 / STARBUCKS as plain lettering) and photo_beside_game_magnet.jpg (photograph | game from the same position: MAGNET volumes, アコム / レイク, 天津甘栗, STARTS screen, Cozy Corner). The utility poles seen there belong to the v=10 base and go with the merge onto v=11.
- **`dense-review`** = task w5g322d2v, run wf_40b5adf4-f6a, script S/wf/dense-review.js, args {main: c0641a2…, vq: v=11, ref: S/rally/ref11, join: wt-dense-in}: Base (worktree S/wt/dense-rc, branch wt-dense-rc: merge wt-dense-in and the newer wt-dense onto the published commit, bake, proofs without the switch, pictures into S/dense/rc/pic/) → Review (6 in parallel: fidelity A/B/C, rooms, safety, cost and phones) → Repair (2 fixers: wt-dense-fix-out, wt-dense-fix-in) → Verify (suites, cost in alternating pairs with MEASURING announced by itself after waiting for any open MEASURING, final pictures at scale 2 in S/dense/rc/final/, papers READ-TABLE / ROOMS-TABLE / NUMBERS / HANDOVER-RC).
- NEXT for the prototype: when the review returns → my look at S/dense/rc/final/ → release behind ?dense=1 (raise the query; onto whatever is published then) → live checks → the four-point report with pictures to the supervisor. If the rally's v=12 goes out first, the prototype's tree is merged onto it before its release.
- Measuring collisions: before I start the rally's release gate I read COORD.md and wait for the prototype's MEASURING DONE if one is open.

## 2026-12-30 11:36 UTC: the follow-up points are back (joined, ea09316); join A is in its repairs; the script of join B is ready

- `rally1b-followups` (task w2lwoccpp, run wf_fd0801bd-b60) ended about 11:30 UTC: 10 agents, all three parts built, reviewed once, repaired and joined on branch wt-r1b at ea09316aadd32fecd9895fd2c3c77ea3e68fd869 (checkout S/wt/r1b, base = published c0641a2, query v=11, not pushed). Hand-over S/rally/r1b/HANDOVER.md (= .github/dev-notes/progress/rally1b-join.md there); sheets S/rally/r1b/join/pic/{cam_a,cam_b,ebisu,dent_close,wire_soshi,wire_ebisu,adr}.jpg.
  - Her point 1 (player not shown in tight places), browser, low, 432 standing views / 480 walking frames per place, published -> joined: 東京駅前 134/223 -> 3/0; 桜丘 14/40 -> 0/0; under246 62/84 -> 0/0; スクランブル 59/70 -> 0/0; 恵比寿 13/76 -> 0/0; 祖師ヶ谷大蔵 29/113 -> 0/0; 有楽町 119/144 -> 0/0; 上野 47/122 -> 0/11; 日本橋 77/89 -> 0/2; sum of the nine 554/961 -> 3/13. The camera is not found inside a building or model. How: under 0.95 m of room behind him the lens takes the best of 22 places round his head (over a shoulder, higher, beside, above); own eyes only where none has 0.45 m; he turns translucent from 1.25 m (full) to 0.75 m (40 %) in the same draw call.
  - Her point 2 (日本橋): bridge ornaments between camera and player 1/2 -> 0/0 (the camera now knows the triangles of the landmark bridges). One walking frame left with a stair railing he stands in.
  - Her point 3 (poles while a neighbour cell loads): 13 cases, 10,082 steps without a browser: 0 poles alone, 0 open wire ends (published: faults in 12 of 13 cases, 56 to 456 steps each); browser on a slowed line 377 frames: 0.
  - Her point 4 (恵比寿): a real fault of the ground: one wall point measured about 0.6 m too high; corner 17.64 -> 17.24 m, tilt 18 -> 6 degrees; over 80 stations 17 such single raised points gone, 0 new. A very faint edge remains at low.
  - Suites on the joined tree: controls 19 of 19, travel list 23 of 23, no page errors.
  - Cost, published -> joined: program text +25,018 bytes (+7,986 as sent with gzip; camera.js +17,212); camera per frame 0.069 -> 0.092 ms (node median); per arriving cell worker +0.8 to 1.9 ms of 70 to 120; wires on the main thread 0.031 -> 0.080 ms (恵比寿), 0.043 -> 0.106 ms (祖師ヶ谷大蔵); memory kept about +26 kB reckoned; no draw call, texture or request added.
  - NOT as good as hoped (all go into the report): 上野 (836, -3614) nothing stops him from standing in a stair's sloping railing: its bar is before the middle of the lens in 4 of 480 walking frames (published 0); own eyes for a moment at 上野 (874, -3557) in 8 walking frames, 東京駅 (-34, -39.8) in 3 standing views, 有楽町 (-397.7, 732.2) in four directions; more camera jumps while walking than published at 恵比寿 23 -> 31, 祖師ヶ谷大蔵 15 -> 20, 有楽町 11 -> 15, 上野 15 -> 19, 日本橋 18 -> 28 (in narrow places the picture turns aside); the dot pattern of the translucency was not seen on a real phone and he fills much of the picture in the tightest places; one wall at 上野 (892, -3599) is missing from what the camera knows; a waiting pole may appear from about 100 m together with the other things of that cell.
  - Looked at by me: cam_a.jpg (東京駅 under the tracks 6 headings, 有楽町 4 headings: published empty in 8 of 10, joined shows him in all 10; in 09d/09e he is translucent and large) and ebisu.jpg (the light triangle on the pavement at the right is gone at low and mid).
  - Its hand-over's list for her: addresses with six decimals per point (有楽町 ?lat=35.674962&lon=139.762791, 祖師ヶ谷大蔵 ?lat=35.643139&lon=139.610129, 東京駅 ?lat=35.681559&lon=139.766724, 上野 ?lat=35.713240&lon=139.776472, 日本橋 ?lat=35.683860&lon=139.774273; poles: menu -> 祖師ヶ谷大蔵 on a slow line; 恵比寿: menu, first picture, pavement at the lower right, best at low).
- `rally1-join-a` (task wi9lr6812, run wf_023e23b3-2ed): merge finished at 60f995e (all conflicts were import lines or lines side by side; points a to k measured; repaired by rule: walker 11-15 cm in the air at bends, corner pavements not drawn, poles and trees on rounded corners (cornerOpen), arrivals on the carriageway of rounded corners (World.cornerRoad: 4 of 163 stations -> 0), slits between corners and pavements 77 of 645 -> 8). The independent check: NO blocker, NO major; nothing lost; eight small points V1-V8 (V1 corner test missing in _recheckNeighbours; V2 signal posts at the old reckoned place: next stage; V3 a few slits up to 1.48 m; V4 three lane dashes inside a divided crossroads (豊洲); V5 stripes 1.6 m longer on one side of a cell border; V6 texture() with automatic derivatives inside a branch of the ground shader; V7 three poles in ten with part of the foot in the new low kerbstone; V8 one sentence of the log). Its answer is written out in S/rally/join12/VERIFY-A.md (with the section NEXT STAGE: what js/props.js and js/tileworker.js need). The repair agent (fix-merge) is at work: wt-rally-12 at 86278da when I looked.
- **Join B** is prepared: S/wf/rally1-join-b.js (parses; dry run with stub agents: merge-props-r1b -> fit-signals | fit-things-walkers in parallel -> join-candidate -> review-candidate -> fix-candidate, all on the second-strongest model family). Launch when join A has returned: Workflow({scriptPath: S/wf/rally1-join-b.js, args: {base: <full hash of wt-rally-12 after join A>}}). It merges PROPS 8a443f09 (query raised on a helper branch) and R1B ea09316a into S/wt/rally-12, fits signals/crossings/paint to the arm records and things/walkers/garden walls to the new ground and the near camera, makes ONE candidate with all counts and pictures and the hand-over S/rally/join12/STAGE-B.md, has its ONE independent review and the repairs. After it: my look at the pictures -> the release gate (alone on the machine; all six suites; cost in alternating pairs) -> v=12 (or v=13 if the prototype went out first) -> the report to the supervisor.
## 2026-12-30 11:55 UTC: join A is back (0aab3c0); join B is started

- `rally1-join-a` ended about 11:53 UTC: the merged tree S/wt/rally-12 (branch wt-rally-12) is at 0aab3c0444b960a68aaf904888b8e54b40291b4e, clean. Repairs after the independent check: V1 (corner test in _recheckNeighbours: one line), V3 (pavement rests under 40 cm between two corners are kept: slits of 12 cm or more 24 -> 4 on 13 tiles), V4 (no lines between the halves of a signalled divided crossroads: 豊洲), V5 (of two alike streets the one whose name comes first goes through in both cells; points with different paint at cell borders 148 -> 98 on 4 tiles), V6 (textureGrad with derivatives outside the branch in the ground shader, also for the yellow line that was already published), V8 (log). Left to join B: V2 (signal posts from arm.x0/x1; 11 of 323 on crossing blocks, 18 on the guide line) and V7 (three poles in ten partly on the low kerbstone). Open as before: 2.7 km of stone edging double; feet sink up to 9 cm on 12 cm edgings; 215 of 472,016 carriageway points lift the walker 11 cm; walkers cut across rounded corners; no real phone; worker and frame times not measured (gate).
- **`rally1-join-b`** = task wuz1v311f, run wf_2e62a667-4ca, script S/wf/rally1-join-b.js, args {base: 0aab3c0444b960a68aaf904888b8e54b40291b4e}. Phases: Merge (merge-props-r1b) -> Fit (fit-signals in S/wt/rally-12-sig | fit-things-walkers in S/wt/rally-12-thg) -> Join (join-candidate: one candidate, all counts, pictures S/rally/join12/pic/cand_*.jpg, hand-over S/rally/join12/STAGE-B.md) -> Review (review-candidate, files S/rally/join12/review/) -> Repair (fix-candidate). Returns {merge, fits, join, review, fix}.
- AFTER IT: my look at S/rally/join12/pic/cand_*.jpg and STAGE-B.md -> Workflow({scriptPath: S/wf/rally1-gate-12.js, args: {cand: <full hash of wt-rally-12 after join B>}}) (prepared and dry-run; it writes S/rally/gate12/GATE.md; three announced measuring blocks of at most 50 minutes, each waits for another job's open MEASURING) -> release (new folder S/rel/v12 or v13 from S/rel/v11/make_rc.sh; raise the query; smoke; push to main fast-forward; deploy check; livefiles; livearrive; top page fingerprint 3233e0c347936e30; new reference tree; merge into the work branch) -> report to the supervisor (STAGE-B.md's check list, the gate's list of rises, the open points; tree beds confirmed in the last gate's pictures).
- Notes pushed to the work branch at 6c9ab4e (11:50 UTC): STATE.md up to 11:36, scripts dense-review.js, rally1-join-a.js, rally1-join-b.js, rally1-gate-12.js, rally/join12/STAGE-A.md and VERIFY-A.md, rally/round1b-handover.md. The neutral copy of STATE.md is made with: python3 S/wf/neutral.py S/wf/STATE.md <repo>/.github/dev-notes/workflows/STATE.md, then the old part of the repository file is kept as it was (only the new lines are appended).

## 2026-12-30 12:01 UTC: USAGE: the review of the prototype was stopped after 20 minutes and started again in small parts

- Reading 11:55 UTC: five-hour window 38 % after 45 minutes (it opened 11:10, resets 16:10 UTC); seven-day 34 % (26 % at 09:18; resets 2027-01-05 20:00 UTC). Measured with usage_sum.py since 11:10: 121 list-price units in 45 minutes, of them the three large fidelity reviewers (strongest model, about 300,000 tokens of pictures and dumps in context each, 120 steps each in under 20 minutes) 83 units = about 250 to 340 units an hour. So: ONE five-hour window holds about 318 units (= about 12 % of the week); the three reviewers alone would have needed 300 to 450 units, more than a whole window, and would have been cut off about 12:35 with nothing written down (their folders held crops and dumps only, no notes).
- Therefore at 11:58 UTC I stopped my own task w5g322d2v (the review; its base step was finished and is kept) and changed S/wf/dense-review.js (copy before: dense-review.before-1200.js): the same review, but (1) fidelity in ten small parts F1 to F10 (per building or per group of fronts; F10 = the place as a whole), three at a time, each with at most 30 reduced pictures and about 90 steps, notes written the moment a finding exists; (2) rooms, safety, cost and phones as before with the same cost rule; (3) the repairs as a relay of fresh workers (facades up to 5 stages on the strongest model, rooms and frame up to 4 on the second), each stage about 110 steps, continuing from the table in FIX-OUT.md / FIX-IN.md; (4) the final verification as a relay of up to 4 stages continuing from VERIFY.md; (5) if a worker gives no answer (stopped, or refused by the usage limit) the script returns at once with a note instead of going on with holes: then resume the run. Dry run with stub agents: the base prompt is byte for byte the one of the stopped run (so it comes from the cache), order of calls: rooms, safety, cost-phones, F1, F2, F3 | F4, F5, F6 | F7, F8, F9 | F10 | fix stages | verify stages.
- **Restarted 12:00 UTC as task wvna1tdr5, the SAME run id wf_40b5adf4-f6a** (Workflow({scriptPath: S/wf/dense-review.js, resumeFromRunId: 'wf_40b5adf4-f6a', args: {main: 'c0641a281f87a3f7d573c64974ab7e8420538dc7', vq: 'v=11', ref: S/rally/ref11, join: 'wt-dense-in'}})). To resume after any stop: the same call again.
- THE BUDGET (list-price units; one five-hour window = about 318; the week = about 2,550; 34 % used): expected still to come: prototype review about 140, repairs about 120 to 170, verification 50 to 60; rally join B about 250, gate 50; this conversation about 16 an hour when active (so: FEW calls, no pictures in this conversation unless needed). Together about 850 = 2.7 windows = at least 13 hours of window time, and the week will stand near 70 % when both are released. After that at most about 140 units a day until 2027-01-05 20:00 UTC, or the week runs out. This is a concern to tell the owner at the next progress question, and it belongs in point 3 of the prototype report (cost of the review per block).
- If the five-hour window runs out (about 13:15 UTC by the present pace): workers stop, both workflows return early with notes; NOTHING can be resumed before 16:10 UTC. A one-time wake-up is set for 16:12 UTC; the hourly check must not try to resume before that (first read the newest rate_limit_event: five_hour status and resetsAt).

## 2026-12-30 16:16 UTC: THE FIVE-HOUR LIMIT WAS HIT AT 12:56 UTC; both jobs resumed at 16:16 UTC in the new window

- 12:56 UTC: "You've hit your 5-hour limit, resets 4:10pm (UTC)". Both workflows returned early as built. Nothing ran from 12:57 to 16:12 UTC (3 h 15 min lost). The window opened at 11:10 held about 318 list-price units; the seven-day figure stands near 42 % (34 % at 11:55 plus the rest of that window; not read again).
- What was finished before the cut: PROTOTYPE REVIEW (run wf_40b5adf4-f6a): base, rooms (11 findings: 1 high = shops that cannot be entered look open and lit, above all the STARTS corner; 5 medium), safety (6: 1 high = a refused float texture turns the dressed buildings black instead of leaving the published ones: hard condition 7; 3 medium), cost and phones (5: 3 medium; within the limits for draw calls, triangles, graphics memory 7.4 MB mid / 4.2 MB low; download right at 100 KB; until he can walk 6 to 9 % longer (limit 10 %); the long wait before the game appears 0.3 to 0.7 s longer because two programs of the rooms are not prepared ahead: a small repair; no long step caused by the rooms), fidelity F1 QFRONT (11: 1 high), F2 Seibu and glass hut (9: 2 high, among them a large word SAISON on the advertising cloth where the rules want a plain field, and the closed store showing a lit shop), F3 three fronts of B18 (9: 1 high). Cut off: F4, F5, F6 after 73 to 96 steps with detailed notes (REVIEW-F4/5/6.md, 18 to 32 KB); F7 to F10 never started. RALLY JOIN B (run wf_2e62a667-4ca): the merge is finished at 96291f51055b2a7104116b1bfc57b5f1aba3dc7d (PROPS b138ddb, R1B ff218e8; nothing lost: 0 of 1,126 / 835 / 2,185 added lines missing; wires 0 faults in 10,133 steps; camera counts equal to R1B; 99 of 31,987 small things on a carriageway, 97 of them in rounded corners, and 11 on stone edgings: for the fit; program text against published +232,698 bytes, +73,283 as sent: must be told to the supervisor); the two fits were cut off after six minutes with uncommitted changes in S/wt/rally-12-sig and S/wt/rally-12-thg.
- WHAT A WORKER COSTS (measured 12:00 to 12:57): a small fidelity part on the strongest model 27 to 29 units (95 to 115 steps, about 220,000 tokens in context per step), not the 9 I reckoned; rooms / safety / cost reviewers on the second model 3 to 4 units each; the merge of join B about 20 units in all.
- CHANGES FOR THE RESTART (copies before: dense-review.before-1615.js, rally1-join-b.before-1615.js; dry runs show the finished calls unchanged, so they come from the cache): prototype: F4, F5, F6 go on from their notes on the second model (about 40 steps); F8, F9 on the second model; F7 (MAGNET) and F10 (the place as a whole) stay on the strongest; the facade repairs (relay of up to 5 stages) on the second model. This follows the rule agreed with the owner on 12/26 (move work from the strongest model to the second when the allowance is tight). Join B: fit, join, review and fix prompts got the rule about the usage limit (commit often, reduced pictures) and the fits a memo that their checkouts exist with uncommitted changes.
- **RUNNING NOW: prototype review = task wg85pzet3 (run wf_40b5adf4-f6a); join B = task woipecbau (run wf_2e62a667-4ca).** To resume either after a stop, the same calls: Workflow({scriptPath: S/wf/dense-review.js, resumeFromRunId: 'wf_40b5adf4-f6a', args: {main: 'c0641a281f87a3f7d573c64974ab7e8420538dc7', vq: 'v=11', ref: S/rally/ref11, join: 'wt-dense-in'}}) and Workflow({scriptPath: S/wf/rally1-join-b.js, resumeFromRunId: 'wf_2e62a667-4ca', args: {base: '0aab3c0444b960a68aaf904888b8e54b40291b4e'}}). S/wf/dry.js <script> '<args json>' prints every call of a script with stub agents (label:model:length:hash) to check what stays cached.
- THE WINDOWS: this one 16:10 to about 21:10 UTC (about 318 units). Expected use in it: prototype fidelity rest about 85, repairs about 90, start of the verification 10; join B fits about 100, join 50; this conversation 30 to 40: about 370, so the limit will probably be hit again between 20:30 and 21:10; the hourly check at 21:23 UTC resumes both (first read the newest rate_limit_event; resume only if the five-hour window is open). Next windows: 21:10 to 02:10, 02:10 to 07:10 (12/31). Estimates: prototype released and reported 12/31 between about 02:00 and 06:00 UTC (11:00 to 15:00 JST); rally round released 12/31 between about 10:00 and 15:00 UTC (19:00 to 24:00 JST). The week will stand near 65 to 70 % then.

## 19:10 UTC: JOIN B FINISHED (candidate 362b16f902b6ff3faa9336b365b9c417692eb21f on wt-rally-12); cost readings started; the prototype is in its final verification

- JOIN B (run wf_2e62a667-4ca, task woipecbau) returned at about 19:02 UTC, all 6 calls done. fit-signals 26b8467 (signals from the arm records; posts on road / stripes / blocks / line / kerb 0 at 30 places; 23 crossing ends dark, 6 stop lines without a signal), fit-things-walkers b80450b (laidGround in js/levels.js; over 111 places every count on carriageway, corner, gutter, slit, edging, slope, blocks, doors 0; walkers round junctions over pavements and crossings only; garden walls checked with the near camera), join b88564e (one repair: two pedestrian lights side by side at corners of divided roads), ONE review: no blocker, no major, 3 minor (unguarded rounding in the walkers' shader; README sentence; STAGE-B.md too rosy about dark crossing ends) all repaired at 362b16f. Suites on the final code: controls 19 of 19, travel list 23 of 23. Hand-over for the report to the supervisor: S/rally/join12/STAGE-B.md (162 lines: per finding what was wrong, what was done, figures, how she checks it with addresses, costs, open points, not run). Pictures S/rally/join12/pic/cand_*.jpg (10 places).
- COST SO FAR, published to candidate: program text 2,924,691 to 3,196,944 bytes (+272,253), as sent 996,363 to 1,084,264 (+87,901 gzip), one js file and one request more (js/streetplan.js); cells: triangles +5.2 %, geometry +31 kB and records +10 kB per cell, street triangles drawn from any distance -18 %; things along the streets (238 cells) triangles -8 %, memory -17 %; walkers 12 to 280 triangles each (about +5,900 in all), per frame in node +0.004 to +0.047 ms; camera up to +0.11 ms per frame; worker per cell +2.5 ms (roads) and +0.8 to 1.9 ms (wall points); main thread per arriving cell: things along the street 2.2-4.7 to 2.9-6.2 ms, wires +0.05 to 0.06 ms; small things 5 to 34 ms once for the cells near him, in slices; geometry kept up to +1.24 MB. NOT measured yet in the browser: start and arrival times, long tasks, memory, frames.
- OPEN POINTS OF THE CANDIDATE (for the report): 上野 stair railing before the lens in 4 of 480 walking frames, not shown in 11; 日本橋 1 and 2 frames; 東京駅 3 standing views from his own eyes; a post or trunk between him and the camera in 3 of 8,208 pictures; 23 crossing ends and 6 stop lines without a light, 3 pairs of lights side by side; 359 of 2,429 signal posts on the slope beside a lowered kerb; 1 post on blocks; 11 poles touch a kerb; cars pass a stop line on red where a street is cut just before the junction (19 times in 240 s round スクランブル); small things farther than 20 m may appear 1 to 3 s after an arrival; in 1 of 768 cells the ground height depends on the building order (tile 14537/6454, cell 7,0); feet off by 4 cm at the edge of bare ground beside a street (Setagaya, scramble), 11 cm over the mouths of underground stairs, 15 cm on one footway in Shibuya as before; three other mod expressions in shaders left as they are; crest.mjs one wall point newly more than 0.2 m off its line at the reviewer's 6 stations, not traced.
- PROTOTYPE (run wf_40b5adf4-f6a, task wg85pzet3): all ten fidelity parts, the repairs (facades in ONE stage, rooms and frame in two) are done; verify-1 has been running since about 18:15 UTC (it measured 18:20 to 18:37). Usage in this window (16:10 to 19:05): 159 units (prototype 104, join B 45, this conversation 10).
- PLAN FROM HERE: (1) Cost readings of the rally candidate against published run NOW without a worker: S/rally/gate12/cost.sh (detached; 56 runs through the queue as class rally, polite towards dense runs; log S/rally/gate12/cost.log; rows in S/perfab/out/g12_ref|g12_me (starts mid), g12l_* (starts low), g12w_* (walks), arrivals in S/rally/gate12/c_land_*.log; table: python3 S/perfab/tools/rows2.py g12_ref g12_me <out.txt>). (2) When the prototype's verification says release: release it FIRST as v=12 on top of v=11 (wt-dense-rc line; S/rel/v11/make_rc.sh in a new folder), check the live site, send the four-point report. (3) Then ONE workflow: merge v=12 (prototype) into wt-rally-12, check the joined tree (without the switch equal to the rally candidate; with the switch the rooms' doors, kerbs, small things before doors, the near camera), the gate's function and picture stages on the JOINED tree, a cost judge who reads the readings of (1) and takes a few sanity pairs on the joined tree, then release as v=13 and report to the supervisor. If the prototype's verification asks for long repairs instead, release the rally first (gate stages on the candidate alone) and join afterwards. The old single-worker gate script S/wf/rally1-gate-12.js is NOT used as it is (its three exclusive MEASURING blocks would hold up the prototype's verification).
## 19:51 UTC: THE PROTOTYPE IS PUBLISHED (?v=12, commit 0de984985e582e41f614f32471db2db5114ab452); the last join of the rally has started

- PROTOTYPE REVIEW RUN wf_40b5adf4-f6a finished 19:40 UTC, 18 calls. Review: 121 findings (12 high, 52 medium, 57 low) from 13 reviewers (ten fidelity parts, rooms, safety, cost and phones). Repairs: fix-facades in one stage (b229a93, no finding of its files open), fix-rooms-frame in two (052c2cc). Final verification verify-1: "RELEASE WITH REMARKS (?dense=1 only)" at 3ae2ad52d001b67df1acf4f9c77a4ad247f0b017 (wt-dense-rc): without the switch 291 requests in both trees, same workers, 22 programs, behave sums equal, suites controls 19/19, travel list 23/23, train 24/24, save 24/24, failing data 89/89, map travel 53 + 44 (one line fails in each part as at the last gate: the test expects v=9); with the switch walkin 108 of 108 ways on mid and low, 7,500 random walks none through a wall, the repaired safety cases fall back as designed. Limits with the switch: draw calls +7 (limit 8), triangles +18,514 mid / +9,052 low (27,700), graphics memory +7.2 MB mid (18) / +4.0 MB low (7), download 98.0 KB (100), start on mid 7.79 to 8.46 s = +8.6 % (10 %), rooms alone 2 calls, 8,196 triangles, 0.59 MB; OVER: single steps up to about 27 ms (limit 8), 6 to 11 per start, nearly all behind the title screen. Without the switch against published: +1 KB network, start and walk within the noise. Not measured: a real phone; start with the switch on low in this version. Papers (Japanese, for the owner): S/dense/rc/HANDOVER-RC.md (what was made, addresses, what is not done, NINE decisions for the owner), READ-TABLE.md (8 buildings, 77 faces, 31,169 m2 of wall: 45 % read from photographs, 38 % from the model's blurred picture, 16 % by rule; 125 boards with text, 82 without, 23 doors), ROOMS-TABLE.md, NUMBERS.md, VERIFY.md; pictures S/dense/rc/final/ (62 JPEGs + INDEX.md).
- RELEASE: rc S/rel/v12/rc = 0de9849 (query 372 x v=11 to v=12, nothing else changed; vercheck PASS, 42 hints, 97 js files parse). Smoke on the rc: controls 19/19, travel list 23/23, a start with the switch: 303 requests, 12 of them dense, all with ?v=12, 27 programs, 0 errors. Pushed to main 19:47 UTC (fast-forward c0641a2..0de9849). Live: 73 deployable files identical, index.html 44 x ?v=12, top page 2,480 bytes sha 3233e0c347936e30 (LOGIN, untouched), notes not reachable (404); browser on the live site at the crossing: with ?dense=1 the dressed buildings stand (27 programs, 12 dense files 200, 0 errors), without it no dense file and 22 programs. The arrival at ?dense=1&lat=35.6595&lon=139.7005 faces the station side (not dressed): tell the owner to turn round.
- New reference tree of the published version: S/rally/ref12 (perfab root ref12). Work branch: main merged.
- USAGE of the prototype in list-price units: survey 46, outsides 121, rooms 74, review + repairs + verification 382 = about 620, plus the coordinator's share about 60: about 680 = roughly a quarter of one week's allowance (2,550) for 8 buildings and 15 rooms; 23 hours from the order to the verdict.
- THE LAST JOIN: Workflow S/wf/rally1-join-13.js, run wf_b63c8dbd-d6d, task wq70c73qr, args {cand: '362b16f902b6ff3faa9336b365b9c417692eb21f', pub: '0de984985e582e41f614f32471db2db5114ab452', vq: 'v=12', ref: S/rally/ref12}: merge-13 (new checkout S/wt/rally-13, branch wt-rally-13) then review-13 | gate-node | gate-function, fix-13, gate-final, gate-cost. Hand-over S/rally/join13/STAGE-13.md; gate notes S/rally/gate13/GATE-*.md. To resume after a stop: the same call with resumeFromRunId 'wf_b63c8dbd-d6d'. The cost readings of the candidate run detached (S/rally/gate12/cost.sh; log cost.log).
- NEXT: (1) the four-point report on the prototype to the supervisor and the owner, with pictures; (2) when the join returns: read the verdicts, look at S/rally/gate13/pic sheets, release as v=13 (new folder S/rel/v13 from S/rel/v12/make_rc.sh; smoke; push; live checks; S/rally/ref13), report to the supervisor (STAGE-B.md + STAGE-13.md + every rise as a figure); (3) then finding 5 (signs and text with the prototype's sign system), the station reading (#26), the roadmap.

## 21:25 UTC: ROUND 2 — the supervisor checked the published prototype (v=12) and sent four points; reproduced; repair workflow started

- Her message verbatim: S/rally/r2/ORDER.md (also in the repository notes: .github/dev-notes/rally/round2-check-of-v12.md). Points: (1) shops could not be entered from the crossing (STARBUCKS, TSUTAYA): all 18 doors must be enterable and checkable on the published version; (2) at the STARBUCKS entrance a screen face sticks out at an angle over the sign, and a big slanted brace lies before windows and signs; (3) a truck stood on a pedestrian crossing; (4) camera low and close near buildings with his feet cut, and building corners or sign posts covering the screen edge for a moment. Decisions A to D of the prototype report go to the owner; the join (v=13) and points 1 to 4 go on meanwhile.
- REPRODUCED on the published site with real keys (tool S/rally/r2/livewalk.js; arrival by the address starts automatically, so no start button): from the arrival point straight towards a door: TSUTAYA door 0 and door 2 and STARBUCKS are entered (STARBUCKS through the neighbouring door), TSUTAYA door 1: HE STOPS at the south-east corner pillar of QFRONT, world (-6027.97, 2377.86): no room near (hop undefined), the published collision gives no slide (move 0.005 m). Picture S/rally/r2/shots/direct_223-1_1_stop.jpg: the corner looks like one wide open entrance (glass does not read as glass), a large slanted slab crosses windows and screens, a slab with a screen face sticks out past the corner. So both points are real defects of the prototype, and the door test (108 of 108 ways, all starting 4 m in front of a door) did not model her way.
- WORKFLOW S/wf/r2-dense-fix.js, run wf_b0960d7c-361, task wmujwis7k, args {pub: '0de984985e582e41f614f32471db2db5114ab452', joined: '7736756'}: Build in parallel: doors (checkout S/wt/dense-fix2-in), outside (S/wt/dense-fix2-out, strongest model), cars-on-crossings (reads ref12 and wt/rally-13; a repair goes to S/wt/rally-r2-cars), camera-near-buildings (a repair goes to S/wt/rally-r2-cam); then join-bake (S/wt/dense-fix2, branch wt-dense-fix2 from the published commit), ONE review (outside look at walking distance | doors, code, safety), repairs, verify. Papers S/dense/fix2/*.md (HANDOVER-FIX2.md in Japanese for her), S/rally/r2/CARS.md, CAM.md. To resume after a stop: the same call with resumeFromRunId 'wf_b0960d7c-361'.
- THE JOIN (wf_b63c8dbd-d6d) goes on: merge finished at 7736756 (wt-rally-13), review and gates running.
- PLAN: (a) when the join's gate passes: release the rally round as v=13 (S/rel/v13 from make_rc.sh, smoke, push, live checks, S/rally/ref13) and report to the supervisor (STAGE-B.md, STAGE-13.md, every rise as a figure); (b) when r2-dense-fix is verified: one more small join (wt-dense-fix2 + wt-rally-r2-cars + wt-rally-r2-cam onto the then published tree), its checks, release as v=14, live check of all 18 doors with real keys (realwalk.js on the published site), report on points 1 to 4. If the join is late and the repair early, the order may turn round (repair first on top of v=12).

## 01:38 UTC 12/31: THE JOIN'S GATE CAME BACK: FUNCTION PASSED, COST CLEARLY WORSE -> NOT RELEASED; LIGHTENING STARTED
- Join workflow wf_b63c8dbd-d6d finished (7 calls). Joined tree S/wt/rally-13 (wt-rally-13) = 116e3dd (merge 7736756 + fix-13: the blocker "everything that moves drawn up to 146 m beside its place" = _bulge in js/traffic.js used the drawing group's base as scratch, commit e879cbf; arrival step aside _aside in js/ui.js).
- gate-node ok; gate-function failed on the blocker above (repaired); gate-final: "release with a remark" (the dark face of the pavement step at スクランブル stops half way, sheet_57/58 in S/rally/gate13/pic; 多摩 永山 yellow line to a sharp corner tip; 上野 address on a carriageway; residential address needs "turn round"); gate-cost: CLEARLY WORSE: memory at the start +4.8 to +7.2 MB (page +1.8-3.0, page buffers +1.0-1.6, workers +2.0-2.7, mostly the street worker), start 世田谷 mid 7.93 -> 9.48 s (+20 %), other starts +3.8 to +5.6 %, arrivals +0.16 to +0.58 s inside the spread, hitches not clearly worse, network +84.6 kB as sent and one request more. Table S/rally/gate13/cost/table.txt, notes GATE-COST.md, GATE-FINAL.md.
- DECISION: not released (her condition: do not worsen start, hitches, memory, network). Started workflow rally1-light-13.js (task wzwtrbty1, run wf_e66d4873-86c, args base 116e3dd, pub 0de9849, vq v=12, cars 1d8f298, cam d277a4f): parallel memory (S/wt/light13-mem), start time (S/wt/light13-start), kerb face (S/wt/light13-kerb), the ONE review of the round-2 cars and camera changes (wt-rally-r2-cars 1d8f298 = js/traffic.js, wt-rally-r2-cam d277a4f = js/camera.js; papers S/rally/r2/CARS.md, CAM.md); then a joiner merges all five into wt-rally-13 with counts, short readings and the supervisor's check list. Papers in S/rally/light13/ (MEM.md, START.md, KERB.md, REVIEW-R2.md, STAGE-LIGHT.md).
- Round-2 dense repair workflow wf_b0960d7c-361 still running (repairs, then verify).
- PLAN: (a) when the dense repair is verified: release it ALONE on top of v=12 as ?v=13 (make_rc old 12 new 13 on wt-dense-fix2's final commit, smoke, push, live checks, all 18 doors with real input on the published site), answer her points 1 and 2 (and say 3 and 4 come with the next release). (b) when rally1-light-13 returns: ONE more workflow: merge the dense repair into wt-rally-13 (query merge trick), final gate (function, pictures, cost against the then published tree) -> release as ?v=14 -> report on round 1 (2, 6, 7, the four follow-up points) and on round-2 points 3 and 4, every rise as a figure.

## 05:14 UTC 12/31: ALL WORK STOPPED BY THE OWNER'S ORDER (about 02:15 UTC); STATE SAVED TO THE WORK BRANCH
- The owner ordered through the supervisor: stop everything (the dense repair, the lightening, the join, every workflow and background task), start nothing new, report, wait for the word to resume. Both running workflows were stopped by the owner's side and the container restarted; nothing was lost on disk. The hourly check (trig_01RbhityntYDNarbQS2pJek2) is DISABLED. Published stays v=12 (0de9849).
- Where each job stood:
  - r2-dense-fix (run wf_b0960d7c-361): 7 of 8 started calls answered (doors, outside, cars-on-crossings, camera-near-buildings, join-bake, review-doors, review-outside); "repairs" was cut off in the middle (branch wt-dense-fix2 at b84db5e, notes FIX.md); "verify" never started. So the dense repair is NOT verified.
  - rally1-light-13 (run wf_e66d4873-86c): only review-cars-camera answered (no blocker; one major R2-1: cars ignore further lights of a linked group for 45 m, seen at 恵比寿; minors R2-2..4). memory, start-time and kerb-face were cut off after about 35 minutes: wt-light13-mem 54a8a61, wt-light13-start 623d9b4, wt-light13-kerb 8ba2e9d (the last commit of mem and kerb is the working folder as it stood: unfinished, not verified). The join of the five branches never started.
  - Joined tree wt-rally-13 = 116e3dd: function gate passed, cost gate failed (memory +5..7 MB, start 世田谷 +20 %), not released.
- Later the owner allowed the save (and nothing else): every local branch that is not on the remote was packed into one bundle (21 heads, 545,721 bytes) and committed to the work branch under .github/dev-notes/backup/2026-12-31-stop/ together with the papers of the jobs and the scratch tools (text only; no pictures, no keys). main untouched.
- NOT TO DO until the owner says so: resume any workflow, enable the hourly check, publish anything.
- IF RESUMED LATER: (1) restore branches from the bundle if the container is new (README in the backup folder); (2) dense repair: resume r2-dense-fix from "repairs" (read FIX.md first), then verify, then release alone on v=12; (3) lightening: resume rally1-light-13 (memory, start, kerb from their notes), repair R2-1 in the join; (4) one final gate, release, reports to the supervisor.
