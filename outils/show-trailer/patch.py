# Remplace « FÉVRIER 2027 » par « MARS 2027 » sur la carte de fin du trailer, image par image, dans les plans Y, U, V
# (rien d'autre que la zone de la date n'est touché). Mesures : calage.json (police, place, couleur, halo) et
# geometrie.json (zoom, fondu d'entrée, fondu au noir).
import json
from chemins import ICI, TRAVAIL
import numpy as np, cv2
from calage import decoupe
from geometrie import pose_bande, C, X0 as GX0, Y0 as GY0

G = json.load(open(f"{ICI}/geometrie.json"))
# la zone retouchée (coordonnées paires, plan Y) : la bande de la date et la place de son halo
ZX0, ZX1, ZY0, ZY1 = 620, 1300, 582, 702
DEBUT, NOIR = 103, 437                      # première image où la date paraît ; première image toute noire
PLATEAU = 0.985

def q_de(i): return float(np.polyval(G["P"], (i - 270) / 160))
def alpha_de(i):
    if i < DEBUT: return 0.0
    if i >= 114: return 1.0
    return min(1.0, G["entree"][str(i)][0] / PLATEAU)
def k_de(i):
    if i < 408: return 1.0
    if i >= NOIR: return 0.0
    return min(1.0, max(0.0, G["sortie"][str(i)] / 1.007))

_rendus = {}
def rendu(nom):
    if nom not in _rendus:
        _rendus[nom] = decoupe(f"{TRAVAIL}/rendu/{nom}-{int(C['espacement']*1000)}.png", C["espacement"])
    return _rendus[nom]

def couverture(nom, i, dy):
    """La couverture (0 à 1) du texte dans la zone, à l'image i."""
    a = rendu(nom)
    tx = C["tx"]
    if nom != "fev":   # un autre texte : même ligne, son encre centrée au même endroit que l'ancienne
        tx = C["centre_x"] - C["k"] * a.shape[1] / 2
    # pose_bande travaille dans la bande (GX0, GY0) ; on pose directement dans la zone en décalant le coin
    q = q_de(i)
    from calage import pose
    cx, cy = 960 - ZX0, 540 - ZY0
    bx, by = tx + GX0 - ZX0, C["ty"] + GY0 - ZY0
    p = pose(a, C["k"] * q, cx + (bx - cx) * q, cy + (by - cy) * q + dy, (ZY1 - ZY0, ZX1 - ZX0))
    return cv2.GaussianBlur(p, (0, 0), 0.6)

def halo(c):
    h = C["halo"]; d = int(h["dy"])
    m = np.roll(c, d, axis=0); m[:d] = 0
    return h["A"] * cv2.GaussianBlur(m, (0, 0), float(h["sigma"]))

_alea = np.random.default_rng(2027)
def grain(forme, force):
    b = cv2.GaussianBlur(_alea.standard_normal(forme).astype(np.float32), (0, 0), 0.8)
    return b * (force / max(1e-6, float(b.std())))

def corriger(y, u, v, i, nouveau="mars", ancien="fev", bruit=1.2):
    """Modifie sur place les plans (uint8) de l'image i de la queue. Renvoie True si quelque chose a changé."""
    al, k = alpha_de(i), k_de(i)
    if al <= 0 or k <= 0: return False
    dy = 10.0 * (1 - al)
    c_old = couverture(ancien, i, dy); c_new = couverture(nouveau, i, dy) if nouveau else np.zeros_like(c_old)
    h_old = al * halo(c_old); h_new = al * halo(c_new)
    trou = cv2.dilate((c_old * al > 0.02).astype(np.uint8), cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (5, 5)))
    # ----- le plan Y
    Y = y[ZY0:ZY1, ZX0:ZX1].astype(np.float32)
    y1 = 16 + (Y - 16) / (1 - h_old)
    y2 = cv2.inpaint(y1, trou, 4, cv2.INPAINT_TELEA)
    y2 = np.where(trou > 0, y2 + grain(Y.shape, bruit * (0.35 + 0.65 * k)), y2)
    y3 = 16 + (y2 - 16) * (1 - h_new)
    yt = 16 + k * (C["Yt"] - 16)
    y4 = y3 * (1 - al * c_new) + al * c_new * yt
    change = (trou > 0) | (np.abs(h_old - h_new) > 0.004) | (c_new * al > 0.004)
    y[ZY0:ZY1, ZX0:ZX1] = np.where(change, np.clip(np.rint(y4), 0, 255), Y).astype(np.uint8)
    # ----- les plans U et V (moitié de la définition)
    demi = lambda m: cv2.resize(m, (m.shape[1] // 2, m.shape[0] // 2), interpolation=cv2.INTER_AREA)
    co, cn, ho, hn = demi(c_old), demi(c_new), demi(h_old), demi(h_new)
    trou_c = cv2.dilate((co * al > 0.02).astype(np.uint8), np.ones((3, 3), np.uint8))
    change_c = (trou_c > 0) | (np.abs(ho - hn) > 0.004) | (cn * al > 0.004)
    for plan, ct in ((u, C["Ut"]), (v, C["Vt"])):
        P = plan[ZY0 // 2:ZY1 // 2, ZX0 // 2:ZX1 // 2].astype(np.float32)
        p1 = 128 + (P - 128) / (1 - ho)
        p2 = cv2.inpaint(p1, trou_c, 3, cv2.INPAINT_TELEA)
        p3 = 128 + (p2 - 128) * (1 - hn)
        p4 = p3 * (1 - al * cn) + al * cn * (128 + k * (ct - 128))
        plan[ZY0 // 2:ZY1 // 2, ZX0 // 2:ZX1 // 2] = np.where(change_c, np.clip(np.rint(p4), 0, 255), P).astype(np.uint8)
    return True
