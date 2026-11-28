# La salle des fruits du démon : le fruit flotte au-dessus d'un piédestal de pierre ancienne ; derrière lui, une grande
# stèle couverte d'une écriture gravée (inventée : signes.py) dont les signes s'allument à la couleur du fruit.
# Rendu ici, sans Blender : un lancer de rayons en numpy, avec la MÊME direction de caméra que les rendus des fruits
# (de face, un peu au-dessus, un peu à droite), pour que le fruit tombe juste. Tout ce qui ne bouge pas est calculé une
# fois, en « calques » de lumière (une lampe = un calque) ; compo.py les additionne pour chaque image.
#   python3 salle.py [--essai]        → calques/salle.npz (1080 × 1080)
import math, os, sys, time
import numpy as np
import cv2
from signes import alphabet, tracer

PI = math.pi
L = 1080                       # le côté de l'image finale
S = 2                          # le suréchantillonnage (on calcule en 2160, puis on réduit)
FPX = 1300.0                   # la focale, en pixels de l'image finale
CX, CY = 540.0, 392.0          # où tombe le centre du fruit à l'écran
DIR = np.array([1.18, -7.0, 1.13])   # la direction des caméras des rendus Blender (fruits_v1.tour)
RECUL = 0.95

# ---- les mesures de la salle (en unités Blender : le fruit fait ~1,2 de rayon, son centre est à l'origine) ----
Z_HAUT = -1.90                 # le dessus du piédestal
R_HAUT = 1.60                  # son rayon
Z_SOL = -5.20                  # le sol
Y_STELE = 2.9                  # la face de la stèle
W_STELE = 5.6                  # sa demi-largeur
Z_STELE = 5.2                  # son sommet (cassé)
Y_FOND = 10.0                  # la roche du fond de la salle
RES = 170                      # pixels par unité, pour les textures de la stèle

# les lampes
L_FRUIT = np.array([0.0, 0.0, 0.0])
L_CIEL = np.array([0.4, -1.0, 18.0])           # la lumière qui tombe d'une ouverture dans la voûte
CIEL_VISE = np.array([0.0, 0.0, Z_HAUT])
CIEL_ANGLE = (3.4, 5.4)                         # le cône (plein, puis fondu), en degrés
L_GAUCHE = np.array([-6.4, -2.2, -2.4])         # les braseros, hors champ
L_DROITE = np.array([6.6, -1.2, -2.0])
R_FRUIT = 1.02                                  # la boule qui fait de l'ombre à la lumière du ciel


def lisse(a, b, x):
    t = np.clip((x - a) / (b - a), 0.0, 1.0)
    return t * t * (3 - 2 * t)


def norm(v):
    return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-9)


# ---------- la caméra ----------
class Camera:
    def __init__(self, s=1):
        self.s = s
        self.pos = DIR * RECUL
        f = -self.pos / np.linalg.norm(self.pos)
        r = np.cross(f, [0.0, 0.0, 1.0])
        r /= np.linalg.norm(r)
        self.f, self.r, self.u = f, r, np.cross(r, f)
        self.fpx, self.cx, self.cy, self.n = FPX * s, CX * s, CY * s, L * s

    def rayons(self, y0=0, y1=None):
        y1 = self.n if y1 is None else y1
        ys, xs = np.mgrid[y0:y1, 0:self.n].astype(np.float32)
        xs, ys = xs + 0.5, ys + 0.5
        d = self.f[None, None, :] * self.fpx + self.r[None, None, :] * (xs - self.cx)[..., None] - self.u[None, None, :] * (ys - self.cy)[..., None]
        return norm(d.reshape(-1, 3)).astype(np.float64)

    def ecran(self, P):
        v = np.atleast_2d(P) - self.pos
        z, x, y = v @ self.f, v @ self.r, v @ self.u
        return np.stack([self.cx + self.fpx * x / z, self.cy - self.fpx * y / z], -1) / self.s


# ---------- le bruit ----------
def bruit(h, w, s, rng):
    s = max(1, int(s))
    gh, gw = h // s + 3, w // s + 3
    g = rng.random((gh, gw)).astype(np.float32)
    return cv2.resize(g, (gw * s, gh * s), interpolation=cv2.INTER_CUBIC)[s:s + h, s:s + w]


def fbm(h, w, s0, octaves, rng, gain=0.5):
    out, amp, tot, s = np.zeros((h, w), np.float32), 1.0, 0.0, float(s0)
    for _ in range(octaves):
        out += amp * bruit(h, w, s, rng)
        tot += amp
        amp *= gain
        s /= 2.0
    return out / tot


def fissures(h, w, s, rng, finesse=0.012, densite=0.55):
    """Des fissures : là où un bruit passe par 0,5 (des lignes qui serpentent), seulement par endroits."""
    n = fbm(h, w, s, 4, rng, 0.55)
    ligne = 1 - lisse(0.0, finesse, np.abs(n - 0.5))
    ou = lisse(densite, densite + 0.12, fbm(h, w, s * 1.7, 2, rng))
    return ligne * ou


def relief_vers_normale(hm, pas):
    """La pente d'une carte de hauteur (en unités), par pixel de « pas » unités : (dh/dx, dh/dy) dans le sens des colonnes et des lignes."""
    gx = cv2.Sobel(hm, cv2.CV_32F, 1, 0, ksize=3) / (8 * pas)
    gy = cv2.Sobel(hm, cv2.CV_32F, 0, 1, ksize=3) / (8 * pas)
    return gx, gy


