# Les six lettres géantes de BARHAW (l'accueil de la VF 1.0) : une vieille enseigne de port plantée sur des rochers, en mer. Des
# immeubles en bois en forme de lettres : la peinture s'écaille, le bois a grisé, la rouille coule, les algues et les
# coquillages montent jusqu'à la laisse de mer ; on y vit (des fenêtres allumées, des balcons, des pontons, du monde).
# Même atelier que les îles « niveau 5 » (barhaw_niveau5.py) : tout est cuit dans une image. En plus : une seconde image pour la
# nuit, cuite avec les seules lumières de l'enseigne (le néon, les ampoules, les fenêtres, les lampadaires).
# Le contour des lettres vient de contours.py (police Sancreek, licence OFL).   import barhaw_lettres_v1 as G; G.construire()
import json, math, os, random
import numpy as np
import barhaw_niveau5 as N
import barhaw_port_v5 as P
import barhaw_ile_v5 as K

PI = math.pi
T, Rz, Rx, Ry, S = N.T, N.Rz, N.Rx, N.Ry, N.S
PROF = 1.5          # l'épaisseur d'une lettre
Z0 = 0.95           # le pied des lettres, au-dessus de la mer
ZPONT = 0.72        # le ponton
RECUL = 0.08        # la face est en retrait de la bordure
TEINTES = [0xff93c6, 0xff74b4, 0xff549d, 0xe24ab4, 0xb552dc, 0x8f58f2]
NEONS = [(1.0, 0.42, 0.68), (1.0, 0.33, 0.60), (1.0, 0.24, 0.53), (0.93, 0.22, 0.72), (0.70, 0.27, 0.98), (0.50, 0.30, 1.0)]
PENCHE = [-1.1, 0.7, -0.5, 1.2, -0.9, 0.8]   # aucune n'est tout à fait droite


# ---------- les matières de la mer et du temps ----------
def tx_facade(c, graine, rangs=30):
    """La face d'une lettre (une image entière, du pied au sommet) : des clins peints il y a longtemps."""
    n = 1024
    x, y = N.grille(n)
    B = lambda cx, cy, g, o=4: N.bruit(n, cx, cy, graine * 13 + g, o)
    p = np.floor(y * rangs).astype(int); fy = y * rangs - p
    rng = np.random.default_rng(graine)
    al = rng.random(rangs, dtype=np.float32)[p]; al2 = rng.random(rangs, dtype=np.float32)[p]
    peinture = N.hexa(c)[None, None, :] * (0.86 + 0.2 * al)[..., None]
    passe = np.array([0.98, 0.93, 0.9], np.float32)
    peinture = N.mel(peinture, np.broadcast_to(passe, peinture.shape), np.clip(0.10 + 0.34 * N.lisse(0.45, 0.85, B(4, 9, 1)) + 0.12 * al2, 0, 0.6))   # passée au soleil
    # le bois dessous : gris, veiné, plus sombre dans les fentes
    veine = np.sin((y * rangs * 6 + B(5, 60, 2, 3) * 6 + al * 20) * 2 * PI) * 0.5 + 0.5
    bois = N.mel(np.broadcast_to(np.array([0.50, 0.45, 0.40], np.float32), peinture.shape), np.broadcast_to(np.array([0.27, 0.22, 0.19], np.float32), peinture.shape), 0.35 + 0.5 * veine) * (0.75 + 0.45 * al2)[..., None]
    # les écailles : par plaques, plus fortes en bas, le long des joints et sur certaines planches
    usure = 0.50 * B(7, 14, 3) + 0.34 * B(30, 60, 4, 3) + 0.16 * B(110, 160, 5, 2)
    seuil = 0.60 - 0.13 * N.lisse(0.55, 0.0, y) - 0.10 * (al2 > 0.78) - 0.05 * N.lisse(0.16, 0.0, np.minimum(fy, 1 - fy)) + 0.03 * N.lisse(0.6, 1.0, y)
    nu = N.lisse(seuil, seuil + 0.018, usure)
    lisere = N.lisse(seuil - 0.03, seuil, usure) * (1 - nu)
    coul = N.mel(peinture, bois, nu)
    coul = coul * (1 - 0.35 * lisere)[..., None] + (N.lisse(seuil - 0.012, seuil - 0.002, usure) * (1 - nu) * 0.10)[..., None]
    # les joints des clins : l'ombre sous chaque planche, une arête claire
    joint = N.lisse(0.0, 0.10, fy)
    coul = coul * (0.42 + 0.58 * joint)[..., None] + (N.lisse(0.93, 0.99, fy) * 0.06)[..., None]
    bouts = rng.random((rangs, 2), dtype=np.float32)
    for q in range(2):
        dx = np.abs(x - bouts[:, q][p]); coul = coul * (0.5 + 0.5 * N.lisse(0.0, 0.0022, dx))[..., None]
    # la rouille : des clous d'où coulent de longues traînées
    rouille = np.zeros((n, n), np.float32)
    for _ in range(46):
        cx, cy = rng.random(), 0.12 + rng.random() * 0.86; lg = 0.03 + rng.random() ** 2 * 0.2; la = 0.0016 + rng.random() * 0.004
        d = np.abs(x - cx - 0.0035 * np.sin((y - cy) * 60 + cx * 9)); des = (cy - y) / lg
        rouille = np.maximum(rouille, N.lisse(la, 0.0, d) * (des > 0) * (des < 1) * np.clip(1 - des, 0, 1) ** 1.4 * (0.35 + 0.65 * rng.random()))
        rouille = np.maximum(rouille, N.lisse(0.0042, 0.002, np.hypot(x - cx, y - cy)) * 1.0)
    coul = N.mel(coul, np.broadcast_to(np.array([0.42, 0.18, 0.07], np.float32), coul.shape), np.clip(rouille * 0.85, 0, 1))
    # la crasse qui descend, le sel, puis les algues au pied
    coul = coul * (0.80 + 0.30 * B(40, 3, 6, 3))[..., None]
    sel = N.lisse(0.10, 0.17, y) * N.lisse(0.30, 0.19, y) * N.lisse(0.42, 0.7, B(18, 10, 7))
    coul = N.mel(coul, np.broadcast_to(np.array([0.86, 0.86, 0.83], np.float32), coul.shape), sel * 0.4)
    algue = N.lisse(0.13 + 0.10 * B(14, 2, 8, 3), 0.02, y)
    vert = N.mel(np.broadcast_to(np.array([0.16, 0.24, 0.12], np.float32), coul.shape), np.broadcast_to(np.array([0.34, 0.42, 0.16], np.float32), coul.shape), B(60, 60, 9, 3))
    coul = N.mel(coul, vert, algue * 0.88)
    relief = 0.25 + 0.5 * joint - 0.22 * nu + 0.08 * veine * nu + 0.1 * algue * B(80, 80, 10, 2)
    return np.clip(coul, 0, 1).astype(np.float32), np.clip(relief, 0, 1).astype(np.float32)


