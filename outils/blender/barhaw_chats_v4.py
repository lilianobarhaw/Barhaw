# Les mascottes Barhaw : Nala et Simba, les deux chats de Liliano, en style « film d'animation »
# (grosse tête, gros yeux, fourrure poil par poil, rendu Cycles). Faits d'après ses photos :
#   Nala  : noire, tache blanche sous le menton, grande bavette blanche, pattes avant et chaussettes arrière blanches,
#           yeux vert olive ; boucle d'oreille en or et collier avec une pièce.
#   Simba : noir, menton blanc, bavette en V, petite bande jusqu'au losange blanc du ventre, doigts blancs,
#           yeux ambre à demi fermés (l'air malin), le bout de la langue qui dépasse ; petit tricorne.
#
# Version 4 : fourrure en deux couches (duvet + jarres) avec mèches et poils rebelles, yeux en couches (iris creusé
# sous une cornée transparente), doigts, truffe texturée, et un vrai décor de film (coffre au trésor, brume, lumières floues).
#
#   blender --background --factory-startup --python barhaw_chats_v4.py -- <dossier de sortie> <travail> [<travail> ...]
#   travaux : scene:apercu | scene:final | sprite:<chat>:<expression>:<angle> | saut:<chat>:<pose>:<angle>
#             | arbre:poteau | arbre:plateforme
#             | vie:<chat>:tout (toutes les images de la vie des chats, 30 i/s) | vie:<chat>:<n° du groupe> | vie:tele
#             | vieimg:<chat>:<anim>:<n°,n°> (quelques images pour un essai) ; puis : vie_images.py
#   poses de saut (pour l'arbre à chats du site) : elan, monte, descend, recep ; angles : face, gauche, droite
#   « sauts:tous » fait les 16 images de saut du site (2 chats x 4 poses x gauche/droite), puis : mascottes_images.py
import bpy, bmesh, math, os, sys, json, time, random, copy
import numpy as np
from mathutils import Vector, Matrix
from mathutils.bvhtree import BVHTree

ICI = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.normpath(os.path.join(ICI, "..", "pirates")))
import barhaw_pirates_v4 as B

ARGS = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
SORTIE = ARGS[0] if ARGS else os.path.join(ICI, "rendus")
TRAVAUX = ARGS[1:] or ["scene:apercu"]
os.makedirs(SORTIE, exist_ok=True)
Q = dict(voxel=0.0065, poils=1.0, rayon=1.0, touffes=260)   # la qualité (réglée pour chaque travail)
TAU = 2 * math.pi
Z = Vector((0.0, 0.0, 1.0))
random.seed(11)
RNG = np.random.default_rng(11)
T0 = time.time()
INFO = {"etapes": []}


def note(txt):
    INFO["etapes"].append(f"{time.time() - T0:7.1f}s {txt}")
    print(INFO["etapes"][-1], flush=True)


# ---------------------------------------------------------------- petits outils
def lisse(x):
    x = max(0.0, min(1.0, x))
    return x * x * (3 - 2 * x)


def entre(x, a, b):
    return lisse((x - a) / (b - a))


def nlisse(x, a, b):
    t = np.clip((x - a) / (b - a), 0.0, 1.0)
    return t * t * (3 - 2 * t)


lin = B.lin


def mix(a, b, t):
    return tuple(a[i] * (1 - t) + b[i] * t for i in range(4))


def normer(v):
    n = np.linalg.norm(v, axis=-1, keepdims=True)
    return v / np.maximum(n, 1e-9)


