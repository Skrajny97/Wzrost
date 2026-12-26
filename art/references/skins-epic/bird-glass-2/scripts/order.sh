#!/bin/bash
# order.sh <order> <calls> <max cost> [repo files…]: orders/<order>.json into art/prompts.json (group walk-starts), privacy check, push, run, fetch the drafts.
# The run is known by its own id; a run pushed out of the queue by somebody else's goes again.
S=/tmp/claude-0/s/948221237035/scratchpad; D=$S/skins/reszta-bw; W=$S/bwwt; N=$1; C=$2; COST=$3; shift 3; cd $D; O=orders/$N; G=${GROUP_:-walk-starts}
IDS=$(python3 -c "import json;print(','.join(json.load(open('$O.json'))))")
ART=--dry python3 put_order.py $G $O.json $O.txt "$@" > logs/dry-$N.txt 2>&1 || { tail -3 logs/dry-$N.txt; exit 1; }
P=$(bash $S/invasions/check_art.sh $D/last.diff $O.txt | tr '\n' ' '); echo "$P"; echo "$P" | grep -q "names: 0 private key: 0" || { echo privacy; exit 1; }
[ -n "$DRY" ] && { cut -c1-160 logs/dry-$N.txt | head -12; echo "ids $IDS"; exit 0; }
python3 put_order.py $G $O.json $O.txt "$@" | tail -1
bash $D/run.sh $G-pixellab "$IDS" $C $COST $G
