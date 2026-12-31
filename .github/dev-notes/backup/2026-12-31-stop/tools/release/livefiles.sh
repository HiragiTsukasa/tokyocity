#!/bin/bash
# after a push to main: are the published files those of the commit? usage: livefiles.sh <checkout> <old commit> <new commit>
# prints one line per changed deployable file (OK / DIFF / HTTP code), then the checks around it (top page, notes not reachable)
C=$1; OLD=$2; NEW=$3; B=https://laxiel.com/tokyo-walk; T=$(date +%s); ok=0; bad=0
while read -r st f; do
  case "$f" in .git*|*/.git*|CLAUDE.md|README.md) continue;; esac
  if [ "$st" = D ]; then code=$(curl -s -o /dev/null -w '%{http_code}' "$B/$f?cb=$T"); echo "deleted $f -> live $code"; continue; fi
  want=$(git -C "$C" show "$NEW:$f" | sha256sum | cut -c1-16)
  got=$(curl -s --max-time 60 "$B/$f?cb=$T" | sha256sum | cut -c1-16)
  if [ "$want" = "$got" ]; then ok=$((ok+1)); else bad=$((bad+1)); echo "DIFF $f want $want got $got"; fi
done < <(git -C "$C" diff --name-status --no-renames "$OLD" "$NEW")
echo "files identical: $ok, different: $bad"
echo "index.html versions live: $(curl -s "$B/index.html?cb=$T" | grep -oE '\?v=[0-9]+' | sort | uniq -c | tr '\n' ' ')"
echo "top page laxiel.com: http $(curl -s -o /tmp/claude-0/s/543019230490/scratchpad/rel/next/top.html -w '%{http_code}' "https://laxiel.com/?cb=$T") bytes $(wc -c < /tmp/claude-0/s/543019230490/scratchpad/rel/next/top.html) sha $(sha256sum < /tmp/claude-0/s/543019230490/scratchpad/rel/next/top.html | cut -c1-16) LOGIN words: $(grep -oi 'login' /tmp/claude-0/s/543019230490/scratchpad/rel/next/top.html | wc -l)"
for f in .github/dev-notes/roofs.md .github/dev-notes/README.md CLAUDE.md README.md .github/workflows/deploy.yml .git/HEAD; do echo "not for the public: $f -> $(curl -s -o /dev/null -w '%{http_code}' "$B/$f?cb=$T")"; done
