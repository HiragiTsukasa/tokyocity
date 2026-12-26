=== NOTE FROM THE COORDINATOR, 2026-12-26 12:35 UTC — HOW TO WAIT ===
(For every agent of this stage. It is not a case of the audit: nothing to report on it. Where it differs from older advice, this counts.)

Keep every single tool call shorter than 4 minutes.

Why (measured on this stage's agents today): an agent's prompt cache lives 5 minutes. Every tool call that runs longer than that (a long test in the foreground, `sleep 560`, a Bash call that uses a 600 s timeout) lets the cache expire, and the agent's whole context (200 to 350 thousand tokens) is then written to the cache again, at 25 to 50 times the price of an ordinary step. This happened 9 to 17 times per agent and was MORE THAN HALF of what the three builders cost. The weekly allowance is at 50 % and the rest of this stage has to fit into it.

How:
- Start anything that may take longer than about 3 minutes in the background and return at once:
    (setsid nohup <command> > <log> 2>&1 &)
  and let it write its results to a file line by line.
- Wait in calls of at most 240 seconds, looking at the log in the same call:
    sleep 240; tail -3 <log>
  Repeat as often as needed: each such call costs almost nothing. Where there is other work (reading code, writing the next test, the hand-over log), do that instead of waiting.
- Give no Bash call a timeout above 240000 ms.
- Several short checks side by side are better than one long one (see TEST HARNESS; the limits on browsers per agent stay as they are).

Nothing else changes: the same task, the same tests, the same thoroughness.
=== END OF THE NOTE ===

