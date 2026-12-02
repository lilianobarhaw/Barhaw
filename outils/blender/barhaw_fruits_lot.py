# Un fruit du démon construit et rendu par un Blender À PART, sans fenêtre (le fichier ouvert de Liliano n'est pas touché) :
#   blender -b --factory-startup --python barhaw_fruits_lot.py -- essai|tour <fruit> [images de l'essai, ex. 0,30,54,78]
# essai : quelques vues en petit (rendus\fruits\<fruit>-essai\) ; tour : les 96 vues en 840 px + le zip. Le bilan :
# rendus\fruits\<fruit>-<mode>.bilan.json
import bpy, sys, os, json, time, traceback
ICI = os.path.dirname(os.path.abspath(__file__))
if ICI not in sys.path:
    sys.path.append(ICI)
args = sys.argv[sys.argv.index("--") + 1:]
mode, fruit = args[0], args[1]
DOSSIER = os.path.join(os.path.expanduser("~"), "Documents", "Barhaw-3D", "rendus", "fruits")
os.makedirs(DOSSIER, exist_ok=True)
bilan_f = os.path.join(DOSSIER, f"{fruit}-{mode}.bilan.json")
t0 = time.time()
with open(bilan_f, "w", encoding="utf-8") as f:
    json.dump({"fruit": fruit, "mode": mode, "etape": "parti"}, f)
try:
    import barhaw_fruits_v1 as F
    import barhaw_fruits_v2 as G
    import barhaw_fruits_v3 as H
    try:
        import barhaw_fruits_v4 as I4
    except ImportError:
        I4 = None
    try:
        import barhaw_fruits_v5 as J5      # (le lot 4)
    except ImportError:
        J5 = None
    try:
        import barhaw_fruits_v6 as K6      # (le lot 5)
    except ImportError:
        K6 = None
    c = F.construire(fruit)
    if mode == "essai":
        images = [int(x) for x in args[2].split(",")] if len(args) > 2 else [0, 30, 54, 78]
        b = F.tour(fruit, n=96, taille=(520, 520), echantillons=40, images=images, nom=fruit + "-essai", archive=False)
    else:
        ech = int(args[2]) if len(args) > 2 and args[2].isdigit() else 64   # (tour <fruit> [échantillons])
        b = F.tour(fruit, n=96, taille=(840, 840), echantillons=ech)
    res = {"fruit": fruit, "mode": mode, "etape": "fini", "ok": not b.get("erreurs"), "version": getattr(H, "VERSION", "?"), "construit": c, "tour": {k: b.get(k) for k in ("fait", "sur", "temps", "erreurs", "octets")}, "temps": round(time.time() - t0, 1)}
except Exception:
    res = {"fruit": fruit, "mode": mode, "etape": "fini", "ok": False, "erreur": traceback.format_exc()[-1800:], "temps": round(time.time() - t0, 1)}
with open(bilan_f, "w", encoding="utf-8") as f:
    json.dump(res, f)
