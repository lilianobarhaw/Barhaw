# Les animations de la vie des chats (30 i/s) en formes simples, sans Blender : une ligne par animation.
#   python3 voir_anims.py <sortie.png> <chat> <anim1,anim2,...> [pas]
import os, sys, math
sys.argv, args = [sys.argv[0], "/dev/null"], sys.argv[1:]
import voir_poses as VP
import matplotlib.pyplot as plt
sortie, chat, noms = args[0], args[1], args[2].split(",")
pas = int(args[3]) if len(args) > 3 else 1
T = VP.V.vie_travaux()
lignes = []
for nom in noms:
    im = sorted([(i, po, rot) for g in T for (a, i, po, rot) in g["images"] if a == nom], key=lambda x: x[0])
    lignes.append((nom, im[::pas]))
n = max(len(l[1]) for l in lignes)
fig, axs = plt.subplots(len(lignes), n, figsize=(1.9 * n, 2.0 * len(lignes)), squeeze=False)
for r, (nom, im) in enumerate(lignes):
    for c in range(n):
        ax = axs[r, c]
        if c >= len(im):
            ax.axis("off")
            continue
        i, po, rot = im[c]
        C = dict(VP.V.CHATS[chat], x=0.0, y=0.0, pose=po, rot=rot)
        VP.dessiner(ax, C, f"{nom} {i}")
        ax.title.set_fontsize(7)
plt.tight_layout()
plt.savefig(sortie, dpi=60, facecolor="#1a1424")
print("ok", sortie, [(l[0], len(l[1])) for l in lignes])
