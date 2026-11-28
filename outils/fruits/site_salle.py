# Ce que la page du site montre d'un fruit, dans la SALLE DES FRUITS :
#   img/fruits/<id>-salle.webp    la salle éclairée par ce fruit (le piédestal, la pierre gravée), SANS le fruit
#   img/fruits/<id>-lueur.webp    le surplus de lueur des signes (le site le fait respirer par-dessus, en « screen »)
#   img/fruits/<id>-tourne.webp   le fruit qui tourne : 48 vues recadrées serré, 8 par ligne
#   img/fruits/<id>.webp          l'affiche (fond transparent : le Grimoire, « Ton pouvoir »)
#   img/fruits/<id>.jpg           la carte pour Discord (une image de la révélation)
#   videos/fruits/<id>.mp4        la révélation, en 720
#   img/fruits/scene.json         où poser chaque fruit (en pixels d'une image de 1080), la taille des vues
#   python3 site_salle.py <dossier du site> <fruit> [<fruit>…] [--mystere]
import sys, os, json, subprocess
import numpy as np
import cv2
from PIL import Image
import compo
from compo import Salle, tonemap, L, CX, CY, ECH_FRUIT, AJUST
import web

VUES, COLONNES, CELLULE_MAX = 48, 8, 430


def en_webp(img, chemin, q=80):
    Image.fromarray(np.round(np.clip(img, 0, 1) * 255).astype(np.uint8)).save(chemin, quality=q, method=6)


def salle(fruit, IMG):
    S = Salle(fruit)
    base = S.fond(t=0.6, fruit=1.0, ciel=1.0, feux=1.0, signes=0.55, sceau=0.6, pied=0.75)
    fort = S.fond(t=0.6, fruit=1.0, ciel=1.0, feux=1.0, signes=1.35, sceau=1.4, pied=1.3)
    a, b = tonemap(base), tonemap(fort)
    en_webp(a, f"{IMG}/{fruit}-salle.webp", 80)
    # le surplus, pour un mélange « screen » : s = 1 - (1 - b) / (1 - a)
    s = np.clip(1 - (1 - np.clip(b, 0, 0.995)) / np.maximum(1 - a, 0.005), 0, 1)
    en_webp(s, f"{IMG}/{fruit}-lueur.webp", 74)


