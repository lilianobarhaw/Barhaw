# Les bruitages des attaques de l'île 3D (son/br-at-<nom>.m4a du site) : le dragon de feu (il sort, il vole, il rugit,
# il crache le feu) et des couches de cinéma pour les autres attaques (la montée et le grand coup des ultimes, le
# tonnerre, la glace qui casse, la lave…). Chacun est un mélange de plusieurs sons de la banque Artlist de Liliano
# (Documents\Barhaw-3D\son, sous sa licence) : jamais un fichier Artlist tel quel. Mono, −16 LUFS, AAC 96 kb/s.
#   python3 sons_attaques.py <banque son> <dossier son du site> [noms…]
import sys, os, subprocess, json

SR = 44100


def c(fichier, filtres="", debut=0.0, volume=1.0):
    """Une couche : un son de la banque, ses filtres (ffmpeg), quand elle commence (s), son volume."""
    return (fichier, filtres, debut, volume)


# (pour couper un morceau : atrim=start=a:end=b)
def coupe(a, b=None):
    return f"atrim=start={a}" + (f":end={b}" if b is not None else "") + ",asetpts=PTS-STARTPTS"


def ton(r):
    return f"asetrate={SR}*{r},aresample={SR}"


def fondus(entree=0.0, sortie=0.0, duree=None):
    f = []
    if entree:
        f.append(f"afade=t=in:st=0:d={entree}")
    if sortie and duree:
        f.append(f"afade=t=out:st={max(0, duree - sortie)}:d={sortie}")
    return ",".join(f)


def j(*f):
    return ",".join(x for x in f if x)