def tx_tole(c=0xd9c6b2, graine=900, rouille=0.5):
    """De la tôle peinte et rouillée : des plaques rivetées."""
    n = N.TAILLE
    x, y = N.grille(n)
    b = 0.42 * N.bruit(n, 8, 8, graine, 4) + 0.36 * N.bruit(n, 30, 30, graine + 1, 3) + 0.22 * N.bruit(n, 100, 100, graine + 2, 2)
    m = N.lisse(0.60 - 0.18 * rouille, 0.64 - 0.18 * rouille, b)
    r = N.mel(np.broadcast_to(np.array([0.46, 0.20, 0.08], np.float32), (n, n, 3)), np.broadcast_to(np.array([0.22, 0.10, 0.06], np.float32), (n, n, 3)), N.bruit(n, 40, 40, graine + 3, 3))
    coul = N.mel(np.broadcast_to(N.hexa(c), (n, n, 3)) * (0.75 + 0.5 * N.bruit(n, 4, 12, graine + 4, 3))[..., None], r, m)
    coul = coul + ((N.lisse(0.575 - 0.18 * rouille, 0.6 - 0.18 * rouille, b) * (1 - m)) * 0.16)[..., None]  # le bord des écailles, usé
    fx = np.minimum((x * 3) % 1, 1 - (x * 3) % 1)
    coul = coul * (0.45 + 0.55 * N.lisse(0.0, 0.03, fx))[..., None]
    riv = N.lisse(0.030, 0.018, np.hypot(fx - 0.07, ((y * 9) % 1 - 0.5) / 3))
    coul = coul + (riv * 0.10)[..., None]
    return np.clip(coul, 0, 1).astype(np.float32), np.clip(0.5 + 0.4 * riv - 0.2 * m, 0, 1).astype(np.float32)


def _semis(n, g, graine, alea=0.75):
    """Des points semés (un par case d'une grille g × g qui se répète) : la distance au plus proche (en cases) et son numéro."""
    r = np.random.default_rng(graine)
    px, py = r.random((g, g), dtype=np.float32) * alea + (1 - alea) / 2, r.random((g, g), dtype=np.float32) * alea + (1 - alea) / 2
    num = r.random((g, g), dtype=np.float32)
    x, y = N.grille(n)
    cx, cy = np.floor(x * g).astype(int), np.floor(y * g).astype(int)
    d = np.full((n, n), 9.0, np.float32); q = np.zeros((n, n), np.float32)
    for i in (-1, 0, 1):
        for j in (-1, 0, 1):
            a, b = (cx + i) % g, (cy + j) % g
            e = np.hypot(x * g - (cx + i + px[b, a]), y * g - (cy + j + py[b, a]))
            m = e < d
            d = np.where(m, e, d); q = np.where(m, num[b, a], q)
    return d, q


def tx_laisse(base=0x4a3a2c, graine=920, moules=0.5):
    """Ce que la mer recouvre à chaque marée : des algues, des balanes (de petits cônes blancs percés), des moules."""
    n = N.TAILLE
    x, y = N.grille(n)
    a = N.bruit(n, 6, 6, graine, 4); f = N.bruit(n, 60, 14, graine + 1, 3)
    coul = N.mel(np.broadcast_to(N.hexa(base), (n, n, 3)) * (0.6 + 0.5 * f)[..., None], np.broadcast_to(np.array([0.21, 0.27, 0.11], np.float32), (n, n, 3)) * (0.55 + 0.8 * f)[..., None], N.lisse(0.35, 0.62, a) * 0.85)
    relief = 0.3 + 0.15 * f
    zone = N.lisse(0.44, 0.58, N.bruit(n, 5, 5, graine + 3, 4))
    for g, gr, part in ((20, 7, 0.55), (34, 8, 0.45)):
        d, q = _semis(n, g, graine + gr)
        r = 0.24 + 0.24 * ((q * 7.3) % 1)
        m = (q < part) * N.lisse(r, r - 0.07, d) * zone
        cone = np.clip(1 - d / r, 0, 1)
        stries = 0.85 + 0.15 * np.sin(q * 60 + np.arctan2((y * g) % 1 - 0.5, (x * g) % 1 - 0.5) * 9)
        blanc = np.broadcast_to(np.array([0.80, 0.76, 0.67], np.float32), (n, n, 3)) * ((0.55 + 0.6 * cone) * stries * (1 - 0.8 * N.lisse(0.34, 0.2, d / r)))[..., None]
        coul = N.mel(coul, blanc, np.clip(m, 0, 1) * 0.95)
        relief = relief + m * 0.5 * np.where(d / r > 0.3, cone, 0.25)
    d2, q2 = _semis(n, 15, graine + 9)
    m2 = (q2 < moules * 0.7) * N.lisse(0.44, 0.38, d2) * (1 - zone)
    coul = N.mel(coul, np.broadcast_to(np.array([0.08, 0.09, 0.17], np.float32), (n, n, 3)) + (N.lisse(0.3, 0.0, d2) * 0.14)[..., None], np.clip(m2, 0, 1))
    return np.clip(coul, 0, 1).astype(np.float32), np.clip(relief + m2 * 0.35 * (1 - d2), 0, 1).astype(np.float32)


for _k, _c in enumerate(TEINTES):
    N.matiere(f"facade_{_k}", tx_facade, 0, 0.9, c=_c, graine=700 + _k * 7)
N.matiere("bardage_vieux", N.tx_planches, 1.1, 0.9, c=0x6d5b4d, nb=7, graine=901, usure=1.0)
N.matiere("bardage_sel", N.tx_planches, 1.1, 0.9, c=0x8f8272, nb=7, graine=902, usure=1.0)
N.matiere("tole", tx_tole, 1.0, 0.7, rugueux=0.7, c=0x6a2a52, rouille=0.42)
N.matiere("tole_rouge", tx_tole, 1.0, 0.7, rugueux=0.7, c=0xa8453a, graine=910, rouille=0.7)
N.matiere("laisse_bois", tx_laisse, 0.8, 1.0, rugueux=0.55)
N.matiere("laisse_roche", tx_laisse, 1.2, 1.0, rugueux=0.55, base=0x55524c, graine=930, moules=0.7)
N.matiere("roche_mer", N.tx_roche, 2.2, 1.0, c=0x7b766e, graine=940)
N.matiere("algue", N.tx_feuillage, 0.7, 0.9, c=0x3f5a24, graine=941, g=8)
N.matiere("bouee", N.tx_uni, 0.6, 0.3, c=0xd9582f, graine=942, taches=0.4, c2=0x8a3a20, seuil=0.6)
N.matiere("liege", N.tx_uni, 0.6, 0.5, c=0xc79a62, graine=943, taches=0.4, c2=0x7d5a34, seuil=0.55)
N.matiere("verre_mort", N.tx_uni, 0.6, 0.1, rugueux=0.3, c=0x5a5550, graine=944, taches=0.5, c2=0x2c2826, seuil=0.5)
if "neon_0" not in N.SITE:
    N.SITE = tuple(N.SITE) + tuple(f"neon_{k}" for k in range(6))