def tourne(fruit, IMG):
    ims = web.cadres(fruit)
    vues = [np.asarray(ims[k * 2], np.float32) / 255.0 for k in range(VUES)]
    # le cadre qui contient le fruit dans toutes les vues (avec une marge)
    a = np.max([v[..., 3] for v in vues], axis=0)
    ys, xs = np.where(a > 0.02)
    m = 10
    x0, x1 = max(0, xs.min() - m), min(840, xs.max() + 1 + m)
    y0, y1 = max(0, ys.min() - m), min(840, ys.max() + 1 + m)
    bw, bh = x1 - x0, y1 - y0
    ax, ay, ae = AJUST.get(fruit, (0, 0, 1.0))
    k = ECH_FRUIT * ae                         # (une vue de 840 → la salle de 1080)
    f = min(1.0, CELLULE_MAX / max(bw, bh), 0.80)
    cw, ch = int(round(bw * f)), int(round(bh * f))
    lignes = VUES // COLONNES
    planche = Image.new("RGBA", (COLONNES * cw, lignes * ch), (0, 0, 0, 0))
    for i, v in enumerate(vues):
        im = Image.fromarray(np.round(v * 255).astype(np.uint8), "RGBA").crop((x0, y0, x1, y1)).resize((cw, ch), Image.LANCZOS)
        q = np.asarray(im, np.float32) / 255.0
        al = np.clip((q[..., 3] - 0.03) / 0.97, 0, 1)
        q[..., :3] *= (al > 0)[..., None]
        q[..., 3] = al
        planche.paste(Image.fromarray(np.round(q * 255).astype(np.uint8), "RGBA"), ((i % COLONNES) * cw, (i // COLONNES) * ch))
    planche.save(f"{IMG}/{fruit}-tourne.webp", quality=80, alpha_quality=85, method=6)
    cadre = [round(CX - k * 420 + ax + k * x0, 1), round(CY - k * 420 + ay + k * y0, 1), round(k * bw, 1), round(k * bh, 1)]
    return {"cadre": cadre, "cellule": [cw, ch]}


def video(fruit, IMG, VID):
    src = f"sortie/{fruit}.mp4"
    subprocess.run(["ffmpeg", "-y", "-v", "error", "-ss", "4.3", "-i", src, "-frames:v", "1", "-vf", "scale=720:720:flags=lanczos", "-q:v", "3", f"{IMG}/{fruit}.jpg"], check=True)
    tmp = f"{VID}/{fruit}.tmp.mp4"
    subprocess.run(["ffmpeg", "-y", "-v", "error", "-i", src, "-vf", "scale=720:720:flags=lanczos", "-c:v", "libx264", "-crf", "24", "-preset", "slow", "-pix_fmt", "yuv420p",
                    "-profile:v", "high", "-movflags", "+faststart", "-c:a", "aac", "-b:a", "128k", "-ar", "48000", tmp], check=True)
    os.replace(tmp, f"{VID}/{fruit}.mp4")


def mystere(IMG):
    """La salle quand le fruit est encore un mystère : une lumière pâle, violette, les signes à peine allumés."""
    compo.FRUITS["_mystere"] = {"numero": 0, "nom": "?", "pouvoir": "", "type": "", "rarete": "commun", "teinte": (0.62, 0.50, 1.0), "fond": (0.1, 0.05, 0.2)}
    S = Salle("_mystere")
    img = S.fond(t=0.6, fruit=0.55, ciel=0.8, feux=0.9, signes=0.35, sceau=0.45, pied=0.5)
    en_webp(tonemap(img), f"{IMG}/mystere-salle.webp", 78)


if __name__ == "__main__":
    SITE = sys.argv[1]
    IMG, VID = f"{SITE}/img/fruits", f"{SITE}/videos/fruits"
    os.makedirs(IMG, exist_ok=True)
    os.makedirs(VID, exist_ok=True)
    chemin = f"{IMG}/scene.json"
    try:
        scene = json.load(open(chemin))
    except Exception:
        scene = {}
    scene.setdefault("vues", VUES)
    scene.setdefault("colonnes", COLONNES)
    scene.setdefault("cote", L)
    scene.setdefault("fruits", {})
    # où va le fruit quand c'est un mystère (la silhouette, carrée) : le cadre moyen
    scene["mystere"] = [round(CX - 250), round(CY - 262), 500, 500]
    for fr in [x for x in sys.argv[2:] if not x.startswith("--")]:
        salle(fr, IMG)
        scene["fruits"][fr] = tourne(fr, IMG)
        web.propre(web.cadres(fr)[0], web.AFFICHE).save(f"{IMG}/{fr}.webp", quality=88, alpha_quality=90, method=6)
        if os.path.exists(f"sortie/{fr}.mp4"):
            video(fr, IMG, VID)
        ko = lambda p: round(os.path.getsize(p) / 1024)
        print(fr, "salle", ko(f"{IMG}/{fr}-salle.webp"), "ko ; lueur", ko(f"{IMG}/{fr}-lueur.webp"), "ko ; tour", ko(f"{IMG}/{fr}-tourne.webp"), "ko",
              scene["fruits"][fr]["cellule"], "; carte", ko(f"{IMG}/{fr}.jpg"), "ko ; vidéo", ko(f"{VID}/{fr}.mp4"), "ko", flush=True)
    if "--mystere" in sys.argv:
        mystere(IMG)
    json.dump(scene, open(chemin, "w"), ensure_ascii=False, separators=(",", ":"))
    print("ok")
