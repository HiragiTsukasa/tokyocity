#!/bin/bash
# run_real.sh <root> <out> <range or ids>
. /tmp/claude-0/s/543019230490/scratchpad/slv/env.sh; export ROOT=$1
cd /tmp/claude-0/s/543019230490/scratchpad/slv/tools; node real.js ../out/$2.jsonl $3 > ../out/$2.log 2>&1; echo done >> ../out/$2.log