def orienter(V, F, dehors):
    vote = 0
    pas = max(1, len(F) // 500)
    for f in F[::pas]:
        p0, p1, p2 = Vector(V[f[0]]), Vector(V[f[1]]), Vector(V[f[-1]])
        n = (p1 - p0).cross(p2 - p0)
        if n.length < 1e-12:
            continue
        c = (p0 + p1 + p2) / 3
        vote += 1 if n.dot(dehors(c)) > 0 else -1
    if vote < 0:
        F = [tuple(reversed(f)) for f in F]
    return F


def creer(nom, V, F, matiere, parent=None, couleurs=None, sub=1, lisse_=True, epais=0.0, decal=1.0, ombre=True):
    me = bpy.data.meshes.new(nom)
    me.from_pydata([tuple(v) for v in V], [], [tuple(f) for f in F])
    me.update()
    if couleurs is not None:
        at = me.color_attributes.new("Col", "FLOAT_COLOR", "POINT")
        at.data.foreach_set("color", [c for col in couleurs for c in col])
    if lisse_:
        try:
            me.shade_smooth()
        except Exception:
            me.polygons.foreach_set("use_smooth", [True] * len(me.polygons))
    ob = bpy.data.objects.new(nom, me)
    B.COLL.objects.link(ob)
    ob.parent = parent
    if matiere is not None:
        me.materials.append(matiere)
    if epais:
        s = ob.modifiers.new("epaisseur", "SOLIDIFY")
        s.thickness = epais
        s.offset = decal
    if sub:
        s = ob.modifiers.new("lisse", "SUBSURF")
        s.levels = 1
        s.render_levels = sub
    if not ombre:
        ob.visible_shadow = False
    return ob


class Lot:
    def __init__(self):
        self.V, self.F = [], []

    def ajouter(self, V, F):
        o = len(self.V)
        self.V += [tuple(v) for v in V]
        self.F += [tuple(i + o for i in f) for f in F]


def cadre_de(ez, ref=None):
    ez = Vector(ez).normalized()
    ref = Vector(ref) if ref is not None else (Vector((1, 0, 0)) if abs(ez.x) < 0.9 else Vector((0, 1, 0)))
    ex = (ref - ez * ref.dot(ez)).normalized()
    ey = ez.cross(ex).normalized()
    return ex, ey, ez


def tour(profil, n, cadre, o, centre=None):
    ex, ey, ez = cadre
    V, F = [], []
    debut = 1 if profil[0][0] == 0 else 0
    fin = len(profil) - 1 if profil[-1][0] == 0 else len(profil)
    if debut:
        V.append(o + ez * profil[0][1])
    corps = profil[debut:fin]
    m = len(corps)
    b0 = len(V)
    for i in range(n):
        a = TAU * i / n
        for r, h in corps:
            V.append(o + ex * (r * math.cos(a)) + ey * (r * math.sin(a)) + ez * h)
    for i in range(n):
        for j in range(m - 1):
            a_ = b0 + i * m + j
            b_ = b0 + ((i + 1) % n) * m + j
            F.append((a_, b_, b_ + 1, a_ + 1))
    if debut:
        for i in range(n):
            F.append((0, b0 + ((i + 1) % n) * m, b0 + i * m))
    if fin < len(profil):
        c = len(V)
        V.append(o + ez * profil[-1][1])
        for i in range(n):
            F.append((c, b0 + i * m + m - 1, b0 + ((i + 1) % n) * m + m - 1))
    if centre is not None:
        F = orienter(V, F, lambda q: q - centre)
    else:
        F = orienter(V, F, lambda q: (q - o) - ez * (q - o).dot(ez))
    return V, F


def tore(c, axe, R, r, nr=14, nt=48, ech=(1.0, 1.0)):
    e1, e2, a = cadre_de(axe)
    V, F = [], []
    for j in range(nr):
        v = TAU * j / nr
        for i in range(nt):
            u = TAU * i / nt
            V.append(c + (e1 * (math.cos(u) * ech[0]) + e2 * (math.sin(u) * ech[1])) * (R + r * math.cos(v)) + a * (r * math.sin(v)))
    for j in range(nr):
        for i in range(nt):
            a_ = j * nt + i
            b_ = ((j + 1) % nr) * nt + i
            i2 = (i + 1) % nt
            F.append((a_, j * nt + i2, ((j + 1) % nr) * nt + i2, b_))

    def dehors(p):
        q = p - c
        plan = q - a * q.dot(a)
        return p - (c + plan.normalized() * R)
    return V, orienter(V, F, dehors)


def catmull(ctrl, k=24):
    ctrl = [Vector(c) for c in ctrl]
    Q = [ctrl[0] * 2 - ctrl[1]] + list(ctrl) + [ctrl[-1] * 2 - ctrl[-2]]
    out = []
    for i in range(1, len(Q) - 2):
        p0, p1, p2, p3 = Q[i - 1], Q[i], Q[i + 1], Q[i + 2]
        for s in range(k):
            t = s / k
            out.append(0.5 * ((2 * p1) + (p2 - p0) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (3 * p1 - p0 - 3 * p2 + p3) * t ** 3))
    out.append(ctrl[-1].copy())
    return out


def reechantillonner(P, pas):
    acc = [0.0]
    for i in range(1, len(P)):
        acc.append(acc[-1] + (P[i] - P[i - 1]).length)
    L = acc[-1]
    n = max(2, int(L / pas))
    out, j = [], 0
    for k in range(n + 1):
        s = L * k / n
        while j < len(P) - 2 and acc[j + 1] < s:
            j += 1
        seg = max(1e-9, acc[j + 1] - acc[j])
        out.append(P[j].lerp(P[j + 1], (s - acc[j]) / seg))
    return out, L


def tube(P, rayons, n=16, normales=None, boucle=False, bouts=True):
    m = len(P)
    T = [(P[min(m - 1, i + 1)] - P[max(0, i - 1)]).normalized() for i in range(m)] if not boucle else \
        [(P[(i + 1) % m] - P[i - 1]).normalized() for i in range(m)]
    Ns = []
    for i in range(m):
        if normales is not None:
            nn = Vector(normales[i])
        elif i == 0:
            nn = T[0].orthogonal()
        else:
            nn = Ns[-1]
        nn = (nn - T[i] * nn.dot(T[i])).normalized()
        Ns.append(nn)
    V, F = [], []
    for i in range(m):
        Bv = T[i].cross(Ns[i])
        for j in range(n):
            a = TAU * j / n
            V.append(P[i] + (Ns[i] * math.cos(a) + Bv * math.sin(a)) * rayons[i])
    lignes = m if boucle else m - 1
    for i in range(lignes):
        for j in range(n):
            a_ = i * n + j
            b_ = ((i + 1) % m) * n + j
            F.append((a_, i * n + (j + 1) % n, ((i + 1) % m) * n + (j + 1) % n, b_))
    if bouts and not boucle:
        for idx, sens in ((0, -1), (m - 1, 1)):
            c = len(V)
            V.append(P[idx] + T[idx] * sens * rayons[idx] * 0.7)
            for j in range(n):
                F.append((c, idx * n + (j + 1) % n, idx * n + j))
    F = orienter(V, F, lambda p: p - min(P, key=lambda q: (q - p).length_squared))
    return V, F


def sphere_locale(R, nw=64, nh=40):
    V = [Vector((0, 0, R))]
    for j in range(1, nh):
        th = math.pi * j / nh
        for i in range(nw):
            ph = TAU * i / nw
            V.append(Vector((math.sin(th) * math.cos(ph), math.sin(th) * math.sin(ph), math.cos(th))) * R)
    V.append(Vector((0, 0, -R)))
    F = [(0, 1 + i, 1 + (i + 1) % nw) for i in range(nw)]
    for j in range(nh - 2):
        for i in range(nw):
            a = 1 + j * nw + i
            b = 1 + j * nw + (i + 1) % nw
            F.append((a, a + nw, b + nw, b))
    last = len(V) - 1
    base = 1 + (nh - 2) * nw
    F += [(last, base + (i + 1) % nw, base + i) for i in range(nw)]
    return V, orienter(V, F, lambda q: q)


def ellipsoide(c, r, rot=None, nw=40, nh=26):
    V, F = sphere_locale(1.0, nw, nh)
    M = rot if rot is not None else Matrix.Identity(3)
    c = Vector(c)
    return [c + M @ Vector((v.x * r[0], v.y * r[1], v.z * r[2])) for v in V], F


def calotte_locale(R, axe, demi, nk=26, ni=72):
    axe = Vector(axe).normalized()
    b1 = axe.orthogonal().normalized()
    b2 = axe.cross(b1).normalized()
    V = [axe * R]
    for k in range(1, nk + 1):
        th = demi * k / nk
        for i in range(ni):
            ps = TAU * i / ni
            V.append((axe * math.cos(th) + (b1 * math.cos(ps) + b2 * math.sin(ps)) * math.sin(th)) * R)
    F = [(0, 1 + i, 1 + (i + 1) % ni) for i in range(ni)]
    for k in range(nk - 1):
        for i in range(ni):
            a = 1 + k * ni + i
            b = 1 + k * ni + (i + 1) % ni
            F.append((a, a + ni, b + ni, b))
    return V, orienter(V, F, lambda q: q)



# ---------------------------------------------------------------- les matières
def _m(nt, op, a, b, borne=False):
    n = nt.nodes.new("ShaderNodeMath")
    n.operation = op
    n.use_clamp = borne
    for i, v in enumerate((a, b)):
        if isinstance(v, (int, float)):
            n.inputs[i].default_value = v
        else:
            nt.links.new(v, n.inputs[i])
    return n.outputs[0]


def mat_peau_chat(nom):
    m = bpy.data.materials.new(nom)
    m.use_nodes = True
    nt = m.node_tree
    b = nt.nodes["Principled BSDF"]
    at = nt.nodes.new("ShaderNodeAttribute")
    at.attribute_name = "Col"
    nt.links.new(at.outputs["Color"], b.inputs["Base Color"])
    B._entree(b, ["Roughness"], 0.55)
    B._entree(b, ["Subsurface Weight", "Subsurface"], 0.3)
    if "Subsurface Radius" in b.inputs:
        b.inputs["Subsurface Radius"].default_value = (1.0, 0.32, 0.25)
    B._entree(b, ["Subsurface Scale"], 0.008)
    return m


def mat_poils(nom, noir=1.0, rougeur=0.1, rugosite=0.22, rousseur=0.3):
    """Poils (Principled Hair) : « blanc » et « pointe » sont lus sur chaque point du poil."""
    m = bpy.data.materials.new(nom)
    m.use_nodes = True
    nt = m.node_tree
    N = nt.nodes
    for n in list(N):
        if n.type == "BSDF_PRINCIPLED":
            N.remove(n)
    out = [n for n in N if n.type == "OUTPUT_MATERIAL"][0]
    h = N.new("ShaderNodeBsdfHairPrincipled")
    try:
        h.parametrization = "MELANIN"
    except Exception:
        pass
    try:
        h.model = "CHIANG"
    except Exception:
        pass
    bl = N.new("ShaderNodeAttribute")
    bl.attribute_name = "blanc"
    po = N.new("ShaderNodeAttribute")
    po.attribute_name = "pointe"
    mel = B._carte(nt, bl.outputs["Fac"], 0.0, 1.0, noir, 0.03)
    mel = _m(nt, "SUBTRACT", mel, _m(nt, "MULTIPLY", po.outputs["Fac"], 0.05), borne=True)
    nt.links.new(mel, h.inputs["Melanin"])
    nt.links.new(B._carte(nt, po.outputs["Fac"], 0.0, 1.0, rougeur, rougeur + rousseur), h.inputs["Melanin Redness"])
    B._entree(h, ["Tint"], (1.0, 0.975, 0.955, 1.0))
    B._entree(h, ["Roughness"], rugosite)
    B._entree(h, ["Radial Roughness"], 0.3)
    B._entree(h, ["Coat"], 0.1)
    B._entree(h, ["Random Color"], 0.15)
    B._entree(h, ["Random Roughness"], 0.25)
    B._entree(h, ["IOR"], 1.45)
    nt.links.new(h.outputs[0], out.inputs["Surface"])
    return m


def mat_peluche(couleur):
    m = bpy.data.materials.new("peluche-poils")
    m.use_nodes = True
    nt = m.node_tree
    for n in list(nt.nodes):
        if n.type == "BSDF_PRINCIPLED":
            nt.nodes.remove(n)
    out = [n for n in nt.nodes if n.type == "OUTPUT_MATERIAL"][0]
    h = nt.nodes.new("ShaderNodeBsdfHairPrincipled")
    try:
        h.parametrization = "COLOR"
    except Exception:
        pass
    B._entree(h, ["Color"], lin(couleur))
    B._entree(h, ["Roughness"], 0.5)
    B._entree(h, ["Radial Roughness"], 0.6)
    B._entree(h, ["Coat"], 0.0)
    B._entree(h, ["Random Color"], 0.2)
    nt.links.new(h.outputs[0], out.inputs["Surface"])
    return m


def mat_moustaches():
    m = bpy.data.materials.new("moustaches")
    m.use_nodes = True
    b = m.node_tree.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = lin("#f4f1ec")
    B._entree(b, ["Roughness"], 0.22)
    B._entree(b, ["Coat Weight", "Clearcoat"], 0.5)
    B._entree(b, ["Subsurface Weight", "Subsurface"], 0.35)
    B._entree(b, ["Subsurface Scale"], 0.003)
    return m


def mat_iris(nom, ri, rp, ex, arrets, lueur):
    """Un iris de chat sur un disque creusé : fibres, cryptes, anneau sombre au bord, pupille en ellipse."""
    m = bpy.data.materials.new(nom)
    m.use_nodes = True
    nt = m.node_tree
    N, L = nt.nodes, nt.links
    b = N["Principled BSDF"]
    co = N.new("ShaderNodeTexCoord")
    sep = N.new("ShaderNodeSeparateXYZ")
    L.new(co.outputs["Object"], sep.inputs[0])
    cb = N.new("ShaderNodeCombineXYZ")
    L.new(sep.outputs["X"], cb.inputs["X"])
    L.new(sep.outputs["Y"], cb.inputs["Y"])
    ln = N.new("ShaderNodeVectorMath")
    ln.operation = "LENGTH"
    L.new(cb.outputs[0], ln.inputs[0])
    rr = _m(nt, "DIVIDE", ln.outputs["Value"], ri)
    cp = N.new("ShaderNodeCombineXYZ")
    L.new(_m(nt, "DIVIDE", sep.outputs["X"], ex), cp.inputs["X"])
    L.new(sep.outputs["Y"], cp.inputs["Y"])
    lp = N.new("ShaderNodeVectorMath")
    lp.operation = "LENGTH"
    L.new(cp.outputs[0], lp.inputs[0])
    rpup = _m(nt, "DIVIDE", lp.outputs["Value"], ri)
    ang = _m(nt, "ARCTAN2", sep.outputs["Y"], sep.outputs["X"])
    cf = N.new("ShaderNodeCombineXYZ")
    L.new(_m(nt, "MULTIPLY", ang, 7.0), cf.inputs["X"])
    L.new(_m(nt, "MULTIPLY", rr, 14.0), cf.inputs["Y"])
    fibres = B._rampe(nt, B._bruit(nt, 1.6, 12, cf.outputs[0]), [(0.25, (0.5, 0.5, 0.5, 1)), (0.75, (1.0, 1.0, 1.0, 1))])
    cg = N.new("ShaderNodeCombineXYZ")
    L.new(_m(nt, "MULTIPLY", ang, 3.0), cg.inputs["X"])
    L.new(_m(nt, "MULTIPLY", rr, 5.0), cg.inputs["Y"])
    vo = N.new("ShaderNodeTexVoronoi")
    vo.inputs["Scale"].default_value = 2.2
    L.new(cg.outputs[0], vo.inputs["Vector"])
    cryptes = B._carte(nt, vo.outputs["Distance"], 0.05, 0.25, 0.55, 1.0)
    iris = B._rampe(nt, rr, [(p, lin(h)) for p, h in arrets])
    mu = N.new("ShaderNodeVectorMath")
    mu.operation = "MULTIPLY"
    L.new(iris, mu.inputs[0])
    L.new(fibres, mu.inputs[1])
    col = mu.outputs[0]
    col = B._melanger(nt, _m(nt, "MULTIPLY", _m(nt, "SUBTRACT", 1.0, cryptes), 0.8), col, (0.06, 0.04, 0.01, 1.0))
    # le collier clair autour de la pupille
    collier = _m(nt, "MULTIPLY", B._carte(nt, rpup, rp, rp + 0.07, 1.0, 0.0), B._carte(nt, rpup, rp - 0.01, rp + 0.01, 0.0, 1.0))
    col = B._melanger(nt, _m(nt, "MULTIPLY", collier, 0.45), col, lin(arrets[0][1]))
    pupille = B._carte(nt, rpup, rp - 0.015, rp + 0.012, 1.0, 0.0)
    col = B._melanger(nt, pupille, col, (0.001, 0.001, 0.0015, 1.0))
    L.new(col, b.inputs["Base Color"])
    B._entree(b, ["Emission Color", "Emission"], lin(arrets[2][1]))
    L.new(_m(nt, "MULTIPLY", _m(nt, "MULTIPLY", B._carte(nt, rr, 0.85, 1.0, 1.0, 0.0), _m(nt, "SUBTRACT", 1.0, pupille)), lueur),
          b.inputs["Emission Strength"])
    B._entree(b, ["Roughness"], 0.6)
    B._entree(b, ["Specular IOR Level", "Specular"], 0.0)
    co2 = N.new("ShaderNodeTexCoord")
    bump = N.new("ShaderNodeBump")
    bump.inputs["Strength"].default_value = 0.35
    L.new(B._bruit(nt, 1.6, 12, cf.outputs[0]), bump.inputs["Height"])
    L.new(bump.outputs["Normal"], b.inputs["Normal"])
    return m


def mat_oeil(nom, R, ri, rp, ex, arrets, lueur):
    """L'iris remplit presque tout l'œil (comme chez les chats) ; la pupille est une ellipse (ex = largeur relative)."""
    m = bpy.data.materials.new(nom)
    m.use_nodes = True
    nt = m.node_tree
    N, L = nt.nodes, nt.links
    b = N["Principled BSDF"]
    co = N.new("ShaderNodeTexCoord")
    sep = N.new("ShaderNodeSeparateXYZ")
    L.new(co.outputs["Object"], sep.inputs[0])
    cb = N.new("ShaderNodeCombineXYZ")
    L.new(sep.outputs["X"], cb.inputs["X"])
    L.new(sep.outputs["Y"], cb.inputs["Y"])
    ln = N.new("ShaderNodeVectorMath")
    ln.operation = "LENGTH"
    L.new(cb.outputs[0], ln.inputs[0])
    rr = _m(nt, "DIVIDE", ln.outputs["Value"], R)
    cp = N.new("ShaderNodeCombineXYZ")
    L.new(_m(nt, "DIVIDE", sep.outputs["X"], ex), cp.inputs["X"])
    L.new(sep.outputs["Y"], cp.inputs["Y"])
    lp = N.new("ShaderNodeVectorMath")
    lp.operation = "LENGTH"
    L.new(cp.outputs[0], lp.inputs[0])
    rpup = _m(nt, "DIVIDE", lp.outputs["Value"], R)
    ang = _m(nt, "ARCTAN2", sep.outputs["Y"], sep.outputs["X"])
    cf = N.new("ShaderNodeCombineXYZ")
    L.new(_m(nt, "MULTIPLY", ang, 6.0), cf.inputs["X"])
    L.new(_m(nt, "MULTIPLY", rr, 11.0), cf.inputs["Y"])
    fibres = B._rampe(nt, B._bruit(nt, 1.8, 10, cf.outputs[0]), [(0.28, (0.55, 0.55, 0.55, 1)), (0.72, (1.0, 1.0, 1.0, 1))])
    taches = B._rampe(nt, B._bruit(nt, 9.0, 4, cf.outputs[0]), [(0.45, (1, 1, 1, 1)), (0.75, (0.7, 0.62, 0.45, 1))])
    iris = B._rampe(nt, rr, [(p * ri, lin(h)) for p, h in arrets])
    sc = N.new("ShaderNodeVectorMath")
    sc.operation = "MULTIPLY"
    L.new(iris, sc.inputs[0])
    L.new(fibres, sc.inputs[1])
    sc2 = N.new("ShaderNodeVectorMath")
    sc2.operation = "MULTIPLY"
    L.new(sc.outputs[0], sc2.inputs[0])
    L.new(taches, sc2.inputs[1])
    col = sc2.outputs[0]
    pupille = B._carte(nt, rpup, rp - 0.025, rp + 0.015, 1.0, 0.0)
    col = B._melanger(nt, pupille, col, (0.002, 0.002, 0.003, 1.0))
    devant = B._carte(nt, sep.outputs["Z"], 0.05 * R, 0.25 * R, 0.0, 1.0)
    col = B._melanger(nt, devant, (0.02, 0.018, 0.012, 1.0), col)
    L.new(col, b.inputs["Base Color"])
    B._entree(b, ["Emission Color", "Emission"], lin(arrets[len(arrets) // 2][1]))
    L.new(_m(nt, "MULTIPLY", _m(nt, "MULTIPLY", devant, _m(nt, "SUBTRACT", 1.0, pupille)), lueur), b.inputs["Emission Strength"])
    B._entree(b, ["Roughness"], 0.45)
    B._entree(b, ["Specular IOR Level", "Specular"], 0.0)
    return m


def mat_cornee():
    m = bpy.data.materials.new("cornee")
    m.use_nodes = True
    b = m.node_tree.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = (1, 1, 1, 1)
    B._entree(b, ["Transmission Weight", "Transmission"], 1.0)
    B._entree(b, ["Roughness"], 0.0)
    B._entree(b, ["IOR"], 1.3)
    return m


def mat_simple(nom, couleur, rough=0.5, sss=0.0, coat=0.0, bosses=0.0, echelle=400, metal=0.0, lumiere=0.0, verre=False):
    m = bpy.data.materials.new(nom)
    m.use_nodes = True
    nt = m.node_tree
    b = nt.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = lin(couleur)
    B._entree(b, ["Roughness"], rough)
    B._entree(b, ["Metallic"], metal)
    if sss:
        B._entree(b, ["Subsurface Weight", "Subsurface"], sss)
        B._entree(b, ["Subsurface Scale"], 0.01)
    if coat:
        B._entree(b, ["Coat Weight", "Clearcoat"], coat)
    if verre:
        B._entree(b, ["Transmission Weight", "Transmission"], 1.0)
        B._entree(b, ["IOR"], 1.76)
    if lumiere:
        B._entree(b, ["Emission Color", "Emission"], lin(couleur))
        B._entree(b, ["Emission Strength"], lumiere)
    if bosses:
        co = nt.nodes.new("ShaderNodeTexCoord")
        vo = nt.nodes.new("ShaderNodeTexVoronoi")
        vo.inputs["Scale"].default_value = echelle
        nt.links.new(co.outputs["Object"], vo.inputs["Vector"])
        bump = nt.nodes.new("ShaderNodeBump")
        bump.inputs["Strength"].default_value = bosses
        nt.links.new(vo.outputs["Distance"], bump.inputs["Height"])
        nt.links.new(bump.outputs["Normal"], b.inputs["Normal"])
    return m


def mat_plancher():
    """Le plancher du pont : planches décalées, joints sombres, veines du bois."""
    m = bpy.data.materials.new("plancher")
    m.use_nodes = True
    nt = m.node_tree
    N, L = nt.nodes, nt.links
    b = N["Principled BSDF"]
    co = N.new("ShaderNodeTexCoord")
    br = N.new("ShaderNodeTexBrick")
    br.offset = 0.37
    br.inputs["Scale"].default_value = 1.0
    br.inputs["Mortar Size"].default_value = 0.006
    br.inputs["Brick Width"].default_value = 1.7
    br.inputs["Row Height"].default_value = 0.2
    br.inputs["Color1"].default_value = lin("#6d4529")
    br.inputs["Color2"].default_value = lin("#4e301c")
    br.inputs["Mortar"].default_value = lin("#120a06")
    br.inputs["Bias"].default_value = 0.0
    L.new(co.outputs["Object"], br.inputs["Vector"])
    wv = N.new("ShaderNodeTexWave")
    wv.wave_type = "BANDS"
    wv.bands_direction = "X"
    wv.inputs["Scale"].default_value = 6
    wv.inputs["Distortion"].default_value = 10
    wv.inputs["Detail"].default_value = 6
    L.new(co.outputs["Object"], wv.inputs["Vector"])
    veines = B._carte(nt, wv.outputs["Fac"], 0.0, 1.0, 0.72, 1.12)
    col = _echelle_v(nt, br.outputs["Color"], veines)
    L.new(col, b.inputs["Base Color"])
    B._entree(b, ["Roughness"], 0.55)
    L.new(B._carte(nt, B._bruit(nt, 3, 4), 0.3, 0.7, 0.4, 0.7), b.inputs["Roughness"])
    bump = N.new("ShaderNodeBump")
    bump.inputs["Strength"].default_value = 0.4
    ad = _m(nt, "ADD", _m(nt, "MULTIPLY", br.outputs["Fac"], 1.0), _m(nt, "MULTIPLY", wv.outputs["Fac"], 0.08))
    L.new(ad, bump.inputs["Height"])
    L.new(bump.outputs["Normal"], b.inputs["Normal"])
    return m


def _echelle_v(nt, col, fac):
    sc = nt.nodes.new("ShaderNodeVectorMath")
    sc.operation = "SCALE"
    nt.links.new(col, sc.inputs[0])
    if isinstance(fac, (int, float)):
        sc.inputs["Scale"].default_value = fac
    else:
        nt.links.new(fac, sc.inputs["Scale"])
    return sc.outputs["Vector"]


def mat_sisal():
    m = bpy.data.materials.new("sisal")
    m.use_nodes = True
    nt = m.node_tree
    N, L = nt.nodes, nt.links
    b = N["Principled BSDF"]
    co = N.new("ShaderNodeTexCoord")
    mp = N.new("ShaderNodeMapping")
    mp.inputs["Scale"].default_value = (1.0, 1.0, 9.0)
    L.new(co.outputs["Object"], mp.inputs["Vector"])
    nz = N.new("ShaderNodeTexNoise")
    nz.inputs["Scale"].default_value = 160
    nz.inputs["Detail"].default_value = 12
    L.new(mp.outputs["Vector"], nz.inputs["Vector"])
    col = B._rampe(nt, nz.outputs["Fac"], [(0.3, lin("#8e7448")), (0.55, lin("#c9ad7b")), (0.75, lin("#e2cc9c"))])
    L.new(col, b.inputs["Base Color"])
    B._entree(b, ["Roughness"], 0.85)
    B._entree(b, ["Sheen Weight", "Sheen"], 0.4)
    bump = N.new("ShaderNodeBump")
    bump.inputs["Strength"].default_value = 0.9
    L.new(nz.outputs["Fac"], bump.inputs["Height"])
    L.new(bump.outputs["Normal"], b.inputs["Normal"])
    return m


# ---------------------------------------------------------------- les poils (courbes)
def courbes_poils(nom, pts, rayons, attrs, matiere, parent):
    """pts (n, k, 3), rayons (n, k), attrs {nom: (n, k)} -> un objet « Curves » (ou maillage + nœuds si besoin)."""
    n, k, _ = pts.shape
    try:
        crv = bpy.data.hair_curves.new(nom)
        crv.add_curves([k] * n)
        crv.attributes["position"].data.foreach_set("vector", pts.reshape(-1).astype(np.float32))
        ra = crv.attributes.get("radius") or crv.attributes.new("radius", "FLOAT", "POINT")
        ra.data.foreach_set("value", rayons.reshape(-1).astype(np.float32))
        for an, av in attrs.items():
            at = crv.attributes.new(an, "FLOAT", "POINT")
            at.data.foreach_set("value", np.broadcast_to(av, (n, k)).reshape(-1).astype(np.float32))
        crv.materials.append(matiere)
        ob = bpy.data.objects.new(nom, crv)
        B.COLL.objects.link(ob)
        ob.parent = parent
        INFO.setdefault("poils", []).append(f"{nom}: {n} courbes")
        return ob
    except Exception as e:
        INFO.setdefault("poils", []).append(f"{nom}: maillage+noeuds ({e})")
    me = bpy.data.meshes.new(nom)
    me.vertices.add(n * k)
    me.vertices.foreach_set("co", pts.reshape(-1).astype(np.float32))
    idx = np.arange(n * k).reshape(n, k)
    ed = np.stack([idx[:, :-1].reshape(-1), idx[:, 1:].reshape(-1)], axis=1)
    me.edges.add(len(ed))
    me.edges.foreach_set("vertices", ed.reshape(-1).astype(np.int32))
    a1 = me.attributes.new("rayon", "FLOAT", "POINT")
    a1.data.foreach_set("value", rayons.reshape(-1).astype(np.float32))
    for an, av in attrs.items():
        at = me.attributes.new(an, "FLOAT", "POINT")
        at.data.foreach_set("value", np.broadcast_to(av, (n, k)).reshape(-1).astype(np.float32))
    me.update()
    ob = bpy.data.objects.new(nom, me)
    B.COLL.objects.link(ob)
    ob.parent = parent
    ng = bpy.data.node_groups.new("poils", "GeometryNodeTree")
    ng.interface.new_socket(name="Geometry", in_out="INPUT", socket_type="NodeSocketGeometry")
    ng.interface.new_socket(name="Geometry", in_out="OUTPUT", socket_type="NodeSocketGeometry")
    gi = ng.nodes.new("NodeGroupInput")
    go = ng.nodes.new("NodeGroupOutput")
    mc = ng.nodes.new("GeometryNodeMeshToCurve")
    sr = ng.nodes.new("GeometryNodeSetCurveRadius")
    na = ng.nodes.new("GeometryNodeInputNamedAttribute")
    na.data_type = "FLOAT"
    na.inputs["Name"].default_value = "rayon"
    sm = ng.nodes.new("GeometryNodeSetMaterial")
    sm.inputs["Material"].default_value = matiere
    ng.links.new(gi.outputs[0], mc.inputs["Mesh"])
    ng.links.new(mc.outputs["Curve"], sr.inputs["Curve"])
    ng.links.new(na.outputs["Attribute"], sr.inputs["Radius"])
    ng.links.new(sr.outputs["Curve"], sm.inputs["Geometry"])
    ng.links.new(sm.outputs["Geometry"], go.inputs[0])
    md = ob.modifiers.new("poils", "NODES")
    md.node_group = ng
    me.materials.append(matiere)
    return ob



# ---------------------------------------------------------------- un chat
PIVOT = Vector((0.0, -0.06, 0.8))


def tete_mat(C, repos=False):
    R = Matrix.Rotation(C.get("tourne", 0.0), 3, "Z") @ Matrix.Rotation(C.get("penche", 0.0), 3, "Y") @ Matrix.Rotation(C.get("leve", 0.0), 3, "X")
    if C.get("_os") and not repos:
        R = C["_os"]["tete"].to_3x3() @ R
    return R


def TT(C, p):
    """Un point de la tête (dans la pose droite) -> sa place quand la tête penche (et suit le corps dans une pose de saut)."""
    piv = C["_os"]["tete"] @ PIVOT if C.get("_os") else PIVOT
    return piv + tete_mat(C) @ (Vector(p) - PIVOT)


def TD(C, d):
    return tete_mat(C) @ Vector(d)


# ---------------------------------------------------------------- les poses de saut (pour le site)
# Le chat est fait assis. Pour les sauts, chaque partie suit un « os » : une transformation rigide de la pose assise
# vers la pose voulue (le bassin, le buste, la tête, les pattes avant en deux morceaux, les pattes arrière en trois).
# La peau est refondue dans la pose, la fourrure est tirée sur cette peau, mais les taches blanches se lisent dans la
# pose assise : chaque point de la peau retrouve sa place d'origine (voir au_repos).
J_VENTRE = Vector((0.0, 0.05, 0.45))   # le milieu du chat (pour l'incliner en entier)
J_DOS = Vector((0.0, 0.02, 0.45))      # entre le buste et le bassin
J_BASSIN = Vector((0.0, 0.15, 0.24))


def j_epaule(s):
    return Vector((s * 0.112, -0.12, 0.52))


def j_coude(s):
    return Vector((s * 0.110, -0.17, 0.3075))


def j_poignet(s):
    return Vector((s * 0.108, -0.22, 0.095))


def j_hanche(s):
    return Vector((s * 0.18, 0.2, 0.3))


def j_genou(s):
    return Vector((s * 0.22, -0.02, 0.17))


def j_talon(s):
    return Vector((s * 0.25, 0.09, 0.06))


# Les angles sont en radians, autour de l'axe gauche-droite du chat : > 0 penche vers l'avant (vers la caméra),
# < 0 relève l'avant (le menton, les pattes). « sol » : les pattes restent posées, le coude plie tout seul.
POSES_SAUT = {
    # il se ramasse avant de sauter : le poitrail descend, les épaules pointent, la tête reste levée vers la plateforme,
    # la queue s'allonge derrière
    "elan": dict(
        bassin=0.12,
        buste=dict(rot=0.46, dz=-0.1),
        tete=dict(rot=-0.56),
        avant=dict(sol=(-0.05, 0.0, 0.015)),
        arriere="sol",
        ventre=(1.05, 1.0, 0.93),
        queue=[(0, 0.36, 0.14), (0.04, 0.52, 0.07), (0.08, 0.7, 0.05), (0.1, 0.88, 0.07), (0.08, 1.02, 0.14), (0.03, 1.1, 0.24)],
        expr="saut", sol=True),
    # il monte : le corps s'étire vers le haut, les pattes avant tendues vers la plateforme (sous le menton),
    # les pattes arrière encore tendues de la poussée, la queue qui suit en bas
    "monte": dict(
        corps=dict(rot=0.22, dz=0.1),
        buste=dict(rot=-0.08, dz=0.05),
        tete=dict(rot=-0.42),
        avant=dict(angles=(-1.75, -0.55, 0.35), ecart=0.16),
        arriere=(1.25, -1.6, 1.9, 0.07),
        ventre=(0.94, 1.0, 1.12),
        queue=[(0, 0.36, 0.14), (0.0, 0.5, 0.06), (0.03, 0.62, -0.06), (0.08, 0.72, -0.2), (0.13, 0.78, -0.36), (0.18, 0.78, -0.5)],
        expr="saut", sol=False),
    # il descend : il plonge vers la plateforme du dessous, les pattes avant tendues vers le bas pour se poser,
    # l'arrière replié et relevé, la queue en l'air pour l'équilibre, la tête qui regarde où il va
    "descend": dict(
        corps=dict(rot=1.25, dz=0.06),
        bassin=-0.15,
        buste=dict(rot=0.0, dz=0.02),
        tete=dict(rot=-1.0),
        avant=dict(angles=(-2.05, 0.18, 0.6), ecart=0.12),
        arriere=(0.98, -1.47, 2.11, 0.06),
        ventre=(0.96, 1.0, 1.08),
        queue=[(0, 0.36, 0.14), (0.0, 0.52, 0.16), (0.03, 0.66, 0.2), (0.07, 0.8, 0.28), (0.12, 0.9, 0.4), (0.16, 0.94, 0.54)],
        expr="saut", sol=False),
    # il se réceptionne : les pattes avant amortissent (bien écartées), le poitrail tout bas, l'arrière encore en l'air
    "recep": dict(
        corps=dict(rot=0.3, dz=0.02),
        bassin=0.1,
        buste=dict(rot=0.3, dz=-0.12),
        tete=dict(rot=-0.7),
        avant=dict(sol=(-0.08, 0.0, 0.05)),
        arriere=(0.5, -0.55, 0.45, 0.05),
        ventre=(1.07, 1.0, 0.9),
        queue=[(0, 0.36, 0.14), (0.02, 0.5, 0.18), (0.05, 0.62, 0.26), (0.1, 0.72, 0.38), (0.16, 0.76, 0.52), (0.2, 0.72, 0.64)],
        expr="content", sol=True),
}


def _rot(piv, ax=0.0, ay=0.0, az=0.0):
    piv = Vector(piv)
    R = Matrix.Rotation(az, 4, "Z") @ Matrix.Rotation(ay, 4, "Y") @ Matrix.Rotation(ax, 4, "X")
    return Matrix.Translation(piv) @ R @ Matrix.Translation(-piv)


def _vers(a0, b0, a1, b1):
    """La transformation rigide qui amène le segment a0-b0 sur a1-b1 (même longueur), en tournant au plus court."""
    d0 = (b0 - a0).normalized()
    d1 = (b1 - a1).normalized()
    ax = d0.cross(d1)
    s, c = ax.length, d0.dot(d1)
    if s < 1e-9:
        R = Matrix.Identity(4) if c > 0 else Matrix.Rotation(math.pi, 4, d0.orthogonal().normalized())
    else:
        R = Matrix.Rotation(math.atan2(s, c), 4, ax / s)
    return Matrix.Translation(a1) @ R @ Matrix.Translation(-a0)


def _coude(S, W, L1, L2, pli):
    """Deux os (épaule-coude, coude-poignet) : où est le coude pour que le poignet arrive en W (il plie du côté pli)."""
    d = W - S
    L = max(abs(L1 - L2) + 1e-4, min(d.length, (L1 + L2) * 0.999))
    u = d.normalized()
    p = (pli - u * pli.dot(u)).normalized()
    a = (L1 * L1 - L2 * L2 + L * L) / (2 * L)
    h = math.sqrt(max(0.0, L1 * L1 - a * a))
    return S + u * a + p * h, S + u * L


POSES_VIE = {}   # les poses de la vie des chats (bas du site, OBS) : voir poses_vie plus bas


def pose_def(C):
    """La définition de la pose d'un chat : un nom (POSES_SAUT ou POSES_VIE) ou directement un dict."""
    po = C["pose"]
    if isinstance(po, dict):
        return po
    return POSES_SAUT[po] if po in POSES_SAUT else POSES_VIE[po]


def squelette(C):
    """Les os de la pose (des matrices 4x4 : de la pose assise vers la pose voulue). Le bassin et le buste roulent
    (« roule », autour de l'axe du dos) et tournent (« lacet ») chacun de leur côté : la colonne se tord quand il marche.
    Chaque oreille a son os (« oreilles » : {côté: (rabattue, tournée)}), les omoplates montent quand la patte porte."""
    po = pose_def(C)
    C0 = {k: v for k, v in C.items() if k != "_os"}
    g = po.get("corps", {})
    racine = Matrix.Translation((0.0, g.get("dy", 0.0), g.get("dz", 0.0))) @ _rot(J_VENTRE, g.get("rot", 0.0))
    R0 = racine.to_3x3().to_4x4()
    OS = {"racine": racine}
    ba = po.get("bassin", 0.0)
    ba = ba if isinstance(ba, dict) else dict(rot=ba)
    # « w » : un déplacement dans le repère de la pièce (après l'inclinaison du chat entier)
    OS["bassin"] = (Matrix.Translation(ba.get("w", (0.0, 0.0, 0.0))) @ racine
                    @ _rot(J_BASSIN, ba.get("rot", 0.0), ba.get("roule", 0.0), ba.get("lacet", 0.0)))
    b = po.get("buste", {})
    OS["buste"] = (Matrix.Translation(b.get("w", (0.0, 0.0, 0.0))) @ racine @ Matrix.Translation((0.0, b.get("dy", 0.0), b.get("dz", 0.0)))
                   @ _rot(J_DOS, b.get("rot", 0.0), b.get("roule", 0.0), b.get("lacet", 0.0)))
    qa, qb, qc = po.get("queue_rot", (0.0, 0.0, 0.0))
    OS["queue"] = OS["bassin"] @ _rot(Vector((0.0, 0.36, 0.14)), qa, qb, qc)
    t = po.get("tete", {})
    Mt = OS["buste"] @ _rot(PIVOT, t.get("rot", 0.0), t.get("penche", 0.0), t.get("tourne", 0.0))
    if t.get("lacet"):   # tourner la tête (autour de la verticale de la pièce, au niveau du cou)
        pp = Mt @ PIVOT
        Mt = Matrix.Translation(pp) @ Matrix.Rotation(t["lacet"], 4, "Z") @ Matrix.Translation(-pp) @ Mt
    OS["tete"] = Matrix.Translation(t.get("w", (0.0, 0.0, 0.0))) @ Mt
    # les oreilles : rabattues vers l'arrière, et tournées sur elles-mêmes (l'ouverture vers le côté)
    Rt = tete_mat(C0)
    orl = po.get("oreilles", {}) or {}
    for s in (-1, 1):
        k = "-" if s < 0 else "+"
        rabat, pivot = orl.get(s, (0.0, 0.0))
        Bo = TT(C0, (s * 0.18, -0.03, 1.18))
        a = (TT(C0, (s * 0.28, 0.01, C0.get("oreille", 1.46))) - Bo).normalized()
        xh = Rt @ Vector((1.0, 0.0, 0.0))
        OS["oreille" + k] = (OS["tete"] @ Matrix.Translation(Bo) @ Matrix.Rotation(s * pivot, 4, a)
                             @ Matrix.Rotation(-rabat, 4, xh) @ Matrix.Translation(-Bo))
    av, ar = po["avant"], po["arriere"]
    omo = po.get("omoplate", {}) or {}
    for s in (-1, 1):
        k = "-" if s < 0 else "+"
        S, E, W = j_epaule(s), j_coude(s), j_poignet(s)
        S1 = OS["buste"] @ (S + Vector((0.0, 0.0, omo.get(s, 0.0))))
        jambes = po.get("jambes", 1.0)   # > 1 : l'avant-bras et le jarret s'allongent (le chat se tient plus haut)
        if "pieds" in av:   # le poignet va à une place donnée (dans le repère du chat), la patte à plat (ou penchée)
            cx, cy, cz, *pe = av["pieds"][s]
            pli = Vector(pe[1]) if len(pe) > 1 else Vector((0.0, 1.0, 0.1))
            E1, W1 = _coude(S1, Vector((cx, cy, cz)), (E - S).length, (W - E).length * jambes, pli)
            OS["epaule" + k] = _vers(S, E, S1, E1)
            OS["coude" + k] = _vers(E, W, E1, E1 + (W1 - E1).normalized() * (W - E).length)
            OS["main" + k] = Matrix.Translation(W1) @ Matrix.Rotation(pe[0] if pe else 0.0, 4, "X") @ Matrix.Translation(-W)
        elif "sol" in av:
            dy, dz, ecart = av["sol"]
            Wv = racine @ (W + Vector((s * ecart, dy, dz)))
            E1, W1 = _coude(S1, Wv, (E - S).length, (W - E).length, racine.to_3x3() @ Vector((0.0, 1.0, 0.1)))
            OS["epaule" + k] = _vers(S, E, S1, E1)
            OS["coude" + k] = _vers(E, W, E1, W1)
            OS["main" + k] = Matrix.Translation(W1) @ R0 @ Matrix.Translation(-W)   # la patte reste à plat
        else:
            a1, a2, a3 = av["angles"]
            ec = av.get("ecart", 0.0)
            OS["epaule" + k] = OS["buste"] @ Matrix.Translation(S) @ Matrix.Rotation(-s * ec, 4, "Y") @ Matrix.Rotation(a1, 4, "X") @ Matrix.Translation(-S)
            OS["coude" + k] = OS["epaule" + k] @ _rot(E, a2)
            OS["main" + k] = OS["coude" + k] @ _rot(W, a3)
        H, K, T = j_hanche(s), j_genou(s), j_talon(s)
        if isinstance(ar, dict):   # le talon va à une place donnée, le genou plie vers l'avant
            cx, cy, cz, *pe = ar["pieds"][s]
            pli = Vector(pe[1]) if len(pe) > 1 else Vector((0.0, -1.0, 0.1))
            H1 = OS["bassin"] @ H
            K1, T1 = _coude(H1, Vector((cx, cy, cz)), (K - H).length, (T - K).length * po.get("jambes_ar", jambes), pli)
            OS["cuisse" + k] = _vers(H, K, H1, K1)
            OS["jarret" + k] = _vers(K, T, K1, K1 + (T1 - K1).normalized() * (T - K).length)
            OS["pied" + k] = Matrix.Translation(T1) @ Matrix.Rotation(pe[0] if pe else 0.0, 4, "X") @ Matrix.Translation(-T)
        elif ar == "sol":
            OS["cuisse" + k] = OS["bassin"]
            OS["pied" + k] = racine
            OS["jarret" + k] = _vers(K, T, OS["bassin"] @ K, racine @ T)
        else:
            hh, gg, cc, ec = ar
            OS["cuisse" + k] = OS["bassin"] @ Matrix.Translation(H) @ Matrix.Rotation(-s * ec, 4, "Y") @ Matrix.Rotation(hh, 4, "X") @ Matrix.Translation(-H)
            OS["jarret" + k] = OS["cuisse" + k] @ _rot(K, gg)
            OS["pied" + k] = OS["jarret" + k] @ _rot(T, cc)
    return OS


# ---------------------------------------------------------------- la vie des chats : poses et mouvements (30 i/s)
# Chaque mouvement est fait partie par partie : chaque patte a sa trajectoire (elle se lève, se plie, avance, se tend,
# se pose), le bassin et les épaules montent, roulent et tournent selon les pattes qui portent, la tête reste stable,
# les oreilles bougent seules, la queue ondule du bout. Et chaque partie a son propre moment (la tête part d'abord,
# le corps suit, la queue arrive en dernier).
def poses_vie():
    debout = dict(
        corps=dict(rot=1.45),
        bassin=dict(rot=0.12, w=(0.0, 0.02, -0.04)),
        buste=dict(rot=-0.1, w=(0.0, 0.0, 0.14)),
        tete=dict(rot=-1.35, lacet=-0.3, w=(0.0, -0.02, 0.15)),
        avant=dict(pieds={-1: (-0.1, -0.12, 0.095), 1: (0.1, -0.12, 0.095)}),
        arriere=dict(pieds={-1: (-0.18, 0.34, 0.06), 1: (0.18, 0.34, 0.06)}),
        jambes=1.45, jambes_ar=1.6, cuisse=0.82,
        ventre=(0.95, 1.0, 1.0),
        queue=[(0, 0.36, 0.14), (0.0, 0.5, 0.12), (0.02, 0.64, 0.16), (0.05, 0.76, 0.26), (0.08, 0.84, 0.4), (0.1, 0.86, 0.54)],
        expr="ouvert", sol=True)
    POSES_VIE["debout"] = debout
    # assis (comme le chat de base, mais avec le squelette)
    q_assis = [(0, 0.36, 0.14), (0.18, 0.37, 0.06), (0.34, 0.2, 0.052), (0.38, -0.04, 0.052), (0.33, -0.22, 0.056), (0.24, -0.33, 0.075), (0.2, -0.38, 0.11)]
    assis = dict(avant=dict(pieds={s: (s * 0.108, -0.22, 0.095) for s in (-1, 1)}), arriere="sol", queue=q_assis, expr="ouvert", sol=True)
    POSES_VIE["assis"] = assis
    # assis devant la télé (vu de dos) : la queue posée par terre derrière lui
    POSES_VIE["assis_tv"] = dict(assis, queue=[(0, 0.36, 0.14), (0.02, 0.5, 0.06), (0.06, 0.66, 0.042), (0.1, 0.82, 0.042),
                                               (0.13, 0.97, 0.046), (0.15, 1.1, 0.06), (0.16, 1.2, 0.085)])
    # la toilette : une patte avant montée à la bouche (il la lèche), puis sur l'oreille ; la tête suit
    bas_ = (0.0, 0.25, -1.0)   # le coude d'une patte levée pointe vers le bas
    for i, (main, tete) in enumerate((((-0.035, -0.39, 0.74, -1.25, bas_), dict(rot=0.22, penche=0.08)),
                                      ((-0.045, -0.4, 0.8, -1.45, bas_), dict(rot=0.3, penche=0.14)),
                                      ((-0.16, -0.32, 0.96, -1.7, bas_), dict(rot=0.16, penche=-0.26)))):
        POSES_VIE[f"toilette{i}"] = dict(assis, avant=dict(pieds={-1: main, 1: (0.108, -0.22, 0.095)}), tete=tete)
    # couché en boule pour dormir : le corps posé au sol, les pattes repliées dessous, la queue autour
    POSES_VIE["couche"] = dict(
        corps=dict(rot=1.5),
        bassin=dict(rot=0.1, w=(0.0, 0.0, -0.17)),
        buste=dict(rot=-0.05, w=(0.0, 0.0, -0.02)),
        tete=dict(rot=-1.0, penche=0.14, lacet=-0.2, w=(0.0, 0.03, -0.08)),
        avant=dict(pieds={s: (s * 0.1, -0.36, 0.075) for s in (-1, 1)}),
        arriere=dict(pieds={s: (s * 0.24, 0.14, 0.05) for s in (-1, 1)}),
        jambes=1.0, jambes_ar=1.0, cuisse=0.92, ventre=(1.04, 1.0, 1.0), oreilles={-1: (0.1, 0.0), 1: (0.1, 0.0)},
        queue=[(0, 0.36, 0.14), (0.06, -0.102, -0.006), (0.2, -0.16, 0.056), (0.34, -0.16, 0.256), (0.4, -0.153, 0.495), (0.36, -0.141, 0.715), (0.26, -0.127, 0.855)],
        expr="dodo", sol=True)
    # il s'étire : les pattes avant loin devant, le poitrail au sol, les fesses en l'air
    POSES_VIE["etire"] = dict(
        debout, bassin=dict(rot=0.25, w=(0.0, 0.04, 0.0)), buste=dict(rot=-0.3, w=(0.0, -0.06, -0.06)),
        arriere=dict(pieds={-1: (-0.18, 0.3, 0.06), 1: (0.18, 0.3, 0.06)}), jambes_ar=1.75,
        tete=dict(rot=-1.05, lacet=-0.3, w=(0.0, -0.06, -0.02)),
        avant=dict(pieds={s: (s * 0.1, -0.66, 0.095) for s in (-1, 1)}),
        queue=[(0, 0.36, 0.14), (0.0, 0.52, 0.14), (0.0, 0.68, 0.14), (0.02, 0.84, 0.14), (0.03, 0.98, 0.16), (0.04, 1.1, 0.2)],
        expr="content")


poses_vie()


def _queue7(q):
    """La queue en 7 points (pour mélanger deux poses dont les queues n'ont pas le même nombre de points)."""
    q = [tuple(v) for v in q]
    out = []
    for i in range(7):
        u = i / 6 * (len(q) - 1)
        j = min(int(u), len(q) - 2)
        f = u - j
        out.append(tuple(a + (b - a) * f for a, b in zip(q[j], q[j + 1])))
    return out


def normaliser(po):
    """Une pose avec toutes ses valeurs (les absentes par défaut) : deux poses normalisées se mélangent."""
    po = pose_def({"pose": po}) if isinstance(po, str) else po
    ba = po.get("bassin", 0.0)
    ba = ba if isinstance(ba, dict) else dict(rot=ba)

    def pieds(src, pli, defaut):
        out = {}
        for s in (-1, 1):
            v = tuple(src[s]) if src else defaut(s)
            out[s] = (float(v[0]), float(v[1]), float(v[2]), float(v[3]) if len(v) > 3 else 0.0, tuple(v[4]) if len(v) > 4 else pli)
        return out
    ar = po["arriere"]
    return dict(
        corps=dict(dict(rot=0.0, dy=0.0, dz=0.0), **po.get("corps", {})),
        bassin=dict(dict(rot=0.0, roule=0.0, lacet=0.0, w=(0.0, 0.0, 0.0)), **ba),
        buste=dict(dict(rot=0.0, dy=0.0, dz=0.0, roule=0.0, lacet=0.0, w=(0.0, 0.0, 0.0)), **po.get("buste", {})),
        tete=dict(dict(rot=0.0, penche=0.0, tourne=0.0, lacet=0.0, w=(0.0, 0.0, 0.0)), **po.get("tete", {})),
        oreilles={**{-1: (0.0, 0.0), 1: (0.0, 0.0)}, **(po.get("oreilles") or {})},
        omoplate={**{-1: 0.0, 1: 0.0}, **(po.get("omoplate") or {})},
        avant=dict(pieds=pieds(po["avant"]["pieds"], (0.0, 1.0, 0.1), None)),
        arriere=dict(pieds=pieds(None if ar == "sol" else ar["pieds"], (0.0, -1.0, 0.1), lambda s: (s * 0.25, 0.09, 0.06))),
        jambes=po.get("jambes", 1.0), jambes_ar=po.get("jambes_ar", po.get("jambes", 1.0)), cuisse=po.get("cuisse", 1.0),
        ventre=tuple(po.get("ventre", (1.0, 1.0, 1.0))),
        queue=_queue7(po["queue"]), queue_rot=tuple(po.get("queue_rot", (0.0, 0.0, 0.0))),
        expr=po.get("expr", "ouvert"), sol=True)


def melange(a, b, k):
    """Entre deux poses normalisées : k = 0 -> a, k = 1 -> b."""
    if isinstance(a, bool) or isinstance(a, str):
        return a if k < 0.5 else b
    if isinstance(a, (int, float)):
        return a + (b - a) * k
    if isinstance(a, dict):
        return {c: melange(a[c], b[c], k) for c in a}
    if isinstance(a, (tuple, list)):
        return type(a)(melange(x, y, k) for x, y in zip(a, b))
    return a


def _lisse(k):
    return k * k * (3 - 2 * k)


def _cl(x):
    return max(0.0, min(1.0, x))


def _fen(k, a, b):
    """Où en est une partie qui bouge entre les moments a et b (0 avant, 1 après, en douceur)."""
    return _lisse(_cl((k - a) / (b - a)))


def _bosse(k, a, b):
    """Une bosse douce entre a et b (0 en dehors)."""
    return math.sin(math.pi * (k - a) / (b - a)) ** 2 if a < k < b else 0.0


def _rebond(x, c=1.1):
    """Arrive un peu trop loin, puis revient (x de 0 à 1)."""
    x = _cl(x)
    return 1 + (c + 1) * (x - 1) ** 3 + c * (x - 1) ** 2


def _courbe(cles, v):
    """Une courbe douce qui passe par des clés (v, valeur) (Catmull-Rom)."""
    v = _cl(v)
    for j in range(len(cles) - 1):
        if v <= cles[j + 1][0] or j == len(cles) - 2:
            break
    x0, y0 = cles[j]
    x1, y1 = cles[j + 1]
    ym = cles[j - 1][1] if j > 0 else y0 - (y1 - y0)
    yp = cles[j + 2][1] if j + 2 < len(cles) else y1 + (y1 - y0)
    xm = cles[j - 1][0] if j > 0 else x0 - (x1 - x0)
    xp = cles[j + 2][0] if j + 2 < len(cles) else x1 + (x1 - x0)
    t = (v - x0) / max(1e-9, x1 - x0)
    m0 = (y1 - ym) / (x1 - xm) * (x1 - x0)
    m1 = (yp - y0) / (xp - x0) * (x1 - x0)
    t2, t3 = t * t, t * t * t
    return (2 * t3 - 3 * t2 + 1) * y0 + (t3 - 2 * t2 + t) * m0 + (-2 * t3 + 3 * t2) * y1 + (t3 - t2) * m1


def _mel(a, b, k, **parts):
    """Comme melange, mais chaque partie du corps a son propre moment (« parts » : un k par partie ; pour les pattes,
    un k par côté)."""
    out = {}
    for c in a:
        kk = parts.get(c, k)
        if c in ("avant", "arriere") and isinstance(kk, dict):
            out[c] = dict(pieds={s: melange(a[c]["pieds"][s], b[c]["pieds"][s], kk[s]) for s in (-1, 1)})
        else:
            out[c] = melange(a[c], b[c], kk)
    return out


def _ajoute(v, d):
    return tuple(x + y for x, y in zip(v, d))


def _patte(po, cote, s, dz=0.0, dy=0.0, dpe=0.0, dx=0.0):
    """Bouge une patte (cote : avant ou arriere) d'une pose normalisée."""
    x, y, z, pe, pli = po[cote]["pieds"][s]
    po[cote]["pieds"][s] = (x + dx, y + dy, z + dz, pe + dpe, pli)


def _queue_onde(po, lat, haut=0.0, phase=0.0, vit=0.9, exp=1.4):
    """La queue ondule : la vague part de la base et va jusqu'au bout (plus ample au bout)."""
    q = []
    for i, (x, y, z) in enumerate(po["queue"]):
        w = (i / 6) ** exp
        q.append((x + lat * w * math.sin(phase - vit * i), y, z + haut * w * math.sin(2 * phase - vit * i)))
    po["queue"] = q


_N = {}


def N_(nom):
    """Une pose de base, normalisée (gardée)."""
    if nom not in _N:
        _N[nom] = normaliser(POSES_VIE[nom])
    return copy.deepcopy(_N[nom])


R_MARCHE = 1.15           # debout, le chat regarde vers la droite (3/4) ; le site le retourne pour aller à gauche
R_DOS = math.pi - 0.35    # assis de dos (devant la télé)
MARCHE_N, ASSIS_N, DODO_N, TV_N = 32, 40, 48, 48
MARCHE_PAS, MARCHE_APPUI = 0.26, 0.62    # une patte recule de 0,26 m quand elle porte (62 % du cycle)
MARCHE_CYCLE = MARCHE_PAS / MARCHE_APPUI   # le chat avance de 0,42 m par cycle (32 images)


def pose_marche(ph):
    """Une image de la marche (ph de 0 à 1). L'ordre des pattes d'un chat qui marche : arrière gauche, avant gauche,
    arrière droite, avant droite. Une patte qui porte recule sous le corps ; à la fin, l'arrière pousse (le talon se
    lève, les doigts restent au sol) et le poignet de l'avant commence à plier. En l'air, la patte avant se replie
    (le dessous vers l'arrière), avance, se tend devant et se pose ; la patte arrière part du bout des doigts, monte,
    avance et se pose talon bas. Les épaules et le bassin montent sur la patte qui porte, roulent et tournent avec
    les pas ; la tête reste presque immobile ; la queue ondule ; les oreilles bougent à peine."""
    S, D = MARCHE_PAS, MARCHE_APPUI
    d = N_("debout")
    po = copy.deepcopy(d)
    charge, ypied = {}, {}
    for s in (-1, 1):
        for avant_, dec in ((True, 0.25 if s < 0 else 0.75), (False, 0.0 if s < 0 else 0.5)):
            cote = "avant" if avant_ else "arriere"
            x, y, z, pe0, pli = d[cote]["pieds"][s]
            u = (ph - dec) % 1.0
            if u < D:
                k = u / D
                yy, zz, pe, xx = y - S / 2 + S * k, z, 0.0, x
                if not avant_:
                    e = _fen(k, 0.7, 1.0)   # la poussée
                    zz, pe = z + 0.06 * e, math.asin(min(0.9, 0.06 * e / 0.285))
                else:
                    e = _fen(k, 0.78, 1.0)   # le poignet plie : la patte roule sur les doigts avant de quitter le sol
                    pe = 0.35 * e
                    zz = z + 0.13 * math.sin(pe)
                charge[(cote, s)] = math.sin(math.pi * k)
            else:
                v = (u - D) / (1 - D)
                charge[(cote, s)] = 0.0
                a = _courbe(((0, 0), (0.25, 0.14), (0.55, 0.6), (0.8, 0.94), (1, 1)), v)
                yy = y + S / 2 - S * a
                xx = x * (1 - 0.12 * math.sin(math.pi * v))   # la patte passe un peu sous le corps
                if avant_:
                    zz = z + _courbe(((0, 0.13 * math.sin(0.35)), (0.25, 0.105), (0.5, 0.115), (0.75, 0.07), (0.9, 0.028), (1, 0.0)), v)
                    pe = _courbe(((0, 0.35), (0.28, 1.3), (0.55, 0.6), (0.8, -0.1), (1, 0.0)), v)
                else:
                    zz = z + _courbe(((0, 0.06), (0.3, 0.16), (0.6, 0.12), (0.85, 0.04), (1, 0.0)), v)
                    pe = _courbe(((0, math.asin(0.06 / 0.285)), (0.25, 0.35), (0.6, 0.12), (0.85, -0.08), (1, 0.0)), v)
            ypied[(cote, s)] = yy
            po[cote]["pieds"][s] = (xx, yy, zz, pe, pli)
    Lf = (charge[("avant", -1)], charge[("avant", 1)])
    Lh = (charge[("arriere", -1)], charge[("arriere", 1)])
    zf = 0.013 * (Lf[0] + Lf[1] - 0.95)
    zh = 0.011 * (Lh[0] + Lh[1] - 0.95)
    po["buste"]["w"] = _ajoute(d["buste"]["w"], (0.0, 0.0, zf))
    po["bassin"]["w"] = _ajoute(d["bassin"]["w"], (0.0, 0.0, zh))
    po["buste"]["roule"] = 0.05 * (Lf[1] - Lf[0])
    po["bassin"]["roule"] = 0.045 * (Lh[1] - Lh[0])
    po["buste"]["lacet"] = 0.06 * (ypied[("avant", 1)] - ypied[("avant", -1)]) / S
    po["bassin"]["lacet"] = -0.05 * (ypied[("arriere", 1)] - ypied[("arriere", -1)]) / S
    po["omoplate"] = {-1: 0.022 * Lf[0], 1: 0.022 * Lf[1]}
    # la tête : elle compense presque tout (un chat garde les yeux stables)
    t = po["tete"]
    t["w"] = _ajoute(d["tete"]["w"], (0.0, 0.0, -0.7 * zf + 0.003 * math.sin(4 * math.pi * ph + 0.9)))
    t["tourne"] = -0.6 * po["buste"]["roule"]
    t["rot"] = d["tete"]["rot"] + 0.018 * math.sin(4 * math.pi * ph + 0.5)
    t["lacet"] = d["tete"]["lacet"] - 0.5 * po["buste"]["lacet"]
    po["oreilles"] = {s: (0.04 * math.sin(4 * math.pi * ph + 1.4 + 0.4 * s), 0.05 * math.sin(2 * math.pi * ph + s)) for s in (-1, 1)}
    _queue_onde(po, 0.075, 0.025, TAU * ph)
    po["queue_rot"] = (0.02 * math.sin(4 * math.pi * ph), 0.0, 0.0)
    return po


def pose_assis_vie(t):
    """Assis, il vit (t de 0 à 1, une boucle) : il respire, la tête bouge à peine, une oreille se tourne vers un bruit,
    le bout de la queue se soulève deux fois. Tout est au repos à t = 0 (là où il cligne des yeux)."""
    po = N_("assis")
    b = math.sin(TAU * t)
    po["buste"]["w"] = (0.0, 0.0, 0.006 * b)
    po["buste"]["rot"] = -0.012 * b
    po["bassin"]["w"] = (0.0, 0.0, 0.002 * b)
    po["tete"]["lacet"] = 0.05 * math.sin(TAU * t)
    po["tete"]["penche"] = 0.03 * math.sin(2 * TAU * t)
    po["tete"]["rot"] = 0.015 * math.sin(TAU * t + 0.0) * math.sin(TAU * t)
    e = _bosse(t, 0.55, 0.7)
    po["oreilles"] = {-1: (0.0, 0.0), 1: (0.16 * e, 0.42 * e)}
    f = _bosse(t, 0.18, 0.34) + 0.6 * _bosse(t, 0.34, 0.46)
    q = list(po["queue"])
    for i in (4, 5, 6):
        w = (i - 3) / 3
        x, y, z = q[i]
        q[i] = (x - 0.02 * f * w, y, z + 0.06 * f * w)
    po["queue"] = q
    return po


def pose_tourne(k):
    """Il tourne la tête (k de 0 à 1) : les oreilles d'abord, puis la tête (un peu trop loin, puis revient), le corps
    suit un peu."""
    po = N_("assis")
    kh = _rebond(k * 1.12, 1.0)
    ke = _fen(k, 0.0, 0.5)
    kb = _fen(k, 0.2, 1.0)
    po["tete"]["lacet"] = 0.58 * kh
    po["tete"]["penche"] = 0.07 * kh
    po["tete"]["rot"] = -0.04 * kh
    po["oreilles"] = {-1: (0.0, -0.1 * ke), 1: (0.05 * ke, 0.3 * ke)}
    po["buste"]["lacet"] = 0.07 * kb
    return po


def rot_lever(k):
    return R_MARCHE * _fen(k, 0.08, 0.9)


def pose_lever(k):
    """Il se lève (k de 0 à 1 : assis -> debout, en se tournant de 3/4) : la tête regarde où il va, les épaules se
    lèvent, une patte avant puis l'autre fait un pas, l'arrière se soulève, les pattes arrière se replacent, la queue
    se relève en dernier."""
    a, b = N_("assis"), N_("debout")
    kf = _fen(k, 0.05, 0.8)
    kb = _fen(k, 0.2, 0.95)
    po = _mel(a, b, kf, bassin=kb, arriere={-1: _fen(k, 0.55, 1.0), 1: _fen(k, 0.4, 0.88)},
              avant={-1: _fen(k, 0.3, 0.75), 1: _fen(k, 0.1, 0.55)}, tete=_fen(k, 0.0, 0.7), queue=_fen(k, 0.35, 1.0),
              jambes=kb, cuisse=kb, corps=_fen(k, 0.1, 0.9))
    po["tete"]["lacet"] += 0.35 * _bosse(k, 0.0, 0.75)   # elle part d'abord vers où il va
    for s, (a0, b0) in ((1, (0.1, 0.55)), (-1, (0.3, 0.75))):
        e = _bosse(k, a0, b0)
        _patte(po, "avant", s, dz=0.06 * e, dpe=0.7 * e)
    for s, (a0, b0) in ((1, (0.4, 0.88)), (-1, (0.55, 1.0))):
        e = _bosse(k, a0, b0)
        _patte(po, "arriere", s, dz=0.05 * e, dpe=0.4 * e)
    po["oreilles"] = {s: (0.0, 0.2 * _bosse(k, 0.0, 0.6)) for s in (-1, 1)}
    return po


def pose_coucher(k):
    """Il se couche en boule (k de 0 à 1) : l'avant plie d'abord, puis l'arrière descend et se replie sous lui, la
    queue fait le tour, la tête se pose en dernier."""
    a, b = N_("debout"), N_("couche")
    kf = _fen(k, 0.0, 0.6)
    kb = _fen(k, 0.2, 0.85)
    po = _mel(a, b, kf, bassin=kb, arriere=kb, avant=kf, buste=kf, queue=_fen(k, 0.4, 1.0), tete=_fen(k, 0.35, 1.0),
              jambes=kb, cuisse=kb, corps=0.5 * (kf + kb))
    for s, (a0, b0) in ((1, (0.05, 0.45)), (-1, (0.15, 0.55))):
        e = _bosse(k, a0, b0)
        _patte(po, "avant", s, dz=0.03 * e, dpe=0.5 * e)
    return po


def pose_releve(k):
    """Il se relève (k de 0 à 1 : couché, la tête levée (la fin du réveil) -> debout) : la tête d'abord, puis il
    pousse sur ses pattes avant, et l'arrière se lève en dernier."""
    a, b = pose_reveil(1.0), N_("debout")
    kf = _fen(k, 0.1, 0.6)
    kb = _fen(k, 0.4, 1.0)
    po = _mel(a, b, kf, bassin=kb, arriere=kb, avant=kf, buste=kf, queue=_fen(k, 0.5, 1.0), tete=_fen(k, 0.0, 0.5),
              jambes=kb, cuisse=kb, corps=0.5 * (kf + kb))
    for s, (a0, b0) in ((1, (0.1, 0.45)), (-1, (0.2, 0.55))):
        e = _bosse(k, a0, b0)
        _patte(po, "avant", s, dz=0.04 * e, dpe=0.6 * e)
    for s, (a0, b0) in ((1, (0.5, 0.85)), (-1, (0.6, 0.95))):
        e = _bosse(k, a0, b0)
        _patte(po, "arriere", s, dz=0.04 * e, dpe=0.4 * e)
    return po


def pose_reveil(k):
    """Couché, il se réveille (k de 0 à 1) : il lève la tête, les oreilles se dressent, il regarde vers nous."""
    po = N_("couche")
    kh = _rebond(k * 1.1, 0.8)
    po["tete"]["rot"] += -0.28 * kh
    po["tete"]["penche"] += -0.1 * kh
    po["tete"]["lacet"] += -0.25 * _fen(k, 0.3, 1.0)
    po["tete"]["w"] = _ajoute(po["tete"]["w"], (0.0, -0.02 * kh, 0.06 * kh))
    po["buste"]["w"] = _ajoute(po["buste"]["w"], (0.0, 0.0, 0.03 * _fen(k, 0.1, 0.8)))
    po["oreilles"] = {s: (0.1 - 0.16 * _fen(k, 0.0, 0.5), 0.25 * _bosse(k, 0.2, 0.7) * (1 if s > 0 else 0.4)) for s in (-1, 1)}
    return po


def pose_etire(k):
    """Il s'étire (k de 0 à 1 : debout -> étiré -> debout) : les pattes avant glissent loin devant, le poitrail
    descend, les fesses montent, la queue se tend et tremble au bout ; il tient, puis revient."""
    a, b = N_("debout"), N_("etire")
    e = _fen(k, 0.0, 0.36) - _fen(k, 0.68, 1.0)
    ea = _fen(k, 0.0, 0.28) - _fen(k, 0.74, 1.0)    # les pattes avant partent d'abord et reviennent en dernier
    eb = _fen(k, 0.08, 0.4) - _fen(k, 0.66, 0.96)
    po = _mel(a, b, e, avant={-1: ea, 1: _fen(k, 0.04, 0.32) - _fen(k, 0.72, 0.98)}, bassin=eb, queue=eb)
    tenue = _bosse(k, 0.36, 0.7)   # pendant qu'il tient : encore un peu plus loin
    for s in (-1, 1):
        _patte(po, "avant", s, dy=-0.03 * tenue, dpe=-0.15 * tenue)
    po["bassin"]["w"] = _ajoute(po["bassin"]["w"], (0.0, 0.0, 0.015 * tenue))
    po["tete"]["rot"] += -0.12 * tenue
    po["oreilles"] = {s: (0.25 * e, -0.15 * e) for s in (-1, 1)}
    _queue_onde(po, 0.012 * tenue, 0.0, TAU * 6 * k, vit=1.4)
    return po


def pose_dodo(t):
    """Il dort (une boucle) : il respire lentement, une oreille tressaille, le bout de la queue bouge une fois."""
    po = N_("couche")
    b = math.sin(TAU * t)
    po["bassin"]["w"] = _ajoute(po["bassin"]["w"], (0.0, 0.0, 0.007 * b))
    po["buste"]["w"] = _ajoute(po["buste"]["w"], (0.0, 0.0, 0.005 * b))
    po["buste"]["rot"] += 0.008 * b
    po["tete"]["w"] = _ajoute(po["tete"]["w"], (0.0, 0.0, 0.002 * b))
    e = _bosse(t, 0.7, 0.8)
    po["oreilles"] = {-1: (0.1, 0.0), 1: (0.1 + 0.12 * e, 0.3 * e)}
    f = _bosse(t, 0.3, 0.45)
    q = list(po["queue"])
    for i in (5, 6):
        x, y, z = q[i]
        q[i] = (x + 0.03 * f * (i - 4) / 2, y, z + 0.02 * f * (i - 4) / 2)
    po["queue"] = q
    return po


def pose_tv(t, graine=0):
    """Assis de dos devant la télé (une boucle) : il respire, la tête penche d'un côté puis de l'autre, les oreilles
    se tournent l'une après l'autre, la queue balaie le sol."""
    po = N_("assis_tv")
    b = math.sin(TAU * t)
    po["buste"]["w"] = (0.0, 0.0, 0.006 * b)
    po["buste"]["rot"] = -0.01 * b
    po["tete"]["penche"] = 0.12 * math.sin(TAU * t + graine)
    po["tete"]["lacet"] = 0.05 * math.sin(2 * TAU * t + graine)
    po["oreilles"] = {1: (0.05 * _bosse(t, 0.1, 0.4), 0.35 * _bosse(t, 0.1, 0.4)),
                      -1: (0.05 * _bosse(t, 0.55, 0.85), 0.35 * _bosse(t, 0.55, 0.85))}
    _queue_onde(po, 0.14, 0.012, TAU * t + graine, vit=0.7, exp=1.6)
    return po


def pose_toilette(nom, k):
    """La toilette. leve : la patte monte à la bouche (la patte d'abord, la tête vient la chercher) ; leche : il
    lèche (une boucle) ; oreille : il passe la patte sur l'oreille (elle se rabat)."""
    if nom == "leve":
        a, b = N_("assis"), N_("toilette0")
        return _mel(a, b, _fen(k, 0.0, 0.75), tete=_fen(k, 0.3, 1.0))
    a, b = N_("toilette0"), N_("toilette1" if nom == "leche" else "toilette2")
    m = 0.5 - 0.5 * math.cos(TAU * k) if nom == "leche" else math.sin(math.pi * k)
    po = melange(a, b, m)
    if nom == "leche":
        po["tete"]["rot"] += 0.04 * math.sin(TAU * k)
    else:
        po["oreilles"] = {-1: (0.55 * m, 0.1 * m), 1: (0.0, 0.0)}
        po["tete"]["penche"] += -0.05 * math.sin(2 * math.pi * k)
    return po


def vie_travaux():
    """Les animations (30 i/s), groupées par chat de base : chaque groupe est fabriqué une fois (pose de base +
    expression) puis bougé image par image. Chaque image : (nom de l'animation, n°, pose, angle du chat)."""
    T = []
    # assis, yeux ouverts : se lever (1re moitié), assis qui vit, tourner la tête
    im = [("lever", i, pose_lever(i / 15), rot_lever(i / 15)) for i in range(8)]
    im += [("assis", i, pose_assis_vie(i / ASSIS_N), 0.0) for i in range(ASSIS_N)]
    im += [("tourne", i, pose_tourne(i / 11), 0.0) for i in range(12)]
    T.append(dict(base=N_("assis"), expr="ouvert", images=im))
    # assis, yeux plissés : le clin d'œil, la toilette
    im = [("content", 0, N_("assis"), 0.0)]
    im += [("toilette-leve", i, pose_toilette("leve", i / 9), 0.0) for i in range(10)]
    im += [("toilette-leche", i, pose_toilette("leche", i / 12), 0.0) for i in range(12)]
    im += [("toilette-oreille", i, pose_toilette("oreille", i / 15), 0.0) for i in range(16)]
    T.append(dict(base=N_("assis"), expr="content", images=im))
    # debout : se lever (2e moitié), marcher, le début du coucher, la fin du relever
    im = [("lever", i, pose_lever(i / 15), rot_lever(i / 15)) for i in range(8, 16)]
    im += [("marche", i, pose_marche(i / MARCHE_N), R_MARCHE) for i in range(MARCHE_N)]
    im += [("coucher", i, pose_coucher(i / 23), R_MARCHE) for i in range(12)]
    im += [("releve", i, pose_releve(i / 19), R_MARCHE) for i in range(10, 20)]
    T.append(dict(base=N_("debout"), expr="ouvert", images=im))
    # couché, yeux ouverts : la fin du coucher, le début du relever, le réveil
    base = N_("couche")
    base["expr"] = "ouvert"
    im = [("coucher", i, pose_coucher(i / 23), R_MARCHE) for i in range(12, 24)]
    im += [("releve", i, pose_releve(i / 19), R_MARCHE) for i in range(10)]
    im += [("reveil", i, pose_reveil(i / 11), R_MARCHE) for i in range(12)]
    T.append(dict(base=base, expr="ouvert", images=im))
    # il dort (yeux fermés)
    T.append(dict(base=N_("couche"), expr="dodo", images=[("dodo", i, pose_dodo(i / DODO_N), R_MARCHE) for i in range(DODO_N)]))
    # il s'étire (yeux plissés) : fabriqué à mi-chemin entre debout et étiré
    T.append(dict(base=melange(N_("debout"), N_("etire"), 0.5), expr="content",
                  images=[("etire", i, pose_etire(i / 29), R_MARCHE) for i in range(30)]))
    # devant la télé, de dos
    T.append(dict(base=N_("assis_tv"), expr="ouvert", tele=True,
                  images=[("tv", i, pose_tv(i / TV_N), R_DOS) for i in range(TV_N)]))
    return T


def poser_partie(p, OS):
    nom, typ, d, sorte, L, lev, os_nom = p[:7]
    M = OS[os_nom]
    R = M.to_3x3()
    if typ == "e":
        rot = R @ (d[2] if len(d) > 2 else Matrix.Identity(3))
        d2 = (M @ Vector(d[0]), tuple(d[1]), rot)
    elif typ == "c":   # un 8e champ : l'os du deuxième bout (la colonne qui s'étire entre le bassin et le buste)
        d2 = (M @ Vector(d[0]), OS[p[7] if len(p) > 7 else os_nom] @ Vector(d[1]), d[2], d[3])
    elif typ == "o":
        d2 = (M @ d[0], M @ d[1], d[2], R @ d[3])
    else:
        d2 = ([M @ Vector(v) for v in d[0]], d[1], d[2])
    return (nom, typ, d2, sorte, L, lev, os_nom) + tuple(p[7:])


def rot_os(C, p):
    """La rotation (numpy 3x3) de l'os d'une partie, ou None hors des poses de saut."""
    if not C.get("_os"):
        return None
    return np.array([list(r) for r in C["_os"][p[6]].to_3x3()])


def au_repos(C, parts, P):
    """Les points (n, 3) de la peau posée -> leur place sur le chat assis (pour les taches blanches et le collier)."""
    OS = C.get("_os")
    if not OS:
        return P
    D = distances(parts, P)
    W = np.exp(-(D - D.min(axis=1, keepdims=True)) / 0.005)   # serré : aux jointures, chaque point suit surtout sa partie
    W /= W.sum(axis=1, keepdims=True)
    Wb, queue = {}, np.zeros(len(P))
    for i, p in enumerate(parts):
        Wb[p[6]] = Wb.get(p[6], 0.0) + W[:, i]
        if p[0] == "queue":
            queue += W[:, i]
    R = np.zeros_like(P)
    for n, w in Wb.items():
        Mi = np.array([list(r) for r in OS[n].inverted()])
        R += w[:, None] * (P @ Mi[:3, :3].T + Mi[:3, 3])
    R[queue > 0.5] = (0.0, 0.75, 0.3)   # la queue (toute noire) change de forme : on la met loin des taches blanches
    return R


def chat_parties(C):
    """Les formes simples du chat : (nom, type, données, peigne, longueur, relevé, os)."""
    OS = C.get("_os")
    C0 = {k: v for k, v in C.items() if k != "_os"}   # les formes se construisent assises, puis on les pose
    sx_q = C["queue"]
    tw = C["tete"]
    Rt = tete_mat(C0)
    P = []
    P.append(("tete", "e", (TT(C0, (0, -0.08, 1.0)), (tw, 0.30, 0.29), Rt), "nez", 0.026, 0.3, "tete"))
    for s in (-1, 1):
        P.append(("joue", "e", (TT(C0, (s * 0.17, -0.165, 0.925)), (0.175, 0.16, 0.145), Rt), "joue", 0.06, 0.55, "tete"))
        P.append(("museau", "e", (TT(C0, (s * 0.062, -0.325, 0.905)), (0.072, 0.058, 0.058), Rt), "nez", 0.011, 0.2, "tete"))
    P.append(("museau", "e", (TT(C0, (0, -0.305, 0.85)), (0.058, 0.05, 0.04), Rt), "nez", 0.012, 0.2, "tete"))
    P.append(("front", "e", (TT(C0, (0, -0.19, 1.085)), (0.2, 0.14, 0.13), Rt), "nez", 0.018, 0.25, "tete"))
    P.append(("museau", "c", (TT(C0, (0, -0.27, 1.03)), TT(C0, (0, -0.355, 0.955)), 0.034, 0.03), "nez", 0.01, 0.2, "tete"))
    for s in (-1, 1):
        base = TT(C0, (s * 0.18, -0.03, 1.18))
        pointe = TT(C0, (s * 0.28, 0.01, C["oreille"]))
        P.append(("oreille", "o", (base, pointe, s, Rt), "oreille", 0.011, 0.15, ("oreille-" if s < 0 else "oreille+") if OS else "tete"))
    P.append(("cou", "e", ((0, -0.04, 0.79), (0.2, 0.2, 0.16)), "bas", 0.055, 0.5, "buste"))
    P.append(("poitrail", "e", ((0, -0.12, 0.6), (0.22, 0.17, 0.25)), "bas", 0.066, 0.55, "buste"))
    if not OS:
        P.append(("corps", "e", ((0, 0.06, 0.52), (0.3, 0.31, 0.4)), "dos", 0.044, 0.3, "bassin"))
    for s in (-1, 1):
        k = "-" if s < 0 else "+"
        cu = pose_def(C).get("cuisse", 1.0) if OS else 1.0
        P.append(("cuisse", "e", ((s * 0.19, 0.14, 0.22), (0.17 * cu, 0.27 * cu, 0.21 * cu)), "dos", 0.042, 0.3, "cuisse" + k))
        if OS:
            # la patte avant en deux (bras, avant-bras) et le jarret caché dans la cuisse quand il est assis
            S, E, W = j_epaule(s), j_coude(s), j_poignet(s)
            P.append(("patte", "c", (S, E, 0.078, 0.071), "bas", 0.024, 0.25, "epaule" + k))
            P.append(("patte", "c", (E, W, 0.071, 0.064), "bas", 0.024, 0.25, "coude" + k, "main" + k))
            P.append(("jarret", "c", (j_genou(s), j_talon(s), 0.062, 0.046), "dos", 0.03, 0.3, "jarret" + k, "pied" + k))
        else:
            P.append(("patte", "c", ((s * 0.112, -0.12, 0.52), (s * 0.108, -0.22, 0.095), 0.078, 0.064), "bas", 0.024, 0.25, "buste"))
        P.append(("pied", "e", ((s * 0.108, -0.275, 0.05), (0.08, 0.1, 0.054)), "avant", 0.016, 0.25, "main" + k))
        P.append(("pied-arr", "e", ((s * 0.25, -0.06, 0.042), (0.066, 0.14, 0.043)), "avant", 0.016, 0.25, "pied" + k))
        for j in range(4):   # les doigts
            P.append(("doigt", "e", ((s * 0.108 + (j - 1.5) * 0.031, -0.352, 0.032), (0.021, 0.027, 0.028)), "avant", 0.013, 0.2, "main" + k))
        for j in range(3):
            P.append(("doigt", "e", ((s * 0.25 + (j - 1) * 0.03, -0.195, 0.027), (0.02, 0.025, 0.025)), "avant", 0.013, 0.2, "pied" + k))
    if OS:
        q = pose_def(C)["queue"]
    else:
        q = [(0, 0.36, 0.14), (0.18, 0.37, 0.06), (0.34, 0.2, 0.052), (0.38, -0.04, 0.052), (0.33, -0.22, 0.056), (0.24, -0.33, 0.075), (0.2, -0.38, 0.11)]
    q = [Vector((x * sx_q, y, z)) for x, y, z in q]
    P.append(("queue", "q", (q, 0.062, 0.045), "queue", 0.05, 0.45, "queue"))
    if OS:
        P = [poser_partie(p, OS) for p in P] + corps_souple(C, OS)
    return P


def corps_souple(C, OS, n=12):
    """Le corps dans une pose de saut : un tube lisse le long d'une colonne souple (une courbe qui part du bassin et
    arrive au buste), avec l'épaisseur du corps assis. Pas de bourrelets quand il s'étire ou se plie."""
    vx = pose_def(C).get("ventre", (1.0, 1.0, 1.0))[0]
    z0, z1 = 0.22, 0.82
    P0 = OS["bassin"] @ Vector((0.0, 0.06, z0))
    P3 = OS["buste"] @ Vector((0.0, 0.06, z1))
    L = (P3 - P0).length
    P1 = P0 + OS["bassin"].to_3x3() @ Vector((0.0, 0.0, L / 3))
    P2 = P3 - OS["buste"].to_3x3() @ Vector((0.0, 0.0, L / 3))
    pts, ray = [], []
    for i in range(n):
        t = i / (n - 1)
        u = 1 - t
        pts.append(P0 * u ** 3 + P1 * (3 * u * u * t) + P2 * (3 * u * t * t) + P3 * t ** 3)
        z = z0 + (z1 - z0) * t   # l'épaisseur du corps assis à cette hauteur
        ray.append(0.3 * vx * math.sqrt(max(0.1, 1 - ((z - 0.52) / 0.4) ** 2)))
    return [("corps", "c", (pts[i], pts[i + 1], ray[i], ray[i + 1]), "dos", 0.044, 0.3, "bassin" if i < (n - 1) / 2 else "buste")
            for i in range(n - 1)]


def maillage_partie(p):
    nom, typ, d = p[0], p[1], p[2]
    if typ == "e":
        return ellipsoide(d[0], d[1], d[2] if len(d) > 2 else None, nw=44, nh=28)
    if typ == "c":
        a, b, ra, rb = Vector(d[0]), Vector(d[1]), d[2], d[3]
        lot = Lot()
        P = [a.lerp(b, i / 12) for i in range(13)]
        lot.ajouter(*tube(P, [ra + (rb - ra) * i / 12 for i in range(13)], 24))
        lot.ajouter(*ellipsoide(a, (ra, ra, ra), nw=24, nh=14))
        lot.ajouter(*ellipsoide(b, (rb, rb, rb), nw=24, nh=14))
        return lot.V, lot.F
    if typ == "q":
        ctrl, r0, r1 = d
        P, _ = reechantillonner(catmull(ctrl, 16), 0.02)
        n = len(P)
        lot = Lot()
        lot.ajouter(*tube(P, [r0 + (r1 - r0) * i / (n - 1) for i in range(n)], 24))
        lot.ajouter(*ellipsoide(P[-1], (r1, r1, r1), nw=20, nh=12))
        return lot.V, lot.F
    if typ == "o":
        base, pointe, s, Rt = d
        axe = (pointe - base).normalized()
        devant = Rt @ Vector((s * 0.3, -1.0, 0.0))
        devant = (devant - axe * devant.dot(axe)).normalized()
        larg = axe.cross(devant).normalized()
        V, F = [], []
        nk, na = 24, 32
        for k in range(nk + 1):
            t = k / nk
            c = base.lerp(pointe, t)
            hw = 0.105 * (1 - t) ** 0.85 + 0.004
            hd = 0.04 * (1 - t) ** 0.7 + 0.004
            for j in range(na):
                a = TAU * j / na
                x = math.cos(a) * hw
                y = math.sin(a) * hd
                if y < 0:   # l'avant de l'oreille : creux
                    y = math.sin(a) * hd * 0.25 + (1 - math.cos(a) ** 2) * hd * 0.3
                V.append(c + larg * x - devant * y)
        for k in range(nk):
            for j in range(na):
                a = k * na + j
                b = k * na + (j + 1) % na
                F.append((a, b, b + na, a + na))
        for idx in (0, nk):
            c = len(V)
            V.append(base if idx == 0 else pointe + axe * 0.004)
            for j in range(na):
                F.append((c, idx * na + j, idx * na + (j + 1) % na) if idx == nk else (c, idx * na + (j + 1) % na, idx * na + j))
        ctr = base.lerp(pointe, 0.3)
        return V, orienter(V, F, lambda q: q - ctr)
    raise ValueError(typ)


def distances(parts, P):
    """Pour chaque point (n, 3) : la distance (approchée) à chaque partie -> (n, nb parties)."""
    D = []
    for p in parts:
        typ, d = p[1], p[2]
        if typ == "e":
            c, r = np.array(tuple(d[0])), np.array(d[1])
            Q = P - c
            if len(d) > 2:
                Q = Q @ np.array([list(row) for row in d[2]])
            D.append((np.linalg.norm(Q / r, axis=1) - 1) * min(r))
        elif typ in ("c", "o"):
            if typ == "c":
                a, b, ra, rb = np.array(d[0]), np.array(d[1]), d[2], d[3]
            else:
                a, b, ra, rb = np.array(d[0]), np.array(d[1]), 0.06, 0.01
            ab = b - a
            t = np.clip(((P - a) @ ab) / (ab @ ab), 0, 1)
            q = a + t[:, None] * ab
            D.append(np.linalg.norm(P - q, axis=1) - (ra + (rb - ra) * t))
        else:
            ctrl, r0, r1 = d
            Q = np.array([tuple(v) for v in reechantillonner(catmull(ctrl, 8), 0.03)[0]])
            best = np.full(len(P), 9.0)
            for i in range(len(Q) - 1):
                a, b = Q[i], Q[i + 1]
                ab = b - a
                t = np.clip(((P - a) @ ab) / max(1e-9, ab @ ab), 0, 1)
                q = a + t[:, None] * ab
                best = np.minimum(best, np.linalg.norm(P - q, axis=1) - (r0 + (r1 - r0) * i / (len(Q) - 1)))
            D.append(best)
    return np.stack(D, axis=1)


def peigne(C, p, P, Nn):
    """Le sens du poil pour une partie."""
    nom, typ, d, sorte = p[0], p[1], p[2], p[3]
    n = len(P)
    if sorte == "nez":
        v = P - np.array(tuple(TT(C, (0.0, -0.4, 0.965))))
        v[:, 2] -= 0.15 * np.linalg.norm(v, axis=1)
        return normer(v)
    if sorte == "joue":
        v = P - np.array(tuple(TT(C, (0.0, -0.38, 0.95))))
        v[:, 2] -= 0.55 * np.linalg.norm(v, axis=1)
        return normer(v)
    if sorte == "oreille":
        base, pointe, s = d[:3]
        a = np.array(tuple((pointe - base).normalized()))
        return np.tile(a, (n, 1))
    Ro = rot_os(C, p)   # dans une pose de saut, le sens du poil tourne avec l'os
    tourne = (lambda v: v) if Ro is None else (lambda v: Ro @ v)
    if sorte == "bas":
        return np.tile(tourne(np.array([0.0, 0.08, -1.0])), (n, 1))
    if sorte == "dos":
        return np.tile(tourne(np.array([0.0, 0.45, -1.0])), (n, 1))
    if sorte == "avant":
        return np.tile(tourne(np.array([0.0, -1.0, -0.35])), (n, 1))
    if sorte == "queue":
        ctrl = d[0]
        Q = np.array([tuple(v) for v in reechantillonner(catmull(ctrl, 8), 0.03)[0]])
        i = np.zeros(n, np.int64)
        for d0 in range(0, n, 20000):
            dif = P[d0:d0 + 20000, None, :] - Q[None, :, :]
            i[d0:d0 + 20000] = np.argmin((dif ** 2).sum(axis=2), axis=1)
        i = np.clip(i, 0, len(Q) - 2)
        return normer(Q[i + 1] - Q[i])
    return np.tile(tourne(np.array([0.0, 0.0, -1.0])), (n, 1))


def masque_blanc(C, P):
    """Les taches blanches (d'après les photos) : > 0 dans le blanc. P : des points du chat assis (voir au_repos)."""
    Rt = np.array([list(row) for row in tete_mat(C, repos=True)])
    piv = np.array(tuple(PIVOT))
    Ph = (P - piv) @ Rt + piv
    w = nlisse(P[:, 2], 0.76, 0.84)[:, None]
    P = P * (1 - w) + Ph * w
    x, y, z = P[:, 0], P[:, 1], P[:, 2]
    ax = np.abs(x)
    if C["nom"] == "nala":
        c, r = np.array([0, -0.33, 0.832]), np.array([0.052, 0.085, 0.05])
        s1 = 1 - np.linalg.norm((P - c) / r, axis=1)
        w = 0.08 + 0.13 * np.exp(-((z - 0.64) / 0.16) ** 2)
        s2 = np.minimum.reduce([w - ax, (-y - 0.02) * 0.6, z - 0.38, 0.87 - z])
        Pa = np.stack([ax, y, z], axis=1)
        s3 = (1 - np.linalg.norm((Pa - np.array([0.105, -0.262, 0.06])) / np.array([0.088, 0.115, 0.09]), axis=1)) * 0.06
        s4 = (1 - np.linalg.norm((Pa - np.array([0.25, -0.07, 0.045])) / np.array([0.085, 0.165, 0.07]), axis=1)) * 0.06
        return np.maximum.reduce([s1 * 0.06, s2, s3, s4])
    c, r = np.array([0, -0.33, 0.838]), np.array([0.042, 0.075, 0.045])
    s1 = 1 - np.linalg.norm((P - c) / r, axis=1)
    w = 0.03 + 0.12 * nlisse(z, 0.56, 0.74) - 0.07 * nlisse(z, 0.78, 0.87)
    s2 = np.minimum.reduce([w - ax, (-y - 0.02) * 0.6, z - 0.56, 0.87 - z])
    s3 = np.minimum.reduce([0.022 - ax, (-y - 0.02) * 0.6, z - 0.33, 0.6 - z])
    s4 = np.minimum.reduce([1 - (ax / 0.065 + np.abs(z - 0.3) / 0.1), (-y - 0.02) * 0.6]) * 0.05
    Pa = np.stack([ax, y, z], axis=1)
    s5 = (1 - np.linalg.norm((Pa - np.array([0.105, -0.335, 0.03])) / np.array([0.075, 0.05, 0.045]), axis=1)) * 0.05
    return np.maximum.reduce([s1 * 0.05, s2, s3, s4, s5])



EXPRESSIONS = {
    # paupière du haut (degrés, None = ouverte), paupière du bas, pupille (rayon relatif, largeur), tête baissée
    "ouvert": dict(),
    "dodo": dict(haut=96, bas=66, leve=-0.1),
    "content": dict(haut=76, bas=60, bas_axe=0.45),
    "choc": dict(haut=None, pupille=(0.3, 1.0), leve=0.05),
    "saut": dict(haut=None, pupille=(0.76, 1.0)),   # concentré sur la plateforme : grands yeux, grandes pupilles rondes
}


def sphere_trouee(R, th0, nw=72, nh=44):
    """Une sphère sans sa calotte avant (autour de +Z) : le blanc de l'œil, ouvert devant pour l'iris."""
    V, F = [], []
    rings = []
    for j in range(nh + 1):
        th = th0 + (math.pi - th0) * j / nh
        if j == nh:
            rings.append([len(V)])
            V.append(Vector((0, 0, -R)))
            break
        r = []
        for i in range(nw):
            ph = TAU * i / nw
            r.append(len(V))
            V.append(Vector((math.sin(th) * math.cos(ph), math.sin(th) * math.sin(ph), math.cos(th))) * R)
        rings.append(r)
    for j in range(nh - 1):
        for i in range(nw):
            F.append((rings[j][i], rings[j + 1][i], rings[j + 1][(i + 1) % nw], rings[j][(i + 1) % nw]))
    last = rings[nh][0]
    for i in range(nw):
        F.append((rings[nh - 1][i], last, rings[nh - 1][(i + 1) % nw]))
    return V, orienter(V, F, lambda q: q)


def disque_iris(ri, z0, creux, nr=24, na=96):
    V = [Vector((0, 0, z0 - creux))]
    for j in range(1, nr + 1):
        r = ri * j / nr
        z = z0 - creux * (1 - (r / ri) ** 2)
        for i in range(na):
            a = TAU * i / na
            V.append(Vector((r * math.cos(a), r * math.sin(a), z)))
    F = [(0, 1 + i, 1 + (i + 1) % na) for i in range(na)]
    for j in range(nr - 1):
        for i in range(na):
            a = 1 + j * na + i
            b = 1 + j * na + (i + 1) % na
            F.append((a, a + na, b + na, b))
    return V, orienter(V, F, lambda q: Vector((0, 0, 1)))


def fondre(parts, nom):
    """Les formes simples fondues en une seule peau lisse : (maillage, points, normales, triangles)."""
    lot = Lot()
    for p in parts:
        lot.ajouter(*maillage_partie(p))
    tmp = creer(nom, lot.V, lot.F, None, sub=0)
    rm = tmp.modifiers.new("refonte", "REMESH")
    rm.mode = "VOXEL"
    rm.voxel_size = Q["voxel"]
    rm.adaptivity = 0.0
    sm = tmp.modifiers.new("doux", "SMOOTH")
    sm.factor = 0.7
    sm.iterations = 10
    dg = bpy.context.evaluated_depsgraph_get()
    me = bpy.data.meshes.new_from_object(tmp.evaluated_get(dg))
    bpy.data.objects.remove(tmp, do_unlink=True)
    nv = len(me.vertices)
    co = np.empty(nv * 3, np.float32)
    me.vertices.foreach_get("co", co)
    co = co.reshape(-1, 3).astype(np.float64)
    nr = np.empty(nv * 3, np.float32)
    try:
        me.vertex_normals.foreach_get("vector", nr)
    except Exception:
        me.vertices.foreach_get("normal", nr)
    nr = nr.reshape(-1, 3).astype(np.float64)
    me.calc_loop_triangles()
    tri = np.empty(len(me.loop_triangles) * 3, np.int32)
    me.loop_triangles.foreach_get("vertices", tri)
    return me, co, nr, tri.reshape(-1, 3)


def construire_chat(C, cam_monde):
    note(f"{C['nom']} : formes")
    E = dict(EXPRESSIONS.get(C.get("expr", "ouvert"), {}))
    if "leve" in E:
        C = dict(C, leve=C.get("leve", 0.0) + E["leve"])
    if C.get("pose"):
        C = dict(C, _os=squelette(C))
    cadre = bpy.data.objects.new(C["nom"], None)
    B.COLL.objects.link(cadre)
    M = Matrix.Translation((C["x"], C.get("y", 0.0), 0.0)) @ Matrix.Rotation(C["rot"], 4, "Z")
    cadre.matrix_world = M
    cam = M.inverted() @ cam_monde
    parts = chat_parties(C)
    me, co, nr, tri = fondre(parts, "union")
    me.name = C["nom"] + "-peau"
    nv = len(co)
    co_r = au_repos(C, parts, co)   # la même peau, sur le chat assis (= co hors des poses de saut)
    note(f"{C['nom']} : peau {nv} points")

    def dans_oreille(P, Nn):
        res = np.zeros(len(P), bool)
        for p in parts:
            if p[1] == "o":
                base, pointe, s, Rt_ = p[2]
                aa, bb = np.array(tuple(base)), np.array(tuple(pointe))
                ab = bb - aa
                t = np.clip(((P - aa) @ ab) / (ab @ ab), 0, 1)
                q = aa + t[:, None] * ab
                pres = np.linalg.norm(P - q, axis=1) < 0.075 * (1 - t) + 0.02
                devant = np.array(tuple(Rt_ @ Vector((s * 0.3, -1.0, 0.0))))
                devant /= np.linalg.norm(devant)
                res |= pres & (Nn @ devant > 0.3) & (t > 0.08)
        return res

    # la couleur de la peau (sous les poils) ; l'intérieur des oreilles rose sombre
    blanc_v = np.clip(0.5 + masque_blanc(C, co_r) / 0.01, 0, 1)
    noir, rose = np.array(lin("#0b0909")), np.array(lin("#c9aea8"))
    cols = noir[None, :] * (1 - blanc_v[:, None]) + rose[None, :] * blanc_v[:, None]
    cols[dans_oreille(co, nr)] = np.array(lin("#2f2326"))
    at = me.color_attributes.new("Col", "FLOAT_COLOR", "POINT")
    at.data.foreach_set("color", cols.reshape(-1).astype(np.float32))
    try:
        me.shade_smooth()
    except Exception:
        pass
    me.materials.append(mat_peau_chat("peau-" + C["nom"]))
    peau = bpy.data.objects.new(me.name, me)
    B.COLL.objects.link(peau)
    peau.parent = cadre
    bvh = BVHTree.FromPolygons([tuple(v) for v in co], [tuple(t) for t in tri])

    def sur_peau(p, decal=0.0):
        loc, nrm, _, _ = bvh.find_nearest(Vector(p))
        return loc + nrm * decal, nrm

    # ---- les yeux : blanc ouvert devant, iris creusé, cornée transparente, contour noir, paupières
    note(f"{C['nom']} : yeux, nez, bouche")
    R = 0.1
    th0 = math.acos(0.6)
    ri = R * math.sin(th0)
    yeux = []
    rp, ex = E.get("pupille", (C["pupille"], C["pupille_x"]))
    m_iris = mat_oeil("oeil-" + C["nom"] + C.get("expr", ""), R, 0.93, rp, ex, C["iris"], 0.35)
    m_blanc = mat_simple("blanc-oeil", "#9c9280", rough=0.5, sss=0.2)
    m_cornee = mat_cornee()
    m_bord = mat_simple("bord-oeil", "#030202", rough=0.42)
    m_paup = mat_simple("paupiere", "#0a0808", rough=0.85)
    paupieres = []
    haut_dem = E.get("haut", C.get("paupiere")) if "haut" in E else C.get("paupiere")
    def ouverture(Ec, f, sv, u):
        """Le bord de l'œil : là où la peau le recouvre (on part de l'axe f et on s'éloigne)."""
        Pc = []
        for i in range(96):
            ph = TAU * i / 96
            q = None
            for k in range(0, 90):
                th = math.radians(1.2 * k)
                q = Ec + (sv * (math.cos(ph) * math.sin(th)) + u * (math.sin(ph) * math.sin(th)) + f * math.cos(th)) * R
                loc, nrm, _, _ = bvh.find_nearest(q)
                if (q - loc).dot(nrm) < 0:
                    break
            Pc.append(Ec + (q - Ec).normalized() * (R + 0.003))
        return Pc

    def repere(f):
        haut = TD(C, Z)
        u = (haut - f * f.dot(haut)).normalized()
        return u.cross(f).normalized(), u

    for s in (-1, 1):
        Ec = TT(C, (s * 0.135, -0.272, 1.03))
        f0 = (cam - Ec).normalized()
        sv0, u0 = repere(f0)
        Pc = ouverture(Ec, f0, sv0, u0)
        # l'iris bien au milieu de l'ouverture (sinon on voit le blanc d'un côté), en regardant un peu la caméra
        milieu = sum(Pc, Vector((0, 0, 0))) / len(Pc)
        f = ((milieu - Ec).normalized() * 0.86 + f0 * 0.14).normalized()
        sv, u = repere(f)
        Mo = Matrix(((sv.x, u.x, f.x, Ec.x), (sv.y, u.y, f.y, Ec.y), (sv.z, u.z, f.z, Ec.z), (0, 0, 0, 1)))
        V, F = sphere_locale(R, 96, 60)
        ob = creer("oeil", V, F, m_iris, cadre, sub=1)
        ob.matrix_basis = Mo
        V, F = calotte_locale(R * 1.03, (0, 0, 1), math.radians(70), 30, 96)
        ob = creer("cornee", V, F, m_cornee, cadre, sub=1, ombre=False)
        ob.matrix_basis = Mo
        Pc = ouverture(Ec, f, sv, u)
        V, F = tube(Pc, [0.0052] * len(Pc), 10, boucle=True)
        creer("contour", V, F, m_bord, cadre, sub=1)
        if haut_dem:
            tau = s * 0.1
            axe_l = Vector((math.sin(tau), math.cos(tau), 0.25)).normalized()
            V, F = calotte_locale(R * 1.035, axe_l, math.radians(haut_dem))
            ob = creer("paupiere", V, F, m_paup, cadre, sub=2, epais=0.008)
            ob.matrix_basis = Mo
            paupieres.append((V, F, axe_l, Mo.copy(), R * 1.035 + 0.008))
            if C.get("expr") == "dodo":
                # la petite ligne de l'œil fermé
                b1 = axe_l.orthogonal().normalized()
                b2 = axe_l.cross(b1).normalized()
                dm = math.radians(haut_dem)
                bord = []
                for i in range(240):
                    ps = TAU * i / 240
                    d_ = (axe_l * math.cos(dm) + (b1 * math.cos(ps) + b2 * math.sin(ps)) * math.sin(dm)).normalized()
                    bord.append(d_)
                devant = [d_.z > 0.3 for d_ in bord]
                if not all(devant) and any(devant):
                    k0 = next(i for i in range(240) if not devant[i - 1] and devant[i])
                    arc = []
                    for j in range(240):
                        i = (k0 + j) % 240
                        if not devant[i]:
                            break
                        arc.append(bord[i])
                    if len(arc) > 4:
                        Pl = [(Mo @ (d_ * (R * 1.035 + 0.011)).to_4d()).to_3d() for d_ in arc]
                        ray = [0.0016 + 0.0022 * math.sin(math.pi * j / (len(Pl) - 1)) for j in range(len(Pl))]
                        Vl_, Fl_ = tube(Pl, ray, 10)
                        creer("ligne-dodo", Vl_, Fl_, m_bord, cadre, sub=1)
        if E.get("bas"):
            axe_l = Vector((-s * 0.12, -1.0, E.get("bas_axe", 0.15))).normalized()
            V, F = calotte_locale(R * 1.032, axe_l, math.radians(E["bas"]))
            ob = creer("paupiere-bas", V, F, m_paup, cadre, sub=2, epais=0.008)
            ob.matrix_basis = Mo
            paupieres.append((V, F, axe_l, Mo.copy(), R * 1.032 + 0.008))
        yeux.append((Ec, f))
    # ---- la truffe (texture en petits pavés) et les narines
    nc = TT(C, (0, -0.392, 0.962))
    p_nez, n_nez = sur_peau(nc, 0.0)
    V, F = sphere_locale(1.0, 48, 30)
    Vn = []
    for v in V:
        larg = 0.03 + 0.017 * (v.z + 1) / 2
        creux = 0.003 * math.exp(-((v.x) / 0.18) ** 2) * (1 if v.z < 0 else 0)
        Vn.append(Vector((v.x * larg, v.y * 0.026 + creux, v.z * 0.025)))
    fn = n_nez
    hz = TD(C, Z)
    un = (hz - fn * fn.dot(hz)).normalized()
    sn = un.cross(fn).normalized()
    Mn = Matrix(((sn.x, -fn.x, un.x, 0), (sn.y, -fn.y, un.y, 0), (sn.z, -fn.z, un.z, 0), (0, 0, 0, 1)))
    Vn = [p_nez + n_nez * 0.012 + (Mn @ v.to_4d()).to_3d() for v in Vn]
    creer("nez", Vn, orienter(Vn, F, lambda q: q - (p_nez + n_nez * 0.012)),
          mat_simple("truffe", "#1a1415", rough=0.36, coat=0.3, bosses=0.6, echelle=260), cadre, sub=1)
    for s in (-1, 1):
        V, F = ellipsoide(p_nez + n_nez * 0.034 + sn * (s * 0.0155) - un * 0.009, (0.0078, 0.006, 0.005), nw=16, nh=10)
        creer("narine", V, F, mat_simple("narine", "#020202", rough=0.8), cadre, sub=1)
    # ---- la bouche (un petit ω) et la langue
    m_bouche = mat_simple("bouche", "#040303", rough=0.6)
    traits = [[(0, -0.392, 0.938), (0, -0.39, 0.92), (0, -0.385, 0.905)]]
    for s in (-1, 1):
        traits.append([(0, -0.385, 0.905), (s * 0.018, -0.383, 0.897), (s * 0.038, -0.376, 0.9), (s * 0.052, -0.366, 0.907)])
    for tr in traits:
        P = [sur_peau(TT(C, p), 0.002)[0] for p in tr]
        P, _ = reechantillonner(catmull(P, 8), 0.003)
        V, F = tube(P, [0.0034] * len(P), 10)
        creer("bouche", V, F, m_bouche, cadre, sub=0)
    if C.get("langue"):
        pl, nl = sur_peau(TT(C, (0.006, -0.383, 0.89)), 0.0)
        V, F = ellipsoide(pl + nl * 0.012 - TD(C, Z) * 0.014, (0.02, 0.011, 0.017), tete_mat(C), nw=24, nh=16)
        creer("langue", V, F, mat_simple("langue", "#ef8aa0", rough=0.25, sss=0.4, coat=0.5), cadre, sub=1)

    # ---- la fourrure : un duvet serré + des jarres plus longues, en mèches, et quelques poils rebelles
    note(f"{C['nom']} : fourrure")
    a = co[tri[:, 0]]
    b = co[tri[:, 1]]
    c = co[tri[:, 2]]
    aire = 0.5 * np.linalg.norm(np.cross(b - a, c - a), axis=1)
    poids = aire.copy()
    cen = (co_r[tri[:, 0]] + co_r[tri[:, 1]] + co_r[tri[:, 2]]) / 3   # le visage : repéré sur le chat assis
    poids[(cen[:, 2] > 0.8) & (cen[:, 1] < -0.12)] *= 2.2
    poids /= poids.sum()
    bouche_c = np.array(tuple(TT(C, (0, -0.385, 0.9))))
    Ls = np.array([p[4] for p in parts])
    lifts = np.array([p[5] for p in parts])

    def couche(n, kL, dlift, r0, frisure, meches, graine, rebelles=0.0):
        rng = np.random.default_rng(graine)
        idx = rng.choice(len(tri), n, p=poids)
        r1 = np.sqrt(rng.random(n))
        r2 = rng.random(n)
        wa, wb, wc = 1 - r1, r1 * (1 - r2), r1 * r2
        P = a[idx] * wa[:, None] + b[idx] * wb[:, None] + c[idx] * wc[:, None]
        Pr = co_r[tri[idx, 0]] * wa[:, None] + co_r[tri[idx, 1]] * wb[:, None] + co_r[tri[idx, 2]] * wc[:, None]
        Nn = normer(nr[tri[idx, 0]] * wa[:, None] + nr[tri[idx, 1]] * wb[:, None] + nr[tri[idx, 2]] * wc[:, None])
        garder = Pr[:, 2] > 0.012   # pas de poils sous les pattes (les coussinets)
        Lfac = np.ones(n)
        for Ec, f in yeux:
            d = np.linalg.norm(P - np.array(tuple(Ec)), axis=1)
            garder &= d > R * 1.06
            Lfac *= 0.22 + 0.78 * nlisse(d, R * 1.06, R * 1.8)
        dn = np.linalg.norm(P - np.array(tuple(p_nez)), axis=1)
        garder &= dn > 0.03
        Lfac *= 0.3 + 0.7 * nlisse(dn, 0.03, 0.075)
        db = np.linalg.norm(P - bouche_c, axis=1)
        garder &= db > (0.03 if C.get("langue") else 0.0)
        Lfac *= 0.4 + 0.6 * nlisse(db, 0.03, 0.06)
        for zone in C.get("zones", []):
            if zone[0] == "cache":
                d = np.linalg.norm((P - np.array(tuple(TT(C, zone[1])))) * np.array(zone[3]), axis=1)
                garder &= d > zone[2]
            elif zone[0] == "anneau":
                c0, nz = np.array(zone[1]), np.array(zone[2]) / np.linalg.norm(zone[2])
                dpl = np.abs((Pr - c0) @ nz)   # sous le collier (repéré sur le chat assis)
                Lfac *= zone[4] + (1 - zone[4]) * nlisse(dpl, zone[3], zone[3] * 2.2)
            elif zone[0] == "court":
                d = np.linalg.norm((P - np.array(tuple(TT(C, zone[1])))) * np.array(zone[3]), axis=1)
                Lfac *= zone[4] + (1 - zone[4]) * nlisse(d, zone[2], zone[2] * 1.4)
        garder &= ~dans_oreille(P, Nn)
        P, Pr, Nn, Lfac = P[garder], Pr[garder], Nn[garder], Lfac[garder]
        n = len(P)
        D = distances(parts, P)
        W = np.exp(-(D - D.min(axis=1, keepdims=True)) / 0.02)
        W /= W.sum(axis=1, keepdims=True)
        Vp = np.zeros_like(P)
        for i, p in enumerate(parts):
            Vp += W[:, i:i + 1] * peigne(C, p, P, Nn)
        L = (W @ Ls) * Lfac * C.get("duvet", 1.18) * kL * (0.75 + 0.5 * rng.random(n))
        lift = np.clip(W @ lifts + dlift, 0.05, 0.9)
        T = Vp - Nn * (Vp * Nn).sum(axis=1, keepdims=True)
        tl = np.linalg.norm(T, axis=1)
        alt = np.cross(Nn, np.array([0.0, 0.0, 1.0]))
        T = np.where(tl[:, None] > 1e-4, T / np.maximum(tl, 1e-9)[:, None], normer(alt + 1e-6))
        if rebelles:
            fou = rng.random(n) < rebelles
            L[fou] *= 1.9
            T[fou] = normer(T[fou] + rng.normal(size=(fou.sum(), 3)) * 0.9)
            lift[fou] = 0.6
        blanc = np.clip(0.5 + (masque_blanc(C, Pr) + rng.normal(0, 0.006, n)) / 0.008, 0, 1)
        K = 7
        d0 = normer(Nn * lift[:, None] + T * (1 - lift[:, None]))
        gr = np.array([0.0, 0.0, -1.0])
        jit = rng.normal(size=P.shape) * 0.3
        jit -= Nn * (jit * Nn).sum(axis=1, keepdims=True)
        pts = np.zeros((n, K, 3))
        pos = P + Nn * 0.0006
        pts[:, 0] = pos
        seg = L / (K - 1)
        for k in range(1, K):
            s_ = k / (K - 1)
            d = normer(d0 * (1 - s_) + (T * 0.85 + gr * 0.12 + jit * 0.35) * s_)
            pos = pos + d * seg[:, None] + rng.normal(size=P.shape) * (frisure * seg * s_)[:, None]
            pts[:, k] = pos
        if meches:
            cle = np.floor(P / 0.012).astype(np.int64)
            h = cle[:, 0] * 73856093 ^ cle[:, 1] * 19349663 ^ cle[:, 2] * 83492791
            _, inv = np.unique(h, return_inverse=True)
            inv = inv.reshape(-1)
            somme = np.zeros((inv.max() + 1, 3))
            np.add.at(somme, inv, pts[:, -1])
            nb = np.bincount(inv).astype(np.float64)
            moy = somme / nb[:, None]
            tire = (moy[inv] - pts[:, -1]) * (meches * nlisse(L, 0.016, 0.05))[:, None]
            for k in range(1, K):
                s_ = k / (K - 1)
                pts[:, k] += tire * s_ * s_
        ray = np.outer(np.ones(n), np.linspace(1.0, 0.14, K)) * r0
        pointe = np.outer(np.ones(n), np.linspace(0.0, 1.0, K))
        return pts, ray, np.repeat(blanc[:, None], K, axis=1), pointe

    N0 = int(C["poils"] * Q["poils"])
    rk = Q["rayon"]
    c1 = couche(N0, 0.78, 0.18, 0.00085 * rk, 0.10, 0.25, 1)
    c2 = couche(int(N0 * 0.42), 1.22, 0.0, 0.0012 * rk, 0.05, 0.5, 2, rebelles=0.006)
    pts = np.concatenate([c1[0], c2[0]])
    ray = np.concatenate([c1[1], c2[1]])
    bl = np.concatenate([c1[2], c2[2]])
    po = np.concatenate([c1[3], c2[3]])
    courbes_poils(C["nom"] + "-fourrure", pts, ray, {"blanc": bl, "pointe": po}, mat_poils("poils-" + C["nom"]), cadre)
    INFO[C["nom"] + "_poils"] = int(len(pts))
    del c1, c2, pts, ray, bl, po
    # ---- des poils courts sur les paupières (sinon on dirait des billes noires), couchés vers le bord
    if paupieres:
        tous = []
        rng = np.random.default_rng(31)
        for V, F, axe_l, Mo_, rayon in paupieres:
            Vl = np.array([tuple(v.normalized() * rayon) for v in V])
            T_ = []
            for f_ in F:
                for k in range(1, len(f_) - 1):
                    T_.append((f_[0], f_[k], f_[k + 1]))
            T_ = np.array(T_)
            A_, B_, C_ = Vl[T_[:, 0]], Vl[T_[:, 1]], Vl[T_[:, 2]]
            ar = 0.5 * np.linalg.norm(np.cross(B_ - A_, C_ - A_), axis=1)
            n = 9000 if Q["poils"] >= 1 else 2500
            idx = rng.choice(len(T_), n, p=ar / ar.sum())
            r1 = np.sqrt(rng.random(n))
            r2 = rng.random(n)
            q = A_[idx] * (1 - r1)[:, None] + B_[idx] * (r1 * (1 - r2))[:, None] + C_[idx] * (r1 * r2)[:, None]
            nq = normer(q)
            ax = np.array(tuple(axe_l))
            vers = -(ax - nq * (nq @ ax)[:, None])
            vers = normer(vers + rng.normal(size=vers.shape) * 0.15)
            L = rng.uniform(0.008, 0.015, n)
            pts_ = np.zeros((n, 5, 3))
            for k in range(5):
                t_ = k / 4
                pts_[:, k] = q * (1 + 0.0004) + (vers * (0.85 + 0.1 * t_) + nq * 0.22 * (1 - t_)) * (L * t_)[:, None]
            M3 = np.array([list(Mo_[i][:3]) for i in range(3)])
            tr = np.array([Mo_[i][3] for i in range(3)])
            tous.append(pts_ @ M3.T + tr)
        lp = np.concatenate(tous)
        n = len(lp)
        courbes_poils(C["nom"] + "-paupieres", lp, np.outer(np.ones(n), np.linspace(0.0008, 0.00015, 5)),
                      {"blanc": np.zeros((n, 1)), "pointe": np.outer(np.ones(n), np.linspace(0, 1, 5))}, mat_poils("poils-paup-" + C["nom"]), cadre)

    # ---- les moustaches et les poils au-dessus des yeux
    note(f"{C['nom']} : moustaches")
    brins = []
    rnd = random.Random(5 + len(C["nom"]))
    for s in (-1, 1):
        for rang in range(3):
            for j in range(4 + (rang == 1)):
                cible = TT(C, (s * (0.045 + 0.024 * j), -0.352 + 0.012 * j, 0.928 - 0.02 * rang))
                racine, nn = sur_peau(cible, 0.0)
                dir0 = TD(C, Vector((s * 1.0, -0.5 + 0.12 * j, 0.22 - 0.16 * rang + rnd.uniform(-0.05, 0.05)))).normalized()
                long_ = C["moustache"] * rnd.uniform(0.82, 1.08) * (1.05 - 0.12 * abs(rang - 1))
                pts_m = []
                p = racine.copy()
                d = dir0
                for k in range(16):
                    pts_m.append(p.copy())
                    d = (d + Vector((0, 0.05, -0.06 - 0.02 * rang))).normalized()
                    p = p + d * (long_ / 15)
                brins.append(pts_m)
        for j in range(3):
            cible = TT(C, (s * (0.1 + 0.035 * j), -0.29 + 0.03 * j, 1.14 + 0.012 * j))
            racine, nn = sur_peau(cible, 0.0)
            d = TD(C, Vector((s * 0.55, -0.55, 0.65)) + Vector((s * 0.2 * j, 0.1 * j, 0))).normalized()
            pts_m = []
            p = racine.copy()
            for k in range(16):
                pts_m.append(p.copy())
                d = (d + Vector((s * 0.03, 0.02, -0.03))).normalized()
                p = p + d * (0.17 / 15)
            brins.append(pts_m)
        # les poils des joues, longs et fins, qui partent vers l'arrière
        for j in range(5):
            cible = TT(C, (s * (0.2 + 0.03 * j), -0.2 + 0.02 * j, 0.95 - 0.03 * j))
            racine, nn = sur_peau(cible, 0.0)
            d = TD(C, Vector((s * 0.9, 0.4, -0.2))).normalized()
            pts_m = []
            p = racine.copy()
            for k in range(16):
                pts_m.append(p.copy())
                d = (d + Vector((0, 0.03, -0.05))).normalized()
                p = p + d * (0.1 / 15)
            brins.append(pts_m)
    pm = np.array([[tuple(v) for v in b_] for b_ in brins])
    rm_ = np.outer(np.ones(len(brins)), np.linspace(0.0028, 0.0004, 16))
    courbes_poils(C["nom"] + "-moustaches", pm, rm_, {}, mat_moustaches(), cadre)
    # ---- les touffes dans les oreilles et sur leur bord
    touffes = []
    for p in parts:
        if p[1] != "o":
            continue
        base, pointe, s, Rt_ = p[2]
        axe = (pointe - base).normalized()
        devant = Rt_ @ Vector((s * 0.3, -1.0, 0.0))
        devant = (devant - axe * devant.dot(axe)).normalized()
        larg = axe.cross(devant).normalized()
        for i in range(Q["touffes"]):
            t = rnd.uniform(0.05, 0.6)
            x = rnd.uniform(-0.75, 0.75) * (0.1 * (1 - t))
            racine, nn = sur_peau(base.lerp(pointe, t) + larg * x + devant * 0.05, 0.0)
            d = (axe * 0.9 + devant * 0.55 + larg * (x * 4)).normalized()
            long_ = rnd.uniform(0.035, 0.08)
            q = []
            pp = racine.copy()
            for k in range(7):
                q.append(pp.copy())
                d = (d + Vector((0, 0, -0.04)) + Vector((rnd.uniform(-0.05, 0.05), rnd.uniform(-0.05, 0.05), 0))).normalized()
                pp = pp + d * (long_ / 6)
            touffes.append(q)
        # (pas de pinceau au bout de l'oreille : ce ne sont pas des lynx)
        for i in range(0):
            racine, nn = sur_peau(pointe - axe * rnd.uniform(0.0, 0.02), 0.0)
            d = (axe + Vector((rnd.uniform(-0.3, 0.3), rnd.uniform(-0.3, 0.3), 0))).normalized()
            q = []
            pp = racine.copy()
            for k in range(7):
                q.append(pp.copy())
                pp = pp + d * (0.035 / 6)
            touffes.append(q)
    pt = np.array([[tuple(v) for v in b_] for b_ in touffes])
    courbes_poils(C["nom"] + "-touffes", pt, np.outer(np.ones(len(touffes)), np.linspace(0.0008, 0.00015, 7)),
                  {"blanc": np.full((len(touffes), 1), 0.72), "pointe": np.outer(np.ones(len(touffes)), np.linspace(0, 1, 7))},
                  mat_poils("touffes", noir=0.4, rougeur=0.35), cadre)
    # ---- les accessoires
    note(f"{C['nom']} : accessoires")
    for acc in C.get("accessoires", []):
        if acc == "boucle":
            base, pointe = TT(C, (-0.18, -0.03, 1.18)), TT(C, (-0.28, 0.01, C["oreille"]))
            axe = (pointe - base).normalized()
            devant = TD(C, Vector((-0.3, -1.0, 0.0)))
            devant = (devant - axe * devant.dot(axe)).normalized()
            larg = axe.cross(devant).normalized()
            if larg.x > 0:
                larg = -larg
            t = 0.35
            trou = base.lerp(pointe, t) + larg * (0.105 * (1 - t) ** 0.85 - 0.01)
            Vt, Ft = tore(trou - Z * 0.03, devant.cross(Z).normalized(), 0.03, 0.0058)
            creer("boucle", Vt, Ft, B.mat("#f4c24f", "laiton"), cadre, sub=1)
        elif acc == "collier":
            c0 = Vector((0, -0.045, 0.775))
            axe = Vector((0, -0.42, 1.0)).normalized()
            pres, Mb = sur_peau, None
            if C.get("_os"):
                # dans une pose de saut, le collier se fait sur le chat assis (là, il épouse bien le cou),
                # puis il suit le buste : sinon il s'accroche aux pattes levées ou au dos
                me0, co0, _, tri0 = fondre(chat_parties({k: v for k, v in C.items() if k != "_os"}), "union-assis")
                bpy.data.meshes.remove(me0)
                bvh0 = BVHTree.FromPolygons([tuple(v) for v in co0], [tuple(t) for t in tri0])

                def pres(p, decal=0.0):
                    loc, nrm, _, _ = bvh0.find_nearest(Vector(p))
                    return loc + nrm * decal, nrm
                # il suit le cou : entre le buste et la tête (sinon, chat debout, il fait le tour du poitrail)
                Ob, Ot = C["_os"]["buste"], C["_os"]["tete"]
                q = Ob.to_quaternion().slerp(Ot.to_quaternion(), 0.45)
                Mb = Matrix.Translation(Ob @ c0) @ q.to_matrix().to_4x4() @ Matrix.Translation(-c0)
            Pc = []
            e1, e2, _ = cadre_de(axe, Vector((1, 0, 0)))
            for i in range(96):
                uu = TAU * i / 96
                dirc = e1 * math.cos(uu) + e2 * math.sin(uu)
                surf, nn = pres(c0 + dirc * 0.3, 0.0)
                Pc.append(surf + nn * 0.034)
            devant = min(Pc, key=lambda q: q.y)
            if Mb is not None:
                Pc = [Mb @ q for q in Pc]
                devant = Mb @ devant
            V, F = tube(Pc, [0.016] * len(Pc), 12, boucle=True)
            creer("collier", V, F, mat_simple("cuir-rouge", "#a3203d", rough=0.42, coat=0.2, bosses=0.08, echelle=120), cadre, sub=1)
            V, F = tore(devant - Z * 0.02, Vector((1, 0, 0)), 0.012, 0.003)
            creer("anneau", V, F, B.mat("#f4c24f", "laiton"), cadre, sub=1)
            pc = devant - Z * 0.065 - Vector((0, 0.012, 0))
            prof = [(0.0, 0.006), (0.032, 0.006), (0.036, 0.0075), (0.044, 0.0075), (0.047, 0.004), (0.047, -0.004), (0.044, -0.0075),
                    (0.036, -0.0075), (0.032, -0.006), (0.0, -0.006)]
            V, F = tour(prof, 48, cadre_de(Vector((0, -1, 0.15)), Vector((1, 0, 0))), pc, centre=pc)
            creer("piece", V, F, B.mat("#f2bd45", "laiton"), cadre, sub=1)
        elif acc == "tricorne":
            tricorne(cadre, TT(C, (0.01, -0.15, 1.275)), C)
    return cadre


class Animateur:
    """Le chat est fabriqué une seule fois, dans une pose de base. Pour chaque image d'une animation, la peau, la
    fourrure, les yeux, le collier... suivent les os (chaque point suit un mélange des os autour de lui) sans refaire
    les poils : d'une image à l'autre, la fourrure ne scintille pas. La queue est une chaîne d'os (un par morceau) :
    elle prend la forme de chaque pose en gardant sa longueur, et ondule."""

    def __init__(self, cadre, C):
        E = EXPRESSIONS.get(C.get("expr", "ouvert"), {})
        if "leve" in E:
            C = dict(C, leve=C.get("leve", 0.0) + E["leve"])
        self.C = {k: v for k, v in C.items() if k != "_os"}
        self.OS0 = squelette(self.C)
        self.parts = chat_parties(dict(self.C, _os=self.OS0))
        # la queue : ses morceaux, chacun sur son os (partagé avec le suivant, pour que la peau plie en douceur)
        iq = next(i for i, p in enumerate(self.parts) if p[1] == "q")
        pq = self.parts[iq]
        self.Qb = [Vector(v) for v in pq[2][0]]
        self.nq = len(self.Qb) - 1
        r0, r1 = pq[2][1], pq[2][2]
        segs = []
        for i in range(self.nq):
            ra, rb = r0 + (r1 - r0) * i / self.nq, r0 + (r1 - r0) * (i + 1) / self.nq
            segs.append(("queue", "c", (self.Qb[i], self.Qb[i + 1], ra, rb), pq[3], pq[4], pq[5], f"queue{i}", f"queue{min(i + 1, self.nq - 1)}"))
        self.parts = self.parts[:iq] + segs + self.parts[iq + 1:]
        self.OS0 = dict(self.OS0, **{f"queue{i}": Matrix.Identity(4) for i in range(self.nq)})
        self.noms = sorted(self.OS0)
        self.cadre = cadre
        bpy.context.view_layer.update()
        self.Mc = np.array(cadre.matrix_world)
        Mci = np.linalg.inv(self.Mc)
        a_faire, vus = list(cadre.children), []
        while a_faire:   # les parents avant les enfants
            o = a_faire.pop(0)
            vus.append(o)
            a_faire += list(o.children)
        self.objets = []
        for o in vus:
            A = Mci @ np.array(o.matrix_world)
            if o.type == "MESH" and o.name.endswith("-peau"):
                n = len(o.data.vertices)
                co = np.empty(n * 3, np.float32)
                o.data.vertices.foreach_get("co", co)
                P = co.reshape(-1, 3).astype(np.float64) @ A[:3, :3].T + A[:3, 3]
                self.objets.append(("peau", o, A, P, self.poids(P), None))
            elif o.type == "CURVES":
                at = o.data.attributes["position"]
                n = len(at.data)
                co = np.empty(n * 3, np.float32)
                at.data.foreach_get("vector", co)
                P = co.reshape(-1, 3).astype(np.float64) @ A[:3, :3].T + A[:3, 3]
                off = np.empty(len(o.data.curves) + 1, np.int32)
                o.data.curve_offset_data.foreach_get("value", off)
                quel = np.repeat(np.arange(len(off) - 1), np.diff(off))   # la courbe de chaque point
                self.objets.append(("courbes", o, A, P, self.poids(P[off[:-1]]), quel))
            elif o.type == "MESH":
                n = len(o.data.vertices)
                co = np.empty(n * 3, np.float32)
                o.data.vertices.foreach_get("co", co)
                c = (co.reshape(-1, 3).mean(axis=0) if n else np.zeros(3)) @ A[:3, :3].T + A[:3, 3]
                self.objets.append(("rigide", o, np.array(o.matrix_world), None, self.poids(c[None, :]), None))

    def poids(self, P):
        """(n, os) : le mélange des os pour chaque point (les formes les plus proches comptent le plus). La queue et le
        reste du corps ne se mélangent pas (sauf à la racine de la queue) : quand le bout de la queue est posé près
        d'une patte, la patte qui se lève n'emporte pas la queue (et la queue qui bouge n'emporte pas la patte)."""
        D = distances(self.parts, P)
        q = np.array([p[0] == "queue" for p in self.parts])
        racine = np.array([p[0] == "queue" and p[6] == "queue0" for p in self.parts])
        proche = D.argmin(axis=1)
        dans_queue = q[proche] & ~racine[proche]
        hors = np.where(dans_queue[:, None], ~q[None, :], q[None, :] & ~racine[None, :]) & ~racine[proche][:, None]
        D = np.where(hors, np.inf, D)
        W = np.exp(-(D - D.min(axis=1, keepdims=True)) / 0.02)
        W /= W.sum(axis=1, keepdims=True)
        Wo = np.zeros((len(P), len(self.noms)))
        ix = {n: i for i, n in enumerate(self.noms)}
        for i, p in enumerate(self.parts):
            if p[1] == "c" and len(p) > 7:   # une forme entre deux os : partagée selon la place le long de la forme
                a, b = np.array(tuple(p[2][0])), np.array(tuple(p[2][1]))
                t = np.clip(((P - a) @ (b - a)) / max(1e-9, (b - a) @ (b - a)), 0, 1)
                Wo[:, ix[p[6]]] += W[:, i] * (1 - t)
                Wo[:, ix[p[7]]] += W[:, i] * t
            else:
                Wo[:, ix[p[6]]] += W[:, i]
        return Wo

    def os_pose(self, pose):
        """Les os d'une pose, avec ceux de la queue (sa forme dans la pose, à la longueur de la queue fabriquée)."""
        OS = squelette(dict(self.C, pose=pose))
        po = pose_def({"pose": pose})
        sx = self.C["queue"]
        q = _queue7(po["queue"]) if len(po["queue"]) != self.nq + 1 else po["queue"]
        Qt = [OS["queue"] @ Vector((x * sx, y, z)) for x, y, z in q]
        N = [Qt[0]]
        for i in range(self.nq):
            N.append(N[-1] + (Qt[i + 1] - Qt[i]).normalized() * (self.Qb[i + 1] - self.Qb[i]).length)
        for i in range(self.nq):
            OS[f"queue{i}"] = _vers(self.Qb[i], self.Qb[i + 1], N[i], N[i + 1])
        return OS

    def poser(self, pose, rot=None):
        OS = self.os_pose(pose)
        Dm = np.stack([np.array(OS[n] @ self.OS0[n].inverted()) for n in self.noms])
        Mc = self.Mc
        if rot is not None:   # le chat entier tourne sur place (son cadre), le reste le suit
            self.cadre.matrix_world = Matrix.Translation((self.C["x"], self.C["y"], 0.0)) @ Matrix.Rotation(rot, 4, "Z")
            bpy.context.view_layer.update()
            Mc = np.array(self.cadre.matrix_world)
        for genre, o, A, P, W, quel in self.objets:
            M = np.einsum("nb,bij->nij", W, Dm)
            if genre == "rigide":   # (le mélange des os, redressé : l'objet garde sa forme)
                Mr = M[0].copy()
                U, _, Vt = np.linalg.svd(Mr[:3, :3])
                Mr[:3, :3] = U @ Vt
                o.matrix_world = Matrix((Mc @ Mr @ np.linalg.inv(self.Mc) @ A).tolist())
                continue
            if genre == "courbes":
                M = M[quel]
            Q = np.einsum("nij,nj->ni", M[:, :3, :3], P) + M[:, :3, 3]
            Ai = np.linalg.inv(A)
            Q = (Q @ Ai[:3, :3].T + Ai[:3, 3]).astype(np.float32).reshape(-1)
            if genre == "peau":
                o.data.vertices.foreach_set("co", Q)
                o.data.update()
            else:
                o.data.attributes["position"].data.foreach_set("vector", Q)
                o.data.update_tag()
        bpy.context.view_layer.update()


def tricorne(cadre, centre, C):
    feutre = B.mat("#211b2b", "feutre")
    or_ = B.mat("#e0ad4a", "laiton")
    rot = tete_mat(C) @ Matrix.Rotation(0.26, 3, "X") @ Matrix.Rotation(0.14, 3, "Y")
    ex, ey, ez = rot @ Vector((1, 0, 0)), rot @ Vector((0, 1, 0)), rot @ Vector((0, 0, 1))
    k = 1.0
    V, F = tour([(0.0, 0.1), (0.045, 0.098), (0.075, 0.088), (0.092, 0.066), (0.098, 0.03), (0.1, -0.005)], 64, (ex, ey, ez), centre)
    creer("calotte", V, F, feutre, cadre, sub=2)
    Vb, ni, nr_ = [], 120, 14
    bord = []
    for i in range(ni):
        th = TAU * i / ni
        Rb = 0.15 + 0.03 * math.cos(3 * (th + math.pi / 2))
        for j in range(nr_ + 1):
            r = 0.085 + (Rb - 0.085) * j / nr_
            t = (r - 0.085) / (Rb - 0.085)
            zz = 0.085 * t ** 1.7 * (0.45 + 0.55 * (1 - math.cos(3 * (th + math.pi / 2))) / 2)
            p = centre + ex * (r * math.cos(th)) + ey * (r * math.sin(th)) + ez * (zz - 0.004)
            Vb.append(p)
            if j == nr_:
                bord.append(p)
    Fb = []
    for i in range(ni):
        for j in range(nr_):
            a = i * (nr_ + 1) + j
            b = ((i + 1) % ni) * (nr_ + 1) + j
            Fb.append((a, b, b + 1, a + 1))
    Fb = orienter(Vb, Fb, lambda q: ez)
    creer("bord", Vb, Fb, feutre, cadre, sub=1, epais=0.009, decal=0.0)
    V, F = tube(bord, [0.0065] * len(bord), 10, boucle=True)
    creer("galon", V, F, or_, cadre, sub=1)


# ---------------------------------------------------------------- le socle, le trésor, la scène

# ---------------------------------------------------------------- le décor : pièces, coffre, lanternes, brume, lumières
def modele_piece():
    prof = [(0.0, 0.0066), (0.046, 0.0066), (0.049, 0.0058), (0.053, 0.0052), (0.057, 0.0056), (0.06, 0.0074), (0.068, 0.0076), (0.0715, 0.0068),
            (0.073, 0.0045), (0.073, -0.0045), (0.0715, -0.0068), (0.068, -0.0076), (0.06, -0.0074), (0.057, -0.0056), (0.053, -0.0052),
            (0.049, -0.0058), (0.046, -0.0066), (0.0, -0.0066)]
    V, F = tour(prof, 48, (Vector((1, 0, 0)), Vector((0, 1, 0)), Z), Vector((0, 0, 0)), centre=Vector((0, 0, 0)))
    ob = creer("piece-modele", V, F, mat_simple("or", "#f0b93e", rough=0.22, metal=1.0, bosses=0.05, echelle=90), sub=0)
    ob.hide_render = True
    return ob.data


def poser_piece(me, p, rot, parent=None):
    ob = bpy.data.objects.new("piece", me)
    B.COLL.objects.link(ob)
    ob.parent = parent
    ob.matrix_basis = Matrix.Translation(p) @ rot
    return ob


def gemme(p, r, couleur, parent=None):
    V, F = sphere_locale(1.0, 7, 5)
    rr = random.uniform(0.85, 1.15)
    V = [p + Vector((v.x * r, v.y * r * rr, v.z * r * 0.8)) for v in V]
    F = orienter(V, F, lambda q: q - p)
    creer("gemme", V, F, mat_simple("gemme" + couleur, couleur, rough=0.02, verre=True, lumiere=1.2), parent, sub=0, lisse_=False)


def boite(nom, centre, taille, matiere, parent=None, rot=None, biseau=0.006):
    sx, sy, sz = taille[0] / 2, taille[1] / 2, taille[2] / 2
    V = [Vector((x, y, z)) for x in (-sx, sx) for y in (-sy, sy) for z in (-sz, sz)]
    R_ = rot if rot is not None else Matrix.Identity(3)
    V = [Vector(centre) + R_ @ v for v in V]
    F = [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)]
    F = orienter(V, F, lambda q: q - Vector(centre))
    ob = creer(nom, V, F, matiere, parent, sub=0, lisse_=False)
    if biseau:
        b = ob.modifiers.new("biseau", "BEVEL")
        b.width = biseau
        b.segments = 2
    return ob


def coffre(origine, angle):
    """Un coffre au trésor ouvert, plein de pièces, avec des gemmes et une petite couronne (inventés)."""
    g = bpy.data.objects.new("coffre", None)
    B.COLL.objects.link(g)
    g.matrix_world = Matrix.Translation(origine) @ Matrix.Rotation(angle, 4, "Z")
    Wd, Dp, H = 0.9, 0.5, 0.36
    bois = [B.mat(c, "planche") for c in ("#6e4529", "#5d3a22", "#7a4c2d", "#664027")]
    fer = mat_simple("fer-coffre", "#2a2526", rough=0.45, metal=0.85, bosses=0.15, echelle=60)
    laiton = mat_simple("laiton-coffre", "#c99a3c", rough=0.3, metal=1.0)
    n = 4
    for i in range(n):
        h = H / n
        z = h * (i + 0.5)
        for y in (-Dp / 2 + 0.015, Dp / 2 - 0.015):
            boite("planche", (0, y, z), (Wd, 0.03, h - 0.006), bois[(i + (y > 0)) % 4], g)
        for x in (-Wd / 2 + 0.015, Wd / 2 - 0.015):
            boite("planche", (x, 0, z), (0.03, Dp - 0.06, h - 0.006), bois[(i + 1) % 4], g)
    boite("fond", (0, 0, 0.015), (Wd - 0.04, Dp - 0.04, 0.03), bois[0], g)
    for x in (-0.3, 0.3):
        boite("bande", (x, -Dp / 2 - 0.004, H / 2), (0.06, 0.008, H + 0.01), fer, g)
        boite("bande", (x, Dp / 2 + 0.004, H / 2), (0.06, 0.008, H + 0.01), fer, g)
        for z in (0.05, H / 2, H - 0.05):
            for y in (-Dp / 2 - 0.01, Dp / 2 + 0.01):
                V, F = ellipsoide((x, y, z), (0.009, 0.006, 0.009), nw=12, nh=8)
                creer("rivet", V, F, laiton, g, sub=0)
    for x in (-Wd / 2, Wd / 2):
        for y in (-Dp / 2, Dp / 2):
            boite("coin", (x, y, H / 2), (0.05, 0.05, H + 0.012), fer, g)
    boite("serrure", (0, -Dp / 2 - 0.012, H - 0.07), (0.1, 0.014, 0.12), laiton, g)
    V, F = ellipsoide((0, -Dp / 2 - 0.02, H - 0.075), (0.012, 0.004, 0.02), nw=12, nh=8)
    creer("trou", V, F, mat_simple("noir", "#050505", rough=0.9), g, sub=0)
    # le couvercle bombé, ouvert vers l'arrière
    piv = Vector((0, Dp / 2, H))
    rot = Matrix.Rotation(-1.95, 3, "X")
    Vc, Fc = [], []
    na, nx = 24, 2
    for i in range(na + 1):
        a = math.pi * i / na
        for xx in (-Wd / 2, Wd / 2):
            p = Vector((xx, -Dp / 2 + Dp / 2 * (1 - math.cos(a)), math.sin(a) * Dp * 0.5))
            Vc.append(piv + rot @ (p - Vector((0, Dp / 2, 0))))
    for i in range(na):
        Fc.append((2 * i, 2 * i + 1, 2 * i + 3, 2 * i + 2))
    ob = creer("couvercle", Vc, Fc, bois[2], g, sub=0, epais=0.03, decal=0.0)
    for x in (-0.3, 0.3):
        P = []
        for i in range(na + 1):
            a = math.pi * i / na
            p = Vector((x, -Dp / 2 + Dp / 2 * (1 - math.cos(a)), math.sin(a) * Dp * 0.5 + 0.018))
            P.append(piv + rot @ (p - Vector((0, Dp / 2, 0))))
        V, F = tube(P, [0.012] * len(P), 8)
        creer("bande-couvercle", V, F, fer, g, sub=0)
    # le tas de pièces
    me = modele_piece()
    rnd = random.Random(3)
    for i in range(420):
        x = rnd.uniform(-0.4, 0.4)
        y = rnd.uniform(-0.2, 0.2)
        dome = 1 - (x / 0.44) ** 2 - (y / 0.24) ** 2
        if dome < 0:
            continue
        z = H * 0.78 + 0.13 * dome * rnd.uniform(0.85, 1.0)
        r_ = Matrix.Rotation(rnd.uniform(0, TAU), 4, "Z") @ Matrix.Rotation(rnd.uniform(-0.7, 0.7), 4, "X")
        poser_piece(me, Vector((x, y, z)), r_, g)
    for i in range(60):
        a = rnd.uniform(-1.2, 1.2)
        r = rnd.uniform(0.0, 0.45)
        x = rnd.uniform(-0.42, 0.42)
        y = -Dp / 2 - 0.03 - r * 0.6
        incl = rnd.uniform(0, 0.12)
        poser_piece(me, Vector((x, y, 0.0076 + 0.06 * math.sin(incl))), Matrix.Rotation(rnd.uniform(0, TAU), 4, "Z") @ Matrix.Rotation(incl, 4, "X"), g)
    for i, (x, y, coul) in enumerate(((-0.2, -0.05, "#e0115f"), (0.12, 0.08, "#14c47a"), (0.25, -0.1, "#2b6cff"), (-0.05, 0.12, "#a04cff"),
                                      (0.32, 0.05, "#ff8a1e"), (-0.32, 0.02, "#14c47a"))):
        dome = 1 - (x / 0.44) ** 2 - (y / 0.24) ** 2
        gemme(Vector((x, y, H * 0.78 + 0.13 * dome + 0.02)), rnd.uniform(0.022, 0.032), coul, g)
    # la couronne
    cz = H * 0.78 + 0.13 * 0.85 + 0.005
    cc = Vector((-0.05, -0.02, cz))
    V, F = tour([(0.085, 0.0), (0.088, 0.0), (0.09, 0.05), (0.086, 0.05), (0.084, 0.0)], 64, cadre_de(Vector((0.15, 0.1, 1.0))), cc)
    creer("couronne", V, F, laiton, g, sub=1)
    ax, ay, az = cadre_de(Vector((0.15, 0.1, 1.0)))
    for k in range(6):
        a = TAU * k / 6
        base_ = cc + (ax * math.cos(a) + ay * math.sin(a)) * 0.087 + az * 0.045
        V, F = tour([(0.0, 0.0), (0.02, 0.0), (0.0, 0.06)], 16, (ax, ay, az), base_)
        creer("pointe", V, F, laiton, g, sub=0)
        V, F = ellipsoide(base_ + az * 0.062, (0.009, 0.009, 0.009), nw=12, nh=8)
        creer("perle", V, F, mat_simple("perle", "#f6efe6", rough=0.15, coat=0.6, sss=0.2), g, sub=0)
        gemme(cc + (ax * math.cos(a + 0.5) + ay * math.sin(a + 0.5)) * 0.092 + az * 0.025, 0.011, ("#e0115f", "#2b6cff", "#14c47a")[k % 3], g)
    li = bpy.data.lights.new("lueur-or", "POINT")
    li.energy = 45
    li.shadow_soft_size = 0.15
    li.color = (1.0, 0.74, 0.32)
    ob = bpy.data.objects.new("lueur-or", li)
    B.COLL.objects.link(ob)
    ob.parent = g
    ob.location = (0, -0.05, H + 0.22)
    return g


def lanterne_sol(p, k=1.25):
    fer = mat_simple("fer-lanterne", "#2c262d", rough=0.4, metal=0.8)
    laiton = mat_simple("laiton-lanterne", "#d9a441", rough=0.3, metal=1.0)
    cad = (Vector((1, 0, 0)), Vector((0, 1, 0)), Z)
    o = Vector((p[0], p[1], 0))
    zt = 0.31 * k
    V, F = tour([(0.0, 0.0), (0.094 * k, 0.0), (0.094 * k, 0.03 * k), (0.088 * k, 0.034 * k), (0.0, 0.034 * k)], 48, cad, o, centre=o + Z * 0.017 * k)
    creer("base-lanterne", V, F, fer, sub=1)
    for z_, R_ in ((0.036 * k, 0.082 * k), (0.215 * k, 0.08 * k)):
        V, F = tore(o + Z * z_, Z, R_, 0.0095 * k, 12, 56)
        creer("cerclage", V, F, laiton, sub=1)
    V, F = tour([(0.0, 0.036 * k), (0.068 * k, 0.036 * k), (0.068 * k, 0.212 * k), (0.0, 0.212 * k)], 48, cad, o, centre=o + Z * 0.12 * k)
    creer("verre", V, F, mat_simple("verre-lanterne", "#fff3df", rough=0.02, verre=True), sub=0, ombre=False)
    lot = Lot()
    for i in range(4):
        a = TAU * i / 4 + 0.6
        pb = o + Vector((math.cos(a), math.sin(a), 0)) * 0.079 * k
        lot.ajouter(*tube([pb + Z * 0.036 * k, pb + Z * 0.215 * k], [0.0075 * k, 0.0075 * k], 10))
    creer("montants", lot.V, lot.F, fer, sub=1)
    V, F = tour([(0.0, 0.284 * k), (0.03 * k, 0.274 * k), (0.07 * k, 0.248 * k), (0.088 * k, 0.24 * k), (0.088 * k, 0.218 * k), (0.0, 0.218 * k)],
                48, cad, o, centre=o + Z * 0.25 * k)
    creer("chapeau-lanterne", V, F, fer, sub=1)
    V, F = tore(o + Z * (zt + 0.02 * k), Vector((1, 0, 0)), 0.04 * k, 0.008 * k)
    creer("anse", V, F, fer, sub=1)
    V, F = tour([(0.0, 0.036 * k), (0.024 * k, 0.036 * k), (0.026 * k, 0.1 * k), (0.022 * k, 0.108 * k), (0.0, 0.108 * k)], 32, cad, o, centre=o + Z * 0.07 * k)
    creer("bougie", V, F, mat_simple("cire", "#f3e6c8", rough=0.5, sss=0.4), sub=1)
    V, F = tour([(0.0, 0.112 * k), (0.012 * k, 0.122 * k), (0.013 * k, 0.138 * k), (0.007 * k, 0.154 * k), (0.0, 0.168 * k)], 24, cad, o, centre=o + Z * 0.14 * k)
    creer("flamme", V, F, mat_simple("flamme", "#ffb347", lumiere=30.0), sub=1, ombre=False)
    li = bpy.data.lights.new("bougie", "POINT")
    li.energy = 35
    li.shadow_soft_size = 0.02
    li.color = (1.0, 0.66, 0.34)
    ob = bpy.data.objects.new("bougie", li)
    B.COLL.objects.link(ob)
    ob.location = o + Z * 0.14 * k


def brume(centre, taille, densite):
    V = [Vector(centre) + Vector((x * taille[0] / 2, y * taille[1] / 2, z * taille[2] / 2)) for x in (-1, 1) for y in (-1, 1) for z in (-1, 1)]
    F = [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)]
    m = bpy.data.materials.new("brume")
    m.use_nodes = True
    nt = m.node_tree
    for n in list(nt.nodes):
        if n.type == "BSDF_PRINCIPLED":
            nt.nodes.remove(n)
    out = [n for n in nt.nodes if n.type == "OUTPUT_MATERIAL"][0]
    v = nt.nodes.new("ShaderNodeVolumePrincipled")
    v.inputs["Color"].default_value = lin("#d9ccff")
    v.inputs["Density"].default_value = densite
    v.inputs["Anisotropy"].default_value = 0.45
    nt.links.new(v.outputs[0], out.inputs["Volume"])
    ob = creer("brume", V, orienter(V, F, lambda q: q - Vector(centre)), m, sub=0, lisse_=False)
    ob.visible_shadow = False
    return ob


def lumieres_flottantes(n, zone, rayons, couleurs, force, eviter=(), graine=1, ombre=False):
    rnd = random.Random(graine)
    mats = {c: mat_simple("lumiere" + c + str(force), c, lumiere=force) for c in couleurs}
    lots = {c: Lot() for c in couleurs}
    k = 0
    while k < n:
        p = Vector((rnd.uniform(*zone[0]), rnd.uniform(*zone[1]), rnd.uniform(*zone[2])))
        if any((p - Vector(e[0])).length < e[1] for e in eviter):
            continue
        r = rnd.uniform(*rayons)
        c = rnd.choice(couleurs)
        lots[c].ajouter(*ellipsoide(p, (r, r, r), nw=10, nh=6))
        k += 1
    for c, lot in lots.items():
        if lot.V:
            ob = creer("lumieres", lot.V, lot.F, mats[c], sub=0)
            ob.visible_shadow = ombre
            ob.visible_diffuse = False


def fond_sombre(couleur="#140b24", force=1.0):
    """La caméra voit un fond sombre ; l'éclairage garde le studio."""
    w = bpy.context.scene.world
    nt = w.node_tree
    out = [n for n in nt.nodes if n.type == "OUTPUT_WORLD"][0]
    lien = out.inputs["Surface"].links[0]
    studio = lien.from_socket
    bg2 = nt.nodes.new("ShaderNodeBackground")
    bg2.inputs["Color"].default_value = lin(couleur)
    bg2.inputs["Strength"].default_value = force
    lp = nt.nodes.new("ShaderNodeLightPath")
    mx = nt.nodes.new("ShaderNodeMixShader")
    nt.links.new(lp.outputs["Is Camera Ray"], mx.inputs[0])
    nt.links.new(studio, mx.inputs[1])
    nt.links.new(bg2.outputs[0], mx.inputs[2])
    nt.links.new(mx.outputs[0], out.inputs["Surface"])


def projecteur(nom, p, cible, energie, angle, couleur, taille=0.3):
    li = bpy.data.lights.new(nom, "SPOT")
    li.energy = energie
    li.spot_size = angle
    li.spot_blend = 0.7
    li.shadow_soft_size = taille
    li.color = couleur
    ob = bpy.data.objects.new(nom, li)
    B.COLL.objects.link(ob)
    ob.location = p
    ob.rotation_mode = "QUATERNION"
    ob.rotation_quaternion = (Vector(cible) - Vector(p)).to_track_quat("-Z", "Y")
    return ob


def camera(pos, cible, L, H, fov_h, focus=None, fstop=2.4, ortho=None):
    sc = bpy.context.scene
    cd = bpy.data.cameras.new("cam")
    if ortho:
        cd.type = "ORTHO"
        cd.ortho_scale = ortho
    cd.sensor_fit = "HORIZONTAL"
    cd.sensor_width = 36
    cd.lens = 18 / math.tan(math.radians(fov_h / 2))
    ob = bpy.data.objects.new("cam", cd)
    B.COLL.objects.link(ob)
    ob.location = pos
    ob.rotation_mode = "QUATERNION"
    ob.rotation_quaternion = (Vector(cible) - Vector(pos)).to_track_quat("-Z", "Y")
    if focus is not None:
        cd.dof.use_dof = True
        cd.dof.focus_distance = (Vector(focus) - Vector(pos)).length
        cd.dof.aperture_fstop = fstop
    sc.camera = ob
    sc.render.resolution_x, sc.render.resolution_y = L, H
    sc.render.resolution_percentage = 100
    return ob


CHATS = {
    "nala": dict(nom="nala", x=-0.64, y=0.02, rot=0.22, tete=0.358, oreille=1.46, queue=-1, pupille=0.62, pupille_x=0.78, moustache=0.42,
                 penche=0.17, tourne=0.06, leve=-0.05,
                 iris=[(0.0, "#efe070"), (0.38, "#d9c64c"), (0.55, "#b3ac3f"), (0.75, "#7f852f"), (0.9, "#4d5216"), (0.97, "#1c1d07"), (1.0, "#0d0d03")],
                 poils=380000, accessoires=("boucle", "collier"),
                 zones=[("anneau", (0, -0.045, 0.775), (0, -0.42, 1.0), 0.03, 0.4)]),
    "simba": dict(nom="simba", x=0.66, y=0.04, rot=-0.24, tete=0.338, oreille=1.5, queue=1, pupille=0.5, pupille_x=0.56, moustache=0.38,
                  penche=-0.09, tourne=-0.05, leve=0.04,
                  iris=[(0.0, "#ffe377"), (0.38, "#f7c443"), (0.55, "#e5a62a"), (0.75, "#c0871e"), (0.9, "#7b520f"), (0.97, "#2a1a04"), (1.0, "#120a02")],
                  paupiere=56, langue=True, poils=370000, accessoires=("tricorne",),
                  zones=[("cache", (0.01, -0.15, 1.28), 0.085, (1.0, 1.0, 1.6)), ("court", (0.01, -0.15, 1.28), 0.16, (1.0, 1.0, 2.5), 0.4)]),
}


def scene_film(final):
    """L'image principale : les deux chats devant un coffre au trésor, brume et lumières floues."""
    sc = B.scene_neuve()
    Q.update(voxel=0.0058 if final else 0.009, poils=1.3 if final else 0.2, rayon=1.0 if final else 1.6, touffes=280 if final else 100)
    cam_pos = Vector((0.0, -4.35, 0.98))
    cible = Vector((0.0, 0.1, 0.8))
    for nom in ("nala", "simba"):
        construire_chat(dict(CHATS[nom]), cam_pos)
    note("décor")
    sol = creer("sol", [(-6, -5, 0), (6, -5, 0), (6, 9, 0), (-6, 9, 0)], [(0, 1, 2, 3)], mat_plancher(), sub=0, lisse_=False)
    coffre(Vector((0.02, 0.85, 0.0)), 0.05)
    me = modele_piece()
    rnd = random.Random(9)
    poses = []
    for cx, cy, h in ((0.0, -0.55, 6), (-1.25, -0.35, 4), (1.3, -0.3, 3), (-0.3, 0.45, 2), (0.35, 0.42, 5)):
        for k in range(h):
            j = Vector((rnd.uniform(-0.007, 0.007), rnd.uniform(-0.007, 0.007), 0))
            poser_piece(me, Vector((cx, cy, 0.0076 + 0.0153 * k)) + j, Matrix.Rotation(rnd.uniform(0, TAU), 4, "Z") @ Matrix.Rotation(rnd.uniform(-0.03, 0.03), 4, "X"))
        poses.append((cx, cy))
    n, essais = 0, 0
    while n < 70 and essais < 6000:
        essais += 1
        x, y = rnd.uniform(-2.0, 2.0), rnd.uniform(-1.3, 0.6)
        if any(math.hypot((x - c["x"]) / 0.62, (y - c["y"]) / 0.55) < 1.0 for c in CHATS.values()):
            continue
        if any(math.hypot(x - px, y - py) < 0.15 for px, py in poses):
            continue
        poses.append((x, y))
        incl = rnd.uniform(0, 0.08)
        poser_piece(me, Vector((x, y, 0.0076 + 0.07 * math.sin(incl))), Matrix.Rotation(rnd.uniform(0, TAU), 4, "Z") @ Matrix.Rotation(incl, 4, "X"))
        n += 1
    for x, y, coul in ((-0.95, -0.6, "#e0115f"), (1.05, -0.75, "#2b6cff"), (0.25, -0.9, "#14c47a"), (-0.4, -1.0, "#a04cff")):
        gemme(Vector((x, y, 0.02)), 0.028, coul)
    lanterne_sol((-1.55, 0.45))
    lanterne_sol((1.6, 0.5))
    note("lumières")
    B.studio3(0.0, 0.85, 1.2, sol_z=-10)
    for nm in ("dessus",):
        if nm in bpy.data.objects:
            bpy.data.objects[nm].data.energy *= 0.5
    projecteur("aura-violet", (-0.9, 2.6, 2.4), (-0.64, 0.0, 1.0), 2600, math.radians(38), (0.6, 0.42, 1.0))
    projecteur("aura-rose", (0.95, 2.6, 2.4), (0.66, 0.0, 1.0), 2600, math.radians(38), (1.0, 0.42, 0.75))
    B.lampe("reflet", (0.2, -3.6, 1.7), (0.0, 0.0, 1.0), 70, 0.7, (1.0, 1.0, 1.0))
    fond_sombre("#120a20", 1.0)
    brume((0, 1.4, 1.6), (7.0, 6.0, 3.2), 0.016 if final else 0.012)
    eviter = [((c["x"], c["y"], 0.9), 0.62) for c in CHATS.values()]
    lumieres_flottantes(80, ((-1.9, 1.9), (-1.0, 1.6), (0.3, 2.0)), (0.0018, 0.0042),
                        ("#ffd27a", "#ffb0dc", "#c9b2ff"), 14.0, eviter, 1)
    lumieres_flottantes(26, ((-6, 6), (5.0, 8.5), (0.4, 3.0)), (0.04, 0.08), ("#ffb86b", "#ffa0cf", "#b292ff"), 4.0, (), 2)
    focus = Vector((0.0, -0.26, 1.03))
    if final:
        camera(cam_pos, cible, 2400, 1600, 38.0, focus, 2.4)
        sc.cycles.samples = 256
    else:
        camera(cam_pos, cible, 1050, 700, 38.0, focus, 2.4)
        sc.cycles.samples = 48
    sc.render.film_transparent = False
    sc.cycles.volume_bounces = 1
    return f"film-{'final' if final else 'apercu'}.png"


def scene_sprite(nom, expr, angle, taille=900, pose=None):
    """Un chat seul, fond transparent, pour le site et les emotes. Avec une pose de saut : même cadrage, même lumière
    (les images se remplacent l'une l'autre sur le site) ; en l'air, pas d'ombre au sol."""
    sc = B.scene_neuve()
    Q.update(voxel=0.0062, poils=1.0, rayon=1.0, touffes=240)
    cam_pos = Vector((0.0, -6.2, 1.05))
    C = dict(CHATS[nom], x=0.0, y=0.0, expr=expr)
    if pose:
        C.update(pose=pose, expr=POSES_SAUT[pose].get("expr", expr))
    C["rot"] = {"face": 0.0, "gauche": -0.62, "droite": 0.62}.get(angle, 0.0)
    C["tourne"] = C.get("tourne", 0.0) + {"gauche": -0.18, "droite": 0.18}.get(angle, 0.0)
    construire_chat(C, cam_pos)
    B.studio3(0.0, 0.85, 1.0, sol_z=0.0 if not pose or POSES_SAUT[pose].get("sol") else -10.0)
    projecteur("aura-violet", (-1.4, 2.4, 2.4), (0.0, 0.0, 1.0), 1400, math.radians(40), (0.62, 0.45, 1.0))
    projecteur("aura-rose", (1.4, 2.4, 2.4), (0.0, 0.0, 1.0), 1400, math.radians(40), (1.0, 0.45, 0.78))
    B.lampe("reflet", (0.2, -5.0, 1.9), (0.0, 0.0, 1.0), 80, 0.7, (1.0, 1.0, 1.0))
    camera(cam_pos, Vector((0.0, 0.0, 0.74)), taille, taille, 17.5)
    sc.cycles.samples = 160
    sc.render.film_transparent = True
    if pose:
        return f"saut-{nom}-{pose}-{angle}.png"
    return f"sprite-{nom}-{expr}-{angle}.png"


# ---------------------------------------------------------------- la vie des chats : la scène « ligne »
# Les chats posés sur une ligne (le bas du site, le bas de l'écran dans OBS), rendus un par un, fond transparent avec
# leur ombre au sol, dans une lumière de studio avec les reflets rose et violet du site. Le cadrage est serré autour
# du chat (LIGNE_COTE), toujours le même : le site garde la même échelle pour toutes les images.
LIGNE_CIBLE = Vector((0.0, 0.0, 0.62))
LIGNE_DIST = 13.0
LIGNE_PENTE = math.radians(8.0)            # la caméra regarde un peu d'en haut
LIGNE_COTE = 2.6                           # la largeur filmée autour d'un chat (m)
LIGNE_PX = 640                             # en pixels
TV_ROT = {"nala": math.pi - 0.35, "simba": math.pi + 0.35}      # de dos, chacun tourné vers la télé
TV_PLACE = {"tele": (0.0, 1.5), "nala": (-0.9, 0.0), "simba": (0.9, 0.0)}
ECRAN = (-0.4, 0.24, 0.25, 0.75)           # l'écran de la télé : x de, x à, z de, z à (sur sa face avant)


def ligne_camera(cible=LIGNE_CIBLE):
    return Vector(cible) + Vector((0.0, -math.cos(LIGNE_PENTE), math.sin(LIGNE_PENTE))) * LIGNE_DIST


def lumiere_ligne(tele=None):
    """La lumière : le studio (avec le sol qui attrape les ombres), les reflets rose et violet, une flaque chaude.
    tele : la place de la télé (sa lueur éclaire le chat de face)."""
    B.studio3(0.0, 0.85, 1.2, sol_z=0.0)
    if "dessus" in bpy.data.objects:
        bpy.data.objects["dessus"].data.energy *= 0.6
    projecteur("aura-violet", (-2.4, 2.8, 2.6), (-0.6, 0.0, 0.8), 2600, math.radians(48), (0.6, 0.42, 1.0))
    projecteur("aura-rose", (2.5, 2.8, 2.6), (0.6, 0.0, 0.8), 2600, math.radians(48), (1.0, 0.42, 0.75))
    B.lampe("reflet", (0.2, -6.5, 2.6), (0.0, 0.0, 0.9), 140, 1.2, (1.0, 1.0, 1.0))
    B.lampe("chaleur", (0.0, -0.5, 3.4), (0.0, 0.0, 0.0), 260, 3.0, (1.0, 0.82, 0.62))
    if tele is not None:
        B.lampe("tele", tele, (0.0, 0.0, 0.7), 240, 0.8, (0.72, 0.82, 1.0))
    fond_sombre("#120a20", 0.8)


def tele_modele():
    """Une petite télé à l'ancienne (inventée) : un boîtier violet aux coins ronds, l'écran bombé qui luit, deux
    boutons dorés et une grille, quatre petits pieds, deux antennes avec des boules roses."""
    corps = mat_simple("tele-corps", "#4a2f86", rough=0.35, coat=0.6)
    cadre_ = mat_simple("tele-cadre", "#26183f", rough=0.45, coat=0.3)
    ecran = mat_simple("tele-ecran", "#1d2a63", rough=0.08, coat=1.0, lumiere=1.6)
    or_ = mat_simple("tele-or", "#e0ad4a", rough=0.25, metal=1.0)
    rose = mat_simple("tele-rose", "#ff5fb4", rough=0.3, coat=0.8, lumiere=0.4)
    pied = mat_simple("tele-pied", "#2b1d33", rough=0.5)
    for x in (-0.38, 0.38):
        for y in (-0.22, 0.22):
            V, F = tube([Vector((x, y, 0.0)), Vector((x * 1.04, y * 1.04, 0.12))], [0.028, 0.022], 16)
            creer("tele-pied", V, F, pied, sub=1)
    boite("tele-boitier", (0.0, 0.0, 0.5), (1.02, 0.7, 0.78), corps, biseau=0.09)
    boite("tele-facade", (0.0, -0.352, 0.5), (0.96, 0.02, 0.72), cadre_, biseau=0.03)
    x0, x1, z0, z1 = ECRAN
    boite("tele-ecran", ((x0 + x1) / 2, -0.366, (z0 + z1) / 2), (x1 - x0, 0.016, z1 - z0), ecran, biseau=0.045)
    for z in (0.66, 0.5):   # les deux boutons
        V, F = tube([Vector((0.36, -0.36, z)), Vector((0.36, -0.4, z))], [0.05, 0.045], 24)
        creer("tele-bouton", V, F, or_, sub=1)
    for i in range(4):     # la grille du haut-parleur
        boite("tele-grille", (0.36, -0.364, 0.27 + i * 0.035), (0.13, 0.01, 0.012), or_, biseau=0.004)
    ellipsoide_ob = creer("tele-dome", *ellipsoide(Vector((0.0, 0.04, 0.89)), (0.1, 0.08, 0.06)), cadre_, sub=1)
    for s in (-1, 1):      # les antennes
        bout = Vector((s * 0.34, 0.1, 1.45))
        V, F = tube([Vector((s * 0.03, 0.04, 0.9)), bout], [0.012, 0.008], 12)
        creer("tele-antenne", V, F, or_, sub=1)
        creer("tele-boule", *ellipsoide(bout, (0.04, 0.04, 0.04)), rose, sub=1)
    creer("tele-voyant", *ellipsoide(Vector((0.36, -0.37, 0.18)), (0.016, 0.01, 0.016)), mat_simple("tele-voyant", "#ff2a55", lumiere=6.0), sub=1)
    return ellipsoide_ob


def scene_vie_chat(nom, groupe, final=True, seulement=None):
    """Un chat sur la ligne, fond transparent avec son ombre, pour chaque image d'un groupe d'animations (seulement :
    quelques images (anim, n°), pour un essai)."""
    g = vie_travaux()[groupe]
    sc = B.scene_neuve()
    Q.update(voxel=0.0062 if final else 0.009, poils=1.0 if final else 0.25, rayon=1.0 if final else 1.6, touffes=240 if final else 100)
    tele = None
    if g.get("tele"):
        (tx, ty), (cx, cy) = TV_PLACE["tele"], TV_PLACE[nom]
        tele = (tx - cx, ty - cy, 0.75)
    lumiere_ligne(tele)
    cam = ligne_camera()
    r0 = TV_ROT[nom] if g.get("tele") else g["images"][0][3]
    C = dict(CHATS[nom], x=0.0, y=0.0, expr=g["expr"], rot=r0, pose=dict(g["base"], expr=g["expr"]))
    cadre = construire_chat(C, cam)
    anim_ = Animateur(cadre, C)
    px = LIGNE_PX if final else LIGNE_PX // 2
    camera(cam, LIGNE_CIBLE, px, px, math.degrees(2 * math.atan(LIGNE_COTE / 2 / LIGNE_DIST)))
    sc.cycles.samples = 72 if final else 24
    sc.render.film_transparent = True
    fin = "" if final else "-apercu"
    return [(lambda p=pose, r=(r0 if g.get("tele") else rot): anim_.poser(p, r), f"vie-{nom}-{anim}-{i}{fin}.png")
            for anim, i, pose, rot in g["images"] if seulement is None or (anim, i) in seulement]


def scene_tele(final=True):
    """La télé seule (fond transparent avec son ombre), et la place de son écran dans l'image (tele.json)."""
    from bpy_extras.object_utils import world_to_camera_view
    sc = B.scene_neuve()
    lumiere_ligne()
    tele_modele()
    cam = ligne_camera()
    px = LIGNE_PX if final else LIGNE_PX // 2
    camera(cam, LIGNE_CIBLE, px, px, math.degrees(2 * math.atan(LIGNE_COTE / 2 / LIGNE_DIST)))
    sc.cycles.samples = 160 if final else 32
    sc.render.film_transparent = True
    bpy.context.view_layer.update()
    x0, x1, z0, z1 = ECRAN
    coins = [world_to_camera_view(sc, sc.camera, Vector(p)) for p in ((x0, -0.375, z1), (x1, -0.375, z1), (x1, -0.375, z0), (x0, -0.375, z0))]
    with open(os.path.join(SORTIE, "tele.json"), "w", encoding="utf-8") as f:
        json.dump({"ecran": [[round(c.x * px, 1), round((1 - c.y) * px, 1)] for c in coins], "taille": px}, f)
    return "vie-tele.png" if final else "vie-tele-apercu.png"


def scene_arbre(piece):
    """Les morceaux de l'arbre à chats du site : un poteau en sisal (raccordable en hauteur) et une plateforme en peluche."""
    sc = B.scene_neuve()
    sc.render.film_transparent = True
    soleil = bpy.data.lights.new("soleil", "SUN")
    soleil.energy = 3.2
    soleil.angle = math.radians(8)
    ob = bpy.data.objects.new("soleil", soleil)
    B.COLL.objects.link(ob)
    ob.rotation_euler = (math.radians(70), 0, math.radians(-35))
    for nm, rot, e, col in (("contre-rose", (math.radians(80), 0, math.radians(150)), 0.9, (1.0, 0.55, 0.8)),
                            ("contre-violet", (math.radians(80), 0, math.radians(-150)), 0.9, (0.7, 0.55, 1.0))):
        li = bpy.data.lights.new(nm, "SUN")
        li.energy = e
        li.color = col
        o = bpy.data.objects.new(nm, li)
        B.COLL.objects.link(o)
        o.rotation_euler = rot
    if piece == "poteau":
        Rp, h, pas = 0.11, 0.36, 0.024
        V, F = tour([(0.0, -0.1), (Rp, -0.1), (Rp, h + 0.1), (0.0, h + 0.1)], 64, (Vector((1, 0, 0)), Vector((0, 1, 0)), Z), Vector((0, 0, 0)), centre=Vector((0, 0, h / 2)))
        creer("ame", V, F, mat_simple("carton", "#6b5434", rough=0.9), sub=0)
        P = []
        tours = int((h + 0.2) / pas)
        for i in range(tours * 48 + 1):
            t = i / 48
            a = TAU * t
            P.append(Vector((math.cos(a) * (Rp + 0.012), math.sin(a) * (Rp + 0.012), -0.1 + pas * t)))
        V, F = tube(P, [0.0125] * len(P), 16, bouts=False)
        creer("corde", V, F, mat_sisal(), sub=1)
        # les petites fibres qui dépassent
        rnd = np.random.default_rng(4)
        n = 9000
        a = rnd.uniform(0, TAU, n)
        z = rnd.uniform(-0.02, h + 0.02, n)
        racine = np.stack([np.cos(a) * (Rp + 0.024), np.sin(a) * (Rp + 0.024), z], axis=1)
        d = normer(np.stack([np.cos(a), np.sin(a), np.zeros(n)], axis=1) * 0.5 + rnd.normal(size=(n, 3)) * 0.6)
        L = rnd.uniform(0.004, 0.014, n)
        pts = np.stack([racine + d * (L * k / 3)[:, None] + rnd.normal(size=(n, 3)) * 0.0008 * k for k in range(4)], axis=1)
        m = bpy.data.materials.new("fibres")
        m.use_nodes = True
        bb = m.node_tree.nodes["Principled BSDF"]
        bb.inputs["Base Color"].default_value = lin("#d8c08e")
        B._entree(bb, ["Roughness"], 0.8)
        courbes_poils("fibres", pts, np.full((n, 4), 0.00025), {}, m, None)
        camera(Vector((0, -5, h / 2)), Vector((0, 0, h / 2)), 300, 360, 10.0, ortho=0.3)
        sc.cycles.samples = 128
        return "arbre-poteau.png"
    # la plateforme ronde en peluche grise (comme le vrai arbre à chats de Nala et Simba)
    R_, ep = 0.42, 0.07
    prof = [(0.0, ep), (R_ - 0.03, ep), (R_ - 0.008, ep - 0.006), (R_, ep - 0.03), (R_ - 0.004, 0.012), (R_ - 0.02, 0.0), (0.0, 0.0)]
    V, F = tour(prof, 96, (Vector((1, 0, 0)), Vector((0, 1, 0)), Z), Vector((0, 0, 0)), centre=Vector((0, 0, ep / 2)))
    creer("plateforme", V, F, mat_simple("peluche", "#6f6c69", rough=0.95), sub=1)
    rnd = np.random.default_rng(6)
    n = 260000
    a = rnd.uniform(0, TAU, n)
    r = R_ * np.sqrt(rnd.uniform(0, 1, n))
    dessus = rnd.random(n) < 0.8
    racine = np.where(dessus[:, None], np.stack([np.cos(a) * r, np.sin(a) * r, np.full(n, ep)], axis=1),
                      np.stack([np.cos(a) * R_, np.sin(a) * R_, rnd.uniform(0.01, ep - 0.01, n)], axis=1))
    nrm = np.where(dessus[:, None], np.array([[0, 0, 1.0]]), np.stack([np.cos(a), np.sin(a), np.zeros(n)], axis=1))
    d = normer(nrm + rnd.normal(size=(n, 3)) * 0.55)
    L = rnd.uniform(0.008, 0.016, n)
    pts = np.stack([racine + d * (L * k / 4)[:, None] + rnd.normal(size=(n, 3)) * 0.0007 * k for k in range(5)], axis=1)
    bl = np.repeat(rnd.uniform(0.45, 0.62, n)[:, None], 5, axis=1)
    courbes_poils("peluche", pts, np.outer(np.ones(n), np.linspace(0.0007, 0.0002, 5)), {"blanc": bl, "pointe": np.outer(np.ones(n), np.linspace(0, 1, 5))},
                  mat_peluche("#8a8784"), None)
    camera(Vector((0, -6, 6 * math.tan(math.radians(14)))), Vector((0, 0, 0.03)), 600, 230, 10.0, ortho=0.92)
    sc.cycles.samples = 128
    return "arbre-plateforme.png"


def nettoyer():
    for coll in (bpy.data.hair_curves, bpy.data.meshes, bpy.data.materials, bpy.data.node_groups, bpy.data.lights, bpy.data.cameras, bpy.data.images):
        for d in list(coll):
            if d.users == 0:
                try:
                    coll.remove(d)
                except Exception:
                    pass


def principal():
    travaux = []
    for travail in TRAVAUX:   # « sauts:tous » (ou sauts:nala) : toutes les poses de saut, vers la gauche et vers la droite
        bout = travail.split(":")
        if bout[0] == "vie" and len(bout) > 2 and bout[2] == "tout":   # vie:<chat>:tout[:apercu]
            travaux += [f"vie:{bout[1]}:{g}" + (":apercu" if bout[-1] == "apercu" else "") for g in range(len(vie_travaux()))]
        elif bout[0] == "vieimg":   # vieimg:<chat>:<anim>:<n°,n°,...> : quelques images, pour un essai
            groupes = {}
            for gi, g in enumerate(vie_travaux()):
                for a, i, *_ in g["images"]:
                    if a == bout[2] and str(i) in bout[3].split(","):
                        groupes.setdefault(gi, []).append(i)
            travaux += [f"vieimg:{bout[1]}:{bout[2]}:{','.join(map(str, l))}:{gi}" for gi, l in groupes.items()]
        elif bout[0] == "sauts":
            for chat in (("nala", "simba") if bout[1] == "tous" else (bout[1],)):
                travaux += [f"saut:{chat}:{pose}:{angle}" for pose in POSES_SAUT for angle in ("gauche", "droite")]
        else:
            travaux.append(travail)
    for travail in travaux:
        t0 = time.time()
        bout = travail.split(":")
        try:
            if bout[0] == "scene":
                nom = scene_film(bout[1] == "final")
            elif bout[0] == "sprite":
                nom = scene_sprite(bout[1], bout[2], bout[3], int(bout[4]) if len(bout) > 4 else 900)
            elif bout[0] == "saut":   # saut:<chat>:<pose>:<angle>  (pose : elan, monte, descend, recep)
                nom = scene_sprite(bout[1], "ouvert", bout[3], int(bout[4]) if len(bout) > 4 else 900, pose=bout[2])
            elif bout[0] == "vieimg":
                nom = scene_vie_chat(bout[1], int(bout[4]), True, {(bout[2], int(i)) for i in bout[3].split(",")})
            elif bout[0] == "vie":   # vie:tele[:apercu]  |  vie:<chat>:<n° du groupe>[:apercu]
                apercu = bout[-1] == "apercu"
                nom = scene_tele(not apercu) if bout[1] == "tele" else scene_vie_chat(bout[1], int(bout[2]), not apercu)
            else:
                nom = scene_arbre(bout[1])
            sc = bpy.context.scene
            try:
                sc.cycles_curves.shape = "THICK"
                sc.cycles_curves.subdivisions = 2
            except Exception:
                pass
            sc.cycles.adaptive_threshold = 0.01
            sc.cycles.max_bounces = 12
            sc.cycles.transmission_bounces = 14
            for avant, nom_ in ([(None, nom)] if isinstance(nom, str) else nom):   # une ou plusieurs images
                if bout[-1] == "garder" and os.path.exists(os.path.join(SORTIE, nom_)):
                    continue
                if avant:
                    avant()
                sc.render.filepath = os.path.join(SORTIE, nom_)
                note(f"rendu {nom_}")
                bpy.ops.render.render(write_still=True)
                INFO.setdefault("fichiers", []).append([nom_, round(time.time() - t0, 1)])
        except Exception:
            import traceback
            INFO.setdefault("erreurs", []).append([travail, traceback.format_exc()[-3000:]])
        note(f"fini {travail}")
        with open(os.path.join(SORTIE, "bilan.json"), "w", encoding="utf-8") as f:
            json.dump(INFO, f, ensure_ascii=False, indent=1)
        nettoyer()


if not os.environ.get("BARHAW_ESSAI_LOCAL"):   # (essai sans Blender : voir essai_local/)
    principal()
