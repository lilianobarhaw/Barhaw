# Ce que la page du site montre d'un fruit, dans la SALLE DES FRUITS :
#   videos/fruits/<id>-boucle.mp4  la salle où le fruit flotte et tourne : 8 s en boucle à 24 images/s (boucle.py), en 720
#   img/fruits/<id>-scene.jpg      son image fixe (la première de la boucle : en attendant la vidéo)
#   img/fruits/<id>.webp           l'affiche (fond transparent : le Grimoire, « Ton pouvoir ») ; celle d'une relique
#                                  (img/techniques/) est cadrée serré sur l'objet : la roue de la roulette, les cases
#   img/fruits/<id>.jpg            la carte pour Discord (une image de la révélation)
#   videos/fruits/<id>.mp4         la révélation, en 720
#   python3 site_salle.py <dossier du site> <fruit> [<fruit>…] [--mystere]   (--mystere : la salle d'un fruit inconnu)
import sys, os, subprocess
import numpy as np
from PIL import Image
import compo
from compo import Salle, tonemap
import web


def en_webp(img, chemin, q=80):
    Image.fromarray(np.round(np.clip(img, 0, 1) * 255).astype(np.uint8)).save(chemin, quality=q, method=6)


def affiche_serree(im, cote, part=0.7):
    """L'affiche d'une relique : cadrée serré sur l'objet (dans son tour, il est petit au milieu de l'image), pour la
    roue de la roulette et les cases du site. Le cadre suit le gros de l'objet : ses étincelles au loin ne comptent pas."""
    a = np.asarray(im, np.float32)[..., 3]
    if a.sum() <= 0:
        return web.propre(im, cote)
    def bornes(v):
        c = np.cumsum(v) / v.sum()
        return int(np.searchsorted(c, 0.004)), int(np.searchsorted(c, 0.996)) + 1
    x0, x1 = bornes(a.sum(0))
    y0, y1 = bornes(a.sum(1))
    c = max(x1 - x0, y1 - y0) / part
    cx, cy = (x0 + x1) / 2, (y0 + y1) / 2
    return web.propre(im.crop((int(round(cx - c / 2)), int(round(cy - c / 2)), int(round(cx + c / 2)), int(round(cy + c / 2)))), cote)


def boucle(fruit, IMG, VID, src_dossier="sortie"):
    src = f"{src_dossier}/{fruit}-boucle.mp4"
    subprocess.run(["ffmpeg", "-y", "-v", "error", "-i", src, "-frames:v", "1", "-vf", "scale=720:720:flags=lanczos", "-q:v", "3", f"{IMG}/{fruit}-scene.jpg"], check=True)
    tmp = f"{VID}/{fruit}-boucle.tmp.mp4"
    # (une image clé toutes les 12 : au doigt, on se déplace dans la vidéo sans attendre)
    subprocess.run(["ffmpeg", "-y", "-v", "error", "-i", src, "-vf", "scale=720:720:flags=lanczos", "-c:v", "libx264", "-crf", "25", "-preset", "slow", "-g", "12", "-keyint_min", "12",
                    "-sc_threshold", "0", "-pix_fmt", "yuv420p", "-profile:v", "high", "-an", "-movflags", "+faststart", tmp], check=True)
    os.replace(tmp, f"{VID}/{fruit}-boucle.mp4")


def video(fruit, IMG, VID, src_dossier="sortie"):
    src = f"{src_dossier}/{fruit}.mp4"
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
    for fr in [x for x in sys.argv[2:] if not x.startswith("--")]:
        dossier = "techniques" if compo.FRUITS[fr].get("genre") == "technique" else "fruits"
        IMG, VID = f"{SITE}/img/{dossier}", f"{SITE}/videos/{dossier}"
        os.makedirs(IMG, exist_ok=True)
        os.makedirs(VID, exist_ok=True)
        vue = web.cadres(fr)[0]
        (affiche_serree(vue, web.AFFICHE) if dossier == "techniques" else web.propre(vue, web.AFFICHE)).save(f"{IMG}/{fr}.webp", quality=88, alpha_quality=90, method=6)
        if os.path.exists(f"sortie/{fr}.mp4"):
            video(fr, IMG, VID)
        boucle(fr, IMG, VID)
        ko = lambda p: round(os.path.getsize(p) / 1024)
        print(fr, "boucle", ko(f"{VID}/{fr}-boucle.mp4"), "ko ; image fixe", ko(f"{IMG}/{fr}-scene.jpg"), "ko ; carte", ko(f"{IMG}/{fr}.jpg"), "ko ; révélation", ko(f"{VID}/{fr}.mp4"), "ko", flush=True)
    if "--mystere" in sys.argv:
        mystere(f"{SITE}/img/fruits")
    print("ok")
