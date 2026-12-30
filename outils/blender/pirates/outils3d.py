# De quoi tailler : bords ordonnés, prolongements, rubans le long d'une ligne, boutons, tours (révolutions), poids par voisinage
import bpy, numpy as np, corps
from mathutils.bvhtree import BVHTree
from mathutils import Vector
from meches import lisser_chemin
def n_(v): return v / np.maximum(1e-9, np.linalg.norm(v, axis=-1, keepdims=True))
def bords(F):
    """les bords d'un maillage ouvert, en lignes ordonnées d'indices (fermées si le premier = le dernier)"""
    c = {}
    for f in F:
        for a, b in zip(f, f[1:] + f[:1]): c[(a, b)] = c.get((a, b), 0) + 1
    suiv = {}
    for (a, b) in c:
        if (b, a) not in c: suiv.setdefault(b, []).append(a)  # sens inverse des faces : on tourne autour du trou
    l, vus = [], set(); debuts = [a for a in suiv if not any(a in v for v in suiv.values())] + list(suiv)
    for a in debuts:
        if a in vus: continue
        ch = [a]; vus.add(a); x = a
        while x in suiv:
            q = [y for y in suiv[x] if y not in vus]
            if not q:
                if ch[0] in suiv[x]: ch.append(ch[0])
                break
            x = q[0]; ch.append(x); vus.add(x)
        if len(ch) > 2: l.append(ch)
    return l
class Morceau:
    """un morceau de vêtement : sommets, faces, dépliage, et d'où vient chaque sommet (pour les poids et les morphologies)"""
    def __init__(s, V=None, F=None, UV=None): s.V = np.zeros((0, 3)) if V is None else np.asarray(V, float); s.F = [] if F is None else [list(map(int, f)) for f in F]; s.UV = UV
    def copie(s): return Morceau(s.V.copy(), [f[:] for f in s.F], None if s.UV is None else s.UV.copy())
    def plus(s, o):
        k = len(s.V); s.V = np.concatenate([s.V, o.V]); s.F += [[i + k for i in f] for f in o.F]; s.UV = None if s.UV is None or o.UV is None else np.concatenate([s.UV, o.UV]); return s
    def normales(s): return corps.normales(s.V, [f if len(f) <= 4 else f[:4] for f in s.F])
def prolonger(m, ligne, rangs, f, ferme=None):
    """prolonge un bord en « rangs » rangées ; f(rang de 0 à 1, positions du bord) → positions"""
    ferme = ligne[0] == ligne[-1] if ferme is None else ferme; L = ligne[:-1] if ferme and ligne[0] == ligne[-1] else ligne; B = m.V[L].copy(); prec = list(L); n = len(L); lignes = [list(L)]; envers = any(L[0] in f and f[(f.index(L[0]) + 1) % len(f)] == L[1] for f in m.F)
    for r in range(1, rangs + 1):
        k = len(m.V); m.V = np.concatenate([m.V, f(r / rangs, B)]); act = list(range(k, k + n))
        for i in range(n if ferme else n - 1): j = (i + 1) % n; m.F.append([prec[i], act[i], act[j], prec[j]] if envers else [prec[i], prec[j], act[j], act[i]])
        prec = act; lignes.append(act)
    return lignes
def grille(P, ferme_u=False, ferme_v=False):
    """P[i][j] : une nappe de points → Morceau (u = i, v = j)"""
    P = np.asarray(P, float); a, b = P.shape[:2]; F = []
    for i in range(a if ferme_u else a - 1):
        for j in range(b if ferme_v else b - 1): i2, j2 = (i + 1) % a, (j + 1) % b; F.append([i * b + j, i * b + j2, i2 * b + j2, i2 * b + j])
    U = np.stack(np.meshgrid(np.linspace(0, 1, a), np.linspace(0, 1, b), indexing="ij"), -1).reshape(-1, 2); return Morceau(P.reshape(-1, 3), F, U)
def ruban(pts, nor, large, epais=.004, n=None, ferme=False, bombe=.4, dessous=0.0):
    """un galon plat le long d'une ligne : pts, la normale de la surface dessous, sa largeur"""
    p = np.asarray(pts, float); N = np.broadcast_to(np.asarray(nor, float), p.shape)
    if n: x = np.linspace(0, len(p) - 1, n); i = np.minimum(len(p) - 2, x.astype(int)); t = (x - i)[:, None]; N = n_(N[i] * (1 - t) + N[i + 1] * t); p = lisser_chemin(p, n)
    T = np.gradient(p, axis=0)
    if ferme: T[0] = T[-1] = p[1] - p[-2]
    T = n_(T); N = n_(N - (N * T).sum(1)[:, None] * T); B = np.cross(T, N); S = [(-1, -dessous), (-1, .55), (-.55, 1), (0, 1 + bombe), (.55, 1), (1, .55), (1, -dessous)]
    P = np.stack([p + B * (x * large / 2) + N * (y * epais) for x, y in S], 1); g = grille(P); lo = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))]); k = len(S); g.UV = np.stack([np.repeat(lo, k), np.tile([(x + 1) / 2 for x, _ in S], len(p))], 1); return g
