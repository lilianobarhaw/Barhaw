# Après les rendus Blender des mascottes (Nala et Simba) : les images du site, les emotes et l'image principale.
#   python3 mascottes_images.py <dossier des rendus> <dossier du site> <dossier de sortie>
import sys, os, json, zipfile
import numpy as np
from PIL import Image, ImageFilter, ImageEnhance

src, site, out = sys.argv[1], sys.argv[2], sys.argv[3]
os.makedirs(out, exist_ok=True)
dst = os.path.join(site, "img", "chats")
os.makedirs(dst, exist_ok=True)
POSES = {"face": ("ouvert", "face"), "gauche": ("ouvert", "gauche"), "droite": ("ouvert", "droite"),
         "dodo": ("dodo", "face"), "content": ("content", "face"), "choc": ("choc", "face")}
infos = {}


def charger(nom):
    p = os.path.join(src, nom)
    return Image.open(p).convert("RGBA") if os.path.exists(p) else None


for chat in ("nala", "simba"):
    ims = {k: charger(f"sprite-{chat}-{e}-{a}.png") for k, (e, a) in POSES.items()}
    ims = {k: v for k, v in ims.items() if v is not None}
    if not ims:
        continue
    boites = [im.getchannel("A").point(lambda v: 255 if v > 10 else 0).getbbox() for im in ims.values()]
    x0 = max(0, min(b[0] for b in boites) - 6)
    y0 = max(0, min(b[1] for b in boites) - 6)
    x1 = max(b[2] for b in boites) + 6
    y1 = max(b[3] for b in boites) + 4
    face = ims.get("face") or next(iter(ims.values()))
    # la ligne où les pattes touchent le sol (z = 0), calculée avec la caméra des sprites
    import math
    cam_z, cible_z, dist, demi = 1.05, 0.74, 6.2, math.radians(17.5 / 2)
    avant = math.atan2(cam_z - cible_z, dist)
    sol = math.atan2(cam_z, dist - 0.25)   # le devant des pattes avant
    y_sol = (0.5 + 0.5 * math.tan(sol - avant) / math.tan(demi)) * face.size[1]
    pieds = (y_sol - y0) / (y1 - y0)
    H = 320
    W = round((x1 - x0) * H / (y1 - y0))
    def ombre_douce(c):
        """L'ombre au sol (semi-transparente) s'efface en ovale : pas de bord droit coupé par le cadrage."""
        a = np.asarray(c).astype(np.float32)
        h, w = a.shape[:2]
        yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
        cx = w / 2
        y_sol = pieds * h
        f = 1 - np.clip((((xx - cx) / (w * 0.44)) ** 2 + ((yy - y_sol) / (h * 0.09)) ** 2 - 0.35) / 0.65, 0, 1)
        bas = yy > y_sol - h * 0.06
        ombre = (a[:, :, 3] < 245) & bas
        a[:, :, 3] = np.where(ombre, a[:, :, 3] * f, a[:, :, 3])
        return Image.fromarray(a.astype(np.uint8), "RGBA")

    for k, im in ims.items():
        c = ombre_douce(im.crop((x0, y0, x1, y1))).resize((W, H), Image.LANCZOS)
        c.save(os.path.join(dst, f"{chat}-{k}.webp"), "WEBP", quality=86, method=6)
    infos[chat] = dict(pieds=round(pieds, 3), rapport=round(W / H, 3))
    # l'image « merch » : le chat seul, grand, fond transparent
    face.crop((x0, y0, x1, y1)).save(os.path.join(out, f"{chat.capitalize()} mascotte (fond transparent).png"))
    # les emotes : la tête en gros plan
    noms = {"face": "salut" if chat == "nala" else "malin", "dodo": "dodo", "content": "content", "choc": "choc"}
    for k, nom_e in noms.items():
        if k not in ims:
            continue
        im = ims[k]
        al = np.asarray(im.getchannel("A")) / 255.0
        rows = np.where((al > 0.6).sum(axis=1) > 3)[0]
        haut, bas = rows.min(), rows.max()
        hc = bas - haut
        bande = al[haut:haut + int(hc * 0.5)]
        cols = np.where((bande > 0.6).sum(axis=0) > 3)[0]
        cx = (cols.min() + cols.max()) / 2
        cote = int(hc * 0.6)
        cy = haut + int(hc * 0.27)
        boite = (int(cx - cote / 2), int(cy - cote / 2), int(cx + cote / 2), int(cy + cote / 2))
        tete = im.crop(boite)
        for t in (112, 56, 28):
            e = tete.resize((t, t), Image.LANCZOS)
            if t <= 56:
                e = ImageEnhance.Sharpness(e).enhance(1.6)
            e.save(os.path.join(out, f"emote-{chat}-{nom_e}-{t}.png"))

# l'arbre à chats : plateforme et poteau
pl = charger("arbre-plateforme.png")
if pl:
    b = pl.getchannel("A").point(lambda v: 255 if v > 10 else 0).getbbox()
    c = pl.crop(b)
    w, h = c.size
    haut = next(y for y in range(h) if (np.asarray(c.getchannel("A"))[y] > 128).sum() > 3)
    centre = (haut + w * 0.121) / h
    c = c.resize((328, round(h * 328 / w)), Image.LANCZOS)
    c.save(os.path.join(dst, "arbre-plateforme.webp"), "WEBP", quality=86, method=6)
    infos["plateforme"] = dict(rapport=round(c.size[0] / c.size[1], 3), centre_dessus=round(centre, 3))
po = charger("arbre-poteau.png")
if po:
    b = po.getchannel("A").point(lambda v: 255 if v > 10 else 0).getbbox()
    c = po.crop((b[0], 0, b[2], po.size[1]))
    c = c.resize((88, round(c.size[1] * 88 / c.size[0])), Image.LANCZOS)
    c.save(os.path.join(dst, "arbre-poteau.webp"), "WEBP", quality=84, method=6)
    infos["poteau"] = dict(taille=c.size)

# l'image principale : un peu de halo sur les lumières, un léger vignettage
film = charger("film-final.png")
if film:
    rgb = film.convert("RGB")
    a = np.asarray(rgb).astype(np.float32) / 255.0
    lum = a.mean(axis=2)
    eclat = np.clip((lum - 0.72) / 0.28, 0, 1)[:, :, None] * a
    halo = np.asarray(Image.fromarray((eclat * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(rgb.size[0] * 0.012))).astype(np.float32) / 255.0
    halo2 = np.asarray(Image.fromarray((eclat * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(rgb.size[0] * 0.004))).astype(np.float32) / 255.0
    a = 1 - (1 - a) * (1 - np.clip(halo * 0.55 + halo2 * 0.35, 0, 1))
    H, W = lum.shape
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
    d = np.sqrt(((xx - W / 2) / (W / 2)) ** 2 + ((yy - H / 2) / (H / 2)) ** 2)
    a *= (1 - 0.22 * np.clip((d - 0.55) / 0.75, 0, 1) ** 1.6)[:, :, None]
    fin = Image.fromarray((np.clip(a, 0, 1) * 255).astype(np.uint8))
    fin.save(os.path.join(out, "Nala et Simba (mascottes Barhaw).jpg"), quality=94)
    fin.save(os.path.join(out, "Nala et Simba (mascottes Barhaw).png"))

z = os.path.join(out, "Emotes Nala et Simba.zip")
with zipfile.ZipFile(z, "w", zipfile.ZIP_DEFLATED) as zf:
    for f in sorted(os.listdir(out)):
        if f.startswith("emote-"):
            zf.write(os.path.join(out, f), f)
print(json.dumps(infos, indent=1))