def remap_plat(m, u, v, bord=cv2.BORDER_REPLICATE):
    """cv2.remap sur une liste de points (u, v) de n'importe quelle longueur (par lignes de 2048)."""
    N = len(u)
    w = 2048
    h = (N + w - 1) // w
    uu = np.zeros(h * w, np.float32)
    vv = np.zeros(h * w, np.float32)
    uu[:N], vv[:N] = u, v
    r = cv2.remap(m, uu.reshape(h, w), vv.reshape(h, w), cv2.INTER_LINEAR, borderMode=bord)
    return r.reshape(h * w, *m.shape[2:])[:N]


# ---------- le piédestal : un profil tourné autour de l'axe z ----------
def _tore(zc, rc, ray, a0, a1, n=10):
    a = np.linspace(a0, a1, n)
    return [(zc + ray * math.sin(t), rc + ray * math.cos(t)) for t in a]


def profil():
    """Le contour du piédestal, de l'axe en bas à l'axe en haut : une liste (z, r). Les segments horizontaux sont des
    faces planes (dessus d'une marche si on rentre, dessous si on sort) ; les autres montent toujours."""
    P = [(Z_SOL, 0.0), (Z_SOL, 1.98), (-4.86, 1.98), (-4.80, 1.92), (-4.80, 1.70)]
    P += _tore(-4.65, 1.56, 0.15, -PI / 2, PI / 2, 12)[1:]             # le gros boudin du bas
    P += [(-4.50, 1.34), (-4.42, 1.34), (-4.42, 1.22)]                 # un filet
    P += [(-2.78, 1.10)]                                               # le fût, un peu plus fin en haut
    P += [(-2.78, 1.14)] + _tore(-2.71, 1.14, 0.07, -PI / 2, PI / 2, 8)[1:]   # l'astragale
    P += [(-2.64, 1.12)]
    P += [(-2.64 + 0.40 * (1 - math.cos(t)), 1.12 + 0.46 * math.sin(t)) for t in np.linspace(0.12, PI / 2, 10)]  # l'échine qui s'évase
    P += [(-2.24, 1.58), (-2.24, R_HAUT + 0.06), (-1.95, R_HAUT + 0.06), (Z_HAUT, R_HAUT), (Z_HAUT, 0.0)]  # le tailloir
    return P


def segments(P):
    segs = []
    for (z0, r0), (z1, r1) in zip(P[:-1], P[1:]):
        if abs(z1 - z0) < 1e-9 and abs(r1 - r0) < 1e-9:
            continue
        segs.append([z0, r0, z1, r1])
    segs = np.array(segs, float)
    # la pente lissée aux sommets entre deux segments montants presque alignés (sinon : arête vive)
    b = np.where(np.abs(segs[:, 2] - segs[:, 0]) > 1e-9, (segs[:, 3] - segs[:, 1]) / np.where(np.abs(segs[:, 2] - segs[:, 0]) > 1e-9, segs[:, 2] - segs[:, 0], 1), np.nan)
    b0, b1 = b.copy(), b.copy()
    for k in range(len(segs) - 1):
        if np.isnan(b[k]) or np.isnan(b[k + 1]):
            continue
        a1, a2 = math.atan(b[k]), math.atan(b[k + 1])
        if abs(a1 - a2) < math.radians(40):
            m = math.tan((a1 + a2) / 2)
            b1[k], b0[k + 1] = m, m
    return segs, b0, b1


def tour_inter(O, D, segs, b0, b1):
    """Les rayons (D, N×3, depuis le point O) contre le piédestal : t, la normale, (z, angle) du point touché."""
    N = len(D)
    tb = np.full(N, np.inf)
    nb = np.zeros((N, 3))
    Ox, Oy, Oz = O
    Dx, Dy, Dz = D[:, 0], D[:, 1], D[:, 2]
    for k, (z0, r0, z1, r1) in enumerate(segs):
        if abs(z1 - z0) < 1e-9:
            with np.errstate(divide="ignore", invalid="ignore"):
                t = (z0 - Oz) / Dz
            x, y = Ox + t * Dx, Oy + t * Dy
            rho2 = x * x + y * y
            ok = np.isfinite(t) & (t > 1e-6) & (t < tb) & (rho2 >= min(r0, r1) ** 2) & (rho2 <= max(r0, r1) ** 2)
            tb[ok] = t[ok]
            nb[ok] = (0.0, 0.0, 1.0 if r1 < r0 else -1.0)
            continue
        b = (r1 - r0) / (z1 - z0)
        a = r0 - b * z0
        g = a + b * Oz
        A = Dx * Dx + Dy * Dy - b * b * Dz * Dz
        B = 2 * (Ox * Dx + Oy * Dy) - 2 * b * Dz * g
        C = Ox * Ox + Oy * Oy - g * g
        disc = B * B - 4 * A * C
        sq = np.sqrt(np.maximum(disc, 0))
        with np.errstate(divide="ignore", invalid="ignore"):
            for t in ((-B - sq) / (2 * A), (-B + sq) / (2 * A)):
                z = Oz + t * Dz
                ok = (disc >= 0) & np.isfinite(t) & (t > 1e-6) & (t < tb) & (z >= z0 - 1e-9) & (z <= z1 + 1e-9) & (a + b * z >= 0)
                if not ok.any():
                    continue
                w = (z[ok] - z0) / (z1 - z0)
                bb = b0[k] + (b1[k] - b0[k]) * w
                x, y = Ox + t[ok] * Dx[ok], Oy + t[ok] * Dy[ok]
                rho = np.maximum(np.hypot(x, y), 1e-9)
                tb[ok] = t[ok]
                nb[ok] = norm(np.stack([x / rho, y / rho, -bb], -1))
    return tb, nb


