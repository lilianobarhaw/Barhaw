# Un fruit inventé, pour essai : « le fruit de la Détonation ». Une grenade (le fruit) à l'écorce de charbon, faite de plaques
# comme une armure ; entre les plaques, la braise ; une blessure ouverte sur des grains qui brillent comme des rubis ; une
# couronne brûlée, des étincelles. Tout est inventé (aucun dessin existant n'est repris).
# Dans Blender : construire() pose le fruit dans sa collection ; rendre() fait une image (Cycles) sans toucher au reste de
# la scène (les autres collections, les lumières, le monde, la caméra et les réglages sont remis comme avant).
import bpy, bmesh, math, os, json, time
import numpy as np
from mathutils import Vector

DOSSIER = os.path.join(os.path.expanduser("~"), "Documents", "Barhaw-3D")
COLL = "br_fruit"
PI = math.pi
SUB = 8  # la finesse du corps (8 : 164 000 points)


def lisse(a, b, x):
    t = np.clip((x - a) / (b - a), 0.0, 1.0)
    return t * t * (3 - 2 * t)


def onde(D, g=0.0):
    """Un bruit doux fait de sinus (toujours le même au même endroit)."""
    x, y, z = D[:, 0], D[:, 1], D[:, 2]
    return (np.sin(x * 2.3 + y * 1.7 + g) * np.sin(y * 2.9 - z * 2.1 + g * 1.7) + 0.5 * np.sin(x * 5.1 - z * 4.3 + g * 0.6) * np.sin(y * 4.7 + z * 3.9 + g * 2.3)) / 1.5


# ---------- la forme ----------
C0 = np.array((0.42, -0.86, 0.10))  # là où le fruit est ouvert (vers la caméra)
C0 /= np.linalg.norm(C0)
E1 = np.cross((0, 0, 1.0), C0)
E1 /= np.linalg.norm(E1)
E2 = np.cross(C0, E1)
A0 = 0.47  # l'ouverture de la blessure (radians)
FISSURES = [(0.35, 1.25), (1.5, 0.95), (2.45, 1.5), (3.3, 0.8), (4.15, 1.35), (5.0, 1.0), (5.75, 1.6)]  # (direction, longueur) des fêlures qui partent de la blessure
K = 118  # le nombre de plaques


def _plaques(k=K, graine=7):
    rng = np.random.default_rng(graine)
    i = np.arange(k) + 0.5
    z = 1 - 2 * i / k
    r = np.sqrt(1 - z * z)
    phi = i * PI * (3 - math.sqrt(5))
    S = np.stack([r * np.cos(phi), r * np.sin(phi), z], 1) + rng.normal(0, 0.04, (k, 3))
    return S / np.linalg.norm(S, axis=1, keepdims=True), rng.random(k)


PLAQUES = _plaques()


def bord_blessure(psi):
    return A0 * (1 + 0.16 * np.sin(3 * psi + 1.0) + 0.09 * np.sin(7 * psi + 0.3) + 0.05 * np.sin(13 * psi + 2.0))


def fond_blessure(D):
    return 0.66 + 0.03 * onde(D * 6.0, 5.0)


def forme(D):
    """D : des directions (n, 3). Renvoie le rayon du fruit dans chaque direction, et ce que la matière doit savoir."""
    D = np.asarray(D, np.float64)
    z = D[:, 2]
    phi = np.arctan2(D[:, 1], D[:, 0])
    ac = np.arccos(np.clip(D @ C0, -1, 1))
    psi = np.arctan2(D @ E2, D @ E1)
    bord = bord_blessure(psi)
    dedans = lisse(bord, bord * 0.8, ac)
    S, alea = PLAQUES
    dots = D.astype(np.float32) @ S.T.astype(np.float32)
    ordre = np.argpartition(-dots, 1, axis=1)[:, :2]
    a1 = np.arccos(np.clip(np.take_along_axis(dots, ordre[:, :1], 1)[:, 0], -1, 1)).astype(np.float64)
    a2 = np.arccos(np.clip(np.take_along_axis(dots, ordre[:, 1:2], 1)[:, 0], -1, 1)).astype(np.float64)
    e = (a2 - a1) / 2  # la distance au bord de la plaque
    pas = math.sqrt(4 * PI / K)
    plaque = lisse(0.003, 0.027, e)
    bombe = np.clip(1 - (a1 / (0.62 * pas)) ** 2, 0, 1)
    hors = 1 - dedans
    col = lisse(0.93, 0.985, z)  # sous la couronne : lisse
    relief = (0.052 * plaque + 0.034 * bombe * plaque - 0.02) * hors * (1 - col)
    # les fêlures : des traits qui partent de la blessure et courent sur les plaques, de plus en plus fins
    fissure = np.zeros(len(D))
    for k, (pk, lg) in enumerate(FISSURES):
        ecart = (psi - pk - 0.10 * np.sin(ac * 8.0 + k * 1.7) - 0.05 * np.sin(ac * 21.0 + k) + PI) % (2 * PI) - PI
        t = np.clip((ac - bord) / lg, 0, 1)
        larg = 0.016 * (1 - t) ** 1.3 + 0.0015
        fissure = np.maximum(fissure, np.exp(-((ecart * np.sin(np.clip(ac, 0.05, PI))) / larg) ** 2) * (ac > bord * 0.98) * (t < 1) * (1 - t) ** 0.5)
    relief = relief - 0.016 * fissure * hors * (1 - col)
    r = 1.0 + 0.03 * np.cos(6 * phi + 0.4) * (1 - z * z) + 0.04 * onde(D * 1.3, 2.0) + relief
    levre = np.exp(-((ac - bord * 1.035) / 0.045) ** 2)
    r = r * hors + fond_blessure(D) * dedans + 0.05 * levre * hors
    chaud = np.clip(0.16 + 0.95 * np.exp(-(ac / 0.95) ** 2) + 0.3 * np.clip(z, 0, 1) ** 3 + 0.34 * onde(D * 2.2, 9.0), 0, 1)
    return r, {
        "sillon": (1 - plaque) * hors * (1 - col), "dedans": dedans, "alea": alea[ordre[:, 0]], "chaud": chaud,
        "levre": np.exp(-((ac - bord * 0.97) / 0.028) ** 2), "bombe": bombe * hors, "coeur": lisse(0.95, 0.995, z), "fissure": fissure * hors * (1 - col),
    }


