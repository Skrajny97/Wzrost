#!/bin/bash
# run.sh <kind> <ids> <calls> <max cost> <drafts folder>: as run.sh, but asks for the free place every 3 s, and two orders of my own never push each other out (lock)
S=/tmp/claude-0/s/948221237035/scratchpad; D=$S/skins/reszta-bw; W=$S/bwwt; K=$1; IDS=$2; C=$3; COST=$4; G=$5; BR=ccr-4b1a11f5-e89xyi
O=$(git -C $W remote get-url origin | sed -E 's#.*[:/]([^/]+)/[^/]+$#\1#')
R=$(git -C $W remote get-url origin | sed -E 's#.*[:/]([^/]+/[^/.]+)(\.git)?$#\1#')
sleep $((RANDOM%2)); exec 9>$D/queue.lock; flock 9
for try in 1 2 3 4 5 6 7 8; do
  for i in $(seq 1 400); do q=$(gh api "repos/$R/actions/workflows/art.yml/runs?per_page=8" --jq '[([.workflow_runs[]|select(.status!="completed" and .status!="in_progress")]|length),([.workflow_runs[]|select(.status!="completed")]|length)]|map(tostring)|join(" ")' 2>/dev/null); set -- ${q:-9 9}; [ "$1" = 0 ] && [ "$2" -le 1 ] && break; sleep 3; done
  id=$(gh api -X POST "repos/$R/actions/workflows/art.yml/dispatches" -f ref=$BR -f "inputs[kind]=$K" -f "inputs[ids]=$IDS" -f "inputs[variants]=$C" -f "inputs[max_cost]=$COST" -F return_run_details=true --jq '.workflow_run_id' 2>&1 | sed "s#$O#OWNER#gI")
  echo "run $id"
  case "$id" in ''|*[!0-9]*) echo "no id"; sleep 20; id=$(gh api "repos/$R/actions/workflows/art.yml/runs?per_page=1" --jq '.workflow_runs[0].id');; esac
  for i in $(seq 1 400); do s=$(gh api "repos/$R/actions/runs/$id" --jq '.status+" "+(.conclusion//"")' 2>/dev/null); case "${s%% *}" in completed|in_progress) break;; esac; sleep 5; done
  [ "$s" = "completed cancelled" ] || break; echo "pushed out, once more"
done
flock -u 9
for i in $(seq 1 400); do s=$(gh api "repos/$R/actions/runs/$id" --jq '.status+" "+(.conclusion//"")' 2>/dev/null); [ "${s%% *}" = completed ] && break; sleep 6; done; echo "$s"
J=$(gh api "repos/$R/actions/runs/$id/jobs" --jq '.jobs[0].id'); gh api "repos/$R/actions/jobs/$J/logs" 2>/dev/null | grep -E "Saldo przed|obraz|błąd|::error" | cut -c30-280 | sort | uniq -c
exec 8>$D/fetch.lock; flock 8
cd $W && git fetch -q origin art-drafts; for f in $(git ls-tree -r --name-only FETCH_HEAD art/drafts/$G | grep -E "/($(echo $IDS | tr ',' '|'))-2026.*\.(png|gif)"); do [ -f $D/drafts/$(basename $f) ] || { git show FETCH_HEAD:$f > $D/drafts/$(basename $f); echo "draft $(basename $f)"; }; done; echo finished
