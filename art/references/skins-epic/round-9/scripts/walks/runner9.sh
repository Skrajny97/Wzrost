#!/bin/bash
# runner9.sh: does the drawing jobs jobs/NN-name.sh one after another (only one art run at a time); output in jobs/NN-name.out, finished ones get .done; ends when jobs/stop appears or after two idle hours
cd /tmp/claude-0/s/948221237035/scratchpad/skins/walk; idle=0
while [ ! -f jobs/stop ] && [ $idle -lt 1440 ]; do
  j=$(ls jobs/*.sh 2>/dev/null | sort | head -1)
  if [ -z "$j" ]; then sleep 5; idle=$((idle+1)); continue; fi
  idle=0; b=${j%.sh}; bash $j > $b.out 2>&1; echo "exit $?" >> $b.out; mv $j $b.done
done
