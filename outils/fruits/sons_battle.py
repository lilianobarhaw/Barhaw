# Les bruitages des pouvoirs des fruits sur l'île 3D de la Battle Royale (son/br-fr-<fruit>.m4a du site) :
# courts (1 à 2 s), coupés dans les couches Artlist des fruits (son/*.wav, sous la licence de Liliano), mono, −16 LUFS.
#   python3 sons_battle.py <dossier son du site>
import sys, os, subprocess
import numpy as np

SR = 44100
SON = "son"


def lire(f):
    r = subprocess.run(["ffmpeg", "-v", "error", "-i", f"{SON}/{f}.wav", "-ac", "1", "-ar", str(SR), "-f", "f32le", "-"], capture_output=True, check=True)
    return np.frombuffer(r.stdout, np.float32).copy()


def morceau(f, debut, duree, gain_db=0.0, attaque=0.004, fondu=0.35, retard=0.0):
    x = lire(f)
    a, n = int(debut * SR), int(duree * SR)
    y = x[a:a + n]
    if len(y) < n:
        y = np.pad(y, (0, n - len(y)))
    env = np.ones(n, np.float32)
    na, nf = max(1, int(attaque * SR)), max(1, int(fondu * SR))
    env[:na] = np.linspace(0, 1, na)
    env[-nf:] *= np.linspace(1, 0, nf) ** 1.5
    y = y * env * 10 ** (gain_db / 20)
    if retard:
        y = np.concatenate([np.zeros(int(retard * SR), np.float32), y])
    return y


def mixer(*couches):
    n = max(len(c) for c in couches)
    out = np.zeros(n, np.float32)
    for c in couches:
        out[:len(c)] += c
    return out


RECETTES = {
    # la foudre : le grésillement, puis le coup de tonnerre qui claque
    "foudre": lambda: mixer(morceau("zap", 0.03, 0.55, -2, fondu=0.2), morceau("tonnerre", 0.50, 1.9, 0, fondu=0.9, retard=0.06)),
    # l'explosion : le boum et son grave
    "explosion": lambda: mixer(morceau("explosion", 0.0, 1.9, 0, fondu=0.9), morceau("sub", 0.02, 1.2, -6, fondu=0.6)),
    # le caoutchouc : il s'étire, puis il claque en revenant
    "caoutchouc": lambda: mixer(morceau("caoutchouc-etire", 1.30, 0.5, 0, attaque=0.03, fondu=0.15), morceau("caoutchouc-claque", 0.70, 1.0, 2, fondu=0.5, retard=0.38)),
    # les ténèbres : le vide qui aspire, un grave
    "tenebres": lambda: mixer(morceau("tenebres-vide", 3.10, 1.8, 6, attaque=0.15, fondu=0.8), morceau("sub", 0.02, 1.4, -4, attaque=0.05, fondu=0.8, retard=0.25)),
    # la lumière : le scintillement
    "lumiere": lambda: morceau("lumiere-scintille", 0.06, 1.4, 0, fondu=0.7),
    # la glace : le gel qui prend
    "glace": lambda: morceau("glace-gel", 0.02, 1.6, 0, fondu=0.8),
    # le feu : la flamme qui souffle
    "feu": lambda: morceau("feu", 0.38, 1.4, 0, fondu=0.7),
    # le magma : un impact sourd, la lave qui bouillonne
    "magma": lambda: mixer(morceau("impact", 0.0, 1.2, -4, fondu=0.6), morceau("magma-lave", 15.0, 1.6, 4, attaque=0.05, fondu=0.8, retard=0.08)),
    # le séisme : le grondement, l'air qui se brise comme une vitre
    "seisme": lambda: mixer(morceau("seisme-grondement", 5.30, 1.9, 0, attaque=0.02, fondu=0.9), morceau("seisme-vitre", 1.95, 1.2, 0, fondu=0.6, retard=0.05)),
}


def ecrire(x, chemin):
    tmp = chemin + ".wav"
    pcm = np.clip(x, -1, 1).astype(np.float32).tobytes()
    subprocess.run(["ffmpeg", "-y", "-v", "error", "-f", "f32le", "-ar", str(SR), "-ac", "1", "-i", "-", tmp], input=pcm, check=True)
    # deux passes : on mesure, puis on règle à −16 LUFS (crête −1 dB)
    subprocess.run(["ffmpeg", "-y", "-v", "error", "-i", tmp, "-af", "loudnorm=I=-16:TP=-1:LRA=11", "-ar", str(SR), "-ac", "1", "-c:a", "aac", "-b:a", "96k", "-movflags", "+faststart", chemin], check=True)
    os.remove(tmp)


if __name__ == "__main__":
    dest = sys.argv[1]
    for f, recette in RECETTES.items():
        ecrire(recette(), f"{dest}/br-fr-{f}.m4a")
        print(f, round(os.path.getsize(f"{dest}/br-fr-{f}.m4a") / 1024), "ko")
