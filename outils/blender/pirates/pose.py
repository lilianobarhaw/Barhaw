# Les articulations : des os que l'on oriente, et tout ce qui est dessus qui suit (la même règle que dans le jeu)
import numpy as np, outils3d as o3, style
OS = o3.OS; IX = {n: i for i, n in enumerate(OS)}
def rot(axe, ang):
    a = np.asarray(axe, float); a = a / np.linalg.norm(a); K = np.array([[0, -a[2], a[1]], [a[2], 0, -a[0]], [-a[1], a[0], 0]]); return np.eye(3) + np.sin(ang) * K + (1 - np.cos(ang)) * K @ K
def entre(a, b):
    a = a / np.linalg.norm(a); b = b / np.linalg.norm(b); v = np.cross(a, b); c = a @ b
    if np.linalg.norm(v) < 1e-8: return np.eye(3) if c > 0 else rot([0, 0, 1.0] if abs(a[2]) < .9 else [1.0, 0, 0], np.pi)
    return rot(v, np.arctan2(np.linalg.norm(v), c))
class Pose:
    def __init__(s, J, S): s.J = J; s.S = S; s.L = {}; s.G = {}; s.dec = np.zeros(3)
    def tourner(s, n, axe, deg): s.L[n] = rot(axe, np.radians(deg)) @ s.L.get(n, np.eye(3)); return s
    def viser(s, n, d, torsion=0.0): s.G[n] = (np.asarray(d, float), np.radians(torsion)); return s
    def calculer(s):
        R, T = {}, {}
        for n in style.ordre(s.S):
            if n not in s.J: continue
            p = s.S[n]["parent"]; j = s.J[n][0]
            if p and p in R: Rp, Tp = R[p], T[p]; jj = Rp @ (j - s.J[p][0]) + Tp
            else: Rp, jj = np.eye(3), j + s.dec
            if n in s.G:
                d, t = s.G[n]; a = Rp @ (s.J[n][1] - j); q = entre(a, d); r = rot(d, t) @ q @ Rp
            else: r = Rp @ s.L.get(n, np.eye(3))
            R[n], T[n] = r, jj
        s.R, s.T = R, T; return s
    def appliquer(s, V, W):
        X = np.zeros_like(V); tot = W.sum(1)
        for n in OS:
            w = W[:, IX[n]]
            if n not in s.R or not w.any(): continue
            i = w > 1e-5; X[i] += w[i][:, None] * ((V[i] - s.J[n][0]) @ s.R[n].T + s.T[n])
        return X / np.maximum(1e-9, tot)[:, None]
    def rigide(s, n, V): return (V - s.J[n][0]) @ s.R[n].T + s.T[n]
def poing(p, cote, k=1.0, pouce=1.0):
    """la main se ferme : chaque phalange tourne autour de l'axe des jointures"""
    J = p.J; c = "_" + cote; a = o3.n_(J["index_01" + c][0] - J["pinky_01" + c][0]); dv = o3.n_(J["middle_01" + c][1] - J["middle_01" + c][0])
    pa = o3.n_(np.cross(a, dv)); t0 = o3.n_(J["thumb_02" + c][0] - J["middle_01" + c][0]); w0 = o3.n_(J["hand_" + cote][0] - J["middle_01" + c][0]); dedans = o3.n_(J["thumb_03" + c][1] - J["index_01" + c][0]); dedans = dedans - (dedans @ dv) * dv - (dedans @ a) * a; s = 1 if np.cross(a, dv) @ dedans > 0 else -1
    for d in ("index", "middle", "ring", "pinky"):
        for i, deg in ((1, 62), (2, 82), (3, 52)): p.tourner(f"{d}_0{i}{c}", a, s * deg * k)
    t = J["thumb_01" + c]; for_ = o3.n_(np.cross(t[1] - t[0], dv))
    p.tourner("thumb_01" + c, a, s * 24 * pouce).tourner("thumb_02" + c, for_, 28 * pouce).tourner("thumb_03" + c, for_, 38 * pouce); return p
