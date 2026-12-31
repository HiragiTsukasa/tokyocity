#!/bin/bash
# make_rc.sh <commit> <old number> <new number> "<first line of the commit message>"
# Makes the release candidate: a checkout of <commit> in rc/ beside this script with the address query raised from ?v=<old> to ?v=<new>
# everywhere (index.html, js, css, tools), checks it without a browser and commits. Pushes nothing.
set -u
C=$1; OLD=$2; NEW=$3; MSG=$4
HERE=$(cd "$(dirname "$0")" && pwd); RC=$HERE/rc; REPO=/home/user/tokyocity
[ -e "$RC" ] && { echo "rc/ exists already: $RC" >&2; exit 2; }
git -C $REPO worktree add -q --detach "$RC" "$C" || exit 2
cd "$RC" || exit 2
before=$(grep -rhoE '\?v=[0-9]+' index.html js css | sort | uniq -c | tr '\n' ' ')
for f in $(grep -rlE "\bv=$OLD\b" index.html js css .github/dev-tools); do perl -pi -e "s/\\bv=$OLD\\b/v=$NEW/g" "$f"; done
after=$(grep -rhoE '\?v=[0-9]+' index.html js css | sort | uniq -c | tr '\n' ' ')
echo "query before: $before"; echo "query after:  $after"
echo "left over v=$OLD in index, js, css, tools: $(grep -rlE "\bv=$OLD\b" index.html js css .github/dev-tools | wc -l) files (expected 0)"
bad=0; for f in js/*.js; do node --check "$f" 2>/dev/null || { echo "DOES NOT PARSE: $f"; bad=1; }; done; echo "js files: $(ls js/*.js | wc -l), parse errors: $bad"
EXPECT=v=$NEW node .github/dev-tools/gates/gate_tools/vercheck.js "$RC" 2>&1 | tail -2
node .github/dev-tools/perf/hints.mjs 2>&1 | tail -1
echo "changed against $C: $(git diff --name-only | wc -l) files; other than the query: $(git diff -U0 | grep -E '^[+-]' | grep -vE '^(\+\+\+|---)' | grep -vE "v=($OLD|$NEW)\b" | wc -l) lines (expected 0)"
git add -A && git -c user.name="Claude" -c user.email="noreply@anthropic.com" commit -q -m "$MSG

<attribution line 1 of the session>
<attribution line 2 of the session>" && git log --format='rc commit: %H' -1