def poser(D, r):
    P = D * r[:, None]
    P[:, 2] *= 0.94
    P[:, :2] *= (1 - 0.05 * np.clip(-D[:, 2], 0, 1) ** 2)[:, None]
    return P


# ---------- les outils de maille ----------
def _ico(sub):
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=sub, radius=1.0)
    bm.verts.ensure_lookup_table()
    bm.verts.index_update()
    V = np.array([v.co[:] for v in bm.verts], np.float64)
    F = np.array([[v.index for v in f.verts] for f in bm.faces], np.int64)
    bm.free()
    return V, F


def collection(nom=COLL, vider=True):
    c = bpy.data.collections.get(nom)
    if c is None:
        c = bpy.data.collections.new(nom)
        bpy.context.scene.collection.children.link(c)
    elif vider:
        for o in list(c.objects):
            me = o.data
            bpy.data.objects.remove(o, do_unlink=True)
            if me is not None and getattr(me, "users", 1) == 0 and isinstance(me, bpy.types.Mesh):
                bpy.data.meshes.remove(me)
    return c


def objet(coll, nom, V, F, mat, attributs=None, doux=True):
    me = bpy.data.meshes.new(nom)
    V = np.asarray(V, np.float64)
    if isinstance(F, np.ndarray):
        n, k = F.shape
        me.vertices.add(len(V))
        me.vertices.foreach_set("co", V.astype(np.float32).ravel())
        me.loops.add(n * k)
        me.polygons.add(n)
        me.loops.foreach_set("vertex_index", F.astype(np.int32).ravel())
        me.polygons.foreach_set("loop_start", np.arange(0, n * k, k, dtype=np.int32))
        try:
            me.polygons.foreach_set("loop_total", np.full(n, k, np.int32))
        except Exception:
            pass
        me.update(calc_edges=True)
        me.validate()
    else:
        me.from_pydata([tuple(p) for p in V], [], [tuple(f) for f in F])
        me.update()
    for nom_a, val in (attributs or {}).items():
        a = me.attributes.new(name=nom_a, type="FLOAT", domain="POINT")
        a.data.foreach_set("value", np.asarray(val, np.float32))
    me.polygons.foreach_set("use_smooth", np.full(len(me.polygons), bool(doux)))
    me.materials.append(mat)
    o = bpy.data.objects.new(nom, me)
    coll.objects.link(o)
    return o


def _base(d, roulis=0.0):
    """Trois axes, le troisième le long de d."""
    w = np.asarray(d, np.float64)
    w = w / np.linalg.norm(w)
    a = np.cross(w, (0.31, 0.27, 0.91))
    if np.linalg.norm(a) < 0.1:
        a = np.cross(w, (1.0, 0, 0))
    a /= np.linalg.norm(a)
    b = np.cross(w, a)
    c, s = math.cos(roulis), math.sin(roulis)
    return np.stack([a * c + b * s, -a * s + b * c, w], 1)


def semer(gabarit, places):
    """Le même petit solide posé partout : places = [(centre, axe, (ex, ey, ez), roulis, valeur)]. Renvoie V, F, valeurs."""
    V0, F0 = gabarit
    Vs, Fs, As = [], [], []
    for k, (c, axe, ech, roulis, val) in enumerate(places):
        R = _base(axe, roulis)
        Vs.append((V0 * np.asarray(ech)) @ R.T + np.asarray(c))
        Fs.append(F0 + k * len(V0))
        As.append(np.full(len(V0), val))
    return np.concatenate(Vs), np.concatenate(Fs), np.concatenate(As)


# ---------- les matières ----------
def _mat(nom):
    m = bpy.data.materials.get(nom) or bpy.data.materials.new(nom)
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.clear()
    return m, nt


def _regler(noeud, nom, valeur):
    try:
        noeud.inputs[nom].default_value = valeur
    except Exception:
        pass


def _rampe(nt, points):
    n = nt.nodes.new("ShaderNodeValToRGB")
    el = n.color_ramp.elements
    el[0].position, el[0].color = points[0][0], (*points[0][1], 1)
    el[1].position, el[1].color = points[-1][0], (*points[-1][1], 1)
    for p, c in points[1:-1]:
        e = el.new(p)
        e.color = (*c, 1)
    return n


def _attr(nt, nom):
    a = nt.nodes.new("ShaderNodeAttribute")
    a.attribute_name = nom
    return a.outputs[2]


