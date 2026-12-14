# La marche : les pattes atteignent-elles leur cible ? (écart en mm), et la hauteur du bas de chaque patte.
import os, sys
sys.argv, args = [sys.argv[0], "/dev/null"], sys.argv[1:]
import voir_poses as VP
from mathutils import Vector
V = VP.V
anim = args[0] if args else "marche"
pas = int(args[1]) if len(args) > 1 else 1
T = V.vie_travaux()
im = sorted([(i, po, rot) for g in T for (a, i, po, rot) in g["images"] if a == anim], key=lambda x: x[0])[::pas]
C0 = dict(V.CHATS["nala"], x=0.0, y=0.0)
pire = 0
for i, po, rot in im:
    C = dict(C0, pose=po, rot=rot)
    OS = V.squelette(C)
    pd = V.pose_def(C)
    ligne = []
    for s in (-1, 1):
        k = "-" if s < 0 else "+"
        av = pd["avant"]["pieds"][s]
        e1 = (OS["main" + k] @ V.j_poignet(s) - Vector(av[:3])).length * 1000
        ar = pd["arriere"]
        e2 = (OS["pied" + k] @ V.j_talon(s) - Vector(ar["pieds"][s][:3])).length * 1000 if isinstance(ar, dict) else 0
        ligne.append(f"av{k}:{e1:4.0f} ar{k}:{e2:4.0f}")
        pire = max(pire, e1, e2)
    print(f"{i:2d} " + "  ".join(ligne))
print("pire écart (mm) :", round(pire))
