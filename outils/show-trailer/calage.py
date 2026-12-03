# Le calage du texte : la police (M PLUS Rounded 1c 800), sa taille, son espacement et sa place, trouvés en posant
# mon rendu de « FÉVRIER 2027 » sur celui du film. Résultat dans calage.json (lu par geometrie.py et patch.py).
import json, os, numpy as np, cv2
from chemins import ICI, TRAVAIL
T = 320          # la taille (px) des rendus de texte.py
MARGE = 20

def couverture_du_film():
    """La couverture (0 à 1) de l'ancienne date dans la bande de référence (images 114 à 122 : analyse3.py)."""
    avant, apres = np.load(f"{TRAVAIL}/avant.npy"), np.load(f"{TRAVAIL}/apres.npy")
    g = np.load(f"{TRAVAIL}/masque-ref.npy")
    fond = cv2.inpaint(apres.astype(np.uint8), cv2.dilate(g, np.ones((7, 7), np.uint8)), 6, cv2.INPAINT_TELEA).astype(np.float32)
    return np.clip((apres - fond) / (205.5 - fond), 0, 1)

def charge(f):
    return cv2.imread(f, cv2.IMREAD_UNCHANGED)[:, :, 3].astype(np.float32) / 255

def lignes_communes(e):
    """Les lignes gardées dans les rendus (les mêmes pour « FÉVRIER » et « MARS ») : l'encre de FÉVRIER, accent compris, avec une marge."""
    a = charge(f"{TRAVAIL}/rendu/fev-{int(e*1000)}.png")
    ys = np.nonzero((a > 0.02).any(axis=1))[0]
    return int(ys.min()) - MARGE, int(ys.max()) + 1 + MARGE

def decoupe(f, e):
    a = charge(f); r0, r1 = lignes_communes(e)
    xs = np.nonzero((a > 0.02).any(axis=0))[0]
    return a[r0:r1, int(xs.min()) - MARGE:int(xs.max()) + 1 + MARGE]

def pose(a, k, tx, ty, taille):
    """Le rendu (grand) posé dans une image de la taille voulue : échelle k, coin (tx, ty), au sous-pixel."""
    f = 2 * k
    demi = cv2.resize(a, (max(1, round(a.shape[1] * f)), max(1, round(a.shape[0] * f))), interpolation=cv2.INTER_AREA)
    sx, sy = a.shape[1] * k / demi.shape[1], a.shape[0] * k / demi.shape[0]
    return cv2.warpAffine(demi, np.float32([[sx, 0, tx], [0, sy, ty]]), (taille[1], taille[0]), flags=cv2.INTER_LINEAR)

if __name__ == "__main__":
    couv = couverture_du_film()
    meilleur = None
    for e in (0.260, 0.265, 0.270):
        a = decoupe(f"{TRAVAIL}/rendu/fev-{int(e*1000)}.png", e)
        for k in np.arange(0.1660, 0.1712, 0.0004):
            petit = cv2.resize(a, (round(a.shape[1] * k), round(a.shape[0] * k)), interpolation=cv2.INTER_AREA)
            r = cv2.matchTemplate(couv, petit, cv2.TM_SQDIFF)
            _, _, loc, _ = cv2.minMaxLoc(r)
            for dx in np.arange(-1, 1.01, 0.25):
                for dy in np.arange(-1, 1.01, 0.25):
                    p = pose(a, k, loc[0] + dx, loc[1] + dy, couv.shape)
                    err = float(((p - couv) ** 2).mean())
                    if meilleur is None or err < meilleur[0]:
                        meilleur = (err, e, float(k), float(loc[0] + dx), float(loc[1] + dy))
    err, e, k, tx, ty = meilleur
    print("meilleur : erreur %.5f | espacement %.3f em | échelle %.4f (taille %.2f px) | coin (%.2f, %.2f)" % (err, e, k, k * T, tx, ty))
    a = decoupe(f"{TRAVAIL}/rendu/fev-{int(e*1000)}.png", e)
    p = pose(a, k, tx, ty, couv.shape)
    centre_x = tx + k * a.shape[1] / 2
    print("centre de l'encre : %.2f dans la bande → %.2f dans l'image" % (centre_x, 640 + centre_x))
    print("recouvrement des formes (IoU) : %.3f" % float(((p > 0.5) & (couv > 0.5)).sum() / ((p > 0.5) | (couv > 0.5)).sum()))
    for s in (0, 0.4, 0.6, 0.8, 1.0):
        q = cv2.GaussianBlur(p, (0, 0), s) if s else p
        print("  flou %.1f px : erreur %.5f" % (s, float(((q - couv) ** 2).mean())))
    json.dump({"espacement": e, "k": k, "tx": tx, "ty": ty, "centre_x": centre_x}, open(f"{ICI}/calage.json", "w"))
    vis = np.zeros((couv.shape[0], couv.shape[1], 3), np.uint8); vis[..., 2] = (couv * 255).astype(np.uint8); vis[..., 1] = (p * 255).astype(np.uint8)
    cv2.imwrite(f"{TRAVAIL}/calage.png", cv2.resize(vis, None, fx=3, fy=3, interpolation=cv2.INTER_NEAREST))
