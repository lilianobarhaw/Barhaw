# La géométrie de la carte de fin, image par image : l'échelle q (zoom lent autour du centre), le fondu d'entrée de la
# date (alpha, avec sa petite montée dy) et le fondu au noir de la fin (k).
import json
from chemins import ICI, TRAVAIL
import numpy as np, cv2
from lire import plans, temps, NB
from calage import decoupe, pose
X0, X1, Y0, Y1 = 640, 1280, 590, 680
C = json.load(open(f"{ICI}/calage.json"))
CX, CY = 960 - X0, 540 - Y0      # le centre de l'image, dans la bande

def pose_bande(a, q=1.0, dy=0.0, taille=(Y1 - Y0, X1 - X0), flou=0.6, k=None, tx=None, ty=None):
    """Un rendu posé dans la bande à l'échelle q (autour du centre de l'image), décalé de dy vers le bas."""
    k = C["k"] if k is None else k; tx = C["tx"] if tx is None else tx; ty = C["ty"] if ty is None else ty
    p = pose(a, k * q, CX + (tx - CX) * q, CY + (ty - CY) * q + dy, taille)
    return cv2.GaussianBlur(p, (0, 0), flou) if flou else p

if __name__ == "__main__":
    a_old = decoupe(f"{TRAVAIL}/rendu/fev-{int(C['espacement']*1000)}.png", C["espacement"])
    avant = np.load(f"{TRAVAIL}/avant.npy")
    Yt = C["Yt"]
    def bande(i): return plans(i)[0][Y0:Y1, X0:X1].astype(np.float32)
    def hp(r): return r - cv2.blur(r, (31, 31))
    # 1) l'échelle, par corrélation (images où la date est bien visible)
    qs = np.arange(0.990, 1.0405, 0.0005)
    gabarits = [hp(pose_bande(a_old, q)) for q in qs]
    normes = [float(np.sqrt((g ** 2).sum())) for g in gabarits]
    T, Q = [], []
    for i in range(112, 426, 2):
        f = hp(bande(i)); nf = float(np.sqrt((f ** 2).sum()))
        sc = np.array([float((g * f).sum()) / (n * nf) for g, n in zip(gabarits, normes)])
        j = int(np.argmax(sc))
        dq = 0.5 * (sc[j - 1] - sc[j + 1]) / (sc[j - 1] - 2 * sc[j] + sc[j + 1]) * 0.0005 if 0 < j < len(qs) - 1 else 0
        T.append(i); Q.append(qs[j] + dq)
    T, Q = np.array(T, float), np.array(Q)
    for deg in (2, 3, 4):
        p = np.polyfit((T - 270) / 160, Q, deg)
        r = np.polyval(p, (T - 270) / 160) - Q
        print(f"échelle : degré {deg} → résidu max {np.abs(r).max():.5f}, rms {np.sqrt((r**2).mean()):.5f}")
    P = np.polyfit((T - 270) / 160, Q, 3)
    def q_de(i): return float(np.polyval(P, (i - 270) / 160))
    print("échelle modèle : i=100 → %.4f, 112 → %.4f, 270 → %.4f, 425 → %.4f, 449 → %.4f" % tuple(q_de(i) for i in (100, 112, 270, 425, 449)))
    print("échelle mesurée :", " ".join(f"{int(t)}:{q:.4f}" for t, q in list(zip(T, Q))[::16]))
    # 2) le fondu d'entrée : alpha et dy par moindres carrés (le fond : l'image médiane d'avant)
    entree = {}
    for i in range(98, 118):
        r = bande(i); best = None
        for dy in np.arange(-1, 13.1, 0.5):
            c = pose_bande(a_old, q_de(i), dy)
            w = c * (Yt - avant)
            al = float(((r - avant) * w).sum() / (w ** 2).sum())
            err = float(((r - avant - al * w) ** 2).sum())
            if best is None or err < best[0]: best = (err, al, float(dy))
        entree[i] = (best[1], best[2])
    print("fondu d'entrée (i : alpha, dy) :", " ".join(f"{i}:{a:.2f},{d:+.1f}" for i, (a, d) in entree.items()))
    # 3) le fondu au noir : k = (Y − 16) / (Yt − 16) au cœur des lettres
    sortie = {}
    for i in range(396, 450):
        c = pose_bande(a_old, q_de(i))
        coeur = c > 0.995
        sortie[i] = float((bande(i)[coeur].mean() - 16) / (Yt - 16))
    print("fondu de fin (i : k) :", " ".join(f"{i}:{k:.3f}" for i, k in sortie.items()))
    json.dump({"P": [float(x) for x in P], "entree": {str(i): v for i, v in entree.items()}, "sortie": {str(i): v for i, v in sortie.items()}}, open(f"{ICI}/geometrie.json", "w"))
