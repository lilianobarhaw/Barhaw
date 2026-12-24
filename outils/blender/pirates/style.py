# Le pirate stylisé : la base humaine, ses formes de visage, puis des proportions de héros de jeu (grosse tête, grandes mains, jambes courtes)
import numpy as np, mh

AXES = {}
def squelette(V):
    """{os: dict(parent, tete, bout)} posés sur ce corps"""
    P, S = mh.points(V), {}
    for n, o in mh.os_().items():
        def pt(q):
            if q.get("strategy") == "CUBE" and q.get("cube_name") in P: return P[q["cube_name"]]
            if q.get("strategy") == "VERTEX": return V[q["vertex_index"]]
            if q.get("strategy") == "MEAN": return V[q["vertex_indices"]].mean(0)
            x, y, z = q["default_position"]; return np.array([x, z, -y]) * 10
        S[n] = dict(parent=o["parent"], tete=np.array(pt(o["head"])), bout=np.array(pt(o["tail"])))
    return S

def ordre(S):
    vus, l = set(), []
    def va(n):
        if n in vus: return
        p = S[n]["parent"]
        if p and p in S: va(p)
        vus.add(n); l.append(n)
    for n in S: va(n)
    return l

# (long, large, épais) par os : le long de l'os, puis dans les deux autres directions
PROP = {
    "pelvis": (0.86, 1.0, 1.02), "spine_01": (0.84, 1.02, 1.04), "spine_02": (0.84, 1.04, 1.05), "spine_03": (0.86, 1.04, 1.04),
    "neck_01": (0.62, 1.16, 1.16), "head": (1.5, 1.5, 1.5),
    "clavicle": (0.98, 1.05, 1.05), "upperarm": (0.8, 1.2, 1.2), "lowerarm": (0.8, 1.22, 1.22), "hand": (1.24, 1.26, 1.3),
    "thigh": (0.74, 1.08, 1.08), "calf": (0.72, 1.16, 1.16), "foot": (1.2, 1.24, 1.12), "ball": (1.2, 1.24, 1.12),
}
def facteur(n, prop):
    k = n.rsplit("_", 1)[0] if n.endswith(("_l", "_r")) else n
    if k in prop: return prop[k]
    if any(k.startswith(x) for x in ("thumb", "index", "middle", "ring", "pinky")): return prop["hand"]
    return (1, 1, 1)

def repere(S, n):
    """un repère : y le long de l'os"""
    a, b = S[n]["tete"], S[n]["bout"]; y = b - a; L = np.linalg.norm(y); y = y / (L or 1)
    ref = np.array([0, 0, 1.0]) if abs(y[2]) < 0.8 else np.array([1.0, 0, 0])
    x = np.cross(y, ref); x /= np.linalg.norm(x); z = np.cross(x, y)
    return np.stack([x, y, z], 1)

def proportionner(V, prop=PROP, W=None):
    """le corps aux nouvelles proportions : chaque os est étiré ou épaissi, la peau suit par ses poids"""
    S = squelette(V); W = W or poids_pleins(len(V)); N = {}
    for n in ordre(S):
        o = S[n]; p = o["parent"]; f = facteur(n, prop); R = repere(S, n)
        A = R @ np.diag([f[1], f[0], f[2]]) @ R.T
        if p and p in N: t = N[p]["A"] @ (o["tete"] - S[p]["tete"]) + N[p]["t"]
        else: t = o["tete"].copy()
        if n == "head":  # la tête grossit sur place, posée sur le cou
            pass
        N[n] = dict(A=A, t=t)
    X = np.zeros_like(V)
    for n, w in W.items():
        if n not in N: continue
        i = w[0]; q = w[1][:, None]
        X[i] += q * ((V[i] - S[n]["tete"]) @ N[n]["A"].T + N[n]["t"])
    # les points sans poids (yeux, dents, cubes) : ceux de la tête
    reste = np.setdiff1d(np.arange(len(V)), np.unique(np.concatenate([w[0] for w in W.values()])))
    if len(reste): n = "head"; X[reste] = (V[reste] - S[n]["tete"]) @ N[n]["A"].T + N[n]["t"]
    return X, S, N

_W = {}
def poids_pleins(nv):
    if nv in _W: return _W[nv]
    W, somme = {}, np.zeros(nv)
    for n, a in mh.poids().items():
        if a.size == 0: continue
        i = a[:, 0].astype(int); w = a[:, 1]; W[n] = [i, w]; np.add.at(somme, i, w)
    for n in W: W[n][1] = W[n][1] / np.maximum(1e-9, somme[W[n][0]])
    _W[nv] = W; return W
