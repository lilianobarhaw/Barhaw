# Une image de la salle des fruits : on additionne les calques de salle.py (chaque lampe à sa force et à sa couleur),
# on allume les signes, puis on pose le fruit (une image du tour de Blender, fond transparent) au-dessus du piédestal.
#   python3 compo.py <fruit> <sortie.jpg> [image du tour] [--essai]
import math, sys
import numpy as np
import cv2
from PIL import Image
from catalogue import FRUITS, RARETES
import salle as SA

L = 1080
CX, CY = 540.0, 392.0
ECH_FRUIT = 1300.0 / 1493.33  # les images du tour (840) → la taille du fruit dans la salle (même focale que salle.py)
AJUST = {                   # (décalage x, décalage y, échelle) pour que chaque fruit flotte au même endroit
    "feu": (0, -26, 0.94), "foudre": (0, -52, 0.93), "explosion": (-10, 4, 0.96), "caoutchouc": (0, -8, 1.12),
    "tenebres": (-6, -4, 1.07), "seisme": (0, -22, 1.0), "glace": (0, -10, 1.0), "magma": (0, -10, 1.0), "lumiere": (0, -10, 1.0),
    # lot 2
    "operation": (0, -8, 1.0), "sable": (0, -6, 1.12), "resurrection": (0, -6, 1.12), "fil": (-14, -6, 1.0), "eclosion": (0, -4, 1.15), "decoupage": (0, -8, 1.0),
    # lot 3
    "phenix": (0, -6, 1.06), "mochi": (0, -4, 1.04), "fumee": (0, -8, 1.0), "ombre": (63, -6, 1.05), "imitation": (0, -6, 1.04), "poids": (0, 0, 1.06),
    # lot 4
    "dragon": (0, -6, 1.0), "amour": (0, -4, 1.0), "fantome": (0, -34, 1.0), "leopard": (0, -4, 1.0), "bulles": (0, -6, 1.0), "glissant": (0, -6, 1.0),
    # lot 5
    "chant": (0, -4, 1.02), "repulsion": (0, -6, 1.05), "magnetisme": (0, -8, 1.0), "girafe": (0, 2, 1.0), "cire": (0, -2, 1.0), "glouton": (0, -6, 1.0),
    # les reliques des techniques (des objets plus petits que les fruits : on les approche)
    "observation": (0, -4, 1.12), "clima": (0, -4, 1.30), "cyborg": (0, -4, 1.12), "karate": (0, -4, 1.12), "okama": (0, -4, 1.32), "tir": (0, -4, 1.18),
    "armement": (0, -4, 1.12), "electro": (0, -4, 1.10), "jambe": (0, -4, 1.16), "rois": (0, -8, 1.30), "rumble": (0, -6, 1.25),
    "rokushiki": (0, -4, 1.10), "sabres": (0, -10, 1.06),
}


def lisse(a, b, x):
    t = np.clip((x - a) / (b - a), 0.0, 1.0)
    return t * t * (3 - 2 * t)


def charger(essai=False):
    z = np.load("calques/salle-essai.npz" if essai else "calques/salle.npz")
    return {k: z[k].astype(np.float32) if z[k].dtype == np.float16 else z[k] for k in z.files}


def tonemap(x):
    """Doux dans les hautes lumières (pas de blanc brûlé d'un coup)."""
    return np.where(x < 0.75, x, 0.75 + 0.25 * (1 - np.exp(-(x - 0.75) / 0.25)))


