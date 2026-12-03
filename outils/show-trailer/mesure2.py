# Mesure 2 : le masque propre des lettres (accent du É compris) sur l'image médiane. Écrit masque-ref.npy.
# (Le halo et l'échelle mesurés ici ne sont que des premiers essais : les bons sont dans couleur_halo.py et geometrie.py.)
from chemins import TRAVAIL
import numpy as np, cv2
from lire import plans, temps, NB
X0, X1, Y0, Y1 = 640, 1280, 590, 680
avant, apres = np.load(f"{TRAVAIL}/avant.npy"), np.load(f"{TRAVAIL}/apres.npy")
# le masque des lettres sur l'image médiane (les paillettes qui bougent ont disparu) : tout morceau clair d'au moins 15 px
m = (apres > 135).astype(np.uint8)
n, lab, st, _ = cv2.connectedComponentsWithStats(m, connectivity=8)
g = np.zeros_like(m)
for k in range(1, n):
    x, y, w, h, a = st[k]
    if a >= 15 and y >= 4 and y + h <= 66 and 40 <= x <= 600:
        g[lab == k] = 1
print("morceaux gardés :", sorted([(int(st[k][0]), int(st[k][1]), int(st[k][2]), int(st[k][3]), int(st[k][4])) for k in range(1, n) if g[lab == k].any()])[:16])
ys, xs = np.nonzero(g)
print("boîte : x", X0 + xs.min(), "–", X0 + xs.max() + 1, "| y", Y0 + ys.min(), "–", Y0 + ys.max() + 1, "| aire", int(g.sum()))
np.save(f"{TRAVAIL}/masque-ref.npy", g)

# ---- le halo : A · flou gaussien(masque décalé de dy), ajusté hors des lettres
dist = cv2.distanceTransform((1 - g).astype(np.uint8), cv2.DIST_L2, 5)
rap = (apres - 16) / np.maximum(avant - 16, 1)
yy, xx = np.mgrid[0:g.shape[0], 0:g.shape[1]].astype(np.float32)
loin = dist > 22
B = np.stack([np.ones_like(xx), xx, yy], -1)
c, *_ = np.linalg.lstsq(B[loin], rap[loin], rcond=None)
tendance = B @ c
print("dérive du fond entre avant et après : de", float(tendance.min().round(3)), "à", float(tendance.max().round(3)))
cible = 1 - rap / tendance
ou = (dist > 2.5) & (dist < 40)
meilleur = None
for sigma in np.arange(3.0, 10.1, 0.5):
    for dy in range(0, 8):
        Mdec = np.roll(g.astype(np.float32), dy, axis=0); Mdec[:dy] = 0
        fl = cv2.GaussianBlur(Mdec, (0, 0), sigma)
        A = float((fl[ou] * cible[ou]).sum() / (fl[ou] ** 2).sum())
        err = float(((A * fl - cible)[ou] ** 2).mean())
        if meilleur is None or err < meilleur[0]:
            meilleur = (err, sigma, dy, A)
print("halo : erreur %.5f, sigma %.1f px, décalage vers le bas %d px, force %.3f" % meilleur)
err0 = float((cible[ou] ** 2).mean())
print("erreur sans modèle : %.5f" % err0)
np.save(f"{TRAVAIL}/halo-modele.npy", np.array(meilleur[1:]))

# ---- l'échelle image par image : le masque de référence (i ≈ 118) agrandi autour du centre de l'image (960, 540)
gf = g.astype(np.float32)
def agrandi(q, img=gf, interp=cv2.INTER_LINEAR):
    cx, cy = 960 - X0, 540 - Y0
    Mx = np.float32([[q, 0, cx * (1 - q)], [0, q, cy * (1 - q)]])
    return cv2.warpAffine(img, Mx, (img.shape[1], img.shape[0]), flags=interp)
def echelle(i):
    r = plans(i)[0][Y0:Y1, X0:X1].astype(np.float32)
    f = np.clip((r - 90) / 100, 0, 1)
    qs = np.arange(0.985, 1.050, 0.001)
    sc = []
    for q in qs:
        w = agrandi(q)
        sc.append(float((w * f).sum() / np.sqrt((w ** 2).sum() * (f ** 2).sum())))
    k = int(np.argmax(sc))
    if 0 < k < len(qs) - 1:
        a, b, c2 = sc[k - 1], sc[k], sc[k + 1]
        dq = 0.5 * (a - c2) / (a - 2 * b + c2) * 0.001
    else: dq = 0
    return qs[k] + dq, sc[k]
T, Q = [], []
for i in range(114, 412, 6):
    q, s = echelle(i); T.append(temps(i)); Q.append(q)
T, Q = np.array(T), np.array(Q)
for deg in (1, 2, 3):
    p = np.polyfit(T - 100, Q, deg)
    print(f"échelle(t) degré {deg} :", np.round(p, 6), "| résidu max", float(np.abs(np.polyval(p, T - 100) - Q).max().round(5)), "| rms", float(np.sqrt(((np.polyval(p, T - 100) - Q) ** 2).mean()).round(5)))
print("échelle mesurée :", " ".join(f"{t:.1f}:{q:.4f}" for t, q in list(zip(T, Q))[::5]))
np.save(f"{TRAVAIL}/echelle.npy", np.stack([T, Q]))