def tube(pts, r, m=8, n=None, bouts=True, ref=(0, 1, 0)):
    p = lisser_chemin(pts, n) if n else np.asarray(pts, float); r = np.broadcast_to(np.asarray(r, float), (len(p),)) if np.ndim(r) == 0 or len(np.atleast_1d(r)) == len(p) else np.interp(np.linspace(0, 1, len(p)), np.linspace(0, 1, len(r)), r)
    T = n_(np.gradient(p, axis=0)); A = np.asarray(ref, float); P = []; X = None
    for i in range(len(p)):
        X = np.cross(T[i], A) if X is None else X - (X @ T[i]) * T[i]
        if np.linalg.norm(X) < 1e-6: X = np.cross(T[i], [1, 0, 0])
        X = X / np.linalg.norm(X); Y = np.cross(T[i], X); a = np.linspace(0, 2 * np.pi, m, endpoint=False); P.append(p[i] + r[i] * (np.cos(a)[:, None] * X + np.sin(a)[:, None] * Y))
    g = grille(P, ferme_v=True)
    lo = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))]); g.UV = np.stack([np.repeat(lo, m), np.tile(np.arange(m) / m, len(p))], 1)
    if bouts: g.F += [list(range(m))[::-1], [(len(p) - 1) * m + j for j in range(m)]]
    return g
def tour(profil, n=24, axe=(0, 1, 0), centre=(0, 0, 0), bouts=False):
    """une révolution : profil = [(rayon, hauteur), …]"""
    y = n_(np.asarray(axe, float)); x = np.cross(y, [0, 0, 1.0]); x = np.cross(y, [1.0, 0, 0]) if np.linalg.norm(x) < 1e-3 else x; x = n_(x); z = np.cross(x, y); a = np.linspace(0, 2 * np.pi, n, endpoint=False)
    P = [np.asarray(centre, float) + h * y + r * (np.cos(a)[:, None] * x + np.sin(a)[:, None] * z) for r, h in profil]; return grille(P, ferme_v=True)
def bouton(p, nor, r=.0085):
    return tour([(r * .7, -.002), (r, .0005), (r * .98, r * .28), (r * .74, r * .42), (r * .62, r * .36), (r * .4, r * .5), (1e-4, r * .56)], 14, nor, p)
class Surface:
    def __init__(s, V, F): s.V, s.F = np.asarray(V, float), F; s.t = BVHTree.FromPolygons([Vector(v) for v in s.V.tolist()], [list(map(int, f)) for f in F])
    def pres(s, p): r = s.t.find_nearest(Vector(np.asarray(p, float).tolist())); return np.array(r[0]), np.array(r[1]), r[2], r[3]
    def rayon(s, o, d): r = s.t.ray_cast(Vector(np.asarray(o, float).tolist()), Vector(np.asarray(d, float).tolist())); return None if r[0] is None else (np.array(r[0]), np.array(r[1]), r[2], r[3])
    def projeter(s, P, h=0.0): return np.array([(lambda q: q[0] + q[1] * h)(s.pres(p)) for p in P])
OS = [n for n in corps.W]
def matrice_poids():
    M = np.zeros((19158, len(OS)))
    for k, n in enumerate(OS): i, w = corps.W[n]; M[i, k] = w
    return M
_MP = matrice_poids()
def poids_par(X, V, groupes=("body", "helper-tights", "helper-skirt"), k=1.0):
    """les poids des os pour des points quelconques : ceux de l'endroit le plus proche de la base"""
    F = [f for g in groupes for f in corps.groupe(g)]; s = Surface(X, F); R = np.zeros((len(V), len(OS)))
    for a, p in enumerate(V):
        q, nn, i, d = s.pres(p); f = F[i]; w = 1 / np.maximum(1e-5, np.linalg.norm(X[f] - q, axis=1)) ** 2; R[a] = (w[:, None] * _MP[f]).sum(0) / w.sum()
    return R / np.maximum(1e-9, R.sum(1, keepdims=True))

import bmesh
def trancher(m, plans, garder):
    """coupe net le long de plans (point, normale) — les arêtes sont fendues — puis ne garde que les faces voulues"""
    me = bpy.data.meshes.new("t"); me.from_pydata(m.V.tolist(), [], m.F); b = bmesh.new(); b.from_mesh(me)
    for co, no in plans: bmesh.ops.bisect_plane(b, geom=b.verts[:] + b.edges[:] + b.faces[:], plane_co=list(map(float, co)), plane_no=list(map(float, no)), dist=1e-5)
    b.faces.ensure_lookup_table(); x = [f for f in b.faces if not garder(np.array(f.calc_center_median()))]; bmesh.ops.delete(b, geom=x, context="FACES"); b.verts.ensure_lookup_table(); b.verts.index_update()
    r = Morceau(np.array([v.co[:] for v in b.verts]), [[v.index for v in f.verts] for f in b.faces]); b.free(); bpy.data.meshes.remove(me); return r
def adoucir(m, v, tours=20):
    """une valeur par sommet, lissée de proche en proche (les rayures ne suivent plus chaque petit pli)"""
    a = np.array([(x, y) for f in m.F for x, y in zip(f, f[1:] + f[:1])]); a = np.concatenate([a, a[:, ::-1]]); n = len(m.V); d = np.maximum(1, np.bincount(a[:, 0], minlength=n)); v = np.asarray(v, float)
    for _ in range(tours): v = v * .5 + np.bincount(a[:, 0], v[a[:, 1]], minlength=n) / d * .5
    return v
def lissage(m, poids, tours=10, k=.5):
    """un lissage local : chaque sommet va vers la moyenne de ses voisins, selon son poids"""
    a = np.array([(x, y) for f in m.F for x, y in zip(f, f[1:] + f[:1])]); a = np.concatenate([a, a[:, ::-1]]); n = len(m.V); d = np.maximum(1, np.bincount(a[:, 0], minlength=n)); w = np.clip(poids, 0, 1)[:, None] * k; bd = np.zeros(n, bool)
    for l in bords(m.F): bd[l] = True
    w[bd] = 0
    for _ in range(tours):
        s = np.stack([np.bincount(a[:, 0], m.V[a[:, 1], c], minlength=n) for c in range(3)], 1) / d[:, None]; m.V = m.V * (1 - w) + s * w
    return m
