#!/bin/bash
# order.sh <group> <kind> <order name> <ids> <max cost> [extra repo files]: commit the order to the working branch, run it, wait
S=/tmp/claude-0/s/948221237035/scratchpad; G=$1; K=$2; N=$S/skins/walk/$3; IDS=$4; COST=$5; shift 5; cd $S/invasions
ART=--dry python3 ../skins/walk/put_order.py $G $N.json $N.txt "$@" > $S/skins/walk/dry.txt 2>&1 || { tail -3 $S/skins/walk/dry.txt; exit 1; }
bash check_art.sh art/last.diff $N.txt | grep -q "names: 0" || { echo "privacy"; exit 1; }
python3 ../skins/walk/put_order.py $G $N.json $N.txt "$@" | tail -1
bash art_run.sh $K $IDS 1 $COST | head -1 > $S/skins/walk/run.txt; cat $S/skins/walk/run.txt
R=$(git -C $S/invwt remote get-url origin | sed -E 's#.*[:/]([^/]+/[^/.]+)(\.git)?$#\1#'); id=$(cut -f1 $S/skins/walk/run.txt)
for i in $(seq 1 90); do s=$(gh api "repos/$R/actions/runs/$id" --jq '.status+" "+(.conclusion//"")'); [ "${s%% *}" = completed ] && break; sleep 8; done; echo "$s"
