#!/bin/bash
# draw.sh <order> <group> <id,id> <calls> <max cost> [repo files…]: privacy check, commit the order, run it, fetch the drafts into ride2/drafts
S=/tmp/claude-0/s/948221237035/scratchpad; D=$S/skins/wrath2; N=$1; G=$2; IDS=$3; C=$4; COST=$5; shift 5; cd $D; mkdir -p drafts; O=$D/orders/$N
(cd $S/skins/walk && ART=--dry python3 put_order.py $G $O.json $O.txt "$@") > dry-$N.txt 2>&1 || { tail -3 dry-$N.txt; exit 1; }
bash $S/invasions/check_art.sh $S/invasions/art/last.diff $O.txt | tr '\n' ' ' | grep -q "names: 0 private key: 0" || { echo privacy; exit 1; }
[ -n "$DRY" ] && { head -12 dry-$N.txt | cut -c1-200; exit 0; }
(cd $S/skins/walk && python3 put_order.py $G $O.json $O.txt "$@") | tail -1
bash $S/invasions/art_run.sh $G-pixellab $IDS $C $COST | head -1 > run-$N.txt; cat run-$N.txt; id=$(cut -f1 run-$N.txt)
R=$(git -C $S/invwt remote get-url origin | sed -E 's#.*[:/]([^/]+/[^/.]+)(\.git)?$#\1#')
for i in $(seq 1 200); do s=$(gh api "repos/$R/actions/runs/$id" --jq '.status+" "+(.conclusion//"")'); [ "${s%% *}" = completed ] && break; sleep 6; done; echo "$s"
J=$(gh api "repos/$R/actions/runs/$id/jobs" --jq '.jobs[0].id'); gh api "repos/$R/actions/jobs/$J/logs" 2>/dev/null | grep -E "Saldo przed|obrazki|błąd" | cut -c30-260
cd $S/invwt && git fetch -q origin art-drafts; for f in $(git ls-tree -r --name-only FETCH_HEAD art/drafts/$G | grep -E "/($(echo $IDS | tr ',' '|'))-2026.*\.png"); do [ -f $D/drafts/$(basename $f) ] || { git show FETCH_HEAD:$f > $D/drafts/$(basename $f); echo "draft $(basename $f)"; }; done; echo finished
