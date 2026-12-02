# le son de la révélation d'un fruit (6 s) : la montée (le souffle à l'envers), le coup (impact + grave + la signature du
# pouvoir), l'aura et son écho, puis ce qui vit pendant que le fruit tourne. Les sons viennent d'Artlist (son/*.wav).
import subprocess, sys, json
T = 1.5      # le coup (s) : l'image 36 à 24 images/s
DUREE = 6.0
S = "son/"

def piste(entree, filtres, debut, volume):
    """Une couche : (fichier, filtres avant placement, à quel moment elle commence, son volume)."""
    return (entree, filtres, debut, volume)

COMMUN = [
    # la montée : le souffle joué à l'envers, qui enfle jusqu'au coup et s'arrête net
    piste("riser.wav", "areverse,atrim=start=1.10,asetpts=PTS-STARTPTS,highpass=f=180,afade=t=in:st=0:d=0.5,afade=t=out:st=1.46:d=0.06,atrim=end=1.53", 0.0, 0.50),
    # le coup : l'impact, le grave qui tombe
    piste("impact.wav", "afade=t=out:st=2.6:d=1.2", T - 0.06, 0.85),
    piste("sub.wav", "afade=t=out:st=1.8:d=1.2", T - 0.05, 0.75),
    # l'aura : une nappe qui s'ouvre juste après le coup, avec son écho
    piste("aura.wav", "aecho=0.8:0.55:260|520:0.35|0.18,afade=t=in:st=0:d=0.08,afade=t=out:st=2.6:d=1.6", T + 0.10, 0.34),
]
FRUITS = {
    "feu": [
        piste("feu.wav", "aecho=0.8:0.4:190|380:0.22|0.10", T - 0.58, 0.95),
        # le feu qui continue de ronfler : la queue du souffle, ralentie et assourdie
        piste("feu.wav", "atrim=start=0.75:end=3.4,asetpts=PTS-STARTPTS,asetrate=48000*0.62,aresample=48000,lowpass=f=1700,dynaudnorm=f=200:g=11:m=18,afade=t=in:st=0:d=0.6,afade=t=out:st=2.7:d=1.5", T + 0.25, 0.16),
        piste("feu.wav", "atrim=start=0.30:end=2.2,asetpts=PTS-STARTPTS,asetrate=48000*0.8,aresample=48000,afade=t=out:st=1.2:d=1.0", T + 2.05, 0.22),
    ],
    "foudre": [
        piste("tonnerre.wav", "afade=t=out:st=3.4:d=1.4", T - 0.55, 1.0),
        piste("zap.wav", "aecho=0.8:0.5:90:0.3", T + 0.01, 0.55),
        # les éclairs qui claquent pendant le tour (aux mêmes instants que la lampe : 0,18 0,21 0,63 0,86 du tour de 4 s)
        piste("zap.wav", "asetrate=48000*1.12,aresample=48000,aecho=0.8:0.5:110:0.3", T + 0.72, 0.42),
        piste("zap.wav", "asetrate=48000*0.88,aresample=48000,aecho=0.8:0.5:130:0.3", T + 0.84, 0.34),
        piste("zap.wav", "asetrate=48000*1.05,aresample=48000,aecho=0.8:0.5:120:0.3", T + 2.52, 0.46),
        piste("zap.wav", "asetrate=48000*0.94,aresample=48000,aecho=0.8:0.5:100:0.3", T + 3.44, 0.40),
        piste("tonnerre.wav", "atrim=start=1.2:end=4.5,asetpts=PTS-STARTPTS,lowpass=f=300,afade=t=in:st=0:d=0.3,afade=t=out:st=1.6:d=1.6", T + 2.50, 0.30),
    ],
    "explosion": [
        piste("explosion.wav", "afade=t=out:st=3.2:d=1.2", T - 0.25, 1.0),
    ] + [
        # la braise bat comme un cœur (les mêmes temps que l'image : deux coups par seconde de tour, à 0,10 et 0,30)
        piste("boom.wav", "atrim=start=0.06:end=0.42,asetpts=PTS-STARTPTS,lowpass=f=240,afade=t=out:st=0.18:d=0.18", T + k + d, v)
        for k in range(4) for d, v in ((0.10 - 0.09, 0.42), (0.30 - 0.09, 0.30))
    ],
    # ---------- lot 1 ----------
    "caoutchouc": [
        # la gomme qu'on étire pendant la montée… et qui claque au moment du coup
        piste("caoutchouc-etire.wav", "atrim=start=0.10:end=1.58,asetpts=PTS-STARTPTS,dynaudnorm=f=150:g=9:m=14,afade=t=in:st=0:d=0.25,afade=t=out:st=1.40:d=0.08", T - 1.46, 0.60),
        piste("caoutchouc-claque.wav", "atrim=start=2.16:end=2.75,asetpts=PTS-STARTPTS,aecho=0.8:0.45:70|150:0.35|0.15", T - 0.07, 0.95),
        # un deuxième tir d'élastique pendant le tour
        piste("caoutchouc-etire.wav", "atrim=start=1.85:end=2.75,asetpts=PTS-STARTPTS,dynaudnorm=f=150:g=9:m=12,afade=t=in:st=0:d=0.15,afade=t=out:st=0.80:d=0.08", T + 2.05, 0.30),
        piste("caoutchouc-claque.wav", "atrim=start=0.76:end=1.20,asetpts=PTS-STARTPTS,aecho=0.8:0.4:80:0.3", T + 2.92, 0.42),
    ] + [
        # il bat comme un tambour (les mêmes temps que l'image : à 0,10 et 0,30 de chaque seconde du tour)
        piste("boom.wav", "atrim=start=0.06:end=0.50,asetpts=PTS-STARTPTS,asetrate=48000*1.3,aresample=48000,lowpass=f=520,afade=t=out:st=0.16:d=0.16", T + k + d, v)
        for k in range(5) for d, v in ((0.10 - 0.07, 0.55 if k < 4 else 0.40), (0.30 - 0.07, 0.40 if k < 4 else 0.28))
    ],
    "tenebres": [
        # le vide qui gronde, du début à la fin ; tout est aspiré vers le coup (l'impact joué à l'envers)
        piste("tenebres-vide.wav", "atrim=start=3.0:end=9.4,asetpts=PTS-STARTPTS,afade=t=in:st=0:d=1.2,afade=t=out:st=4.6:d=1.6", 0.0, 1.5),
        piste("impact.wav", "atrim=end=1.45,areverse,lowpass=f=1100,afade=t=in:st=0:d=0.5", T - 1.45, 0.55),
        piste("tonnerre.wav", "atrim=start=1.2:end=5.0,asetpts=PTS-STARTPTS,lowpass=f=220,afade=t=in:st=0:d=0.05,afade=t=out:st=1.8:d=1.8", T + 0.05, 0.50),
        # le puits qui avale : un souffle grave qui retombe, deux fois pendant le tour
        piste("riser.wav", "atrim=end=1.6,asetrate=48000*0.55,aresample=48000,lowpass=f=700,afade=t=in:st=0:d=0.3,afade=t=out:st=1.9:d=1.0", T + 1.3, 0.30),
    ],
    "seisme": [
        # le grondement qui monte avant le coup, puis la terre qui tremble
        piste("seisme-grondement.wav", "atrim=start=0.5:end=2.1,asetpts=PTS-STARTPTS,afade=t=in:st=0:d=1.0,afade=t=out:st=1.45:d=0.1", 0.0, 0.26),
        piste("seisme-grondement.wav", "atrim=start=4.5:end=9.3,asetpts=PTS-STARTPTS,afade=t=in:st=0:d=0.04,afade=t=out:st=2.6:d=2.0", T - 0.04, 0.62),
        # l'air qui se brise comme une vitre : au coup, puis à chaque secousse du tour (0,10 et 0,60 du tour : 0,4 s et 2,4 s)
        piste("seisme-vitre.wav", "atrim=start=0.36:end=2.6,asetpts=PTS-STARTPTS,aecho=0.8:0.5:120|260:0.35|0.18,afade=t=out:st=1.4:d=0.8", T - 0.03, 0.80),
        piste("boom.wav", "atrim=start=0.06:end=0.9,asetpts=PTS-STARTPTS,lowpass=f=300,afade=t=out:st=0.4:d=0.4", T + 0.40 - 0.09, 0.70),
        piste("seisme-vitre.wav", "atrim=start=1.55:end=2.5,asetpts=PTS-STARTPTS,aecho=0.8:0.5:110:0.3,afade=t=out:st=0.6:d=0.3", T + 0.40, 0.50),
        piste("boom.wav", "atrim=start=0.06:end=0.9,asetpts=PTS-STARTPTS,lowpass=f=300,afade=t=out:st=0.4:d=0.4", T + 2.40 - 0.09, 0.70),
        piste("seisme-vitre.wav", "atrim=start=2.85:end=3.9,asetpts=PTS-STARTPTS,aecho=0.8:0.5:110:0.3,afade=t=out:st=0.7:d=0.3", T + 2.40, 0.50),
    ],
    "glace": [
        # tout gèle d'un coup, puis la glace craque
        piste("glace-gel.wav", "aecho=0.8:0.45:150|320:0.25|0.12,afade=t=out:st=3.2:d=1.0", T - 0.14, 1.0),
        # le givre qui scintille en tombant
        piste("lumiere-scintille.wav", "asetrate=48000*1.3,aresample=48000,highpass=f=1200,afade=t=out:st=2.0:d=1.4", T + 0.55, 0.22),
        piste("lumiere-scintille.wav", "asetrate=48000*1.55,aresample=48000,highpass=f=1500,afade=t=out:st=1.6:d=1.2", T + 2.35, 0.18),
        # le froid : un souffle assourdi
        piste("riser.wav", "atrim=end=2.4,asetrate=48000*0.8,aresample=48000,highpass=f=500,lowpass=f=5000,afade=t=in:st=0:d=0.8,afade=t=out:st=1.8:d=1.2", T + 0.9, 0.14),
        # la glace qui travaille encore (le craquement, ralenti), et un dernier éclat de givre
        piste("glace-gel.wav", "atrim=start=1.0:end=3.1,asetpts=PTS-STARTPTS,asetrate=48000*0.72,aresample=48000,afade=t=in:st=0:d=0.3,afade=t=out:st=1.6:d=1.2", T + 2.45, 0.42),
        piste("lumiere-scintille.wav", "asetrate=48000*1.42,aresample=48000,highpass=f=1400,afade=t=out:st=1.0:d=0.9", T + 3.45, 0.16),
    ],
    "magma": [
        # la lave qui bout (remontée d'un ton pour qu'on l'entende aussi sur un téléphone), avant et après le coup
        piste("magma-lave.wav", "atrim=start=2.0:end=4.2,asetpts=PTS-STARTPTS,asetrate=48000*1.35,aresample=48000,equalizer=f=420:t=q:w=0.9:g=9,afade=t=in:st=0:d=0.9", 0.0, 0.55),
        piste("magma-lave.wav", "atrim=start=8.6:end=15.6,asetpts=PTS-STARTPTS,asetrate=48000*1.35,aresample=48000,equalizer=f=420:t=q:w=0.9:g=9,afade=t=in:st=0:d=0.06,afade=t=out:st=3.0:d=1.6", T - 0.05, 1.25),
        # l'éruption : un souffle de feu lourd et un coup sourd
        piste("feu.wav", "asetrate=48000*0.68,aresample=48000,aecho=0.8:0.4:210|430:0.22|0.10,afade=t=out:st=2.4:d=1.2", T - 0.80, 0.70),
        piste("explosion.wav", "lowpass=f=420,afade=t=out:st=2.4:d=1.2", T - 0.27, 0.55),
        # une goutte qui tombe et grésille
        piste("feu.wav", "atrim=start=0.9:end=2.4,asetpts=PTS-STARTPTS,asetrate=48000*1.25,aresample=48000,highpass=f=900,afade=t=in:st=0:d=0.1,afade=t=out:st=0.5:d=0.6", T + 2.2, 0.16),
    ],
    "lumiere": [
        # les éclats qui convergent pendant la montée (joués à l'envers), puis la lumière qui éclate
        piste("lumiere-scintille.wav", "atrim=end=1.5,areverse,afade=t=in:st=0:d=0.5", T - 1.48, 0.42),
        piste("lumiere-scintille.wav", "aecho=0.8:0.5:140|300:0.3|0.15", T - 0.13, 0.95),
        piste("zap.wav", "asetrate=48000*1.7,aresample=48000,highpass=f=900,aecho=0.8:0.5:60:0.3", T + 0.0, 0.34),
        # les rayons qui filent pendant le tour
        piste("lumiere-scintille.wav", "asetrate=48000*1.5,aresample=48000,afade=t=out:st=1.8:d=1.2", T + 1.55, 0.30),
        piste("zap.wav", "asetrate=48000*2.1,aresample=48000,highpass=f=1200,aecho=0.8:0.5:50:0.25", T + 1.55, 0.16),
        piste("lumiere-scintille.wav", "asetrate=48000*1.2,aresample=48000,afade=t=out:st=1.4:d=1.0", T + 3.05, 0.22),
    ],
    # ---------- lot 2 ----------
    "operation": [
        # le dôme bleu qui s'ouvre : un verre qui chante, et son écho ; la lame du chirurgien qui siffle au coup
        piste("recit-verre-chante.wav", "atrim=start=0.45:end=3.6,asetpts=PTS-STARTPTS,aecho=0.8:0.5:200|410:0.3|0.15,afade=t=in:st=0:d=0.1,afade=t=out:st=2.2:d=0.9", T + 0.02, 1.5),
        piste("ts-epee.wav", "aecho=0.8:0.4:120:0.25", T - 0.40, 0.70),
        # les tranches qui glissent (0,4 s après le coup), puis se remettent en place (2,35 s)
        piste("ts-whoosh-net.wav", "asetrate=48000*1.25,aresample=48000,highpass=f=500", T + 0.45, 0.34),
        piste("ts-epee.wav", "asetrate=48000*1.35,aresample=48000,highpass=f=900,aecho=0.8:0.4:90:0.25", T + 0.36, 0.26),
        piste("ts-whoosh-net.wav", "areverse,asetrate=48000*1.1,aresample=48000,highpass=f=400,afade=t=in:st=0:d=0.2", T + 2.20, 0.30),
        # le cœur qui bat au milieu du fruit
        piste("ts-coeur.wav", "atrim=start=0.10:end=4.3,asetpts=PTS-STARTPTS,lowpass=f=420,afade=t=in:st=0:d=0.1,afade=t=out:st=3.0:d=1.1", T + 0.80, 0.85),
    ],
    "sable": [
        # le vent du désert, du début à la fin ; une rafale au coup
        piste("recit-vent-sable.wav", "atrim=start=2.0:end=8.2,asetpts=PTS-STARTPTS,highpass=f=260,afade=t=in:st=0:d=1.3,afade=t=out:st=4.4:d=1.6", 0.0, 0.62),
        piste("ts-rafale-longue.wav", "lowpass=f=5200,aecho=0.8:0.4:160|330:0.25|0.12", T - 0.45, 0.80),
        # le sable qui coule et crisse dans le verre
        piste("recit-pas-sable.wav", "atrim=start=0:end=3.6,asetpts=PTS-STARTPTS,asetrate=48000*1.5,aresample=48000,highpass=f=1500,afade=t=in:st=0:d=0.2,afade=t=out:st=1.6:d=0.7", T + 1.15, 0.34),
        piste("ts-rafale.wav", "asetrate=48000*0.7,aresample=48000,lowpass=f=4000,afade=t=in:st=0:d=0.15", T + 2.65, 0.30),
        piste("recit-pas-sable.wav", "atrim=start=3.6:end=5.9,asetpts=PTS-STARTPTS,asetrate=48000*1.7,aresample=48000,highpass=f=1800,afade=t=out:st=0.8:d=0.5", T + 3.2, 0.22),
    ],
    "resurrection": [
        # un vent qui se plaint (les âmes), une cloche grave au coup
        piste("recit-vent-plainte.wav", "atrim=start=3.5:end=9.6,asetpts=PTS-STARTPTS,highpass=f=180,afade=t=in:st=0:d=1.2,afade=t=out:st=4.4:d=1.6", 0.0, 0.66),
        piste("recit-cloche-navire.wav", "asetrate=48000*0.7,aresample=48000,aecho=0.8:0.5:300|620:0.3|0.15,afade=t=out:st=3.0:d=1.4", T - 0.02, 0.70),
        # des murmures, et l'archet glacé : un verre qui chante, plus grave
        piste("recit-murmures.wav", "atrim=start=3.6:end=7.0,asetpts=PTS-STARTPTS,highpass=f=300,afade=t=in:st=0:d=0.4,afade=t=out:st=2.4:d=1.0", T + 0.9, 1.9),
        piste("recit-verre-chante.wav", "atrim=start=0.45:end=3.5,asetpts=PTS-STARTPTS,asetrate=48000*0.75,aresample=48000,aecho=0.8:0.5:240:0.3,afade=t=in:st=0:d=0.3,afade=t=out:st=2.4:d=1.4", T + 1.5, 1.3),
    ],
    "fil": [
        # le filet qu'on tend jusqu'au coup ; le fil qui tranche (une lame, très aiguë)
        piste("cr-filet.wav", "atrim=start=0.62,asetpts=PTS-STARTPTS,afade=t=in:st=0:d=0.3", 0.0, 0.55),
        piste("ts-epee.wav", "asetrate=48000*1.6,aresample=48000,highpass=f=1100,aecho=0.8:0.5:70|150:0.3|0.15", T - 0.27, 0.62),
        # les fils tendus qui vibrent quand on les pince
        piste("cloche.wav", "asetrate=48000*1.5,aresample=48000,highpass=f=700,aecho=0.8:0.6:90|180:0.4|0.2", T + 0.80, 3.4),
        piste("recit-scintillement.wav", "asetrate=48000*1.6,aresample=48000,highpass=f=2000,aecho=0.8:0.5:120:0.3,afade=t=in:st=0:d=0.3,afade=t=out:st=2.6:d=1.4", T + 0.55, 0.55),
        piste("cloche.wav", "asetrate=48000*2.0,aresample=48000,highpass=f=900,aecho=0.8:0.6:80|160:0.4|0.2", T + 1.85, 3.0),
        piste("ts-whoosh-rapide.wav", "highpass=f=1500,afade=t=out:st=0.9:d=0.4", T + 1.25, 0.24),
        piste("cloche.wav", "asetrate=48000*1.25,aresample=48000,highpass=f=600,aecho=0.8:0.6:100|200:0.4|0.2", T + 2.90, 3.0),
        piste("ts-epee.wav", "asetrate=48000*1.9,aresample=48000,highpass=f=1500,aecho=0.8:0.5:60:0.3", T + 3.35, 0.24),
    ],
    "eclosion": [
        # un jardin : le vent dans les feuilles ; au coup, la magie et un carillon
        piste("recit-vent-arbres.wav", "atrim=start=2.0:end=8.2,asetpts=PTS-STARTPTS,afade=t=in:st=0:d=1.2,afade=t=out:st=4.4:d=1.6", 0.0, 1.0),
        piste("ts-magie.wav", "aecho=0.8:0.5:150|310:0.3|0.15", T - 0.38, 0.62),
        piste("soin.wav", "aecho=0.8:0.5:200:0.25,afade=t=out:st=1.8:d=0.7", T + 0.0, 1.5),
        # les pétales qui s'ouvrent (0,7 s après le coup), la fleur ouverte qui scintille, puis elle se referme
        piste("recit-papier-deplie.wav", "atrim=start=0:end=1.9,asetpts=PTS-STARTPTS,highpass=f=600,afade=t=in:st=0:d=0.1,afade=t=out:st=1.5:d=0.4", T + 0.70, 0.50),
        piste("recit-scintillement.wav", "asetrate=48000*1.2,aresample=48000,afade=t=out:st=1.6:d=1.0", T + 1.35, 0.42),
        piste("rt-page.wav", "highpass=f=500", T + 2.55, 0.26),
        piste("recit-papier-deplie.wav", "atrim=start=0.3:end=1.5,asetpts=PTS-STARTPTS,areverse,highpass=f=700,afade=t=in:st=0:d=0.2,afade=t=out:st=0.9:d=0.3", T + 2.45, 0.34),
    ],
    "decoupage": [
        # la lame passe… et le fruit se sépare en morceaux, avec des « pop »
        piste("ts-epee.wav", "aecho=0.8:0.4:110:0.25", T - 0.42, 0.72),
        piste("whoosh-elastique.wav", "afade=t=out:st=1.2:d=0.3", T - 0.20, 0.42),
        piste("pop-bulle.wav", "aecho=0.8:0.4:60:0.3", T + 0.30, 0.46),
        piste("pop-bulle.wav", "asetrate=48000*1.2,aresample=48000,aecho=0.8:0.4:60:0.3", T + 0.46, 0.40),
        piste("pop-bulle.wav", "asetrate=48000*0.9,aresample=48000,aecho=0.8:0.4:60:0.3", T + 0.58, 0.44),
        piste("pop-bulle.wav", "asetrate=48000*1.35,aresample=48000,aecho=0.8:0.4:60:0.3", T + 0.74, 0.36),
        piste("pop-bulle.wav", "asetrate=48000*1.1,aresample=48000,aecho=0.8:0.4:60:0.3", T + 0.92, 0.38),
        # les morceaux tournent chacun à leur rythme (une cymbale de cirque, loin), puis tout se recolle d'un coup
        piste("br-roulement.wav", "highpass=f=200,afade=t=in:st=0:d=0.6", T + 3.46 - 2.12, 0.46),
        piste("br-cymbale.wav", "highpass=f=900,afade=t=out:st=1.0:d=0.9", T + 3.50, 0.34),
        piste("ts-whoosh-net.wav", "areverse,afade=t=in:st=0:d=0.3", T + 3.02, 0.36),
        piste("rt-cadenas.wav", "atrim=start=0.45:end=0.85,asetpts=PTS-STARTPTS,aecho=0.8:0.4:70:0.3", T + 3.46, 1.6),
        piste("pop-bulle.wav", "asetrate=48000*0.7,aresample=48000", T + 3.50, 0.50),
    ],
    # ---------- lot 3 ----------
    "phenix": [
        # des flammes bleues (le feu, plus aigu et plus doux), et la lumière de la renaissance
        piste("feu.wav", "asetrate=48000*1.25,aresample=48000,aecho=0.8:0.4:170|340:0.22|0.10", T - 0.46, 0.85),
        piste("recit-nappe-brillante.wav", "atrim=start=3.0:end=8.0,asetpts=PTS-STARTPTS,afade=t=in:st=0:d=0.8,afade=t=out:st=3.0:d=1.6", T + 0.25, 2.4),
        # les ailes : trois battements
        piste("ts-rafale.wav", "asetrate=48000*0.8,aresample=48000,lowpass=f=3500,afade=t=in:st=0:d=0.12", T + 0.85, 0.40),
        piste("ts-rafale.wav", "asetrate=48000*0.75,aresample=48000,lowpass=f=3500,afade=t=in:st=0:d=0.12", T + 1.50, 0.36),
        piste("ts-rafale.wav", "asetrate=48000*0.85,aresample=48000,lowpass=f=3500,afade=t=in:st=0:d=0.12", T + 2.15, 0.32),
        # une étincelle se rallume ; le carillon de la guérison
        piste("cr-feu.wav", "asetrate=48000*1.3,aresample=48000,highpass=f=500", T + 2.85, 0.32),
        piste("soin.wav", "asetrate=48000*1.25,aresample=48000,aecho=0.8:0.5:180:0.25,afade=t=out:st=1.4:d=0.6", T + 3.05, 1.2),
        piste("feu.wav", "atrim=start=0.75:end=3.4,asetpts=PTS-STARTPTS,asetrate=48000*0.9,aresample=48000,lowpass=f=2600,dynaudnorm=f=200:g=11:m=18,afade=t=in:st=0:d=0.6,afade=t=out:st=1.9:d=1.0", T + 0.30, 0.13),
    ],
    "mochi": [
        # la pâte qu'on étire pendant la montée… et qui retombe, molle et lourde
        piste("caoutchouc-etire.wav", "atrim=start=0.40:end=1.58,asetpts=PTS-STARTPTS,asetrate=48000*0.8,aresample=48000,lowpass=f=3500,dynaudnorm=f=150:g=9:m=14,afade=t=in:st=0:d=0.25,afade=t=out:st=1.38:d=0.08", T - 1.47, 0.50),
        piste("cr-plouf.wav", "lowpass=f=1800,afade=t=out:st=1.2:d=0.8", T - 0.36, 0.70),
        piste("potion.wav", "asetrate=48000*0.75,aresample=48000,lowpass=f=2400", T - 0.58, 0.46),
        # elle s'étire en filaments (0,5 s et 2,5 s après le coup), quelques bulles dans la pâte
        piste("caoutchouc-etire.wav", "atrim=start=1.85:end=2.75,asetpts=PTS-STARTPTS,asetrate=48000*0.8,aresample=48000,lowpass=f=3200,dynaudnorm=f=150:g=9:m=12,afade=t=in:st=0:d=0.15,afade=t=out:st=0.95:d=0.1", T + 0.30, 0.30),
        piste("cr-bulles.wav", "asetrate=48000*0.7,aresample=48000,lowpass=f=2500", T + 1.55, 0.28),
        piste("whoosh-elastique.wav", "asetrate=48000*0.8,aresample=48000,lowpass=f=3800", T + 1.31, 0.42),
        piste("pop-bulle.wav", "asetrate=48000*0.6,aresample=48000,lowpass=f=2200,aecho=0.8:0.4:70:0.25", T + 3.30, 0.40),
        piste("cr-plouf.wav", "asetrate=48000*0.7,aresample=48000,lowpass=f=1500,afade=t=out:st=1.0:d=1.0", T + 3.32, 0.34),
    ],
    "fumee": [
        # un grand souffle de fumée au coup, la vapeur qui siffle
        piste("recit-souffle-monstre.wav", "atrim=start=1.95:end=3.7,asetpts=PTS-STARTPTS,highpass=f=220,afade=t=out:st=1.0:d=0.7", T - 0.06, 0.66),
        piste("riser.wav", "atrim=end=2.0,highpass=f=2500,afade=t=in:st=0:d=0.4,afade=t=out:st=1.0:d=1.0", T + 0.25, 0.16),
        # la braise qui crépite au cœur
        piste("recit-feu-de-camp.wav", "atrim=start=0:end=4.4,asetpts=PTS-STARTPTS,highpass=f=500,afade=t=in:st=0:d=0.3,afade=t=out:st=3.0:d=1.3", T + 0.20, 1.5),
        piste("ts-rafale-longue.wav", "asetrate=48000*0.6,aresample=48000,lowpass=f=1500,afade=t=in:st=0:d=0.4", T + 2.00, 0.30),
    ] + [
        # elle bat comme un cœur (les mêmes temps que l'image : à 0,10 et 0,30 de chaque seconde du tour)
        piste("boom.wav", "atrim=start=0.06:end=0.42,asetpts=PTS-STARTPTS,lowpass=f=220,afade=t=out:st=0.18:d=0.18", T + k + d, v)
        for k in range(4) for d, v in ((0.10 - 0.09, 0.32), (0.30 - 0.09, 0.22))
    ],
    "ombre": [
        # un bourdon sombre, tout est aspiré vers le coup, qui tombe sourd
        piste("rt-drone.wav", "atrim=start=4.0:end=10.2,asetpts=PTS-STARTPTS,afade=t=in:st=0:d=1.2,afade=t=out:st=4.4:d=1.6", 0.0, 0.85),
        piste("impact.wav", "atrim=end=1.45,areverse,lowpass=f=1100,afade=t=in:st=0:d=0.5", T - 1.45, 0.45),
        piste("recit-coup-sombre.wav", "afade=t=out:st=0.8:d=0.6", T - 0.04, 0.42),
        # l'ombre qui chuchote ; elle cligne des yeux (2,2 s après le coup)
        piste("rt-murmure.wav", "aecho=0.8:0.6:180|370:0.4|0.2", T + 0.90, 0.46),
        piste("rt-goutte.wav", "asetrate=48000*0.6,aresample=48000,aecho=0.8:0.6:140|290:0.4|0.2", T + 2.20, 0.26),
        piste("rt-murmure.wav", "asetrate=48000*0.8,aresample=48000,aecho=0.8:0.6:200|410:0.4|0.2,afade=t=out:st=1.2:d=0.8", T + 2.85, 0.40),
    ],
    "imitation": [
        # le verre qui monte jusqu'au coup, un éclat nacré, le verre qui chante
        piste("ts-montee-verre.wav", "atrim=start=3.0:end=4.52,asetpts=PTS-STARTPTS,afade=t=in:st=0:d=0.4", 0.0, 0.60),
        piste("cr-nacree.wav", "aecho=0.8:0.5:130|270:0.3|0.15", T - 0.30, 0.66),
        piste("recit-verre-chante.wav", "atrim=start=0.45:end=3.5,asetpts=PTS-STARTPTS,asetrate=48000*1.5,aresample=48000,aecho=0.8:0.5:160:0.3,afade=t=out:st=1.3:d=0.7", T + 0.05, 1.2),
        # il change de forme trois fois : une goutte de métal, un « chhh », puis il redevient une goutte
        piste("rt-goutte.wav", "aecho=0.8:0.6:110|230:0.4|0.2", T + 0.45, 0.50),
        piste("ts-whoosh-net.wav", "asetrate=48000*1.4,aresample=48000,highpass=f=1200", T + 1.04, 0.24),
        piste("rt-goutte.wav", "asetrate=48000*1.25,aresample=48000,aecho=0.8:0.6:110|230:0.4|0.2", T + 1.65, 0.46),
        piste("cr-cristal.wav", "asetrate=48000*1.3,aresample=48000,afade=t=out:st=1.2:d=0.6", T + 1.75, 0.9),
        piste("ts-whoosh-net.wav", "asetrate=48000*1.5,aresample=48000,highpass=f=1200", T + 2.24, 0.22),
        piste("rt-goutte.wav", "asetrate=48000*0.8,aresample=48000,aecho=0.8:0.6:110|230:0.4|0.2", T + 2.85, 0.46),
        piste("ts-whoosh-net.wav", "asetrate=48000*1.3,aresample=48000,highpass=f=1200", T + 3.44, 0.22),
        piste("recit-verre-chante.wav", "atrim=start=0.45:end=3.5,asetpts=PTS-STARTPTS,asetrate=48000*1.2,aresample=48000,aecho=0.8:0.5:160:0.3,afade=t=in:st=0:d=0.2,afade=t=out:st=0.9:d=0.5", T + 3.20, 1.0),
    ],
    "poids": [
        # le poids de fonte qui tombe au coup
        piste("ts-impact-metal.wav", "atrim=start=1.25,asetpts=PTS-STARTPTS,afade=t=in:st=0:d=0.5,afade=t=out:st=2.6:d=1.4", T - 0.78, 0.52),
        # il s'envole comme la plume (1,9 s après le coup) : un souffle léger, un scintillement
        piste("whoosh-airy.wav", "asetrate=48000*0.5,aresample=48000,aecho=0.8:0.5:120:0.3", T + 1.88, 0.46),
        piste("recit-scintillement.wav", "asetrate=48000*1.5,aresample=48000,highpass=f=1200,afade=t=out:st=0.9:d=0.6", T + 1.95, 0.24),
        # … et il retombe d'un bloc (3,4 s après le coup) : le sifflement de la chute, le coup de marteau, le boum
        piste("ts-whoosh-rapide.wav", "lowpass=f=3000", T + 2.84, 0.40),
        piste("recit-marteau.wav", "atrim=start=0.72:end=1.45,asetpts=PTS-STARTPTS,asetrate=48000*0.6,aresample=48000,aecho=0.8:0.5:90:0.3", T + 3.36, 0.72),
        piste("boom.wav", "atrim=start=0.06:end=0.9,asetpts=PTS-STARTPTS,lowpass=f=300,afade=t=out:st=0.4:d=0.4", T + 3.40 - 0.09, 0.80),
    ],
    # ---------- lot 4 ----------
    "dragon": [
        # le vent du ciel, un rugissement grave qui roule comme l'orage
        piste("recit-vent-glace.wav", "atrim=start=3.0:end=9.2,asetpts=PTS-STARTPTS,highpass=f=280,afade=t=in:st=0:d=1.2,afade=t=out:st=4.4:d=1.6", 0.0, 0.34),
        piste("ts-dragon.wav", "asetrate=48000*0.8,aresample=48000,aecho=0.8:0.5:210|430:0.3|0.15", T - 0.86, 0.82),
        piste("recit-tonnerre.wav", "atrim=start=1.0:end=5.2,asetpts=PTS-STARTPTS,lowpass=f=900,afade=t=out:st=2.4:d=1.6", T + 0.45, 0.46),
        # il ondule dans son sommeil : un souffle de flamme, un grondement qui s'éloigne
        piste("feu.wav", "asetrate=48000*0.9,aresample=48000,lowpass=f=3000,afade=t=out:st=1.6:d=1.0", T + 2.10, 0.34),
        piste("ts-dragon.wav", "asetrate=48000*0.6,aresample=48000,lowpass=f=1100,aecho=0.8:0.5:260:0.3,afade=t=out:st=1.8:d=1.2", T + 2.55, 0.36),
    ],
    "amour": [
        # la magie et un carillon au coup ; un cœur qui bat sous la pierre
        piste("ts-magie.wav", "aecho=0.8:0.5:150|310:0.3|0.15", T - 0.38, 0.52),
        piste("soin.wav", "aecho=0.8:0.5:200:0.25,afade=t=out:st=1.8:d=0.7", T + 0.0, 1.4),
        piste("ts-coeur.wav", "atrim=start=0.10:end=4.3,asetpts=PTS-STARTPTS,lowpass=f=480,afade=t=in:st=0:d=0.1,afade=t=out:st=3.0:d=1.1", T + 0.35, 0.95),
        piste("riser.wav", "atrim=end=2.2,asetrate=48000*0.8,aresample=48000,highpass=f=800,lowpass=f=5000,afade=t=in:st=0:d=0.7,afade=t=out:st=1.6:d=1.0", T + 0.8, 0.13),
        # les pétales se referment : la pierre craque en se figeant
        piste("recit-glace-craque.wav", "atrim=start=0.2:end=1.3,asetpts=PTS-STARTPTS,asetrate=48000*0.7,aresample=48000,lowpass=f=3500,afade=t=out:st=1.0:d=0.5", T + 2.55, 0.50),
        piste("recit-scintillement.wav", "asetrate=48000*1.3,aresample=48000,afade=t=out:st=1.2:d=0.9", T + 1.60, 0.30),
    ],
    "fantome": [
        # un souffle de fantôme, un éclat nacré, un verre qui chante
        piste("recit-vent-plainte.wav", "atrim=start=6.0:end=12.0,asetpts=PTS-STARTPTS,highpass=f=500,afade=t=in:st=0:d=1.2,afade=t=out:st=4.3:d=1.6", 0.0, 0.46),
        piste("cr-nacree.wav", "aecho=0.8:0.5:130|270:0.3|0.15", T - 0.30, 0.50),
        piste("recit-verre-chante.wav", "atrim=start=0.45:end=3.5,asetpts=PTS-STARTPTS,asetrate=48000*1.3,aresample=48000,aecho=0.8:0.5:180:0.3,afade=t=out:st=1.4:d=0.8", T + 0.05, 1.0),
        # un petit rire lointain (un murmure, plus aigu) ; les flammèches qui sortent et rentrent : « pouf »
        piste("rt-murmure.wav", "asetrate=48000*1.5,aresample=48000,highpass=f=600,aecho=0.8:0.7:160|330:0.5|0.3", T + 1.00, 0.36),
        piste("pop-bulle.wav", "asetrate=48000*0.5,aresample=48000,lowpass=f=1800,aecho=0.8:0.5:90:0.3", T + 0.60, 0.34),
        piste("whoosh-airy.wav", "asetrate=48000*0.6,aresample=48000,aecho=0.8:0.5:110:0.3", T + 1.70, 0.34),
        piste("pop-bulle.wav", "asetrate=48000*0.42,aresample=48000,lowpass=f=1600,aecho=0.8:0.5:90:0.3", T + 2.40, 0.34),
        piste("rt-murmure.wav", "asetrate=48000*1.7,aresample=48000,highpass=f=700,aecho=0.8:0.7:150|310:0.5|0.3,afade=t=out:st=0.8:d=0.6", T + 2.90, 0.30),
        piste("whoosh-airy.wav", "asetrate=48000*0.5,aresample=48000,aecho=0.8:0.5:110:0.3", T + 3.30, 0.30),
    ],
    "leopard": [
        # un grondement de fauve qui monte… et le feulement au coup
        piste("recit-souffle-monstre.wav", "atrim=start=0.05:end=1.25,asetpts=PTS-STARTPTS,asetrate=48000*0.7,aresample=48000,lowpass=f=900,afade=t=in:st=0:d=0.3,afade=t=out:st=1.3:d=0.35", T - 1.30, 0.80),
        piste("ts-dragon.wav", "asetrate=48000*1.25,aresample=48000,highpass=f=300,aecho=0.8:0.4:90:0.25,afade=t=out:st=0.9:d=0.5", T - 0.52, 0.50),
        # il se ramasse (un souffle court)… et bondit (2,1 s après le coup) : quatre coups de griffe sur la pierre
        piste("whoosh-airy.wav", "asetrate=48000*0.6,aresample=48000", T + 1.25, 0.30),
        piste("ts-whoosh-net.wav", "highpass=f=300", T + 2.12, 0.42),
        piste("rt-plume.wav", "atrim=start=0.05:end=0.40,asetpts=PTS-STARTPTS,asetrate=48000*0.6,aresample=48000,aecho=0.8:0.4:60:0.25", T + 2.22, 0.60),
        piste("rt-plume.wav", "atrim=start=0.05:end=0.40,asetpts=PTS-STARTPTS,asetrate=48000*0.66,aresample=48000,aecho=0.8:0.4:60:0.25", T + 2.31, 0.55),
        piste("rt-plume.wav", "atrim=start=0.05:end=0.40,asetpts=PTS-STARTPTS,asetrate=48000*0.58,aresample=48000,aecho=0.8:0.4:60:0.25", T + 2.40, 0.55),
        piste("rt-plume.wav", "atrim=start=0.05:end=0.40,asetpts=PTS-STARTPTS,asetrate=48000*0.7,aresample=48000,aecho=0.8:0.4:60:0.25", T + 2.49, 0.50),
        piste("recit-souffle-monstre.wav", "atrim=start=1.95:end=3.4,asetpts=PTS-STARTPTS,asetrate=48000*0.75,aresample=48000,lowpass=f=800,afade=t=in:st=0:d=0.2,afade=t=out:st=1.0:d=0.9", T + 3.00, 0.34),
    ],
    "bulles": [
        # des bulles qui montent jusqu'au coup, la mousse qui pétille
        piste("bulles-montee.wav", "afade=t=in:st=0:d=0.3", T - 1.22, 0.60),
        piste("potion.wav", "asetrate=48000*1.2,aresample=48000", T - 0.36, 0.40),
        piste("cr-bulles.wav", "aecho=0.8:0.4:80:0.25", T + 0.10, 0.55),
        piste("recit-feu-de-camp.wav", "atrim=start=0:end=4.4,asetpts=PTS-STARTPTS,highpass=f=3200,afade=t=in:st=0:d=0.3,afade=t=out:st=3.0:d=1.3", T + 0.25, 1.1),
        # les petites bulles qui éclatent en étoiles, un « couic » de propre
        piste("pop-bulle.wav", "asetrate=48000*1.5,aresample=48000,aecho=0.8:0.4:60:0.3", T + 0.90, 0.38),
        piste("pop-bulle.wav", "asetrate=48000*1.8,aresample=48000,aecho=0.8:0.4:60:0.3", T + 1.50, 0.34),
        piste("cr-mignon.wav", "highpass=f=400", T + 1.90, 0.30),
        piste("pop-bulle.wav", "asetrate=48000*1.3,aresample=48000,aecho=0.8:0.4:60:0.3", T + 2.15, 0.36),
        piste("br-paillettes.wav", "asetrate=48000*1.2,aresample=48000", T + 2.70, 0.50),
        piste("pop-bulle.wav", "asetrate=48000*1.65,aresample=48000,aecho=0.8:0.4:60:0.3", T + 3.30, 0.34),
        piste("cr-bulles.wav", "asetrate=48000*1.25,aresample=48000,afade=t=out:st=0.5:d=0.4", T + 3.45, 0.34),
    ],
    "glissant": [
        # un « ziip » au coup : tout glisse
        piste("whoosh-elastique.wav", "asetrate=48000*1.5,aresample=48000,highpass=f=500", T - 0.62, 0.60),
        piste("rt-goutte.wav", "aecho=0.8:0.6:110|230:0.4|0.2", T + 0.05, 0.46),
        # la goutte file autour du galet (un tour toutes les 1,3 s), la poussière glisse sans se poser
        piste("ts-whoosh-rapide.wav", "highpass=f=1500,afade=t=out:st=0.9:d=0.4", T + 0.70, 0.22),
        piste("rt-goutte.wav", "asetrate=48000*1.3,aresample=48000,aecho=0.8:0.6:110|230:0.4|0.2", T + 1.38, 0.32),
        piste("recit-scintillement.wav", "asetrate=48000*1.5,aresample=48000,highpass=f=1800,afade=t=out:st=1.4:d=1.0", T + 1.00, 0.22),
        piste("ts-whoosh-rapide.wav", "asetrate=48000*1.2,aresample=48000,highpass=f=1800,afade=t=out:st=0.8:d=0.4", T + 2.10, 0.20),
        piste("rt-goutte.wav", "asetrate=48000*1.6,aresample=48000,aecho=0.8:0.6:110|230:0.4|0.2", T + 2.71, 0.30),
        # … et une petite chute comique pour finir
        piste("whoosh-elastique.wav", "asetrate=48000*1.9,aresample=48000,highpass=f=700", T + 3.05, 0.34),
        piste("saut.wav", "asetrate=48000*0.8,aresample=48000", T + 3.50, 0.34),
    ],
    # ---------- lot 5 ----------
    "chant": [
        # un chœur qui monte (une nappe claire), la boîte à musique qui s'ouvre : une petite mélodie de clochettes
        piste("recit-nappe-brillante.wav", "atrim=start=3.0:end=9.0,asetpts=PTS-STARTPTS,afade=t=in:st=0:d=1.3,afade=t=out:st=4.2:d=1.7", 0.2, 2.6),
        piste("ts-magie.wav", "aecho=0.8:0.5:150|310:0.3|0.15", T - 0.38, 0.50),
        piste("recit-verre-chante.wav", "atrim=start=0.45:end=3.5,asetpts=PTS-STARTPTS,aecho=0.8:0.6:220|450:0.35|0.2,afade=t=in:st=0:d=0.2,afade=t=out:st=2.0:d=1.0", T + 0.10, 1.2),
        piste("cloche.wav", "asetrate=48000*2.000,aresample=48000,highpass=f=500,aecho=0.8:0.6:120|250:0.4|0.2", T + 0.70, 2.6),
        piste("cloche.wav", "asetrate=48000*2.520,aresample=48000,highpass=f=500,aecho=0.8:0.6:120|250:0.4|0.2", T + 0.95, 2.1),
        piste("cloche.wav", "asetrate=48000*2.996,aresample=48000,highpass=f=500,aecho=0.8:0.6:120|250:0.4|0.2", T + 1.20, 2.6),
        piste("cloche.wav", "asetrate=48000*4.000,aresample=48000,highpass=f=500,aecho=0.8:0.6:120|250:0.4|0.2", T + 1.45, 2.1),
        piste("cloche.wav", "asetrate=48000*3.364,aresample=48000,highpass=f=500,aecho=0.8:0.6:120|250:0.4|0.2", T + 1.70, 2.6),
        piste("cloche.wav", "asetrate=48000*2.996,aresample=48000,highpass=f=500,aecho=0.8:0.6:120|250:0.4|0.2", T + 2.20, 2.1),
        piste("cloche.wav", "asetrate=48000*2.520,aresample=48000,highpass=f=500,aecho=0.8:0.6:120|250:0.4|0.2", T + 2.45, 2.6),
        piste("cloche.wav", "asetrate=48000*2.996,aresample=48000,highpass=f=500,aecho=0.8:0.6:120|250:0.4|0.2", T + 2.70, 2.1),
        piste("cloche.wav", "asetrate=48000*4.000,aresample=48000,highpass=f=500,aecho=0.8:0.6:120|250:0.4|0.2", T + 3.20, 2.6),
    ],
    "repulsion": [
        # un « pop » d'air au coup, puis l'onde sourde qui pousse l'air (toutes les 2 s)
        piste("br-onde.wav", "asetrate=48000*0.7,aresample=48000,lowpass=f=1800", T - 0.42, 0.66),
        piste("pop-bulle.wav", "asetrate=48000*0.6,aresample=48000,aecho=0.8:0.5:90:0.3", T + 0.0, 0.50),
        piste("whoosh-airy.wav", "asetrate=48000*0.5,aresample=48000,aecho=0.8:0.5:120:0.3", T + 0.06, 0.42),
        piste("ts-rafale.wav", "asetrate=48000*0.7,aresample=48000,lowpass=f=2500,afade=t=in:st=0:d=0.2", T + 0.95, 0.24),
        piste("br-onde.wav", "asetrate=48000*0.7,aresample=48000,lowpass=f=1500", T + 1.60, 0.46),
        piste("pop-bulle.wav", "asetrate=48000*0.5,aresample=48000,aecho=0.8:0.5:90:0.3", T + 2.0, 0.36),
        piste("ts-rafale.wav", "asetrate=48000*0.6,aresample=48000,lowpass=f=2200,afade=t=in:st=0:d=0.2", T + 2.9, 0.20),
        piste("br-onde.wav", "asetrate=48000*0.65,aresample=48000,lowpass=f=1300,afade=t=out:st=0.8:d=0.6", T + 3.55, 0.36),
    ],
    "magnetisme": [
        # le métal qui claque au coup, le bourdonnement de l'aimant, la ferraille qui s'assemble
        piste("ts-impact-metal.wav", "atrim=start=1.25,asetpts=PTS-STARTPTS,afade=t=in:st=0:d=0.5,afade=t=out:st=2.2:d=1.4", T - 0.78, 0.44),
        piste("rt-drone.wav", "atrim=start=6.0:end=10.6,asetpts=PTS-STARTPTS,asetrate=48000*1.5,aresample=48000,afade=t=in:st=0:d=0.3,afade=t=out:st=2.0:d=1.0", T + 0.15, 0.60),
        piste("rt-cadenas.wav", "atrim=start=0.45:end=0.85,asetpts=PTS-STARTPTS,aecho=0.8:0.4:70:0.3", T + 0.90, 1.0),
        piste("rt-cadenas.wav", "atrim=start=0.45:end=0.85,asetpts=PTS-STARTPTS,asetrate=48000*1.3,aresample=48000,aecho=0.8:0.4:70:0.3", T + 1.70, 0.9),
        piste("cr-pieces.wav", "asetrate=48000*0.7,aresample=48000,lowpass=f=5000,afade=t=out:st=2.4:d=1.0", T + 2.00, 0.34),
        piste("rt-cadenas.wav", "atrim=start=0.45:end=0.85,asetpts=PTS-STARTPTS,asetrate=48000*0.85,aresample=48000,aecho=0.8:0.4:70:0.3", T + 2.60, 1.0),
        piste("rt-cadenas.wav", "atrim=start=0.45:end=0.85,asetpts=PTS-STARTPTS,asetrate=48000*1.15,aresample=48000,aecho=0.8:0.4:70:0.3", T + 3.30, 0.9),
    ],
    "girafe": [
        # un grand coup sourd ; le fruit se balance très haut : du bois qui craque, un souffle
        piste("impact-taiko.wav", "lowpass=f=420,afade=t=out:st=1.6:d=1.4", T - 0.04, 0.50),
        piste("recit-bois-grince.wav", "atrim=start=0.2:end=2.4,asetpts=PTS-STARTPTS,afade=t=in:st=0:d=0.2,afade=t=out:st=1.7:d=0.5", T + 0.55, 0.70),
        piste("ts-rafale-longue.wav", "asetrate=48000*0.7,aresample=48000,lowpass=f=2500,afade=t=in:st=0:d=0.3", T + 1.90, 0.30),
        piste("recit-bois-grince.wav", "atrim=start=3.9:end=5.6,asetpts=PTS-STARTPTS,afade=t=in:st=0:d=0.2,afade=t=out:st=1.2:d=0.5", T + 2.60, 0.60),
    ],
    "cire": [
        # la mèche qui s'allume, un glouglou de cire épaisse ; la mèche crépite
        piste("potion.wav", "asetrate=48000*0.6,aresample=48000,lowpass=f=2600", T - 0.72, 0.55),
        piste("cr-feu.wav", "highpass=f=300", T - 0.28, 0.46),
        piste("recit-feu-de-camp.wav", "atrim=start=0:end=4.4,asetpts=PTS-STARTPTS,highpass=f=1200,afade=t=in:st=0:d=0.3,afade=t=out:st=3.0:d=1.3", T + 0.20, 1.5),
        # les gouttes de cire qui tombent, et la cire qui craque en durcissant
        piste("rt-goutte.wav", "asetrate=48000*0.7,aresample=48000,lowpass=f=3000,aecho=0.8:0.5:100:0.3", T + 1.10, 0.36),
        piste("cr-plouf.wav", "asetrate=48000*0.6,aresample=48000,lowpass=f=1400,afade=t=out:st=0.8:d=0.8", T + 1.50, 0.26),
        piste("recit-glace-craque.wav", "atrim=start=0.2:end=1.3,asetpts=PTS-STARTPTS,asetrate=48000*1.1,aresample=48000,highpass=f=700,afade=t=out:st=0.7:d=0.3", T + 2.50, 0.30),
        piste("rt-goutte.wav", "asetrate=48000*0.62,aresample=48000,lowpass=f=3000,aecho=0.8:0.5:100:0.3", T + 3.10, 0.34),
    ],
    "glouton": [
        # un coup de canon au coup ; il aspire les cailloux… et referme d'un coup (1,7 s et 3,7 s après), il mâche, un petit rot
        piste("recit-canon.wav", "afade=t=out:st=2.0:d=1.4", T - 0.58, 0.62),
        piste("ts-whoosh-net.wav", "areverse,lowpass=f=3500,afade=t=in:st=0:d=0.4", T + 0.55, 0.36),
        piste("rt-cadenas.wav", "atrim=start=0.45:end=0.85,asetpts=PTS-STARTPTS,asetrate=48000*0.7,aresample=48000", T + 1.70, 1.2),
        piste("pop-bulle.wav", "asetrate=48000*0.45,aresample=48000,lowpass=f=1500", T + 1.72, 0.55),
        piste("potion.wav", "atrim=start=0.15:end=0.75,asetpts=PTS-STARTPTS,asetrate=48000*0.8,aresample=48000,lowpass=f=1800", T + 1.95, 0.34),
        piste("potion.wav", "atrim=start=0.15:end=0.75,asetpts=PTS-STARTPTS,asetrate=48000*0.9,aresample=48000,lowpass=f=1800", T + 2.25, 0.30),
        piste("ts-whoosh-net.wav", "areverse,lowpass=f=3500,afade=t=in:st=0:d=0.4", T + 2.60, 0.32),
        piste("rt-cadenas.wav", "atrim=start=0.45:end=0.85,asetpts=PTS-STARTPTS,asetrate=48000*0.75,aresample=48000", T + 3.70, 1.1),
        piste("recit-crapaud.wav", "asetrate=48000*0.8,aresample=48000,lowpass=f=2400,afade=t=out:st=0.5:d=0.25", T + 3.85, 0.42),
    ],
}

