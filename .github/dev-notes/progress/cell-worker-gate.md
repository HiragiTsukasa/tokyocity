# cell-worker-gate (hand-over log)
Started 2026-12-25 22:17 UTC on wt-cell-worker c9a68eb; origin/main = 29bf321 (?v=5), roofs release not yet published. Scratch: `/tmp/claude-0/s/543019230490/scratchpad/cwg` (tools, dump, out, snap).
- [x] diff read completely (messages, cells dropped or built again meanwhile, restart, fallback, strips, openings). One small fault mended: js/helper.js gave the helper worker up for good when its timer
  came late, e.g. after the phone had been in a pocket (now it asks again).
- [x] same results as the published state, own comparison in the browser at 12 places (`tools/dumps.sh`, `cmp.py`): the published code itself gives footings of buildings at cell borders, and the order in which
  `collide` looks at cells, that depend on the order of building. With the order of the new code played back in the published one (`mkorder.py`): identical but for `elevated` (tracks) in 4 cells, at most 1.1 mm.
- [x] trial merge with the roofs branch (wt-roofs 801185c, before its release) on the scratch branch `cwg-trial` (worktree wt/cwg-trial, query 6 there): the changed survey went to js/openings.js, the
  posts to `posts()` there (a step of its own on the main thread, `Plateau._late`), rails heights are asked for in a third round (`{ need: 'rails', bed }`). Openings, posts, lines, heights the same as in
  the branch at 10 stations (163 openings, about 1,590 posts; `cwg/tools/cuts.js`, `cutcmp.py`); 3 of them had posts a few cm away because of the order in which the map comes in, and are the same when decided anew
  with all of the map there (`RE=1`). Reopened models: `reopen.txt` 0 different at 八王子, 東京.
- [ ] regression on that trial code (snapshot cwg/snap/m1): stress.js, t_workers 34/34, t_behave 16/16, 17 boots without errors done; street bot, a6, memory, air sweep, costs to do (`cwg/tools/lane1.sh`)
- [ ] when main carries the roofs release: `git merge cwg-trial`, then origin/main (`cwg/tools/mergeq.sh`), query = published + 1, short recheck, README, ../verify-cell-worker.md
