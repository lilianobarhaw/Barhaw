# La date à la fin du trailer du Barhaw Show

La carte de fin du trailer (`videos/show-trailer-*`) affiche le mois du Show. Il est **dans l'image** : quand le Show
change de mois, il faut refaire la fin de la vidéo. Le projet d'origine du trailer n'existe plus ; ces outils retouchent
donc directement le film : ils effacent l'ancienne date et écrivent la nouvelle, image par image, avec la même police,
la même couleur, le même halo, le même zoom lent et les mêmes fondus.

Fait le 3/12/2026 : « FÉVRIER 2027 » → « MARS 2027 » (le Show et la Guerre des commus décalés d'un mois).
Fait le 9/12/2026 : → « AVRIL 2027 » (décalés encore d'un mois, avec la SEMAINE BAHRIOT), depuis le maître d'origine
(`Documents\Barhaw-3D\videos\Barhaw Show - trailer.mp4` sur le PC de Liliano, qui dit toujours « FÉVRIER 2027 »).

## Ce qui est mesuré une fois pour toutes

- `calage.json` : la police (M PLUS Rounded 1c 800, espacement 0,265 em, 54 px), la place du texte, sa couleur
  (Y 204,6 · U 96,2 · V 145,0, à peu près `#fad998`) et son halo (flou 10 px, 9 px vers le bas, force 0,33).
- `geometrie.json` : le zoom lent de la carte (un polynôme), le fondu d'entrée de la date (elle monte de 10 px en
  apparaissant, images 2893 à 2903 du film) et le fondu au noir de la fin (images 3198 à 3226).

Les scripts `mesure1.py`, `mesure2.py`, `calage.py`, `couleur_halo.py` et `geometrie.py` sont ceux qui ont produit ces
deux fichiers (dans cet ordre). Pas besoin de les relancer pour changer la date.

## Changer la date (par exemple « AVRIL 2027 »)

Il faut le film maître en 1080p (celui qui a servi à faire les fichiers du site ; il n'est pas dans le dépôt) et un
dossier de travail, donné par `SHOW_TRAILER_TRAVAIL` (compter 3 Go). On part du maître d'origine (« FÉVRIER 2027 ») :
`patch.py` efface « fev » et écrit le nouveau texte. Depuis un maître déjà retouché, passer `ancien="mars"` à
`corriger()`.

```bash
export SHOW_TRAILER_TRAVAIL=/chemin/de/travail
FF=/usr/bin/ffmpeg     # le vrai ffmpeg : le lanceur du bac à sable change les réglages x264

# 1) les 15 dernières secondes du maître, en images brutes (images 2790 à 3239)
$FF -ss 93 -i maitre.mp4 -an -pix_fmt yuv420p -f rawvideo $SHOW_TRAILER_TRAVAIL/queue.yuv

# 2) le rendu du nouveau texte (et de l'ancien, s'il manque) avec la police du site : rendu/<nom>-265.png
python3 texte.py '[["'$SHOW_TRAILER_TRAVAIL'/rendu/avril-265.png", "AVRIL 2027", 320, 800, 0.265]]'

# 3) la queue retouchée : queue-avril.yuv
python3 appliquer.py avril

# 4) pour chaque fichier : réencoder seulement la fin (à partir de la dernière image clé avant la carte), puis recoller
#    derrière le début d'origine, copié tel quel. K = le rang de cette image clé ; 2790 = le rang de la première image
#    de queue.yuv. Les en-têtes H.264 de la fin doivent être les mêmes que ceux de l'original (nal.py le dit) : en deux
#    passes, x264 y écrit un QP de départ qui dépend du débit ; on ajuste le débit jusqu'à tomber sur le même.
#       fichier                 K      réglages de la fin (le 3/12/2026 ; le 9/12, les mêmes sauf le 480p MP4)
#       show-trailer-720.mp4    2816   x264 slow, 2 passes, 520k (plafond 3000k, tampon 3600k), High 4.0
#       show-trailer-480.mp4    2812   x264 slow, 2 passes, 245k (plafond 1400k, tampon 1700k), High 4.0 (240k le 9/12)
#       show-trailer-720.webm   2821   VP9, 2 passes, 1080k (250k à 2000k), -g 240, cpu-used 1
#       show-trailer-480.webm   2821   VP9, 2 passes, 520k (120k à 1000k), -g 240, cpu-used 1
#       maître 1080p            2819   x264 veryfast, crf 18 (plafond 14000k, tampon 28000k), High 4.0
SRC="-f rawvideo -pix_fmt yuv420p -s 1920x1080 -r 30 -i $SHOW_TRAILER_TRAVAIL/queue-avril.yuv"
#    un MP4 (K = 2816 → on saute 2816 − 2790 = 26 images de la queue), en deux passes
for passe in 1 2; do
  $FF -y $SRC -vf "trim=start_frame=26,setpts=PTS-STARTPTS,scale=1280:720:flags=lanczos" -c:v libx264 -preset slow \
    -profile:v high -level:v 4.0 -b:v 520k -maxrate 3000k -bufsize 3600k -pix_fmt yuv420p -pass $passe -an \
    $([ $passe = 1 ] && echo "-f mp4 /dev/null" || echo queue720.mp4)
done
python3 nal.py ../../videos/show-trailer-720.mp4 queue720.mp4          # SPS et PPS « identique » : sinon changer le débit
./recoller.sh ../../videos/show-trailer-720.mp4 queue720.mp4 2816 sortie-720.mp4 debut      # (« debut » : moov en tête)
#    un WebM (K = 2821 → 31 images sautées), en deux passes aussi
for passe in 1 2; do
  $FF -y $SRC -vf "trim=start_frame=31,setpts=PTS-STARTPTS,scale=1280:720:flags=lanczos" -c:v libvpx-vp9 -b:v 1080k \
    -minrate 250k -maxrate 2000k -g 240 -row-mt 1 -deadline good -cpu-used 1 -pix_fmt yuv420p -pass $passe -an \
    $([ $passe = 1 ] && echo "-f webm /dev/null" || echo queue720.webm)
done
./recoller.sh ../../videos/show-trailer-720.webm queue720.webm 2821 sortie-720.webm

# 5) vérifier : la tête identique au bit près, le son identique, les en-têtes, l'horodatage, la qualité de la fin
python3 verifier.py ../../videos/show-trailer-720.mp4 sortie-720.mp4 2816 2790 avril
python3 alignement.py sortie-720.mp4 2816 2790 avril
```

Pourquoi recoller au lieu de tout réencoder : les 94 premières secondes restent exactement celles d'origine (aucune
perte), et le dépôt ne grossit que de la fin.

Il reste à regarder le résultat : la date à plusieurs moments (elle apparaît, elle tient, elle s'éteint), et la lecture
des quatre fichiers dans un navigateur en passant le raccord.
