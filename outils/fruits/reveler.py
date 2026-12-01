# La révélation d'un fruit du démon dans la SALLE DES FRUITS (6 s, 1080 × 1080, 24 images/s) :
#   la montée (0 → 1,5 s) : la salle est dans le noir, les braseros s'éveillent, le grand cercle gravé et les signes
#     autour s'allument peu à peu, la silhouette du fruit descend au-dessus du piédestal en tremblant ;
#   le coup (1,5 s) : l'éclair blanc, la vague de lumière qui court sur toute la pierre gravée, l'écran qui tremble ;
#   puis le fruit tourne en flottant au-dessus de son piédestal, son nom et sa rareté arrivent ; tout s'éteint à la fin.
# Le son (son/mix-<fruit>.wav, coup à 1,5 s) est celui de sons_fruits.py.
#   python3 reveler.py feu [sortie.mp4] [--images 0,36,60]
import sys, os, subprocess, math
import numpy as np
import vite  # (les grands flous, calculés en petit : trois fois plus rapide)
import cv2
from PIL import Image
from compo import Salle, placer, image_tour, tonemap, lisse, CX, CY, L
from ambiance import Ambiance

IPS = 24
COUP = 36            # l'image du coup (1,5 s)
N = 144              # 6 s
TOUR = 96


