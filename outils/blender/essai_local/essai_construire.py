# Fait tourner construire_chat SANS Blender (un faux Blender) pour une pose de saut : ça vérifie qu'il n'y a pas
# d'erreur dans le code des poses, et ça dessine la fourrure obtenue (pointes des poils, blanches ou noires) vue par
# la caméra des sprites. La peau est grossière (les formes simples sans fusion) : c'est un essai, pas un rendu.
#   python3 essai_construire.py <sortie.png> <chat> <pose|assis> <angle> [<pose> <angle> ...]
import os, sys, types, math, time
from unittest import mock
ICI = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, ICI)
os.environ["BARHAW_ESSAI_LOCAL"] = "1"
import numpy as np
import mathutils
from mathutils import Vector, Matrix
from scipy.spatial import cKDTree


class FausseBVH:
    def __init__(self, V, T):
        self.V = np.array(V, float)
        T = np.array(T)
        n = np.cross(self.V[T[:, 1]] - self.V[T[:, 0]], self.V[T[:, 2]] - self.V[T[:, 0]])
        N = np.zeros_like(self.V)
        for k in range(3):
            np.add.at(N, T[:, k], n)
        self.N = N / np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-12)
        self.arbre = cKDTree(self.V)

    @classmethod
    def FromPolygons(cls, V, T):
        return cls(V, T)

    def find_nearest(self, p):
        d, i = self.arbre.query(np.array(tuple(p)))
        return Vector(self.V[i]), Vector(self.N[i]), i, d


bvh = types.ModuleType("mathutils.bvhtree")
bvh.BVHTree = FausseBVH
sys.modules["mathutils.bvhtree"] = bvh
mathutils.bvhtree = bvh
bpy = mock.MagicMock()
sys.modules["bpy"] = bpy
sys.modules["bmesh"] = mock.MagicMock()
B = types.ModuleType("barhaw_pirates_v4")
B.lin = lambda h: tuple(int(h.lstrip("#")[i:i + 2], 16) / 255 for i in (0, 2, 4)) + (1.0,)
B.COLL = mock.MagicMock()
B.mat = lambda *a, **k: mock.MagicMock()
B.__getattr__ = lambda nom: mock.MagicMock()   # le reste du module des pirates : des leurres
sys.modules["barhaw_pirates_v4"] = B
args = sys.argv[1:]
sys.argv = ["x", "--", "/tmp/essai-sauts"]
sys.path.insert(0, os.path.dirname(ICI))
import barhaw_chats_v4 as V


class FauxMaillage:
    """La « peau » : les formes simples posées, sans ce qui est caché à l'intérieur des autres formes."""
    def __init__(self, parts):
        Vs, Ts = [], []
        for p in parts:
            Vp, Fp = V.maillage_partie(p)
            o = len(Vs)
            Vs += [tuple(v) for v in Vp]
            for f in Fp:
                for k in range(1, len(f) - 1):
                    Ts.append((f[0] + o, f[k] + o, f[k + 1] + o))
        Vs, Ts = np.array(Vs), np.array(Ts)
        dehors = V.distances(parts, Vs).min(axis=1) > -0.004
        Ts = Ts[dehors[Ts].all(axis=1)]
        garde = np.unique(Ts)
        neuf = -np.ones(len(Vs), int)
        neuf[garde] = np.arange(len(garde))
        self.co, self.tri = Vs[garde], neuf[Ts]
        n = np.cross(self.co[self.tri[:, 1]] - self.co[self.tri[:, 0]], self.co[self.tri[:, 2]] - self.co[self.tri[:, 0]])
        N = np.zeros_like(self.co)
        for k in range(3):
            np.add.at(N, self.tri[:, k], n)
        self.nr = N / np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-12)
        fm = self

        class Liste:
            def __init__(self, a, n):
                self.a, self.n = a, n
            def __len__(self):
                return self.n
            def foreach_get(self, nom, dest):
                dest[:] = self.a.reshape(-1)
        self.vertices = Liste(self.co, len(self.co))
        self.vertex_normals = Liste(self.nr, len(self.co))
        self.loop_triangles = Liste(self.tri, len(self.tri))
        self.color_attributes = mock.MagicMock()
        self.materials = mock.MagicMock()
        self.name = ""

    def calc_loop_triangles(self):
        pass

    def shade_smooth(self):
        pass