def _math(nt, op, a, b=None, c=None):
    n = nt.nodes.new("ShaderNodeMath")
    n.operation = op
    for k, x in enumerate((a, b, c)):
        if x is None:
            continue
        if isinstance(x, (int, float)):
            n.inputs[k].default_value = x
        else:
            nt.links.new(x, n.inputs[k])
    return n.outputs[0]


def _mel(nt, f, a, b, mode="MIX"):
    n = nt.nodes.new("ShaderNodeMix")
    n.data_type = "RGBA"
    n.blend_type = mode
    for k, x in ((0, f), (6, a), (7, b)):
        if isinstance(x, (int, float)):
            n.inputs[k].default_value = x
        elif isinstance(x, tuple):
            n.inputs[k].default_value = (*x, 1)
        else:
            nt.links.new(x, n.inputs[k])
    return n.outputs[2]


def _borne(nt, x):
    n = nt.nodes.new("ShaderNodeMath")
    n.operation = "ADD"
    n.use_clamp = True
    nt.links.new(x, n.inputs[0])
    n.inputs[1].default_value = 0.0
    return n.outputs[0]


def mat_ecorce():
    m, nt = _mat("br_fruit_ecorce")
    sortie = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    nt.links.new(bsdf.outputs[0], sortie.inputs[0])
    tc = nt.nodes.new("ShaderNodeTexCoord")
    gros = nt.nodes.new("ShaderNodeTexNoise")
    gros.inputs["Scale"].default_value = 3.2
    gros.inputs["Detail"].default_value = 5.0
    fin = nt.nodes.new("ShaderNodeTexNoise")
    fin.inputs["Scale"].default_value = 70.0
    fin.inputs["Detail"].default_value = 4.0
    nt.links.new(tc.outputs["Object"], gros.inputs["Vector"])
    nt.links.new(tc.outputs["Object"], fin.inputs["Vector"])
    sillon, dedans, alea, chaud, levre, bombe, coeur, fissure = (_attr(nt, n) for n in ("sillon", "dedans", "alea", "chaud", "levre", "bombe", "coeur", "fissure"))
    # la couleur : l'écorce (un noir de charbon, cerise sombre au cœur des plaques) ; au bord de la blessure une peau
    # pâle, puis la chair sombre où sont pris les grains
    teinte = _rampe(nt, [(0.0, (0.008, 0.006, 0.008)), (0.5, (0.030, 0.008, 0.010)), (1.0, (0.095, 0.014, 0.014))])
    nt.links.new(_math(nt, "ADD", _math(nt, "MULTIPLY", alea, 0.55), _math(nt, "MULTIPLY", gros.outputs[0], 0.6)), teinte.inputs[0])
    ecorce = _mel(nt, _math(nt, "MULTIPLY", bombe, 0.45), teinte.outputs[0], (0.13, 0.016, 0.016))
    ecorce = _mel(nt, _math(nt, "MAXIMUM", sillon, fissure), ecorce, (0.003, 0.0015, 0.0015))
    peau = _mel(nt, gros.outputs[0], (0.50, 0.24, 0.09), (0.36, 0.12, 0.04))
    coul = _mel(nt, _borne(nt, _math(nt, "MULTIPLY", dedans, 3.4)), ecorce, peau)
    coul = _mel(nt, _borne(nt, _math(nt, "MULTIPLY", _math(nt, "SUBTRACT", dedans, 0.40), 3.6)), coul, (0.085, 0.006, 0.008))
    nt.links.new(coul, bsdf.inputs["Base Color"])
    # la braise entre les plaques et dans les fêlures : rouge sombre au loin, orange près de la blessure
    trait = _math(nt, "POWER", _math(nt, "MAXIMUM", sillon, fissure), 1.6)
    coul_feu = _rampe(nt, [(0.0, (0.85, 0.035, 0.0)), (0.45, (1.0, 0.14, 0.006)), (1.0, (1.0, 0.36, 0.03))])
    nt.links.new(_math(nt, "MULTIPLY", trait, chaud), coul_feu.inputs[0])
    force = _math(nt, "MULTIPLY", trait, _math(nt, "ADD", 0.55, _math(nt, "MULTIPLY", _math(nt, "POWER", chaud, 2.0), 3.4)))
    force = _math(nt, "ADD", force, _math(nt, "MULTIPLY", levre, 0.45))
    force = _math(nt, "ADD", force, _math(nt, "MULTIPLY", coeur, 1.6))
    coulf = _mel(nt, levre, coul_feu.outputs[0], (1.0, 0.30, 0.03))
    coulf = _mel(nt, coeur, coulf, (1.0, 0.34, 0.04))
    nt.links.new(coulf, bsdf.inputs["Emission Color"])
    nt.links.new(force, bsdf.inputs["Emission Strength"])
    # le lustre : des plaques cirées, des sillons mats
    rug = _math(nt, "ADD", 0.30, _math(nt, "ADD", _math(nt, "MULTIPLY", sillon, 0.5), _math(nt, "MULTIPLY", fin.outputs[0], 0.16)))
    nt.links.new(rug, bsdf.inputs["Roughness"])
    try:
        nt.links.new(_math(nt, "MULTIPLY", _math(nt, "SUBTRACT", 1.0, _borne(nt, _math(nt, "MULTIPLY", dedans, 3.0))), 0.45), bsdf.inputs["Coat Weight"])
        _regler(bsdf, "Coat Roughness", 0.2)
    except Exception:
        pass
    bosse = nt.nodes.new("ShaderNodeBump")
    bosse.inputs["Strength"].default_value = 0.22
    bosse.inputs["Distance"].default_value = 0.02
    nt.links.new(fin.outputs[0], bosse.inputs["Height"])
    bosse2 = nt.nodes.new("ShaderNodeBump")
    bosse2.inputs["Strength"].default_value = 0.35
    bosse2.inputs["Distance"].default_value = 0.06
    nt.links.new(gros.outputs[0], bosse2.inputs["Height"])
    nt.links.new(bosse.outputs[0], bosse2.inputs["Normal"])
    nt.links.new(bosse2.outputs[0], bsdf.inputs["Normal"])
    return m


