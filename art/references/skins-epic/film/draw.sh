#!/bin/bash
# draw.sh <orders.json> <message> <ids for the view> [extra files]: order, wait and show
S=/tmp/claude-0/s/948221237035/scratchpad; cd $S/invasions; O=$1; M=$2; ID=$3; shift 3
ART=--dry python3 art_order.py skins $O $M "$@" > $S/skins/art/dry.txt 2>&1 || { tail -3 $S/skins/art/dry.txt; exit 1; }
bash check_art.sh art/last.diff $M | grep -q "names: 0" || { echo "privacy"; exit 1; }
python3 art_order.py skins $O $M "$@" | tail -1
bash art_run.sh skins-pixellab $ID 1 0.2 | head -1 > $S/skins/art/run.txt; cat $S/skins/art/run.txt
R=$(git -C $S/invwt remote get-url origin | sed -E 's#.*[:/]([^/]+/[^/.]+)(\.git)?$#\1#'); id=$(cut -f1 $S/skins/art/run.txt)
for i in $(seq 1 40); do s=$(gh api "repos/$R/actions/runs/$id" --jq '.status+" "+(.conclusion//"")'); [ "${s%% *}" = completed ] && break; sleep 8; done; echo "$s"
bash art_get.sh $ID 7
