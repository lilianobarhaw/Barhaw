#!/bin/bash
# des tours viennent d'arriver du PC : on les met dans la file des vidéos et on fait un aperçu (2 vues) de chacun
cd /home/claude/fruits
./suite.sh "$@" || exit 1
for f in "$@"; do
  (python3 essai_vue.py $f 0 /tmp/v-$f-0.jpg; python3 essai_vue.py $f 40 /tmp/v-$f-40.jpg) &
done
wait
python3 - "$@" <<'PY'
import sys
from PIL import Image
fs = sys.argv[1:]
T = 600
W = Image.new("RGB", (T * 2, T * len(fs)))
for j, f in enumerate(fs):
    for i, v in enumerate((0, 40)):
        W.paste(Image.open(f"/tmp/v-{f}-{v}.jpg"), (i * T, j * T))
W.save("/tmp/arrive.jpg", quality=85)
print("aperçu /tmp/arrive.jpg", W.size)
PY