class Salle:
    def __init__(self, fruit, essai=False):
        self.C = charger(essai)
        self.F = FRUITS[fruit]
        self.fruit = fruit
        self.teinte = np.array(self.F["teinte"], np.float32)
        self.rar = np.array(RARETES[self.F["rarete"]]["rvb"], np.float32)
        self.rang = RARETES[self.F["rarete"]]["rang"]
        y, x = np.mgrid[0:L, 0:L].astype(np.float32)
        self.dx, self.dy = x - CX, y - CY
        self.r = np.hypot(self.dx, self.dy)
        self.vignette = ((1 - 0.70 * lisse(380, 800, np.hypot(x - L / 2, (y - L / 2 + 60) * 1.1))) * (1 - 0.35 * lisse(300, 0, y)))[..., None]
        rng = np.random.default_rng(11)
        self.phase = cv2.resize(rng.random((60, 60)).astype(np.float32), (L, L), interpolation=cv2.INTER_NEAREST)

    def grains(self, n=260, graine=4):
        """La poussière de la salle : des grains en 3D autour du fruit (x, y, z, taille, vitesse, phase)."""
        rng = np.random.default_rng(graine)
        G = np.stack([rng.uniform(-4.2, 4.2, n), rng.uniform(-4.5, 2.6, n), rng.uniform(-3.2, 4.0, n),
                      rng.uniform(0.6, 1.4, n), rng.uniform(0.04, 0.16, n), rng.uniform(0, 6.283, n)], 1)
        return G

    def poussiere(self, t, devant, eclat=1.0, vers=0.0):
        """Les grains au temps t : ceux de devant le fruit (y < 0) ou de derrière. vers > 0 : ils filent vers le fruit."""
        if not hasattr(self, "G"):
            self.G = self.grains()
            self.cam = SA.Camera(1)
        G = self.G
        x = G[:, 0] + 0.25 * np.sin(t * 0.4 + G[:, 5])
        y = G[:, 1] + 0.20 * np.cos(t * 0.33 + G[:, 5] * 1.7)
        z = (G[:, 2] + 3.2 + t * G[:, 4]) % 7.2 - 3.2
        P = np.stack([x, y, z], 1)
        if vers:
            P = P * (1 - vers * (0.35 + 0.6 * (G[:, 3] - 0.6) / 0.8))[:, None]
        e = self.cam.ecran(P)
        prof = np.linalg.norm(P - self.cam.pos, axis=1)
        d = np.linalg.norm(P, axis=1)
        prox = 1.0 / (1.0 + (d / 1.9) ** 2)
        # dans le rayon du ciel ?
        ax = SA.norm(SA.CIEL_VISE - SA.L_CIEL)
        ang = np.degrees(np.arccos(np.clip(np.sum(SA.norm(P - SA.L_CIEL) * ax, -1), -1, 1)))
        ciel = 1 - lisse(SA.CIEL_ANGLE[0], SA.CIEL_ANGLE[1] * 1.3, ang)
        cou = np.zeros((L, L), np.float32)
        cou_b = np.zeros((L, L), np.float32)
        tw = 0.6 + 0.4 * np.sin(t * 3.0 * G[:, 3] + G[:, 5] * 3)
        for k in range(len(G)):
            if (P[k, 1] < 0) != devant:
                continue
            px, py = e[k]
            if not (2 <= px < L - 2 and 2 <= py < L - 2):
                continue
            if self.C["prof"][int(py), int(px)] < prof[k] - 0.05:
                continue  # caché derrière le piédestal ou dans la pierre
            v = (0.15 + 1.6 * prox[k] + 0.9 * ciel[k]) * tw[k] * eclat
            r = 1.0 + 2.2 * (6.8 / prof[k]) ** 2 * (G[k, 3] - 0.5)
            flou = prof[k] < 5.2
            cv2.circle(cou_b if flou else cou, (int(px * 16), int(py * 16)), int(max(0.7, r) * 16 * (2.2 if flou else 1.0)), float(v * (0.35 if flou else 1.0)), -1, cv2.LINE_AA, 4)
        img = cv2.GaussianBlur(cou, (0, 0), 0.9) + 0.5 * cv2.GaussianBlur(cou, (0, 0), 4.0) + cv2.GaussianBlur(cou_b, (0, 0), 5.0)
        return img[..., None] * (self.teinte * 0.55 + 0.45)[None, None, :] * 0.55

    def fond(self, t=0.0, fruit=1.0, ciel=1.0, feux=1.0, signes=1.0, sceau=None, pied=None, onde=None, front=0.0, eclat=0.0, halo=True, flamme=None, souffle=None, anneau_lumiere=None):
        """La salle seule. fruit : la force de sa lumière ; signes : l'écriture de la stèle (0 → 1) ; sceau : le grand
        cercle gravé ; pied : le sceau du piédestal ; onde : le rayon (sur la stèle, autour du cercle) jusqu'où
        l'écriture s'est allumée ; front : l'éclat de la vague qui passe ; eclat : un flash de tout (le coup)."""
        C = self.C
        tein, rar = self.teinte, self.rar
        sceau = signes if sceau is None else sceau
        pied = signes if pied is None else pied
        if flamme is None:
            fl1 = 1 + 0.10 * math.sin(t * 7.3) + 0.06 * math.sin(t * 13.1 + 1.0) + 0.05 * math.sin(t * 23.7)
            fl2 = 1 + 0.09 * math.sin(t * 6.1 + 2.0) + 0.07 * math.sin(t * 15.3) + 0.04 * math.sin(t * 27.9 + 0.4)
        else:
            fl1, fl2 = flamme
        braise = np.array([1.0, 0.50, 0.20], np.float32)
        mat = C["quoi"]
        if not hasattr(self, "poids_f"):
            self.poids_f = np.where(mat == 4, 1.25, np.where(mat == 1, 0.80, 0.7)).astype(np.float32)[..., None]
        img = (C["c_fruit"] * self.poids_f * (tein * 0.85 + 0.15) * (2.0 * fruit)
               + C["c_ciel"] * np.array([0.75, 0.85, 1.0], np.float32) * (2.4 * ciel)
               + C["c_gauche"] * braise * (1.5 * feux * fl1)
               + C["c_droite"] * braise * (1.2 * feux * fl2)
               + C["c_face"] * np.array([0.55, 0.62, 0.8], np.float32) * 0.40
               + C["c_ambiant"] * np.array([0.5, 0.55, 0.75], np.float32) * 0.12)
        # l'écriture qui s'allume : de la couleur du fruit, plus forte près du grand cercle ; elle respire
        rr = C["rr"]
        vague = 1.0 if onde is None else lisse(onde + 0.5, onde - 0.3, rr)
        resp = 0.85 + 0.15 * np.sin((t * 2.1 if souffle is None else souffle) + self.phase * 6.28)
        if signes > 0:
            sig = C["em_signes"] * (vague * resp * signes)
            if front > 0 and onde is not None:
                sig = sig + C["em_signes"] * (np.exp(-((rr - onde) / 0.55) ** 2) * front)
            if anneau_lumiere is not None:
                ra, fa = anneau_lumiere
                sig = sig + C["em_signes"] * (np.exp(-((rr - ra) / 0.6) ** 2) * fa)
            glo = sig * (0.10 + 0.75 * np.exp(-np.maximum(rr - 2.6, 0) / 1.5))
            img = img + glo[..., None] * (tein * 0.85 + 0.15)[None, None, :] * 0.9
        if sceau > 0:
            sce = C["em_sceau"] * ((1.0 if onde is None else lisse(1.7, 2.3, onde)) * sceau)
            img = img + sce[..., None] * (rar * 0.15 + tein * 0.85)[None, None, :] * 0.85
        # le sceau du piédestal (couleur de la rareté), les frises
        img = img + C["em_pied"][..., None] * rar[None, None, :] * (0.95 * pied)
        img = img + C["em_frise"][..., None] * (tein * 0.7 + 0.3)[None, None, :] * (0.30 * pied)
        # la lumière dans l'air
        img = img + C["faisceau"][..., None] * np.array([0.60, 0.68, 0.80], np.float32) * (0.055 * ciel)
        img = img + C["lueur"][..., None] * tein[None, None, :] * (0.030 * fruit)
        if halo:
            clair = np.clip(img - 0.35, 0, None)
            img = img + 0.35 * cv2.GaussianBlur(clair, (0, 0), 6) + 0.25 * cv2.GaussianBlur(clair, (0, 0), 24)
        img = img + eclat
        return img * self.vignette