def mat_grains():
    m, nt = _mat("br_fruit_grains")
    sortie = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    nt.links.new(bsdf.outputs[0], sortie.inputs[0])
    alea = _attr(nt, "alea")
    coul = _rampe(nt, [(0.0, (0.42, 0.004, 0.012)), (0.6, (0.75, 0.012, 0.012)), (1.0, (1.0, 0.10, 0.02))])
    nt.links.new(alea, coul.inputs[0])
    nt.links.new(coul.outputs[0], bsdf.inputs["Base Color"])
    lueur = _rampe(nt, [(0.0, (0.9, 0.02, 0.01)), (0.7, (1.0, 0.09, 0.015)), (1.0, (1.0, 0.34, 0.04))])
    nt.links.new(alea, lueur.inputs[0])
    nt.links.new(lueur.outputs[0], bsdf.inputs["Emission Color"])
    nt.links.new(_math(nt, "ADD", 0.22, _math(nt, "MULTIPLY", _math(nt, "POWER", alea, 3.0), 1.9)), bsdf.inputs["Emission Strength"])
    _regler(bsdf, "Roughness", 0.06)
    _regler(bsdf, "Coat Weight", 1.0)
    _regler(bsdf, "Coat Roughness", 0.03)
    _regler(bsdf, "Subsurface Weight", 0.35)
    _regler(bsdf, "Subsurface Radius", (1.0, 0.2, 0.1))
    _regler(bsdf, "Subsurface Scale", 0.05)
    return m


def mat_sepale():
    m, nt = _mat("br_fruit_sepale")
    sortie = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    nt.links.new(bsdf.outputs[0], sortie.inputs[0])
    tc = nt.nodes.new("ShaderNodeTexCoord")
    fin = nt.nodes.new("ShaderNodeTexNoise")
    fin.inputs["Scale"].default_value = 22.0
    fin.inputs["Detail"].default_value = 5.0
    nt.links.new(tc.outputs["Object"], fin.inputs["Vector"])
    rive, long_ = _attr(nt, "rive"), _attr(nt, "long")
    base = _mel(nt, long_, (0.035, 0.008, 0.009), (0.008, 0.005, 0.006))
    nt.links.new(_mel(nt, _math(nt, "MULTIPLY", fin.outputs[0], 0.6), base, (0.07, 0.012, 0.010)), bsdf.inputs["Base Color"])
    braise = _math(nt, "MULTIPLY", _math(nt, "POWER", rive, 2.2), _math(nt, "ADD", 0.35, _math(nt, "MULTIPLY", fin.outputs[0], 1.1)))
    coul = _rampe(nt, [(0.0, (0.8, 0.03, 0.0)), (0.5, (1.0, 0.16, 0.01)), (1.0, (1.0, 0.42, 0.05))])
    nt.links.new(braise, coul.inputs[0])
    nt.links.new(coul.outputs[0], bsdf.inputs["Emission Color"])
    nt.links.new(_math(nt, "MULTIPLY", braise, 2.4), bsdf.inputs["Emission Strength"])
    _regler(bsdf, "Roughness", 0.5)
    _regler(bsdf, "Coat Weight", 0.3)
    bosse = nt.nodes.new("ShaderNodeBump")
    bosse.inputs["Strength"].default_value = 0.3
    bosse.inputs["Distance"].default_value = 0.02
    nt.links.new(fin.outputs[0], bosse.inputs["Height"])
    nt.links.new(bosse.outputs[0], bsdf.inputs["Normal"])
    return m


def mat_lueur(nom, couleur, force, par_alea=0.0):
    """Ce qui ne fait que briller (les étincelles, le sceau)."""
    m, nt = _mat(nom)
    sortie = nt.nodes.new("ShaderNodeOutputMaterial")
    e = nt.nodes.new("ShaderNodeEmission")
    e.inputs[0].default_value = (*couleur, 1)
    e.inputs[1].default_value = force
    if par_alea:
        nt.links.new(_math(nt, "MULTIPLY", force, _math(nt, "ADD", 1 - par_alea, _math(nt, "MULTIPLY", _attr(nt, "alea"), 2 * par_alea))), e.inputs[1])
    nt.links.new(e.outputs[0], sortie.inputs[0])
    return m


