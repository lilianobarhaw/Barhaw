# une petite file d'attente : exécute les lignes de file.txt (ajoutées au fur et à mesure), 2 à la fois ; journal dans file.log
import subprocess, time, os
FILE, LOG = "file.txt", "file.log"
open(FILE, "a").close()
vus, en_cours = 0, []
while True:
    lignes = [l.strip() for l in open(FILE) if l.strip()]
    en_cours = [(p, l, t) for (p, l, t) in en_cours if p.poll() is None or open(LOG, "a").write(f"FINI {p.returncode} {round(time.time() - t)}s {l}\n") is None]
    while vus < len(lignes) and len(en_cours) < 2:
        l = lignes[vus]; vus += 1
        if l == "STOP": raise SystemExit
        en_cours.append((subprocess.Popen(l, shell=True, stdout=open(f"journaux/{vus:03d}.log", "w"), stderr=subprocess.STDOUT), l, time.time()))
        open(LOG, "a").write(f"PARTI {l}\n")
    time.sleep(1.0)
