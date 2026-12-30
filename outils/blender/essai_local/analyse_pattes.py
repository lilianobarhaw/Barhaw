# La marche sans Blender : la hauteur la plus basse de chaque patte à chaque image (elle ne doit pas entrer dans le sol).
import os, sys
sys.argv, args = [sys.argv[0], "/dev/null"], sys.argv[1:]
import voir_poses as VP
import numpy as np
V = VP.V
anim = args[0] if args else "marche"
T = V.vie_travaux()
im = sorted([(i, po, rot) for g in T for (a, i, po, rot) in g["images"] if a == anim], key=lambda x: x[0])
C0 = dict(V.CHATS["nala"], x=0.0, y=0.0)
for i, po, rot in im:
    C = dict(C0, pose=po, rot=rot)
    C = dict(C, _os=V.squelette(C))
    parts = V.chat_parties(C)
    mins = {}
    for p in parts:
        if p[0] in ("pied", "pied-arr", "doigt"):
            os_ = p[6]
            Vs, Fs = V.maillage_partie(p)
            z = min(v[2] for v in Vs)
            y = 0
            mins[os_] = min(mins.get(os_, 9), z)
    corps = [p for p in parts if p[0] == "corps"]
    zc = min(min(v[2] for v in V.maillage_partie(p)[0]) for p in corps)
    print(f"{i:2d} " + " ".join(f"{k}:{v:+.3f}" for k, v in sorted(mins.items())) + f"  ventre:{zc:.2f}")
