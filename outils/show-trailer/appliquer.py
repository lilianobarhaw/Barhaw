# Écrit queue-<nom>.yuv : la queue du trailer (images 2790 à 3239) avec la nouvelle date (par défaut « MARS 2027 »).
import sys, time
from chemins import TRAVAIL
import numpy as np
from lire import plans, NB, L, H
from patch import corriger
t0 = time.time(); changees = []
NOUVEAU = sys.argv[1] if len(sys.argv) > 1 else "mars"     # le rendu rendu/<nom>-265.png
with open(f"{TRAVAIL}/queue-{NOUVEAU}.yuv", "wb") as f:
    for i in range(NB):
        y, u, v = plans(i)
        y, u, v = y.copy(), u.copy(), v.copy()
        if corriger(y, u, v, i, nouveau=NOUVEAU): changees.append(i)
        f.write(y.tobytes()); f.write(u.tobytes()); f.write(v.tobytes())
print(f"{NB} images écrites en {time.time() - t0:.0f} s ; retouchées : de la {changees[0]} à la {changees[-1]} de la queue ({len(changees)} images), soit les images {2790 + changees[0]} à {2790 + changees[-1]} du film ({(2790 + changees[0]) / 30:.2f} s à {(2790 + changees[-1]) / 30:.2f} s)")
