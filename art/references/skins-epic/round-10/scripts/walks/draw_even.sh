#!/bin/bash
# draw_even.sh <ids> <variants> <out>: PixelLab walks the start frames on their even skeletons, the frames come into even/frames
S=/tmp/claude-0/s/948221237035/scratchpad; cd $S/invasions; n=$(echo $1 | tr ',' '\n' | wc -l)
bash art_run.sh walks-pixellab $1 $2 $(python3 -c "print(round($n*$2*.06+.02,2))") | head -1 > $S/skins/even/run-$3.txt; cat $S/skins/even/run-$3.txt
R=$(git -C $S/invwt remote get-url origin | sed -E 's#.*[:/]([^/]+/[^/.]+)(\.git)?$#\1#'); id=$(cut -f1 $S/skins/even/run-$3.txt)
for i in $(seq 1 200); do s=$(gh api "repos/$R/actions/runs/$id" --jq '.status+" "+(.conclusion//"")'); [ "${s%% *}" = completed ] && break; sleep 10; done; echo "$s"
cd $S/invwt && git fetch -q origin art-drafts; mkdir -p $S/skins/even/frames
for f in $(git ls-tree -r --name-only FETCH_HEAD art/drafts/walks-pixellab | grep -E "/($(echo $1 | tr ',' '|'))-2026.*-[1-8]\.png"); do [ -f $S/skins/even/frames/$(basename $f) ] || git show FETCH_HEAD:$f > $S/skins/even/frames/$(basename $f); done; ls $S/skins/even/frames | wc -l
