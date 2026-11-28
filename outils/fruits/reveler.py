# La révélation d'un fruit du démon (6 s, 1080 × 1080, 24 images/s) : la montée dans le noir (la silhouette du fruit,
# son contour qui s'allume), le coup (l'éclair blanc, l'onde, les traits), puis le fruit qui tourne dans son aura, son
# nom et sa rareté. Le fruit vient de Blender (images/<fruit>/000.png… sur fond transparent) ; le son de sons_fruits.py.
#   python3 reveler.py feu [sortie.mp4] [--images 0,36,60]
import sys, os, subprocess, math, zipfile
import numpy as np
import cv2
from PIL import Image
from catalogue import FRUITS, RARETES

L = 1080
IPS = 24
COUP = 36            # l'image du coup (1,5 s)
N = 144              # 6 s
TOUR = 96            # les images du tour
CX, CY = 540, 468    # le centre du fruit à l'écran
COTE = 860           # la taille du fruit à l'écran (les images de Blender font 840)


def lisse(a, b, x):
    t = np.clip((x - a) / (b - a), 0.0, 1.0)
    return t * t * (3 - 2 * t)


def charger(fruit):
    d = f"images/{fruit}"
    if not os.path.isdir(d) or len(os.listdir(d)) < TOUR:
        os.makedirs(d, exist_ok=True)
        with zipfile.ZipFile(f"/mnt/user-data/uploads/Barhaw-3D/rendus/fruits/{fruit}.zip") as z:
            z.extractall(d)
    ims = []
    for i in range(TOUR):
        a = np.asarray(Image.open(f"{d}/{i:03d}.png").convert("RGBA"), np.float32) / 255.0
        ims.append(a)
    return ims


