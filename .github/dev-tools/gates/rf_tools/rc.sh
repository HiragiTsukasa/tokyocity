#!/bin/bash
# rc.sh '<json>' [port]: send one command to srv.js
curl -s --noproxy '*' --max-time ${T:-560} -X POST --data-binary "$1" http://127.0.0.1:${2:-7391}/
