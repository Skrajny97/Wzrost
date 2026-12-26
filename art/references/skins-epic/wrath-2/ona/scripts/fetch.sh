#!/bin/bash
# fetch.sh <run id> <group> <id,id>: waits for an art run that was already ordered and fetches its drafts into drafts/ (for use after a restart)
S=/tmp/claude-0/s/948221237035/scratchpad; D=$S/skins/wrath2; id=$1; G=$2; IDS=$3
R=$(git -C $S/invwt remote get-url origin | sed -E 's#.*[:/]([^/]+/[^/.]+)(\.git)?$#\1#')
for i in $(seq 1 200); do s=$(gh api "repos/$R/actions/runs/$id" --jq '.status+" "+(.conclusion//"")'); [ "${s%% *}" = completed ] && break; sleep 6; done; echo "$s"
J=$(gh api "repos/$R/actions/runs/$id/jobs" --jq '.jobs[0].id'); gh api "repos/$R/actions/jobs/$J/logs" 2>/dev/null | grep -E "Saldo przed|obrazki|błąd" | cut -c30-260
cd $S/invwt && git fetch -q origin art-drafts; for f in $(git ls-tree -r --name-only FETCH_HEAD art/drafts/$G | grep -E "/($(echo $IDS | tr ',' '|'))-2026.*\.png"); do [ -f $D/drafts/$(basename $f) ] || { git show FETCH_HEAD:$f > $D/drafts/$(basename $f); echo "draft $(basename $f)"; }; done; echo finished
