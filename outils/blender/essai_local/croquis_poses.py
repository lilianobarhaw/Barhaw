# Une planche des poses de saut (croquis, pas le rendu) : Nala et Simba, élan / montée / descente / réception.
#   MODE=taches python3 croquis_poses.py <sortie.png>
import os, sys
os.environ.setdefault("MODE", "taches")
sortie = sys.argv[1]
sys.argv = [sys.argv[0], "/dev/null"]
import voir_poses as VP
import matplotlib.pyplot as plt
import math
noms = [("elan", "1. Il prend son élan"), ("monte", "2. Il saute vers le haut"), ("descend", "3. Il saute vers le bas"), ("recep", "4. Il se réceptionne")]
fig, axs = plt.subplots(2, 4, figsize=(13, 7.2))
for i, (chat, angle) in enumerate((("nala", "gauche"), ("simba", "droite"))):
    for j, (pose, titre) in enumerate(noms):
        C = dict(VP.V.CHATS[chat], x=0.0, y=0.0, pose=pose)
        C["rot"] = {"gauche": -0.62, "droite": 0.62}[angle]
        C["tourne"] = C.get("tourne", 0.0) + {"gauche": -0.18, "droite": 0.18}[angle]
        ax = axs[i, j]
        VP.dessiner(ax, C, "")
        ax.set_facecolor("#2a2040")
        for l in ax.lines:
            l.remove()
        ax.set_ylim(-0.98, 1.0)
        for sp in ax.spines.values():
            sp.set_visible(False)
        ax.set_title(titre if i == 0 else "", fontsize=12, color="white", pad=8)
    axs[i, 0].set_ylabel(chat.capitalize(), fontsize=14, color="#ffb0dc", rotation=0, labelpad=34, va="center")
fig.suptitle("Les poses de saut de Nala et Simba (croquis : le vrai rendu Blender aura la fourrure, les yeux et la lumière)",
             color="#e8dcff", fontsize=12)
plt.tight_layout(rect=(0, 0, 1, 0.95))
plt.savefig(sortie, dpi=100, facecolor="#140b24")
print(sortie)
