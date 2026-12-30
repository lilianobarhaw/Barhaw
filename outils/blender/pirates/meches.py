# Les cheveux, les barbes et les sourcils : des mèches sculptées (une lame bombée qui s'affine), posées sur la peau
import bpy, numpy as np
from mathutils.bvhtree import BVHTree
from mathutils import Vector
class Peau:
    def __init__(s, V, F): s.V = V; s.t = BVHTree.FromPolygons([Vector(v) for v in V.tolist()], [list(map(int, f)) for f in F])
    def rayon(s, o, d):
        d = np.asarray(d, float); d = d / np.linalg.norm(d); o = np.asarray(o, float); r = s.t.ray_cast(Vector((o + d * 3).tolist()), Vector((-d).tolist()))
        return (np.array(r[0]), np.array(r[1])) if r[0] is not None else (o, d)
    def pres(s, p):
        r = s.t.find_nearest(Vector(np.asarray(p, float).tolist())); return np.array(r[0]), np.array(r[1]), r[3]
def lisser_chemin(pts, n):
    """une courbe de Catmull-Rom qui passe par tous les points"""
    p = np.asarray(pts, float); m = len(p); u = np.linspace(0, m - 1, n); i = np.minimum(m - 2, u.astype(int)); t = (u - i)[:, None]
    a = p[np.maximum(0, i - 1)]; b = p[i]; c = p[i + 1]; d = p[np.minimum(m - 1, i + 2)]
    return .5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t ** 2 + (3 * b - a - 3 * c + d) * t ** 3)
def meche(pts, large, epais, haut, n=12, m=8, pointe=.12, racine=.7, creux=.35, tour=0.0):
    """une mèche : le long des points ; « haut » : la direction du dessus. Section en amande, bombée ; elle s'affine vers la pointe"""
    c = lisser_chemin(pts, n); T = np.gradient(c, axis=0); T /= np.maximum(1e-9, np.linalg.norm(T, axis=1))[:, None]; H = np.broadcast_to(np.asarray(haut, float), c.shape).copy()
    H -= (H * T).sum(1)[:, None] * T; H /= np.maximum(1e-9, np.linalg.norm(H, axis=1))[:, None]; B = np.cross(T, H); u = np.linspace(0, 1, n)
    k = np.where(u < .35, racine + (1 - racine) * np.sin(u / .35 * np.pi / 2), 1 - (1 - pointe) * ((u - .35) / .65) ** 1.7)
    import meches2; meches2.CARNET.append((c.copy(), H.copy(), large * np.nan_to_num(k), epais * np.nan_to_num(k)))
    V, F, UV = [], [], []
    for i in range(n):
        for j in range(m):
            a = 2 * np.pi * j / m; x = np.cos(a); y = np.sin(a); yy = y * (1 if y > 0 else creux) * (1 - .25 * x * x); V.append(c[i] + B[i] * x * large * k[i] + H[i] * yy * epais * k[i]); UV.append((j / m, u[i]))
    for i in range(n - 1):
        for j in range(m): q = (j + 1) % m; F.append([i * m + j, i * m + q, (i + 1) * m + q, (i + 1) * m + j])
    F.append(list(range(m))[::-1]); F.append([(n - 1) * m + j for j in range(m)]); return np.array(V), F, np.array(UV)
def joindre(l):
    V, F, U, k = [], [], [], 0
    for v, f, u in l: V.append(v); F += [[i + k for i in q] for q in f]; U.append(u); k += len(v)
    return np.concatenate(V), F, np.concatenate(U)
