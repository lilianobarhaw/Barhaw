# LA RIVIÈRE : une source sous le sommet, un ruisseau, une chute de quinze mètres derrière le village, un bassin, puis la rivière qui
# contourne les maisons et descend jusqu'à la mer. On creuse le relief déjà fait ; le reste de l'île ne bouge pas.
#   python3 riviere.py  →  hauteur-r.bin, sol-r.png, lieux-r.json
import numpy as np, json, os
from PIL import Image
from scipy import ndimage as nd
S = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "sorties"); info = json.load(open(f"{S}/lieux.json")); N, L, BAS, HAUT = info["n"], info["cote"], info["bas"], info["haut"]; px = L / N
h = np.fromfile(f"{S}/hauteur.bin", "<u2").reshape(N, N) / 65535 * (HAUT - BAS) + BAS; sol = np.asarray(Image.open(f"{S}/sol.png")).astype(float) / 255; h0 = h.copy()
c = (np.arange(N) + 0.5) * px - L / 2; X, Z = np.meshgrid(c, c); lisse = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
def bruit(x, z, g):
    r = np.random.default_rng(g); G = r.uniform(-1, 1, (64, 64)); return nd.map_coordinates(G, [np.mod(z, 64), np.mod(x, 64)], order=3, mode="grid-wrap")
fbm = lambda x, z, g, o=4: sum(bruit(x * 2 ** k + 7.3 * k, z * 2 ** k + 3.1 * k, g + k) * 0.5 ** k for k in range(o)) / 1.9
def courbe(P, pas=0.25):  # une courbe douce qui passe par les points (x, z, eau, demi-largeur, profondeur)
    P = np.array(P, float); Q = np.vstack([2 * P[0] - P[1], P, 2 * P[-1] - P[-2]]); o = []
    for i in range(1, len(Q) - 2):
        a, b, d, e = Q[i - 1], Q[i], Q[i + 1], Q[i + 2]; n = max(2, int(np.hypot(*(d - b)[:2]) / pas)); t = np.arange(n)[:, None] / n; o.append(0.5 * (2 * b + (d - a) * t + (2 * a - 5 * b + 4 * d - e) * t * t + (3 * b - a - 3 * d + e) * t ** 3))
    o = np.vstack(o + [P[-1:]]); return o
# x, z, niveau de l'eau, demi-largeur, profondeur
RUISSEAU = courbe([(-11.5, -26.0, 34.6, 0.5, 0.10), (-9.2, -21.5, 32.1, 0.8, 0.20), (-8.6, -16.0, 29.9, 0.95, 0.22), (-8.8, -10.5, 28.1, 1.05, 0.20), (-7.2, -6.0, 26.7, 1.1, 0.24), (-4.2, -2.2, 25.3, 1.15, 0.26), (-0.6, 1.6, 23.9, 1.3, 0.28), (1.9, 5.0, 22.7, 1.6, 0.30), (2.9, 8.2, 22.15, 2.1, 0.26), (3.1, 11.3, 21.95, 2.45, 0.20)])
RIVIERE = courbe([(4.0, 23.6, 6.0, 2.3, 0.75), (5.2, 26.0, 5.75, 1.9, 0.40), (6.8, 28.6, 4.85, 1.9, 0.45), (10.2, 30.9, 4.70, 2.1, 0.60), (15.5, 32.6, 4.62, 2.1, 0.62), (21.0, 35.6, 4.52, 2.0, 0.60), (25.8, 39.8, 4.40, 2.0, 0.62), (30.0, 44.6, 4.28, 2.1, 0.66), (32.8, 50.0, 4.15, 2.2, 0.70), (34.6, 57.0, 3.95, 2.1, 0.66), (35.6, 64.5, 3.68, 2.2, 0.66), (35.2, 72.0, 3.35, 2.3, 0.64), (33.6, 79.0, 2.85, 2.4, 0.58), (32.4, 86.0, 2.10, 2.6, 0.50), (30.6, 92.5, 1.25, 3.0, 0.42), (28.8, 98.5, 0.40, 3.7, 0.36), (27.4, 104.5, -0.20, 4.8, 0.32)])
BASSIN = dict(x=3.2, z=17.6, rx=7.6, rz=6.9, y=6.0, p=1.75)
# ---------- le cirque : la paroi recule, le bassin se creuse
w = 0.55 * fbm(X / 3.1, Z / 3.1, 5) ; qx, qz = (X - BASSIN["x"]) / BASSIN["rx"], (Z - BASSIN["z"]) / BASSIN["rz"]; q = np.hypot(qx, qz); db = (q - 1) * (BASSIN["rx"] + BASSIN["rz"]) / 2 + w  # distance au bord du bassin
lit = BASSIN["y"] - BASSIN["p"] * lisse(0.3, -3.6, db) + 0.10 * fbm(X / 1.7, Z / 1.7, 9)
nord = lisse(0.35, -0.30, qz)  # la paroi est au nord ; au sud, une berge douce
berge = BASSIN["y"] + 0.12 + 0.30 * np.clip(db, 0, 3) + 1.5 * np.maximum(db - 3, 0)
paroi = BASSIN["y"] + 0.3 + 26 * lisse(0.4, 4.4, db + 0.7 * fbm(X / 2.3, Z / 5.0, 15)) + 9 * np.maximum(db - 4.4, 0)  # plus loin, le sommet garde sa hauteur
mur = berge * (1 - nord) + paroi * nord; h = np.where(db < 0, np.minimum(h, lit), np.minimum(h, np.maximum(mur, lit)))
# ---------- creuser un lit le long d'une courbe
def creuser(P, berge_l, raide, h, ouvert):  # ouvert : là où l'eau s'en va librement (pas de levée)
    from scipy.spatial import cKDTree
    m = (X > P[:, 0].min() - 14) & (X < P[:, 0].max() + 14) & (Z > P[:, 1].min() - 14) & (Z < P[:, 1].max() + 14); T = cKDTree(P[:, :2]); d, i = T.query(np.c_[X[m], Z[m]]); eau, la, pr = P[i, 2], P[i, 3], P[i, 4]
    la = la * (1 + 0.22 * fbm(X[m] / 4.1, Z[m] / 4.1, 21)); k = d / la; fond = eau - pr * np.clip(1 - k ** 2.4, 0, 1) - 0.02 + 0.05 * fbm(X[m] / 0.9, Z[m] / 0.9, 23) * (k < 1)
    bord = eau + 0.10 + np.maximum(d - la, 0) * raide + np.maximum(d - la - berge_l, 0) * (0.62 + 0.45 * np.clip(fbm(X[m] / 5.3, Z[m] / 5.3, 27) + 0.2, 0, 1)); neuf = np.where(k < 1, fond, bord); H = h[m]; bas_ = lisse(la + berge_l + 1.5, la, d)  # là où le sol est plus bas que l'eau, une petite levée la retient
    H2 = np.minimum(H, neuf); O = ouvert[m]; H2 = np.where((k >= 0.98) & (H < eau + 0.12) & ~O, np.maximum(H2, (eau + 0.13) * bas_ + H * (1 - bas_)), H2); H2 = np.where((k < 0.98) & ~O, np.minimum(np.maximum(H2, eau - pr - 0.12), fond), H2); h = h.copy(); h[m] = H2; D = np.full((N, N), 99.0); D[m] = d - la; return h, D