# des cylindres simples pour les ombres que le piédestal porte (sur la stèle, le sol)
CYL_OMBRE = [(Z_SOL, -4.80, 1.98), (-4.80, -4.42, 1.64), (-4.42, -2.78, 1.17), (-2.78, -2.24, 1.36), (-2.24, Z_HAUT, R_HAUT + 0.05)]


def seg_coupe_cyl(P, Lp):
    """Le segment P → Lp (N×3, N×3 ou 3) touche-t-il le piédestal (en cylindres) ? (booléen par point)"""
    D = Lp - P
    hit = np.zeros(len(P), bool)
    for (z0, z1, r) in CYL_OMBRE:
        A = D[:, 0] ** 2 + D[:, 1] ** 2
        B = 2 * (P[:, 0] * D[:, 0] + P[:, 1] * D[:, 1])
        C = P[:, 0] ** 2 + P[:, 1] ** 2 - r * r
        disc = B * B - 4 * A * C
        sq = np.sqrt(np.maximum(disc, 0))
        with np.errstate(divide="ignore", invalid="ignore"):
            for t in ((-B - sq) / (2 * A), (-B + sq) / (2 * A)):
                z = P[:, 2] + t * D[:, 2]
                hit |= (disc >= 0) & (t > 1e-4) & (t < 0.9999) & (z >= z0) & (z <= z1)
            for zc in (z0, z1):
                t = (zc - P[:, 2]) / D[:, 2]
                x, y = P[:, 0] + t * D[:, 0], P[:, 1] + t * D[:, 1]
                hit |= np.isfinite(t) & (t > 1e-4) & (t < 0.9999) & (x * x + y * y <= r * r)
    return hit


def ombre_douce(P, centre, rayon, n=10, graine=3):
    """La part de lumière qui arrive en P d'une lampe ronde (centre, rayon), malgré le piédestal."""
    rng = np.random.default_rng(graine)
    v = np.zeros(len(P))
    for k in range(n):
        q = rng.normal(size=3)
        q = q / np.linalg.norm(q) * rayon * rng.random() ** (1 / 3)
        v += ~seg_coupe_cyl(P, centre + q)
    return v / n


def ombre_fruit(P, Lp):
    """L'ombre du fruit (une boule floue au centre) sous la lumière du ciel."""
    D = norm(Lp - P)
    C = -P
    proj = np.sum(C * D, -1)
    d = np.linalg.norm(C - proj[:, None] * D, axis=-1)
    return np.where(proj > 0, lisse(R_FRUIT * 0.62, R_FRUIT * 1.42, d), 1.0)


