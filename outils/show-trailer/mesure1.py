# Mesure 1 : la bande de la date juste avant qu'elle paraisse (« avant ») et juste après (« apres »), en médiane sur 9
# images (les paillettes qui bougent disparaissent), et le masque des lettres. Écrit avant.npy, apres.npy.
from chemins import TRAVAIL
import numpy as np, cv2
from lire import plans, temps, NB
X0, X1, Y0, Y1 = 640, 1280, 590, 680     # la bande de la date (plan Y)

def bande(i):
    return plans(i)[0][Y0:Y1, X0:X1].astype(np.float32)

def masque(r, seuil=140):
    m = (r > seuil).astype(np.uint8)
    n, lab, st, _ = cv2.connectedComponentsWithStats(m, connectivity=8)
    g = np.zeros_like(m)
    for k in range(1, n):
        x, y, w, h, a = st[k]
        if a >= 60 and h >= 10 and 8 <= y and y + h <= 72:   # les lettres (et l'accent du É, plus petit, rattrapé plus bas)
            g[lab == k] = 1
    return g

avant = np.median(np.stack([bande(i) for i in range(94, 103)]), axis=0)     # sans la date
apres = np.median(np.stack([bande(i) for i in range(114, 123)]), axis=0)    # la date en place
g = masque(apres)
# l'accent du É : petit morceau clair juste au-dessus des lettres
m2 = (apres > 140).astype(np.uint8)
n, lab, st, _ = cv2.connectedComponentsWithStats(m2, connectivity=8)
for k in range(1, n):
    x, y, w, h, a = st[k]
    if 15 <= a < 60 and y + h <= 24 and 50 < x < 200:
        g[lab == k] = 1; print("accent trouvé :", (x, y, w, h, a))
ys, xs = np.nonzero(g)
print("boîte du texte (i≈118) : x", X0 + xs.min(), "–", X0 + xs.max() + 1, "| y", Y0 + ys.min(), "–", Y0 + ys.max() + 1, "| aire", int(g.sum()))
lettres = g.copy(); lettres[:18] = 0
yl = np.nonzero(lettres.any(axis=1))[0]
print("capitales : y", Y0 + yl.min(), "–", Y0 + yl.max() + 1, "(hauteur", yl.max() + 1 - yl.min(), ")")
coeur = cv2.erode(g, np.ones((7, 7), np.uint8))
print(f"couleur du cœur : Y {apres[coeur > 0].mean():.1f} ± {apres[coeur > 0].std():.1f}")
rows = np.nonzero(coeur.any(axis=1))[0]
print("Y du cœur de haut en bas :", [round(float(apres[k][coeur[k] > 0].mean())) for k in rows[::3]])
# le halo : rapport après / avant hors des lettres, selon la distance aux lettres
dist = cv2.distanceTransform((1 - g).astype(np.uint8), cv2.DIST_L2, 5)
rap = (apres - 16) / np.maximum(avant - 16, 1)
print("fond moyen avant", float(avant.mean().round(1)), "| loin des lettres (>30 px) : rapport", float(np.median(rap[dist > 30]).round(3)))
for d0, d1 in [(0.5, 1.5), (1.5, 2.5), (2.5, 3.5), (3.5, 5), (5, 7), (7, 9), (9, 12), (12, 15), (15, 19), (19, 24), (24, 30), (30, 40)]:
    s = (dist >= d0) & (dist < d1)
    print(f"  à {d0:4.1f}–{d1:4.1f} px des lettres : rapport médian {np.median(rap[s]):.3f} (n={int(s.sum())})")
# le halo est-il plus fort dessous que dessus (ombre décalée) ?
haut = (dist > 3) & (dist < 9) & (np.arange(g.shape[0])[:, None] < yl.min())
bas = (dist > 3) & (dist < 9) & (np.arange(g.shape[0])[:, None] > yl.max())
print("au-dessus des lettres :", float(np.median(rap[haut]).round(3)), "| au-dessous :", float(np.median(rap[bas]).round(3)))
np.save(f"{TRAVAIL}/avant.npy", avant); np.save(f"{TRAVAIL}/apres.npy", apres); np.save(f"{TRAVAIL}/masque-ref.npy", g)
cv2.imwrite(f"{TRAVAIL}/halo.png", np.clip((rap - 0.4) / 0.8 * 255, 0, 255).astype(np.uint8))
