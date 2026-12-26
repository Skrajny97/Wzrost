#!/bin/bash
# run.sh <group> <id,id> <calls> <max cost>: orders an art run for entries that are already on the branch. Takes the place behind a run in progress only when nobody waits there (a second waiting run would cancel the first);
# finds its own run by the ids in its log, orders again if it was cancelled, and fetches the drafts
S=/tmp/claude-0/s/948221237035/scratchpad; D=$S/skins/wrath2; G=$1; IDS=$2; C=$3; COST=$4; R=$(git -C $S/invwt remote get-url origin | sed -E 's#.*[:/]([^/]+/[^/.]+)(\.git)?$#\1#'); W="repos/$R/actions/workflows/art.yml"
first=$(echo $IDS | cut -d, -f1)
for try in 1 2 3; do
  for i in $(seq 1 400); do n=$(gh api "$W/runs?per_page=8" --jq '[.workflow_runs[]|select(.status!="completed" and .status!="in_progress")]|length'); [ "$n" = 0 ] && break; sleep 3; done
  t0=$(date -u -d '-3 seconds' +%Y-%m-%dT%H:%M:%SZ); gh api -X POST "$W/dispatches" -f ref=ccr-4b1a11f5-e89xyi -f "inputs[kind]=$G-pixellab" -f "inputs[ids]=$IDS" -f "inputs[variants]=$C" -f "inputs[max_cost]=$COST" >/dev/null 2>&1; echo "ordered $t0"; sleep 7
  mine=""; for i in $(seq 1 500); do
    for id in $(gh api "$W/runs?per_page=10" --jq ".workflow_runs[]|select(.created_at>=\"$t0\")|select(.status==\"completed\")|.id"); do
      c=$(gh api "repos/$R/actions/runs/$id" --jq .conclusion); [ "$c" = cancelled ] && { grep -q "seen $id" $D/seen.txt 2>/dev/null || { echo "seen $id" >> $D/seen.txt; mine=cancelled; break; }; continue; }
      J=$(gh api "repos/$R/actions/runs/$id/jobs" --jq '.jobs[0].id'); gh api "repos/$R/actions/jobs/$J/logs" 2>/dev/null > $D/log.txt; grep -q "$first" $D/log.txt && { mine=$id; break; }
    done; [ -n "$mine" ] && break; sleep 6
  done
  echo "run $mine"; [ "$mine" != cancelled ] && break
done
grep -E "Saldo przed|obrazki|błąd" $D/log.txt | cut -c30-260
cd $S/invwt && git fetch -q origin art-drafts; for f in $(git ls-tree -r --name-only FETCH_HEAD art/drafts/$G | grep -E "/($(echo $IDS | tr ',' '|'))-2026.*\.png"); do [ -f $D/drafts/$(basename $f) ] || { git show FETCH_HEAD:$f > $D/drafts/$(basename $f); echo "draft $(basename $f)"; }; done; echo finished
