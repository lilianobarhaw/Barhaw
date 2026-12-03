#!/bin/bash
# recoller.sh <original> <queue> <K> <sortie> : garde les K premières images de l'original telles quelles (copie),
# met la nouvelle queue derrière, et remet le son d'origine. Rien n'est réencodé ici.
# MP4 : la queue doit avoir les mêmes en-têtes (SPS, PPS) que l'original (voir nal.py) ; les copies d'en-têtes que la
# concaténation glisse dans les images clés sont retirées, pour retrouver un fichier fait comme l'original.
set -e
FF=/usr/bin/ffmpeg
ORIG="$1"; QUEUE="$2"; K="$3"; SORTIE="$4"; EXT="${ORIG##*.}"; T=$(mktemp -d)
$FF -v error -y -i "$ORIG" -an -c:v copy -frames:v "$K" "$T/tete.$EXT"
printf "file '%s'\nfile '%s'\n" "$T/tete.$EXT" "$(realpath "$QUEUE")" > "$T/liste.txt"
if [ "$EXT" = "mp4" ]; then
  if [ "$5" = "debut" ]; then MOOV="-movflags +faststart"; else MOOV=""; fi
  $FF -v error -y -f concat -safe 0 -i "$T/liste.txt" -i "$ORIG" -map 0:v:0 -map 1:a:0 -c copy -bsf:v "filter_units=remove_types=7|8" $MOOV "$T/sortie.$EXT"
else
  # WebM : l'horodatage de l'image est refait à l'identique de l'original (N/30 s, arrondi à la milliseconde), et
  # -copyts garde le son exactement où il était (il commence 7 ms avant l'image, comme dans l'original)
  $FF -v error -y -copyts -f concat -safe 0 -i "$T/liste.txt" -i "$ORIG" -map 0:v:0 -map 1:a:0 -c copy -bsf:v "setts=ts='round(N*1000/30)'" "$T/sortie.$EXT"
fi
mv "$T/sortie.$EXT" "$SORTIE"; rm -rf "$T"
