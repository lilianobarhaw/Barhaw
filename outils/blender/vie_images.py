# Après les rendus Blender de la vie des chats (barhaw_chats_v4.py, travaux « vie:… ») : les images pour le site et OBS.
#   python3 vie_images.py <dossier des rendus> <dossier du site>
# Chaque image de chat est recadrée autour du chat (avec son ombre, lissée), puis enregistrée deux fois :
#   img/vie/obs/<chat>-<anim>-<n>.webp  : toutes les animations, en grand (la page OBS, en 1920 × 1080) ;
#   img/vie/site/<chat>-<anim>-<n>.webp : seulement celles du bas du site (dormir, se réveiller, s'étirer, la télé), plus petites.
# img/vie/vie.json donne pour chaque image sa taille (en mètres) et le point du sol sous le chat : les pages posent
# les chats sur leur ligne à la bonne taille. La télé (vie-tele.png) et la place de son écran (tele.json) aussi.
import sys, os, json, math, re
import numpy as np
from PIL import Image

src, site = sys.argv[1], sys.argv[2]
dst = os.path.join(site, "img", "vie")
for d in ("obs", "site"):
    os.makedirs(os.path.join(dst, d), exist_ok=True)

# les mêmes réglages que barhaw_chats_v4.py (la caméra de la ligne)
CIBLE = np.array([0.0, 0.0, 0.62])
DIST, PENTE, COTE = 13.0, math.radians(8.0), 2.6
CAM = CIBLE + np.array([0.0, -math.cos(PENTE), math.sin(PENTE)]) * DIST
AV = (CIBLE - CAM) / np.linalg.norm(CIBLE - CAM)
DR = np.cross(AV, [0.0, 0.0, 1.0])
DR /= np.linalg.norm(DR)
HA = np.cross(DR, AV)
ECHELLE = {"obs": 0.78, "site": 0.45}      # par rapport au rendu (640 px pour 2,6 m)
SITE = {"dodo", "reveil", "releve", "etire", "coucher", "tv"}
FPS, MARCHE_CYCLE = 30, 0.26 / 0.62         # le chat avance de 0,42 m par cycle de marche (32 images)
PLACE = {"tele": (0.0, 1.5), "nala": (-0.9, 0.0), "simba": (0.9, 0.0)}


def projeter(p, f, L, H):
    d = np.asarray(p, float) - CAM
    z = d @ AV
    return L / 2 + f * (d @ DR) / z, H / 2 - f * (d @ HA) / z, z


def flou(v, s):
    r = int(3 * s)
    k = np.exp(-0.5 * (np.arange(-r, r + 1) / s) ** 2)
    k /= k.sum()
    p = np.pad(v, r, mode="edge")
    p = np.apply_along_axis(lambda l: np.convolve(l, k, "valid"), 0, p)
    return np.apply_along_axis(lambda l: np.convolve(l, k, "valid"), 1, p)


def ombre_lisse(a):
    """L'ombre au sol (pixels noirs à moitié transparents) a le grain du rendu : on la lisse (le pelage n'est pas touché)."""
    om = (a[:, :, :3].max(2) <= 3) & (a[:, :, 3] < 240)
    m = om.astype(np.float32)
    lisse = flou(a[:, :, 3] * m, 3.0) / np.maximum(flou(m, 3.0), 1e-3)
    a[:, :, 3] = np.where(om, lisse, a[:, :, 3])
    return a


def ombre_douce(a):
    """L'ombre s'efface vers les bords du cadre : pas de bord droit."""
    h, w = a.shape[:2]
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    f = np.clip(np.minimum.reduce([xx, w - 1 - xx, yy, h - 1 - yy]) / (0.12 * min(w, h)), 0, 1)
    ombre = a[:, :, 3] < 235
    a[:, :, 3] = np.where(ombre, a[:, :, 3] * f, a[:, :, 3])
    return a


