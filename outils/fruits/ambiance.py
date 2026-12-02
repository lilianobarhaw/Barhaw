# L'ambiance propre à chaque fruit dans la SALLE DES FRUITS (la boucle du site et la révélation) :
#   feu, magma : des braises qui montent du piédestal, l'air qui ondule de chaleur au-dessus du fruit ;
#   explosion   : des étincelles qui crépitent autour du fruit, quelques braises, un petit éclat de temps en temps ;
#   foudre      : des arcs électriques entre le sceau du piédestal et le fruit, le long du grand cercle gravé ; la salle
#                 s'éclaire à chaque arc ;
#   tenebres    : une fumée noire qui tourne autour du piédestal, des grains de lumière aspirés vers le fruit ;
#   seisme      : une onde de lumière passe sur les signes toutes les 4 s, la salle tremble, la poussière tombe ;
#   caoutchouc  : la pierre ondule comme une membrane, une onde part du fruit toutes les 2 s ;
#   lumiere     : des paillettes dorées qui scintillent ; glace : de la neige fine et une brume froide au pied.
# Tout est périodique sur DUREE (8 s) : dans la boucle, rien ne saute au raccord.
import math
import numpy as np
import cv2

L = 1080
DUREE = 8.0
FX, FY, FR = 540.0, 392.0, 232.0           # le fruit à l'écran (centre, rayon)
PX, PY, PA, PB = 540.0, 734.0, 288.0, 126.0  # le dessus du piédestal (ellipse)
ANNEAU = 352.0                               # le grand cercle gravé de la pierre, à l'écran
DEUX_PI = 2 * math.pi


def per(t, k, phi=0.0):
    """Un sinus qui fait k tours exacts sur la boucle."""
    return math.sin(DEUX_PI * k * t / DUREE + phi)


def lisse(a, b, x):
    t = np.clip((x - a) / (b - a), 0.0, 1.0)
    return t * t * (3 - 2 * t)


def zigzag2d(a, b, ecart, rng, niveaux=5):
    pts = [np.array(a, float), np.array(b, float)]
    e = ecart
    for _ in range(niveaux):
        nv = [pts[0]]
        for i in range(len(pts) - 1):
            m = (pts[i] + pts[i + 1]) / 2
            d = pts[i + 1] - pts[i]
            n = np.array([-d[1], d[0]]) / (np.hypot(*d) + 1e-9)
            nv += [m + n * rng.normal(0, e), pts[i + 1]]
        pts = nv
        e *= 0.55
    return np.array(pts)