def mat_pierre(nom, couleur, rugueux):
    m, nt = _mat(nom)
    sortie = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    nt.links.new(bsdf.outputs[0], sortie.inputs[0])
    tc = nt.nodes.new("ShaderNodeTexCoord")
    b = nt.nodes.new("ShaderNodeTexNoise")
    b.inputs["Scale"].default_value = 6.0
    b.inputs["Detail"].default_value = 7.0
    nt.links.new(tc.outputs["Object"], b.inputs["Vector"])
    bsdf.inputs["Base Color"].default_value = (*couleur, 1)
    nt.links.new(_math(nt, "ADD", rugueux, _math(nt, "MULTIPLY", b.outputs[0], 0.25)), bsdf.inputs["Roughness"])
    bosse = nt.nodes.new("ShaderNodeBump")
    bosse.inputs["Strength"].default_value = 0.25
    bosse.inputs["Distance"].default_value = 0.05
    nt.links.new(b.outputs[0], bosse.inputs["Height"])
    nt.links.new(bosse.outputs[0], bsdf.inputs["Normal"])
    return m


def mat_fond():
    """Le fond : une aura qui s'éteint vers les bords."""
    m, nt = _mat("br_fruit_fond")
    sortie = nt.nodes.new("ShaderNodeOutputMaterial")
    e = nt.nodes.new("ShaderNodeEmission")
    tc = nt.nodes.new("ShaderNodeTexCoord")
    lg = nt.nodes.new("ShaderNodeVectorMath")
    lg.operation = "LENGTH"
    nt.links.new(tc.outputs["Object"], lg.inputs[0])
    r = _rampe(nt, [(0.0, (0.85, 0.15, 0.012)), (0.10, (0.45, 0.045, 0.008)), (0.22, (0.12, 0.010, 0.008)), (0.42, (0.014, 0.004, 0.012)), (1.0, (0.001, 0.002, 0.006))])
    nt.links.new(_math(nt, "MULTIPLY", lg.outputs[1], 0.13), r.inputs[0])
    nt.links.new(r.outputs[0], e.inputs[0])
    e.inputs[1].default_value = 0.8
    nt.links.new(e.outputs[0], sortie.inputs[0])
    return m


