# Après les rendus Blender de la salle des chats : le fond et les images des chats pour le site.
#   python3 salle_images.py <dossier des rendus> <dossier du site> [apercu]
# Le fond : img/salle/fond-2400.webp et fond-1280.webp. Chaque image de chat est recadrée autour du chat (avec son
# ombre), et img/salle/salle.json donne pour chacune sa taille et le point du sol sous le chat : le site peut ainsi
# poser le chat n'importe où dans la salle, à la bonne taille (plus petit au fond), comme si Blender l'avait mis là.
import sys, os, json, math, re
import numpy as np
from PIL import Image

src, site = sys.argv[1], sys.argv[2]
apercu = len(sys.argv) > 3 and sys.argv[3] == "apercu"
fin = "-apercu" if apercu else ""
dst = os.path.join(site, "img", "salle")
os.makedirs(dst, exist_ok=True)

# les mêmes réglages que barhaw_chats_v4.py (la caméra de la salle)
CIBLE = np.array([0.0, -0.3, 0.75])
DIST, PENTE, FOV = 13.0, math.radians(8.0), 38.0
COTE = 2.6                        # la largeur filmée autour d'un chat
CAM = CIBLE + np.array([0.0, -math.cos(PENTE), math.sin(PENTE)]) * DIST
AV = (CIBLE - CAM) / np.linalg.norm(CIBLE - CAM)
DR = np.cross(AV, [0.0, 0.0, 1.0])
DR /= np.linalg.norm(DR)
HA = np.cross(DR, AV)
ECHELLE = 0.75                    # les images des chats sur le site : 75 % de la taille du rendu (rendus à 66 %)


def projeter(p, f, L, H):
    d = np.asarray(p, float) - CAM
    z = d @ AV
    return L / 2 + f * (d @ DR) / z, H / 2 - f * (d @ HA) / z


infos = {"camera": {"pos": CAM.round(5).tolist(), "cible": CIBLE.tolist(), "fov": FOV}, "chats": {}}

# ---- le fond
fond = os.path.join(src, f"salle-fond{fin}.png")
if os.path.exists(fond):
    im = Image.open(fond).convert("RGB")
    infos["fond"] = {"l": im.size[0], "h": im.size[1]}
    for larg in (2400, 1280):
        im.resize((larg, round(im.size[1] * larg / im.size[0])), Image.LANCZOS).save(os.path.join(dst, f"fond-{larg}.webp"), "WEBP", quality=84, method=6)
    print("fond", im.size)


def flou(v, s):
    """Un flou gaussien (numpy seul)."""
    r = int(3 * s)
    k = np.exp(-0.5 * (np.arange(-r, r + 1) / s) ** 2)
    k /= k.sum()
    p = np.pad(v, r, mode="edge")
    p = np.apply_along_axis(lambda l: np.convolve(l, k, "valid"), 0, p)
    return np.apply_along_axis(lambda l: np.convolve(l, k, "valid"), 1, p)


def ombre_lisse(a):
    """L'ombre au sol (pixels noirs à moitié transparents) a le grain du rendu : on la lisse. Elle pèse bien moins
    lourd (et la compression de la transparence ne fait plus de taches). Le pelage n'est pas touché."""
    om = (a[:, :, :3].max(2) <= 3) & (a[:, :, 3] < 240)
    m = om.astype(np.float32)
    lisse = flou(a[:, :, 3] * m, 3.0) / np.maximum(flou(m, 3.0), 1e-3)
    a[:, :, 3] = np.where(om, lisse, a[:, :, 3])
    return a


def ombre_douce(a):
    """Les pixels à moitié transparents (l'ombre au sol) s'effacent vers les bords du cadre : pas de bord droit."""
    h, w = a.shape[:2]
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    f = np.clip(np.minimum.reduce([xx, w - 1 - xx, yy, h - 1 - yy]) / (0.12 * min(w, h)), 0, 1)
    ombre = a[:, :, 3] < 235
    a[:, :, 3] = np.where(ombre, a[:, :, 3] * f, a[:, :, 3])
    return a


# ---- les chats
motif = re.compile(r"salle-(nala|simba)-([a-z\-]+)-(\d+)" + re.escape(fin) + r"\.png$")
fichiers = sorted(f for f in os.listdir(src) if motif.match(f))
for f in fichiers:
    chat, anim, i = motif.match(f).groups()
    im = Image.open(os.path.join(src, f)).convert("RGBA")
    px = im.size[0]
    fpx = px * DIST / COTE                      # la focale (en pixels) du rendu serré autour du chat
    ax, ay = projeter((CIBLE[0], CIBLE[1], 0.0), fpx, px, px)   # le point du sol sous le chat
    alpha = np.asarray(im.getchannel("A"))
    ys, xs = np.nonzero(alpha > 28)   # le bout très pâle de l'ombre est laissé de côté (il s'efface au bord)
    if not len(xs):
        continue
    m = 6
    x0, y0, x1, y1 = max(0, xs.min() - m), max(0, ys.min() - m), min(px, xs.max() + m + 1), min(px, ys.max() + m + 1)
    a = ombre_douce(ombre_lisse(np.asarray(im.crop((x0, y0, x1, y1))).astype(np.float32)))
    c = Image.fromarray(a.clip(0, 255).astype(np.uint8), "RGBA")
    c = c.resize((max(1, round(c.size[0] * ECHELLE)), max(1, round(c.size[1] * ECHELLE))), Image.LANCZOS)
    c.save(os.path.join(dst, f"{chat}-{anim}-{i}.webp"), "WEBP", quality=76, alpha_quality=72, method=4)
    # taille en « focales » (indépendante de la résolution) et point du sol en fraction de l'image
    l = infos["chats"].setdefault(chat, {}).setdefault(anim, [])
    while len(l) <= int(i):
        l.append(None)
    l[int(i)] = [round((x1 - x0) / fpx, 5), round((y1 - y0) / fpx, 5), round((ax - x0) / (x1 - x0), 4), round((ay - y0) / (y1 - y0), 4)]

json.dump(infos, open(os.path.join(dst, "salle.json"), "w", encoding="utf-8"), separators=(",", ":"))
print(len(fichiers), "images de chats ;", {c: {a: len(v) for a, v in d.items()} for c, d in infos["chats"].items()})