# Les fruits des lots 2 et suivants : leur ambiance est une recette (les mêmes particules, à leurs couleurs).
AUTRES = {
    "operation": [("paillettes", (0.45, 0.95, 1.5))],
    "sable": [("neige", (1.2, 0.86, 0.42), 0.9), ("poussiere", (0.62, 0.48, 0.28))],
    "resurrection": [("braises", (0.30, 1.0, 0.55), (0.75, 1.0, 0.88), 0.75, 0.45), ("fumee", (0.05, 0.12, 0.09), 0.45)],
    "fil": [("fils", (1.35, 0.72, 1.0)), ("paillettes", (1.3, 0.62, 0.95))],
    "eclosion": [("petales", (1.0, 0.52, 0.92))],
    "decoupage": [("etincelles",), ("paillettes", (1.35, 0.72, 0.42))],
    "phenix": [("braises", (0.18, 0.66, 1.0), (1.0, 0.82, 0.38), 1.0, 0.8)],
    "mochi": [("neige", (1.0, 0.96, 0.92), 0.55)],
    "fumee": [("fumee", (0.34, 0.35, 0.40), 0.6), ("braises", (1.0, 0.30, 0.08), (1.0, 0.55, 0.20), 0.7, 0.25)],
    "ombre": [("fumee", (0.012, 0.006, 0.02), 1.0)],
    "imitation": [("paillettes", (1.05, 1.2, 1.4))],
    "poids": [("poussiere", (0.58, 0.52, 0.46))],
    # lot 4
    "dragon": [("neige", (0.50, 0.95, 1.15), 0.6), ("fumee", (0.50, 0.56, 0.62), 0.42)],
    "amour": [("petales", (1.0, 0.48, 0.68)), ("paillettes", (1.3, 0.60, 0.85))],
    "fantome": [("braises", (0.80, 0.74, 1.0), (1.0, 1.0, 1.0), 0.8, 0.5), ("fumee", (0.10, 0.08, 0.16), 0.38)],
    "leopard": [("poussiere", (0.72, 0.56, 0.30))],
    "bulles": [("bulles", (0.75, 1.0, 1.25))],
    "glissant": [("paillettes", (1.3, 0.80, 0.95))],
    # lot 5
    "chant": [("spirale",), ("paillettes", (1.3, 0.85, 0.60))],
    "repulsion": [("poussiere", (0.55, 0.66, 0.85))],
    "magnetisme": [("etincelles",), ("paillettes", (0.95, 0.80, 1.3))],
    "girafe": [("poussiere", (0.75, 0.62, 0.36))],
    "cire": [("braises", (1.0, 0.60, 0.20), (1.0, 0.86, 0.50), 0.6, 0.4)],
    "glouton": [("spirale",)],
    # lot 6
    "loup": [("neige", (0.85, 0.95, 1.2), 0.9), ("fumee", (0.30, 0.36, 0.46), 0.3)],
    "jouet": [("petales", (1.2, 0.55, 0.30)), ("paillettes", (1.3, 0.95, 0.40))],
    "serpent": [("fumee", (0.05, 0.14, 0.06), 0.6), ("paillettes", (0.6, 1.2, 0.5))],
    "lame": [("etincelles",), ("paillettes", (1.1, 1.2, 1.4))],
    "axolotl": [("bulles", (1.25, 0.85, 1.0))],
    "pinceau": [("fumee", (0.01, 0.01, 0.015), 0.5), ("paillettes", (1.3, 1.0, 0.45))],
    # lot 7
    "or": [("neige", (1.3, 1.0, 0.35), 0.8), ("paillettes", (1.4, 1.05, 0.4))],
    "vampire": [("fumee", (0.06, 0.0, 0.02), 0.7), ("braises", (1.0, 0.10, 0.15), (1.0, 0.30, 0.30), 0.6, 0.3)],
    "humain": [("braises", (1.0, 0.85, 0.5), (1.0, 1.0, 0.8), 0.5, 0.4), ("paillettes", (1.3, 1.05, 0.6))],
    "papier": [("petales", (1.2, 1.1, 0.9))],
    "couture": [("fils", (1.2, 1.2, 1.35)), ("paillettes", (1.1, 1.0, 1.3))],
    "bison": [("poussiere", (0.70, 0.55, 0.38)), ("fumee", (0.30, 0.26, 0.22), 0.3)],
    # lot 8
    "assemblage": [("etincelles",), ("fumee", (0.50, 0.50, 0.52), 0.35)],
    "nue": [("fumee", (0.02, 0.01, 0.04), 0.9), ("etincelles",)],
    "ame": [("braises", (0.30, 0.60, 1.0), (0.80, 0.95, 1.0), 0.7, 0.5), ("paillettes", (1.2, 1.0, 0.5))],
    "clone": [("bulles", (0.6, 1.2, 1.0))],
    "vision": [("paillettes", (1.3, 1.0, 0.5))],
    # les reliques des techniques
    "observation": [("paillettes", (1.1, 1.2, 1.4))],
    "armement": [("etincelles",), ("fumee", (0.05, 0.01, 0.01), 0.4)],
    "rois": [("etincelles",), ("fumee", (0.06, 0.0, 0.01), 0.7), ("braises", (1.0, 0.08, 0.10), (1.0, 0.35, 0.30), 0.6, 0.35)],
    "rokushiki": [("poussiere", (0.60, 0.62, 0.70))],
    "sabres": [("paillettes", (1.1, 1.2, 1.4)), ("poussiere", (0.55, 0.58, 0.66))],
    "jambe": [("braises", (1.0, 0.35, 0.08), (1.0, 0.60, 0.20), 0.9, 0.6), ("fumee", (0.20, 0.20, 0.20), 0.4)],
    "karate": [("bulles", (0.7, 1.0, 1.3))],
    "cyborg": [("fumee", (0.50, 0.50, 0.55), 0.4), ("etincelles",)],
    "rumble": [("paillettes", (1.3, 0.95, 0.4))],
    "electro": [("etincelles",), ("paillettes", (0.7, 1.0, 1.4))],
    "tir": [("paillettes", (0.7, 1.3, 0.6)), ("petales", (0.5, 1.1, 0.45))],
    "clima": [("neige", (0.8, 0.95, 1.2), 0.4), ("etincelles",)],
    "okama": [("petales", (1.2, 0.6, 0.85)), ("paillettes", (1.3, 0.8, 1.0))],
}


