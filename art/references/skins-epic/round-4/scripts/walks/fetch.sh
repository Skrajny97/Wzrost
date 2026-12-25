#!/bin/bash
# fetch.sh <name part>: the newest walk starts and riders of that name from art-drafts
S=/tmp/claude-0/s/948221237035/scratchpad; cd $S/invwt && git fetch -q origin art-drafts
for f in $(git ls-tree -r --name-only FETCH_HEAD art/drafts/walk-starts | grep -E "$1.*\.png"); do [ -f $S/skins/walk/drafts/$(basename $f) ] || git show FETCH_HEAD:$f > $S/skins/walk/drafts/$(basename $f); done; ls $S/skins/walk/drafts | grep -E "$1" | wc -l
