# La salle des fruits EN BOUCLE, pour la scène du site : 8 s à 24 images/s (deux tours complets du fruit, ses 96 vues de
# Blender chacune à son tour), qui se raccordent sans couture : le fruit flotte (une montée et une descente toutes les
# 4 s), son aura bat, les signes respirent, les braseros vacillent et la poussière passe dans la lumière — tout
# revient exactement au même point au bout de 8 s.
#   python3 boucle.py <fruit> [sortie.mp4] [--images 0,48,96]   → sortie/<fruit>-boucle.mp4 (1080, à réduire pour le site)
import sys, os, subprocess, math
import numpy as np
import vite  # (les grands flous, calculés en petit : trois fois plus rapide)
import cv2
from PIL import Image
import salle as SA
from compo import Salle, placer, image_tour, tonemap, lisse, L
from ambiance import Ambiance

IPS = 24
DUREE = 8.0
N = int(IPS * DUREE)          # 192 images
TOUR = 96                     # une vue par image : un tour en 4 s
DEUX_PI = 2 * math.pi


def periodique(t, k):
    """Un sinus qui fait k tours exacts pendant la boucle."""
    return math.sin(DEUX_PI * k * t / DUREE)


class Boucle:
    def __init__(self, fruit):
        self.fruit = fruit
        self.S = Salle(fruit)
        self.ims = [image_tour(fruit, i) for i in range(TOUR)]
        self.cam = SA.Camera(1)
        rng = np.random.default_rng(31)
        n = 150
        # la poussière : chaque grain naît, monte un peu en brillant, puis s'éteint ; sa vie dure la boucle entière
        # (décalée par sa phase), donc tout se raccorde
        self.G = np.stack([rng.uniform(-4.2, 4.2, n), rng.uniform(-4.5, 2.4, n), rng.uniform(-3.0, 3.6, n),
                           rng.uniform(0.6, 1.4, n), rng.uniform(0.25, 0.9, n), rng.random(n), rng.uniform(0, DEUX_PI, n)], 1)
        self.grain = np.random.default_rng(8).random((8, L // 2, L // 2)).astype(np.float32)
        self.A = Ambiance(fruit, self.S.teinte)

    def poussiere(self, t, devant):
        G, S = self.G, self.S
        age = (t / DUREE + G[:, 5]) % 1.0
        x = G[:, 0] + 0.22 * np.sin(DEUX_PI * t / DUREE + G[:, 6])
        y = G[:, 1] + 0.18 * np.cos(DEUX_PI * t / DUREE + G[:, 6] * 1.7)
        z = G[:, 2] + G[:, 4] * age
        P = np.stack([x, y, z], 1)
        e = self.cam.ecran(P)
        prof = np.linalg.norm(P - self.cam.pos, axis=1)
        d = np.linalg.norm(P, axis=1)
        prox = 1.0 / (1.0 + (d / 1.9) ** 2)
        ax = SA.norm(SA.CIEL_VISE - SA.L_CIEL)
        ang = np.degrees(np.arccos(np.clip(np.sum(SA.norm(P - SA.L_CIEL) * ax, -1), -1, 1)))
        ciel = 1 - lisse(SA.CIEL_ANGLE[0], SA.CIEL_ANGLE[1] * 1.3, ang)
        vie = np.sin(math.pi * age) ** 1.5
        cou = np.zeros((L, L), np.float32)
        cou_b = np.zeros((L, L), np.float32)
        for k in range(len(G)):
            if (P[k, 1] < 0) != devant:
                continue
            px, py = e[k]
            if not (2 <= px < L - 2 and 2 <= py < L - 2):
                continue
            if S.C["prof"][int(py), int(px)] < prof[k] - 0.05:
                continue
            v = (0.15 + 1.6 * prox[k] + 0.9 * ciel[k]) * vie[k]
            r = 1.0 + 2.2 * (6.8 / prof[k]) ** 2 * (G[k, 3] - 0.5)
            flou = prof[k] < 5.2
            cv2.circle(cou_b if flou else cou, (int(px * 16), int(py * 16)), int(max(0.7, r) * 16 * (2.2 if flou else 1.0)), float(v * (0.35 if flou else 1.0)), -1, cv2.LINE_AA, 4)
        img = cv2.GaussianBlur(cou, (0, 0), 0.9) + 0.5 * cv2.GaussianBlur(cou, (0, 0), 4.0) + cv2.GaussianBlur(cou_b, (0, 0), 5.0)
        return img[..., None] * (S.teinte * 0.55 + 0.45)[None, None, :] * 0.55

    def image(self, f):
        S = self.S
        t = f / IPS
        rar, tein = S.rar, S.teinte
        respire = 0.5 + 0.5 * periodique(t, 2)
        fl1 = 1 + 0.10 * periodique(t, 7) + 0.06 * periodique(t + 0.3, 13) + 0.05 * periodique(t, 23)
        fl2 = 1 + 0.09 * periodique(t + 0.7, 6) + 0.07 * periodique(t, 15) + 0.04 * periodique(t + 0.2, 27)
        reg = {"fruit": 1.0, "feux": 1.0, "signes": 1.0}
        reg.update(self.A.reglages(t))
        img = S.fond(t, fruit=reg["fruit"] + 0.08 * respire, ciel=1.0, feux=reg["feux"], signes=(0.85 + 0.35 * (0.5 + 0.5 * periodique(t, 1))) * reg["signes"], sceau=1.0 + 0.25 * respire,
                     pied=0.95 + 0.25 * respire, flamme=(fl1, fl2), souffle=DEUX_PI * 2 * t / DUREE, anneau_lumiere=reg.get("anneau_lumiere"))
        img = self.A.deformer(img, t)
        img = self.A.derriere(img + self.poussiere(t, devant=False), t)
        fr = placer(self.ims[f % TOUR], self.fruit, bob=9.0 * periodique(t, 2))
        a = fr[..., 3]
        aura = cv2.GaussianBlur(a, (0, 0), 18.0) * (1 - a * 0.7) + 0.5 * cv2.GaussianBlur(a, (0, 0), 55.0)
        img = img + aura[..., None] * (rar * 0.5 + tein * 0.5)[None, None, :] * ((0.18 + 0.05 * S.rang) * (0.85 + 0.3 * respire))
        img = img * (1 - a[..., None]) + fr[..., :3]
        lum = fr[..., 0] * 0.2126 + fr[..., 1] * 0.7152 + fr[..., 2] * 0.0722
        clair = fr[..., :3] * lisse(0.6, 0.92, lum)[..., None]
        img = img + 0.30 * cv2.GaussianBlur(clair, (0, 0), 7.0) + 0.22 * cv2.GaussianBlur(clair, (0, 0), 28.0)
        img = self.A.devant(img + self.poussiere(t, devant=True), t)
        sx, sy = self.A.secousse(t)
        if sx or sy:
            img = cv2.warpAffine(img, np.array([[1.006, 0, -3.24 + sx], [0, 1.006, -2.35 + sy]], np.float32), (L, L), flags=cv2.INTER_LINEAR, borderMode=cv2.BORDER_REFLECT)
        g = cv2.resize(self.grain[f % 8], (L, L), interpolation=cv2.INTER_LINEAR)
        img = tonemap(img) + (g[..., None] - 0.5) * 0.022
        return np.clip(img, 0, 1)


def fabriquer(fruit, sortie, seulement=None):
    B = Boucle(fruit)
    if seulement is not None:
        ims = [np.round(B.image(f)[..., :3] * 255).astype(np.uint8) for f in seulement]
        Image.fromarray(np.concatenate(ims, axis=1)).save(sortie, quality=90)
        return
    tmp = sortie[:-4] + ".tmp.mp4"
    cmd = ["ffmpeg", "-y", "-v", "error", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{L}x{L}", "-r", str(IPS), "-i", "-",
           "-c:v", "libx264", "-crf", "16", "-preset", "veryfast", "-pix_fmt", "yuv420p", "-movflags", "+faststart", tmp]
    p = subprocess.Popen(cmd, stdin=subprocess.PIPE)
    for f in range(N):
        p.stdin.write(np.round(B.image(f)[..., :3] * 255).astype(np.uint8).tobytes())
    p.stdin.close()
    if p.wait() != 0:
        sys.exit("ffmpeg a échoué")
    os.replace(tmp, sortie)


if __name__ == "__main__":
    fruit = sys.argv[1]
    os.makedirs("sortie", exist_ok=True)
    if "--images" in sys.argv:
        liste = [int(x) for x in sys.argv[sys.argv.index("--images") + 1].split(",")]
        fabriquer(fruit, sys.argv[2], liste)
    else:
        fabriquer(fruit, sys.argv[2] if len(sys.argv) > 2 and not sys.argv[2].startswith("--") else f"sortie/{fruit}-boucle.mp4")
    print("ok", fruit)