RECETTES = {
    # ---------- le dragon de feu ----------
    # il sort du poing : le souffle de feu qui jaillit, son rugissement (un peu plus grave, avec de l'espace), le grave qui tombe
    "dragon-sortie": (3.4, [
        c("trailer-show/feu-explosion.wav", j(coupe(0.7, 3.8), fondus(0.15, 1.0, 3.1)), 0.0, 0.85),
        c("trailer-show/dragon.wav", j(ton(0.9), "aecho=0.8:0.5:120|260:0.25|0.12"), 0.12, 1.0),
        c("trailer-show/sub-drop.wav", j(coupe(0, 2.6), fondus(0, 1.2, 2.6)), 0.05, 0.7),
        c("fruits/feu.wav", j(coupe(0.3, 2.2), "lowpass=f=2400", fondus(0.05, 0.8, 1.9)), 0.0, 0.45),
    ]),
    # il vole : ses ailes qui brassent l'air, le feu qui ronfle et crépite tout le long de son corps, son souffle de bête
    "dragon-vol": (3.4, [
        c("trailer-show/rafale-longue.wav", j(ton(0.7), "lowpass=f=2600", fondus(0.25, 0.8, 2.6)), 0.0, 0.6),
        c("trailer-show/rafale-longue.wav", j(ton(0.62), "lowpass=f=2200", fondus(0.3, 0.9, 2.9)), 1.35, 0.5),
        c("recit-souffle-monstre.wav", j(coupe(7.4, 9.2), ton(0.85), "lowpass=f=3000", fondus(0.2, 0.7, 2.1)), 0.5, 0.55),
        c("recit-feu-de-camp.wav", j(coupe(0.5, 3.9), "highpass=f=350", fondus(0.4, 0.8, 3.4)), 0.0, 1.4),
        c("fruits/feu.wav", j(coupe(0.75, 3.4), ton(0.62), "lowpass=f=1700", "dynaudnorm=f=200:g=11:m=18", fondus(0.6, 1.0, 4.2)), 0.0, 0.3),
    ]),
    # il rugit avant de plonger : le cri (plus grave), l'air qui se fend
    "dragon-rugit": (2.6, [
        c("trailer-show/dragon.wav", j(coupe(0.08, 2.4), ton(0.8), "aecho=0.8:0.55:160|340:0.3|0.15", fondus(0, 0.6, 2.9)), 0.0, 1.0),
        c("creatures/cr-feu.wav", j(coupe(0, 1.6), ton(0.75), fondus(0.05, 0.6, 2.1)), 0.15, 0.4),
        c("trailer-show/whoosh-rapide.wav", j(coupe(0.15, 1.6), "highpass=f=200", fondus(0.1, 0.6, 1.45)), 1.25, 0.55),
    ]),
    # il crache le feu en plongeant
    "dragon-souffle": (2.4, [
        c("trailer-show/feu-explosion.wav", j(coupe(1.0, 3.5), fondus(0.04, 0.9, 2.5)), 0.0, 1.0),
        c("trailer-show/rafale.wav", "lowpass=f=3500", 0.0, 0.6),
        c("trailer-show/rafale.wav", j(ton(0.85), "lowpass=f=3000"), 0.45, 0.45),
        c("creatures/cr-feu.wav", j(coupe(0, 2.0), fondus(0, 0.8, 2.0)), 0.05, 0.6),
        c("fruits/feu.wav", j(coupe(0.3, 2.2), ton(0.8), fondus(0.05, 0.8, 2.4)), 0.1, 0.45),
    ]),
    # ---------- les ultimes (tous les fruits) ----------
    # le carton du titre qui claque : grave et large, pour laisser la place au cri
    "ulti-titre": (2.4, [
        c("trailer-show/braam-titanic.wav", j(coupe(0.08, 2.6), "lowpass=f=650", fondus(0.02, 1.0, 2.5)), 0.0, 0.9),
        c("trailer-show/impact-kick.wav", "lowpass=f=1800", 0.0, 0.8),
        c("fruits/sub.wav", j(coupe(0, 2.0), fondus(0, 1.0, 2.0)), 0.0, 0.45),
    ]),
    # la montée jusqu'au coup : la tension, la cymbale à l'envers, le souffle qui enfle — coupée net sur le coup
    "ulti-montee": (2.4, [
        c("trailer-show/montee-tendue.wav", j(coupe(0.42, 2.84), fondus(0.6)), 0.0, 0.7),
        c("trailer-show/cymbale-inverse.wav", coupe(1.5, 3.9), 0.0, 0.65),
        c("fruits/riser.wav", j("areverse", coupe(1.10), "highpass=f=180", fondus(0.5)), 0.87, 0.5),
    ]),
    # le grand coup : la frappe, le grave, le cuivre de cinéma, le métal qui résonne
    "ulti-impact": (4.0, [
        c("trailer-show/impact-boomy.wav", j(coupe(0.62, 4.8), fondus(0, 1.6, 4.2)), 0.0, 1.0),
        c("trailer-show/sub-drop.wav", j(coupe(0.02, 3.6), fondus(0, 1.4, 3.6)), 0.0, 0.8),
        c("trailer-show/braam-classique.wav", j(coupe(0, 3.6), "lowpass=f=1300", fondus(0.01, 1.6, 3.6)), 0.0, 0.5),
        c("trailer-show/impact-metal.wav", j(coupe(1.95, 5.6), "highpass=f=250", fondus(0, 1.8, 3.65)), 0.02, 0.35),
    ]),
    # ---------- la foudre ----------
    # le tonnerre qui claque tout près, l'éclair qui grésille, le roulement qui suit
    "foudre-tonnerre": (3.4, [
        c("recit-tonnerre.wav", j(coupe(1.12, 4.6), fondus(0, 1.2, 3.5)), 0.0, 1.0),
        c("fruits/zap.wav", "aecho=0.8:0.4:60:0.3", 0.0, 0.6),
        c("fruits/tonnerre.wav", j(coupe(0.5, 3.9), "lowpass=f=420", fondus(0.1, 1.2, 3.4)), 0.15, 0.55),
        c("trailer-show/impact-kick.wav", j(coupe(0, 1.0), "lowpass=f=900"), 0.08, 0.55),
    ]),
    # le cri de l'oiseau de tonnerre : un cri d'aigle plus grave, qui résonne dans l'orage, avec l'éclair et le grondement
    "foudre-oiseau": (2.8, [
        c("tiktok/fx-aigle.wav", j(coupe(0.05, 2.4), ton(0.8), "aecho=0.8:0.6:170|360:0.35|0.18", fondus(0.03, 0.8, 2.9)), 0.0, 1.0),
        c("fruits/zap.wav", j("highpass=f=600", "aecho=0.8:0.4:70:0.3"), 0.06, 0.45),
        c("fruits/tonnerre.wav", j(coupe(0.5, 3.3), "lowpass=f=380", fondus(0.15, 1.0, 2.8)), 0.1, 0.5),
    ]),
    # l'électricité qui crépite (la main qui se charge, l'air qui grésille)
    "foudre-crepite": (1.6, [
        c("fruits/zap.wav", "highpass=f=500", 0.0, 0.55),
        c("fruits/zap.wav", j(ton(1.25), "highpass=f=700"), 0.27, 0.42),
        c("fruits/zap.wav", j(ton(0.86), "highpass=f=400"), 0.56, 0.5),
        c("fruits/zap.wav", j(ton(1.5), "highpass=f=900"), 0.92, 0.32),
        c("fruits/lumiere-scintille.wav", j(ton(1.4), "highpass=f=2200", fondus(0.1, 0.6, 1.5)), 0.0, 0.2),
    ]),
    # ---------- l'explosion ----------
    # la grosse explosion : la déflagration, le coup sourd, le grave, les débris
    "explosion-grosse": (3.8, [
        c("trailer-show/explosion.wav", j(coupe(0.12, 4.2), fondus(0, 1.4, 4.1)), 0.0, 1.0),
        c("fruits/boom.wav", j(coupe(0.05, 2.5), "lowpass=f=320", fondus(0, 1.0, 2.45)), 0.0, 0.8),
        c("trailer-show/sub-drop.wav", j(coupe(0.02, 3.0), fondus(0, 1.2, 3.0)), 0.0, 0.55),
        c("recit-canon.wav", j(coupe(0.5, 3.0), "highpass=f=500", fondus(0, 1.2, 2.5)), 0.12, 0.35),
    ]),
    # ---------- le caoutchouc ----------
    # le bras qui s'étire comme un élastique
    "caoutchouc-etire": (1.4, [
        c("fruits/caoutchouc-etire.wav", j(coupe(0.10, 1.5), "dynaudnorm=f=150:g=9:m=14", fondus(0.15, 0.2, 1.4)), 0.0, 0.9),
        c("whoosh-elastique.wav", j(coupe(0.25, 1.5), fondus(0.1, 0.3, 1.25)), 0.1, 0.6),
    ]),
    # le poing en caoutchouc qui frappe : le coup, le claquement de la gomme
    "caoutchouc-poing": (0.9, [
        c("tiktok/fx-coup-poing.wav", j(coupe(0.27, 1.2), fondus(0, 0.3, 0.93)), 0.0, 1.0),
        c("fruits/caoutchouc-claque.wav", j(coupe(0.18, 0.6), "aecho=0.8:0.4:60:0.25"), 0.0, 0.8),
        c("trailer-show/impact-kick.wav", j(coupe(0, 0.7), "lowpass=f=1500", fondus(0, 0.3, 0.7)), 0.0, 0.5),
    ]),
    # ---------- les ténèbres ----------
    # tout est aspiré : le vide qui gronde, l'air avalé (le coup joué à l'envers)
    "tenebres-aspire": (2.6, [
        c("fruits/tenebres-vide.wav", j(coupe(3.0, 5.7), fondus(0.6, 0.5, 2.7)), 0.0, 1.4),
        c("fruits/impact.wav", j(coupe(0, 1.45), "areverse", "lowpass=f=1100", fondus(0.5)), 1.1, 0.55),
        c("fruits/riser.wav", j(coupe(0, 1.6), ton(0.55), "lowpass=f=700", fondus(0.3, 0.6, 2.9)), 0.0, 0.4),
    ]),
    # un coup sombre et lourd
    "tenebres-coup": (2.4, [
        c("recit-coup-sombre.wav", j(coupe(0, 2.4), fondus(0, 1.0, 2.4)), 0.0, 0.9),
        c("fruits/sub.wav", j(coupe(0, 2.0), fondus(0, 1.0, 2.0)), 0.0, 0.6),
        c("fruits/tonnerre.wav", j(coupe(1.2, 3.6), "lowpass=f=220", fondus(0.02, 1.0, 2.4)), 0.05, 0.45),
    ]),
    # ---------- le séisme ----------
    # la terre qui gronde et frappe
    "seisme-gronde": (3.0, [
        c("fruits/seisme-grondement.wav", j(coupe(4.5, 7.6), fondus(0.05, 1.1, 3.1)), 0.0, 1.0),
        c("impact-taiko.wav", j(coupe(0.55, 3.0), "lowpass=f=220", fondus(0, 1.0, 2.45)), 0.0, 0.7),
        c("fruits/sub.wav", j(coupe(0, 2.4), fondus(0, 1.0, 2.4)), 0.02, 0.4),
    ]),
    # l'air qui se brise comme une vitre
    "seisme-brise": (1.8, [
        c("trailer-show/vitre.wav", "aecho=0.8:0.45:90|190:0.3|0.15", 0.0, 0.9),
        c("fruits/seisme-vitre.wav", j(coupe(0.36, 2.0), fondus(0, 0.6, 1.64)), 0.02, 0.7),
        c("trailer-show/impact-metal.wav", j(coupe(1.95, 3.6), "highpass=f=300", fondus(0, 0.9, 1.65)), 0.0, 0.3),
    ]),
    # ---------- la glace ----------
    # le froid qui prend tout : le gel, le vent glacé, le givre qui scintille
    "glace-gel": (2.8, [
        c("fruits/glace-gel.wav", j(coupe(0, 2.8), fondus(0, 0.8, 2.8)), 0.0, 1.0),
        c("recit-vent-glace.wav", j(coupe(14.5, 17.4), "highpass=f=300", fondus(0.5, 0.9, 2.9)), 0.0, 0.45),
        c("fruits/lumiere-scintille.wav", j(ton(1.5), "highpass=f=1500", fondus(0, 1.0, 3.2)), 0.3, 0.25),
    ]),
    # la glace qui éclate en morceaux
    "glace-brise": (1.6, [
        c("recit-glace-craque.wav", j(coupe(5.25, 6.8), fondus(0, 0.5, 1.55)), 0.0, 1.0),
        c("trailer-show/vitre.wav", j(ton(1.15), "highpass=f=600"), 0.02, 0.55),
        c("fruits/glace-gel.wav", j(coupe(0, 0.7), fondus(0, 0.3, 0.7)), 0.0, 0.4),
    ]),
    # ---------- le magma ----------
    # le volcan qui explose : la déflagration sourde, la lave qui jaillit, le feu lourd
    "magma-eruption": (4.0, [
        c("trailer-show/explosion.wav", j(coupe(0.12, 4.2), "lowpass=f=650", fondus(0, 1.4, 4.1)), 0.0, 0.9),
        c("fruits/magma-lave.wav", j(coupe(8.6, 12.0), ton(1.35), "equalizer=f=420:t=q:w=0.9:g=9", fondus(0.05, 1.0, 2.5)), 0.1, 0.8),
        c("fruits/boom.wav", j(coupe(0.05, 2.5), "lowpass=f=260", fondus(0, 1.0, 2.45)), 0.0, 0.7),
        c("fruits/feu.wav", j(ton(0.68), "aecho=0.8:0.4:210|430:0.22|0.10", fondus(0, 1.2, 4.0)), 0.0, 0.5),
    ]),
    # la lave qui coule et bouillonne, la terre qui gronde dessous
    "magma-coulee": (3.2, [
        c("recit-lave.wav", j(coupe(6.0, 9.4), "equalizer=f=420:t=q:w=0.9:g=6", fondus(0.3, 1.0, 3.4)), 0.0, 0.9),
        c("fruits/magma-lave.wav", j(coupe(2.0, 4.4), ton(1.35), "equalizer=f=420:t=q:w=0.9:g=9", fondus(0.3, 0.8, 1.8)), 0.4, 0.6),
        c("fruits/seisme-grondement.wav", j(coupe(2.0, 5.2), "lowpass=f=280", fondus(0.4, 1.0, 3.2)), 0.0, 0.5),
    ]),
    # ---------- la lumière ----------
    # un trait de lumière qui file
    "lumiere-rayon": (1.1, [
        c("tiktok/fx-whoosh.wav", j(coupe(0.33, 1.0), "highpass=f=400"), 0.0, 0.8),
        c("trailer-show/magie.wav", j(coupe(0.12, 1.3), fondus(0, 0.5, 1.18)), 0.0, 0.6),
        c("fruits/zap.wav", j(ton(1.7), "highpass=f=900", "aecho=0.8:0.5:60:0.3"), 0.05, 0.35),
    ]),
    # l'étoile qui aspire la lumière et grossit : le verre qui monte, les éclats qui convergent — coupée net sur l'éclat
    "lumiere-charge": (2.4, [
        c("trailer-show/montee-verre.wav", j(coupe(1.85, 4.25), fondus(0.5)), 0.0, 0.8),
        c("recit-scintillement.wav", j(coupe(0, 2.4), "areverse", "highpass=f=900", fondus(0.6)), 0.0, 0.5),
        c("fruits/lumiere-scintille.wav", j(coupe(0, 1.5), "areverse", fondus(0.5)), 0.9, 0.4),
    ]),
}