for _k, _c in enumerate(NEONS):
    N.COULEURS_SITE[f"neon_{_k}"] = _c


def donnees():
    ici = os.path.join(os.path.dirname(os.path.abspath(__file__)), "lettres.json")
    return json.load(open(ici))


# ---------- les outils ----------
def sommet_en(D, x):
    """La hauteur du dessus de la lettre à cet x (dans son repère, sans Z0)."""
    z = None
    for c in D["contour"]:
        for (xa, za), (xb, zb) in zip(c, c[1:] + c[:1]):
            if (xa - x) * (xb - x) <= 0 and abs(xb - xa) > 1e-9:
                v = za + (zb - za) * (x - xa) / (xb - xa)
                z = v if z is None else max(z, v)
    return z


def paroi(L, c, y0, y1, choix, retourne=False):
    """Le mur qui suit un contour, entre y0 et y1 : par morceaux (un changement de direction ou 3 unités), chacun d'un seul tenant."""
    n = len(c)
    ang = [math.atan2(c[(i + 1) % n][1] - c[i][1], c[(i + 1) % n][0] - c[i][0]) for i in range(n)]
    ec = lambda a, b: abs((a - b + PI) % (2 * PI) - PI)
    debut = next((i for i in range(n) if ec(ang[i], ang[i - 1]) > 0.5), 0)
    i = 0
    while i < n:
        j, lg = i, 0.0
        pts = [c[(debut + i) % n]]
        a0 = ang[(debut + i) % n]
        while j < n:
            q = (debut + j) % n
            if j > i and (ec(ang[q], ang[(debut + j - 1) % n]) > 0.5 or lg > 3.0 or ec(ang[q], a0) > 1.1):
                break
            b = c[(q + 1) % n]; lg += math.dist(c[q], b); pts.append(b); j += 1
        v, f, der, s = [], N.Faces(), [], 0.0
        for x, z in pts:
            v += [(x, y0, z), (x, y1, z)]
        for k in range(len(pts) - 1):
            d = math.dist(pts[k], pts[k + 1])
            q = (2 * k, 2 * k + 1, 2 * k + 3, 2 * k + 2)
            u = [(s, 0), (s, y1 - y0), (s + d, y1 - y0), (s + d, 0)]
            if retourne: q, u = tuple(reversed(q)), list(reversed(u))
            f.append(q); der.append(u); s += d
        f.deroule = der
        am = a0
        L.ajouter(v, f, choix(am, pts), None, tourne=True)
        i = j


def rocher(L, rng, x, y, r, h, plat=1.0, angle=None, dessus=None):
    """Un rocher de mer : une boule cabossée, à moitié dans l'eau ; son pied est couvert d'algues et de coquillages."""
    nu, nv = N._cotes(13, 8), N._cotes(8, 6)
    g = rng.random() * 90
    A = rng.random() * 6.28 if angle is None else angle
    v = []
    for j in range(nv + 1):
        a = -0.75 + (PI / 2 + 0.75) * j / nv
        for i in range(nu):
            b = i * 2 * PI / nu
            dx, dy, dz = math.cos(a) * math.cos(b), math.cos(a) * math.sin(b), math.sin(a)
            k = 0.72 + 0.5 * K.bruit2(dx * 1.7 + g, dy * 1.7 + dz * 1.3, 3) + 0.22 * K.bruit2(dx * 4.1 + g, dy * 4.1 - dz * 3.7, 5)
            v.append((dx * r * k * plat, dy * r * k, max(-0.62, dz * h * k)))
    M = T(x, y, 0) @ Rz(A)
    bas, haut = [], []
    for j in range(nv):
        for i in range(nu):
            q = (j * nu + i, j * nu + (i + 1) % nu, (j + 1) * nu + (i + 1) % nu, (j + 1) * nu + i)
            z = sum(v[k][2] for k in q) / 4
            (bas if z < 0.2 + 0.12 * K.bruit2(i * 0.9 + g, j, 7) else haut).append(q)
    for faces, mat, fin in ((bas, "laisse_roche", 0.7), (haut, "roche_mer", 0.7)):
        if faces:
            d = len(L.f)
            L.ajouter(v, faces, mat, M, finesse=fin)
            L.regrouper(d, tuiles=1, finesse=fin)
    if dessus:
        zt = max(p[2] for p in v)
        for _ in range(dessus):
            a, d = rng.random() * 6.28, r * 0.3 * rng.random()
            touffe(L, rng, x + math.cos(a) * d, y + math.sin(a) * d, zt - 0.06, 0.10 + rng.random() * 0.08)


def touffe(L, rng, x, y, z, h, mat="herbe_seche"):
    for k in range(5):
        a = rng.random() * 6.28; d = h * 0.5
        c, s = math.cos(a), math.sin(a)
        L.ajouter([(x - s * 0.018, y + c * 0.018, z), (x + s * 0.018, y - c * 0.018, z), (x + c * d, y + s * d, z + h)], [(0, 1, 2), (2, 1, 0)], mat)


def corde_molle(L, a, b, creux=0.25, r=0.012, n=9, mat="corde"):
    pts = [(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t - creux * 4 * t * (1 - t)) for t in (k / n for k in range(n + 1))]
    L.ajouter(*N.tube(pts, r, 4, bouts=False), mat)
    return pts


def pieu(L, x, y, z1, r=0.06):
    L.ajouter(*N.cylindre(r * 1.12, r * 1.05, 1.02, 7, haut=False, z0=-0.72), "laisse_bois", T(x, y, 0))
    L.ajouter(*N.cylindre(r, r * 0.94, z1 - 0.3, 7, z0=0.3), "planches_grises", T(x, y, 0))


def garde_corps(L, pts, z, h=0.24):
    for (xa, ya), (xb, yb) in zip(pts[:-1], pts[1:]):
        n = max(1, int(math.dist((xa, ya), (xb, yb)) / 0.45))
        for k in range(n + 1):
            t = k / n; x, y = xa + (xb - xa) * t, ya + (yb - ya) * t
            L.ajouter(*N.poutre((x, y, z), (x, y, z + h), 0.03), "planches_grises")
        L.ajouter(*N.poutre((xa, ya, z + h), (xb, yb, z + h), 0.035), "planches_claires")
        corde_molle(L, (xa, ya, z + h * 0.55), (xb, yb, z + h * 0.55), 0.03, 0.007, 4)