# ---------- les textures ----------
class Stele:
    """La face de la stèle, en texture : x de -W à W, z de Z_SOL à Z_STELE (+ marges)."""

    def __init__(self, cam, rng):
        t0 = time.time()
        self.x0, self.x1 = -W_STELE - 0.4, W_STELE + 0.4
        self.z0, self.z1 = Z_SOL - 0.3, Z_STELE + 0.6
        w, h = int((self.x1 - self.x0) * RES), int((self.z1 - self.z0) * RES)
        self.w, self.h = w, h
        X = self.x0 + (np.arange(w, dtype=np.float32) + 0.5) / RES
        Z = self.z1 - (np.arange(h, dtype=np.float32) + 0.5) / RES
        XX, ZZ = np.meshgrid(X, Z)
        # le contour : des bords écornés, un sommet cassé (en biais à droite)
        bord_g = -W_STELE + 0.16 * (fbm(h, 1, 40, 4, rng)[:, 0] - 0.5) + 0.05
        bord_d = W_STELE + 0.16 * (fbm(h, 1, 40, 4, rng)[:, 0] - 0.5) - 0.05
        haut = Z_STELE + 0.32 * (fbm(1, w, 60, 5, rng)[0] - 0.5) - np.clip((X - 1.6) * 0.42, 0, None) - 0.9 * lisse(-6, -3.2, -X) * 0
        dedans = (XX >= bord_g[:, None]) & (XX <= bord_d[:, None]) & (ZZ <= haut[None, :]) & (ZZ >= Z_SOL - 0.05)
        self.alpha = cv2.GaussianBlur(dedans.astype(np.float32), (0, 0), 1.0)
        dist_bord = cv2.distanceTransform(dedans.astype(np.uint8), cv2.DIST_L2, 5) / RES  # (en unités)
        # le relief de la pierre : de grandes ondulations, du grain, quelques fissures ; les bords arrondis et usés
        g = fbm(h, w, 260, 5, rng)
        grain = fbm(h, w, 6, 2, rng)
        hm = 0.030 * g + 0.0035 * grain
        fis = fissures(h, w, 340, rng, 0.010, 0.52)
        hm -= 0.018 * fis
        hm -= 0.05 * (1 - lisse(0.0, 0.22, dist_bord)) ** 2
        # l'écriture : des colonnes de signes, séparées par des traits gravés, autour d'un grand sceau rond derrière le fruit
        c = cam.ecran(np.zeros(3))[0]
        self.centre = self._sur_stele(cam, np.zeros(3))
        cxs, czs = self.centre
        M = np.zeros((h, w), np.uint8)
        A = alphabet()
        r_sceau = 2.55
        colw, pas = 0.30, 0.27
        k = 0
        x = -W_STELE + 0.42
        usure = fbm(h, w, 220, 3, rng)
        while x < W_STELE - 0.3:
            # le trait qui sépare les colonnes
            px = int((x - colw * 0.5 - 0.04 - self.x0) * RES)
            z = Z_STELE - 0.55
            while z > Z_SOL + 0.55:
                if math.hypot(x - cxs, z - czs) > r_sceau + 0.42:
                    s = A[int(rng.integers(len(A)))]
                    sz = 0.205 * (0.92 + 0.12 * rng.random())
                    u0, v0 = (x - sz / 2 - self.x0) * RES, (self.z1 - (z + sz / 2)) * RES
                    tracer(M, s, np.array([[sz * RES, 0, u0], [0, sz * RES, v0]], float), 0.023 * RES)
                    k += 1
                z -= pas * (0.94 + 0.12 * rng.random())
            x += colw + 0.06
        # les traits entre colonnes (sauf dans le sceau)
        T = np.zeros((h, w), np.uint8)
        x = -W_STELE + 0.42
        while x < W_STELE - 0.3:
            xl = x + colw / 2 + 0.03
            if xl < W_STELE - 0.3:
                u = int((xl - self.x0) * RES)
                cv2.line(T, (u, int((self.z1 - (Z_STELE - 0.3)) * RES)), (u, int((self.z1 - (Z_SOL + 0.35)) * RES)), 255, max(1, int(0.014 * RES)), cv2.LINE_AA)
            x += colw + 0.06
        rr = np.hypot(XX - cxs, ZZ - czs)
        T = (T.astype(np.float32) / 255) * lisse(r_sceau + 0.25, r_sceau + 0.4, rr)
        # le grand sceau : deux anneaux, une couronne de signes entre eux, douze dents, six points, un cercle intérieur
        S_ = np.zeros((h, w), np.uint8)
        def cercle(rayon, ep):
            cv2.circle(S_, (int(round((cxs - self.x0) * RES * 16)), int(round((self.z1 - czs) * RES * 16))), int(round(rayon * RES * 16)), 255, max(1, int(ep * RES)), cv2.LINE_AA, 4)
        cercle(r_sceau, 0.05)
        cercle(r_sceau - 0.12, 0.02)
        cercle(1.98, 0.035)
        cercle(1.90, 0.014)
        n_c = 34
        for i in range(n_c):
            a = i * 2 * PI / n_c + 0.06
            rm = (r_sceau - 0.12 + 1.98) / 2
            sz = 0.24
            s = A[(i * 7 + 3) % len(A)]
            ca, sa = math.cos(a), math.sin(a)
            # le signe, debout vers l'extérieur
            cxg, czg = cxs + rm * ca, czs + rm * sa
            rot = np.array([[math.cos(a - PI / 2), -math.sin(a - PI / 2)], [math.sin(a - PI / 2), math.cos(a - PI / 2)]])
            # du carré [0,1]² du signe vers les pixels : centré, tourné
            R2 = rot * sz * RES
            R2 = np.array([[R2[0, 0], -R2[0, 1]], [-R2[1, 0], R2[1, 1]]])  # (z vers le haut, lignes vers le bas)
            cpx = np.array([(cxg - self.x0) * RES, (self.z1 - czg) * RES])
            Mx = np.hstack([R2, (cpx - R2 @ np.array([0.5, 0.5]))[:, None]])
            tracer(S_, s, Mx, 0.032 * RES)
        for i in range(12):
            a = i * 2 * PI / 12 + PI / 12
            pts = []
            for (ra, da) in ((1.84, -0.022), (1.84, 0.022), (1.56, 0.0)):
                pts.append(((cxs + ra * math.cos(a + da) - self.x0) * RES, (self.z1 - (czs + ra * math.sin(a + da))) * RES))
            cv2.fillPoly(S_, [np.round(np.array(pts) * 16).astype(np.int32)], 255, cv2.LINE_AA, 4)
        for i in range(6):
            a = i * 2 * PI / 6
            px, pz = cxs + (r_sceau + 0.34) * math.cos(a), czs + (r_sceau + 0.34) * math.sin(a)
            cv2.circle(S_, (int(round((px - self.x0) * RES * 16)), int(round((self.z1 - pz) * RES * 16))), int(round(0.055 * RES * 16)), 255, -1, cv2.LINE_AA, 4)
        Mf = M.astype(np.float32) / 255
        Sf = S_.astype(np.float32) / 255
        # les signes usés par endroits (pas le sceau)
        Mf *= 0.45 + 0.55 * lisse(0.30, 0.55, usure)
        grave = np.clip(Mf + 0.8 * T + Sf, 0, 1) * dedans
        sillon = cv2.GaussianBlur(grave, (0, 0), 0.9)
        hm -= 0.028 * sillon
        self.hm = hm
        gx, gy = relief_vers_normale(cv2.GaussianBlur(hm, (0, 0), 0.6), 1.0 / RES)
        # (lignes = z qui descend) : dh/dz = -gy
        self.nx, self.nz = -gx, gy
        # la couleur : un basalte sombre et chaud, des taches, le fond des sillons plus sombre (poussière)
        tache = fbm(h, w, 120, 4, rng)
        base = np.array([0.112, 0.098, 0.092], np.float32)
        var = (0.72 + 0.55 * tache + 0.15 * (grain - 0.5))[..., None]
        alb = base[None, None, :] * var
        alb = alb * (1 - 0.45 * sillon[..., None]) * (1 - 0.35 * fis[..., None])
        self.alb = alb
        self.lisse_ = (1 - sillon) * (0.6 + 0.4 * lisse(0.4, 0.7, g))  # où la pierre est polie (reflets)
        self.em_signes = cv2.GaussianBlur(np.clip(Mf + 0.6 * T, 0, 1) * dedans, (0, 0), 0.7)
        self.em_sceau = cv2.GaussianBlur(Sf * dedans, (0, 0), 0.7)
        self.rr = rr
        self.ang = np.arctan2(ZZ - czs, XX - cxs)
        self.dist_bord = dist_bord
        print(f"stèle : {w}×{h}, {k} signes, {time.time() - t0:.1f} s")

    def _sur_stele(self, cam, P):
        d = P - cam.pos
        t = (Y_STELE - cam.pos[1]) / d[1]
        q = cam.pos + t * d
        return float(q[0]), float(q[2])

    def lire(self, X, Z):
        """Les cartes aux points (X, Z) de la face (tableaux plats)."""
        u = ((X - self.x0) * RES - 0.5).astype(np.float32)
        v = ((self.z1 - Z) * RES - 0.5).astype(np.float32)
        def lis(m):
            return remap_plat(m, u, v)
        return {k: lis(getattr(self, k)) for k in ("alpha", "nx", "nz", "alb", "lisse_", "em_signes", "em_sceau", "rr", "ang", "dist_bord")}


