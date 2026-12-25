# cell-worker-gate (hand-over log)
Started 2026-12-25 22:17 UTC on wt-cell-worker c9a68eb; origin/main = 29bf321 (?v=5), roofs release not yet published. Scratch: `/tmp/claude-0/s/543019230490/scratchpad/cwg` (tools, dump, out, snap).
- [x] diff read completely (messages, cells dropped or built again meanwhile, restart, fallback, strips, openings). One small fault mended: js/helper.js gave the helper worker up for good when its timer
  came late, e.g. after the phone had been in a pocket (now it asks again).
- [x] same results as the published state, own comparison in the browser at 12 places (`tools/dumps.sh`, `cmp.py`): the published code itself gives footings of buildings at cell borders, and the order in which
  `collide` looks at cells, that depend on the order of building. With the order of the new code played back in the published one (`mkorder.py`): identical but for `elevated` (tracks) in 4 cells, at most 1.1 mm.
- [ ] merge with the roofs release (tried on the scratch branch `cwg-trial`, worktree wt/cwg-trial), regression, stress.js, costs, query, README, ../verify-cell-worker.md
