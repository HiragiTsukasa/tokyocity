#!/bin/bash
. /tmp/claude-0/s/543019230490/scratchpad/slv/env.sh; export ROOT=$1
cd /tmp/claude-0/s/543019230490/scratchpad/slv/tools; while pgrep -f "real.js ../out/$2.jsonl" >/dev/null; do sleep 5; done
node why.js ../out/$2.jsonl $4 > ../out/$3 2>&1; echo done >> ../out/$3
