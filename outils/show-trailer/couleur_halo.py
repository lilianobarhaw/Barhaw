# Mesure 3 : la couleur du texte (Y, U, V au cœur des lettres) et son halo (l'ombre douce autour : un flou gaussien du
# texte, décalé vers le bas). Complète calage.json (à lancer après calage.py).
import json
import numpy as np, cv2
from chemins import ICI, TRAVAIL
from lire import plans
from calage import decoupe, pose

X0, X1, Y0, Y1 = 640, 1280, 590, 680
c = json.load(open(f"{ICI}/calage.json"))
avant, apres = np.load(f"{TRAVAIL}/avant.npy"), np.load(f"{TRAVAIL}/apres.npy")
a_old = decoupe(f"{TRAVAIL}/rendu/fev-{int(c['espacement'] * 1000)}.png", c["espacement"])
M = cv2.GaussianBlur(pose(a_old, c["k"], c["tx"], c["ty"], avant.shape), (0, 0), 0.6)

# la couleur : moyenne au cœur des lettres (couverture ≈ 1), sur les images 114 à 122 de la queue
coeurY = M > 0.995
coeurC = cv2.resize(M, (M.shape[1] // 2, M.shape[0] // 2), interpolation=cv2.INTER_AREA) > 0.995
Ys, Us, Vs = [], [], []
for i in range(114, 123):
    y, u, v = plans(i)
    Ys.append(y[Y0:Y1, X0:X1][coeurY].mean())
    Us.append(u[Y0 // 2:Y1 // 2, X0 // 2:X1 // 2][coeurC].mean())
    Vs.append(v[Y0 // 2:Y1 // 2, X0 // 2:X1 // 2][coeurC].mean())
Yt, Ut, Vt = float(np.mean(Ys)), float(np.mean(Us)), float(np.mean(Vs))
print("couleur du texte : Y %.1f U %.1f V %.1f" % (Yt, Ut, Vt))

# le halo : on compare le fond juste avant et juste après l'arrivée de la date, hors des lettres
rap = (apres - 16) / np.maximum(avant - 16, 1)
dist = cv2.distanceTransform((M < 0.02).astype(np.uint8), cv2.DIST_L2, 5)
yy, xx = np.mgrid[0:M.shape[0], 0:M.shape[1]].astype(np.float32)
loin = dist > 26
B = np.stack([np.ones_like(xx), xx, yy], -1)
co, *_ = np.linalg.lstsq(B[loin], rap[loin], rcond=None)
cible = 1 - rap / (B @ co)          # l'assombrissement dû au texte (la dérive du fond entre les deux moments est retirée)
ou = dist > 2.0
res = []
for sigma in np.arange(3.0, 22.1, 1.0):
    for dy in range(0, 15):
        Md = np.roll(M, dy, axis=0); Md[:dy] = 0
        fl = cv2.GaussianBlur(Md, (0, 0), float(sigma))
        A = float((fl[ou] * cible[ou]).sum() / (fl[ou] ** 2).sum())
        res.append((float(((A * fl - cible)[ou] ** 2).mean()), float(sigma), dy, A))
res.sort()
print("halo : flou %.0f px, décalage vers le bas %d px, force %.3f (erreur %.6f ; sans halo %.6f)" % (res[0][1], res[0][2], res[0][3], res[0][0], float((cible[ou] ** 2).mean())))
json.dump({**c, "Yt": Yt, "Ut": Ut, "Vt": Vt, "halo": {"sigma": res[0][1], "dy": res[0][2], "A": res[0][3]}}, open(f"{ICI}/calage.json", "w"))
