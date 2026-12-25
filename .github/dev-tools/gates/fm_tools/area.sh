#!/bin/bash
# area.sh name[,name] prefix [port]: go to an area of views.json and take its pictures as one sheet ../shots/<prefix>_<name>.jpg
for n in ${1//,/ }; do
  at=$(python3 -I -c "import json,sys;print(json.dumps(json.load(open('views.json'))['$n']['at']))")
  sh=$(python3 -I -c "import json,sys;print(json.dumps(json.load(open('views.json'))['$n']['shots']))")
  ./rc.sh "{\"op\":\"go\",\"at\":$at}" ${3:-7491}; echo
  ./rc.sh "{\"op\":\"shots\",\"shots\":$sh,\"prefix\":\"$2_\",\"sheet\":\"$2_$n\",\"cols\":2,\"sw\":800}" ${3:-7491} | cut -c1-300; echo
  ./rc.sh '{"op":"errs"}' ${3:-7491} | cut -c1-300; echo
done
