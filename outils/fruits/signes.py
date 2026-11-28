# L'écriture ancienne de la salle des fruits : un alphabet INVENTÉ ici (« l'écriture des marées »), fait de ronds, d'arcs,
# de lunes, de points et de dents, dans l'esprit du sceau du premier essai (cercles, douze dents, six points).
# Ce n'est l'écriture d'aucune œuvre existante : chaque signe est tiré au sort à partir de quelques gestes simples.
#   python3 signes.py planche.png   → la planche de l'alphabet
import math, sys
import numpy as np
import cv2

PI = math.pi


def _arc(cx, cy, r, a0, a1, n=20):
    a = np.linspace(a0, a1, n)
    return np.stack([cx + r * np.cos(a), cy + r * np.sin(a)], 1)


def _trait(x0, y0, x1, y1):
    return np.array([[x0, y0], [x1, y1]], float)


def _vague(y, x0=0.14, x1=0.86, amp=0.085, tours=1.5, n=24):
    x = np.linspace(x0, x1, n)
    return np.stack([x, y + amp * np.sin((x - x0) / (x1 - x0) * tours * 2 * PI)], 1)


# les gestes : chacun rend (liste de lignes, liste de points (x, y, rayon), liste de triangles pleins)
def _geste(nom, rng):
    L, P, T = [], [], []
    if nom == "rond":
        L.append(_arc(0.5, 0.5, 0.33, 0, 2 * PI, 40))
    elif nom == "petit_rond":
        cy = rng.choice([0.3, 0.5, 0.7])
        L.append(_arc(0.5, cy, 0.15, 0, 2 * PI, 28))
    elif nom == "lune":
        a = rng.choice([0, PI / 2, PI, 3 * PI / 2])
        L.append(_arc(0.5, 0.5, 0.33, a + 0.5, a + 2 * PI - 0.5, 36))
    elif nom == "demi":
        a = rng.choice([0, PI / 2, PI, 3 * PI / 2])
        L.append(_arc(0.5, 0.5, 0.33, a, a + PI, 26))
    elif nom == "coupe":
        haut = rng.random() < 0.5
        L.append(_arc(0.5, 0.2 if haut else 0.8, 0.3, 0.15 if haut else PI + 0.15, PI - 0.15 if haut else 2 * PI - 0.15, 24))
    elif nom == "mat":
        x = rng.choice([0.5, 0.5, 0.26, 0.74])
        L.append(_trait(x, 0.12, x, 0.88))
    elif nom == "pont":
        y = rng.choice([0.16, 0.5, 0.84])
        L.append(_trait(0.16, y, 0.84, y))
    elif nom == "vague":
        L.append(_vague(rng.choice([0.22, 0.5, 0.78])))
    elif nom == "croix":
        L.append(_trait(0.5, 0.2, 0.5, 0.8))
        L.append(_trait(0.2, 0.5, 0.8, 0.5))
    elif nom == "point":
        x, y = rng.choice([0.5, 0.2, 0.8]), rng.choice([0.5, 0.16, 0.84])
        P.append((x, y, 0.06))
    elif nom == "deux_points":
        if rng.random() < 0.5:
            P.extend([(0.34, 0.5, 0.055), (0.66, 0.5, 0.055)])
        else:
            P.extend([(0.5, 0.3, 0.055), (0.5, 0.7, 0.055)])
    elif nom == "dent":
        k = rng.integers(0, 4)
        c = [(0.5, 0.1), (0.9, 0.5), (0.5, 0.9), (0.1, 0.5)][k]
        d = [(0, 1), (-1, 0), (0, -1), (1, 0)][k]
        n = (-d[1], d[0])
        T.append(np.array([[c[0] + n[0] * 0.11, c[1] + n[1] * 0.11], [c[0] - n[0] * 0.11, c[1] - n[1] * 0.11], [c[0] + d[0] * 0.2, c[1] + d[1] * 0.2]], float))
    elif nom == "rayons":
        n = rng.choice([3, 4, 6])
        a0 = rng.random() * PI
        for k in range(n):
            a = a0 + k * 2 * PI / n
            L.append(_trait(0.5 + 0.2 * math.cos(a), 0.5 + 0.2 * math.sin(a), 0.5 + 0.38 * math.cos(a), 0.5 + 0.38 * math.sin(a)))
    elif nom == "crochet":
        g = rng.random() < 0.5
        x = 0.3 if g else 0.7
        L.append(np.concatenate([_trait(x, 0.14, x, 0.62), _arc(0.5, 0.62, 0.2, PI if g else 0, PI / 2 if g else PI / 2, 12) if False else _arc(0.5, 0.62, 0.2, PI if g else 0.0, 0.0 if g else PI, 14)[::1]]))
    elif nom == "chevron":
        k = rng.integers(0, 4)
        pts = [[(0.2, 0.3), (0.5, 0.62), (0.8, 0.3)], [(0.2, 0.7), (0.5, 0.38), (0.8, 0.7)], [(0.3, 0.2), (0.62, 0.5), (0.3, 0.8)], [(0.7, 0.2), (0.38, 0.5), (0.7, 0.8)]][k]
        L.append(np.array(pts, float))
    elif nom == "angle":
        k = rng.integers(0, 4)
        pts = [[(0.2, 0.15), (0.2, 0.85), (0.8, 0.85)], [(0.8, 0.15), (0.8, 0.85), (0.2, 0.85)], [(0.2, 0.85), (0.2, 0.15), (0.8, 0.15)], [(0.8, 0.85), (0.8, 0.15), (0.2, 0.15)]][k]
        L.append(np.array(pts, float))
    elif nom == "traits":
        n = int(rng.integers(2, 4))
        y = rng.choice([0.25, 0.75])
        for i in range(n):
            x = 0.3 + 0.4 * i / max(1, n - 1)
            L.append(_trait(x, y - 0.1, x, y + 0.1))
    elif nom == "triangle":
        h = rng.random() < 0.5
        pts = [(0.5, 0.18), (0.82, 0.78), (0.18, 0.78), (0.5, 0.18)] if h else [(0.5, 0.82), (0.82, 0.22), (0.18, 0.22), (0.5, 0.82)]
        L.append(np.array(pts, float))
    elif nom == "losange":
        L.append(np.array([(0.5, 0.15), (0.85, 0.5), (0.5, 0.85), (0.15, 0.5), (0.5, 0.15)], float))
    elif nom == "eclair":
        L.append(np.array([(0.62, 0.12), (0.38, 0.5), (0.62, 0.5), (0.38, 0.88)], float))
    elif nom == "fourche":
        y = rng.choice([0.2, 0.8])
        L.append(_trait(0.5, 0.5, 0.5, 1 - y))
        L.append(_trait(0.5, 0.5, 0.22, y))
        L.append(_trait(0.5, 0.5, 0.78, y))
    elif nom == "spirale":
        a = np.linspace(0, 3.2 * PI, 46)
        r = 0.06 + 0.27 * a / (3.2 * PI)
        L.append(np.stack([0.5 + r * np.cos(a), 0.5 + r * np.sin(a)], 1))
    return L, P, T


