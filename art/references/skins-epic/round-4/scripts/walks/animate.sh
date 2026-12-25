#!/bin/bash
# animate.sh <ids> <variants> <max cost>: PixelLab walks the start frames on the skeleton; waits and fetches the frames
S=/tmp/claude-0/s/948221237035/scratchpad; cd $S/invasions
bash art_run.sh walks-pixellab $1 $2 $3 | head -1 > $S/skins/walk/run-anim.txt; cat $S/skins/walk/run-anim.txt
R=$(git -C $S/invwt remote get-url origin | sed -E 's#.*[:/]([^/]+/[^/.]+)(\.git)?$#\1#'); id=$(cut -f1 $S/skins/walk/run-anim.txt)
for i in $(seq 1 200); do s=$(gh api "repos/$R/actions/runs/$id" --jq '.status+" "+(.conclusion//"")'); [ "${s%% *}" = completed ] && break; sleep 10; done; echo "$s"
cd $S/invwt && git fetch -q origin art-drafts; mkdir -p $S/skins/walk/frames
for f in $(git ls-tree -r --name-only FETCH_HEAD art/drafts/walks-pixellab | grep -E "skin-epic.*\.png"); do [ -f $S/skins/walk/frames/$(basename $f) ] || git show FETCH_HEAD:$f > $S/skins/walk/frames/$(basename $f); done; ls $S/skins/walk/frames | wc -l