# ---------- le fruit ----------
def construire(sub=SUB, graine=11):
    t0 = time.time()
    rng = np.random.default_rng(graine)
    coll = collection()
    infos = {}
    # le corps
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=sub, radius=1.0)
    me = bpy.data.meshes.new("br_fruit_corps")
    bm.to_mesh(me)
    bm.free()
    n = len(me.vertices)
    co = np.empty(n * 3, np.float32)
    me.vertices.foreach_get("co", co)
    D = co.reshape(n, 3).astype(np.float64)
    D /= np.linalg.norm(D, axis=1, keepdims=True)
    r, att = forme(D)
    me.vertices.foreach_set("co", poser(D, r).astype(np.float32).ravel())
    for nom_a, val in att.items():
        a = me.attributes.new(name=nom_a, type="FLOAT", domain="POINT")
        a.data.foreach_set("value", np.asarray(val, np.float32))
    me.polygons.foreach_set("use_smooth", np.full(len(me.polygons), True))
    me.materials.append(mat_ecorce())
    me.update()
    coll.objects.link(bpy.data.objects.new("br_fruit_corps", me))
    infos["corps"] = n
    # les grains, serrés au fond de la blessure (deux couches)
    places = []
    pas = 0.116
    for couche, (ech, haut, part) in enumerate(((1.0, 0.03, 0.86), (0.9, 0.105, 0.5))):
        for i in range(-9, 10):
            for j in range(-9, 10):
                u, v = (i + 0.5 * (j % 2) + 0.31 * couche) * pas, (j * 0.866 + 0.27 * couche) * pas
                u, v = u + rng.normal(0, 0.012), v + rng.normal(0, 0.012)
                d = C0 + u * E1 + v * E2
                d /= np.linalg.norm(d)
                ac, psi = math.acos(min(1.0, float(d @ C0))), math.atan2(float(d @ E2), float(d @ E1))
                if ac > float(bord_blessure(np.array([psi]))[0]) * part * (0.92 + 0.12 * rng.random()):
                    continue
                rf = float(fond_blessure(d[None, :])[0]) + haut - 0.05 * (ac / A0) ** 2 * couche
                c = poser(d[None, :], np.array([rf]))[0]
                t = 0.069 * ech * (0.86 + 0.3 * rng.random())
                axe = d + rng.normal(0, 0.22, 3)
                places.append((c, axe, (t, t * (0.82 + 0.3 * rng.random()), t * 1.32), rng.random() * 6.28, rng.random()))
    V, F, A = semer(_ico(3), places)
    objet(coll, "br_fruit_grains", V, F, mat_grains(), {"alea": A})
    infos["grains"] = len(places)
    # la couronne : sept sépales brûlés, dressés, la pointe qui s'ouvre
    ms = mat_sepale()
    NS, NW = 16, 8
    for k in range(7):
        a0 = k * 2 * PI / 7 + rng.normal(0, 0.06)
        lg, pench = 0.9 + 0.3 * rng.random(), rng.normal(0, 0.08)
        ca, sa = math.cos(a0), math.sin(a0)
        V, rive, long_ = [], [], []
        for i in range(NS + 1):
            s = i / NS
            rho = 0.19 + (0.24 * s ** 1.6 + 0.13 * s ** 5) * lg
            h = 0.855 + (0.50 * s - 0.07 * s ** 3) * lg
            w = (0.135 * (1 - 0.25 * s) * max(0.0, 1 - s ** 3) ** 0.6 + 0.003)
            for j in range(NW + 1):
                c = j / NW * 2 - 1
                lat = c * w
                creux = 0.04 * c * c * (1 - 0.6 * s)
                x, y = rho - creux + pench * s * c * 0.2, lat + pench * s * 0.3
                V.append((ca * x - sa * y, sa * x + ca * y, h + 0.012 * math.sin(c * 5 + k) * s))
                rive.append(max(abs(c) ** 2.2, s ** 3.2))
                long_.append(s)
        F = np.array([(i * (NW + 1) + j, i * (NW + 1) + j + 1, (i + 1) * (NW + 1) + j + 1, (i + 1) * (NW + 1) + j) for i in range(NS) for j in range(NW)], np.int64)
        o = objet(coll, f"br_fruit_sepale{k}", np.array(V), F, ms, {"rive": rive, "long": long_})
        ep = o.modifiers.new("epais", "SOLIDIFY")
        ep.thickness = 0.028
        ep.offset = 0.0
        li = o.modifiers.new("lisse", "SUBSURF")
        li.levels = 1
        li.render_levels = 2
    # le cœur de la couronne : des étamines aux pointes de braise
    cone = (np.array([(math.cos(q * 2 * PI / 5) * (1 if z == 0 else 0.45), math.sin(q * 2 * PI / 5) * (1 if z == 0 else 0.45), z) for z in (0, 1) for q in range(5)]), np.array([(q, (q + 1) % 5, 5 + (q + 1) % 5) for q in range(5)] + [(q, 5 + (q + 1) % 5, 5 + q) for q in range(5)], np.int64))
    tiges, bouts = [], []
    for k in range(52):
        a, rr = rng.random() * 6.28, 0.15 * math.sqrt(rng.random())
        h = 0.14 + 0.26 * rng.random() * (1 - rr / 0.2)
        pied = np.array((math.cos(a) * rr, math.sin(a) * rr, 0.90))
        axe = np.array((math.cos(a) * rr * 1.2, math.sin(a) * rr * 1.2, 1.0)) + rng.normal(0, 0.08, 3)
        axe /= np.linalg.norm(axe)
        tiges.append((pied, axe, (0.0065, 0.0065, h), 0.0, rng.random()))
        bouts.append((pied + axe * h, axe, (0.017, 0.017, 0.026), 0.0, rng.random()))
    V, F, A = semer(cone, tiges)
    objet(coll, "br_fruit_etamines", V, F, mat_lueur("br_fruit_tige", (1.0, 0.10, 0.01), 0.7, 0.4), {"alea": A})
    V, F, A = semer(_ico(2), bouts)
    objet(coll, "br_fruit_pointes", V, F, mat_lueur("br_fruit_pointe", (1.0, 0.40, 0.06), 5.5, 0.5), {"alea": A})
    # les étincelles : celles que la blessure crache, celles qui montent de la couronne
    places = []
    O = poser(C0[None, :], np.array([0.86]))[0]
    for k in range(104):
        if k < 62:
            d = C0 + rng.normal(0, 0.36, 3)
            d /= np.linalg.norm(d)
            dist = 0.10 + 2.0 * rng.random() ** 2.2
            c = O + d * dist + np.array((0, 0, 0.22 * dist * dist))
            v = d + np.array((0, 0, 0.44 * dist))
        else:
            a, rr = rng.random() * 6.28, 0.06 + 0.55 * rng.random() ** 1.4
            hz = 1.15 + 1.5 * rng.random() ** 1.3
            c = np.array((math.cos(a) * rr, math.sin(a) * rr, hz))
            v = np.array((math.cos(a + 1.2) * 0.35, math.sin(a + 1.2) * 0.35, 1.0))
        t = 0.0035 + 0.0065 * rng.random() ** 2
        places.append((c, v, (t, t, t * (1.0 if rng.random() < 0.3 else 5.0 + 16.0 * rng.random())), 0.0, rng.random()))
    V, F, A = semer(_ico(1), places)
    o = objet(coll, "br_fruit_etincelles", V, F, mat_lueur("br_fruit_etincelle", (1.0, 0.36, 0.05), 11.0, 0.75), {"alea": A})
    for prop in ("visible_diffuse", "visible_glossy", "visible_transmission", "visible_shadow"):
        try:
            setattr(o, prop, False)  # les étincelles se voient, mais n'éclairent pas le fruit (sinon la blessure est toute jaune)
        except Exception:
            pass
    # le socle de pierre noire et son sceau (deux cercles, douze dents, six points : un dessin à nous)
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=120, radius1=1.95, radius2=1.86, depth=0.3)
    me = bpy.data.meshes.new("br_fruit_socle")
    bm.to_mesh(me)
    bm.free()
    me.materials.append(mat_pierre("br_fruit_pierre", (0.016, 0.014, 0.019), 0.22))
    me.polygons.foreach_set("use_smooth", np.full(len(me.polygons), True))
    o = bpy.data.objects.new("br_fruit_socle", me)
    o.location = (0, 0, -1.70)
    coll.objects.link(o)
    bi = o.modifiers.new("biseau", "BEVEL")
    bi.width = 0.035
    bi.segments = 3
    try:
        bi.limit_method = "ANGLE"
    except Exception:
        pass
    V, F = [], []

    def anneau(r0, r1, n=160, a0=0.0, a1=2 * PI):
        q = len(V)
        for i in range(n + 1):
            a = a0 + (a1 - a0) * i / n
            V.extend([(math.cos(a) * r0, math.sin(a) * r0, 0.0), (math.cos(a) * r1, math.sin(a) * r1, 0.0)])
        F.extend([(q + 2 * i, q + 2 * i + 1, q + 2 * i + 3, q + 2 * i + 2) for i in range(n)])

    anneau(1.50, 1.545)
    anneau(1.20, 1.218)
    for k in range(12):
        a = k * 2 * PI / 12
        q = len(V)
        V.extend([(math.cos(a - 0.05) * 1.26, math.sin(a - 0.05) * 1.26, 0.0), (math.cos(a + 0.05) * 1.26, math.sin(a + 0.05) * 1.26, 0.0), (math.cos(a) * 1.46, math.sin(a) * 1.46, 0.0)])
        F.append((q, q + 1, q + 2, q + 2))
    for k in range(6):
        a = (k + 0.5) * 2 * PI / 6
        q = len(V)
        for i in range(12):
            b = i * 2 * PI / 12
            V.append((math.cos(a) * 1.69 + math.cos(b) * 0.035, math.sin(a) * 1.69 + math.sin(b) * 0.035, 0.0))
        F.extend([(q, q + i, q + i + 1, q + i + 1) for i in range(1, 11)])
    o = objet(coll, "br_fruit_sceau", np.array(V), F, mat_lueur("br_fruit_sceau", (1.0, 0.20, 0.018), 1.25), None, doux=False)
    o.location = (0, 0, -1.548)
    # le sol et le fond
    for nom, taille, pos, rot, mat in (("br_fruit_sol", 80, (0, 0, -1.85), (0, 0, 0), mat_pierre("br_fruit_sol", (0.006, 0.005, 0.009), 0.2)), ("br_fruit_fond", 40, (-1.55, 9.0, -0.45), (PI / 2, 0, 0), mat_fond())):
        s = taille / 2
        o = objet(coll, nom, np.array([(-s, -s, 0), (s, -s, 0), (s, s, 0), (-s, s, 0)]), [(0, 1, 2, 3)], mat, None, doux=False)
        o.location, o.rotation_euler = pos, rot
    infos["temps"] = round(time.time() - t0, 1)
    infos["objets"] = len(coll.objects)
    return infos


