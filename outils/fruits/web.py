# les images d'un fruit pour le site : l'affiche (img/fruits/<id>.webp) et la planche du tour (img/fruits/<id>-tour.webp :
# 48 vues, 8 par ligne), tirées du tour rendu dans Blender (images/<fruit>/000.png… sur fond transparent).
#   python3 web.py <fruit> [dossier de sortie]
import sys, os, zipfile
import numpy as np
from PIL import Image

VUES, COLONNES, COTE, AFFICHE = 48, 8, 360, 400


def cadres(fruit):
    d = f"images/{fruit}"
    if not os.path.isdir(d) or len(os.listdir(d)) < 96:
        os.makedirs(d, exist_ok=True)
        with zipfile.ZipFile(f"/mnt/user-data/uploads/Barhaw-3D/rendus/fruits/{fruit}.zip") as z:
            z.extractall(d)
    return [Image.open(f"{d}/{i:03d}.png").convert("RGBA") for i in range(96)]


def propre(im, cote):
    """Réduit, et vide ce qui est presque transparent (le bruit du rendu pèse lourd dans le fichier)."""
    a = np.asarray(im.resize((cote, cote), Image.LANCZOS), np.float32) / 255.0
    alpha = np.clip((a[..., 3] - 0.03) / 0.97, 0, 1)
    a[..., :3] *= (alpha > 0)[..., None]
    a[..., 3] = alpha
    return Image.fromarray(np.round(a * 255).astype(np.uint8), "RGBA")


def fabriquer(fruit, sortie, vue=0):
    os.makedirs(sortie, exist_ok=True)
    ims = cadres(fruit)
    propre(ims[vue], AFFICHE).save(f"{sortie}/{fruit}.webp", quality=88, alpha_quality=90, method=6)
    lignes = VUES // COLONNES
    planche = Image.new("RGBA", (COLONNES * COTE, lignes * COTE), (0, 0, 0, 0))
    for k in range(VUES):
        planche.paste(propre(ims[k * 2], COTE), ((k % COLONNES) * COTE, (k // COLONNES) * COTE))
    planche.save(f"{sortie}/{fruit}-tour.webp", quality=76, alpha_quality=80, method=5)
    return os.path.getsize(f"{sortie}/{fruit}.webp"), os.path.getsize(f"{sortie}/{fruit}-tour.webp")


if __name__ == "__main__":
    fruit = sys.argv[1]
    sortie = sys.argv[2] if len(sys.argv) > 2 else "web"
    vue = int(sys.argv[3]) if len(sys.argv) > 3 else 0
    a, t = fabriquer(fruit, sortie, vue)
    print(fruit, "affiche", round(a / 1024), "ko ; tour", round(t / 1024), "ko")
