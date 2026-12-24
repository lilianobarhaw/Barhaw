# La base humaine libre (CC0, MakeHuman / MPFB2) : lecture du maillage, des formes (« targets »), du squelette et des poids.
import gzip, json, os, numpy as np
import os
D = os.path.join(os.environ.get("MPFB2", os.path.expanduser("~/mpfb2")), "src", "mpfb", "data") + os.sep  # la base de MakeHuman (CC0) : git clone https://github.com/makehumancommunity/mpfb2
ECH = 0.1  # MakeHuman compte en décimètres ; ici en mètres
_cache = {}

def base():
    if "base" in _cache: return _cache["base"]
    V, VT, F, FT, G, groupes, g = [], [], [], [], [], {}, None
    for l in open(D + "3dobjs/base.obj"):
        c = l.split()
        if not c: continue
        if c[0] == "v": V.append([float(x) for x in c[1:4]])
        elif c[0] == "vt": VT.append([float(x) for x in c[1:3]])
        elif c[0] == "g": g = c[1]
        elif c[0] == "f":
            a = [x.split("/") for x in c[1:]]
            groupes.setdefault(g, []).append(len(F)); F.append([int(x[0]) - 1 for x in a]); FT.append([int(x[1]) - 1 for x in a])
    _cache["base"] = dict(V=np.array(V), VT=np.array(VT), F=F, FT=FT, G={k: np.array(v) for k, v in groupes.items()})
    return _cache["base"]

def forme(nom):
    """une forme : (indices, décalages)"""
    if nom in _cache: return _cache[nom]
    p = D + "targets/" + nom + ".target.gz"
    ids, d = [], []
    for l in gzip.open(p, "rt"):
        l = l.strip()
        if not l or l[0] == "#": continue
        c = l.split(); ids.append(int(c[0])); d.append([float(x) for x in c[1:4]])
    _cache[nom] = (np.array(ids, int), np.array(d).reshape(-1, 3))
    return _cache[nom]

def appliquer(V, formes):
    V = V.copy()
    for nom, w in formes.items():
        if not w: continue
        i, d = forme(nom); V[i] += d * w
    return V

def macro(genre=1.0, age="young", muscle=0.5, poids=0.5, race="caucasian", taille=0.5, ideal=0.0):
    """les grandes formes : genre 1 = homme, 0 = femme ; muscle et poids de 0 à 1 ; age : young, old ou un mélange {young: .6, old: .4}"""
    f = {}
    ages = {age: 1.0} if isinstance(age, str) else age
    races = {race: 1.0} if isinstance(race, str) else race
    def pas(x, lo, mid, hi):
        return {lo: max(0, 1 - 2 * x), mid: 1 - abs(2 * x - 1), hi: max(0, 2 * x - 1)}
    M = pas(muscle, "minmuscle", "averagemuscle", "maxmuscle"); W = pas(poids, "minweight", "averageweight", "maxweight")
    for g, wg in (("male", genre), ("female", 1 - genre)):
        for a, wa in ages.items():
            for r, wr in races.items(): f[f"macrodetails/{r}-{g}-{a}"] = f.get(f"macrodetails/{r}-{g}-{a}", 0) + wg * wa * wr
            for m, wm in M.items():
                for w, ww in W.items():
                    k = wg * wa * wm * ww
                    if k <= 1e-6: continue
                    n = f"macrodetails/universal-{g}-{a}-{m}-{w}"; f[n] = f.get(n, 0) + k
                    if ideal: n = f"macrodetails/proportions/{g}-{a}-{m}-{w}-idealproportions"; f[n] = f.get(n, 0) + k * ideal
                    if taille != 0.5: n = f"macrodetails/height/{g}-{a}-{m}-{w}-{'max' if taille > 0.5 else 'min'}height"; f[n] = f.get(n, 0) + k * abs(2 * taille - 1)
    return {k: v for k, v in f.items() if v > 1e-6}

def os_():
    """le squelette « jeu » : {nom: (parent, tête, bout)} avec les points pris au milieu des petits cubes du maillage"""
    r = json.load(open(D + "rigs/standard/rig.game_engine.json")); return r.get("bones", r)

def poids(nv=19158):
    w = json.load(open(D + "rigs/standard/weights.game_engine.json"))["weights"]
    return {k: np.array(v) for k, v in w.items()}

def points(V):
    """le milieu de chaque petit cube « joint-… »"""
    b = base(); P = {}
    for g, fs in b["G"].items():
        if g.startswith("joint-"): P[g] = V[np.unique(np.concatenate([b["F"][f] for f in fs]))].mean(0)
    return P