fin = lisse(97, 103, Z); hr, D1 = creuser(RIVIERE, 1.4, 0.42, h, db < 0.5); h = hr * (1 - fin) + np.minimum(h, hr) * fin; h, D2 = creuser(RUISSEAU, 0.7, 0.55, h, (Z > 11.25) | (db < -0.6))
# la lèvre de la chute : l'eau quitte le bord d'un coup
D = np.minimum(np.minimum(D1, D2), db); h = np.clip(h, BAS + 0.01, HAUT - 0.01)
m = (np.abs(h - h0) > 0.02); print("touché :", int(m.sum() * px * px), "m²")
# ---------- le sol : galets dans le lit et sur les berges, plus d'herbe dans l'eau ; creux
gz, gx = np.gradient(h, px); pente = np.hypot(gx, gz); g = lisse(1.5, 0.1, D + 0.8 * fbm(X / 1.9, Z / 1.9, 31)); sol[..., 1] = np.maximum(sol[..., 1], g); sol[..., 3] *= 1 - lisse(0.5, -0.1, D + 0.35 * fbm(X / 1.3, Z / 1.3, 33)); sol[..., 3] *= np.where(m, lisse(1.5, 0.9, pente), 1)
creux = np.clip((nd.gaussian_filter(h, 7) - h) * 0.22 + (nd.gaussian_filter(h, 2.5) - h) * 0.5 + 0.5, 0, 1); sol[..., 2] = np.where(nd.binary_dilation(m, iterations=14), creux, sol[..., 2]); sol[..., 0] *= 1 - lisse(0.4, -0.2, D)
info["riviere"] = [[round(float(v), 3) for v in p] for p in RIVIERE[::4]]; info["ruisseau"] = [[round(float(v), 3) for v in p] for p in RUISSEAU[::4]]; info["bassin"] = BASSIN; info["chute"] = {"x": 3.1, "z": 11.45, "y": 21.95, "l": 2.35, "bas": 6.0}
np.round((h - BAS) / (HAUT - BAS) * 65535).astype("<u2").tofile(f"{S}/hauteur-r.bin"); Image.fromarray(np.uint8(np.clip(sol, 0, 1) * 255), "RGBA").save(f"{S}/sol-r.png"); json.dump(info, open(f"{S}/lieux-r.json", "w"))
# ---------- pour voir
nx, nz = -gx, -gz; l = np.sqrt(nx * nx + nz * nz + 1); omb = np.clip((nx * -0.55 + 0.62 + nz * 0.55) / l, 0, 1); col = np.zeros((N, N, 3)); col[:] = (92, 128, 58); col[h < 2.6] = (232, 214, 170); col[h < 0] = (80, 200, 195); col = np.where((pente > 0.85)[..., None] & (h > 0)[..., None], (128, 116, 104), col); col = np.where(sol[..., 0:1] > 0.5, (190, 150, 105), col); col = np.where((D < 0)[..., None], (60, 150, 190), col)
im = Image.fromarray(np.uint8(np.clip(col * (0.35 + 0.95 * omb[..., None]), 0, 255))); a = lambda x: int((x / L + 0.5) * N); im.crop((a(-40), a(-40), a(60), a(115))).resize((1000, 1550), Image.LANCZOS).save(f"{S}/apercu-riviere.png")