# ---------- l'image ----------
def _lampe(coll, nom, pos, cible, couleur, watts, taille, faisceau=None):
    d = bpy.data.lights.new(nom, "AREA")
    d.energy, d.color, d.size = watts, couleur, taille
    if faisceau:
        try:
            d.spread = math.radians(faisceau)
        except Exception:
            pass
    o = bpy.data.objects.new(nom, d)
    o.location = pos
    o.rotation_euler = (Vector(cible) - Vector(pos)).to_track_quat("-Z", "Y").to_euler()
    coll.objects.link(o)
    return o


def rendre(nom="fruit-essai", taille=(1600, 1600), echantillons=320, cam=(1.2, -7.0, 0.95), cible=(0.02, 0.0, -0.18), objectif=64, cle=95.0, tour=None, vues=("Standard",), lampes=(1.0, 1.0, 1.0), jpeg=None, bilan_fichier=True, coll_nom=None, tournent=None, teintes=None):
    """Une image du fruit. tour : un angle (radians) dont le fruit tourne autour de sa tige (pour un tour complet, image par image)."""
    t0 = time.time()
    sc = bpy.context.scene
    nomc = coll_nom or COLL
    teintes = teintes or {}
    coll = bpy.data.collections[nomc]
    avant = {
        "cols": {c.name: (c.hide_render, c.hide_viewport) for c in sc.collection.children}, "objs": {o.name: o.hide_render for o in sc.collection.objects},
        "monde": sc.world, "cam": sc.camera, "res": (sc.render.resolution_x, sc.render.resolution_y, sc.render.resolution_percentage), "moteur": sc.render.engine,
        "vue": (sc.view_settings.view_transform, sc.view_settings.look, sc.view_settings.exposure), "format": (sc.render.image_settings.file_format, sc.render.image_settings.color_depth),
        "fichier": sc.render.filepath, "transp": sc.render.film_transparent,
    }
    erreurs = []
    try:
        for c in sc.collection.children:
            c.hide_render = c.name != nomc
        coll.hide_viewport = False
        for o in sc.collection.objects:
            o.hide_render = True
        for o in [o for o in coll.objects if o.name.startswith("br_fruit_lampe") or o.name == "br_fruit_cam"]:
            bpy.data.objects.remove(o, do_unlink=True)
        _lampe(coll, "br_fruit_lampe_cle", (-3.0, -5.0, 3.6), (0, 0, 0.1), (1.0, 0.92, 0.84), cle, 2.6, 62)
        _lampe(coll, "br_fruit_lampe_froide", (4.2, 3.6, 2.2), (0, 0, 0.1), teintes.get("froide", (0.20, 0.50, 1.0)), 640.0 * lampes[0], 2.6, 70)
        _lampe(coll, "br_fruit_lampe_feu", (-4.0, 3.2, 1.3), (0, 0, 0.25), teintes.get("feu", (1.0, 0.30, 0.06)), 300.0 * lampes[1], 2.4, 46)
        _lampe(coll, "br_fruit_lampe_dessus", (0.4, 1.4, 4.4), (0, 0, 0.7), (0.6, 0.75, 1.0), 70.0 * lampes[2], 1.6, 50)
        w = bpy.data.worlds.get("br_fruit_monde") or bpy.data.worlds.new("br_fruit_monde")
        w.use_nodes = True
        f = w.node_tree.nodes.get("Background")
        if f:
            f.inputs[0].default_value = (0.01, 0.016, 0.04, 1)
            f.inputs[1].default_value = 0.25
        sc.world = w
        c = bpy.data.cameras.new("br_fruit_cam")
        c.lens = objectif
        c.dof.use_dof = True
        c.dof.focus_distance = (Vector(cam) - Vector((0.3, -0.8, 0.0))).length
        c.dof.aperture_fstop = 5.6
        co = bpy.data.objects.new("br_fruit_cam", c)
        co.location = cam
        co.rotation_euler = (Vector(cible) - Vector(cam)).to_track_quat("-Z", "Y").to_euler()
        coll.objects.link(co)
        sc.camera = co
        if tour is not None:
            for o in coll.objects:
                if o.name.startswith(tournent or ("br_fruit_corps", "br_fruit_grains", "br_fruit_sepale", "br_fruit_etamines", "br_fruit_pointes", "br_fruit_etincelles")):
                    o.rotation_euler = (0, 0, tour)
        sc.render.engine = "CYCLES"
        try:
            cp = bpy.context.preferences.addons["cycles"].preferences
            for genre in ("OPTIX", "CUDA"):
                try:
                    cp.compute_device_type = genre
                    cp.get_devices()
                    if any(d.type == genre for d in cp.devices):
                        for d in cp.devices:
                            d.use = d.type == genre
                        sc.cycles.device = "GPU"
                        break
                except Exception:
                    continue
        except Exception as e:
            erreurs.append("gpu : " + str(e)[:120])
        sc.cycles.samples = echantillons
        sc.cycles.use_denoising = True
        try:
            sc.cycles.sample_clamp_indirect = 12.0
        except Exception:
            pass
        for vue in tuple(vues) + ("Standard",):
            try:
                sc.view_settings.view_transform = vue
                break
            except Exception:
                continue
        for look in ("None",):
            try:
                sc.view_settings.look = look
                break
            except Exception:
                continue
        sc.view_settings.exposure = 0.0
        sc.render.resolution_x, sc.render.resolution_y = taille
        sc.render.resolution_percentage = 100
        sc.render.film_transparent = False
        if jpeg:
            sc.render.image_settings.file_format = "JPEG"
            sc.render.image_settings.quality = int(jpeg)
        else:
            sc.render.image_settings.file_format = "PNG"
            try:
                sc.render.image_settings.color_depth = "16"
            except Exception:
                pass
        chemin = os.path.join(DOSSIER, "rendus", nom + (".jpg" if jpeg else ".png"))
        os.makedirs(os.path.dirname(chemin), exist_ok=True)
        sc.render.filepath = chemin
        bpy.ops.render.render(write_still=True)
    except Exception as e:
        erreurs.append(repr(e)[:400])
        chemin = None
    finally:
        vue = (sc.view_settings.view_transform, sc.view_settings.look)
        for c in sc.collection.children:
            if c.name in avant["cols"]:
                c.hide_render, c.hide_viewport = avant["cols"][c.name]
        coll.hide_render = True
        for o in sc.collection.objects:
            if o.name in avant["objs"]:
                o.hide_render = avant["objs"][o.name]
        sc.world, sc.camera = avant["monde"], avant["cam"]
        sc.render.resolution_x, sc.render.resolution_y, sc.render.resolution_percentage = avant["res"]
        sc.render.engine = avant["moteur"]
        try:
            sc.view_settings.view_transform = avant["vue"][0]
            sc.view_settings.look = avant["vue"][1]
            sc.view_settings.exposure = avant["vue"][2]
            sc.render.image_settings.file_format = avant["format"][0]
            sc.render.image_settings.color_depth = avant["format"][1]
        except Exception:
            pass
        sc.render.filepath, sc.render.film_transparent = avant["fichier"], avant["transp"]
    bilan = {"image": chemin, "temps": round(time.time() - t0, 1), "erreurs": erreurs, "vue": vue}
    if bilan_fichier:
        with open(os.path.join(DOSSIER, "rendus", nom + ".json"), "w", encoding="utf-8") as f:
            json.dump(bilan, f)
    return bilan


def tour_complet(nom="fruit-tour", n=96, taille=(800, 800), echantillons=96, **reglages):
    """Le fruit qui fait un tour sur lui-même : n images (rendus/<nom>/000.jpg…), et où on en est dans rendus/<nom>.json."""
    t0 = time.time()
    erreurs = []
    for i in range(n):
        b = rendre(f"{nom}/{i:03d}", taille=taille, echantillons=echantillons, tour=2 * PI * i / n, jpeg=95, bilan_fichier=False, **reglages)
        erreurs += b["erreurs"]
        with open(os.path.join(DOSSIER, "rendus", nom + ".json"), "w", encoding="utf-8") as f:
            json.dump({"fait": i + 1, "sur": n, "temps": round(time.time() - t0, 1), "erreurs": erreurs[:5]}, f)
        if erreurs:
            break
    rendre_fin = [o for o in bpy.data.collections[reglages.get("coll_nom") or COLL].objects if o.rotation_euler.z != 0 and not o.name.startswith(("br_fruit_lampe", "br_fruit_cam")) and "fond" not in o.name]
    for o in rendre_fin:
        o.rotation_euler = (0, 0, 0)
    return {"images": n, "temps": round(time.time() - t0, 1), "erreurs": erreurs[:5]}
