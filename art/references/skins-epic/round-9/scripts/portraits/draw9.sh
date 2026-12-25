#!/bin/bash
# draw6.sh <order name> <ids,ids> <calls> <max cost> [extra repo files]: commit the order, run it, wait, fetch the drafts into art9/drafts
S=/tmp/claude-0/s/948221237035/scratchpad; N=$1; IDS=$2; C=$3; COST=$4; shift 4; O=$S/skins/art9/orders/$N; cd $S/invasions
ART=--dry python3 art_order.py skins $O.json $O.txt "$@" > $S/skins/art9/dry-$N.txt 2>&1 || { tail -3 $S/skins/art9/dry-$N.txt; exit 1; }
bash check_art.sh art/last.diff $O.txt | grep -q "names: 0" || { echo "privacy"; exit 1; }
python3 art_order.py skins $O.json $O.txt "$@" | tail -1
bash art_run.sh skins-pixellab $IDS $C $COST | head -1 > $S/skins/art9/run-$N.txt; cat $S/skins/art9/run-$N.txt
R=$(git -C $S/invwt remote get-url origin | sed -E 's#.*[:/]([^/]+/[^/.]+)(\.git)?$#\1#'); id=$(cut -f1 $S/skins/art9/run-$N.txt)
for i in $(seq 1 120); do s=$(gh api "repos/$R/actions/runs/$id" --jq '.status+" "+(.conclusion//"")'); [ "${s%% *}" = completed ] && break; sleep 6; done; echo "$s"
cd $S/invwt && git fetch -q origin art-drafts; for f in $(git ls-tree -r --name-only FETCH_HEAD art/drafts/skins | grep -E "/($(echo $IDS | tr ',' '|'))-2026.*\.png"); do [ -f $S/skins/art9/drafts/$(basename $f) ] || git show FETCH_HEAD:$f > $S/skins/art9/drafts/$(basename $f); done; ls $S/skins/art9/drafts | wc -l