# ---------- une lettre ----------
def lettre(D, k, rng, leger=False):
    lots = {n: N.Maille(f"L{k}_{n}") for n in ("corps", "vitres", "lumieres", "neon")}
    lots.update(bannieres=[], reperes=[], rivage=N.Maille(f"L{k}_rivage"))
    L, V, U, Ne = lots["corps"], lots["vitres"], lots["lumieres"], lots["neon"]
    x0, z0b, x1, z1b = D["bornes"]
    dev, der = -PROF / 2, PROF / 2
    Z = lambda z: z + Z0
    # la face, en retrait : une image entière, de la gauche à la droite et du pied au sommet
    f = D["face"]
    L.ajouter([(x, dev + RECUL, Z(z)) for x, z in f["v"]], [tuple(t) for t in f["t"]], f"facade_{k}", uv=[((x - x0) / (x1 - x0), (z - z0b) / (z1b - z0b)) for x, z in f["v"]], finesse=1.25)
    b = D["bordure"]
    L.ajouter([(x, dev, Z(z)) for x, z in b["v"]], [tuple(t) for t in b["t"]], "tole")
    d = D["dos"]
    L.ajouter([(x, der, Z(z)) for x, z in d["v"]], [tuple(reversed(t)) for t in d["t"]], "bardage_vieux", finesse=0.45)
    cz = [[[x, Z(z)] for x, z in c] for c in D["contour"]]
    dz = [[[x, Z(z)] for x, z in c] for c in D["dedans"]]

    def mur(a, pts):   # la direction du bord dit où regarde le mur : vers le haut (le toit), vers le bas, ou sur le côté
        nz = -math.cos(a)  # le contour tourne dans le sens inverse des aiguilles : dehors est à droite
        if nz > 0.55: return "bardeaux"
        if nz < -0.6: return "planches_sombres"
        return "bardage_sel" if (int(pts[0][0] * 7) + k) % 3 == 0 else "bardage_vieux"
    for c in cz: paroi(L, c, dev, der, mur)
    for c in dz: paroi(L, c, dev, dev + RECUL, lambda a, p: "tole", retourne=True)

    # le néon, posé devant la face
    for c in D["neon"]:
        pts = [(x, dev + 0.015, Z(z)) for x, z in c]
        if leger: pts = pts[::2]
        pts.append(pts[0])
        Ne.ajouter(*N.tube(pts, 0.036, 4 if leger else 5, bouts=False), f"neon_{k}")
        for q in range(0, len(pts) - 1, 6):
            L.ajouter(*N.boite(0.05, 0.07, 0.02, bas=True), "fer", T(pts[q][0], dev + 0.045, pts[q][2]))
    # les ampoules sur la bordure ; une sur huit est grillée
    for q, (x, z) in enumerate(D["ampoules"]):
        if leger and q % 2: continue
        M = T(x, dev - 0.012, Z(z))
        morte = rng.random() < 0.12
        (L if morte else U).ajouter(*N.sphere(0.038, 5, 3), "verre_mort" if morte else "lumiere", M)

    # les fenêtres : on y habite. Des volets dépareillés, quelques balcons
    Mf = T(0, dev + RECUL, 0)
    places = sorted(D["fenetres"], key=lambda q: rng.random())
    prises, balcons = [], 0
    for x, z, dist in places:
        if len(prises) >= 8 or any(math.dist((x, z), q) < 0.66 for q in prises): continue
        prises.append((x, z))
        haute = dist > 0.12 and balcons < 2 and z > 1.3 and rng.random() < 0.6
        zf = Z(z) - 0.17
        if haute:
            balcons += 1
            P.fenetre(L, V, rng, Mf, x, zf - 0.02, 0.24, 0.42, "fenetre_haute", None, True)
            L.ajouter(*N.boite(0.56, 0.3, 0.035, bas=True), "planches_grises", T(x, dev + RECUL - 0.15, zf - 0.07))
            for s in (-1, 1):
                L.ajouter(*N.poutre((x + s * 0.2, dev + RECUL, zf - 0.27), (x + s * 0.2, dev + RECUL - 0.24, zf - 0.07), 0.03), "planches_sombres")
            yb = dev + RECUL - 0.29
            garde_corps(L, [(x - 0.27, dev + RECUL), (x - 0.27, yb), (x + 0.27, yb), (x + 0.27, dev + RECUL)], zf - 0.035, 0.17)
            if rng.random() < 0.7: P.passant(L, rng, x + 0.1, dev + RECUL - 0.16, -PI / 2, zf - 0.03)
            else:
                L.ajouter(*N.boite(0.16, 0.08, 0.07), "tuiles_rouges", T(x - 0.1, yb + 0.06, zf - 0.03)); L.ajouter(*N.sphere(0.075, 6, 4, 0.8), "feuillage", T(x - 0.1, yb + 0.06, zf + 0.06))
        else:
            P.fenetre(L, V, rng, Mf, x, zf, 0.23, 0.3, "fenetre", rng.choice([None, "peint_vert", "peint_bleu", "planches_grises"]) if dist > 0.02 else None, rng.random() < 0.8)
    # les réparations : des planches clouées de travers, des plaques de tôle
    from_ = [q for q in D["neon"][0]]
    for _ in range(7):
        x, z = rng.choice(from_)
        a = rng.uniform(-0.5, 0.5); lg = rng.uniform(0.3, 0.55)
        if any(math.dist((x, z), q) < 0.42 for q in prises): continue
        P.planche_mur(L, rng.choice(["planches_claires", "planches_grises", "bardage_sel"]), T(0, dev + RECUL, 0), x - math.cos(a) * lg / 2, Z(z) - math.sin(a) * lg / 2, x + math.cos(a) * lg / 2, Z(z) + math.sin(a) * lg / 2, 0.1, 0.022)

    # le ponton autour du pied, sur ses pilotis
    xa, xb, ya, yb = x0 - 0.45, x1 + 0.45, dev - 0.95, der + 0.75
    nb = max(3, int((xb - xa) / 0.24))
    for q in range(nb):
        if rng.random() < 0.05: continue  # une planche manque
        x = xa + (q + 0.5) * (xb - xa) / nb
        da, db = rng.uniform(-0.07, 0.04), rng.uniform(-0.04, 0.07)
        L.ajouter(*N.boite((xb - xa) / nb * 0.93, yb - ya + db - da, 0.045, bas=True), rng.choice(["pont", "planches_grises", "planches_grises", "bardage_sel"]), T(x, (ya + yb + da + db) / 2, ZPONT + rng.uniform(-0.008, 0.008)) @ Rz(rng.uniform(-0.012, 0.012)), tourne=True, finesse=0.8)
    for y in (ya + 0.15, -0.1, yb - 0.15):
        L.ajouter(*N.poutre((xa, y, ZPONT - 0.04), (xb, y, ZPONT - 0.04), 0.09), "planches_sombres")
        n = max(2, int((xb - xa) / 1.05))
        for q in range(n + 1):
            x = xa + 0.12 + (xb - xa - 0.24) * q / n + rng.uniform(-0.05, 0.05)
            pieu(L, x, y, ZPONT + (0.32 if y == ya + 0.15 and q % 2 == 0 else -0.05), rng.uniform(0.052, 0.07))
            if q < n and rng.random() < 0.55 and y != -0.1:
                xs = xa + 0.12 + (xb - xa - 0.24) * (q + 1) / n
                L.ajouter(*N.poutre((x, y, 0.05), (xs, y, ZPONT - 0.1), 0.045), "laisse_bois")
    # les étais qui tiennent la lettre par derrière
    for s in (0.22, 0.78):
        x = x0 + (x1 - x0) * s
        z = (sommet_en(D, x) or 2.0) * 0.62
        L.ajouter(*N.poutre((x, yb - 0.1, ZPONT), (x, der, Z(z)), 0.1), "planches_sombres")

    # les rochers : la lettre est prise dedans
    for q in range(6 if leger else 8):
        s = (q + 0.5) / 8
        x = xa + (xb - xa) * ((q * 0.37 + 0.1) % 1)
        dev_ = q % 2 == 0
        y = (ya - rng.uniform(0.05, 0.45)) if dev_ else (yb + rng.uniform(0.0, 0.5))
        r = rng.uniform(0.45, 0.95)
        rocher(L, rng, x, y, r, r * rng.uniform(0.6, 1.15), rng.uniform(1.0, 1.5), dessus=2 if rng.random() < 0.5 else None)
    for s in (-1, 1):
        rocher(L, rng, (xa if s < 0 else xb) + s * 0.1, rng.uniform(-0.6, 0.4), rng.uniform(0.7, 1.05), rng.uniform(0.5, 1.0), 1.1, dessus=3)
    for _ in range(3):  # les petits récifs, au large
        a = rng.uniform(PI * 1.1, PI * 1.9); d_ = rng.uniform(1.0, 1.7)
        rocher(L, rng, (xa + xb) / 2 + math.cos(a) * ((xb - xa) / 2 + 0.2), ya + math.sin(a) * d_, rng.uniform(0.18, 0.36), rng.uniform(0.16, 0.34))

    # la vie du ponton : tonneaux, caisses, casiers, bouées, cordages, une échelle, des lampadaires, du monde
    devant = lambda: (rng.uniform(xa + 0.2, xb - 0.2), rng.uniform(ya + 0.2, dev - 0.2))
    pris = []
    def libre(d_=0.3):
        for _ in range(30):
            q = devant()
            if all(math.dist(q, p_) > d_ for p_ in pris): pris.append(q); return q
        return None
    zp = ZPONT + 0.045
    for q in range(2):
        x = xa + 0.45 + (xb - xa - 0.9) * (0.12 + 0.76 * q); pris.append((x, ya + 0.16)); P.lampadaire(L, U, x, ya + 0.16, zp, 0.72)
    for _ in range(3):
        q = libre()
        if q: P.tonneau(L, T(q[0], q[1], zp), 0.095, 0.22)
    for _ in range(3):
        q = libre()
        if q:
            P.caisse(L, T(q[0], q[1], zp) @ Rz(rng.random() * 3), 0.2)
            if rng.random() < 0.5: P.caisse(L, T(q[0] + 0.02, q[1], zp + 0.2) @ Rz(rng.random() * 3), 0.15)
    for _ in range(3 if leger else 4):
        q = libre(0.24)
        if q: P.passant(L, rng, q[0], q[1], rng.uniform(-2.6, -0.5), zp)
    q = libre(0.4)
    if q:  # un tas de cordage, une bouée posée
        for r in (0.13, 0.10, 0.07):
            L.ajouter(*N.tube([(q[0] + math.cos(t) * r, q[1] + math.sin(t) * r, zp + 0.02 + (0.13 - r) * 0.5) for t in (i * PI / 5 for i in range(11))], 0.02, 4, bouts=False), "corde")
    for _ in range(2):  # des bouées et des flotteurs pendus au bord
        x = rng.uniform(xa + 0.3, xb - 0.3)
        L.ajouter(*N.tube([(x, ya, ZPONT), (x, ya - 0.05, ZPONT - 0.2)], 0.01, 3, bouts=False), "corde")
        L.ajouter(*N.sphere(rng.uniform(0.07, 0.1), 7, 5), rng.choice(["bouee", "liege"]), T(x, ya - 0.06, ZPONT - 0.28))
    x = rng.uniform(xa + 0.4, xb - 0.4)  # l'échelle vers l'eau
    for s in (-0.1, 0.1): L.ajouter(*N.poutre((x + s, ya - 0.03, -0.35), (x + s, ya - 0.03, ZPONT + 0.25), 0.03), "laisse_bois")
    for q in range(6): L.ajouter(*N.poutre((x - 0.1, ya - 0.03, -0.1 + q * 0.17), (x + 0.1, ya - 0.03, -0.1 + q * 0.17), 0.025), "planches_grises")
    # les algues qui pendent au bord et sous la lettre
    for _ in range(16 if leger else 26):
        x = rng.uniform(xa, xb); lg = rng.uniform(0.1, 0.32); la = rng.uniform(0.03, 0.07); y = ya - 0.015
        L.ajouter([(x - la, y, ZPONT), (x + la, y, ZPONT), (x + la * 0.3, y - 0.02, ZPONT - lg), (x - la * 0.4, y - 0.02, ZPONT - lg * 0.8)], [(0, 3, 2, 1), (0, 1, 2, 3)], "algue")
    # le liseré d'écume autour du rocher
    n = 40; cx, cy = (xa + xb) / 2, (ya + yb) / 2; ax, ay = (xb - xa) / 2 + 0.62, (yb - ya) / 2 + 0.72
    r_ = lambda t: 1 + 0.10 * math.sin(3 * t + k) + 0.06 * math.sin(7 * t + 2 * k)
    e = lambda t: ((abs(math.cos(t)) ** 0.62) * math.copysign(1, math.cos(t)), (abs(math.sin(t)) ** 0.62) * math.copysign(1, math.sin(t)))
    ded = [(cx + e(t)[0] * ax * r_(t), cy + e(t)[1] * ay * r_(t)) for t in (i * 2 * PI / n for i in range(n + 1))]
    deh = [(cx + e(t)[0] * (ax * r_(t) + 0.75), cy + e(t)[1] * (ay * r_(t) + 0.75)) for t in (i * 2 * PI / n for i in range(n + 1))]
    K.bande(lots["rivage"], ded, deh, boucle=True)

    dessus(D, k, rng, lots, leger)
    return lots