class Revelation:
    def __init__(self, fruit):
        self.fruit = fruit
        self.S = Salle(fruit)
        self.ims = [image_tour(fruit, i) for i in range(TOUR)]
        self.titres = [np.asarray(Image.open(f"titres/{fruit}-{k}.png").convert("RGBA"), np.float32) / 255.0 for k in range(4)]
        y, x = np.mgrid[0:L, 0:L].astype(np.float32)
        self.r = np.hypot(x - CX, y - CY)
        self.bas = lisse(700, 1060, y)[..., None]        # le bas de l'image, assombri sous les titres
        self.rng = np.random.default_rng(7 + self.S.F["numero"])
        self.grain = self.rng.random((8, L // 2, L // 2)).astype(np.float32)
        self.A = Ambiance(fruit, self.S.teinte)   # (l'ambiance du fruit s'installe après le coup)

    def titre(self, k, alpha, dy=0.0, echelle=1.0):
        t = self.titres[k]
        if alpha <= 0.003:
            return None
        decal = 0.0 if k == 0 else 36.0
        if dy or echelle != 1.0 or decal:
            cy = 890.0
            M = np.array([[echelle, 0, L / 2 * (1 - echelle)], [0, echelle, cy * (1 - echelle) + dy + decal]], np.float32)
            t = cv2.warpAffine(t, M, (L, L), flags=cv2.INTER_LINEAR, borderMode=cv2.BORDER_CONSTANT, borderValue=0)
        return t[..., :3], t[..., 3:4] * alpha

    def image(self, f):
        S = self.S
        t = f / IPS
        tc = (f - COUP) / IPS
        rar, tein = S.rar, S.teinte
        if f < COUP:
            # ---------- la montée ----------
            p = f / COUP
            monte = p ** 2.0
            img = S.fond(t, fruit=0.06 + 0.45 * monte, ciel=0.10 + 0.55 * lisse(0, 1, p), feux=0.18 + 0.42 * lisse(0, 0.8, p),
                         signes=0.15 + 0.85 * monte, sceau=0.25 + 0.75 * lisse(0.1, 1.0, p), pied=0.35 + 0.65 * (0.5 + 0.5 * math.sin(t * 9.0)) * monte,
                         onde=1.6 + 2.2 * lisse(0.05, 1.0, p) ** 1.4)
            img = img + S.poussiere(t, devant=False, eclat=0.4 + 0.9 * monte, vers=0.55 * lisse(0.2, 1.0, p))
            # la silhouette : elle descend, elle tremble, son contour s'allume à la couleur de sa rareté
            tremble = 4.0 * monte
            fr = placer(self.ims[(f - COUP) % TOUR], self.fruit, bob=-120 * (1 - lisse(0, 1, p)) ** 2 + self.rng.normal(0, tremble), echelle=0.86 + 0.14 * lisse(0, 1, p) ** 1.5, dx=self.rng.normal(0, tremble))
            a = fr[..., 3]
            bord = np.clip(cv2.GaussianBlur(a, (0, 0), 4.0) - a * 0.92, 0, 1) + 0.6 * cv2.GaussianBlur(a, (0, 0), 20.0) * (1 - a)
            img = img + bord[..., None] * (rar * 0.6 + tein * 0.4)[None, None, :] * (0.2 + 2.2 * monte)
            img = img * (1 - a[..., None] * 0.97) + fr[..., :3] * (0.06 * monte)
            # un cœur de lumière au milieu, qui enfle
            coeur = np.exp(-(self.r / (8 + 60 * monte)) ** 2) * (0.4 * monte + 1.4 * monte ** 6)
            img = img + coeur[..., None] * (0.5 * rar + 0.5)[None, None, :]
            img = img + S.poussiere(t, devant=True, eclat=0.4 + 0.9 * monte, vers=0.55 * lisse(0.2, 1.0, p))
            blanc = np.exp(-(self.r / (260 + 520 * monte)) ** 2)[..., None]
            img = img + (monte ** 9) * (0.75 * blanc + 0.12)  # (le blanc arrive, depuis le fruit)
            zoom, sx, sy = 1.0 + 0.012 * p, 0.0, 0.0
        else:
            # ---------- le coup, puis le fruit au-dessus de son piédestal ----------
            choc = math.exp(-tc / 0.13)
            long_ = math.exp(-tc / 0.9)
            respire = 0.5 + 0.5 * math.sin(tc * 2.2)
            onde = 2.0 + 10.0 * (1 - math.exp(-tc / 0.42))
            amb = float(lisse(0.3, 1.2, tc))   # (l'ambiance du fruit arrive après le choc)
            reg = self.A.reglages(tc) if amb > 0 else {}
            fr_l = 1.0 + (reg.get("fruit", 1.0) - 1.0) * amb
            img = S.fond(t, fruit=fr_l + 1.6 * long_ + 0.08 * respire, ciel=1.0 + 0.5 * long_, feux=(1.0 + (reg.get("feux", 1.0) - 1.0) * amb) + 0.7 * long_,
                         signes=(1.0 + (reg.get("signes", 1.0) - 1.0) * amb) + 0.9 * long_, sceau=1.0 + 1.4 * long_, pied=1.0 + 1.2 * long_, onde=onde, front=3.0 * math.exp(-tc / 0.5),
                         eclat=choc * 1.1, anneau_lumiere=reg.get("anneau_lumiere") if tc > 1.6 else None)
            if amb > 0:
                img = self.A.deformer(img, tc) * amb + img * (1 - amb) if amb < 1 else self.A.deformer(img, tc)
                img = img + (self.A.derriere(np.zeros_like(img) + img, tc) - img) * amb
            vers = -0.35 * (1 - math.exp(-tc / 0.25)) * math.exp(-tc / 1.5)
            img = img + S.poussiere(t, devant=False, eclat=0.8 + 0.8 * long_, vers=vers)
            # le fruit : il arrive trop gros et se remet en place ; ensuite il flotte
            ech = 1 + 0.18 * math.exp(-tc / 0.12) * math.cos(tc * 18.0)
            bob = 9.0 * math.sin(tc * 1.7) * lisse(0.0, 0.6, tc)
            fr = placer(self.ims[(f - COUP) % TOUR], self.fruit, bob=bob, echelle=ech)
            a = fr[..., 3]
            aura = cv2.GaussianBlur(a, (0, 0), 18.0) * (1 - a * 0.7) + 0.5 * cv2.GaussianBlur(a, (0, 0), 55.0)
            img = img + aura[..., None] * (rar * 0.5 + tein * 0.5)[None, None, :] * ((0.18 + 0.05 * S.rang) * (0.85 + 0.3 * respire) + 1.0 * long_)
            img = img * (1 - a[..., None]) + fr[..., :3]
            lum = fr[..., 0] * 0.2126 + fr[..., 1] * 0.7152 + fr[..., 2] * 0.0722
            clair = fr[..., :3] * lisse(0.6, 0.92, lum)[..., None]
            img = img + 0.30 * cv2.GaussianBlur(clair, (0, 0), 7.0) + 0.22 * cv2.GaussianBlur(clair, (0, 0), 28.0) + (0.8 * long_) * cv2.GaussianBlur(clair, (0, 0), 16.0)
            img = img + S.poussiere(t, devant=True, eclat=0.8 + 0.8 * long_, vers=vers)
            if amb > 0:
                img = img + (self.A.devant(np.zeros_like(img) + img, tc) - img) * amb
            # l'onde du coup, autour du fruit
            if tc < 0.9:
                ray_o = 70 + 1150 * (1 - math.exp(-tc / 0.30))
                ep = 26 * math.exp(-tc / 0.35) + 5
                anneau = np.exp(-((self.r - ray_o) / ep) ** 2) * math.exp(-tc / 0.28)
                img = img + anneau[..., None] * (0.6 + 0.4 * rar)[None, None, :] * 1.2
            # les titres, sur le bas assombri
            fond_t = float(lisse(0.25, 0.9, tc))
            img = img * (1 - 0.62 * fond_t * self.bas)
            for k, (depart, duree) in ((1, (0.34, 0.30)), (2, (0.42, 0.34)), (3, (0.62, 0.34)), (0, (0.9, 0.6))):
                q = float(lisse(depart, depart + duree, tc))
                if q <= 0:
                    continue
                fin = 1 - (1 - q) ** 3
                tt = self.titre(k, q, dy=(1 - fin) * (34 if k != 0 else 0), echelle=1.0 + (0.10 * (1 - fin) if k == 2 else 0.0))
                if tt is None:
                    continue
                coul, al = tt
                img = img * (1 - al) + coul * al
                if k == 2:
                    xr = -200 + 1500 * lisse(1.25, 2.05, tc)
                    ar = np.arange(L, dtype=np.float32)
                    bande = np.exp(-((ar[None, :] - xr + 0.35 * (ar[:, None] - 926)) / 46.0) ** 2)
                    al2 = cv2.warpAffine(self.titres[2][..., 3], np.array([[1, 0, 0], [0, 1, 36]], np.float32), (L, L))
                    img = img + (bande * al2)[..., None] * 0.5 * float(lisse(1.2, 1.3, tc) * (1 - lisse(1.95, 2.1, tc)))
            # la caméra : elle tremble au coup, puis avance doucement
            amp = 14.0 * math.exp(-tc / 0.18)
            zoom = 1.012 + 0.035 * lisse(0.0, 4.5, tc)
            sx, sy = self.rng.normal(0, amp), self.rng.normal(0, amp)
        # la caméra : un zoom lent vers le fruit, le tremblement
        if zoom != 1.0 or sx or sy:
            M = np.array([[zoom, 0, CX * (1 - zoom) + sx], [0, zoom, (CY + 80) * (1 - zoom) + sy]], np.float32)
            img = cv2.warpAffine(img, M, (L, L), flags=cv2.INTER_LINEAR, borderMode=cv2.BORDER_REFLECT)
        # la fin : tout s'éteint ; le grain du film
        img = img * float(1 - lisse(N - 10, N - 1, f))
        g = cv2.resize(self.grain[f % 8], (L, L), interpolation=cv2.INTER_LINEAR)
        img = tonemap(img) + (g[..., None] - 0.5) * 0.026
        return np.clip(img, 0, 1)


def fabriquer(fruit, sortie, seulement=None):
    R = Revelation(fruit)
    if seulement is not None:
        ims = [np.round(R.image(f)[..., :3] * 255).astype(np.uint8) for f in seulement]
        Image.fromarray(np.concatenate(ims, axis=1)).save(sortie, quality=90)
        return
    tmp = sortie[:-4] + ".tmp.mp4"
    cmd = ["ffmpeg", "-y", "-v", "error", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{L}x{L}", "-r", str(IPS), "-i", "-", "-i", f"son/mix-{fruit}.wav",
           "-map", "0:v", "-map", "1:a", "-c:v", "libx264", "-crf", "17", "-preset", "veryfast", "-pix_fmt", "yuv420p", "-profile:v", "high", "-c:a", "aac", "-b:a", "192k", "-shortest", "-movflags", "+faststart", tmp]
    p = subprocess.Popen(cmd, stdin=subprocess.PIPE)
    for f in range(N):
        p.stdin.write(np.round(R.image(f)[..., :3] * 255).astype(np.uint8).tobytes())
    p.stdin.close()
    if p.wait() != 0:
        sys.exit("ffmpeg a échoué")
    os.replace(tmp, sortie)


if __name__ == "__main__":
    fruit = sys.argv[1]
    if "--images" in sys.argv:
        liste = [int(x) for x in sys.argv[sys.argv.index("--images") + 1].split(",")]
        fabriquer(fruit, sys.argv[2], liste)
    else:
        fabriquer(fruit, sys.argv[2] if len(sys.argv) > 2 and not sys.argv[2].startswith("--") else f"sortie/{fruit}.mp4")
    print("ok", fruit)