def recadrer(chemin):
    """L'image recadrée autour de l'objet, sa taille en mètres et le point du sol sous lui (en fraction de l'image)."""
    im = Image.open(chemin).convert("RGBA")
    px = im.size[0]
    fpx = px * DIST / COTE                      # la focale (en pixels) du rendu
    ppm = fpx / DIST                            # pixels par mètre (au milieu)
    ax, ay, _ = projeter((0.0, 0.0, 0.0), fpx, px, px)
    alpha = np.asarray(im.getchannel("A"))
    # le cadre suit le chat lui-même (pas l'ombre pâle, qui s'étale loin avec les lumières de côté) : un peu de place
    # autour pour les moustaches, et sous lui pour son ombre au sol, qui s'efface vers les bords
    ys, xs = np.nonzero(alpha > 180)
    if not len(xs):
        return None
    mx, mh, mb = round(0.2 * ppm), round(0.04 * ppm), round(0.12 * ppm)
    x0, y0, x1, y1 = max(0, xs.min() - mx), max(0, ys.min() - mh), min(px, xs.max() + mx + 1), min(px, ys.max() + mb + 1)
    a = ombre_douce(ombre_lisse(np.asarray(im.crop((x0, y0, x1, y1))).astype(np.float32)))
    c = Image.fromarray(a.clip(0, 255).astype(np.uint8), "RGBA")
    return c, ppm, [round((x1 - x0) / ppm, 4), round((y1 - y0) / ppm, 4), round((ax - x0) / (x1 - x0), 4), round((ay - y0) / (y1 - y0), 4)], (x0, y0, x1, y1)


def enregistrer(c, ou, nom):
    r = c.resize((max(1, round(c.size[0] * ECHELLE[ou])), max(1, round(c.size[1] * ECHELLE[ou]))), Image.LANCZOS)
    r.save(os.path.join(dst, ou, nom), "WEBP", quality=76, alpha_quality=72, method=4)


infos = {"fps": FPS, "cycle": round(MARCHE_CYCLE, 4), "echelle": ECHELLE, "site": sorted(SITE), "chats": {}}
motif = re.compile(r"vie-(nala|simba)-([a-z\-]+)-(\d+)\.png$")
fichiers = sorted(f for f in os.listdir(src) if motif.match(f))
for f in fichiers:
    chat, anim, i = motif.match(f).groups()
    r = recadrer(os.path.join(src, f))
    if not r:
        continue
    c, ppm, dims, _ = r
    infos["ppm"] = round(ppm, 3)
    enregistrer(c, "obs", f"{chat}-{anim}-{i}.webp")
    if anim in SITE:
        enregistrer(c, "site", f"{chat}-{anim}-{i}.webp")
    l = infos["chats"].setdefault(chat, {}).setdefault(anim, [])
    while len(l) <= int(i):
        l.append(None)
    l[int(i)] = dims

# la télé : son image, sa place (derrière les chats) et son écran
tele = os.path.join(src, "vie-tele.png")
if os.path.exists(tele):
    c, ppm, dims, (x0, y0, x1, y1) = recadrer(tele)
    for ou in ("obs", "site"):
        enregistrer(c, ou, "tele.webp")
    t = json.load(open(os.path.join(src, "tele.json"), encoding="utf-8"))
    k = t["taille"] / Image.open(tele).size[0]
    e = np.array(t["ecran"]) / k
    ecran = [round((e[:, 0].min() - x0) / (x1 - x0), 4), round((e[:, 1].min() - y0) / (y1 - y0), 4),
             round((e[:, 0].max() - x0) / (x1 - x0), 4), round((e[:, 1].max() - y0) / (y1 - y0), 4)]
    infos["tele"] = {"dims": dims, "ecran": ecran}

# les places devant la télé : où se pose chaque point du sol (en mètres sur l'image, par rapport au chat du milieu),
# et la taille de ce qui est plus loin (la télé est derrière les chats)
f0 = 640 * DIST / COTE
u0, v0, z0 = projeter((0.0, 0.0, 0.0), f0, 640, 640)
places = {}
for nom, (x, y) in PLACE.items():
    u, v, z = projeter((x, y, 0.0), f0, 640, 640)
    places[nom] = {"x": round((u - u0) / (f0 / DIST), 4), "y": round((v - v0) / (f0 / DIST), 4), "s": round(z0 / z, 4)}
infos["places"] = places

json.dump(infos, open(os.path.join(dst, "vie.json"), "w", encoding="utf-8"), separators=(",", ":"))
print(len(fichiers), "images ;", {c: {a: len(v) for a, v in d.items()} for c, d in infos["chats"].items()}, "| télé :", "tele" in infos)