class Pied:
    """Les textures du piédestal : le fût (cannelures, une frise gravée), le dessus (le sceau), la pierre."""

    def __init__(self, rng):
        t0 = time.time()
        # le pourtour, déroulé : u = angle (de -π à π) sur W pixels ; v = z (du haut vers le bas)
        self.W, self.H = 2400, 700
        self.zt, self.zb = Z_HAUT + 0.02, Z_SOL - 0.02
        W, H = self.W, self.H
        Zs = self.zt - (np.arange(H) + 0.5) / H * (self.zt - self.zb)
        Th = -PI + (np.arange(W) + 0.5) / W * 2 * PI
        TT, ZZ = np.meshgrid(Th, Zs)
        hm = 0.010 * fbm(H, W, 90, 4, rng) + 0.002 * fbm(H, W, 4, 2, rng)
        fut = lisse(-4.40, -4.32, ZZ) * (1 - lisse(-2.88, -2.80, ZZ))
        # les cannelures (24), qui s'arrêtent à la frise
        frise = lisse(-3.86, -3.82, ZZ) * (1 - lisse(-3.40, -3.36, ZZ))
        can = 0.5 + 0.5 * np.cos(TT * 24)
        hm -= 0.040 * fut * (1 - frise) * lisse(0.25, 1.0, can) ** 1.5 * lisse(-4.36, -4.24, ZZ) * (1 - lisse(-2.96, -2.86, ZZ))
        # la frise : un bandeau en creux, une ligne de signes, deux filets
        hm -= 0.018 * frise
        G = np.zeros((H, W), np.uint8)
        A = alphabet()
        n = 34
        for i in range(n):
            s = A[(i * 11 + 5) % len(A)]
            sz_v = 0.30 / (self.zt - self.zb) * H
            sz_u = 0.30 / (2 * PI * 1.16) * W
            u0 = (i + 0.5) / n * W - sz_u / 2
            v0 = (self.zt - (-3.46)) / (self.zt - self.zb) * H
            tracer(G, s, np.array([[sz_u, 0, u0], [0, sz_v, v0]], float), 0.034 / (self.zt - self.zb) * H)
        Gf = G.astype(np.float32) / 255 * frise
        frise2 = lisse(-2.21, -2.19, ZZ) * (1 - lisse(-2.00, -1.98, ZZ))
        G2 = np.zeros((H, W), np.uint8)
        n2 = 40
        for i in range(n2):
            s2 = A[(i * 13 + 2) % len(A)]
            sz_v = 0.16 / (self.zt - self.zb) * H
            sz_u = 0.16 / (2 * PI * 1.66) * W
            tracer(G2, s2, np.array([[sz_u, 0, (i + 0.5) / n2 * W - sz_u / 2], [0, sz_v, (self.zt - (-2.02)) / (self.zt - self.zb) * H]], float), 0.013 / (self.zt - self.zb) * H)
        hm -= 0.008 * frise2
        Gf = np.maximum(Gf, G2.astype(np.float32) / 255 * frise2)
        hm -= 0.02 * cv2.GaussianBlur(Gf, (0, 0), 0.8)
        fis = fissures(H, W, 160, rng, 0.012, 0.6)
        hm -= 0.012 * fis
        self.hm = hm
        # pentes : u en radians → en unités il faut le rayon (on prend 1,45, assez juste sur le fût)
        gx, gy = relief_vers_normale(hm, 1.0)
        self.du = gx / (2 * PI * 1.18 / W)
        self.dz = -gy / ((self.zt - self.zb) / H)
        tache = fbm(H, W, 80, 4, rng)
        base = np.array([0.135, 0.120, 0.108], np.float32)
        self.alb = base[None, None, :] * (0.75 + 0.5 * tache)[..., None] * (1 - 0.4 * fis)[..., None] * (1 - 0.35 * cv2.GaussianBlur(Gf, (0, 0), 1.0))[..., None]
        self.em_frise = cv2.GaussianBlur(Gf, (0, 0), 0.7)
        # le dessus : le sceau du premier essai (deux anneaux, douze dents, six points) gravé dans la pierre
        self.R = 1000
        R = self.R
        T = np.zeros((R, R), np.uint8)
        k = R / (2 * 2.0)
        cc = R / 2

        def P(x, y):
            return (int(round((cc + x * k) * 16)), int(round((cc - y * k) * 16)))
        q = R_HAUT / 1.86
        for (rr, ep) in ((1.52, 0.045), (1.22, 0.02), (0.55, 0.016)):
            cv2.circle(T, P(0, 0), int(round(rr * q * k * 16)), 255, max(1, int(ep * k)), cv2.LINE_AA, 4)
        for i in range(12):
            a = i * 2 * PI / 12
            pts = [P(math.cos(a - 0.05) * 1.27 * q, math.sin(a - 0.05) * 1.27 * q), P(math.cos(a + 0.05) * 1.27 * q, math.sin(a + 0.05) * 1.27 * q), P(math.cos(a) * 1.46 * q, math.sin(a) * 1.46 * q)]
            cv2.fillPoly(T, [np.array(pts, np.int32)], 255, cv2.LINE_AA, 4)
        for i in range(6):
            a = (i + 0.5) * 2 * PI / 6
            cv2.circle(T, P(math.cos(a) * 1.71 * q, math.sin(a) * 1.71 * q), int(round(0.040 * k * 16)), 255, -1, cv2.LINE_AA, 4)
        Tf = T.astype(np.float32) / 255
        yy, xx = np.mgrid[0:R, 0:R].astype(np.float32)
        rho = np.hypot(xx - cc, yy - cc) / k
        fis_t = fissures(R, R, 140, rng, 0.010, 0.55)
        ht = 0.010 * fbm(R, R, 70, 5, rng) + 0.0025 * fbm(R, R, 4, 2, rng) - 0.022 * cv2.GaussianBlur(Tf, (0, 0), 1.0) - 0.010 * fis_t
        ht -= 0.03 * lisse(R_HAUT - 0.10, R_HAUT + 0.02, rho + 0.10 * (fbm(R, R, 30, 3, rng) - 0.5))   # le bord usé, écorné
        gx, gy = relief_vers_normale(ht, 1.0 / k)
        self.top_dx, self.top_dy = gx, -gy
        tache_t = fbm(R, R, 90, 4, rng)
        self.top_alb = base[None, None, :] * (0.62 + 0.75 * tache_t)[..., None] * (1 - 0.45 * cv2.GaussianBlur(Tf, (0, 0), 1.2))[..., None] * (1 - 0.4 * fis_t)[..., None]
        self.top_em = cv2.GaussianBlur(Tf, (0, 0), 0.8)
        self.top_k = k
        print(f"piédestal : {time.time() - t0:.1f} s")


