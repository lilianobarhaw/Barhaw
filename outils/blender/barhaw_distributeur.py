# Le petit distributeur de rendus des fruits (à coller dans le Blender ouvert, par le connecteur).
#
# À quoi il sert : on lui donne une file de rendus (« essai » ou « tour » d'un fruit) et il les lance tout seul,
# en arrière-plan, sans jamais dépasser 7 Blender à la fois, dont 6 tours au plus (le 7e est gardé pour un essai,
# qui ne dure qu'une minute). Au-delà, la mémoire de la carte graphique (16 Go) déborde et tout devient quatre à dix
# fois plus lent : mesuré le 2/12/2026 avec le PC allumé normalement (navigateur, Discord, montage…), 8 tours → 85 s
# par image, 6 tours + 1 essai → 15 s par image. PC au repos, 8 passaient encore (la veille au soir).
#
# Il ne touche pas au fichier ouvert : chaque rendu est un autre Blender, lancé avec --factory-startup.
# Il vit dans bpy.app.driver_namespace : il disparaît quand ce Blender se ferme.
#
# (Réécrit le 1/12/2026 d'après celui qui avait tourné ce soir-là ; essayé et corrigé le 2/12 sur 19 essais ;
# le même jour : la limite à part pour les tours, et un tour arrêté peut reprendre : ("tour", "x", ("48", "reprise")).)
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
_ancien = ns.get("br_tick")           # (posé une deuxième fois : on enlève d'abord l'ancienne horloge, sinon il lance en double)
if _ancien is not None and bpy.app.timers.is_registered(_ancien):
    bpy.app.timers.unregister(_ancien)
ns.setdefault("br_file", [])      # ce qui attend : (mode, fruit, plus)
ns.setdefault("br_journal", [])   # ce qui a été lancé : [heure, mode, fruit, pid]
ns.setdefault("br_recents", {})   # lancés depuis moins de 90 s : leur bilan n'est pas encore écrit
ns["br_max"] = 7          # tous les rendus à la fois
ns["br_max_tours"] = 6    # … dont les tours (les plus longs)


def br_lancer(mode, fruit, plus=()):
    """Lance un rendu en arrière-plan ; son journal va dans rendus\\fruits\\<fruit>-<mode>.log.txt."""
    journal = open(os.path.join(RENDUS, "%s-%s.log.txt" % (fruit, mode)), "w")
    p = subprocess.Popen([bpy.app.binary_path, "-b", "--factory-startup", "--python", SCRIPT, "--", mode, fruit, *plus],
                         stdout=journal, stderr=subprocess.STDOUT, creationflags=SANS_FENETRE)
    ns["br_recents"]["%s-%s" % (fruit, mode)] = time.time()
    ns["br_journal"].append([time.strftime("%H:%M:%S"), mode, fruit, p.pid])
    return p.pid


def br_nb(mode=None):
    """Combien de rendus tournent (mode : seulement les « tour », ou les « essai ») : les bilans à l'étape « parti », plus les
    lancements trop récents pour en avoir un.
    (On ne compte pas avec tasklist : il met parfois plus de 10 s à répondre quand la carte graphique est pleine.)"""
    n = 0
    for nom in os.listdir(RENDUS):
        if not nom.endswith(".bilan.json") or (mode and not nom.endswith("-%s.bilan.json" % mode)):
            continue
        try:
            with open(os.path.join(RENDUS, nom), encoding="utf-8") as f:
                etape = json.load(f).get("etape")
        except Exception:
            etape = "parti"            # (en cours d'écriture : on le compte, par prudence)
        if etape == "parti":
            n += 1
    maintenant = time.time()
    for cle, quand in list(ns["br_recents"].items()):
        if maintenant - quand > 90:
            del ns["br_recents"][cle]
        elif not os.path.exists(os.path.join(RENDUS, cle + ".bilan.json")) and (not mode or cle.endswith("-" + mode)):
            n += 1                     # (lancé, mais son bilan n'est pas encore écrit)
    return n


def br_tick():
    """Toutes les 6 s : s'il reste une place, lance UN rendu de la file (un seul, pour ne pas dépasser)."""
    try:
        if ns["br_file"] and br_nb() < ns["br_max"]:
            # le premier de la file qui a sa place : un tour attend s'il y en a déjà assez, un essai peut passer devant
            tours_pleins = br_nb("tour") >= ns.get("br_max_tours", ns["br_max"])
            k = next((i for i, x in enumerate(ns["br_file"]) if not (tours_pleins and x[0] == "tour")), None)
            if k is None:
                return 6.0
            mode, fruit, plus = ns["br_file"].pop(k)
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