def fabriquer(banque, nom, sortie_wav):
    duree, couches = RECETTES[nom]
    cmd = ["ffmpeg", "-y", "-v", "error"]
    for (f, _, _, _) in couches:
        cmd += ["-i", os.path.join(banque, f)]
    fc = []
    for i, (_, filtres, debut, volume) in enumerate(couches):
        chaine = f"[{i}:a]aresample={SR},aformat=sample_fmts=fltp:channel_layouts=mono"
        if filtres:
            chaine += "," + filtres
        chaine += f",aresample={SR},adelay={int(round(max(0, debut) * 1000))}:all=1,volume={volume}[c{i}]"
        fc.append(chaine)
    fc.append("".join(f"[c{i}]" for i in range(len(couches))) + f"amix=inputs={len(couches)}:normalize=0:duration=longest,"
              f"highpass=f=28,acompressor=threshold=-14dB:ratio=3:attack=4:release=160:makeup=1.6,alimiter=limit=0.89:level=false,"
              f"atrim=end={duree},afade=t=out:st={max(0, duree - 0.12)}:d=0.12,apad=whole_dur={duree}[m]")
    cmd += ["-filter_complex", ";".join(fc), "-map", "[m]", "-ar", str(SR), "-ac", "1", "-c:a", "pcm_s16le", sortie_wav]
    r = subprocess.run(cmd, capture_output=True, text=True)
    if r.returncode:
        print(r.stderr[-2000:])
        sys.exit(1)