class Scene:
    def __init__(self, fruit):
        self.fruit = fruit
        self.F = FRUITS[fruit]
        self.R = RARETES[self.F["rarete"]]
        self.rang = self.R["rang"]
        self.teinte = np.array(self.F["teinte"], np.float32)
        self.fondc = np.array(self.F["fond"], np.float32)
        self.rar = np.array(self.R["rvb"], np.float32)
        self.ims = charger(fruit)
        self.titres = [np.asarray(Image.open(f"titres/{fruit}-{k}.png").convert("RGBA"), np.float32) / 255.0 for k in range(4)]
        y, x = np.mgrid[0:L, 0:L].astype(np.float32)
        self.dx, self.dy = x - CX, y - CY
        self.r = np.hypot(self.dx, self.dy)
        self.th = np.arctan2(self.dy, self.dx)
        self.rng = np.random.default_rng(7 + self.F["numero"])
        # le fond : un halo de la couleur du pouvoir, noir aux bords
        g = np.exp(-(self.r / 470.0) ** 2)
        self.halo = g[..., None] * self.fondc[None, None, :]
        self.vignette = (1 - 0.72 * lisse(380, 800, np.hypot(x - L / 2, y - L / 2)))[..., None]
        # les rayons : des faisceaux inégaux autour du centre (deux jeux, qui tournent en sens contraires)
        self.phases = self.rng.random((2, 9)) * 6.283
        self.freqs = np.array([[3, 5, 7, 9, 11, 13, 16, 19, 23], [4, 6, 8, 10, 12, 15, 17, 21, 25]], np.float32)
        self.amps = self.rng.random((2, 9)) * 0.6 + 0.4
        # la poussière de lumière : (angle, distance, taille, vitesse, phase, éclat)
        n = 70 + 22 * self.rang
        self.grains = np.stack([self.rng.random(n) * 6.283, 120 + self.rng.random(n) ** 0.7 * 560, 1.2 + self.rng.random(n) ** 2 * 4.2, 0.3 + self.rng.random(n), self.rng.random(n) * 6.283, 0.35 + 0.65 * self.rng.random(n)], 1).astype(np.float32)
        # les traits du coup (comme dans un manga) : des coins fins autour du centre
        self.traits = np.sort(self.rng.random(46) * 6.283)
        self.traits_l = 0.006 + self.rng.random(46) * 0.016
        self.grain_film = self.rng.random((8, L // 2, L // 2)).astype(np.float32)

    # --- les calques ---
    def rayons(self, t, sens=1.0, serre=3.0):
        """Les faisceaux derrière le fruit, au temps t (s)."""
        tot = np.zeros((L // 2, L // 2), np.float32)
        th = self.th[::2, ::2]
        for k in range(2):
            s = np.zeros_like(th)
            rot = (0.10 if k == 0 else -0.07) * t * sens
            for j in range(9):
                s += self.amps[k, j] * np.sin(self.freqs[k, j] * (th + rot) + self.phases[k, j])
            tot += np.clip(s / 2.6, 0, 1) ** serre
        tot = cv2.resize(tot, (L, L), interpolation=cv2.INTER_LINEAR)
        return tot * np.exp(-(self.r / 520.0) ** 1.6) * lisse(90, 260, self.r)

    def poussiere(self, t, vers_centre=0.0, eclat=1.0):
        """Les grains de lumière : ils montent doucement ; pendant la montée (vers_centre > 0) ils filent vers le fruit."""
        c = np.zeros((L, L), np.float32)
        G = self.grains
        ang = G[:, 0] + 0.05 * t * G[:, 3]
        dist = G[:, 1] * (1 - vers_centre * (0.25 + 0.75 * G[:, 5]))
        x = CX + np.cos(ang) * dist + 14 * np.sin(t * 0.7 + G[:, 4])
        y = CY + np.sin(ang) * dist * 0.92 - (t * 26 * G[:, 3]) % 90 + 45
        v = G[:, 5] * (0.55 + 0.45 * np.sin(t * 2.4 * G[:, 3] + G[:, 4])) * eclat
        for k in range(len(G)):
            if 0 <= x[k] < L and 0 <= y[k] < L and v[k] > 0.02:
                cv2.circle(c, (int(x[k] * 16), int(y[k] * 16)), int(G[k, 2] * 16), float(v[k]), -1, cv2.LINE_AA, 4)
        return cv2.GaussianBlur(c, (0, 0), 1.6) + 0.6 * cv2.GaussianBlur(c, (0, 0), 6.0)

    def fruit_place(self, i, echelle=1.0, dx=0.0, dy=0.0):
        """L'image i du tour, posée à l'écran (couleurs déjà multipliées par la présence)."""
        a = self.ims[i % TOUR]
        k = COTE / a.shape[0] * echelle
        M = np.array([[k, 0, CX - k * a.shape[1] / 2 + dx], [0, k, CY - k * a.shape[0] / 2 + dy]], np.float32)
        pre = np.dstack([a[..., :3] * a[..., 3:4], a[..., 3]])
        return cv2.warpAffine(pre, M, (L, L), flags=cv2.INTER_LINEAR, borderMode=cv2.BORDER_CONSTANT, borderValue=0)

    def titre(self, k, alpha, dy=0.0, echelle=1.0):
        t = self.titres[k]
        if alpha <= 0.003:
            return None
        if dy or echelle != 1.0:
            cy = 890.0
            M = np.array([[echelle, 0, L / 2 * (1 - echelle)], [0, echelle, cy * (1 - echelle) + dy]], np.float32)
            t = cv2.warpAffine(t, M, (L, L), flags=cv2.INTER_LINEAR, borderMode=cv2.BORDER_CONSTANT, borderValue=0)
        return t[..., :3], t[..., 3:4] * alpha

    # --- une image ---
    def image(self, f):
        t = f / IPS
        tc = (f - COUP) / IPS  # le temps depuis le coup
        rar, teinte = self.rar, self.teinte
        if f < COUP:
            # ---------- la montée ----------
            p = f / COUP
            monte = p ** 2.2
            img = self.halo * (0.10 + 0.55 * monte) * self.vignette
            ray = self.rayons(t * 5.0, sens=-1.0, serre=4.0)
            img = img + ray[..., None] * (teinte * 0.5 + rar * 0.5)[None, None, :] * (0.55 * monte)
            img = img + self.poussiere(t, vers_centre=lisse(0.15, 1.0, p) * 0.92, eclat=0.35 + 0.9 * monte)[..., None] * (0.4 * rar + 0.6)[None, None, :]
            # la silhouette : noire, son contour s'allume de la couleur de sa rareté ; elle approche en tremblant
            tremble = 5.0 * monte
            ech = 0.80 + 0.17 * lisse(0.0, 1.0, p) ** 1.5
            fr = self.fruit_place(f - COUP, ech, self.rng.normal(0, tremble), self.rng.normal(0, tremble))
            a = fr[..., 3]
            bord = np.clip(cv2.GaussianBlur(a, (0, 0), 5.0) - a * 0.92, 0, 1) + 0.7 * cv2.GaussianBlur(a, (0, 0), 22.0) * (1 - a)
            img = img + bord[..., None] * rar[None, None, :] * (0.25 + 2.3 * monte)
            img = img * (1 - a[..., None] * 0.985) + fr[..., :3] * (0.05 * monte)
            # le point de lumière au cœur, qui enfle
            coeur = np.exp(-(self.r / (10 + 70 * monte)) ** 2) * (0.5 * monte + 1.4 * monte ** 6)
            img = img + coeur[..., None] * (0.5 * rar + 0.5)[None, None, :]
            img = img + (monte ** 9) * 0.5  # (le blanc arrive)
        else:
            # ---------- le coup, puis le fruit dans son aura ----------
            choc = math.exp(-tc / 0.13)
            long_ = math.exp(-tc / 0.9)
            respire = 0.5 + 0.5 * math.sin(tc * 2.2)
            img = self.halo * (0.78 + 0.55 * long_ + 0.10 * respire) * self.vignette
            ray = self.rayons(tc + 3.0, serre=3.0 - 0.18 * self.rang)
            img = img + ray[..., None] * (teinte * 0.45 + rar * 0.55)[None, None, :] * ((0.10 + 0.045 * self.rang) * (1 + 0.25 * respire) + 0.9 * long_)
            # le sol : une lueur sous le fruit
            sol = np.exp(-((self.dx / 330.0) ** 2 + ((self.dy - 318.0) / 44.0) ** 2))
            img = img + sol[..., None] * (teinte * 0.6 + rar * 0.4)[None, None, :] * (0.34 + 0.2 * long_)
            # la poussière de derrière
            img = img + self.poussiere(t, eclat=0.55 + 0.6 * long_)[..., None] * (0.5 * rar + 0.5)[None, None, :] * 0.8
            # le fruit : il arrive trop gros et se remet en place, l'écran tremble
            ech = 1 + 0.20 * math.exp(-tc / 0.12) * math.cos(tc * 18.0)
            amp = 15.0 * math.exp(-tc / 0.16)
            fr = self.fruit_place(f - COUP, ech, self.rng.normal(0, amp), self.rng.normal(0, amp))
            a = fr[..., 3]
            # son aura : la couleur de la rareté, qui bat
            aura = cv2.GaussianBlur(a, (0, 0), 26.0) * (1 - a * 0.6) + 0.55 * cv2.GaussianBlur(a, (0, 0), 70.0)
            img = img + aura[..., None] * rar[None, None, :] * ((0.20 + 0.11 * self.rang) * (0.85 + 0.3 * respire) + 1.3 * long_)
            img = img * (1 - a[..., None]) + fr[..., :3]
            # ce qui brille déborde (l'éclat) : deux flous de ce qui est clair dans le fruit
            # (seulement le très clair : le blanc-jaune des flammes et des veines chaudes ; le reste garde son contraste)
            lum = fr[..., 0] * 0.2126 + fr[..., 1] * 0.7152 + fr[..., 2] * 0.0722
            clair = fr[..., :3] * lisse(0.60, 0.92, lum)[..., None]
            img = img + 0.34 * cv2.GaussianBlur(clair, (0, 0), 7.0) + 0.30 * cv2.GaussianBlur(clair, (0, 0), 30.0) + (0.9 * long_) * cv2.GaussianBlur(clair, (0, 0), 18.0)
            # la poussière de devant (quelques grains, plus gros)
            # l'onde du coup : un anneau qui file vers les bords ; et les traits
            if tc < 0.9:
                ray_o = 70 + 1150 * (1 - math.exp(-tc / 0.30))
                ep = 30 * math.exp(-tc / 0.35) + 5
                anneau = np.exp(-((self.r - ray_o) / ep) ** 2) * math.exp(-tc / 0.28)
                img = img + anneau[..., None] * (0.6 + 0.4 * rar)[None, None, :] * 1.5
            if tc < 0.30:
                th = self.th
                tr = np.zeros((L, L), np.float32)
                for a0, l0 in zip(self.traits, self.traits_l):
                    d = np.abs(np.angle(np.exp(1j * (th - a0))))
                    tr += np.clip(1 - d / l0, 0, 1)
                tr = np.clip(tr, 0, 1) * lisse(250 + 900 * tc, 420 + 1400 * tc, self.r)
                img = img + tr[..., None] * (1.0 - tc / 0.30) * 0.95
            # les titres : la ligne du haut, le nom (qui claque), le pouvoir et la rareté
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
                    # un reflet qui traverse le nom, une fois
                    xr = -200 + 1500 * lisse(1.25, 2.05, tc)
                    bande = np.exp(-((np.arange(L, dtype=np.float32)[None, :] - xr + 0.35 * (np.arange(L, dtype=np.float32)[:, None] - 890)) / 46.0) ** 2)
                    img = img + (bande * self.titres[2][..., 3])[..., None] * 0.55 * float(lisse(1.2, 1.3, tc) * (1 - lisse(1.95, 2.1, tc)))
            img = img + choc * 1.15  # l'éclair blanc du coup
        # la fin : tout s'éteint
        img = img * float(1 - lisse(N - 10, N - 1, f))
        # le grain du film, et on borne
        g = cv2.resize(self.grain_film[f % 8], (L, L), interpolation=cv2.INTER_LINEAR)
        img = img + (g[..., None] - 0.5) * 0.028
        return np.clip(img, 0, 1)


def fabriquer(fruit, sortie, seulement=None):
    S = Scene(fruit)
    if seulement is not None:
        ims = [np.round(S.image(f)[..., :3] * 255).astype(np.uint8) for f in seulement]
        Image.fromarray(np.concatenate(ims, axis=1)).save(sortie, quality=90)
        return
    tmp = sortie[:-4] + ".tmp.mp4"
    cmd = ["ffmpeg", "-y", "-v", "error", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{L}x{L}", "-r", str(IPS), "-i", "-", "-i", f"son/mix-{fruit}.wav",
           "-map", "0:v", "-map", "1:a", "-c:v", "libx264", "-crf", "17", "-preset", "medium", "-pix_fmt", "yuv420p", "-profile:v", "high", "-c:a", "aac", "-b:a", "192k", "-shortest", "-movflags", "+faststart", tmp]
    p = subprocess.Popen(cmd, stdin=subprocess.PIPE)
    for f in range(N):
        p.stdin.write(np.round(S.image(f)[..., :3] * 255).astype(np.uint8).tobytes())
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
        fabriquer(fruit, sys.argv[2] if len(sys.argv) > 2 else f"sortie/{fruit}.mp4")
    print("ok", fruit)
