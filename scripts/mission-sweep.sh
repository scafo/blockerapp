#!/bin/sh
# Margine di ogni missione: la gioca il giocatore automatico (scripts/mission-play.ts) con le forze nemiche a più scale.
# Uso: sh scripts/mission-sweep.sh c2m1 c2m2 ...   (righe: scala, esito del giocatore prudente e di quello che corre sulle mete)
for id in "$@"; do
  for es in 0.75 1 1.25 1.5; do
    c=$(ES=$es SHORT=1 PLAY=careful npx vite-node scripts/mission-play.ts $id 2>&1 | tail -1 | cut -d' ' -f4-)
    r=$(ES=$es SHORT=1 PLAY=move npx vite-node scripts/mission-play.ts $id 2>&1 | tail -1 | cut -d' ' -f4-)
    echo "$id x$es  prudente: $c  |  corsa: $r"
  done
done
