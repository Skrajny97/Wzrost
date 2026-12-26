#!/bin/bash
# send1.sh <order> <calls> <max cost> <input names without mask…>: as send.sh, for pictures without a mask
D=/tmp/claude-0/s/948221237035/scratchpad/skins/reszta-bw; W=/tmp/claude-0/s/948221237035/scratchpad/bwwt; cd $D; N=$1; C=$2; M=$3; shift 3; F=()
O=$(git -C $W remote get-url origin | sed -E 's#.*[:/]([^/]+)/[^/]+$#\1#')
for n in "$@"; do cp in/$n.png $W/art/inputs/walks/$n.png; F+=(art/inputs/walks/$n.png); done
bash order.sh $N $C $M "${F[@]}" > logs/out-$N.txt 2>&1; sed "s#$O#OWNER#gI" logs/out-$N.txt