GESTES = ["rond", "petit_rond", "lune", "demi", "coupe", "mat", "pont", "vague", "croix", "point", "dent", "rayons", "crochet",
          "spirale", "chevron", "angle", "traits", "triangle", "losange", "fourche"]
FORTS = {"rond", "lune", "demi", "coupe", "spirale", "triangle", "losange", "angle", "fourche", "rayons", "crochet", "vague"}


def alphabet(graine=2026, n=64):
    """Les signes : [(lignes, points, triangles)], dans le carré [0, 1]². Chacun mêle 2 à 3 gestes, dont un « fort »
    (une forme) ; jamais deux points dans un rond (ça ferait un visage)."""
    rng = np.random.default_rng(graine)
    signes = []
    forts = sorted(FORTS)
    legers = [g for g in GESTES if g not in FORTS]
    while len(signes) < n:
        recette = [forts[int(rng.integers(len(forts)))]]
        for _ in range(int(rng.integers(1, 3))):
            recette.append(GESTES[int(rng.integers(len(GESTES)))] if rng.random() < 0.35 else legers[int(rng.integers(len(legers)))])
        if "rond" in recette and ("point" in recette or "petit_rond" in recette or "deux_points" in recette):
            continue
        if len(set(recette)) < len(recette):
            continue
        L, P, T = [], [], []
        for g in recette:
            l, p, t = _geste(g, rng)
            L += l
            P += p
            T += t
        signes.append((L, P, T))
    return signes


def tracer(img, signe, M, epais, valeur=255, decal=4):
    """Dessine un signe dans img (uint8 ou uint16). M : matrice 2×3 du carré du signe vers les pixels ; epais en pixels."""
    L, P, T = signe
    k = 1 << decal
    ech = math.sqrt(abs(M[0, 0] * M[1, 1] - M[0, 1] * M[1, 0]))

    def vers(p):
        q = np.asarray(p, float) @ M[:, :2].T + M[:, 2]
        return np.round(q * k).astype(np.int32)

    aa = cv2.LINE_AA if img.dtype == np.uint8 else cv2.LINE_8
    for l in L:
        cv2.polylines(img, [vers(l).reshape(-1, 1, 2)], False, valeur, max(1, int(round(epais))), aa, decal)
    for (x, y, r) in P:
        c = vers([[x, y]])[0]
        cv2.circle(img, (int(c[0]), int(c[1])), int(round(max(r * ech, epais * 0.6) * k)), valeur, -1, aa, decal)
    for t in T:
        cv2.fillPoly(img, [vers(t).reshape(-1, 1, 2)], valeur, aa, decal)


if __name__ == "__main__":
    A = alphabet()
    c, col = 110, 12
    lig = (len(A) + col - 1) // col
    img = np.zeros((lig * c, col * c), np.uint8)
    for i, s in enumerate(A):
        x, y = (i % col) * c, (i // col) * c
        tracer(img, s, np.array([[c * 0.8, 0, x + c * 0.1], [0, c * 0.8, y + c * 0.1]], float), 7)
    cv2.imwrite(sys.argv[1] if len(sys.argv) > 1 else "signes.png", 255 - img)
    print(len(A), "signes")
