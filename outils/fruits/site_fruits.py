# la silhouette du fruit qui dérive (tant qu'on ne sait pas lequel) : img/fruits/mystere.webp (fond transparent) et
# img/fruits/mystere.jpg (la carte pour Discord). Les images de chaque fruit, elles, viennent de site_salle.py.
#   python3 site_fruits.py <dossier du site> --mystere
import sys, os, math
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

SITE = sys.argv[1]
IMG = f"{SITE}/img/fruits"
os.makedirs(IMG, exist_ok=True)


def mystere():
    """Le fruit qui dérive, tant qu'on ne sait pas lequel : une silhouette inventée (un fruit rond, une queue en boucle)."""
    C = 800
    m = Image.new("L", (C, C), 0)
    d = ImageDraw.Draw(m)
    cx, cy, r = C / 2, C * 0.56, C * 0.30
    pts = []
    for k in range(360):
        a = 2 * math.pi * k / 360
        rr = r * (1 + 0.035 * math.cos(5 * a + 0.6) + 0.02 * math.cos(9 * a))  # (un peu cabossé)
        pts.append((cx + rr * math.cos(a), cy + 0.93 * rr * math.sin(a)))
    d.polygon(pts, fill=255)
    # la queue : elle monte, se penche, et finit en boucle (des disques de plus en plus petits le long du trait)
    haut = cy - 0.93 * r
    P0, P1, P2 = (cx - 4, haut + 16), (cx - 10, haut - 78), (cx + 44, haut - 88)
    trait = [((1 - t) ** 2 * P0[0] + 2 * (1 - t) * t * P1[0] + t * t * P2[0], (1 - t) ** 2 * P0[1] + 2 * (1 - t) * t * P1[1] + t * t * P2[1]) for t in np.linspace(0, 1, 60)]
    trait += [(cx + 44 + 24 * math.sin(a_), haut - 64 - 24 * math.cos(a_)) for a_ in np.linspace(0, 1.55 * math.pi, 60)]
    for k, (x_, y_) in enumerate(trait):
        g = 17 - 10 * k / len(trait)
        d.ellipse([x_ - g, y_ - g, x_ + g, y_ + g], fill=255)
    m = m.filter(ImageFilter.GaussianBlur(1.2))
    a = np.asarray(m, np.float32) / 255.0
    # transparent : la silhouette noire, avec un liseré clair (le site met l'aura derrière)
    bord = np.asarray(m.filter(ImageFilter.GaussianBlur(7)), np.float32) / 255.0
    lisere = np.clip((a - bord) * 3.2, 0, 1)
    rgb = np.stack([0.04 + 0.9 * lisere, 0.03 + 0.85 * lisere, 0.06 + 0.9 * lisere], -1)
    out = np.dstack([rgb, a])
    Image.fromarray(np.round(np.clip(out, 0, 1) * 255).astype(np.uint8), "RGBA").resize((400, 400), Image.LANCZOS).save(f"{IMG}/mystere.webp", quality=90, alpha_quality=95, method=6)
    # la carte pour Discord : la silhouette devant des rayons, sur fond de nuit
    y, x = np.mgrid[0:C, 0:C].astype(np.float32)
    dx, dy = x - cx, y - cy
    dist = np.hypot(dx, dy) / C
    ang = np.arctan2(dy, dx)
    rayons = (0.5 + 0.5 * np.cos(ang * 14 + 0.4)) ** 3 * np.clip(1.25 - dist * 1.9, 0, 1)
    halo = np.exp(-(dist / 0.30) ** 2)
    fond = np.stack([0.07 + 0.30 * halo + 0.20 * rayons, 0.035 + 0.16 * halo + 0.10 * rayons, 0.11 + 0.36 * halo + 0.24 * rayons], -1)
    lueur = np.asarray(m.filter(ImageFilter.GaussianBlur(22)), np.float32) / 255.0
    fond += np.stack([0.75, 0.55, 0.95], 0)[None, None, :] * (np.clip(lueur - a, 0, 1) * 1.5)[..., None]
    carte = fond * (1 - a[..., None]) + rgb * a[..., None]
    im = Image.fromarray(np.round(np.clip(carte, 0, 1) * 255).astype(np.uint8), "RGB")
    dd = ImageDraw.Draw(im)
    try:
        from PIL import ImageFont
        police = ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf", 230)
        dd.text((cx, cy + 6), "?", font=police, fill=(235, 215, 255), anchor="mm")
    except Exception:
        pass
    im.resize((720, 720), Image.LANCZOS).save(f"{IMG}/mystere.jpg", quality=86)
    print("mystère fait")


if "--mystere" in sys.argv:
    mystere()