def poser_fruit(img, fr, fruit, i=0, bob=0.0, echelle=1.0, aura=1.0, rar=None, teinte=None):
    """Pose l'image du tour fr (RGBA float) au-dessus du piédestal ; renvoie l'image et l'alpha du fruit."""
    ax, ay, ae = AJUST.get(fruit, (0, 0, 1.0))
    k = 840 / fr.shape[0] * ECH_FRUIT * ae * echelle
    M = np.array([[k, 0, CX - k * fr.shape[1] / 2 + ax], [0, k, CY - k * fr.shape[0] / 2 + ay + bob]], np.float32)
    pre = np.dstack([fr[..., :3] * fr[..., 3:4], fr[..., 3]])
    pl = cv2.warpAffine(pre, M, (L, L), flags=cv2.INTER_LINEAR, borderMode=cv2.BORDER_CONSTANT, borderValue=0)
    a = pl[..., 3]
    if rar is not None and aura > 0:
        au = cv2.GaussianBlur(a, (0, 0), 18.0) * (1 - a * 0.7) + 0.5 * cv2.GaussianBlur(a, (0, 0), 55.0)
        img = img + au[..., None] * (rar * 0.5 + teinte * 0.5)[None, None, :] * (0.32 * aura)
    img = img * (1 - a[..., None]) + pl[..., :3]
    lum = pl[..., 0] * 0.2126 + pl[..., 1] * 0.7152 + pl[..., 2] * 0.0722
    clair = pl[..., :3] * lisse(0.6, 0.92, lum)[..., None]
    img = img + 0.30 * cv2.GaussianBlur(clair, (0, 0), 7.0) + 0.22 * cv2.GaussianBlur(clair, (0, 0), 28.0)
    return img, a


