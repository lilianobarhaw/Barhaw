# Le son de la révélation des fruits des lots 6, 7 et 8 et des 13 reliques des techniques : les mêmes règles que
# sons_fruits.py (le coup à T = 1,5 s ; le fruit tourne ensuite : un tour dure 4 s). Tout vient de la banque locale (son/).
T = 1.5


def piste(entree, filtres, debut, volume):
    return (entree, filtres, debut, volume)


def ton(k):
    """Plus aigu et plus court (k > 1) ou plus grave et plus long (k < 1)."""
    return f"asetrate=48000*{k},aresample=48000"


def coupe(a, b):
    return f"atrim=start={a}:end={b},asetpts=PTS-STARTPTS"


def fin(st, d):
    return f"afade=t=out:st={st}:d={d}"


def debut(d):
    return f"afade=t=in:st=0:d={d}"


ECHO = "aecho=0.8:0.45:90|180:0.3|0.15"
COEUR = coupe(0.06, 0.42) + ",lowpass=f=240," + fin(0.18, 0.18)       # un coup de cœur (boom.wav)


def coeur(quand, volume=0.38, k=1.0):
    """Deux coups rapprochés (le fruit bat à 0,10 et 0,30 de chaque seconde de tour)."""
    return [piste("boom.wav", COEUR + "," + ton(k), quand, volume), piste("boom.wav", COEUR + "," + ton(k), quand + 0.20, volume * 0.72)]


