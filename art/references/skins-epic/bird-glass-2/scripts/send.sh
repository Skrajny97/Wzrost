#!/bin/bash
# send.sh <order> <calls> <max cost> <input names…>: patterns and masks into my worktree, then order.sh; the log in logs/out-<order>.txt
D=/tmp/claude-0/s/948221237035/scratchpad/skins/reszta-bw; W=/tmp/claude-0/s/948221237035/scratchpad/bwwt; cd $D; N=$1; C=$2; M=$3; shift 3; F=()
O=$(git -C $W remote get-url origin | sed -E 's#.*[:/]([^/]+)/[^/]+$#\1#')
for n in "$@"; do for s in '' -mask; do cp in/$n$s.png $W/art/inputs/walks/$n$s.png; F+=(art/inputs/walks/$n$s.png); done; done
bash order.sh $N $C $M "${F[@]}" > logs/out-$N.txt 2>&1; sed "s#$O#OWNER#gI" logs/out-$N.txt