def placer(fr, fruit, bob=0.0, echelle=1.0, dx=0.0):
    """L'image du tour posée à sa place (prémultipliée, RGBA)."""
    ax, ay, ae = AJUST.get(fruit, (0, 0, 1.0))
    k = 840 / fr.shape[0] * ECH_FRUIT * ae * echelle
    M = np.array([[k, 0, CX - k * fr.shape[1] / 2 + ax + dx], [0, k, CY - k * fr.shape[0] / 2 + ay + bob]], np.float32)
    pre = np.dstack([fr[..., :3] * fr[..., 3:4], fr[..., 3]])
    return cv2.warpAffine(pre, M, (L, L), flags=cv2.INTER_LINEAR, borderMode=cv2.BORDER_CONSTANT, borderValue=0)


EXPO = {"mochi": (0.78, 1.25), "fumee": (0.86, 1.15), "cire": (0.8, 1.22), "repulsion": (0.82, 1.2), "amour": (0.82, 1.2), "dragon": (0.88, 1.12),
        "leopard": (0.84, 1.18), "glissant": (0.86, 1.15), "chant": (0.8, 1.22), "girafe": (0.84, 1.18),
        "fantome": (0.88, 1.12), "bulles": (0.9, 1.1), "loup": (0.84, 1.18), "papier": (0.85, 1.16)}   # (les fruits très clairs : un peu moins de lumière, un peu plus de contraste)


def image_tour(fruit, i):
    im = np.asarray(Image.open(f"images/{fruit}/{i % 96:03d}.png").convert("RGBA"), np.float32) / 255.0
    if fruit in EXPO:
        k, g = EXPO[fruit]
        im[..., :3] = k * im[..., :3] ** g
    return im


if __name__ == "__main__":
    fruit, sortie = sys.argv[1], sys.argv[2]
    i = int(sys.argv[3]) if len(sys.argv) > 3 and sys.argv[3].isdigit() else 0
    S = Salle(fruit, "--essai" in sys.argv)
    img = S.fond(t=1.0) + S.poussiere(1.0, devant=False)
    img, _ = poser_fruit(img, image_tour(fruit, i), fruit, i, rar=S.rar, teinte=S.teinte)
    img = img + S.poussiere(1.0, devant=True)
    out = np.clip(tonemap(img), 0, 1)
    Image.fromarray(np.round(out * 255).astype(np.uint8)).save(sortie, quality=92)
    print("ok", sortie)
