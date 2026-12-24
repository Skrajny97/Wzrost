#!/bin/bash
# go.sh <id> [extra repo files]: order one figure's four versions, wait for them and show them
S=/tmp/claude-0/s/948221237035/scratchpad; ID=$1; shift
bash $S/skins/art/draw.sh ../skins/art2/orders/$ID.json ../skins/art2/orders/$ID.txt $ID "$@" && cp $S/invasions/art/view.png $S/skins/art2/view-$ID.png