def dessus(D, k, rng, lots, leger):
    """Ce qu'il y a sur le toit de chaque lettre : chacune a son histoire."""
    L, U = lots["corps"], lots["lumieres"]
    x0, _, x1, _ = D["bornes"]
    haut = lambda x: (sommet_en(D, x) or 0) + Z0
    lg = x1 - x0
    def mat_drapeau(x, h, couleur):
        P.banniere(lots, x, 0.15, haut(x) - 0.05, h, couleur, larg=0.5, long=0.34)
    if k == 0:    # B : la vigie, un tonneau en haut d'un mât
        x = x0 + lg * 0.24; z = haut(x)
        L.ajouter(*N.cylindre(0.05, 0.035, 1.35, 7), "planches_sombres", T(x, 0.1, z - 0.1))
        L.ajouter(*N.cylindre(0.17, 0.21, 0.26, 9, haut=False), "planches", T(x, 0.1, z + 0.78)); L.ajouter(*N.cylindre(0.21, 0.17, 0.02, 9, bas=True), "fer", T(x, 0.1, z + 0.92))
        P.passant(L, rng, x, 0.1, -1.9, z + 0.82)
        for s in (-1, 1): corde_molle(L, (x, 0.1, z + 1.15), (x + s * 0.55, 0.1, haut(x + s * 0.45)), 0.02, 0.008, 3)
        lots["reperes"].append(((x0 + lg * 0.62, -0.25, haut(x0 + lg * 0.62)), {"anim": "chat", "chat": "nala"}))
    elif k == 1:  # A : une lanterne de port sur la pointe
        x = (x0 + x1) / 2; z = haut(x)
        L.ajouter(*N.cylindre(0.04, 0.03, 0.5, 6), "fer", T(x, 0, z - 0.05)); L.ajouter(*N.boite(0.2, 0.2, 0.03, bas=True), "fer", T(x, 0, z + 0.45))
        U.ajouter(*N.sphere(0.085, 7, 5, 1.2), "lumiere", T(x, 0, z + 0.58))
        for a in range(4): L.ajouter(*N.poutre((x + 0.09 * math.cos(a * PI / 2 + PI / 4), 0.09 * math.sin(a * PI / 2 + PI / 4), z + 0.47), (x + 0.09 * math.cos(a * PI / 2 + PI / 4), 0.09 * math.sin(a * PI / 2 + PI / 4), z + 0.7), 0.015), "fer")
        L.ajouter(*N.toit_pointe(0.1, 0.13, 4, 0.05), "tole_rouge", T(x, 0, z + 0.7))
    elif k == 2:  # R : une cabane de guingois sur le toit, sa cheminée
        x = x0 + lg * 0.36; z = haut(x) + 0.12
        M = T(x, 0.05, z) @ Ry(0.05)
        for sx in (-0.42, -0.05, 0.42):
            for sy in (-0.34, 0.34): L.ajouter(*N.poutre((x + sx, 0.05 + sy, haut(x + sx) - 0.1), (x + sx, 0.05 + sy, z + 0.05), 0.05), "planches_sombres")
        L.ajouter(*N.boite(1.12, 1.0, 0.04, bas=True), "planches_grises", M @ T(0, -0.06, -0.03))
        L.ajouter(*N.boite(0.95, 0.8, 0.62, haut=False), "planches_grises", M, tourne=True)
        L.ajouter(*N.toit_pignon(0.95, 0.8, 0.36, 0.12), "tole_rouge", M @ T(0, 0, 0.62)); L.ajouter(*N.pignons(0.95, 0.8, 0.36), "planches_grises", M @ T(0, 0, 0.62))
        P.fenetre(L, lots["vitres"], rng, M @ T(0, -0.4, 0), -0.2, 0.18, 0.24, 0.26, "fenetre", None, True)
        L.ajouter(*N.quad((0.12, -0.415, 0.0), (0.36, -0.415, 0.0), (0.36, -0.415, 0.46), (0.12, -0.415, 0.46)), "porte", M)
        P.cheminee(L, M, 0.28, 0.12, 0.72, 0.42, 0.14)
        lots["reperes"].append(((x + 0.28, 0.17, z + 1.32), {"anim": "fumees"}))
    elif k == 3:  # H : une passerelle et du linge entre les deux tours
        xa_, xb_ = x0 + lg * 0.2, x1 - lg * 0.2; za, zb = haut(xa_), haut(xb_)
        for x, z in ((xa_, za), (xb_, zb)): L.ajouter(*N.cylindre(0.035, 0.03, 0.8, 6), "planches_sombres", T(x, -0.1, z - 0.05))
        pts = corde_molle(L, (xa_, -0.1, za + 0.68), (xb_, -0.1, zb + 0.68), 0.16, 0.009, 12)
        for q, (x, y, z) in enumerate(pts[1:-1]):
            if q % 2 and rng.random() < 0.3: continue
            l_, h_ = rng.uniform(0.1, 0.16), rng.uniform(0.18, 0.3)
            L.ajouter([(x - l_ / 2, y, z), (x + l_ / 2, y, z), (x + l_ / 2, y + 0.03, z - h_), (x - l_ / 2, y + 0.02, z - h_)], [(0, 3, 2, 1), (0, 1, 2, 3)], rng.choice(["tissu_creme", "tissu_rouge", "toile_rose", "toile_ecrue", "tissu_bleu"]))
        garde_corps(L, [(x0 + lg * 0.06, -0.62), (x0 + lg * 0.34, -0.62)], za, 0.2); garde_corps(L, [(x1 - lg * 0.34, -0.62), (x1 - lg * 0.06, -0.62)], zb, 0.2)
        P.passant(L, rng, xb_ + 0.2, -0.35, -1.2, zb)
    elif k == 4:  # A : une girouette, un lierre qui grimpe
        x = (x0 + x1) / 2; z = haut(x)
        L.ajouter(*N.cylindre(0.025, 0.018, 0.75, 5), "fer", T(x, 0, z - 0.05)); L.ajouter(*N.poutre((x - 0.32, 0, z + 0.5), (x + 0.3, 0, z + 0.5), 0.05), "fer")
        L.ajouter([(x + 0.28, 0, z + 0.42), (x + 0.28, 0, z + 0.58), (x + 0.42, 0, z + 0.5)], [(0, 2, 1), (0, 1, 2)], "or"); L.ajouter(*N.sphere(0.04, 6, 4), "or", T(x, 0, z + 0.7))
        c = D["contour"][0]
        gauche = [q for q in c if q[0] < x - 0.2]
        for q in range(26 if not leger else 14):
            px, pz = rng.choice(gauche)
            if pz > 3.6: continue
            L.ajouter(*N.sphere(rng.uniform(0.07, 0.15), 6, 4, 0.8), rng.choice(["feuillage", "feuillage_sombre"]), T(px + rng.uniform(-0.05, 0.12), rng.uniform(-PROF / 2 - 0.02, 0.2), pz + Z0 + rng.uniform(-0.1, 0.1)), doux=True, finesse=0.6)
    else:         # W : le grand mât et le drapeau, une cloche
        x = x1 - lg * 0.14; mat_drapeau(x, 1.5, "rose")
        lots["reperes"].append(((x0 + lg * 0.2, -0.25, haut(x0 + lg * 0.2)), {"anim": "chat", "chat": "simba"}))
        xm = (x0 + x1) / 2; z = haut(xm)
        L.ajouter(*N.poutre((xm - 0.14, 0, z - 0.05), (xm - 0.14, 0, z + 0.36), 0.04), "planches_sombres"); L.ajouter(*N.poutre((xm + 0.14, 0, z - 0.05), (xm + 0.14, 0, z + 0.36), 0.04), "planches_sombres"); L.ajouter(*N.poutre((xm - 0.18, 0, z + 0.36), (xm + 0.18, 0, z + 0.36), 0.045), "planches_sombres")
        L.ajouter(*N.cylindre(0.085, 0.045, 0.14, 8), "cuivre", T(xm, 0, z + 0.18))


