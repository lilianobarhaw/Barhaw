# Quelques images d'une animation en grand (formes simples, sans Blender).
#   MODE=formes python3 voir_grand.py <sortie.png> <chat> <anim> <i1,i2,...> [colonnes]
import os, sys
sys.argv, args = [sys.argv[0], "/dev/null"], sys.argv[1:]
import voir_poses as VP
import matplotlib.pyplot as plt
sortie, chat, nom, liste = args[0], args[1], args[2], [int(x) for x in args[3].split(",")]
col = int(args[4]) if len(args) > 4 else 4
T = VP.V.vie_travaux()
im = {i: (po, rot) for g in T for (a, i, po, rot) in g["images"] if a == nom}
lig = (len(liste) + col - 1) // col
fig, axs = plt.subplots(lig, col, figsize=(3.4 * col, 3.4 * lig), squeeze=False)
for k, ax in enumerate(axs.flat):
    if k >= len(liste):
        ax.axis("off")
        continue
    po, rot = im[liste[k]]
    VP.dessiner(ax, dict(VP.V.CHATS[chat], x=0.0, y=0.0, pose=po, rot=rot), f"{nom} {liste[k]}")
plt.tight_layout()
plt.savefig(sortie, dpi=55, facecolor="#1a1424")
print("ok", sortie)