def sonie(wav):
    """La sonie intégrée (LUFS) et la crête (dBFS), mesurées par ffmpeg (ebur128)."""
    r = subprocess.run(["ffmpeg", "-v", "info", "-nostats", "-i", wav, "-af", "ebur128=peak=true", "-f", "null", "-"], capture_output=True, text=True)
    lufs, crete = None, None
    for ligne in r.stderr.splitlines():
        s = ligne.strip()
        if s.startswith("I:") and "LUFS" in s:
            lufs = float(s.split()[1])
        if s.startswith("Peak:") and "dBFS" in s:
            crete = float(s.split()[1])
    return lufs, crete


def ecrire(brut, chemin, cible=-16.0):
    lufs, _ = sonie(brut)
    gain = cible - lufs
    subprocess.run(["ffmpeg", "-y", "-v", "error", "-i", brut, "-af", f"volume={gain:.2f}dB,alimiter=limit=0.89:level=false",
                    "-ar", str(SR), "-ac", "1", "-c:a", "aac", "-b:a", "96k", "-movflags", "+faststart", chemin], check=True)
    return lufs, gain


if __name__ == "__main__":
    banque, dest = sys.argv[1], sys.argv[2]
    noms = sys.argv[3:] or list(RECETTES)
    os.makedirs("/tmp/sons-attaques", exist_ok=True)
    for nom in noms:
        brut = f"/tmp/sons-attaques/{nom}.wav"
        fabriquer(banque, nom, brut)
        lufs, gain = ecrire(brut, f"{dest}/br-at-{nom}.m4a")
        print(nom.ljust(18), f"{RECETTES[nom][0]:.1f} s", f"brut {lufs:.1f} LUFS", f"(+{gain:.1f} dB)", f"{os.path.getsize(f'{dest}/br-at-{nom}.m4a') // 1024} ko")