def pointe(D, sens):
    """L'x de la pointe du toit, du côté droit (1) ou gauche (-1)."""
    x0, _, x1, z1 = D["bornes"]
    c = [x0 + (x1 - x0) * k / 80 for k in range(1, 80)]
    c = [x for x in c if (sommet_en(D, x) or 0) > z1 - 0.3]
    return max(c) - 0.08 if sens > 0 else min(c) + 0.08


def pose(x):
    """Où se tient une lettre dans le mot : un arc de cercle ouvert vers la caméra."""
    return (x, -0.00867 * x * x, 0.0), -0.01733 * x


def mailles(leger=False):
    N.DETAIL = 0.7 if leger else 1.0
    D = donnees()["lettres"]
    lots = []
    for k, d in enumerate(D):
        rng = random.Random(41 + k * 17)
        lots.append((d, lettre(d, k, rng, leger)))
    N.DETAIL = 1.0
    # entre deux lettres : une passerelle qui plie, et une guirlande d'ampoules et de fanions
    liens = []
    for k in range(5):
        rng = random.Random(500 + k)
        L, U, F = N.Maille(f"lien{k}_corps"), N.Maille(f"lien{k}_lumieres"), N.Maille(f"lien{k}_fanions")
        A, B = D[k], D[k + 1]
        def monde(d, x, y, z):
            (px, py, _), a = pose(d["x"]); return (px + math.cos(a) * x - math.sin(a) * y, py + math.sin(a) * x + math.cos(a) * y, z)
        a, b = monde(A, A["bornes"][2] + 0.3, -1.35, ZPONT + 0.02), monde(B, B["bornes"][0] - 0.3, -1.35, ZPONT + 0.02)
        n = max(2, int(math.dist(a, b) / 0.17))
        ang = math.atan2(b[1] - a[1], b[0] - a[0])
        for q in range(n + 1):
            t = q / n
            if rng.random() < 0.06: continue
            L.ajouter(*N.boite(0.14, 0.62, 0.035, bas=True), rng.choice(["planches_grises", "bardage_sel", "pont"]), T(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, ZPONT + 0.03 - 0.10 * 4 * t * (1 - t)) @ Rz(ang + rng.uniform(-0.05, 0.05)), tourne=True)
        # la guirlande, d'un toit à l'autre
        xa, xb = pointe(A, 1), pointe(B, -1)
        pa, pb = monde(A, xa, -0.7, (sommet_en(A, xa) or 4) + Z0 - 0.02), monde(B, xb, -0.7, (sommet_en(B, xb) or 4) + Z0 - 0.02)
        pts = corde_molle(L, pa, pb, 0.32, 0.009, 12)
        for q, p_ in enumerate(pts[1:-1]):
            if q % 2 == 0: U.ajouter(*N.sphere(0.045, 6, 4), "lumiere", T(p_[0], p_[1], p_[2] - 0.05))
            else: F.ajouter([(p_[0] - 0.07, p_[1], p_[2]), (p_[0] + 0.07, p_[1], p_[2]), (p_[0], p_[1] + 0.01, p_[2] - 0.17)], [(0, 2, 1)], ["fanion_rose", "fanion_or", "fanion_turquoise", "fanion_violet", "fanion_creme"][(q + k) % 5])
        liens.append((L, U, F))
    return lots, liens


