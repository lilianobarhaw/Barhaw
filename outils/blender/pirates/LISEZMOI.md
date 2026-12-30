# L'atelier des pirates (« Ton pirate », version 2)

Toutes les pièces du pirate du site : le corps, les visages, les coiffures, les barbes, les chapeaux, les tenues, les armes et le
socle. Elles sont fabriquées par ces scripts Python dans Blender (5.2), puis rangées dans `modeles/pirates/*.binz`, que lit
`js/pirate-3d.js`. Les mouvements ne sont pas ici : ils sont dans `js/pirate-anim.js` (le haut du corps, les gestes, le regard)
et `js/pirate-pas.js` (la marche, la course, les pieds qui se plantent dans le sol).

- **La base** : le corps, le visage et le squelette viennent de MakeHuman (MPFB2), dont les modèles sont dans le domaine public
  (CC0). Tout le reste (proportions, vêtements, cheveux, chapeaux, armes) est fait ici, sans reprendre de personnage existant.
- **Refaire les fichiers** : `git clone https://github.com/makehumancommunity/mpfb2 ~/mpfb2` (ou la variable `MPFB2`), puis
  `pip install bpy==5.2.3 numpy` et `python3 exporter.py` (moins d'une minute). Les trois fichiers se remplacent ensemble ; après,
  monter `VERSION_PAQUETS` dans `js/pirate-3d.js`, sinon un navigateur peut mélanger les anciens et les nouveaux.
- **La carte du visage** (rides, pores, lèvres, sang sous la peau) : `python3 peau.py` (20 s) refait `visage-plis.webp` et
  `visage-teint.webp`, à refaire si la forme de la tête change.
- **Les poils** : ici on ne sculpte que les mèches et leurs chemins ; c'est le site qui y plante les vrais cheveux, la barbe, les
  sourcils et les dreads, un par un (`planter`, `sourciller`, `corder` dans `js/pirate-3d.js`).
- **Qui fait quoi** : `mh.py`, `style.py`, `corps.py` (la base), `proportions.py` (du corps trapu de l'atelier aux vraies
  proportions, à la toute fin), `visage.py`, `yeux.py`, `tetes.py` (les visages),
  `meches*.py`, `cheveux.py` (les cheveux et les barbes), `habits.py`, `finitions.py`, `accessoires.py` (la couture),
  `chapeaux.py`, `armes.py`, `socle.py`, `pieces.py` (la liste de toutes les pièces), `exporter.py` (les deux finesses et les
  fichiers).
- **Les tissus** : la chemise, les pantalons, les manteaux et la cape ont été drapés sur le corps par une vraie simulation
  (`draper.py`) ; le résultat est dans `drapes/`.
