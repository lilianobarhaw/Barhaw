#!/bin/bash
# un fruit dont le tour vient d'arriver du PC : on le déballe, on garde son zip, et on met ses vidéos dans la file
set -e
cd /home/claude/fruits
for f in "$@"; do
  z=/mnt/user-data/uploads/Barhaw-3D/rendus/fruits/$f.zip
  for k in 1 2 3 4 5 6; do [ -s "$z" ] && unzip -tq "$z" >/dev/null 2>&1 && break; sleep 2; done
  mkdir -p images/$f && (cd images/$f && unzip -q -o "$z")
  n=$(ls images/$f/*.png | wc -l)
  mkdir -p /mnt/user-data/outputs/fruits/tours && cp -f "$z" /mnt/user-data/outputs/fruits/tours/
  [ -s son/mix-$f.wav ] || python3 sons_fruits.py $f > /dev/null
  [ -s titres/$f-0.png ] || python3 titres.py $f > /dev/null
  echo "python3 reveler.py $f && python3 boucle.py $f && python3 site_salle.py /home/claude/barhaw $f" >> file.txt
  echo "$f : $n images, en file"
done
