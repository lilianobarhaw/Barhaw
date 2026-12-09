# Aperçu rapide des poses de saut des chats, SANS Blender : les formes simples (avant fusion et fourrure),
# vues avec la caméra des sprites. Juste pour régler les angles des os avant le vrai rendu.
#   python3 voir_poses.py <sortie.png> [nala|simba]
import os, sys, types, math
from unittest import mock
ICI = os.path.dirname(os.path.abspath(__file__))
os.environ["BARHAW_ESSAI_LOCAL"] = "1"
sys.path.insert(0, ICI)
import mathutils
bvh = types.ModuleType("mathutils.bvhtree")
bvh.BVHTree = mock.MagicMock()
sys.modules["mathutils.bvhtree"] = bvh
mathutils.bvhtree = bvh
sys.modules["bpy"] = mock.MagicMock()
sys.modules["bmesh"] = mock.MagicMock()
B = types.ModuleType("barhaw_pirates_v4")
B.lin = lambda h: tuple(int(h.lstrip("#")[i:i + 2], 16) / 255 for i in (0, 2, 4)) + (1.0,)
B.COLL = mock.MagicMock()
sys.modules["barhaw_pirates_v4"] = B
sys.argv = [sys.argv[0], "--", "/tmp/essai-sauts"] + sys.argv[1:]
sys.path.insert(0, os.path.dirname(ICI))
import barhaw_chats_v4 as V
import numpy as np
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
from matplotlib.collections import PolyCollection
from mathutils import Vector, Matrix

sortie = sys.argv[3] if len(sys.argv) > 3 else "/tmp/poses.png"
chat = sys.argv[4] if len(sys.argv) > 4 else "nala"
CAM = np.array([0.0, -6.2, 1.05])
CIBLE = np.array([0.0, 0.0, 0.74])
fwd = CIBLE - CAM
fwd /= np.linalg.norm(fwd)
droite = np.cross(fwd, [0, 0, 1.0])
droite /= np.linalg.norm(droite)
haut = np.cross(droite, fwd)
tg = math.tan(math.radians(17.5 / 2))


def projeter(P):
    d = P - CAM
    z = d @ fwd
    return np.stack([(d @ droite) / z / tg, (d @ haut) / z / tg], axis=1), z


MODE = os.environ.get("MODE", "formes")   # formes | taches (les taches blanches lues sur le chat assis)


def dessiner(ax, C, titre):
    if C.get("pose"):
        C = dict(C, _os=V.squelette(C))
    parts = V.chat_parties(C)
    M = np.array([list(r) for r in (Matrix.Rotation(C["rot"], 4, "Z"))])
    faces = []   # (coins 3D dans le repère du chat, couleur de base ou None = selon les taches)
    for p in parts:
        Vs, Fs = V.maillage_partie(p)
        P = np.array([tuple(v) for v in Vs])
        coul = None if MODE == "taches" else {"queue": (0.55, 0.5, 0.7), "patte": (0.75, 0.6, 0.55), "jarret": (0.75, 0.6, 0.55), "pied": (0.9, 0.85, 0.8),
                "pied-arr": (0.9, 0.85, 0.8), "doigt": (0.95, 0.9, 0.85), "cuisse": (0.6, 0.6, 0.66)}.get(p[0], (0.62, 0.62, 0.68))
        for f in Fs:
            faces.append((P[list(f)], coul))
    for s in (-1, 1):   # les yeux (pour voir où regarde la tête)
        Ec = V.TT(C, (s * 0.135, -0.272, 1.03))
        for c_, r_, col in ((Ec, 0.1, (0.85, 0.8, 0.2)), (Ec + V.TD(C, Vector((0, -0.07, 0))), 0.045, (0.05, 0.05, 0.05))):
            Vs, Fs = V.ellipsoide(c_, (r_, r_, r_), nw=20, nh=12)
            P = np.array([tuple(v) for v in Vs])
            for f in Fs:
                faces.append((P[list(f)], col))
    cen = np.array([q.mean(axis=0) for q, _ in faces])
    if MODE == "taches":
        blanc = V.masque_blanc(C, V.au_repos(C, parts, cen)) > 0
    lum = np.array([-0.45, -0.7, 0.55])
    lum /= np.linalg.norm(lum)
    polys, prof, teinte = [], [], []
    for i, (Q, coul) in enumerate(faces):
        Q = Q @ M[:3, :3].T
        a, b, c = Q[0], Q[1], Q[-1]
        n = np.cross(b - a, c - a)
        nn = np.linalg.norm(n)
        if nn < 1e-12:
            continue
        n /= nn
        if n @ (CAM - a) < 0:
            continue
        if coul is None:
            coul = (0.95, 0.93, 0.9) if blanc[i] else (0.22, 0.22, 0.3)
        k = 0.35 + 0.65 * max(0.0, n @ lum)
        p2, z = projeter(Q)
        polys.append(p2)
        prof.append(z.mean())
        teinte.append(np.clip(np.array(coul) * k, 0, 1))
    ordre = np.argsort(prof)[::-1]
    ax.add_collection(PolyCollection([polys[i] for i in ordre], facecolors=[teinte[i] for i in ordre], edgecolors="none"))
    sol, _ = projeter(np.array([[-1.0, 0, 0], [1.0, 0, 0]]))
    ax.plot(sol[:, 0], sol[:, 1], color="#c060ff", lw=0.8, ls="--")
    ax.set_xlim(-1, 1)
    ax.set_ylim(-1, 1)
    ax.set_aspect("equal")
    ax.set_xticks([])
    ax.set_yticks([])
    ax.set_title(titre, fontsize=9)


if __name__ == "__main__":
    poses = [None if p == "assis" else p for p in (sys.argv[6] if len(sys.argv) > 6 else "assis,elan,monte,descend,recep").split(",")]
    angles = (sys.argv[5] if len(sys.argv) > 5 else "profil,gauche,face").split(",")
    fig, axs = plt.subplots(len(angles), len(poses), figsize=(3.0 * len(poses), 3.0 * len(angles)))
    for i, an in enumerate(angles):
        for j, po in enumerate(poses):
            C = dict(V.CHATS[chat], x=0.0, y=0.0)
            if po:
                C["pose"] = po
            C["rot"] = {"face": 0.0, "gauche": -0.62, "droite": 0.62, "profil": -math.pi / 2}[an]
            C["tourne"] = C.get("tourne", 0.0) + {"gauche": -0.18, "droite": 0.18}.get(an, 0.0)
            dessiner(axs[i, j], C, f"{chat} {po or 'assis'} ({an})")
    plt.tight_layout()
    plt.savefig(sortie, dpi=80, facecolor="#1a1424")
    print("ok", sortie)