NOUVEAUX = {
    # ---------- lot 6 ----------
    "loup": [
        # un vent glacé qui se lève ; au coup, la glace craque ; puis un hurlement, loin, et son écho
        piste("recit-vent-glace.wav", coupe(1.0, 6.6) + "," + debut(0.9) + "," + fin(4.0, 1.6), 0.0, 0.55),
        piste("recit-glace-craque.wav", coupe(0.2, 1.5) + "," + fin(0.9, 0.4), T - 0.05, 0.50),
        piste("cr-baleine.wav", coupe(0.4, 3.2) + "," + ton(1.55) + ",highpass=f=260,aecho=0.8:0.6:240|480:0.4|0.2," + debut(0.15) + "," + fin(1.3, 0.5), T + 0.35, 0.50),
        piste("recit-vent-plainte.wav", coupe(2.0, 5.0) + "," + ton(1.5) + ",highpass=f=300," + debut(0.4) + "," + fin(1.3, 0.7), T + 2.30, 0.34),
        piste("glace-gel.wav", "highpass=f=500," + fin(2.0, 1.2), T + 1.60, 0.24),
    ],
    "jouet": [
        # on le remonte (le cliquet)… le ressort se détend au coup, une petite cloche ; puis il tourne par à-coups : tic, tic, tic
        piste("rt-cliquet.wav", coupe(0.0, 1.25) + "," + ton(1.15) + "," + fin(1.0, 0.08), T - 1.20, 0.70),
        piste("whoosh-elastique.wav", "highpass=f=200", T - 0.10, 0.60),
        piste("cloche.wav", ton(1.6) + "," + ECHO, T + 0.05, 0.50),
        piste("br-paillettes.wav", "highpass=f=900", T + 0.35, 0.30),
        piste("cloche.wav", ton(2.1) + "," + ECHO, T + 2.70, 0.26),
        piste("br-paillettes.wav", "highpass=f=900," + ton(1.2), T + 2.75, 0.22),
    ] + [piste("br-tic.wav", coupe(0.0, 0.16) + "," + ton(1.0 + 0.08 * (k % 3)), T + 0.34 + k / 3.0, 0.75 if k % 3 == 0 else 0.55) for k in range(11)],
    "serpent": [
        # un souffle chaud qui monte ; au coup, des sifflements à plusieurs voix ; les écailles glissent
        piste("recit-souffle-monstre.wav", coupe(0.05, 1.35) + "," + ton(0.85) + ",lowpass=f=1100," + debut(0.3) + "," + fin(1.25, 0.25), T - 1.30, 0.70),
        piste("recit-vent-sable.wav", coupe(2.0, 3.6) + "," + ton(1.9) + ",highpass=f=1800," + debut(0.06) + "," + fin(0.55, 0.25), T + 0.05, 0.80),
        piste("recit-vent-sable.wav", coupe(6.0, 7.8) + "," + ton(2.3) + ",highpass=f=2200," + debut(0.06) + "," + fin(0.5, 0.25), T + 0.50, 0.70),
        piste("recit-vent-sable.wav", coupe(9.0, 11.0) + "," + ton(1.6) + ",highpass=f=1500," + debut(0.08) + "," + fin(0.8, 0.4), T + 1.25, 0.65),
        piste("recit-pas-sable.wav", coupe(0.3, 3.0) + "," + ton(1.5) + ",highpass=f=900," + debut(0.2) + "," + fin(1.2, 0.5), T + 1.90, 0.34),
        piste("recit-vent-sable.wav", coupe(14.0, 15.6) + "," + ton(2.1) + ",highpass=f=2000," + debut(0.06) + "," + fin(0.5, 0.25), T + 3.20, 0.60),
        piste("feu.wav", coupe(0.75, 3.0) + "," + ton(0.6) + ",lowpass=f=1200," + debut(0.5) + "," + fin(2.4, 1.2), T + 2.40, 0.16),
    ],
    "lame": [
        # une lame qu'on dégaine ; au coup, un « ting » d'acier qui résonne ; il tourne en sifflant
        piste("ts-epee.wav", fin(1.9, 0.8), T - 0.62, 0.95),
        piste("ts-impact-metal.wav", "highpass=f=1400," + fin(0.9, 1.2), T - 0.02, 0.34),
        piste("recit-verre-chante.wav", coupe(0.3, 2.6) + "," + ton(2.0) + "," + fin(0.7, 0.45), T + 0.10, 0.30),
        piste("ts-whoosh-rapide.wav", "highpass=f=700," + fin(2.2, 1.0), T + 1.00, 0.40),
        piste("cr-envol.wav", ton(1.4) + ",highpass=f=800", T + 1.62, 0.50),
        piste("ts-epee.wav", coupe(0.25, 1.4) + "," + ton(1.5) + ",highpass=f=1200," + ECHO + "," + fin(0.5, 0.4), T + 2.55, 0.62),
        piste("cr-envol.wav", ton(1.6) + ",highpass=f=800", T + 3.10, 0.44),
    ],
    "axolotl": [
        # des bulles qui montent ; au coup, un bruit mouillé ; sa petite entaille se referme (un soin), un souffle de gaz
        piste("bulles-montee.wav", debut(0.3) + ",lowpass=f=4500", T - 1.22, 0.55),
        piste("plouf.wav", "lowpass=f=3000," + fin(1.3, 0.9), T - 0.12, 0.60),
        piste("cr-mignon.wav", ton(1.25), T + 0.55, 0.36),
        piste("soin.wav", fin(2.2, 0.8), T + 1.40, 0.36),
        piste("rt-goutte.wav", ton(0.9) + "," + ECHO, T + 0.95, 0.30),
        piste("cr-bulles.wav", "lowpass=f=5000", T + 2.30, 0.40),
        piste("whoosh-airy.wav", ton(0.35) + ",lowpass=f=2500", T + 3.00, 0.34),
        piste("rt-goutte.wav", ton(0.75) + "," + ECHO, T + 3.40, 0.26),
    ],
    "pinceau": [
        # un pinceau sur le papier ; au coup, une éclaboussure d'encre et un gong ; les dessins se tracent l'un après l'autre
        piste("rt-plume.wav", ton(0.62) + ",lowpass=f=5000", T - 1.15, 0.80),
        piste("rt-plume.wav", ton(0.70) + ",lowpass=f=5000", T - 0.62, 0.70),
        piste("potion.wav", ton(0.8) + "," + fin(1.6, 1.0), T - 0.20, 0.50),
        piste("recit-cloche-navire.wav", ton(0.5) + ",lowpass=f=1500," + fin(2.8, 2.0), T + 0.02, 0.60),
        piste("rt-plume.wav", ton(0.66) + ",lowpass=f=5000", T + 0.85, 0.55),
        piste("rt-plume.wav", ton(0.74) + ",lowpass=f=5000", T + 1.95, 0.55),
        piste("rt-goutte.wav", ton(0.6) + ",lowpass=f=2500," + ECHO, T + 2.60, 0.30),
        piste("rt-plume.wav", ton(0.60) + ",lowpass=f=5000", T + 3.05, 0.50),
    ],
    # ---------- lot 7 ----------
    "or": [
        # une pluie de pièces au coup, le métal liquide qui coule, des tintements d'or pendant qu'il tourne
        piste("cr-pieces.wav", fin(1.6, 0.9), T - 0.22, 0.70),
        piste("lumiere-scintille.wav", fin(2.5, 1.5), T + 0.08, 0.26),
        piste("potion.wav", ton(0.55) + ",lowpass=f=2000," + fin(3.4, 1.4), T + 0.40, 0.42),
        piste("cr-pieces.wav", ton(0.85) + "," + fin(1.9, 0.9), T + 1.90, 0.40),
    ] + [piste("recit-piece-or.wav", ton(k) + "," + ECHO, T + q, 0.50) for q, k in ((0.62, 1.0), (1.30, 1.18), (2.45, 0.92), (3.25, 1.3), (3.9, 1.05))],
    "vampire": [
        # un cœur qui bat lentement ; au coup, il ouvre ses ailes ; des cris de chauves-souris ; il rebat des ailes (2 s plus tard)
        piste("recit-coup-sombre.wav", fin(1.8, 1.4), T - 0.10, 0.55),
        piste("ts-rafale.wav", ton(0.55) + ",lowpass=f=2200", T - 0.04, 0.50),
        piste("cr-envol.wav", ton(0.55), T + 0.00, 0.80),
        piste("cr-envol.wav", ton(0.50), T + 0.16, 0.70),
        piste("cr-mignon.wav", ton(2.3) + ",highpass=f=2400," + ECHO, T + 0.85, 0.26),
        piste("ts-rafale.wav", ton(0.55) + ",lowpass=f=2200", T + 1.96, 0.42),
        piste("cr-envol.wav", ton(0.55), T + 2.00, 0.70),
        piste("cr-envol.wav", ton(0.50), T + 2.16, 0.60),
        piste("cr-mignon.wav", ton(2.6) + ",highpass=f=2400," + ECHO, T + 2.75, 0.22),
        piste("cr-mignon.wav", ton(2.1) + ",highpass=f=2400," + ECHO, T + 3.30, 0.18),
    ] + [x for q in (-1.25, 0.05, 1.35, 2.65, 3.95) for x in coeur(T + q, 0.44, 0.8)],
    "humain": [
        # un cœur qui bat ; le souffle d'une bête, tout près, un grognement amical ; de petites lumières comme des pensées
        piste("soin.wav", fin(2.0, 1.0), T + 0.02, 0.30),
        piste("recit-nappe-brillante.wav", coupe(2.0, 6.6) + "," + debut(0.4) + "," + fin(3.0, 1.5), T + 0.10, 0.30),
        piste("recit-souffle-monstre.wav", coupe(1.95, 3.4) + "," + ton(1.05) + ",lowpass=f=1300," + debut(0.25) + "," + fin(0.9, 0.5), T + 0.90, 0.36),
        piste("cr-mignon.wav", ton(0.7) + ",lowpass=f=3000", T + 2.45, 0.40),
        piste("br-paillettes.wav", "highpass=f=1200", T + 3.10, 0.22),
    ] + [x for q in (-1.20, -0.20, 0.80, 1.80, 2.80, 3.80) for x in coeur(T + q, 0.36, 1.0)],
    "papier": [
        # du papier qu'on déplie ; au coup, les pages tournent ; une plume gratte ; une page s'envole
        piste("recit-papier-deplie.wav", fin(2.4, 0.8), T - 1.05, 0.75),
        piste("rt-page.wav", "highpass=f=200", T + 0.05, 0.70),
        piste("rt-plume.wav", "highpass=f=300", T + 0.72, 0.50),
        piste("rt-page.wav", ton(1.12), T + 1.25, 0.60),
        piste("whoosh-airy.wav", ton(0.6), T + 1.78, 0.34),
        piste("rt-page.wav", ton(0.92), T + 2.30, 0.60),
        piste("rt-plume.wav", ton(1.1) + ",highpass=f=300", T + 2.85, 0.46),
        piste("rt-page.wav", ton(1.05), T + 3.30, 0.55),
        piste("recit-papier-deplie.wav", coupe(0.3, 1.6) + "," + ton(1.2) + "," + fin(0.9, 0.4), T + 3.75, 0.36),
    ],
    "couture": [
        # une machine à coudre qui s'emballe ; au coup, le fil se tend ; elle repique ; deux coups de ciseaux
        piste("rt-cliquet.wav", coupe(0.0, 2.2) + "," + ton(1.9) + ",highpass=f=500," + fin(1.0, 0.12), T - 1.18, 0.60),
        piste("whoosh-elastique.wav", "highpass=f=300", T + 0.02, 0.55),
        piste("br-paillettes.wav", "highpass=f=1500", T + 0.40, 0.20),
        piste("rt-cliquet.wav", coupe(0.4, 2.4) + "," + ton(2.1) + ",highpass=f=500," + fin(0.8, 0.12), T + 1.55, 0.75),
        piste("whoosh-elastique.wav", ton(1.25) + ",highpass=f=300", T + 2.60, 0.55),
        piste("ts-epee.wav", coupe(0.05, 0.50) + "," + ton(1.9) + ",highpass=f=2000," + fin(0.14, 0.1), T + 3.30, 0.30),
        piste("ts-epee.wav", coupe(0.05, 0.50) + "," + ton(2.1) + ",highpass=f=2000," + fin(0.14, 0.1), T + 3.48, 0.30),
    ],
    "bison": [
        # il souffle… un impact lourd au coup ; un troupeau au loin (les sabots, le sol qui gronde) ; il souffle sa vapeur
        piste("recit-souffle-monstre.wav", coupe(0.05, 1.35) + "," + ton(0.72) + ",lowpass=f=700," + debut(0.3) + "," + fin(1.4, 0.4), T - 1.32, 0.90),
        piste("impact-taiko.wav", "lowpass=f=520," + fin(1.8, 1.6), T - 0.04, 0.62),
        piste("seisme-grondement.wav", coupe(1.0, 5.2) + ",lowpass=f=220," + debut(0.5) + "," + fin(2.8, 1.4), T + 0.40, 0.50),
        piste("recit-pas-sable.wav", coupe(0.2, 4.0) + "," + ton(0.7) + ",lowpass=f=1300," + debut(0.4) + "," + fin(3.6, 1.6), T + 0.60, 0.60),
        piste("whoosh-airy.wav", ton(0.4) + ",lowpass=f=3000", T + 1.90, 0.40),
        piste("recit-souffle-monstre.wav", coupe(1.95, 3.2) + "," + ton(0.8) + ",lowpass=f=800," + debut(0.15) + "," + fin(0.9, 0.5), T + 3.20, 0.36),
    ],
    # ---------- lot 8 ----------
    "assemblage": [
        # les engrenages tournent ; un gros « clang » au coup ; les pistons (un par seconde), la vapeur qui fuit
        piste("recit-horloge.wav", coupe(2.0, 9.0) + "," + ton(1.4) + "," + debut(0.4) + "," + fin(3.6, 1.4), T - 1.40, 0.55),
        piste("ts-impact-metal.wav", fin(1.6, 1.8), T - 0.05, 0.66),
        piste("rt-cliquet.wav", coupe(0.0, 1.6) + "," + ton(0.8) + "," + fin(1.6, 0.3), T + 2.15, 0.30),
    ] + [piste("rt-cadenas.wav", coupe(0.45, 0.85) + "," + ton(k) + ",aecho=0.8:0.4:70:0.3", T + q, 0.85) for q, k in ((0.75, 0.9), (1.75, 1.1), (2.75, 0.85), (3.75, 1.05))]
      + [piste("feu.wav", coupe(0.30, 1.30) + ",highpass=f=2600," + debut(0.08) + "," + fin(0.45, 0.5), T + q, 0.24) for q in (0.42, 1.74, 3.08)],
    "nue": [
        # le vent ; un tonnerre sourd au coup ; le cri étrange d'un oiseau de nuit ; des éclairs qui passent dans la nuée
        piste("recit-vent-plainte.wav", coupe(6.0, 11.6) + "," + debut(0.8) + "," + fin(4.0, 1.6), 0.0, 0.42),
        piste("recit-tonnerre.wav", "lowpass=f=420," + fin(3.2, 2.0), T - 0.30, 0.90),
        piste("ts-dragon.wav", ton(1.9) + ",highpass=f=500,aecho=0.8:0.55:160|320:0.4|0.2," + fin(0.8, 0.5), T + 0.35, 0.40),
        piste("ts-dragon.wav", ton(2.2) + ",highpass=f=600,aecho=0.8:0.55:160|320:0.4|0.2," + fin(0.7, 0.5), T + 2.95, 0.36),
        piste("tonnerre.wav", coupe(1.2, 4.5) + ",lowpass=f=300," + debut(0.3) + "," + fin(1.6, 1.6), T + 2.20, 0.30),
    ] + [piste("zap.wav", ton(k) + ",lowpass=f=5000,aecho=0.8:0.5:110:0.3", T + q, 0.36) for q, k in ((0.92, 0.8), (1.90, 0.7), (3.12, 0.85))],
    "ame": [
        # un souffle de cristal ; un double battement de cœur ; un carillon ; la flamme sort (1,8 s), fait le tour, et revient
        piste("recit-verre-chante.wav", coupe(0.2, 3.4) + "," + debut(0.5) + "," + fin(1.6, 1.4), T - 1.20, 0.40),
        piste("cr-cristal.wav", fin(1.8, 1.2), T + 0.05, 0.34),
        piste("cloche.wav", ton(2.0) + "," + ECHO, T + 0.22, 0.26),
        piste("cloche.wav", ton(2.52) + "," + ECHO, T + 0.46, 0.24),
        piste("cloche.wav", ton(3.0) + "," + ECHO, T + 0.70, 0.22),
        piste("soin.wav", ton(1.2) + "," + fin(1.6, 0.8), T + 1.78, 0.32),
        piste("feu.wav", coupe(0.75, 2.6) + "," + ton(1.6) + ",highpass=f=700," + debut(0.15) + "," + fin(0.7, 0.45), T + 2.18, 0.26),
        piste("cloche.wav", ton(3.0) + "," + ECHO, T + 3.62, 0.22),
        piste("cloche.wav", ton(2.0) + "," + ECHO, T + 3.84, 0.24),
    ] + [x for q in (0.01, 1.01, 2.01, 3.01) for x in coeur(T + q, 0.30, 1.25)],
    "clone": [
        # un « pop » qui se répète en écho ; un petit fruit tombe ; un autre se dédouble (1,7 s) ; des pas au rythme ; un clairon lointain
        piste("pop-bulle.wav", "aecho=0.8:0.7:170|340|510:0.5|0.3|0.18", T - 0.02, 0.80),
        piste("saut.wav", ton(0.8) + ",lowpass=f=3500", T + 0.22, 0.30),
        piste("recit-corne-brume.wav", ton(2.0) + ",lowpass=f=2600,aecho=0.8:0.6:300|600:0.4|0.2," + fin(1.2, 0.7), T + 0.60, 0.20),
        piste("pop-bulle.wav", ton(1.3) + ",aecho=0.8:0.7:150|300|450:0.5|0.3|0.18", T + 1.68, 0.80),
        piste("pop-bulle.wav", ton(0.8), T + 3.64, 0.55),
        piste("paire.wav", "highpass=f=300", T + 3.70, 0.30),
    ] + [piste("br-tic.wav", coupe(0.0, 0.16) + "," + ton(0.8) + ",lowpass=f=3000", T + 2.00 + 0.25 * k, 0.62 if k % 2 == 0 else 0.46) for k in range(6)],
    "vision": [
        # le cliquetis d'un projecteur ; au coup, l'obturateur s'ouvre, un souffle ; les images passent ; l'écho d'une foule
        piste("rt-cliquet.wav", ton(1.3) + ",highpass=f=400,aloop=loop=2:size=110000," + debut(0.3) + "," + fin(4.4, 1.2), T - 1.00, 0.30),
        piste("rt-ouvert.wav", "highpass=f=150", T - 0.12, 0.50),
        piste("ts-rafale-longue.wav", ton(0.6) + ",lowpass=f=2600," + debut(0.2), T + 0.08, 0.30),
        piste("recit-nappe-brillante.wav", coupe(8.0, 12.6) + "," + debut(0.4) + "," + fin(3.0, 1.5), T + 0.10, 0.40),
        piste("ts-foule.wav", "lowpass=f=2600,aecho=0.8:0.7:260|520|780:0.5|0.3|0.18," + debut(0.3) + "," + fin(2.0, 1.2), T + 1.10, 0.40),
    ] + [piste("carte.wav", ton(1.0 + 0.1 * (k % 2)) + ",highpass=f=300", T + 0.80 + 0.80 * k, 0.55) for k in range(4)],

    # ---------- les 13 reliques des techniques ----------
    "observation": [
        # un cœur qui ralentit, un souffle retenu… un tintement clair au coup ; la petite lumière tourne
        piste("ts-rafale-longue.wav", "areverse," + ton(0.6) + ",lowpass=f=2400," + debut(0.5), T - 0.95, 0.36),
        piste("cloche.wav", ton(1.8) + ",aecho=0.8:0.6:220|440|660:0.45|0.25|0.12", T + 0.04, 0.55),
        piste("recit-scintillement.wav", coupe(0.5, 4.8) + "," + debut(0.4) + "," + fin(2.8, 1.5), T + 0.20, 0.22),
        piste("recit-verre-chante.wav", coupe(0.3, 2.4) + "," + ton(1.5) + "," + debut(0.2) + "," + fin(0.8, 0.6), T + 1.90, 0.24),
        piste("cloche.wav", ton(2.4) + ",aecho=0.8:0.6:220|440:0.4|0.2", T + 3.40, 0.26),
    ] + [x for q in (-1.38, -0.92, -0.34, 0.62, 1.86, 3.36) for x in coeur(T + q, 0.42, 0.9)],
    "armement": [
        # le métal durcit (il craque, il grince) ; un impact très grave ; une résonance qui dure ; de petits éclairs entre les doigts
        piste("recit-glace-craque.wav", coupe(0.2, 1.6) + "," + ton(0.6) + ",lowpass=f=2400," + debut(0.2) + "," + fin(1.9, 0.3), T - 1.30, 0.60),
        piste("ts-impact-metal.wav", "areverse," + coupe(5.4, 7.0) + "," + debut(1.0) + "," + fin(1.5, 0.08), T - 1.56, 0.40),
        piste("ts-impact-boomy.wav", fin(2.4, 2.4), T - 0.05, 0.70),
        piste("impact-taiko.wav", "lowpass=f=300," + fin(1.6, 1.6), T - 0.04, 0.50),
        piste("ts-braam-classique.wav", "lowpass=f=700," + debut(0.05) + "," + fin(2.6, 2.4), T + 0.02, 0.44),
    ] + [piste("zap.wav", ton(k) + ",highpass=f=900", T + q, 0.20) for q, k in ((1.10, 1.3), (2.42, 1.5), (3.30, 1.2))],
    "rois": [
        # une pression sourde qui monte ; au coup, des éclairs noirs qui crépitent… puis un silence brutal
        piste("rt-drone.wav", coupe(6.0, 9.0) + "," + ton(0.7) + "," + debut(1.2) + "," + fin(3.86, 0.06), 0.0, 1.0),
        piste("ts-sub-drop.wav", fin(1.6, 1.5), T - 0.10, 0.85),
        piste("tonnerre.wav", coupe(0.0, 3.0) + ",lowpass=f=520," + fin(2.2, 0.06), T + 0.20, 0.55),
    ] + [piste("zap.wav", ton(k) + ",lowpass=f=3200,aecho=0.8:0.5:60:0.4", T + q, 0.46) for q, k in ((0.28, 0.55), (0.72, 0.5), (1.02, 0.6), (1.48, 0.52), (1.96, 0.58), (2.20, 0.5))],
    "rokushiki": [
        # un claquement sec de doigt au coup ; les six gravures s'allument une à une ; une lame d'air ; une onde de choc
        piste("br-tic.wav", coupe(0.0, 0.2) + "," + ton(1.5) + ",highpass=f=600", T - 0.03, 1.0),
        piste("carte.wav", ton(1.3) + ",highpass=f=500", T - 0.02, 0.60),
        piste("ts-whoosh-net.wav", "highpass=f=500," + fin(1.1, 0.6), T + 1.30, 0.40),
        piste("br-onde.wav", fin(1.3, 0.9), T + 3.55, 0.50),
        piste("boom.wav", coupe(0.06, 1.4) + ",lowpass=f=200," + fin(0.5, 0.8), T + 3.58, 0.45),
    ] + [piste("cloche.wav", coupe(0.0, 0.7) + "," + ton(1.2 + 0.16 * k) + ",highpass=f=500," + fin(0.3, 0.35), T + 0.42 + 0.50 * k, 0.50) for k in range(6)],
    "sabres": [
        # un sabre qu'on dégaine ; le sifflement de la lame ; deux autres « shing » (deux sabres, trois sabres) qui résonnent
        piste("ts-epee.wav", fin(1.9, 0.8), T - 0.62, 1.0),
        piste("recit-verre-chante.wav", coupe(0.3, 2.4) + "," + ton(2.2) + "," + fin(0.6, 0.4), T + 0.10, 0.22),
        piste("ts-whoosh-rapide.wav", "highpass=f=700," + fin(2.0, 1.0), T + 0.95, 0.40),
        piste("ts-epee.wav", coupe(0.20, 1.6) + "," + ton(1.45) + ",highpass=f=900," + ECHO + "," + fin(0.6, 0.5), T + 2.00, 0.80),
        piste("ts-epee.wav", coupe(0.20, 1.6) + "," + ton(1.8) + ",highpass=f=1100," + ECHO + "," + fin(0.5, 0.45), T + 3.30, 0.70),
    ],
    "jambe": [
        # un souffle de feu ; un talon qui frappe au coup ; elle grésille comme une poêle
        piste("feu.wav", "aecho=0.8:0.4:190|380:0.22|0.10," + fin(2.4, 1.6), T - 0.55, 0.75),
        piste("tonneau.wav", ton(0.7) + ",lowpass=f=1800", T - 0.03, 0.60),
        piste("impact-taiko.wav", "lowpass=f=420," + fin(1.2, 1.4), T - 0.04, 0.46),
        piste("recit-feu-de-camp.wav", coupe(0.0, 4.4) + ",highpass=f=2200," + debut(0.3) + "," + fin(3.0, 1.3), T + 0.20, 2.2),
        piste("cr-feu.wav", "highpass=f=300," + fin(1.6, 0.9), T + 2.05, 0.32),
    ],
    "karate": [
        # l'eau qui monte ; au coup, elle claque ; une goutte, une vague ; un impact étouffé, comme sous l'eau
        piste("bulles-montee.wav", "lowpass=f=3200," + debut(0.3), T - 1.22, 0.46),
        piste("plouf.wav", fin(1.3, 0.9), T - 0.14, 0.75),
        piste("rt-goutte.wav", ECHO, T + 0.62, 0.36),
        piste("cr-plouf.wav", ton(0.7) + ",lowpass=f=2600," + fin(2.4, 1.6), T + 1.40, 0.40),
        piste("impact.wav", "lowpass=f=300," + fin(1.2, 1.4), T + 2.80, 0.50),
        piste("rt-goutte.wav", ton(0.85) + "," + ECHO, T + 3.45, 0.30),
    ],
    "cyborg": [
        # le moteur démarre ; un canon à air au coup ; le cœur bat à la vapeur ; un rayon grave à la fin
        piste("rt-cliquet.wav", coupe(0.0, 2.0) + "," + ton(0.6) + ",lowpass=f=3500," + fin(1.1, 0.1), T - 1.30, 0.60),
        piste("seisme-grondement.wav", coupe(1.0, 2.6) + ",lowpass=f=260," + debut(0.6) + "," + fin(1.0, 0.5), T - 1.10, 0.44),
        piste("recit-canon.wav", "highpass=f=180," + fin(1.6, 1.4), T - 0.50, 0.55),
        piste("rt-drone.wav", coupe(20.0, 21.2) + "," + ton(0.5) + "," + debut(0.3) + "," + fin(1.4, 0.9), T + 2.50, 0.60),
    ] + [x for q in (0.02, 1.02, 2.02, 3.02) for x in coeur(T + q, 0.36, 0.9)]
      + [piste("feu.wav", coupe(0.30, 1.10) + ",highpass=f=2600," + debut(0.05) + "," + fin(0.25, 0.4), T + q + 0.36, 0.20) for q in (0.02, 1.02, 2.02, 3.02)],
    "rumble": [
        # une capsule qui croque ; un cœur qui s'emballe ; au coup, la transformation ; un rugissement
        piste("pop-bulle.wav", ton(1.7) + ",highpass=f=600", T - 1.22, 0.60),
        piste("carte.wav", ton(1.4) + ",highpass=f=500", T - 1.20, 0.40),
        piste("ts-magie.wav", ECHO, T - 0.04, 0.60),
        piste("br-paillettes.wav", "highpass=f=900", T + 0.30, 0.28),
        piste("ts-dragon.wav", ton(0.8) + ",lowpass=f=4200," + fin(2.2, 1.0), T + 0.50, 0.50),
        piste("cr-cristal.wav", fin(1.8, 1.2), T + 2.30, 0.24),
    ] + [piste("boom.wav", COEUR, T + q, v) for q, v in ((-1.02, 0.30), (-0.84, 0.22), (-0.66, 0.34), (-0.52, 0.26), (-0.40, 0.38), (-0.30, 0.30), (-0.21, 0.42), (-0.13, 0.34))],
    "electro": [
        # un grognement ; au coup, le croc crépite ; des décharges pendant qu'il tourne ; un hurlement à la lune
        piste("recit-souffle-monstre.wav", coupe(0.05, 1.30) + "," + ton(0.78) + ",lowpass=f=900," + debut(0.3) + "," + fin(1.3, 0.3), T - 1.30, 0.75),
        piste("tonnerre.wav", coupe(0.0, 2.6) + ",highpass=f=200," + fin(1.4, 1.2), T - 0.22, 0.42),
        piste("cr-baleine.wav", coupe(0.4, 3.0) + "," + ton(1.7) + ",highpass=f=300,aecho=0.8:0.6:240|480:0.4|0.2," + debut(0.15) + "," + fin(1.1, 0.5), T + 1.40, 0.60),
    ] + [piste("zap.wav", ton(k) + ",aecho=0.8:0.5:100:0.3", T + q, 0.60) for q, k in ((0.03, 1.0), (0.48, 1.15), (1.05, 0.9), (1.82, 1.1), (2.62, 0.95), (3.30, 1.2), (3.85, 1.0))],
    "tir": [
        # un élastique qui se tend… le tir siffle au coup et touche ; du bois qui pousse vite ; les graines brillent
        piste("caoutchouc-etire.wav", coupe(0.10, 1.58) + ",dynaudnorm=f=150:g=9:m=14," + debut(0.25) + "," + fin(1.40, 0.08), T - 1.46, 0.62),
        piste("ts-whoosh-rapide.wav", coupe(0.0, 1.2) + ",highpass=f=800," + fin(0.5, 0.5), T - 0.06, 0.55),
        piste("tonneau.wav", "lowpass=f=4000", T + 0.26, 0.55),
        piste("recit-bois-grince.wav", coupe(0.2, 2.4) + "," + ton(1.4) + "," + debut(0.15) + "," + fin(1.1, 0.45), T + 0.70, 0.80),
        piste("br-paillettes.wav", "highpass=f=1200", T + 2.60, 0.40),
        piste("recit-bois-grince.wav", coupe(3.9, 5.6) + "," + ton(1.5) + "," + debut(0.15) + "," + fin(0.7, 0.4), T + 3.00, 0.60),
    ],
    "clima": [
        # un vent qui tourne ; l'éclair claque au coup ; le nuage gronde ; les trois bulles passent
        piste("recit-vent-arbres.wav", coupe(3.0, 8.6) + "," + debut(0.8) + "," + fin(4.0, 1.6), 0.0, 0.50),
        piste("zap.wav", "aecho=0.8:0.5:90:0.3", T - 0.01, 0.55),
        piste("tonnerre.wav", coupe(0.0, 4.0) + "," + fin(2.4, 1.6), T - 0.30, 0.60),
        piste("recit-tonnerre.wav", "lowpass=f=360," + debut(0.4) + "," + fin(2.6, 1.8), T + 1.60, 0.40),
    ] + [piste("ts-rafale.wav", ton(k) + ",highpass=f=300", T + q, 0.30) for q, k in ((0.70, 1.0), (2.03, 1.2), (3.36, 0.85))],
    "okama": [
        # des pas de danse sur le parquet (un, deux, trois), une petite valse au carillon, un « ting » d'étoile
        piste("whoosh-airy.wav", ton(0.7), T - 0.10, 0.36),
        piste("lumiere-scintille.wav", coupe(0.0, 1.6) + "," + ton(1.5) + "," + fin(0.6, 0.5), T + 3.92, 0.30),
        piste("cloche.wav", ton(3.2) + "," + ECHO, T + 3.98, 0.30),
    ] + [piste("br-tic.wav", coupe(0.0, 0.18) + "," + ton(0.8 if k % 3 == 0 else 1.05) + ",lowpass=f=3200", T + 0.02 + k / 3.0, 0.85 if k % 3 == 0 else 0.45) for k in range(12)]
      + [piste("cloche.wav", coupe(0.0, 0.9) + "," + ton(1.5 * r) + ",highpass=f=400," + fin(0.4, 0.45), T + 0.02 + k / 3.0, 0.50)
         for k, r in enumerate((1.0, 1.26, 1.5, 1.122, 1.335, 1.682, 1.26, 1.5, 1.888, 2.0, 1.5, 1.26))],
}
