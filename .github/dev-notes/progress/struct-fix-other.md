# struct-fix-other: loading, cost, people, credits, texts (fix round)
Checkout `wt/struct-fix-other`, branch wt-struct-fix-other, from 1dd8440 (2026-12-27 14:40 UTC). Scratch `/tmp/claude-0/s/543019230490/scratchpad/fo` (base = 1dd8440, old = published main 74a3aff, tools = copy of rperf/tools).
struct-fix-levels is still at work (run 3) and will push once more: merge it before the end, then raise ?v=7 to ?v=8 everywhere.
## Log
- 14:55 js/structdata.js: requests end only after 20 s without a byte, `within` waits as long as the file arrives (at most 15 s), `drop` stops a request nobody wants. js/tileworker.js: grid instead of n x n in guessHeights. js/skyline.js: asks again after 30 s.