# ---------- dans Blender ----------
def cuire_nuit(objets, lampes, fichier, taille, echantillons=256, nom="lettres_nuit", echelle=6.0):
    """La nuit : noir complet, seules les lumières de l'enseigne éclairent. L'image garde la racine carrée de la lumière (sur
    « echelle ») : les coins sombres gardent leurs nuances."""
    import bpy
    sc = bpy.context.scene
    N.cycles(echantillons)
    garder = {c.name for o in objets for c in o.users_collection}
    avant = {c.name: c.hide_render for c in sc.collection.children}
    for c in sc.collection.children: c.hide_render = c.name not in garder
    autres = {o.name: o.hide_render for o in sc.collection.objects if o not in objets}
    for n in autres: sc.collection.objects[n].hide_render = True
    fond = sc.world.node_tree.nodes.get("Background"); f0 = fond.inputs[1].default_value; fond.inputs[1].default_value = 0.0
    img = bpy.data.images.get("n5_atlas_" + nom)
    if img is not None: bpy.data.images.remove(img)
    img = bpy.data.images.new("n5_atlas_" + nom, taille, taille, alpha=False, float_buffer=True)
    forces = {}
    for m in bpy.data.materials:
        b = m.node_tree and m.node_tree.nodes.get("Principled BSDF")
        if b is None: continue
        # seulement NOS néons (neon_0 à neon_5) : le fichier ouvert a ses propres matières « neon_… »
        k = int(m.name[5:]) if m.name[:5] == "neon_" and m.name[5:].isdigit() and int(m.name[5:]) < len(NEONS) else None
        f = 22.0 if k is not None else {"lumiere": 26.0, "vitre": 5.0}.get(m.name)
        if f is None: continue
        forces[m.name] = (b.inputs["Emission Strength"].default_value, tuple(b.inputs["Emission Color"].default_value), tuple(b.inputs["Base Color"].default_value))
        c = {"lumiere": (1.0, 0.55, 0.22), "vitre": (1.0, 0.52, 0.2)}.get(m.name) if k is None else tuple(v ** 2.2 for v in NEONS[k])
        b.inputs["Emission Color"].default_value = (*c, 1); b.inputs["Emission Strength"].default_value = f; b.inputs["Base Color"].default_value = (0.02, 0.02, 0.02, 1)
    for o in lampes: o.hide_render = False
    b = sc.render.bake
    b.use_pass_direct = b.use_pass_indirect = b.use_pass_diffuse = b.use_pass_emit = True; b.use_pass_glossy = b.use_pass_transmission = False
    b.margin = 2; b.target = "IMAGE_TEXTURES"; b.use_clear = False
    try:
        for x in sc.objects: x.select_set(False)
        for o in objets:
            o.data.uv_layers.active = o.data.uv_layers["atlas"]; o.hide_set(False); o.select_set(True)
            for m in o.data.materials:
                nt = m.node_tree; n = nt.nodes.get("n5_cible") or nt.nodes.new("ShaderNodeTexImage"); n.name = "n5_cible"; n.image = img
                for x in nt.nodes: x.select = False
                n.select = True; nt.nodes.active = n
        bpy.context.view_layer.objects.active = objets[0]
        bpy.ops.object.bake(type="COMBINED")
    finally:
        fond.inputs[1].default_value = f0
        for n, (f, c, bc) in forces.items():  # les matières partagées reprennent leurs réglages
            b_ = bpy.data.materials[n].node_tree.nodes["Principled BSDF"]
            b_.inputs["Emission Strength"].default_value = f; b_.inputs["Emission Color"].default_value = c; b_.inputs["Base Color"].default_value = bc
        for c in sc.collection.children: c.hide_render = avant.get(c.name, False)
        for n, h in autres.items():
            if n in sc.collection.objects: sc.collection.objects[n].hide_render = h
    px = np.empty(taille * taille * 4, np.float32); img.pixels.foreach_get(px)
    px = px.reshape(taille, taille, 4)
    stats = [float(np.percentile(px[:, :, :3], q)) for q in (50, 90, 99, 99.9)]
    lin = np.sqrt(np.clip(px[:, :, :3] / echelle, 0, 1))
    s = bpy.data.images.new("n5_sortie_nuit", taille, taille, alpha=False)
    s.colorspace_settings.name = "Non-Color"
    px[:, :, :3] = lin; px[:, :, 3] = 1
    s.pixels.foreach_set(px.ravel()); s.filepath_raw = fichier; s.file_format = "PNG"; s.save()
    bpy.data.images.remove(s)
    return stats


