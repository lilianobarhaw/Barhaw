# Les planches d'effets (rendues dans Blender, barhaw_attaques_v1.py) rangées en atlas WebP pour le site :
#   img/battle/effets/<nom>.webp (grande) et <nom>-petit.webp (moitié, pour les téléphones), + img/battle/effets/effets.json
#   python3 atlas_attaques.py <dossier des rendus (un sous-dossier de PNG par planche)> <dossier du site>
# Une planche = des images carrées en grille (8 colonnes ; 4 pour l'éclair), lues de gauche à droite puis de haut en bas.
# fond « noir » : à ajouter en lumière (blending additif) ; « transparent » : à poser par-dessus (alpha).
# Le manifeste dit où est le point d'ancrage (là où l'effet touche) dans l'image, en fraction de la largeur et de la hauteur.
import json, os, sys
import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter

R = sys.argv[1]
SITE = sys.argv[2]
SORTIE = os.path.join(SITE, "img", "battle", "effets")
os.makedirs(SORTIE, exist_ok=True)
# (comme PLANCHES dans le script Blender : cadre (m), centre visé (x, z), ancre (x, z) = le point d'impact)
P = {
    "flamme": {"fond": "noir", "cadre": 2.6, "centre": (0, 1.1), "ancre": (0, 0.0), "boucle": True, "ips": 30},
    "explosion": {"fond": "transparent", "cadre": 3.4, "centre": (0, 0.2), "ancre": (0, 0.15), "boucle": False, "ips": 32},
    "fumee": {"fond": "transparent", "cadre": 3.6, "centre": (0, 0.1), "ancre": (0, 0.0), "boucle": False, "ips": 24},
    "eclair": {"fond": "noir", "cadre": 2.6, "centre": (0, 0.05), "ancre": (0, -1.12), "boucle": True, "ips": 15, "colonnes": 4, "lueur": (0.5, 0.66, 1.0)},
    "glace": {"fond": "transparent", "cadre": 3.0, "centre": (0, 0.0), "ancre": (0, -0.95), "boucle": False, "ips": 30},
    "lave": {"fond": "transparent", "cadre": 3.4, "centre": (0, 0.1), "ancre": (0, -1.25), "boucle": False, "ips": 30},
    "lumiere": {"fond": "noir", "cadre": 2.4, "centre": (0, 0.0), "ancre": (0, 0.0), "boucle": False, "ips": 26, "lueur": (1.0, 0.82, 0.55)},
}


def lueur(rgb, teinte, forte=0.55, large=0.32, s1=3.0, s2=10.0):
    """Une lueur douce autour de ce qui brille (pour les planches en lumière)."""
    lum = rgb.max(axis=-1)
    g1 = gaussian_filter(lum, s1)
    g2 = gaussian_filter(lum, s2)
    halo = (g1 * forte + g2 * large)[..., None] * np.array(teinte, np.float32)
    return np.clip(rgb + halo, 0, 1)


def bords(taille, frac=0.045):
    """Un masque qui s'éteint doucement près des bords de chaque image : ce qui sort du cadre (un rayon, une
    goutte de lave) ne laisse pas de trait net sur le site."""
    f = np.clip(np.minimum(np.arange(taille) + 0.5, taille - np.arange(taille) - 0.5) / (taille * frac), 0, 1)
    s = f * f * (3 - 2 * f)
    return np.outer(s, s).astype(np.float32)


manifeste = {}
for nom, p in P.items():
    fs = sorted(f for f in os.listdir(os.path.join(R, nom)) if f.endswith(".png"))
    n = len(fs)
    col = p.get("colonnes", 8)
    lig = (n + col - 1) // col
    premiere = Image.open(os.path.join(R, nom, fs[0]))
    t = premiere.size[0]
    alpha = p["fond"] == "transparent"
    for suffixe, taille in (("", t), ("-petit", t // 2)):
        atlas = Image.new("RGBA" if alpha else "RGB", (col * taille, lig * taille), (0, 0, 0, 0) if alpha else (0, 0, 0))
        for k, f in enumerate(fs):
            im = Image.open(os.path.join(R, nom, f)).convert("RGBA" if alpha else "RGB")
            a = np.asarray(im, np.float32) / 255
            if p.get("lueur") and not alpha:
                a = lueur(a, p["lueur"])
            m = bords(a.shape[0])
            if alpha:
                a[..., 3] *= m
            else:
                a *= m[..., None]
            im = Image.fromarray((a * 255 + 0.5).astype(np.uint8))
            if taille != t:
                im = im.resize((taille, taille), Image.LANCZOS)
            atlas.paste(im, ((k % col) * taille, (k // col) * taille))
        chemin = os.path.join(SORTIE, f"{nom}{suffixe}.webp")
        if alpha:
            atlas.save(chemin, "WEBP", quality=86, alpha_quality=90, method=6)
        else:
            atlas.save(chemin, "WEBP", quality=86, method=6)
    cx, cz = p["centre"]
    ax, az = p["ancre"]
    cadre = p["cadre"]
    manifeste[nom] = {
        "fichier": f"/img/battle/effets/{nom}.webp", "petit": f"/img/battle/effets/{nom}-petit.webp",
        "images": n, "colonnes": col, "lignes": lig, "fond": p["fond"], "boucle": p["boucle"], "ips": p["ips"],
        # l'ancre dans l'image (0 → 1, de gauche à droite et de BAS en haut) et la taille de l'image en mètres de Blender
        "ancre": [round(0.5 + (ax - cx) / cadre, 4), round(0.5 + (az - cz) / cadre, 4)], "cadre": cadre,
    }
    print(f"{nom:10s} {n:3d} images · {col}×{lig} · {os.path.getsize(os.path.join(SORTIE, nom + '.webp')) // 1024} Ko (petit {os.path.getsize(os.path.join(SORTIE, nom + '-petit.webp')) // 1024} Ko)")
json.dump({"version": 1, "planches": manifeste}, open(os.path.join(SORTIE, "effets.json"), "w"), ensure_ascii=False, indent=1)
print("ok", SORTIE)
