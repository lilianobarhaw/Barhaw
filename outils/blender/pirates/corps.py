# Le corps de référence : proportions du héros, et de quoi tailler des vêtements dedans (le gabarit « tights » de la base suit toutes les formes)
import numpy as np, mh, style
b = mh.base()
PROP = {**style.PROP, "head": (1.66, 1.66, 1.66), "neck_01": (0.62, 1.24, 1.24), "hand": (1.36, 1.38, 1.42), "foot": (1.28, 1.3, 1.16), "ball": (1.28, 1.3, 1.16)}
BI = np.unique(np.concatenate([b["F"][i] for i in b["G"]["body"]]))
def corps(genre=1.0, muscle=.62, gras=.5, formes=None, age="young"):
    V = mh.appliquer(b["V"], {**mh.macro(genre=genre, muscle=muscle, poids=gras, age=age), **(formes or {})})
    X, S, N = style.proportionner(V, PROP); y = X[BI][:, 1]; e = 1.9 / (y.max() - y.min()); X = (X - [0, y.min(), 0]) * e
    # le squelette aux mêmes proportions
    J = {n: ((N[n]["t"] - [0, y.min(), 0]) * e, ((S[n]["bout"] - S[n]["tete"]) @ N[n]["A"].T + N[n]["t"] - [0, y.min(), 0]) * e) for n in S}
    return X, J, e
W = style.poids_pleins(19158)
def poids_de(noms):
    w = np.zeros(19158)
    for n, (i, q) in W.items():
        if any(n.startswith(k) for k in noms): w[i] += q
    return w
def groupe(g): return [b["F"][i] for i in b["G"][g]]
def extraire(faces, X, garder=None):
    """un morceau du maillage : (indices d'origine, positions, faces)"""
    if garder is not None: faces = [f for f in faces if garder(np.array(f))]
    I = np.unique(np.concatenate(faces)); u = np.full(len(X), -1); u[I] = np.arange(len(I)); return I, X[I].copy(), [[int(u[i]) for i in f] for f in faces]
def normales(V, F):
    N = np.zeros_like(V); Q = np.array([f if len(f) == 4 else [*f, f[-1]] for f in F]); a, c, d, e = (V[Q[:, k]] for k in range(4)); n = np.cross(d - a, e - c)
    for k in range(4): np.add.at(N, Q[:, k], n)
    return N / np.maximum(1e-9, np.linalg.norm(N, axis=1))[:, None]