def construire(leger=False, taille=None, echantillons=64, cuire=True, rendus=True, exporter=True, nuit=True):
    import bpy
    nom = "monde-lettres" + ("-leger" if leger else "")
    coll_nom = nom.replace("-", "_")
    taille = taille or (2048 if leger else 3072)
    lots, liens = mailles(leger)
    infos = {}
    corps = [l["corps"] for _, l in lots] + [L for L, _, _ in liens]
    def poser():
        coll = N.collection(coll_nom)
        infos["finesse"] = [round(x, 2) for x in N.emballer(corps, taille)]
        cuits, lampes = [], []
        for k, (d, l) in enumerate(lots):
            o_, a = pose(d["x"])
            for n in ("corps", "vitres", "lumieres", "neon", "rivage"):
                if not l[n].f: continue
                ob = N.objet(l[n], coll, f"L{k}_{n}", origine=o_, extras={"role": "decor", "lettre": k})
                ob.rotation_euler = (0, math.radians(PENCHE[k]) if n != "rivage" else 0, a)
                if n == "corps": cuits.append(ob)
                elif n != "rivage": lampes.append(ob)
                if n == "rivage": ob.hide_render = True
            ca, sa = math.cos(a), math.sin(a); pe = math.radians(PENCHE[k])
            def monde(p):
                x, y, z = p; x, z = x * math.cos(pe) + z * math.sin(pe), -x * math.sin(pe) + z * math.cos(pe)
                return (o_[0] + ca * x - sa * y, o_[1] + sa * x + ca * y, z)
            for q, (B, p, e) in enumerate(l["bannieres"]):
                ob = N.objet(B, coll, f"L{k}_banniere{q}", lisse_angle=80, origine=monde(p), extras={**e, "lettre": k}); ob.rotation_euler = (0, 0, a)
            for q, (p, e) in enumerate(l["reperes"]): N.repere(coll, f"L{k}_repere{q}", monde(p), {**e, "lettre": k})
        for k, (L, U, F) in enumerate(liens):
            cuits.append(N.objet(L, coll, f"lien{k}_corps", extras={"role": "decor", "lien": k}))
            if U.f: lampes.append(N.objet(U, coll, f"lien{k}_lumieres", extras={"role": "decor", "lien": k}))
            if F.f: N.objet(F, coll, f"lien{k}_fanions", lisse_angle=80, extras={"role": "decor", "lien": k})
        return coll, cuits, lampes
    N.soleil_et_ciel()
    coll, cuits, lampes = poser()
    if cuire:   # une première cuisson rapide montre les faces que rien n'éclaire : on les retire
        N.cuire_ensemble(cuits, None, 1024, 12, nom="essai", remplacer=False)
        px = N.pixels_atlas("essai")
        infos["retirees"] = sum(M.garder([not c for c in N.cachees(M, px)]) for M in corps)
        coll, cuits, lampes = poser()
    infos["triangles"] = {"corps": sum(M.triangles() for M in corps), "lampes": sum(l[n].triangles() for _, l in lots for n in ("vitres", "lumieres", "neon"))}
    glb = os.path.join(N.dossier(), "glb")
    if rendus:
        infos["rendus"] = [N.rendre("lettres-jour", (-4, -30, 4.6), (0.5, 0, 3.2), 34, (2000, 900), 64, collections=[coll_nom])]
    if cuire:
        if nuit: infos["nuit"] = cuire_nuit(cuits, lampes, os.path.join(glb, nom + "-nuit.png"), taille, 256)
        for o in lampes: o.hide_render = True
        infos["jour"] = N.cuire_ensemble(cuits, os.path.join(glb, nom + ".png"), taille, echantillons, nom="lettres")
        for o in lampes: o.hide_render = False
    if exporter: infos["glb"] = N.exporter(coll_nom, nom + ".glb", couleurs=False)
    return infos