# ---------- le calcul ----------
def calculer(essai=False):
    t0 = time.time()
    rng = np.random.default_rng(1729)
    s = 1 if essai else S
    cam = Camera(s)
    n = cam.n
    st = Stele(cam, rng)
    pi = Pied(rng)
    segs, b0, b1 = segments(profil())
    O = cam.pos
    # le cadre où le piédestal peut se trouver
    th = np.linspace(-PI, PI, 64)
    pts = np.concatenate([np.stack([2.05 * np.cos(th), 2.05 * np.sin(th), np.full_like(th, z)], -1) for z in (Z_SOL, Z_HAUT)])
    e = cam.ecran(pts) * s
    bx0, bx1 = int(max(0, e[:, 0].min() - 4)), int(min(n, e[:, 0].max() + 4))
    by0, by1 = int(max(0, e[:, 1].min() - 4)), int(min(n, e[:, 1].max() + 4))
    print("piédestal à l'écran :", (bx0 / s, bx1 / s, by0 / s, by1 / s))

    sortie = {k: np.zeros((n, n) + ((3,) if k in ("c_fruit", "c_ciel", "c_gauche", "c_droite", "c_face", "c_ambiant") else ()), np.float32) for k in
              ("c_fruit", "c_ciel", "c_gauche", "c_droite", "c_face", "c_ambiant", "em_signes", "em_sceau", "em_pied", "em_frise", "prof", "quoi", "rr", "ang", "ped")}
    bande = 270 * s // 2
    for y0 in range(0, n, bande):
        y1 = min(n, y0 + bande)
        D = cam.rayons(y0, y1)
        N = len(D)
        t = np.full(N, np.inf)
        quoi = np.zeros(N, np.int8)  # 1 stèle, 2 sol, 3 fond, 4 piédestal
        # la stèle
        with np.errstate(divide="ignore", invalid="ignore"):
            ts = (Y_STELE - O[1]) / D[:, 1]
        Ps = O + ts[:, None] * D
        lu = st.lire(Ps[:, 0], Ps[:, 2])
        ok = (ts > 0) & (lu["alpha"] > 0.5)
        t[ok], quoi[ok] = ts[ok], 1
        # le sol
        with np.errstate(divide="ignore", invalid="ignore"):
            tg = (Z_SOL - O[2]) / D[:, 2]
        ok = (tg > 0) & (tg < t)
        t[ok], quoi[ok] = tg[ok], 2
        # le fond
        with np.errstate(divide="ignore", invalid="ignore"):
            tf = (Y_FOND - O[1]) / D[:, 1]
        ok = (quoi == 0) & (tf > 0)
        t[ok], quoi[ok] = tf[ok], 3
        # le piédestal
        yy, xx = np.divmod(np.arange(N), n)
        yy = yy + y0
        dans = (xx >= bx0) & (xx < bx1) & (yy >= by0) & (yy < by1)
        Nn = np.zeros((N, 3))
        if dans.any():
            tp, npd = tour_inter(O, D[dans], segs, b0, b1)
            idx = np.where(dans)[0]
            ok = tp < t[idx]
            t[idx[ok]], quoi[idx[ok]] = tp[ok], 4
            Nn[idx[ok]] = npd[ok]
        P = O + np.where(np.isfinite(t), t, 50.0)[:, None] * D
        V = -D
        alb = np.zeros((N, 3), np.float32)
        lis = np.zeros(N, np.float32)       # la force des reflets
        ao = np.ones(N, np.float32)
        em = {k: np.zeros(N, np.float32) for k in ("em_signes", "em_sceau", "em_pied", "em_frise")}
        rr = np.zeros(N, np.float32)
        ang = np.zeros(N, np.float32)
        # --- stèle
        m = quoi == 1
        if m.any():
            Nn[m] = norm(np.stack([lu["nx"][m], -np.ones(m.sum()), lu["nz"][m]], -1))
            alb[m] = lu["alb"][m]
            lis[m] = 0.30 * lu["lisse_"][m]
            ao[m] = (1 - 0.55 * np.exp(-(P[m, 2] - Z_SOL) / 0.6)) * (0.55 + 0.45 * lisse(0.0, 0.5, lu["dist_bord"][m]))
            em["em_signes"][m] = lu["em_signes"][m]
            em["em_sceau"][m] = lu["em_sceau"][m]
            rr[m], ang[m] = lu["rr"][m], lu["ang"][m]
        # --- sol : de grandes dalles
        m = quoi == 2
        if m.any():
            X, Y = P[m, 0], P[m, 1]
            dx = np.abs(((X + 0.4) / 1.9) % 1 - 0.5) * 1.9
            row = np.floor((Y + 0.2) / 1.6)
            dy = np.abs(((Y + 0.2) / 1.6) % 1 - 0.5) * 1.6
            dx2 = np.abs(((X + 0.4 + 0.95 * (row % 2)) / 1.9) % 1 - 0.5) * 1.9
            joint = 1 - lisse(0.92, 0.95, np.maximum(dx2 / 0.95, dy / 0.8))
            Nn[m] = (0.0, 0.0, 1.0)
            v = 0.75 + 0.5 * np.sin(X * 3.1 + Y * 1.7) * 0.2 + 0.25 * np.sin(X * 0.7 - Y * 2.3)
            alb[m] = np.array([0.075, 0.066, 0.062])[None, :] * (v * joint)[:, None]
            lis[m] = 0.35 * joint
            rho = np.hypot(X, Y)
            ao[m] = (1 - 0.7 * np.exp(-np.maximum(rho - 1.98, 0) / 0.45)) * (1 - 0.5 * np.exp(-np.maximum(Y_STELE - Y, 0) / 0.5))
        # --- fond : la roche
        m = quoi == 3
        if m.any():
            Nn[m] = (0.0, -1.0, 0.0)
            alb[m] = np.array([0.05, 0.045, 0.045])
        # --- piédestal
        m = quoi == 4
        if m.any():
            Pm = P[m]
            z = Pm[:, 2]
            dessus = (z > Z_HAUT - 0.004) & (Nn[m][:, 2] > 0.99)
            theta = np.arctan2(Pm[:, 1], Pm[:, 0])
            u = ((theta + PI) / (2 * PI) * pi.W - 0.5).astype(np.float32)
            v = ((pi.zt - z) / (pi.zt - pi.zb) * pi.H - 0.5).astype(np.float32)
            def lis_p(mp):
                return remap_plat(mp, u, v, cv2.BORDER_WRAP)
            du, dz = lis_p(pi.du), lis_p(pi.dz)
            Tt = np.stack([-np.sin(theta), np.cos(theta), np.zeros_like(theta)], -1)
            nn = norm(Nn[m] - du[:, None] * Tt - dz[:, None] * np.array([0, 0, 1.0])[None, :] * (1 - np.abs(Nn[m][:, 2:3])))
            a = lis_p(pi.alb)
            ef = lis_p(pi.em_frise)
            # le dessus
            if dessus.any():
                k = pi.top_k
                tu = (pi.R / 2 + Pm[dessus, 0] * k - 0.5).astype(np.float32)
                tv = (pi.R / 2 - Pm[dessus, 1] * k - 0.5).astype(np.float32)
                def lis_t(mp):
                    return remap_plat(mp, tu, tv)
                nn[dessus] = norm(np.stack([-lis_t(pi.top_dx), -lis_t(pi.top_dy), np.ones(dessus.sum())], -1))
                a[dessus] = lis_t(pi.top_alb)
                et = np.zeros(m.sum(), np.float32)
                et[dessus] = lis_t(pi.top_em)
                em["em_pied"][m] = et
                ef[dessus] = 0
            Nn[m] = nn
            alb[m] = a
            em["em_frise"][m] = ef
            lis[m] = 0.16
            # l'ombre douce sous les moulures, et près du sol
            prof = np.interp(z, [Z_SOL, -4.80, -4.79, -4.50, -4.42, -3.0, -2.78, -2.64, -2.32, -2.24, -2.23, Z_HAUT],
                             [0.35, 0.75, 0.62, 0.8, 0.78, 0.95, 0.80, 0.70, 0.86, 0.58, 0.95, 1.0])
            ao[m] = prof
        # ---------- les lumières ----------
        Pq = P.copy()
        def diffus(Lpos, rayon, wrap=0.0, ombre=True, chute=None):
            l = Lpos - Pq
            d = np.linalg.norm(l, axis=-1)
            l = l / d[:, None]
            nd = np.sum(Nn * l, -1)
            dif = np.clip((nd + wrap) / (1 + wrap), 0, None)
            h = norm(l + V)
            sp = np.clip(np.sum(Nn * h, -1), 0, None) ** 22 * lis * 2.2 * (nd > 0)
            att = 1.0 / (1.0 + (d / chute) ** 2) if chute else 1.0
            vis = np.ones(N)
            if ombre:
                q = (quoi == 1) | (quoi == 2) | (quoi == 4)
                vis[q] = ombre_douce(P[q] + Nn[q] * 1e-3, Lpos, rayon, n=8)
            return (alb * dif[:, None] + sp[:, None] * 0.6) * (att * vis * ao)[:, None]
        c_fruit = diffus(L_FRUIT, 0.75, wrap=0.15, chute=2.1)
        # le ciel : un cône étroit, l'ombre du fruit dedans
        ax = norm(CIEL_VISE - L_CIEL)
        cosang = np.sum(norm(Pq - L_CIEL) * ax, -1)
        angle = np.degrees(np.arccos(np.clip(cosang, -1, 1)))
        cone = 1 - lisse(CIEL_ANGLE[0], CIEL_ANGLE[1], angle)
        c_ciel = diffus(L_CIEL, 0.6, chute=None) * (cone * ombre_fruit(Pq, L_CIEL))[:, None]
        c_gauche = diffus(L_GAUCHE, 0.5, chute=7.0)
        c_droite = diffus(L_DROITE, 0.5, chute=7.0)
        # le reflet doux de face (pour qu'on lise les formes dans le noir) et l'ambiance
        fdir = norm(O + np.array([0, 0, 2.0]) - Pq)
        c_face = alb * np.clip(np.sum(Nn * fdir, -1), 0, None)[:, None] * ao[:, None]
        c_amb = alb * (0.5 + 0.5 * Nn[:, 2:3]) * ao[:, None]
        for k, c in (("c_fruit", c_fruit), ("c_ciel", c_ciel), ("c_gauche", c_gauche), ("c_droite", c_droite), ("c_face", c_face), ("c_ambiant", c_amb)):
            sortie[k][y0:y1] = c.reshape(y1 - y0, n, 3)
        for k in em:
            sortie[k][y0:y1] = em[k].reshape(y1 - y0, n)
        sortie["prof"][y0:y1] = np.where(np.isfinite(t), t, 60).reshape(y1 - y0, n)
        sortie["quoi"][y0:y1] = quoi.reshape(y1 - y0, n)
        sortie["rr"][y0:y1] = rr.reshape(y1 - y0, n)
        sortie["ang"][y0:y1] = ang.reshape(y1 - y0, n)
        sortie["ped"][y0:y1] = (quoi == 4).reshape(y1 - y0, n)
        print(f"  lignes {y0}-{y1} : {time.time() - t0:.0f} s", flush=True)
    # le volume : la lumière du ciel dans la poussière, la lueur du fruit dans l'air (en quart de taille)
    q = 4 if not essai else 2
    camq = Camera(s / q) if False else None
    nq = n // q
    ys, xs = np.mgrid[0:nq, 0:nq].astype(np.float32)
    xs, ys = (xs + 0.5) * q, (ys + 0.5) * q
    Dq = norm((cam.f[None, None, :] * cam.fpx + cam.r[None, None, :] * (xs - cam.cx)[..., None] - cam.u[None, None, :] * (ys - cam.cy)[..., None]).reshape(-1, 3))
    tq = cv2.resize(sortie["prof"], (nq, nq), interpolation=cv2.INTER_AREA).reshape(-1)
    nb = 48
    faisceau = np.zeros(len(Dq))
    lueur = np.zeros(len(Dq))
    rngv = np.random.default_rng(5)
    ax = norm(CIEL_VISE - L_CIEL)
    for i in range(nb):
        tt = (i + rngv.random(len(Dq))) / nb * np.minimum(tq, 22.0)
        Q = O + tt[:, None] * Dq
        cosang = np.sum(norm(Q - L_CIEL) * ax, -1)
        angle = np.degrees(np.arccos(np.clip(cosang, -1, 1)))
        dens = (1 - lisse(CIEL_ANGLE[0] * 0.9, CIEL_ANGLE[1] * 1.1, angle)) * (Q[:, 2] > Z_SOL) * (Q[:, 2] < 14)
        dens *= ombre_fruit(Q, L_CIEL) * lisse(Z_SOL, Z_SOL + 2.5, Q[:, 2]) ** 0.5
        faisceau += dens * np.minimum(tq, 22.0) / nb
        d = np.linalg.norm(Q, axis=-1)
        lueur += np.minimum(tq, 22.0) / nb / (1 + (d / 1.5) ** 2) * (d > 1.0)
    sortie["faisceau"] = cv2.GaussianBlur(cv2.resize(faisceau.reshape(nq, nq).astype(np.float32), (n, n), interpolation=cv2.INTER_CUBIC), (0, 0), 2 * s)
    sortie["lueur"] = cv2.GaussianBlur(cv2.resize(lueur.reshape(nq, nq).astype(np.float32), (n, n), interpolation=cv2.INTER_CUBIC), (0, 0), 2 * s)
    # on réduit à 1080
    fin = {}
    for k, v in sortie.items():
        if k in ("quoi",):
            fin[k] = cv2.resize(v, (L, L), interpolation=cv2.INTER_NEAREST).astype(np.int8)
        else:
            fin[k] = cv2.resize(v, (L, L), interpolation=cv2.INTER_AREA).astype(np.float16)
    fin["centre_stele"] = np.array(st.centre)
    print(f"salle calculée en {time.time() - t0:.0f} s")
    return fin


if __name__ == "__main__":
    essai = "--essai" in sys.argv
    os.makedirs("calques", exist_ok=True)
    R = calculer(essai)
    np.savez_compressed("calques/salle-essai.npz" if essai else "calques/salle.npz", **R)
    print("ok")
