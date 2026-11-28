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
}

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
