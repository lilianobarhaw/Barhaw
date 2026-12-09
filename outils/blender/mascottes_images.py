# Après les rendus Blender des mascottes (Nala et Simba) : les images du site, les emotes et l'image principale.
#   python3 mascottes_images.py <dossier des rendus> <dossier du site> <dossier de sortie>
# Les poses de saut (saut-<chat>-<pose>-<angle>.png) sont découpées à la même échelle que les sprites assis, et leur
# place par rapport au chat assis va dans img/chats/sauts.json (le site pose l'image de saut par-dessus, au bon endroit).
# Le cadrage des sprites assis est gardé dans mascottes_cadres.json : on peut refaire les sauts sans refaire les assis.
import sys, os, json, zipfile, math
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


f_cadres = os.path.join(os.path.dirname(os.path.abspath(__file__)), "mascottes_cadres.json")
cadres = json.load(open(f_cadres, encoding="utf-8")) if os.path.exists(f_cadres) else {}
sauts = {}
H = 320


def ombre_douce(c, y_rel):
    """L'ombre au sol (semi-transparente) s'efface en ovale : pas de bord droit coupé par le cadrage.
    y_rel : la ligne du sol, en fraction de la hauteur de l'image."""
    a = np.asarray(c).astype(np.float32)
    h, w = a.shape[:2]
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    cx = w / 2
    y_sol = y_rel * h
    f = 1 - np.clip((((xx - cx) / (w * 0.44)) ** 2 + ((yy - y_sol) / (h * 0.09)) ** 2 - 0.35) / 0.65, 0, 1)
    bas = yy > y_sol - h * 0.06
    ombre = (a[:, :, 3] < 245) & bas
    a[:, :, 3] = np.where(ombre, a[:, :, 3] * f, a[:, :, 3])
    return Image.fromarray(a.astype(np.uint8), "RGBA")


for chat in ("nala", "simba"):
    ims = {k: charger(f"sprite-{chat}-{e}-{a}.png") for k, (e, a) in POSES.items()}
    ims = {k: v for k, v in ims.items() if v is not None}
    taille = next(iter(ims.values())).size[1] if ims else 900
    # la ligne où les pattes touchent le sol (z = 0), calculée avec la caméra des sprites
    cam_z, cible_z, dist, demi = 1.05, 0.74, 6.2, math.radians(17.5 / 2)
    avant = math.atan2(cam_z - cible_z, dist)
    sol = math.atan2(cam_z, dist - 0.25)   # le devant des pattes avant
    y_sol = (0.5 + 0.5 * math.tan(sol - avant) / math.tan(demi)) * taille
    if ims:
        boites = [im.getchannel("A").point(lambda v: 255 if v > 10 else 0).getbbox() for im in ims.values()]
        x0 = max(0, min(b[0] for b in boites) - 6)
        y0 = max(0, min(b[1] for b in boites) - 6)
        x1 = max(b[2] for b in boites) + 6
        y1 = max(b[3] for b in boites) + 4
        cadres[chat] = [x0, y0, x1, y1, taille]
    elif chat in cadres:
        x0, y0, x1, y1, _ = cadres[chat]
    else:
        continue
    pieds = (y_sol - y0) / (y1 - y0)
    W = round((x1 - x0) * H / (y1 - y0))
    for k, im in ims.items():
        c = ombre_douce(im.crop((x0, y0, x1, y1)), pieds).resize((W, H), Image.LANCZOS)
        c.save(os.path.join(dst, f"{chat}-{k}.webp"), "WEBP", quality=86, method=6)
    if ims:
        infos[chat] = dict(pieds=round(pieds, 3), rapport=round(W / H, 3))
    # les poses de saut : même échelle que les sprites assis ; leur boîte est donnée par rapport à celle du chat assis
    # (gauche, haut, largeur : en fraction de la largeur ou de la hauteur du chat assis)
    k_ech = H / (y1 - y0)
    for pose in ("elan", "monte", "descend", "recep"):
        for angle in ("gauche", "droite", "face"):
            im = charger(f"saut-{chat}-{pose}-{angle}.png")
            if im is None:
                continue
            b = im.getchannel("A").point(lambda v: 255 if v > 10 else 0).getbbox()
            bx0, by0 = max(0, b[0] - 6), max(0, b[1] - 6)
            bx1, by1 = min(im.size[0], b[2] + 6), min(im.size[1], b[3] + 4)
            c = im.crop((bx0, by0, bx1, by1))
            if pose in ("elan", "recep"):   # posé au sol : la même ombre douce que les sprites assis
                c = ombre_douce(c, (y_sol - by0) / (by1 - by0))
            c = c.resize((round((bx1 - bx0) * k_ech), round((by1 - by0) * k_ech)), Image.LANCZOS)
            c.save(os.path.join(dst, f"{chat}-saut-{pose}-{angle}.webp"), "WEBP", quality=86, method=6)
            sauts.setdefault(chat, {})[f"{pose}-{angle}"] = [round((bx0 - x0) / (x1 - x0), 4), round((by0 - y0) / (y1 - y0), 4),
                                                              round((bx1 - bx0) / (x1 - x0), 4)]
    if not ims:
        continue
    # l'image « merch » : le chat seul, grand, fond transparent
    face = ims.get("face") or next(iter(ims.values()))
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

json.dump(cadres, open(f_cadres, "w", encoding="utf-8"), indent=1)
if sauts:
    json.dump(sauts, open(os.path.join(dst, "sauts.json"), "w", encoding="utf-8"), separators=(",", ":"))
    infos["sauts"] = {c: len(v) for c, v in sauts.items()}

z = os.path.join(out, "Emotes Nala et Simba.zip")
with zipfile.ZipFile(z, "w", zipfile.ZIP_DEFLATED) as zf:
    for f in sorted(os.listdir(out)):
        if f.startswith("emote-"):
            zf.write(os.path.join(out, f), f)
print(json.dumps(infos, indent=1))
