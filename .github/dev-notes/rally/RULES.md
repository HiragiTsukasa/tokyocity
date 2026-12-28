# Rally round 1 — shared rules for everyone working on this machine (4 cores, no GPU, about 3.8 GB of disk free)

- One browser at a time on the whole machine. Every command that starts a browser runs under the shared lock, one run per lock, at most 235 s:
      LOCK=/tmp/claude-0/s/543019230490/scratchpad/perffix/browser.lock
      nohup flock -w 3000 $LOCK timeout 235 node <tool> ... > my.log 2>&1 &
  Start it in the background and poll (sleep at most 200 s per tool call; none of your tool calls may last longer than 4 minutes).
  Node tools without a browser that use one core may run outside the lock, one per agent at a time.
- Before any timing run read the last lines of /tmp/claude-0/s/543019230490/scratchpad/perffix/COORD.md: while a line MEASURING stands there without a later MEASURING DONE, run nothing (no node, no browser) and wait.
- Your own scratch folder only (given in your brief). Never write into another agent's folder or checkout. Never stop a process you did not start.
- The local cache answers the map, elevation and building hosts (tools: .github/dev-tools/perf/lib.js and the harness in /tmp/claude-0/s/543019230490/scratchpad/perfab/tools: net.js, run.js). A place that is not in the cache yet is fetched once by that cache server from the same public hosts the game itself reads, with the server's plain request. Make no other request to the outside world, send no personal data of any kind anywhere, register nowhere.
- Reference tree (never edit): /tmp/claude-0/s/543019230490/scratchpad/rally/ref = the published version (commit 33ae870, address query ?v=9).
- The address query stays ?v=9 in your checkout (the coordinator raises it at the release). A new js file needs its preload hint: node .github/dev-tools/perf/hints.mjs must pass.
- Cut long output (| cut -c1-300 | head -60). Print date -u before you write a time. Pictures small (phone viewport, deviceScaleFactor 1); delete throwaway files.
- The weekly allowance is almost used up: work economically. No long outputs, no repeated full suites, no re-reading of large files without need.
- Commit in your own checkout only: git -c user.name="Claude" -c user.email="noreply@anthropic.com" commit -m "WIP: <plain words>". Do NOT push; the coordinator merges and publishes. No model names, no private data, no scratch paths in game files.
