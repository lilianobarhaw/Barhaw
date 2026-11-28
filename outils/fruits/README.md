# Les fruits du démon : de Blender au site

Chaque fruit est un dessin **inventé** (son nom seul vient du manga). La chaîne, pour un fruit `<id>` :

1. **Blender** (`outils/blender/barhaw_fruit_essai.py`, `barhaw_fruits_v1.py`, `barhaw_fruits_v2.py`) : le fruit est modelé et animé par script, puis `F.tour("<id>", n=96, taille=(840, 840), echantillons=64)` rend son tour complet sur fond transparent (96 images, Cycles) et en fait un zip.
2. **Le son** (`sons_fruits.py`) : les couches de bruitages du fruit (banque Artlist, sous la licence de Liliano : les fichiers d'origine ne sont pas dans le dépôt), mixées à −14 LUFS.
3. **Les titres** (`titres.py`) : le nom, le type et la rareté, rendus avec les polices du site (`catalogue.py` : le numéro, le nom, la rareté, les teintes).
4. **La révélation** (`reveler.py <id> sortie/<id>.mp4`) : la vidéo de 6 s (la silhouette, l'éclat, le fruit qui tourne, son nom), avec le son.
5. **Le site** (`site_fruits.py <dossier du site> <id>`) : l'affiche `img/fruits/<id>.webp`, la planche du tour `img/fruits/<id>-tour.webp` (48 vues de 360 px, 8 par ligne), la carte `img/fruits/<id>.jpg` (pour Discord) et la vidéo `videos/fruits/<id>.mp4` (720 px). `--mystere` refait la silhouette du fruit qui dérive.

`etalonner.py <id>` rattrape un fruit sorti trop clair du rendu (le Séisme). Ensuite : la ligne du fruit dans `lib/fruits.js` du bot (et l'enlever de `sansImages`).
