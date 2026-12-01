# Le petit distributeur de rendus des fruits (à coller dans le Blender ouvert, par le connecteur).
#
# À quoi il sert : on lui donne une file de rendus (« essai » ou « tour » d'un fruit) et il les lance tout seul,
# en arrière-plan, sans jamais dépasser 8 Blender à la fois. Au-delà de 8, la mémoire de la carte graphique
# (16 Go) déborde et tout devient dix fois plus lent.
#
# Il ne touche pas au fichier ouvert : chaque rendu est un autre Blender, lancé avec --factory-startup.
# Il vit dans bpy.app.driver_namespace : il disparaît quand ce Blender se ferme.
#
# Attention : ce fichier a été réécrit de mémoire le 1/12/2026 d'après celui qui a tourné ce soir-là
# (posé à la main dans Blender, jamais enregistré). À essayer sur un « essai » avant de lui confier un lot.
#
# Mettre des rendus dans la file :
#   ns = bpy.app.driver_namespace
#   ns["br_file"] += [("essai", "dragon", ()), ("tour", "dragon", ("48",))]     # 48 = échantillons (64 sans rien)
# Regarder où on en est : ns["br_nb"]() (rendus en cours), ns["br_file"] (ce qui attend), ns["br_journal"].

import json
import os
import subprocess
import time

import bpy

DOSSIER = r"C:\Users\lilia\Documents\Barhaw-3D"
SCRIPT = os.path.join(DOSSIER, "scripts", "barhaw_fruits_lot.py")
RENDUS = os.path.join(DOSSIER, "rendus", "fruits")
SANS_FENETRE = 0x08000000        # (Windows : pas de fenêtre noire à chaque lancement)

ns = bpy.app.driver_namespace
ns.setdefault("br_file", [])      # ce qui attend : (mode, fruit, plus)
ns.setdefault("br_journal", [])   # ce qui a été lancé : [heure, mode, fruit, pid]
ns.setdefault("br_recents", {})   # lancés depuis moins de 90 s : leur bilan n'est pas encore écrit
ns["br_max"] = 8


def br_lancer(mode, fruit, plus=()):
    """Lance un rendu en arrière-plan ; son journal va dans rendus\\fruits\\<fruit>-<mode>.log.txt."""
    journal = open(os.path.join(RENDUS, "%s-%s.log.txt" % (fruit, mode)), "w")
    p = subprocess.Popen([bpy.app.binary_path, "-b", "--factory-startup", "--python", SCRIPT, "--", mode, fruit, *plus],
                         stdout=journal, stderr=subprocess.STDOUT, creationflags=SANS_FENETRE)
    ns["br_recents"]["%s-%s" % (fruit, mode)] = time.time()
    ns["br_journal"].append([time.strftime("%H:%M:%S"), mode, fruit, p.pid])
    return p.pid


def br_nb():
    """Combien de rendus tournent : les bilans à l'étape « parti », plus les lancements trop récents pour en avoir un.
    (On ne compte pas avec tasklist : il met parfois plus de 10 s à répondre quand la carte graphique est pleine.)"""
    n, vus = 0, set()
    for nom in os.listdir(RENDUS):
        if not nom.endswith(".bilan.json"):
            continue
        cle = nom[:-len(".bilan.json")]
        try:
            with open(os.path.join(RENDUS, nom), encoding="utf-8") as f:
                etape = json.load(f).get("etape")
        except Exception:
            etape = "parti"            # (en cours d'écriture : on le compte, par prudence)
        if etape == "parti":
            n += 1
            vus.add(cle)
    maintenant = time.time()
    for cle, quand in list(ns["br_recents"].items()):
        if maintenant - quand > 90:
            del ns["br_recents"][cle]
        elif cle not in vus:
            n += 1
    return n


def br_tick():
    """Toutes les 6 s : s'il reste une place, lance UN rendu de la file (un seul, pour ne pas dépasser)."""
    try:
        if ns["br_file"] and br_nb() < ns["br_max"]:
            mode, fruit, plus = ns["br_file"].pop(0)
            # un vieux bilan « parti » d'un rendu coupé compterait pour toujours : on l'enlève avant de relancer
            vieux = os.path.join(RENDUS, "%s-%s.bilan.json" % (fruit, mode))
            if os.path.exists(vieux):
                os.remove(vieux)
            br_lancer(mode, fruit, tuple(plus))
    except Exception as e:
        ns["br_journal"].append([time.strftime("%H:%M:%S"), "erreur", repr(e), 0])
    return 6.0


ns["br_lancer"], ns["br_nb"], ns["br_tick"] = br_lancer, br_nb, br_tick
if not bpy.app.timers.is_registered(br_tick):
    bpy.app.timers.register(br_tick, first_interval=2.0, persistent=True)