for nom in [n for n in dir(V) if n.startswith("mat_")]:   # les matières : des leurres (rien à rendre ici)
    setattr(V, nom, lambda *a, **k: mock.MagicMock())
poils = []
V.courbes_poils = lambda nom, pts, rayons, attrs, matiere, parent: poils.append((nom, pts, attrs))
V.Q.update(voxel=0.01, poils=0.1, rayon=1.0, touffes=60)

import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
from matplotlib.collections import LineCollection

CAM = np.array([0.0, -6.2, 1.05])
CIBLE = np.array([0.0, 0.0, 0.74])
fwd = (CIBLE - CAM) / np.linalg.norm(CIBLE - CAM)
droite = np.cross(fwd, [0, 0, 1.0])
droite /= np.linalg.norm(droite)
haut = np.cross(droite, fwd)
tg = math.tan(math.radians(17.5 / 2))

sortie, chat = args[0], args[1]
cas = list(zip(args[2::2], args[3::2]))
fig, axs = plt.subplots(1, len(cas), figsize=(4.2 * len(cas), 4.4))
axs = np.atleast_1d(axs)
for ax, (pose, angle) in zip(axs, cas):
    t0 = time.time()
    poils.clear()
    C = dict(V.CHATS[chat], x=0.0, y=0.0, expr="ouvert")
    if pose != "assis":
        C.update(pose=pose, expr=V.POSES_SAUT[pose].get("expr", "ouvert"))
    C["rot"] = {"face": 0.0, "gauche": -0.62, "droite": 0.62}[angle]
    C["tourne"] = C.get("tourne", 0.0) + {"gauche": -0.18, "droite": 0.18}.get(angle, 0.0)
    # le faux Blender rend la « peau » des formes posées
    Cp = dict(C, _os=V.squelette(C)) if C.get("pose") else C
    E = V.EXPRESSIONS.get(C["expr"], {})
    if "leve" in E:
        Cp = dict(Cp, leve=Cp.get("leve", 0.0) + E["leve"])
    fm = FauxMaillage(V.chat_parties(Cp))
    bpy.data.meshes.new_from_object.return_value = fm
    V.construire_chat(C, Vector((0.0, -6.2, 1.05)))
    R = np.array([list(r) for r in Matrix.Rotation(C["rot"], 3, "Z")])
    segs, couls, prof = [], [], []
    for nom, pts, attrs in poils:
        P = pts @ R.T
        d = P - CAM
        z = d @ fwd
        xy = np.stack([(d @ droite) / z / tg, (d @ haut) / z / tg], axis=-1)
        bl = attrs.get("blanc")
        bl = np.zeros(len(pts)) if bl is None else np.broadcast_to(bl, pts.shape[:2])[:, -1]
        ombre = 0.55 + 0.45 * np.clip((pts[:, -1, 2] - pts[:, 0, 2]) * 0 + 1, 0, 1)
        c = np.where(bl[:, None] > 0.5, np.array([[0.93, 0.9, 0.86]]), np.array([[0.16, 0.14, 0.2]]))
        if "moustaches" in nom:
            c = np.tile([[1.0, 1.0, 1.0]], (len(pts), 1))
        K = xy.shape[1]
        segs.append(xy[:, [0, K // 2, K - 1]])
        couls.append(c)
        prof.append(z.mean(axis=1))
    xy = np.concatenate([s.reshape(len(s), -1, 2) for s in segs])
    c = np.concatenate(couls)
    z = np.concatenate(prof)
    o = np.argsort(z)[::-1]
    ax.add_collection(LineCollection(xy[o], colors=c[o], linewidths=0.6))
    ax.set_xlim(-1, 1)
    ax.set_ylim(-1, 1)
    ax.set_aspect("equal")
    ax.set_facecolor("#8a7fa0")
    ax.set_xticks([])
    ax.set_yticks([])
    nb = sum(len(p[1]) for p in poils)
    ax.set_title(f"{chat} {pose} ({angle}) : {nb} poils, {time.time() - t0:.0f} s", fontsize=9)
    print(pose, angle, "ok", nb, "poils", [n for n, _, _ in poils], flush=True)
plt.tight_layout()
plt.savefig(sortie, dpi=90)
print("image", sortie)