# les lots 6 à 8 et les reliques des techniques
from sons_nouveaux import NOUVEAUX
FRUITS.update(NOUVEAUX)


def fabriquer(fruit, sortie):
    couches = COMMUN + FRUITS[fruit]
    cmd = ["ffmpeg", "-y", "-v", "error"]
    for (f, _, _, _) in couches:
        cmd += ["-i", S + f]
    fc = []
    for i, (_, filtres, debut, volume) in enumerate(couches):
        fc.append(f"[{i}:a]aresample=48000,aformat=sample_fmts=fltp:channel_layouts=stereo,{filtres},aresample=48000,adelay={int(round(max(0, debut) * 1000))}:all=1,volume={volume}[c{i}]")
    fc.append("".join(f"[c{i}]" for i in range(len(couches))) + f"amix=inputs={len(couches)}:normalize=0:duration=longest,highpass=f=26,acompressor=threshold=-14dB:ratio=3:attack=4:release=160:makeup=2,alimiter=limit=0.89:level=false,atrim=end={DUREE},afade=t=out:st={DUREE - 0.7}:d=0.7,apad=whole_dur={DUREE}[m]")
    cmd += ["-filter_complex", ";".join(fc), "-map", "[m]", "-ar", "48000", "-ac", "2", "-c:a", "pcm_s16le", sortie]
    r = subprocess.run(cmd, capture_output=True, text=True)
    if r.returncode: print(r.stderr[-1500:]); sys.exit(1)

if __name__ == "__main__":
    import numpy as np
    for fruit in (sys.argv[1:] or list(FRUITS)):
        brut = f"son/brut-{fruit}.wav"
        fabriquer(fruit, brut)
        # au niveau des plateformes : -14 LUFS
        fin = f"son/mix-{fruit}.wav"
        subprocess.run(["ffmpeg", "-y", "-v", "error", "-i", brut, "-af", "loudnorm=I=-14:TP=-1.0:LRA=14,aresample=48000", "-c:a", "pcm_s16le", fin], check=True)
        x = np.frombuffer(subprocess.run(["ffmpeg", "-v", "error", "-i", fin, "-ac", "1", "-f", "f32le", "-"], capture_output=True).stdout, np.float32)
        pas = 12000
        env = [round(float(20 * np.log10(np.sqrt((x[i:i + pas] ** 2).mean()) + 1e-6))) for i in range(0, len(x) - pas + 1, pas)]
        print(fruit.ljust(10), round(len(x) / 48000, 2), "s ; pic", round(float(20 * np.log10(np.abs(x).max())), 1), "dBFS ; niveau par quart de seconde :", env)
