# Un fruit du démon construit et rendu par un Blender À PART, sans fenêtre (le fichier ouvert de Liliano n'est pas touché) :
#   blender -b --factory-startup --python barhaw_fruits_lot.py -- essai|tour <fruit> [images de l'essai, ex. 0,30,54,78 | échantillons [reprise]]
# (<fruit> : un fruit, ou la relique d'une technique : observation, armement, rois, rokushiki, sabres…)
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
    # les lots suivants et les reliques des techniques : ceux qui sont là (un module absent n'est pas une erreur)
    import importlib
    for module in ("barhaw_fruits_v4", "barhaw_fruits_v5", "barhaw_fruits_v6", "barhaw_fruits_v7", "barhaw_fruits_v8", "barhaw_fruits_v9", "barhaw_reliques_v1"):
        try:
            importlib.import_module(module)
        except ModuleNotFoundError as e:
            if e.name != module:
                raise
    c = F.construire(fruit)
    if mode == "essai":
        images = [int(x) for x in args[2].split(",")] if len(args) > 2 else [0, 30, 54, 78]
        b = F.tour(fruit, n=96, taille=(520, 520), echantillons=40, images=images, nom=fruit + "-essai", archive=False)
    else:
        ech = int(args[2]) if len(args) > 2 and args[2].isdigit() else 64   # (tour <fruit> [échantillons] [reprise])
        dossier, manque = os.path.join(DOSSIER, fruit), None
        if "reprise" in args[2:] and os.path.isdir(dossier):
            # un tour interrompu : on garde ses images (sauf la dernière, peut-être incomplète) et on ne rend que celles qui manquent
            la = sorted((x for x in os.listdir(dossier) if x.endswith(".png")), key=lambda x: os.path.getmtime(os.path.join(dossier, x)))
            if la:
                os.remove(os.path.join(dossier, la[-1]))
            faites = {int(x[:3]) for x in la[:-1]}
            manque = [i for i in range(96) if i not in faites]
        b = F.tour(fruit, n=96, taille=(840, 840), echantillons=ech, images=manque)
        if manque is not None and not b.get("erreurs"):
            import zipfile
            z = os.path.join(DOSSIER, fruit + ".zip")
            with zipfile.ZipFile(z, "w", zipfile.ZIP_STORED) as a:
                for i in range(96):
                    a.write(os.path.join(dossier, f"{i:03d}.png"), f"{i:03d}.png")
            b["octets"], b["fait"], b["sur"] = os.path.getsize(z), 96, 96
    res = {"fruit": fruit, "mode": mode, "etape": "fini", "ok": not b.get("erreurs"), "version": getattr(H, "VERSION", "?"), "construit": c, "tour": {k: b.get(k) for k in ("fait", "sur", "temps", "erreurs", "octets")}, "temps": round(time.time() - t0, 1)}
except Exception:
    res = {"fruit": fruit, "mode": mode, "etape": "fini", "ok": False, "erreur": traceback.format_exc()[-1800:], "temps": round(time.time() - t0, 1)}
with open(bilan_f, "w", encoding="utf-8") as f:
    json.dump(res, f)
