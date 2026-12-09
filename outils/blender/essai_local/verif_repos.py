# Vérifie au_repos (sans Blender) : un point de la peau posée doit retomber sur sa place du chat assis,
# sinon les taches blanches glissent. Affiche l'écart médian et le pire (95 %) par pose.
#   python3 verif_repos.py
import os, sys, types
from unittest import mock
ICI = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, ICI)
os.environ["BARHAW_ESSAI_LOCAL"] = "1"
import mathutils
bvh = types.ModuleType("mathutils.bvhtree")
bvh.BVHTree = mock.MagicMock()
sys.modules["mathutils.bvhtree"] = bvh
sys.modules["bpy"] = mock.MagicMock()
sys.modules["bmesh"] = mock.MagicMock()
B = types.ModuleType("barhaw_pirates_v4")
B.lin = lambda h: (0, 0, 0, 1)
B.COLL = mock.MagicMock()
sys.modules["barhaw_pirates_v4"] = B
sys.argv = ["x", "--", "/tmp/essai-sauts"]
sys.path.insert(0, os.path.dirname(ICI))
import barhaw_chats_v4 as V
import numpy as np
from mathutils import Matrix

for chat in ("nala", "simba"):
    for pose in V.POSES_SAUT:
        C = dict(V.CHATS[chat], x=0, y=0, pose=pose)
        C["_os"] = V.squelette(C)
        posees = V.chat_parties(C)
        repos = V.chat_parties(dict(C, _os={k: Matrix.Identity(4) for k in C["_os"]}))
        errs, pires, taches = [], [], []
        for pp, pr in zip(posees, repos):
            if pp[0] == "queue":
                continue
            Vp = np.array([tuple(v) for v in V.maillage_partie(pp)[0]])
            Vr = np.array([tuple(v) for v in V.maillage_partie(pr)[0]])
            dehors = V.distances(posees, Vp).min(axis=1) > -0.004   # seulement la peau visible
            if not dehors.any():
                continue
            R = V.au_repos(C, posees, Vp[dehors])
            e = np.linalg.norm(R - Vr[dehors], axis=1)
            errs.append(e)
            pires.append((np.percentile(e, 95), pp[0], pp[6]))
            taches.append((V.masque_blanc(C, R) > 0) != (V.masque_blanc(C, Vr[dehors]) > 0))
        e = np.concatenate(errs)
        faux = np.concatenate(taches).mean()
        pires.sort(reverse=True)
        print(f"{chat:6s} {pose:8s} écart médian {np.median(e) * 1000:5.1f} mm   95 % {np.percentile(e, 95) * 1000:5.1f} mm   "
              f"couleur fausse {faux * 100:4.1f} %   pires : " + ", ".join(f"{n}/{o} {v * 1000:.0f}mm" for v, n, o in pires[:2]))
