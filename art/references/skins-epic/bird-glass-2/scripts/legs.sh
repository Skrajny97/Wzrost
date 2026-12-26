#!/bin/bash
# legs.sh <order> <variants>: start frames, lines and even skeletons onto the branch, then PixelLab walks them
S=/tmp/claude-0/s/948221237035/scratchpad; D=$S/skins/reszta-bw; cd $D; N=$1; V=$2; O=orders/$N
python3 legs_order.py $O.json $O.txt > logs/dry-$N.txt 2>&1 || { tail -3 logs/dry-$N.txt; exit 1; }
P=$(bash $S/invasions/check_art.sh $D/last.diff $O.txt | tr '\n' ' '); echo "$P"; echo "$P" | grep -q "names: 0 private key: 0" || { echo privacy; exit 1; }
[ -n "$DRY" ] && { cat logs/dry-$N.txt; exit 0; }
for i in 1 2 3; do python3 legs_order.py $O.json $O.txt --push | tail -1 | tee logs/push-$N.txt; grep -q '^pushed' logs/push-$N.txt && break; sleep 3; done
IDS=$(python3 -c "import json;print(','.join(json.load(open('$O.json'))))"); n=$(echo $IDS | tr ',' '\n' | wc -l)
bash run.sh walks-pixellab $IDS $V $(python3 -c "print(round($n*$V*.06+.03,2))") walks-pixellab