class Ambiance:
    def __init__(self, fruit, teinte):
        self.fruit = fruit
        self.teinte = np.array(teinte, np.float32)
        rng = np.random.default_rng(abs(hash(fruit)) % (2 ** 31))
        self.rng = rng
        y, x = np.mgrid[0:L, 0:L].astype(np.float32)
        self.x, self.y = x, y
        self.dxf, self.dyf = x - FX, y - FY
        self.rf = np.hypot(self.dxf, self.dyf)
        n = 170
        # des particules : phase, position de départ, montée, balancement…
        self.P = {
            "phi": rng.random(n), "x0": rng.normal(FX, 150, n), "y0": rng.uniform(PY - 40, PY + 60, n), "h": rng.uniform(380, 820, n),
            "a": rng.uniform(8, 38, n), "k": rng.integers(1, 4, n), "p2": rng.uniform(0, DEUX_PI, n), "s": rng.uniform(1.4, 3.8, n),
            "n": rng.integers(1, 3, n), "devant": rng.random(n) < 0.45, "teinte": rng.random(n),
        }
        # la chaleur : là où l'air ondule (au-dessus et autour du fruit)
        self.chaleur = (lisse(FR * 1.6, FR * 0.6, np.hypot(self.dxf * 0.8, (self.y - (FY - 120)) * 0.6))).astype(np.float32)
        # la foudre : les arcs de la boucle (quand, et lesquels)
        self.arcs = [(0.55, 0), (0.75, 1), (2.85, 2), (4.95, 0), (5.15, 3), (6.75, 1)]
        # la fumée des ténèbres : des volutes qui tournent autour du piédestal
        m = 16
        self.F = {"a": rng.uniform(0, DEUX_PI, m), "r": rng.uniform(250, 440, m), "s": rng.uniform(80, 160, m), "sens": rng.choice([-1, 1], m),
                  "y": rng.uniform(FY - 40, FY + 200, m), "o": rng.uniform(0.5, 0.85, m)}
        self.flou = {}

    # ---------- ce qui change la salle elle-même (passé à Salle.fond) ----------
    def reglages(self, t):
        f = self.fruit
        if f == "foudre":
            e = self.eclat_foudre(t)
            return {"fruit": 1.0 + 1.3 * e, "signes": 1.0 + 0.8 * e}
        if f == "tenebres":
            return {"feux": 0.72, "fruit": 0.9}
        if f == "seisme":
            u = (t % 4.0) / 2.6
            if u < 1:
                return {"anneau_lumiere": (2.0 + 9.0 * u, 1.6 * (1 - u) ** 1.5)}
        if f == "explosion":
            u = (t % 4.0 - 1.3) / 0.35
            if 0 <= u < 1:
                return {"fruit": 1.0 + 0.9 * (1 - u) ** 2}
        if f == "operation":   # le dôme : un cercle de lumière bleue s'ouvre sur la stèle à chaque tour
            u = (t % 4.0 - 0.3) / 2.2
            if 0 <= u < 1:
                return {"anneau_lumiere": (1.5 + 8.5 * u, 1.3 * (1 - u) ** 1.5)}
        if f == "poids":       # il retombe (3,4 s après le début de chaque tour) : une onde part du piédestal
            u = (t % 4.0 - 3.4) / 0.6
            if 0 <= u < 1:
                return {"anneau_lumiere": (2.0 + 9.0 * u, 1.5 * (1 - u) ** 1.5)}
        if f == "repulsion":   # l'onde qui pousse l'air (toutes les 2 s)
            u = (t % 2.0) / 1.2
            if u < 1:
                return {"anneau_lumiere": (1.5 + 8.5 * u, 1.1 * (1 - u) ** 1.5)}
        if f == "leopard":     # il bondit (2,1 s après le début de chaque tour) : des traces s'allument sur la stèle
            u = (t % 4.0 - 2.1) / 0.9
            if 0 <= u < 1:
                return {"anneau_lumiere": (1.5 + 7.0 * u, 1.3 * (1 - u) ** 1.5)}
        if f in ("ombre", "resurrection", "fantome"):
            return {"feux": 0.78, "fruit": 0.92}
        return {}

    def eclat_foudre(self, t):
        e = 0.0
        for (t0, _) in self.arcs:
            d = t - t0
            if 0 <= d < 0.22:
                e = max(e, (1.0 if d < 0.05 or 0.09 < d < 0.13 else 0.35) * (1 - d / 0.22))
        return e

    # ---------- l'air qui ondule (avant de poser le fruit) ----------
    def deformer(self, img, t):
        f = self.fruit
        if f in ("feu", "magma", "phenix", "cire"):
            a = 2.8 if f == "magma" else 1.2 if f == "cire" else 2.2
            dx = a * np.sin(self.y / 9.0 + DEUX_PI * 13 * t / DUREE) * self.chaleur
            dy = 1.4 * np.sin(self.x / 13.0 + DEUX_PI * 9 * t / DUREE) * self.chaleur
            return cv2.remap(img, self.x + dx, self.y + dy, cv2.INTER_LINEAR, borderMode=cv2.BORDER_REFLECT)
        if f == "caoutchouc":
            u = (t % 2.0) / 1.3
            if u >= 1:
                return img
            R = FR * 1.1 + 620 * u
            amp = 9.0 * (1 - u) ** 1.2
            onde = amp * np.sin((self.rf - R) / 14.0) * np.exp(-((self.rf - R) / 46.0) ** 2)
            k = onde / np.maximum(self.rf, 1)
            return cv2.remap(img, self.x + self.dxf * k, self.y + self.dyf * k, cv2.INTER_LINEAR, borderMode=cv2.BORDER_REFLECT)
        return img

    # ---------- les particules ----------
    def _braises(self, t, devant, coul_a, coul_b, force=1.0, part=1.0):
        P = self.P
        buf = np.zeros((L, L), np.float32)
        bufb = np.zeros((L, L), np.float32)
        n = int(len(P["phi"]) * part)
        for i in range(n):
            if bool(P["devant"][i]) != devant:
                continue
            age = (P["n"][i] * t / DUREE + P["phi"][i]) % 1.0
            x = P["x0"][i] + P["a"][i] * per(t, int(P["k"][i]), P["p2"][i]) + 40 * (P["teinte"][i] - 0.5) * age
            y = P["y0"][i] - P["h"][i] * age
            vy = -P["h"][i] * P["n"][i] / DUREE
            vx = P["a"][i] * DEUX_PI * int(P["k"][i]) / DUREE * math.cos(DEUX_PI * int(P["k"][i]) * t / DUREE + P["p2"][i])
            v = (math.sin(math.pi * age) ** 0.8) * (0.65 + 0.35 * math.sin(t * 23 + i * 3.1)) * force
            if v <= 0.02 or not (0 <= x < L and 0 <= y < L):
                continue
            x2, y2 = x - vx * 0.05, y - vy * 0.05   # (une petite traînée)
            cible = buf if P["teinte"][i] < 0.6 else bufb
            cv2.line(cible, (int(x * 16), int(y * 16)), (int(x2 * 16), int(y2 * 16)), float(v), max(1, int(round(P["s"][i]))), cv2.LINE_AA, 4)
        out = np.zeros((L, L, 3), np.float32)
        for b, c in ((buf, coul_a), (bufb, coul_b)):
            g = cv2.GaussianBlur(b, (0, 0), 0.8) * 2.2 + cv2.GaussianBlur(b, (0, 0), 5.0) * 2.0 + cv2.GaussianBlur(b, (0, 0), 16.0) * 1.2
            out += g[..., None] * np.array(c, np.float32)[None, None, :]
        return out

    def _etincelles(self, t, devant):
        """Des étoiles qui crépitent autour du fruit (2 ou 3 images chacune), au hasard mais pareil à chaque boucle."""
        buf = np.zeros((L, L), np.float32)
        f = int(round(t * 24))
        for j in range(5):
            s = (f // 2) * 7 + j * 131
            r = np.random.default_rng(s % 100000)
            if r.random() < 0.45:
                continue
            a = r.uniform(0, DEUX_PI)
            d = r.uniform(FR * 0.85, FR * 1.5)
            if (math.sin(a) > 0.2) != devant:
                continue
            x, y = FX + math.cos(a) * d, FY + math.sin(a) * d * 0.9
            l = r.uniform(7, 16)
            for b in range(4):
                ang = b * math.pi / 4 + r.uniform(0, 0.4)
                cv2.line(buf, (int((x - math.cos(ang) * l) * 16), int((y - math.sin(ang) * l) * 16)), (int((x + math.cos(ang) * l) * 16), int((y + math.sin(ang) * l) * 16)), 1.0 if b % 2 == 0 else 0.5, 1, cv2.LINE_AA, 4)
            cv2.circle(buf, (int(x * 16), int(y * 16)), 3 * 16, 1.4, -1, cv2.LINE_AA, 4)
        g = cv2.GaussianBlur(buf, (0, 0), 0.8) * 1.5 + cv2.GaussianBlur(buf, (0, 0), 7.0) * 1.8
        return g[..., None] * np.array([1.0, 0.75, 0.35], np.float32)[None, None, :]

    def _arcs(self, t):
        """Les arcs de la foudre : du sceau du piédestal au fruit, ou le long du grand cercle gravé."""
        buf = np.zeros((L, L), np.float32)
        halo = np.zeros((L, L), np.float32)
        for (t0, genre) in self.arcs:
            d = t - t0
            if not (0 <= d < 0.22):
                continue
            v = (1.0 if d < 0.05 or 0.09 < d < 0.13 else 0.3) * (1 - d / 0.22)
            r = np.random.default_rng(int(t0 * 1000) + genre)
            if genre in (0, 3):
                th = r.uniform(math.pi * 0.15, math.pi * 0.85) if genre == 0 else r.uniform(-0.6, 0.6) + math.pi * (0.5 if r.random() < 0.5 else 0.5)
                a = (PX + PA * 0.8 * math.cos(th + math.pi), PY + PB * 0.8 * math.sin(th + math.pi) - 6)
                b = (FX + FR * 0.6 * math.cos(math.pi / 2 + r.uniform(-0.7, 0.7)), FY + FR * 0.88)
                pts = zigzag2d(a, b, 26, r)
            else:
                a0 = r.uniform(0, DEUX_PI)
                arc = np.linspace(a0, a0 + r.uniform(0.6, 1.1) * (1 if genre == 1 else -1), 18)
                base = np.stack([FX + ANNEAU * np.cos(arc), FY + ANNEAU * np.sin(arc)], 1)
                pts = np.concatenate([zigzag2d(base[i], base[i + 1], 7, r, 2)[:-1] for i in range(len(base) - 1)] + [base[-1:]])
            q = np.round(pts * 16).astype(np.int32).reshape(-1, 1, 2)
            cv2.polylines(buf, [q], False, float(v), 3, cv2.LINE_AA, 4)
            cv2.polylines(halo, [q], False, float(v), 9, cv2.LINE_AA, 4)
            for e in (pts[0], pts[-1]):
                cv2.circle(halo, (int(e[0] * 16), int(e[1] * 16)), 14 * 16, float(v), -1, cv2.LINE_AA, 4)
        if not buf.any():
            return None
        out = cv2.GaussianBlur(buf, (0, 0), 0.7)[..., None] * np.array([1.4, 1.5, 1.6], np.float32)
        out += (cv2.GaussianBlur(halo, (0, 0), 6.0) * 1.4 + cv2.GaussianBlur(halo, (0, 0), 22.0) * 1.0)[..., None] * (self.teinte * 0.8 + 0.2)[None, None, :]
        return out

    def _fumee(self, img, t, devant, noir=(0.012, 0.006, 0.02), force=1.0):
        F = self.F
        a_tot = np.zeros((L, L), np.float32)
        for i in range(len(F["a"])):
            ang = F["a"][i] + F["sens"][i] * DEUX_PI * t / DUREE
            x = FX + F["r"][i] * math.cos(ang)
            y = F["y"][i] + F["r"][i] * 0.5 * math.sin(ang)
            if (math.sin(ang) < 0) != (not devant):
                continue
            cv2.circle(a_tot, (int(x * 4), int(y * 4)), int(F["s"][i] * 4 * (0.85 + 0.15 * per(t, 2, i))), float(F["o"][i]), -1, cv2.LINE_AA, 2)
        a_tot = np.clip(cv2.GaussianBlur(a_tot, (0, 0), 26.0) * 1.2, 0, 0.88) * force
        noir = np.array(noir, np.float32)
        bord = np.clip(cv2.GaussianBlur(a_tot, (0, 0), 8.0) - cv2.GaussianBlur(a_tot, (0, 0), 30.0), 0, None)
        img = img * (1 - a_tot[..., None]) + noir[None, None, :] * a_tot[..., None]
        return img + (bord * 1.6)[..., None] * (self.teinte * 0.9 + 0.1)[None, None, :]

    def _spirale(self, t):
        buf = np.zeros((L, L), np.float32)
        r = self.rng
        for i in range(48):
            age = (2 * t / DUREE + i / 48.0) % 1.0
            a0 = (i * 2.399) % DEUX_PI
            rr = (FR * 2.1) * (1 - age) ** 1.3 + FR * 0.45
            ang = a0 + age * 5.5
            x, y = FX + rr * math.cos(ang), FY + rr * math.sin(ang) * 0.85
            v = min(1.0, age * 5) * (1 - age) ** 0.8
            cv2.circle(buf, (int(x * 16), int(y * 16)), int(2.2 * 16), float(v), -1, cv2.LINE_AA, 4)
        g = cv2.GaussianBlur(buf, (0, 0), 0.9) * 1.2 + cv2.GaussianBlur(buf, (0, 0), 6.0) * 1.2
        return g[..., None] * (self.teinte * 0.8 + 0.3)[None, None, :]

    def _poussiere_tombe(self, t, coul=(0.55, 0.5, 0.45)):
        buf = np.zeros((L, L), np.float32)
        for i in range(70):
            age = (t / DUREE * (1 + i % 2) + i * 0.6180339) % 1.0
            x = (i * 137.5) % L + 20 * per(t, 1 + i % 3, i)
            y = -20 + 1120 * age
            v = 0.35 + 0.25 * math.sin(i * 1.7)
            cv2.circle(buf, (int(x * 16), int(y * 16)), int((1.0 + (i % 3) * 0.5) * 16), float(v), -1, cv2.LINE_AA, 4)
        g = cv2.GaussianBlur(buf, (0, 0), 0.7)
        return g[..., None] * np.array(coul, np.float32)[None, None, :]

    def _neige(self, t, devant, coul=(0.85, 0.95, 1.1)):
        buf = np.zeros((L, L), np.float32)
        for i in range(90):
            if (i % 2 == 0) != devant:
                continue
            age = (t / DUREE + i * 0.6180339) % 1.0
            x = (i * 97.3) % L + 30 * per(t, 1 + i % 3, i)
            y = -20 + 1120 * age
            s = 1.2 + (i % 4) * 0.7 * (1.6 if devant else 1.0)
            cv2.circle(buf, (int(x * 16), int(y * 16)), int(s * 16), 0.8, -1, cv2.LINE_AA, 4)
        g = cv2.GaussianBlur(buf, (0, 0), 1.0 if not devant else 1.8)
        return g[..., None] * np.array(coul, np.float32)[None, None, :]

    def _paillettes(self, t, devant, coul=(1.2, 1.0, 0.55)):
        buf = np.zeros((L, L), np.float32)
        for i in range(70):
            if (i % 2 == 0) != devant:
                continue
            a = (i * 2.399) % DEUX_PI
            d = FR * (1.0 + 0.9 * ((i * 0.618) % 1))
            x = FX + d * math.cos(a + DEUX_PI * t / DUREE * (1 if i % 3 else -1))
            y = FY + d * 0.8 * math.sin(a + DEUX_PI * t / DUREE * (1 if i % 3 else -1)) - 40 * per(t, 1, i)
            v = max(0.0, per(t, 3 + i % 4, i * 1.3)) ** 3
            cv2.circle(buf, (int(x * 16), int(y * 16)), int(1.8 * 16), float(v), -1, cv2.LINE_AA, 4)
        g = cv2.GaussianBlur(buf, (0, 0), 0.8) * 1.5 + cv2.GaussianBlur(buf, (0, 0), 6.0) * 1.6
        return g[..., None] * np.array(coul, np.float32)[None, None, :]

    def _petales(self, t, devant, coul=(1.0, 0.55, 0.95)):
        """Des pétales qui tombent en tournant sur eux-mêmes (de petites ellipses qui se montrent de face, puis de côté)."""
        buf = np.zeros((L, L), np.float32)
        for i in range(44):
            if (i % 2 == 0) != devant:
                continue
            age = (t / DUREE * (1 + i % 2) + i * 0.6180339) % 1.0
            x = (i * 131.7) % L + 46 * per(t, 1 + i % 3, i)
            y = -30 + 1140 * age
            a = 7.0 + (i % 4) * 2.2 * (1.5 if devant else 1.0)
            b = max(1.0, a * abs(per(t, 2 + i % 3, i * 2.1)) * 0.62)
            cv2.ellipse(buf, (int(x * 16), int(y * 16)), (int(a * 16), int(b * 16)), (i * 37 + 180 * t / DUREE * (2 + i % 3)) % 360, 0, 360, 0.75, -1, cv2.LINE_AA, 4)
        g = cv2.GaussianBlur(buf, (0, 0), 0.9 if not devant else 1.7)
        return g[..., None] * np.array(coul, np.float32)[None, None, :]

    def _bulles(self, t, devant, coul=(0.75, 1.0, 1.25)):
        """Des bulles de savon qui montent en se balançant (un cercle fin, un petit reflet), et éclatent en haut."""
        buf = np.zeros((L, L), np.float32)
        teinte = np.zeros((L, L, 3), np.float32)
        palette = [(1.0, 0.55, 0.85), (0.55, 1.0, 0.80), (0.60, 0.80, 1.25), (1.15, 0.95, 0.55)]
        for i in range(34):
            if (i % 2 == 0) != devant:
                continue
            age = (t / DUREE * (1 + i % 2) + i * 0.6180339) % 1.0
            x = (i * 151.3) % L + 34 * per(t, 1 + i % 3, i)
            y = L + 30 - 1100 * age
            r = (7.0 + (i % 5) * 4.0) * (1.4 if devant else 1.0)
            v = min(1.0, age * 6) * (1.0 if age < 0.9 else max(0.0, (1 - age) / 0.1))
            un = np.zeros((L, L), np.float32)
            cv2.circle(un, (int(x * 16), int(y * 16)), int(r * 16), float(0.8 * v), 2, cv2.LINE_AA, 4)
            cv2.circle(un, (int((x - r * 0.38) * 16), int((y - r * 0.38) * 16)), int(max(1.2, r * 0.16) * 16), float(1.0 * v), -1, cv2.LINE_AA, 4)
            buf += un
            teinte += un[..., None] * np.array(palette[i % 4], np.float32)[None, None, :]
        g = cv2.GaussianBlur(teinte, (0, 0), 0.8 if not devant else 1.3)
        halo = cv2.GaussianBlur(buf, (0, 0), 6.0) * 0.5
        return (g + halo[..., None]) * np.array(coul, np.float32)[None, None, :]

    def _fils(self, t, coul=(1.3, 0.75, 1.0)):
        """Des fils tendus à travers la salle, qu'on ne voit que quand un reflet glisse dessus."""
        buf = np.zeros((L, L), np.float32)
        eclat = np.zeros((L, L), np.float32)
        for i in range(9):
            a = (i * 2.399 + 0.4) % math.pi
            d = FR * (0.25 + 0.5 * ((i * 0.618) % 1)) * (1 if i % 2 else -1)
            cx, cy = FX - math.sin(a) * d, FY + math.cos(a) * d + 40
            p0 = (cx - math.cos(a) * 900, cy - math.sin(a) * 900)
            p1 = (cx + math.cos(a) * 900, cy + math.sin(a) * 900)
            cv2.line(buf, (int(p0[0] * 16), int(p0[1] * 16)), (int(p1[0] * 16), int(p1[1] * 16)), 0.10 + 0.05 * per(t, 2, i), 1, cv2.LINE_AA, 4)
            k = ((1 + i % 2) * t / DUREE + i * 0.37) % 1.0   # le reflet court le long du fil
            gx, gy = p0[0] + (p1[0] - p0[0]) * k, p0[1] + (p1[1] - p0[1]) * k
            q0 = (gx - math.cos(a) * 46, gy - math.sin(a) * 46)
            q1 = (gx + math.cos(a) * 46, gy + math.sin(a) * 46)
            cv2.line(eclat, (int(q0[0] * 16), int(q0[1] * 16)), (int(q1[0] * 16), int(q1[1] * 16)), 1.0, 2, cv2.LINE_AA, 4)
        g = cv2.GaussianBlur(buf, (0, 0), 0.6) + cv2.GaussianBlur(eclat, (0, 0), 1.2) * 1.2 + cv2.GaussianBlur(eclat, (0, 0), 7.0) * 0.9
        return g[..., None] * np.array(coul, np.float32)[None, None, :]

    def _jouer(self, op, img, t, devant):
        """Une ligne de la recette d'un fruit (AUTRES) : une des particules ci-dessus, à ses couleurs."""
        g = op[0]
        if g == "braises":
            return img + self._braises(t, devant, op[1], op[2], force=op[3], part=op[4])
        if g == "neige":
            return img + self._neige(t, devant, op[1]) * op[2]
        if g == "paillettes":
            return img + self._paillettes(t, devant, op[1])
        if g == "petales":
            return img + self._petales(t, devant, op[1])
        if g == "bulles":
            return img + self._bulles(t, devant, op[1])
        if g == "etincelles":
            return img + self._etincelles(t, devant)
        if g == "fumee":
            return self._fumee(img, t, devant, op[1], op[2])
        if not devant:
            if g == "poussiere":
                return img + self._poussiere_tombe(t, op[1])
            if g == "fils":
                return img + self._fils(t, op[1])
            if g == "spirale":
                return img + self._spirale(t)
        return img

    # ---------- derrière le fruit, devant le fruit ----------
    def derriere(self, img, t):
        f = self.fruit
        if f == "feu":
            img = img + self._braises(t, False, (1.0, 0.45, 0.10), (1.0, 0.8, 0.35))
        elif f == "magma":
            img = img + self._braises(t, False, (1.0, 0.32, 0.05), (1.0, 0.55, 0.12), force=1.2)
        elif f == "explosion":
            img = img + self._braises(t, False, (1.0, 0.5, 0.12), (1.0, 0.85, 0.4), force=0.8, part=0.6) + self._etincelles(t, False)
        elif f == "foudre":
            a = self._arcs(t)
            if a is not None:
                img = img + a
        elif f == "tenebres":
            img = self._fumee(img, t, False) + self._spirale(t)
        elif f == "seisme":
            img = img + self._poussiere_tombe(t)
        elif f == "glace":
            img = img + self._neige(t, False)
        elif f == "lumiere":
            img = img + self._paillettes(t, False)
        for op in AUTRES.get(f, ()):
            img = self._jouer(op, img, t, False)
        return img

    def devant(self, img, t):
        f = self.fruit
        if f == "feu":
            img = img + self._braises(t, True, (1.0, 0.45, 0.10), (1.0, 0.8, 0.35))
        elif f == "magma":
            img = img + self._braises(t, True, (1.0, 0.32, 0.05), (1.0, 0.55, 0.12), force=1.2)
        elif f == "explosion":
            img = img + self._braises(t, True, (1.0, 0.5, 0.12), (1.0, 0.85, 0.4), force=0.8, part=0.6) + self._etincelles(t, True)
        elif f == "tenebres":
            img = self._fumee(img, t, True)
        elif f == "glace":
            img = img + self._neige(t, True)
        elif f == "lumiere":
            img = img + self._paillettes(t, True)
        for op in AUTRES.get(f, ()):
            img = self._jouer(op, img, t, True)
        return img

    def secousse(self, t):
        """La salle tremble (le séisme) : un petit décalage (x, y) en pixels."""
        if self.fruit == "poids":
            u = (t % 4.0 - 3.4) / 0.4
            if not (0 <= u < 1):
                return 0.0, 0.0
            a = 5.0 * (1 - u) ** 2
            return a * math.sin(u * 37.0), a * math.cos(u * 29.0)
        if self.fruit != "seisme":
            return 0.0, 0.0
        u = (t % 4.0) / 0.45
        if u >= 1:
            return 0.0, 0.0
        a = 4.0 * (1 - u) ** 2
        return a * math.sin(u * 41.0), a * math.cos(u * 33.0)
