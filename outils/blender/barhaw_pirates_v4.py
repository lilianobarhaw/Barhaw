# Les pirates de la commu en 3D, version 4 : style « figurine vinyle » (rendu Cycles).
# (La base « jeu vidéo » de la v3 est gardée dessous ; le style figurine est réglé à la fin du fichier.)
# Fini la grosse tête ronde : proportions de jeu (tête plus petite), visage taillé (mâchoire, pommettes, arcades,
# nez, paupières, lèvres, oreilles), mains avec phalanges et ongles, corps qui change (taille, carrure).
# Et beaucoup plus de choix : visage, nez, yeux, sourcils, expression, âge, 9 coiffures, 7 barbes, 8 chapeaux,
# tenues (manteaux, gilet, cape, marinière, manches retroussées), pantalons, bottes ou pieds nus, bandoulière,
# bijoux, tatouage, cicatrice, cache-œil, jambe de bois, crochet, 9 armes. Tout est inventé.
#
#   blender --background --factory-startup --python barhaw_pirates_v4.py -- <dossier de sortie> [nom ...]
#   (sans nom : les six pirates d'exemple, l'éditeur et les planches de choix)
import bpy, bmesh, math, os, sys, json, time, random
from mathutils import Vector, Quaternion, Matrix
from mathutils.bvhtree import BVHTree

TAU = 2 * math.pi
ARGS = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
SORTIE = ARGS[0] if ARGS else os.path.join(os.path.dirname(os.path.abspath(__file__)), "rendus")
QUI = ARGS[1:]
os.makedirs(SORTIE, exist_ok=True)


# ---------------------------------------------------------------- les couleurs
def lin(h):
    h = h.lstrip("#")
    c = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return tuple((v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4) for v in c) + (1.0,)


def sombre(h, k=0.7):
    h = h.lstrip("#")
    return "#" + "".join(f"{max(0, min(255, int(int(h[i:i + 2], 16) * k))):02x}" for i in (0, 2, 4))


def melange(a, b, t):
    a, b = a.lstrip("#"), b.lstrip("#")
    return "#" + "".join(f"{int(int(a[i:i + 2], 16) * (1 - t) + int(b[i:i + 2], 16) * t):02x}" for i in (0, 2, 4))


def _lisse(x):
    x = max(0.0, min(1.0, x))
    return x * x * (3 - 2 * x)


# ---------------------------------------------------------------- les matières
MATS = {}
SALE = True   # la boue en bas des vêtements (pas sur une figurine vinyle)


def _entree(b, noms, v):
    for n in noms:
        if n in b.inputs:
            b.inputs[n].default_value = v
            return True
    return False


def _carte(nt, entree, a, b, c, d):
    mr = nt.nodes.new("ShaderNodeMapRange")
    mr.inputs["From Min"].default_value = a
    mr.inputs["From Max"].default_value = b
    mr.inputs["To Min"].default_value = c
    mr.inputs["To Max"].default_value = d
    nt.links.new(entree, mr.inputs["Value"])
    return mr.outputs["Result"]


def _melanger(nt, fac, a, b):
    m = nt.nodes.new("ShaderNodeMix")
    m.data_type = "RGBA"
    fs = [s for s in m.inputs if s.type == "VALUE" and s.name == "Factor"][0]
    cs = [s for s in m.inputs if s.type == "RGBA"]
    out = [s for s in m.outputs if s.type == "RGBA"][0]
    for sock, v in ((fs, fac), (cs[0], a), (cs[1], b)):
        if isinstance(v, (int, float, tuple)):
            sock.default_value = v
        else:
            nt.links.new(v, sock)
    return out


def _bruit(nt, echelle, detail=4, co=None):
    if co is None:
        co = nt.nodes.new("ShaderNodeTexCoord").outputs["Object"]
    nz = nt.nodes.new("ShaderNodeTexNoise")
    nz.inputs["Scale"].default_value = echelle
    nz.inputs["Detail"].default_value = detail
    nt.links.new(co, nz.inputs["Vector"])
    return nz.outputs["Fac"]


def _rampe(nt, fac, arrets):
    rp = nt.nodes.new("ShaderNodeValToRGB")
    els = rp.color_ramp.elements
    els[0].position, els[0].color = arrets[0]
    els[1].position, els[1].color = arrets[-1]
    for pos, col in arrets[1:-1]:
        e = els.new(pos)
        e.color = col
    nt.links.new(fac, rp.inputs["Fac"])
    return rp.outputs["Color"]


def _relief(nt, b, sorte, force):
    N, L = nt.nodes, nt.links
    co = N.new("ShaderNodeTexCoord")
    bump = N.new("ShaderNodeBump")
    bump.inputs["Strength"].default_value = force
    w = None
    if sorte == "tissu":
        w1 = N.new("ShaderNodeTexWave"); w1.wave_type = "BANDS"; w1.bands_direction = "X"; w1.inputs["Scale"].default_value = 170
        w2 = N.new("ShaderNodeTexWave"); w2.wave_type = "BANDS"; w2.bands_direction = "Z"; w2.inputs["Scale"].default_value = 170
        for ww in (w1, w2):
            L.new(co.outputs["Object"], ww.inputs["Vector"])
        mx = N.new("ShaderNodeMath"); mx.operation = "MULTIPLY"
        L.new(w1.outputs["Fac"], mx.inputs[0]); L.new(w2.outputs["Fac"], mx.inputs[1])
        nz = N.new("ShaderNodeTexNoise"); nz.inputs["Scale"].default_value = 70
        L.new(co.outputs["Object"], nz.inputs["Vector"])
        ad = N.new("ShaderNodeMath"); ad.operation = "ADD"
        L.new(mx.outputs[0], ad.inputs[0]); L.new(nz.outputs["Fac"], ad.inputs[1])
        L.new(ad.outputs[0], bump.inputs["Height"])
    elif sorte in ("feutre", "peau", "fibre", "metal"):
        nz = N.new("ShaderNodeTexNoise")
        nz.inputs["Scale"].default_value = {"feutre": 420, "peau": 2600, "fibre": 600, "metal": 320}[sorte]
        nz.inputs["Detail"].default_value = 8
        L.new(co.outputs["Object"], nz.inputs["Vector"])
        L.new(nz.outputs["Fac"], bump.inputs["Height"])
    elif sorte == "cotes":
        w = N.new("ShaderNodeTexWave"); w.wave_type = "BANDS"; w.bands_direction = "X"; w.inputs["Scale"].default_value = 90
        L.new(co.outputs["Object"], w.inputs["Vector"])
        L.new(w.outputs["Fac"], bump.inputs["Height"])
        w = None
    elif sorte == "cuir":
        vo = N.new("ShaderNodeTexVoronoi"); vo.inputs["Scale"].default_value = 150
        nz = N.new("ShaderNodeTexNoise"); nz.inputs["Scale"].default_value = 30
        for t in (vo, nz):
            L.new(co.outputs["Object"], t.inputs["Vector"])
        ad = N.new("ShaderNodeMath"); ad.operation = "ADD"
        L.new(vo.outputs["Distance"], ad.inputs[0]); L.new(nz.outputs["Fac"], ad.inputs[1])
        L.new(ad.outputs[0], bump.inputs["Height"])
    elif sorte in ("bois", "planche"):
        w = N.new("ShaderNodeTexWave"); w.wave_type = "BANDS"; w.bands_direction = "Y" if sorte == "bois" else "X"
        w.inputs["Scale"].default_value = 9 if sorte == "bois" else 14
        w.inputs["Distortion"].default_value = 9 if sorte == "bois" else 6
        w.inputs["Detail"].default_value = 4
        L.new(co.outputs["Object"], w.inputs["Vector"])
        L.new(w.outputs["Fac"], bump.inputs["Height"])
    L.new(bump.outputs["Normal"], b.inputs["Normal"])
    return w


PROFILS = {
    "peau": dict(r=0.5, sss=0.4, sss_s=0.018, relief=("peau", 0.035), var=(0.04, 14), cav=0.22, rv=(0.08, 60)),
    "levre": dict(r=0.36, sss=0.3, sss_s=0.01, var=(0.05, 30), cav=0.2),
    "ongle": dict(r=0.28, coat=0.3, sss=0.2, sss_s=0.005),
    "dread": dict(r=0.72, sheen=0.15, relief=("cuir", 0.5), var=(0.12, 12), cav=0.5),
    "tricot": dict(r=0.92, sheen=0.3, relief=("cotes", 0.45), var=(0.06, 6), cav=0.35),
    "tissu": dict(r=0.86, sheen=0.22, relief=("tissu", 0.28), var=(0.07, 6), cav=0.32),
    "lin": dict(r=0.82, sheen=0.18, relief=("tissu", 0.18), var=(0.05, 6), cav=0.26),
    "feutre": dict(r=0.92, sheen=0.14, relief=("feutre", 0.22), var=(0.06, 5), cav=0.32),
    "soie": dict(r=0.3, sheen=0.3, var=(0.04, 6), cav=0.22, rv=(0.06, 12)),
    "plume": dict(r=0.55, sheen=0.7, relief=("fibre", 0.12), var=(0.05, 9), cav=0.3, sss=0.06),
    "cuir": dict(r=0.46, coat=0.12, relief=("cuir", 0.25), var=(0.12, 6), cav=0.45, usure=1.38, rv=(0.12, 18)),
    "bois": dict(r=0.58, relief=("bois", 0.28), cav=0.42, usure=1.3),
    "planche": dict(r=0.62, relief=("planche", 0.35), cav=0.45, usure=1.25),
    "laiton": dict(r=0.26, metal=1.0, relief=("metal", 0.035), var=(0.06, 9), cav=0.55, usure=1.32, rv=(0.12, 22)),
    "acier": dict(r=0.14, metal=1.0, relief=("metal", 0.02), cav=0.3, rv=(0.06, 14)),
    "fer": dict(r=0.4, metal=0.9, relief=("metal", 0.05), var=(0.1, 8), cav=0.5, usure=1.4, rv=(0.12, 16)),
    "cheveux": dict(r=0.42, sheen=0.14, coat=0.06, relief=("fibre", 0.08), var=(0.1, 20), cav=0.45),
    "oeil": dict(r=0.18, sss=0.08),
    "pupille": dict(r=0.3),
    "verre": dict(r=0.0, verre=True),
}


def mat(couleur, matiere="tissu"):
    k = f"{couleur}|{matiere}"
    if k in MATS:
        return MATS[k]
    sale = matiere.endswith("+sale") and SALE
    matiere = matiere.replace("+sale", "")
    m = bpy.data.materials.new(k)
    m.use_nodes = True
    nt = m.node_tree
    N, L = nt.nodes, nt.links
    b = N["Principled BSDF"]
    b.inputs["Base Color"].default_value = lin(couleur)
    P = PROFILS.get(matiere, dict(r=0.6))
    _entree(b, ["Roughness"], P.get("r", 0.5))
    _entree(b, ["Metallic"], P.get("metal", 0.0))
    if P.get("sheen"):
        _entree(b, ["Sheen Weight", "Sheen"], P["sheen"])
    if P.get("sss"):
        _entree(b, ["Subsurface Weight", "Subsurface"], P["sss"])
        if "Subsurface Radius" in b.inputs:
            b.inputs["Subsurface Radius"].default_value = (1.0, 0.45, 0.3)
        _entree(b, ["Subsurface Scale"], P.get("sss_s", 0.06))
    if P.get("coat"):
        _entree(b, ["Coat Weight", "Clearcoat"], P["coat"])
    if P.get("verre"):
        _entree(b, ["Transmission Weight", "Transmission"], 1.0)
        _entree(b, ["IOR"], 1.376)
    couleur_sock = None
    if P.get("relief"):
        w = _relief(nt, b, *P["relief"])
        if w is not None:  # le bois : ses veines dans la couleur
            couleur_sock = _rampe(nt, w.outputs["Fac"], [(0.0, lin(sombre(couleur, 0.62))), (1.0, lin(couleur))])
    if couleur_sock is None and P.get("var"):
        v, e = P["var"]
        couleur_sock = _rampe(nt, _bruit(nt, e), [(0.3, lin(sombre(couleur, 1 - v))), (0.7, lin(sombre(couleur, 1 + v)))])
    if P.get("cav"):
        if couleur_sock is None:
            rgb = N.new("ShaderNodeRGB")
            rgb.outputs[0].default_value = lin(couleur)
            couleur_sock = rgb.outputs[0]
        ao = N.new("ShaderNodeAmbientOcclusion")
        ao.only_local = True
        ao.samples = 8
        ao.inputs["Distance"].default_value = 0.045
        sc = N.new("ShaderNodeVectorMath"); sc.operation = "SCALE"
        L.new(couleur_sock, sc.inputs[0])
        L.new(_carte(nt, ao.outputs["AO"], 0, 1, 1 - P["cav"], 1), sc.inputs["Scale"])
        couleur_sock = sc.outputs["Vector"]
    if sale:
        # la poussière et la boue du bas (le pirate est construit debout sur Y)
        if couleur_sock is None:
            rgb = N.new("ShaderNodeRGB"); rgb.outputs[0].default_value = lin(couleur); couleur_sock = rgb.outputs[0]
        co2 = N.new("ShaderNodeTexCoord"); sp = N.new("ShaderNodeSeparateXYZ")
        L.new(co2.outputs["Object"], sp.inputs[0])
        boue = N.new("ShaderNodeMath"); boue.operation = "MULTIPLY"
        L.new(_carte(nt, sp.outputs["Y"], 0.05, 0.5, 0.6, 0.0), boue.inputs[0])
        L.new(_carte(nt, _bruit(nt, 9, 5), 0.3, 0.7, 0.4, 1.0), boue.inputs[1])
        couleur_sock = _melanger(nt, boue.outputs[0], couleur_sock, lin(melange(sombre(couleur, 0.6), "#5b4a38", 0.45)))
    if P.get("usure"):
        ge = N.new("ShaderNodeNewGeometry")
        couleur_sock = _melanger(nt, _carte(nt, ge.outputs["Pointiness"], 0.53, 0.6, 0.0, 0.85), couleur_sock, lin(melange(sombre(couleur, P["usure"]), "#c9bba6", 0.15)))
    if couleur_sock is not None:
        L.new(couleur_sock, b.inputs["Base Color"])
    if P.get("rv"):
        dv, e = P["rv"]
        r = P.get("r", 0.5)
        L.new(_carte(nt, _bruit(nt, e, 3), 0.3, 0.7, max(0.02, r - dv), min(1.0, r + dv)), b.inputs["Roughness"])
    MATS[k] = m
    return m


def mat_iris(c):
    k = f"iris|{c}"
    if k in MATS:
        return MATS[k]
    m = bpy.data.materials.new(k)
    m.use_nodes = True
    nt = m.node_tree
    N, L = nt.nodes, nt.links
    b = N["Principled BSDF"]
    _entree(b, ["Roughness"], 0.28)
    co = N.new("ShaderNodeTexCoord")
    sep = N.new("ShaderNodeSeparateXYZ")
    L.new(co.outputs["Object"], sep.inputs[0])

    def op(o, a, bb):
        n = N.new("ShaderNodeMath"); n.operation = o
        for i, v in enumerate((a, bb)):
            if isinstance(v, (int, float)):
                n.inputs[i].default_value = v
            else:
                L.new(v, n.inputs[i])
        return n.outputs[0]

    x = op("MULTIPLY", sep.outputs["X"], 1 / 0.0578)
    y = op("MULTIPLY", sep.outputs["Y"], 1 / 0.0748)
    cb = N.new("ShaderNodeCombineXYZ")
    L.new(x, cb.inputs["X"]); L.new(y, cb.inputs["Y"])
    ln = N.new("ShaderNodeVectorMath"); ln.operation = "LENGTH"
    L.new(cb.outputs[0], ln.inputs[0])
    rayon = ln.outputs["Value"]
    ang = op("ARCTAN2", y, x)
    cf = N.new("ShaderNodeCombineXYZ")
    L.new(op("MULTIPLY", ang, 4.0), cf.inputs["X"]); L.new(op("MULTIPLY", rayon, 2.5), cf.inputs["Y"])
    fibres = _rampe(nt, _bruit(nt, 2.6, 8, cf.outputs[0]), [(0.32, (0.55, 0.55, 0.55, 1)), (0.68, (1, 1, 1, 1))])
    anneaux = _rampe(nt, rayon, [(0.0, lin(sombre(c, 1.9))), (0.45, lin(sombre(c, 1.35))), (0.78, lin(c)), (0.92, lin(sombre(c, 0.45))), (1.0, lin(sombre(c, 0.2)))])
    mu = N.new("ShaderNodeVectorMath"); mu.operation = "MULTIPLY"
    L.new(anneaux, mu.inputs[0]); L.new(fibres, mu.inputs[1])
    sc = N.new("ShaderNodeVectorMath"); sc.operation = "SCALE"
    L.new(mu.outputs[0], sc.inputs[0]); sc.inputs["Scale"].default_value = 1.25
    L.new(sc.outputs["Vector"], b.inputs["Base Color"])
    MATS[k] = m
    return m


def mat_joue():
    k = "joue"
    if k in MATS:
        return MATS[k]
    m = bpy.data.materials.new(k)
    m.use_nodes = True
    nt = m.node_tree
    N, L = nt.nodes, nt.links
    b = N["Principled BSDF"]
    b.inputs["Base Color"].default_value = lin("#ff7f98")
    _entree(b, ["Roughness"], 0.5)
    co = N.new("ShaderNodeTexCoord")
    ln = N.new("ShaderNodeVectorMath"); ln.operation = "LENGTH"
    L.new(co.outputs["Object"], ln.inputs[0])
    L.new(_carte(nt, ln.outputs["Value"], 0.01, 0.07, 0.42, 0.0), b.inputs["Alpha"])
    MATS[k] = m
    return m


def mat_bandana(fond, pois, echelle=11):
    k = f"bandana|{fond}|{pois}|{echelle}"
    if k in MATS:
        return MATS[k]
    m = bpy.data.materials.new(k)
    m.use_nodes = True
    nt = m.node_tree
    N, L = nt.nodes, nt.links
    b = N["Principled BSDF"]
    _entree(b, ["Roughness"], 0.8)
    _entree(b, ["Sheen Weight", "Sheen"], 0.4)
    co = N.new("ShaderNodeTexCoord")
    vo = N.new("ShaderNodeTexVoronoi"); vo.inputs["Scale"].default_value = echelle
    L.new(co.outputs["Object"], vo.inputs["Vector"])
    ramp = N.new("ShaderNodeValToRGB")
    ramp.color_ramp.interpolation = "CONSTANT"
    ramp.color_ramp.elements[0].color = lin(pois)
    ramp.color_ramp.elements[1].position = 0.2
    ramp.color_ramp.elements[1].color = lin(fond)
    L.new(vo.outputs["Distance"], ramp.inputs["Fac"])
    ao = N.new("ShaderNodeAmbientOcclusion"); ao.only_local = True; ao.inputs["Distance"].default_value = 0.045
    sc = N.new("ShaderNodeVectorMath"); sc.operation = "SCALE"
    L.new(ramp.outputs["Color"], sc.inputs[0])
    L.new(_carte(nt, ao.outputs["AO"], 0, 1, 0.7, 1), sc.inputs["Scale"])
    L.new(sc.outputs["Vector"], b.inputs["Base Color"])
    _relief(nt, b, "tissu", 0.14)
    MATS[k] = m
    return m


# ---------------------------------------------------------------- les formes (mêmes paramètres que three.js)
COLL = None


def _maillage(nom, verts, faces, fusion=True, uv=None):
    me = bpy.data.meshes.new(nom)
    bm = bmesh.new()
    vs = [bm.verts.new(v) for v in verts]
    couche = bm.loops.layers.uv.new("UVMap") if uv else None
    for f in faces:
        try:
            fa = bm.faces.new([vs[i] for i in f])
        except ValueError:
            continue
        if couche:
            for lp, i in zip(fa.loops, f):
                lp[couche].uv = uv[i]
    if fusion:
        bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
    bm.to_mesh(me)
    bm.free()
    return me


def forme_sphere(r, ws=40, hs=20, p0=0.0, pl=TAU, t0=0.0, tl=math.pi, ech=(1, 1, 1)):
    V, F = [], []
    for iy in range(hs + 1):
        th = t0 + tl * iy / hs
        for ix in range(ws + 1):
            ph = p0 + pl * ix / ws
            V.append((-r * math.cos(ph) * math.sin(th) * ech[0], r * math.cos(th) * ech[1], r * math.sin(ph) * math.sin(th) * ech[2]))
    for iy in range(hs):
        for ix in range(ws):
            a = iy * (ws + 1) + ix
            b = a + ws + 1
            F.append((a, a + 1, b + 1, b))
    return V, F


def forme_cylindre(rt, rb, h, n=40, ouvert=False, t0=0.0, tl=TAU, ech=(1, 1, 1)):
    V, F = [], []
    for y, r in ((h / 2, rt), (-h / 2, rb)):
        for i in range(n + 1):
            t = t0 + tl * i / n
            V.append((r * math.sin(t) * ech[0], y * ech[1], r * math.cos(t) * ech[2]))
    for i in range(n):
        F.append((i, i + 1, i + n + 2, i + n + 1))
    if not ouvert and tl >= TAU - 1e-6:
        ct = len(V); V.append((0, h / 2 * ech[1], 0))
        cb = len(V); V.append((0, -h / 2 * ech[1], 0))
        for i in range(n):
            F.append((ct, i + 1, i))
            F.append((cb, n + 1 + i, n + 1 + i + 1))
    return V, F


def forme_tore(R, r, nr=14, nt=56, arc=TAU):
    V, F = [], []
    for j in range(nr + 1):
        v = TAU * j / nr
        for i in range(nt + 1):
            u = arc * i / nt
            V.append(((R + r * math.cos(v)) * math.cos(u), (R + r * math.cos(v)) * math.sin(u), r * math.sin(v)))
    for j in range(nr):
        for i in range(nt):
            a = (nt + 1) * j + i
            b = (nt + 1) * (j + 1) + i
            F.append((a, b, b + 1, a + 1))
    return V, F


def forme_tour(profil, n=72, p0=0.0, pl=TAU, plis=None):
    """Un profil (rayon, hauteur) tourné autour de Y ; « plis » déforme le rayon (angle, hauteur) -> facteur."""
    V, F = [], []
    m = len(profil)
    for i in range(n + 1):
        ph = p0 + pl * i / n
        for r, y in profil:
            rr = r * (1 + plis(ph, y)) if plis else r
            V.append((rr * math.sin(ph), y, rr * math.cos(ph)))
    for i in range(n):
        for j in range(m - 1):
            a = i * m + j
            b = (i + 1) * m + j
            F.append((a, b, b + 1, a + 1))
    return V, F


def densifier(pr, k=5):
    """Plus de points sur un profil (courbe de Catmull-Rom), pour que les plis aient de la place."""
    out = []
    Q = [pr[0]] + list(pr) + [pr[-1]]
    for i in range(1, len(Q) - 2):
        p0, p1, p2, p3 = Q[i - 1], Q[i], Q[i + 1], Q[i + 2]
        for s in range(k):
            t = s / k
            out.append(tuple(0.5 * (2 * p1[j] + (-p0[j] + p2[j]) * t + (2 * p0[j] - 5 * p1[j] + 4 * p2[j] - p3[j]) * t * t + (-p0[j] + 3 * p1[j] - 3 * p2[j] + p3[j]) * t ** 3) for j in (0, 1)))
    out.append(tuple(pr[-1]))
    return out


def plis_tissu(ampl, haut, bas, graine=0.0):
    def f(ph, y):
        a = ampl * _lisse((haut - y) / max(1e-6, haut - bas)) ** 1.2
        return a * (0.55 * math.sin(7 * ph + 0.4 + graine) + 0.3 * math.sin(13 * ph + 2.1 + graine) + 0.15 * math.sin(23 * ph + 1.0))
    return f


def forme_disque(r, n=32):
    V = [(0, 0, 0)] + [(r * math.cos(TAU * i / n), r * math.sin(TAU * i / n), 0) for i in range(n)]
    F = [(0, 1 + i, 1 + (i + 1) % n) for i in range(n)]
    return V, F


def forme_boite(sx, sy, sz):
    x, y, z = sx / 2, sy / 2, sz / 2
    V = [(-x, -y, -z), (x, -y, -z), (x, y, -z), (-x, y, -z), (-x, -y, z), (x, -y, z), (x, y, z), (-x, y, z)]
    F = [(0, 3, 2, 1), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)]
    return V, F


def forme_extrusion(points, ep):
    n = len(points)
    V = [(x, y, -ep / 2) for x, y in points] + [(x, y, ep / 2) for x, y in points]
    F = [tuple(range(n - 1, -1, -1)), tuple(range(n, 2 * n))]
    for i in range(n):
        j = (i + 1) % n
        F.append((i, j, n + j, n + i))
    return V, F


def objet(nom, forme, matiere, parent, p=(0, 0, 0), r=(0, 0, 0), q=None, sub=2, biseau=0.0, epais=0.0, lisse=True, fusion=True):
    V, F = forme[0], forme[1]
    me = _maillage(nom, V, F, fusion, forme[2] if len(forme) > 2 else None)
    ob = bpy.data.objects.new(nom, me)
    COLL.objects.link(ob)
    ob.parent = parent
    ob.location = p
    if q is not None:
        ob.rotation_mode = "QUATERNION"
        ob.rotation_quaternion = q
    else:
        ob.rotation_mode = "ZYX"  # (le même ordre que les rotations de three.js)
        ob.rotation_euler = r
    me.materials.append(matiere)
    for poly in me.polygons:
        poly.use_smooth = lisse
    if epais:
        s = ob.modifiers.new("epaisseur", "SOLIDIFY")
        s.thickness = epais
        s.offset = 0
    if biseau:
        b = ob.modifiers.new("biseau", "BEVEL")
        b.width = biseau
        b.segments = 3
        b.limit_method = "ANGLE"
    if sub:
        s = ob.modifiers.new("lisse", "SUBSURF")
        s.levels = 1
        s.render_levels = sub
    return ob


def vide(nom, parent, p=(0, 0, 0), r=(0, 0, 0)):
    e = bpy.data.objects.new(nom, None)
    COLL.objects.link(e)
    e.parent = parent
    e.location = p
    e.rotation_mode = "ZYX"
    e.rotation_euler = r
    return e


def sphere(par, c, m, p, rad, ech=(1, 1, 1), r=(0, 0, 0), sub=1, q=None):
    return objet("sphere", forme_sphere(rad, 32, 16, ech=ech), mat(c, m), par, p, r, q=q, sub=sub)


def cylindre(par, c, m, p, rt, rb, h, r=(0, 0, 0), biseau=0.012):
    return objet("cylindre", forme_cylindre(rt, rb, h), mat(c, m), par, p, r, sub=0, biseau=biseau)


def anneau(par, c, m, p, R, e, r=(0, 0, 0), arc=TAU, ech=(1, 1, 1)):
    V, F = forme_tore(R, e, arc=arc)
    V = [(x * ech[0], y * ech[1], z * ech[2]) for x, y, z in V]
    return objet("anneau", (V, F), mat(c, m), par, p, r, sub=1)


def boite(par, c, m, p, s, r=(0, 0, 0), biseau=0.006):
    return objet("boite", forme_boite(*s), mat(c, m), par, p, r, sub=0, biseau=biseau)


def courbe(nom, pts, ep, matiere, parent, ferme=False):
    cu = bpy.data.curves.new(nom, "CURVE")
    cu.dimensions = "3D"
    cu.bevel_depth = ep
    cu.bevel_resolution = 3
    cu.use_fill_caps = True
    sp = cu.splines.new("NURBS")
    sp.points.add(len(pts) - 1)
    for i, v in enumerate(pts):
        sp.points[i].co = (v[0], v[1], v[2], 1.0)
    sp.order_u = 4
    sp.use_endpoint_u = not ferme
    sp.use_cyclic_u = ferme
    ob = bpy.data.objects.new(nom, cu)
    COLL.objects.link(ob)
    ob.parent = parent
    cu.materials.append(matiere)
    return ob


def courbes(nom, brins, matiere, parent, p=(0, 0, 0), res=6):
    """Plusieurs tubes effilés dans un seul objet : brins = [(points, rayons), ...]."""
    cu = bpy.data.curves.new(nom, "CURVE")
    cu.dimensions = "3D"
    cu.bevel_depth = 0.01
    cu.bevel_resolution = 3
    cu.use_fill_caps = True
    cu.resolution_u = res
    for pts, rayons in brins:
        sp = cu.splines.new("NURBS")
        sp.points.add(len(pts) - 1)
        for i, (v, r) in enumerate(zip(pts, rayons)):
            sp.points[i].co = (v[0], v[1], v[2], 1.0)
            sp.points[i].radius = max(0.02, r / 0.01)
        sp.order_u = min(4, len(pts))
        sp.use_endpoint_u = True
        sp.use_smooth = True
    ob = bpy.data.objects.new(nom, cu)
    COLL.objects.link(ob)
    ob.parent = parent
    ob.location = p
    cu.materials.append(matiere)
    return ob


def couture(parent, pts, couleur, axe=(0.0, 0.0), pas=0.026, long_=0.015, ep=0.0045):
    """De petits points de couture le long d'une ligne (un seul objet) ; « axe » : le centre (x, z) pour savoir où est l'extérieur."""
    seg = [(Vector(pts[i]), Vector(pts[i + 1])) for i in range(len(pts) - 1)]
    total = sum((b - a).length for a, b in seg)
    V, F = [], []
    for k in range(int(total / pas)):
        s = pas * (k + 0.5)
        acc = 0.0
        for a, b in seg:
            l = (b - a).length
            if l > 0 and acc + l >= s:
                p = a.lerp(b, (s - acc) / l)
                T = (b - a).normalized()
                break
            acc += l
        else:
            continue
        Nn = Vector((p.x - axe[0], 0.0, p.z - axe[1]))
        Nn = Nn.normalized() if Nn.length > 1e-6 else Vector((0, 0, 1))
        B = T.cross(Nn)
        if B.length < 1e-6:
            continue
        B.normalize()
        Nn = B.cross(T).normalized()
        base = len(V)
        for i in (-1, 1):
            for j in (-1, 1):
                for kk in (-1, 1):
                    V.append(tuple(p + T * i * long_ / 2 + B * j * ep / 2 + Nn * kk * ep / 2))
        for f in ((0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)):
            F.append(tuple(base + x for x in f))
    if F:
        objet("couture", (V, F), mat(couleur, "lin"), parent, sub=0, lisse=False)


def galon(parent, pts, c, ep=0.022, ferme=True):
    courbe("galon", pts, ep, mat(c, "laiton"), parent, ferme)
    # de petites perles le long : un galon tressé
    longueur = sum((Vector(pts[i + 1]) - Vector(pts[i])).length for i in range(len(pts) - 1))
    n = max(4, int(longueur / 0.05))
    for k in range(n):
        t = k / n * (len(pts) - 1)
        i = min(int(t), len(pts) - 2)
        f = t - i
        v = Vector(pts[i]).lerp(Vector(pts[i + 1]), f)
        objet("perle", forme_sphere(ep * 1.25, 10, 6), mat(c, "laiton"), parent, tuple(v), sub=0)


def bouton(par, c, p, rad=0.028, q=None):
    """Un bouton de laiton bombé avec son cercle."""
    g = vide("bouton", par, p)
    if q is not None:
        g.rotation_mode = "QUATERNION"
        g.rotation_quaternion = q
    objet("bouton", forme_sphere(rad, 24, 12, ech=(1, 1, 0.55)), mat(c, "laiton"), g, (0, 0, 0), sub=1)
    objet("cercle", forme_tore(rad * 0.82, rad * 0.16, 8, 32), mat(c, "laiton"), g, (0, 0, rad * 0.32), sub=1)
    return g


def viser(direction, haut=(0, 1, 0)):
    """La rotation qui pointe l'axe +Z de l'objet vers « direction » (comme lookAt de three.js)."""
    return Vector(direction).normalized().to_track_quat("Z", "Y")


# ---------------------------------------------------------------- le chapeau
def tricorne_bord():
    N, M = 120, 8
    V, F = [], []
    f = lambda a: ((1 - math.cos(3 * a)) / 2) ** 1.1
    for i in range(N + 1):
        a = TAU * i / N
        for j in range(M + 1):
            t = j / M
            r = 0.36 + (0.74 - 0.14 * f(a) - 0.36) * t
            V.append((math.sin(a) * r, 0.02 + 0.27 * f(a) * t ** 1.25, math.cos(a) * r))
    for i in range(N):
        for j in range(M):
            a = i * (M + 1) + j
            b = a + M + 1
            F.append((a, a + 1, b + 1, b))
    bord = []
    for i in range(N):
        a = TAU * i / N
        r = 0.74 - 0.14 * f(a)
        bord.append((math.sin(a) * r, 0.02 + 0.27 * f(a), math.cos(a) * r))
    return (V, F), bord


def cocarde(parent, p, c1, c2, q=None):
    g = vide("cocarde", parent, p)
    if q is not None:
        g.rotation_mode = "QUATERNION"
        g.rotation_quaternion = q
    for k in range(10):
        a = TAU * k / 10
        sphere(g, c1, "soie", (math.cos(a) * 0.075, math.sin(a) * 0.075, 0), 0.045, (1, 1, 0.4))
    sphere(g, c2, "laiton", (0, 0, 0.02), 0.045, (1, 1, 0.5))
    return g


def plume(parent, couleur, racine, direction, longueur=0.78):
    """Une plume : une tige effilée et deux barbes découpées en touffes."""
    r0 = Vector(racine)
    d = Vector(direction).normalized()
    haut = Vector((0, 1, 0))
    c1 = r0 + d * longueur * 0.55 + haut * 0.14
    r1 = r0 + d * longueur - haut * 0.06

    def S(t):
        return r0 * (1 - t) ** 2 + c1 * 2 * (1 - t) * t + r1 * t * t

    n = 64
    rangs = []
    for i in range(n + 1):
        t = i / n
        p = S(t)
        T = (S(min(1.0, t + 0.01)) - S(max(0.0, t - 0.01))).normalized()
        cote = T.cross(haut).normalized()
        nrm = cote.cross(T).normalized()
        w = 0.125 * math.sin(math.pi * min(1.0, 0.08 + t * 1.0)) ** 0.6 * (1 - 0.3 * t)
        rangs.append((p, T, cote, nrm, w))
    V, F = [], []
    hasard = random.Random(5)
    for sens in (-1, 1):
        fentes = set()
        i = 3
        while i < n:
            fentes.add(i)
            i += hasard.randint(6, 13)
        for i in range(n):
            if i in fentes:
                continue  # une fente entre deux touffes de barbes
            for j in range(3):
                q = []
                for (p, T, cote, nrm, w) in (rangs[i], rangs[i + 1]):
                    for f in (j / 3, (j + 1) / 3):
                        q.append(p + cote * sens * (0.004 + w * f) + T * w * 0.85 * f - nrm * w * 0.32 * f * f)
                k = len(V)
                V += [tuple(q[0]), tuple(q[2]), tuple(q[3]), tuple(q[1])]
                F.append((k, k + 1, k + 2, k + 3))
    objet("plume", (V, F), mat(couleur, "plume"), parent, sub=1, epais=0.003)
    tige = [S(i / 12) for i in range(13)]
    courbes("tige", [(tige, [0.009 * (1 - 0.8 * i / 12) for i in range(13)])], mat(sombre(couleur, 0.85), "plume"), parent)


def chapeau(tete, P):
    c, l = P["chapeauCouleur"], P["lisere"]
    h = P["chapeau"]
    if h == "tricorne":
        cylindre(tete, c, "feutre", (0, 0.48, 0), 0.29, 0.37, 0.27)
        sphere(tete, c, "feutre", (0, 0.6, 0), 0.29, (1, 0.35, 1))
        anneau(tete, sombre(c, 0.6), "soie", (0, 0.39, 0), 0.37, 0.025, r=(math.pi / 2, 0, 0))
        forme, bord = tricorne_bord()
        b = objet("bord", forme, mat(c, "feutre"), tete, (0, 0.33, 0), (-0.12, 0, 0), sub=1, epais=0.025)
        galon(b, bord, l)
        cocarde(b, (0.45, 0.2, 0.32), P.get("cocarde") or sombre(c, 0.5), l, q=viser((1.05, 0.1, 0.88)))
        if P.get("plume"):
            plume(tete, P["plume"], (0.25, 0.5, -0.02), (0.82, 0.52, -0.3), 0.9)
    elif h == "bicorne":
        bic = vide("bicorne", tete, (0, 0.08, 0))
        bic.scale = (0.86, 0.86, 0.86)
        pts = [(math.cos(a) * 0.82, math.sin(a) * 0.82) for a in [0.22 + (math.pi - 0.44) * i / 40 for i in range(41)]]
        pts += [(math.cos(a) * 0.43, math.sin(a) * 0.43) for a in [math.pi - 0.5 - (math.pi - 1.0) * i / 30 for i in range(31)]]
        objet("bicorne", forme_extrusion(pts, 0.2), mat(c, "feutre"), bic, (0, 0.12, 0), sub=0, biseau=0.03)
        arc = [(math.cos(a) * 0.84, 0.12 + math.sin(a) * 0.84) for a in [0.24 + (math.pi - 0.48) * i / 40 for i in range(41)]]
        for z in (0.105, -0.105):
            galon(bic, [(x, y, z) for x, y in arc], l, 0.02, False)
        cocarde(bic, (0.36, 0.62, 0.13), P.get("cocarde") or "#e8e1d2", l)
    elif h == "bandana":
        m = mat_bandana(c, l)
        objet("bandana", forme_sphere(0.545, 48, 24, t0=0, tl=1.16), m, tete, sub=1, epais=0.012)
        anneau(tete, c, "lin", (0, 0.215, 0), 0.5, 0.035, r=(math.pi / 2 - 0.05, 0, 0))
        sphere(tete, c, "lin", (0.05, 0.2, -0.5), 0.085, (1.1, 0.9, 0.9))
        objet("pan", forme_cylindre(0.0, 0.075, 0.34, ech=(1, 1, 0.45)), m, tete, (0.12, -0.02, -0.58), (-0.4, 0, 0.35), sub=1)
        objet("pan", forme_cylindre(0.0, 0.065, 0.28, ech=(1, 1, 0.45)), m, tete, (-0.03, 0.01, -0.6), (-0.5, 0, -0.25), sub=1)
    elif h == "hautdeforme":
        g = vide("haut", tete, r=(0, 0, -0.08))
        cylindre(g, c, "soie", (0, 0.47, 0), 0.6, 0.62, 0.045, biseau=0.015)
        cylindre(g, c, "soie", (0.03, 0.77, 0), 0.34, 0.36, 0.56)
        cylindre(g, sombre(l, 0.9), "soie", (0.012, 0.55, 0), 0.368, 0.368, 0.1)
        boite(g, l, "laiton", (0.02, 0.55, 0.36), (0.13, 0.11, 0.03))
    elif h == "capuche":
        # une seule toile avec une ouverture pour le visage, et un ourlet roulé tout autour
        cap = vide("capuche", tete, (0, 0.05, -0.08))
        R = 0.64
        V, F = forme_sphere(R, 72, 36, t0=0, tl=2.25)
        tc, dt, dh = 1.55, 0.75, 1.0

        def dans_trou(f):
            v = Vector([sum(V[i][j] for i in f) / len(f) for j in range(3)]).normalized()
            th = math.acos(max(-1.0, min(1.0, v.y)))
            hh = math.atan2(v.x, v.z)
            return (hh / dh) ** 2 + ((th - tc) / dt) ** 2 < 1

        objet("capuche", (V, [f for f in F if not dans_trou(f)]), mat(c, "tissu"), cap, sub=1, epais=0.03)
        amax = math.acos((tc - 2.25) / dt)
        bord = []
        for i in range(41):
            al = -amax + 2 * amax * i / 40
            th, hh = tc - dt * math.cos(al), dh * math.sin(al)
            bord.append(Vector((math.sin(th) * math.sin(hh), math.cos(th), math.sin(th) * math.cos(hh))) * (R + 0.004))
        courbes("ourlet-capuche", [(bord, [0.034] * len(bord))], mat(sombre(c, 0.92), "tissu"), cap, res=4)
        objet("pointe", forme_cylindre(0.0, 0.17, 0.4), mat(c, "tissu"), cap, (0, 0.32, -0.55), (-1.2, 0, 0), sub=1)
        for sx in (-1, 1):
            cylindre(cap, l, "lin", (sx * 0.24, -0.55, 0.42), 0.012, 0.012, 0.36, r=(0.15, 0, sx * 0.05), biseau=0.003)
            cylindre(cap, "#cfc4b0", "laiton", (sx * 0.245, -0.75, 0.45), 0.022, 0.018, 0.06, biseau=0.004)




# ---------------------------------------------------------------- la scène : studio, lumière, caméra, rendu
def scene_neuve():
    global COLL
    for o in list(bpy.data.objects):
        bpy.data.objects.remove(o, do_unlink=True)
    for m in list(bpy.data.meshes):
        bpy.data.meshes.remove(m)
    for c in list(bpy.data.curves):
        bpy.data.curves.remove(c)
    for m in list(bpy.data.materials):
        bpy.data.materials.remove(m)
    MATS.clear()
    sc = bpy.context.scene
    COLL = sc.collection
    sc.render.engine = "CYCLES"
    try:
        pr = bpy.context.preferences.addons["cycles"].preferences
        for t in ("OPTIX", "CUDA"):
            try:
                pr.compute_device_type = t
                pr.get_devices()
                ok = False
                for d in pr.devices:
                    d.use = d.type == t
                    ok = ok or d.use
                if ok:
                    break
            except Exception:
                pass
        sc.cycles.device = "GPU"
    except Exception:
        pass
    sc.cycles.samples = 320
    sc.cycles.use_adaptive_sampling = True
    sc.cycles.adaptive_threshold = 0.015
    sc.cycles.use_denoising = True
    sc.cycles.max_bounces = 10
    sc.render.film_transparent = True
    for vt in ("AgX", "Filmic"):
        try:
            sc.view_settings.view_transform = vt
            break
        except Exception:
            pass
    try:
        sc.view_settings.look = "AgX - Medium High Contrast" if sc.view_settings.view_transform == "AgX" else "Medium High Contrast"
    except Exception:
        pass
    w = bpy.data.worlds.new("monde")
    w.use_nodes = True
    nt = w.node_tree
    bg = nt.nodes["Background"]
    hdri = None
    try:
        dossier = bpy.utils.system_resource("DATAFILES", path="studiolights/world")
        for nom in ("interior.exr", "studio.exr", "courtyard.exr", "city.exr"):
            if dossier and os.path.exists(os.path.join(dossier, nom)):
                hdri = os.path.join(dossier, nom)
                break
    except Exception:
        hdri = None
    if hdri:
        env = nt.nodes.new("ShaderNodeTexEnvironment")
        env.image = bpy.data.images.load(hdri, check_existing=True)
        te = nt.nodes.new("ShaderNodeVectorMath"); te.operation = "MULTIPLY"
        nt.links.new(env.outputs["Color"], te.inputs[0])
        te.inputs[1].default_value = (0.78, 0.68, 1.0)
        nt.links.new(te.outputs["Vector"], bg.inputs["Color"])
        bg.inputs["Strength"].default_value = 0.38
    else:
        bg.inputs["Color"].default_value = (0.05, 0.035, 0.09, 1)
        bg.inputs["Strength"].default_value = 0.8
    sc.world = w
    return sc


def lampe(nom, p, cible, energie, taille, couleur):
    li = bpy.data.lights.new(nom, "AREA")
    li.energy = energie
    li.size = taille
    li.color = couleur
    ob = bpy.data.objects.new(nom, li)
    COLL.objects.link(ob)
    ob.location = p
    ob.rotation_mode = "QUATERNION"
    ob.rotation_quaternion = (Vector(cible) - Vector(p)).to_track_quat("-Z", "Y")
    return ob


def studio(cible=(0, 0, 1.1), sol_z=0.0):
    lampe("cle", (-2.6, -4.2, 4.6), cible, 850, 2.4, (1.0, 0.93, 0.84))
    lampe("debouche", (3.4, -3.6, 2.0), cible, 170, 3.0, (0.78, 0.85, 1.0))
    lampe("contre", (2.6, 3.4, 3.4), cible, 700, 1.6, (1.0, 0.62, 0.86))
    lampe("dessus", (0, 0, 6.0), cible, 110, 4.0, (1, 1, 1))
    sol = bpy.data.objects.new("sol", _maillage("sol", [(-6, -6, 0), (6, -6, 0), (6, 6, 0), (-6, 6, 0)], [(0, 1, 2, 3)]))
    COLL.objects.link(sol)
    sol.location.z = sol_z
    sol.is_shadow_catcher = True


def camera(distance, cible_z, largeur, hauteur, fov=26.0, flou=True):
    sc = bpy.context.scene
    cd = bpy.data.cameras.new("cam")
    cd.sensor_fit = "VERTICAL"
    cd.sensor_height = 24
    cd.lens = 12 / math.tan(math.radians(fov / 2))
    ob = bpy.data.objects.new("cam", cd)
    COLL.objects.link(ob)
    ob.location = (0, -distance, cible_z + 0.9)
    ob.rotation_mode = "QUATERNION"
    ob.rotation_quaternion = (Vector((0, 0, cible_z)) - ob.location).to_track_quat("-Z", "Y")
    if flou:
        cd.dof.use_dof = True
        cd.dof.focus_distance = (Vector((0, 0, cible_z + 0.45)) - ob.location).length
        cd.dof.aperture_fstop = 5.6
    sc.camera = ob
    sc.render.resolution_x = largeur
    sc.render.resolution_y = hauteur
    sc.render.resolution_percentage = 100


def socle():
    """Un socle en planches de pont clouées, cerclé de laiton, avec une corde tout autour."""
    R = 0.95
    objet("socle", forme_cylindre(0.97, 1.0, 0.13, 96), mat("#4a3020", "bois"), None, (0, 0, -0.125), (math.pi / 2, 0, 0), sub=0, biseau=0.015)
    n, jeu = 7, 0.01
    larg = 2 * R / n
    for i in range(n):
        x0, x1 = -R + i * larg + jeu / 2, -R + (i + 1) * larg - jeu / 2
        xs = [x0 + (x1 - x0) * k / 10 for k in range(11)]
        haut = [(x, math.sqrt(max(0.0, R * R - x * x))) for x in xs]
        poly = haut + [(x, -y) for x, y in reversed(haut)]
        teinte = ("#8a5a36", "#7b4f2f", "#94633d", "#80542f")[i % 4]
        objet("planche", forme_extrusion(poly, 0.06), mat(teinte, "planche"), None, (0, 0, -0.03), sub=0, biseau=0.008)
        xc = (x0 + x1) / 2
        yb = math.sqrt(max(0.0, R * R - xc * xc)) - 0.075
        for y in (yb, -yb):
            for dx in (-0.045, 0.045):
                objet("clou", forme_sphere(0.012, 12, 6, t0=0, tl=math.pi / 2), mat("#3c3a3a", "fer"), None, (xc + dx, y, 0.0), (math.pi / 2, 0, 0), sub=0)
    anneau(None, "#d9a441", "laiton", (0, 0, -0.06), 0.975, 0.022)
    brins = []
    for k in range(3):
        pts = []
        for i in range(721):
            u = TAU * i / 720
            v = u * 46 + k * TAU / 3
            rad = Vector((math.cos(u), math.sin(u), 0))
            pts.append(rad * (1.012 + 0.017 * math.cos(v)) + Vector((0, 0, -0.13 + 0.017 * math.sin(v))))
        brins.append((pts, [0.016] * len(pts)))
    courbes("corde", brins, mat("#c9b487", "lin"), None, res=2)




# ================================================================ v3 : les formes « jeu vidéo »
def _se(u, a, b, n):
    """Un point d'un super-ellipse (angle u : 0 = devant)."""
    s, c = math.sin(u), math.cos(u)
    return a * math.copysign(abs(s) ** (2.0 / n), s), b * math.copysign(abs(c) ** (2.0 / n), c)


def interp_anneau(anneaux, y):
    A = sorted(anneaux, key=lambda r: r[0])
    if y <= A[0][0]:
        return A[0]
    if y >= A[-1][0]:
        return A[-1]
    for r0, r1 in zip(A, A[1:]):
        if r0[0] <= y <= r1[0]:
            t = (y - r0[0]) / max(1e-9, r1[0] - r0[0])
            return tuple(r0[k] + (r1[k] - r0[k]) * t for k in range(len(r0)))
    return A[-1]


def point_anneau(an, u, decal=0.0, plis=None):
    y, a, b, e, cx, cz = an[:6]
    x, z = _se(u, a + decal, b + decal, e)
    k = 1 + plis(u, y) if plis else 1.0
    return Vector((cx + x * k, y, cz + z * k))


def forme_anneaux(anneaux, n=48, plis=None, ouvert=False, ferme_haut=False, ferme_bas=False):
    """Des anneaux en super-ellipse empilés sur Y : (y, a, b, exposant, cx, cz[, ouverture devant])."""
    V, F, UV = [], [], []
    m = len(anneaux)
    for i in range(n + 1):
        for j, an in enumerate(anneaux):
            y, a, b, e, cx, cz = an[:6]
            u = (an[6] / 2 + (TAU - an[6]) * i / n) if ouvert else TAU * i / n
            x, z = _se(u, a, b, e)
            k = 1 + plis(u, y) if plis else 1.0
            V.append((cx + x * k, y, cz + z * k))
            UV.append((i / n, j / max(1, m - 1)))
    for i in range(n):
        for j in range(m - 1):
            a_ = i * m + j
            b_ = (i + 1) * m + j
            F.append((a_, b_, b_ + 1, a_ + 1))
    if not ouvert:
        for j, drapeau in ((0, ferme_bas), (m - 1, ferme_haut)):
            if drapeau:
                y, a, b, e, cx, cz = anneaux[j][:6]
                c = len(V)
                V.append((cx, y, cz))
                UV.append((0.5, j / max(1, m - 1)))
                for i in range(n):
                    F.append((i * m + j, (i + 1) * m + j, c) if j == 0 else ((i + 1) * m + j, i * m + j, c))
    return V, F, UV


def lisser3(pts, rayons, k=4):
    P = [Vector(p) for p in pts]
    Q = [P[0]] + P + [P[-1]]
    out, ro = [], []
    for i in range(1, len(Q) - 2):
        p0, p1, p2, p3 = Q[i - 1], Q[i], Q[i + 1], Q[i + 2]
        r1, r2 = rayons[i - 1], rayons[i]
        for s in range(k):
            t = s / k
            out.append(0.5 * (2 * p1 + (p2 - p0) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (3 * p1 - p0 - 3 * p2 + p3) * t ** 3))
            ro.append(tuple(r1[j] + (r2[j] - r1[j]) * t for j in range(len(r1))))
    out.append(P[-1])
    ro.append(tuple(rayons[-1]))
    return out, ro


def forme_loft(chemin, rayons, n=24, expo=2.2, ref=(0, 0, 1), plis=None, fermer=(True, True)):
    """Un tube le long d'un chemin ; rayons = [(a sur le côté, b vers « ref »)]."""
    pts = [Vector(p) for p in chemin]
    m = len(pts)
    R = Vector(ref)
    cadres = []
    for j in range(m):
        T = (pts[min(m - 1, j + 1)] - pts[max(0, j - 1)]).normalized()
        cote = T.cross(R)
        if cote.length < 1e-6:
            cote = T.orthogonal()
        cote.normalize()
        cadres.append((cote, cote.cross(T).normalized()))
    V, F, UV = [], [], []
    for i in range(n + 1):
        u = TAU * i / n
        for j in range(m):
            a, b = rayons[j][0], rayons[j][1]
            x, z = _se(u, a, b, expo)
            k = 1 + plis(u, j / (m - 1)) if plis else 1.0
            c, av = cadres[j]
            V.append(tuple(pts[j] + c * (x * k) + av * (z * k)))
            UV.append((i / n, j / (m - 1)))
    for i in range(n):
        for j in range(m - 1):
            a_ = i * m + j
            b_ = (i + 1) * m + j
            F.append((a_, b_, b_ + 1, a_ + 1))
    for j, drapeau in ((0, fermer[0]), (m - 1, fermer[1])):
        if drapeau:
            c = len(V)
            V.append(tuple(pts[j]))
            UV.append((0.5, j / (m - 1)))
            for i in range(n):
                F.append((i * m + j, (i + 1) * m + j, c) if j == 0 else ((i + 1) * m + j, i * m + j, c))
    return V, F, UV


def boite_orientee(parent, c, m, centre, axes, tailles, biseau=0.006, sub=1):
    ctr = Vector(centre)
    V = []
    for i in (-1, 1):
        for j in (-1, 1):
            for k in (-1, 1):
                V.append(tuple(ctr + axes[0] * (i * tailles[0] / 2) + axes[1] * (j * tailles[1] / 2) + axes[2] * (k * tailles[2] / 2)))
    F = [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)]
    return objet("boite", (V, F), mat(c, m), parent, sub=sub, biseau=biseau)


def anneau_axe(par, c, m, p, R, e, axe):
    """Un anneau dont le trou regarde dans la direction « axe »."""
    return objet("anneau", forme_tore(R, e, 10, 40), mat(c, m), par, tuple(p), q=viser(axe), sub=1)


def _dir(th, ph):
    return Vector((math.sin(th) * math.sin(ph), math.cos(th), math.sin(th) * math.cos(ph)))


# ================================================================ v3 : la tête
O_TETE = Vector((0.0, 0.02, -0.01))
LIGNE = lambda a: 0.98 + (2.12 - 0.98) * _lisse((a - 0.55) / 2.1)


def forme_tete(P):
    vis, age = P["visage"], P["age"]
    rx, ry, rz = 0.132, 0.185, 0.158
    sq, nar, chin_k, jaw_k, cheek_k = dict(ovale=(0.25, 0.38, 0.8, 0.45, 1.0), carre=(0.9, 0.16, 1.1, 1.35, 1.0),
                                           long=(0.4, 0.34, 1.0, 0.6, 1.0), anguleux=(0.6, 0.5, 1.25, 1.0, 1.5))[vis]
    if vis == "long":
        rx, ry = 0.125, 0.2
    if vis == "carre":
        rx = 0.138
    if P["carrure"] in ("costaud", "ventru"):
        rx *= 1.04
    if age == "jeune":
        nar += 0.05
        jaw_k *= 0.75
    creux = 0.9 if age == "vieux" else (0.6 if P["carrure"] == "mince" else 0.3)
    arcade = 1.35 if P["expression"] == "feroce" else (1.15 if age == "vieux" else 1.0)
    B = []

    def bl(c, s, dv, w=1.0, miroir=True):
        if miroir:
            for sx in (-1, 1):
                B.append(((sx * c[0], c[1], c[2]), s, (sx * dv[0], dv[1], dv[2]), w))
        else:
            B.append((c, s, dv, w))

    bl((0, -0.172, 0.105), (0.05, 0.035, 0.05), (0, -0.01, 0.022), chin_k, False)      # le menton
    bl((0.112, -0.105, 0.0), (0.04, 0.05, 0.06), (0.012, -0.004, 0.0), jaw_k)          # les angles de la mâchoire
    bl((0.085, -0.005, 0.115), (0.035, 0.022, 0.03), (0.008, 0.002, 0.01), cheek_k)    # les pommettes
    bl((0.08, -0.07, 0.11), (0.035, 0.03, 0.04), (-0.004, 0, -0.008), creux)           # les joues creusées
    bl((0.048, 0.05, 0.142), (0.045, 0.016, 0.03), (0, 0.003, 0.013), arcade)          # les arcades
    bl((0.052, 0.013, 0.14), (0.03, 0.022, 0.03), (0, 0, -0.022), 1.0)                 # les orbites
    bl((0, 0.025, 0.15), (0.018, 0.03, 0.02), (0, 0, 0.008), 1.0, False)               # la racine du nez
    bl((0, -0.085, 0.14), (0.05, 0.035, 0.04), (0, 0, 0.012), 1.0, False)              # le museau
    bl((0.13, 0.065, 0.03), (0.035, 0.05, 0.05), (-0.01, 0, 0), 1.0)                   # les tempes
    bl((0, 0.07, -0.1), (0.12, 0.1, 0.08), (0, 0.012, -0.014), 1.0, False)             # le crâne
    bl((0, -0.106, 0.152), (0.032, 0.006, 0.02), (0, 0, -0.004), 1.0, False)           # le pli de la bouche
    bl((0, 0.115, 0.13), (0.08, 0.04, 0.04), (0, 0.004, 0.004), 1.0, False)            # le front
    V, F = forme_sphere(1.0, 72, 54)
    out = []
    for x, y, z in V:
        p = Vector((x * rx, y * ry, z * rz))
        t = _lisse((0.03 - p.y) / 0.2)
        if t > 0:
            u = math.atan2(p.x, p.z)
            n = 2 + 2.4 * sq * t
            f = 1.0 / (abs(math.sin(u)) ** n + abs(math.cos(u)) ** n) ** (1.0 / n)
            k = 1 + (f - 1) * 0.9
            p.x *= k * (1 - nar * t * t)
            p.z *= k * (1 - (0.28 * t if p.z < 0 else 0.05 * t))
        d = Vector((0, 0, 0))
        for c, s, dv, w in B:
            dx, dy, dz = (p.x - c[0]) / s[0], (p.y - c[1]) / s[1], (p.z - c[2]) / s[2]
            g = math.exp(-(dx * dx + dy * dy + dz * dz))
            if g > 1e-4:
                d += Vector(dv) * (w * g)
        out.append(tuple(p + d))
    return out, F


def calotte(T, garder, decal, nom, matiere, epais=0.0, sub=1, attribut=None, bosse=None):
    """Une « peau » posée sur la tête (cuir chevelu, bandana, bonnet, barbe de trois jours…)."""
    bm = T["bm"]
    idx, V, F, A = {}, [], [], []
    for f in bm.faces:
        if not garder(f.calc_center_median()):
            continue
        ids = []
        for v in f.verts:
            if v.index not in idx:
                p = v.co + v.normal * (decal + (bosse(v.co) if bosse else 0.0))
                idx[v.index] = len(V)
                V.append(tuple(p))
                if attribut:
                    A.append(attribut(v.co))
            ids.append(idx[v.index])
        F.append(tuple(ids))
    if not F:
        return None
    ob = objet(nom, (V, F), matiere, T["g"], sub=sub, epais=epais, fusion=False)
    if attribut:
        at = ob.data.attributes.new("masque", "FLOAT", "POINT")
        for i, a in enumerate(A):
            at.data[i].value = a
    return ob


def mat_ombre(c, force=0.85, echelle=900):
    """Une barbe de trois jours / un crâne rasé : des petits points là où le « masque » le dit."""
    k = f"ombre|{c}|{force}"
    if k in MATS:
        return MATS[k]
    m = bpy.data.materials.new(k)
    m.use_nodes = True
    nt = m.node_tree
    N, L = nt.nodes, nt.links
    b = N["Principled BSDF"]
    b.inputs["Base Color"].default_value = lin(c)
    _entree(b, ["Roughness"], 0.65)
    at = N.new("ShaderNodeAttribute"); at.attribute_name = "masque"
    co = N.new("ShaderNodeTexCoord")
    vo = N.new("ShaderNodeTexVoronoi"); vo.inputs["Scale"].default_value = echelle
    L.new(co.outputs["Object"], vo.inputs["Vector"])
    points = _carte(nt, vo.outputs["Distance"], 0.1, 0.45, 1.0, 0.25)
    m1 = N.new("ShaderNodeMath"); m1.operation = "MULTIPLY"
    L.new(at.outputs["Fac"], m1.inputs[0]); L.new(points, m1.inputs[1])
    m2 = N.new("ShaderNodeMath"); m2.operation = "MULTIPLY"
    L.new(m1.outputs[0], m2.inputs[0]); m2.inputs[1].default_value = force
    L.new(m2.outputs[0], b.inputs["Alpha"])
    MATS[k] = m
    return m


def mat_iris3(c, ri):
    k = f"iris3|{c}|{ri:.4f}"
    if k in MATS:
        return MATS[k]
    m = bpy.data.materials.new(k)
    m.use_nodes = True
    nt = m.node_tree
    N, L = nt.nodes, nt.links
    b = N["Principled BSDF"]
    _entree(b, ["Roughness"], 0.3)
    co = N.new("ShaderNodeTexCoord")
    sep = N.new("ShaderNodeSeparateXYZ")
    L.new(co.outputs["Object"], sep.inputs[0])

    def op(o, a, bb):
        n = N.new("ShaderNodeMath"); n.operation = o
        for i, v in enumerate((a, bb)):
            if isinstance(v, (int, float)):
                n.inputs[i].default_value = v
            else:
                L.new(v, n.inputs[i])
        return n.outputs[0]

    x = op("MULTIPLY", sep.outputs["X"], 1 / ri)
    z = op("MULTIPLY", sep.outputs["Z"], 1 / ri)
    cb = N.new("ShaderNodeCombineXYZ")
    L.new(x, cb.inputs["X"]); L.new(z, cb.inputs["Y"])
    ln = N.new("ShaderNodeVectorMath"); ln.operation = "LENGTH"
    L.new(cb.outputs[0], ln.inputs[0])
    rayon = ln.outputs["Value"]
    ang = op("ARCTAN2", z, x)
    cf = N.new("ShaderNodeCombineXYZ")
    L.new(op("MULTIPLY", ang, 4.0), cf.inputs["X"]); L.new(op("MULTIPLY", rayon, 2.5), cf.inputs["Y"])
    fibres = _rampe(nt, _bruit(nt, 2.6, 8, cf.outputs[0]), [(0.32, (0.55, 0.55, 0.55, 1)), (0.68, (1, 1, 1, 1))])
    anneaux = _rampe(nt, rayon, [(0.0, lin(sombre(c, 1.9))), (0.45, lin(sombre(c, 1.35))), (0.78, lin(c)), (0.92, lin(sombre(c, 0.45))), (1.0, lin(sombre(c, 0.2)))])
    mu = N.new("ShaderNodeVectorMath"); mu.operation = "MULTIPLY"
    L.new(anneaux, mu.inputs[0]); L.new(fibres, mu.inputs[1])
    sc = N.new("ShaderNodeVectorMath"); sc.operation = "SCALE"
    L.new(mu.outputs[0], sc.inputs[0]); sc.inputs["Scale"].default_value = 1.2
    L.new(sc.outputs["Vector"], b.inputs["Base Color"])
    MATS[k] = m
    return m


def mat_rayures(c1, c2, periode=0.055):
    """La marinière : des rayures horizontales."""
    k = f"rayures|{c1}|{c2}"
    if k in MATS:
        return MATS[k]
    m = mat(c1, "lin").copy()
    m.name = k
    nt = m.node_tree
    N, L = nt.nodes, nt.links
    b = N["Principled BSDF"]
    co = N.new("ShaderNodeTexCoord"); sp = N.new("ShaderNodeSeparateXYZ")
    L.new(co.outputs["Object"], sp.inputs[0])
    mo = N.new("ShaderNodeMath"); mo.operation = "PINGPONG"
    L.new(sp.outputs["Y"], mo.inputs[0]); mo.inputs[1].default_value = periode / 2
    rp = _rampe(nt, _carte(nt, mo.outputs[0], 0, periode / 2, 0, 1), [(0.0, lin(c1)), (1.0, lin(c2))])
    m_rp = rp.node
    m_rp.color_ramp.interpolation = "CONSTANT"
    m_rp.color_ramp.elements[1].position = 0.55
    ao = N.new("ShaderNodeAmbientOcclusion"); ao.only_local = True; ao.inputs["Distance"].default_value = 0.045
    sc = N.new("ShaderNodeVectorMath"); sc.operation = "SCALE"
    L.new(rp, sc.inputs[0]); L.new(_carte(nt, ao.outputs["AO"], 0, 1, 0.72, 1), sc.inputs["Scale"])
    L.new(sc.outputs["Vector"], b.inputs["Base Color"])
    MATS[k] = m
    return m


def mat_tatouage(peau, encre="#1f3553"):
    """La peau de l'avant-bras avec un tatouage inventé (des vagues, un anneau, une corde)."""
    k = f"tatouage|{peau}|{encre}"
    if k in MATS:
        return MATS[k]
    m = mat(peau, "peau").copy()
    m.name = k
    nt = m.node_tree
    N, L = nt.nodes, nt.links
    b = N["Principled BSDF"]
    base = None
    for l in list(nt.links):
        if l.to_node == b and l.to_socket.name == "Base Color":
            base = l.from_socket
    uvn = N.new("ShaderNodeUVMap"); uvn.uv_map = "UVMap"
    sp = N.new("ShaderNodeSeparateXYZ"); L.new(uvn.outputs["UV"], sp.inputs[0])
    u, v = sp.outputs["X"], sp.outputs["Y"]

    def op(o, a, bb=None):
        n = N.new("ShaderNodeMath"); n.operation = o
        for i, val in enumerate((a, bb)):
            if val is None:
                continue
            if isinstance(val, (int, float)):
                n.inputs[i].default_value = val
            else:
                L.new(val, n.inputs[i])
        return n.outputs[0]

    vague = op("SUBTRACT", v, op("ADD", 0.3, op("MULTIPLY", 0.05, op("SINE", op("MULTIPLY", u, TAU * 4)))))
    t1 = op("LESS_THAN", op("ABSOLUTE", vague), 0.02)
    t2 = op("LESS_THAN", op("ABSOLUTE", op("SUBTRACT", v, 0.48)), 0.012)
    corde = op("ABSOLUTE", op("SUBTRACT", op("FRACT", op("ADD", op("MULTIPLY", u, 6), op("MULTIPLY", v, 3))), 0.5))
    bande = op("MULTIPLY", op("GREATER_THAN", v, 0.56), op("LESS_THAN", v, 0.8))
    t3 = op("MULTIPLY", op("LESS_THAN", corde, 0.12), bande)
    encre_f = op("MINIMUM", op("ADD", op("ADD", t1, t2), t3), 1.0)
    L.new(_melanger(nt, op("MULTIPLY", encre_f, 0.85), base if base is not None else lin(peau), lin(encre)), b.inputs["Base Color"])
    MATS[k] = m
    return m


def creer_tete(P, parent, p, r=(0, 0, 0)):
    g = vide("tete", parent, p, r)
    V, F = forme_tete(P)
    bm = bmesh.new()
    vs = [bm.verts.new(v) for v in V]
    for f in F:
        try:
            bm.faces.new([vs[i] for i in f])
        except ValueError:
            pass
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-6)
    bmesh.ops.dissolve_degenerate(bm, dist=1e-7, edges=bm.edges)
    bm.normal_update()
    haut = max(bm.verts, key=lambda v: v.co.y)
    if haut.normal.y < 0:
        bmesh.ops.reverse_faces(bm, faces=bm.faces)
        bm.normal_update()
    bm.verts.index_update()
    bvh = BVHTree.FromBMesh(bm)
    me = bpy.data.meshes.new("tete")
    bm.to_mesh(me)
    ob = bpy.data.objects.new("tete", me)
    COLL.objects.link(ob)
    ob.parent = g
    me.materials.append(mat(P["peau"], "peau"))
    for poly in me.polygons:
        poly.use_smooth = True
    s = ob.modifiers.new("lisse", "SUBSURF")
    s.levels = 1
    s.render_levels = 2

    def rayon(o, d):
        d = Vector(d).normalized()
        loc, nrm, idx, dist = bvh.ray_cast(Vector(o), d)
        if loc is None:
            return Vector(o) + d * 0.15, d
        if nrm.dot(d) < 0:
            nrm = -nrm
        return loc, nrm

    def surf(th, ph, lift=0.0):
        loc, n = rayon(O_TETE, _dir(th, ph))
        return loc + n * lift

    def face(x, y, lift=0.0):
        loc, n = rayon((x, y, -0.03), (0, 0, 1))
        return loc + n * lift, n

    T = dict(g=g, bm=bm, bvh=bvh, surf=surf, face=face, rayon=rayon, P=P)
    for sx in (-1, 1):
        if sx < 0 and "cacheoeil" in P["marques"]:
            cache_oeil(T)
            continue
        oeil3(T, sx)
    sourcils3(T)
    nez3(T)
    bouche3(T)
    oreilles3(T)
    if P["age"] == "vieux":
        rides3(T)
    if "cicatrice" in P["marques"]:
        cicatrice3(T)
    return T


def oeil3(T, sx):
    P = T["P"]
    typ, expr = P["yeux"], P["expression"]
    hit, n = T["face"](sx * 0.052, 0.013)
    R = 0.026 * (1.07 if P["age"] == "jeune" else 1.0)
    o = vide("oeil", T["g"], (sx * 0.052, 0.013, hit.z - 0.012), (0, sx * 0.12, 0))
    sphere(o, "#f2ede6", "oeil", (0, 0, 0), R, sub=2)
    rg = vide("regard", o, (0, 0, 0), (0, -sx * 0.16, 0))
    ri = R * 1.006 * math.sin(0.55)
    objet("iris", forme_sphere(R * 1.006, 32, 10, t0=0, tl=0.55), mat_iris3(P["yeuxCouleur"], ri), rg, (0, 0, 0), (math.pi / 2, 0, 0), sub=1)
    objet("pupille", forme_sphere(R * 1.009, 24, 6, t0=0, tl=0.22), mat("#08060a", "pupille"), rg, (0, 0, 0), (math.pi / 2, 0, 0), sub=1)
    sphere(rg, "#ffffff", "verre", (0, 0, 0), R * 1.045, sub=2)
    up = {"amande": 1.22, "ronds": 1.0, "plisses": 1.45}[typ]
    lo = {"amande": 2.0, "ronds": 2.22, "plisses": 1.8}[typ]
    if expr == "feroce":
        up += 0.12
    if expr == "rieur":
        up += 0.08
        lo -= 0.18
    if P["age"] == "vieux":
        up += 0.08
    tilt = {"amande": 0.12, "ronds": 0.0, "plisses": 0.06}[typ] * sx
    pa = vide("paupieres", o, (0, 0, 0), (0, 0, tilt))
    Rl = R * 1.13
    pm = mat(P["peau"], "peau")
    objet("paupiere-haut", forme_sphere(Rl, 40, 14, p0=math.pi / 2 - 1.75, pl=3.5, t0=0, tl=up), pm, pa, sub=1, epais=0.003)
    objet("paupiere-bas", forme_sphere(Rl * 0.99, 40, 10, p0=math.pi / 2 - 1.6, pl=3.2, t0=lo, tl=math.pi - lo), pm, pa, sub=1, epais=0.003)
    if P["age"] == "vieux":
        objet("poche", forme_sphere(Rl * 1.06, 32, 8, p0=math.pi / 2 - 1.3, pl=2.6, t0=lo + 0.12, tl=0.45), pm, pa, sub=1, epais=0.003)
    cil = []
    for k in range(13):
        ph = math.pi / 2 - 1.25 + 2.5 * k / 12
        cil.append(Vector((-math.cos(ph) * math.sin(up), math.cos(up), math.sin(ph) * math.sin(up))) * (Rl + 0.0016))
    courbes("cils", [(cil, [0.0023] * len(cil))], mat("#1a1218", "cheveux"), pa)


def cache_oeil(T):
    P = T["P"]
    hit, n = T["face"](-0.052, 0.013)
    c = Vector((-0.052, 0.013, hit.z + 0.004))
    objet("cache-oeil", forme_sphere(0.036, 32, 16, ech=(1.0, 0.92, 0.3)), mat("#1a1418", "cuir"), T["g"], tuple(c), q=viser(n), sub=2)
    # la lanière : du cache vers le haut du front de l'autre côté, puis tout autour de la tête
    reperes = [(-0.33, 0.013), (0.0, 0.062), (0.55, 0.085), (1.57, 0.075), (3.14, 0.045), (-1.57, 0.03), (-0.9, 0.02)]
    R = sorted(reperes)
    ext = [(R[-1][0] - TAU, R[-1][1])] + R + [(R[0][0] + TAU, R[0][1])]

    def y_de(u):
        u = (u + math.pi) % TAU - math.pi
        for (u0, y0), (u1, y1) in zip(ext, ext[1:]):
            if u0 <= u <= u1:
                return y0 + (y1 - y0) * _lisse((u - u0) / max(1e-6, u1 - u0))
        return 0.04

    pts = []
    for k in range(48):
        u = TAU * k / 48
        y = y_de(u)
        loc, nn = T["rayon"](O_TETE, (math.sin(u), (y - O_TETE.y) / 0.15, math.cos(u)))
        pts.append(tuple(loc + nn * 0.0025))
    courbe("laniere", pts, 0.0028, mat("#1a1418", "cuir"), T["g"], ferme=True)


def sourcils3(T):
    P = T["P"]
    typ, expr = P["sourcils"], P["expression"]
    rad = {"fins": 0.0055, "epais": 0.0095, "broussailleux": 0.011}[typ]
    brins = []
    rnd = random.Random(3)
    for sx in (-1, 1):
        pts, rr = [], []
        for k in range(8):
            u = k / 7
            x = sx * (0.022 + 0.075 * u)
            arche = 0.008 * math.sin(math.pi * (0.2 + 0.8 * u))
            pente = {"feroce": -0.014 * (1 - u), "sourire": 0.004, "rieur": 0.006, "serieux": -0.004 * (1 - u)}[expr]
            y = 0.054 + arche + pente - 0.006 * u
            hit, nn = T["face"](x, y)
            pts.append(hit + nn * rad * 0.45)
            rr.append(rad * (1.0 - 0.5 * u) if typ != "fins" else rad * (1 - 0.3 * u))
        brins.append((pts, rr))
        if typ == "broussailleux":
            for k in range(16):
                u = rnd.uniform(0, 1)
                x = sx * (0.022 + 0.075 * u)
                y = 0.054 + 0.008 * math.sin(math.pi * (0.2 + 0.8 * u)) + rnd.uniform(-0.006, 0.008)
                hit, nn = T["face"](x, y)
                d = Vector((sx * rnd.uniform(0.2, 1.0), rnd.uniform(0.2, 0.9), 0.3)).normalized()
                p0 = hit + nn * 0.004
                brins.append(([p0, p0 + d * 0.007 + nn * 0.002, p0 + d * 0.014 + nn * 0.001], [0.0028, 0.002, 0.001]))
    courbes("sourcils", brins, mat(sombre(P["cheveux"], 0.85), "cheveux"), T["g"])


def nez3(T):
    P = T["P"]
    t = P["nez"]
    hit, n = T["face"](0, 0.028)
    z0 = hit.z - 0.006
    chemins = {
        "droit": [(0, 0.03, 0), (0, 0.0, 0.016), (0, -0.028, 0.032), (0, -0.048, 0.04), (0, -0.06, 0.032)],
        "gros": [(0, 0.03, 0), (0, 0.0, 0.017), (0, -0.028, 0.034), (0, -0.05, 0.043), (0, -0.063, 0.033)],
        "crochu": [(0, 0.03, 0), (0, 0.004, 0.025), (0, -0.026, 0.045), (0, -0.055, 0.043), (0, -0.067, 0.028)],
        "retrousse": [(0, 0.03, 0), (0, 0.002, 0.013), (0, -0.024, 0.026), (0, -0.04, 0.037), (0, -0.05, 0.031)],
        "casse": [(0, 0.03, 0), (0.004, 0.0, 0.017), (0.009, -0.027, 0.031), (0.004, -0.048, 0.039), (0.003, -0.06, 0.031)],
    }[t]
    k = 1.45 if t == "gros" else 1.0
    larg = [(0.0085, 0.008), (0.0095, 0.0095), (0.012 * k, 0.011), (0.016 * k, 0.013 * k), (0.011 * k, 0.007)]
    pts, ray = lisser3([(x, y, z0 + dz) for x, y, dz in chemins], larg, 4)
    cn = melange(P["peau"], "#d07070", 0.1)
    objet("nez", forme_loft(pts, ray, 20, 2.4, ref=(0, 0, 1)), mat(cn, "peau"), T["g"], sub=2)
    bx, by, bz = chemins[3]
    bz += z0
    for sx in (-1, 1):
        sphere(T["g"], cn, "peau", (bx + sx * 0.017 * k, by - 0.006, bz - 0.016), 0.011 * k, (1, 0.8, 1.1), sub=2)
        sphere(T["g"], "#3a1c1c", "peau", (bx + sx * 0.008 * k, by - 0.013, bz - 0.006), 0.0045, (1.3, 0.6, 1), sub=1)


def bouche3(T):
    P = T["P"]
    expr = P["expression"]
    coin = dict(sourire=0.008, serieux=0.0, feroce=-0.007, rieur=0.011)[expr]
    ouv = dict(sourire=0.0, serieux=0.0, feroce=0.008, rieur=0.015)[expr]
    W = 0.041 if expr == "rieur" else 0.037
    cy = -0.108
    hautes, basses, ru, rl, ys = [], [], [], [], []
    for k in range(11):
        u = -1 + 2 * k / 10
        x = u * W
        yu = cy + coin * u * u + (0.5 * ouv + 0.002) * (1 - u * u)
        yl = cy + coin * u * u - (ouv + 0.003) * (1 - u * u)
        pu, nu = T["face"](x, yu)
        pl, nl = T["face"](x, yl)
        hautes.append(pu + nu * 0.001)
        basses.append(pl + nl * 0.0022)
        ru.append(0.0018 + 0.0032 * (1 - u * u))
        rl.append(0.0018 + 0.0048 * (1 - u * u))
        ys.append((x, yu, yl, nu))
    lv = melange(P["peau"], "#a24a55", 0.4)
    courbes("levres", [(hautes, ru), (basses, rl)], mat(lv, "levre"), T["g"])
    if ouv > 0:
        V, F = [], []
        for k in range(11):
            x, yu, yl, nu = ys[k]
            V.append(tuple(hautes[k] - nu * 0.004))
            V.append(tuple(basses[k] - nu * 0.004))
        for k in range(10):
            F.append((2 * k, 2 * k + 1, 2 * k + 3, 2 * k + 2))
        objet("bouche", (V, F), mat("#2a0c10", "pupille"), T["g"], sub=1)
        h = min(0.009, ouv * 0.75)
        for k in range(-3, 4):
            x = k * 0.0072
            u = x / W
            yu = cy + coin * u * u + (0.5 * ouv + 0.002) * (1 - u * u)
            p, nn = T["face"](x, yu - h / 2 - 0.0012)
            or_ = "dent" in P["bijoux"] and k == 2
            objet("dent", forme_boite(0.0066, h, 0.004), mat("#d9a441" if or_ else "#f1eadb", "laiton" if or_ else "ongle"), T["g"], tuple(p - nn * 0.0028), q=viser(nn), sub=0, biseau=0.0012)


def oreilles3(T):
    P = T["P"]
    peau = P["peau"]
    for sx in (-1, 1):
        hit, n = T["rayon"]((0.0, 0.0, -0.012), (sx, 0, 0))
        e = vide("oreille", T["g"], tuple(hit + Vector((-sx * 0.004, 0, 0))), (0, -sx * 0.25, 0))
        sphere(e, peau, "peau", (sx * 0.008, 0.002, 0), 0.042, (0.38, 1.0, 0.68), sub=2)
        sphere(e, sombre(peau, 0.78), "peau", (sx * 0.0155, 0.0, 0.003), 0.025, (0.22, 0.75, 0.55))
        bord = [(0.012, 0.03), (0.0, 0.041), (-0.016, 0.036), (-0.025, 0.016), (-0.024, -0.008), (-0.014, -0.028), (-0.004, -0.036)]
        courbes("ourlet", [([Vector((sx * 0.016, y, z)) for z, y in bord], [0.0045] * len(bord))], mat(peau, "peau"), e)
        sphere(e, peau, "peau", (sx * 0.009, -0.036, 0.002), 0.011, (0.6, 1, 0.9))
        if "boucle" in P["bijoux"]:
            anneau(e, "#d9a441", "laiton", (sx * 0.011, -0.05, 0.003), 0.011, 0.0022, r=(0, math.pi / 2, 0))


def rides3(T):
    P = T["P"]
    pc = mat(sombre(P["peau"], 0.86), "peau")
    pp = mat(P["peau"], "peau")
    brins, plis = [], []
    for y in (0.085, 0.1, 0.115):
        pts = [T["face"](x, y + 0.004 * math.cos(x / 0.06 * 1.5))[0] for x in [-0.06 + 0.12 * k / 8 for k in range(9)]]
        brins.append((pts, [0.0017] * 9))
    for sx in (-1, 1):
        for dy in (-0.012, 0.0, 0.012):
            p0 = T["face"](sx * 0.088, 0.013 + dy * 0.6)[0]
            p1 = T["face"](sx * 0.104, 0.013 + dy * 1.6)[0]
            brins.append(([p0, p0.lerp(p1, 0.5), p1], [0.0014, 0.0013, 0.001]))
        pts = [T["face"](sx * (0.026 + 0.02 * t), -0.058 - 0.05 * t, 0.0012)[0] for t in [k / 6 for k in range(7)]]
        plis.append((pts, [0.0035 * (1 - 0.4 * abs(t - 0.4)) for t in [k / 6 for k in range(7)]]))
    courbes("rides", brins, pc, T["g"])
    courbes("plis", plis, pp, T["g"])


def cicatrice3(T):
    P = T["P"]
    pts = [T["face"](x, y, 0.0012)[0] for x, y in [(0.03, 0.078), (0.045, 0.055), (0.06, 0.03), (0.075, 0.0), (0.088, -0.03), (0.096, -0.05)]]
    brins = [(pts, [0.0026, 0.0033, 0.0035, 0.0034, 0.003, 0.0022])]
    for t in (0.25, 0.45, 0.65, 0.85):
        i = int(t * (len(pts) - 1))
        p = pts[i].lerp(pts[i + 1], t * (len(pts) - 1) - i)
        d = (pts[i + 1] - pts[i]).normalized()
        nn = (p - O_TETE).normalized()
        c = d.cross(nn).normalized()
        brins.append(([p - c * 0.006, p + nn * 0.0012, p + c * 0.006], [0.0011, 0.0013, 0.0011]))
    courbes("cicatrice", brins, mat(melange(P["peau"], "#e8a0a0", 0.45), "levre"), T["g"])


# ================================================================ v3 : cheveux et barbes
def masque_cuir(p, ligne=LIGNE):
    d = (Vector(p) - O_TETE).normalized()
    th = math.acos(max(-1.0, min(1.0, d.y)))
    a = abs(math.atan2(d.x, d.z))
    return _lisse((ligne(a) - th) / 0.07 + 0.5)


def masque_barbe(p):
    p = Vector(p)
    if p.z < -0.045:
        return 0.0
    m = _lisse((-0.045 - p.y) / 0.04 + 0.5) * _lisse((p.z + 0.035) / 0.05)
    mo = _lisse(1 - abs(p.x) / 0.05) * _lisse(1 - abs(p.y + 0.083) / 0.018) * _lisse((p.z - 0.1) / 0.03)
    m = max(m, mo)
    dl = (p.x / 0.045) ** 2 + ((p.y + 0.108) / 0.016) ** 2
    return m * _lisse((dl - 1.0) / 0.6)


COUPE = {}   # où s'arrête le bandana / le bonnet (pour que les cheveux n'en sortent pas)
MOUST = dict(xs=[0.004, 0.016, 0.03, 0.043, 0.05], ys=[-0.077, -0.081, -0.088, -0.097, -0.106], guidon=[(0.062, -0.094), (0.072, -0.077)], w=0.009)
CHEV = dict(nb=36, nb_boucles=44, w=0.0135, w2=0.0115, fins=2, vol=0.004, leve=0.0025)
BARBE = dict(n=17, masse=False, longue=-0.36, tressee=-0.27, bouc=-0.25, w=0.014, w2=0.012, fins=2, tresse=[(0, -0.25, 0.11), (0, -0.31, 0.12), (0, -0.37, 0.12), (0, -0.43, 0.11)])


def permis3(P):
    h = P["chapeau"]
    if h == "tricorne":
        return lambda v: v.y < 0.103 + 0.12 * v.z
    if h == "hautdeforme":
        return lambda v: v.y < 0.165
    if h == "largebord":
        return lambda v: v.y < 0.095
    if h in ("bandana", "bonnet"):
        c = COUPE[h]
        return lambda v: v.y < c(v) - 0.004
    return lambda v: True


def _poser3(brins, fins, pts, w, ok, n_fins=2, racine_fine=True, pointe=0.86, r_fin=0.0026):
    n_fins = min(n_fins, CHEV["fins"])
    k = 0
    while k < len(pts) and not ok(pts[k]):
        k += 1
    pts = pts[k:]
    if len(pts) < 3:
        return
    n = len(pts)
    rayons = []
    for i in range(n):
        t = i / (n - 1)
        f = (0.55 + 0.45 * _lisse(t / 0.18)) if (k == 0 and racine_fine) else 1.0
        f *= 1.0 - pointe * _lisse((t - 0.6) / 0.4)
        rayons.append(w * f)
    brins.append((pts, rayons))
    for s in range(n_fins):
        cote = -1 if s % 2 == 0 else 1
        q = []
        for i in range(n):
            t = i / (n - 1)
            Tg = (pts[min(n - 1, i + 1)] - pts[max(0, i - 1)]).normalized()
            Nn = (pts[i] - O_TETE).normalized()
            B = Tg.cross(Nn)
            B = B.normalized() if B.length > 1e-6 else Vector((1, 0, 0))
            q.append(pts[i] + B * cote * 0.45 * rayons[i] * (1 + 0.9 * t * t) + Nn * 0.72 * rayons[i])
        fins.append((q, [r_fin * (1 - 0.7 * (i / (n - 1)) ** 2) for i in range(n)]))


def tresse(brins, chemin, w, tours=7):
    """Une tresse à trois brins le long d'un chemin."""
    pts, _ = lisser3(chemin, [(0, 0)] * len(chemin), 10)
    n = len(pts)
    for k in range(3):
        q = []
        for i in range(n):
            t = i / (n - 1)
            Tg = (pts[min(n - 1, i + 1)] - pts[max(0, i - 1)]).normalized()
            c = Tg.cross(Vector((0, 0, 1)))
            c = c.normalized() if c.length > 1e-6 else Vector((1, 0, 0))
            nn = c.cross(Tg).normalized()
            a = TAU * tours * t + k * TAU / 3
            amp = w * (1 - 0.35 * t)
            q.append(pts[i] + c * (math.sin(a) * amp) + nn * (math.sin(2 * a) * amp * 0.45))
        brins.append((q, [w * 0.95 * (1 - 0.3 * i / (n - 1)) for i in range(n)]))
    return pts[-1]


def coiffure3(T, P):
    style, c = P["coiffure"], P["cheveux"]
    surf, g = T["surf"], T["g"]
    ok = permis3(P)
    rnd = random.Random(7)
    brins, fins, dreads = [], [], []
    fond = mat(sombre(c, 0.7), "cheveux")

    def poser(pts, w, nf=2, racine=True, pointe=0.86, okf=None):
        _poser3(brins, fins, pts, w, okf or ok, nf, racine, pointe)

    if style in ("court", "longs", "queue", "tresses", "boucles", "chignon", "dreads"):
        calotte(T, lambda p: masque_cuir(p) > 0.5 and ok(p), 0.0035, "cuir-chevelu", fond)
    if style in ("rase", "crete"):
        calotte(T, lambda p: masque_cuir(p) > 0.02 and ok(p), 0.0012, "crane-rase", mat_ombre(sombre(c, 0.8), 0.9), attribut=lambda p: masque_cuir(p))
    if style == "longs":
        objet("cheveux-dessous", forme_anneaux([(-0.34, 0.15, 0.1, 2.2, 0, -0.06, 2.6), (-0.15, 0.15, 0.15, 2.2, 0, -0.04, 2.4), (0.0, 0.14, 0.16, 2.2, 0, -0.02, 2.2)], 32, ouvert=True), mat(sombre(c, 0.86), "cheveux"), g, sub=1, epais=0.01)

    noeud = surf(1.85, math.pi, 0.012)
    attaches = {sx: surf(1.8, sx * 2.35, 0.01) for sx in (-1, 1)}
    if style in ("court", "longs", "queue", "tresses", "boucles"):
        nb = CHEV["nb_boucles"] if style == "boucles" else CHEV["nb"]
        for couche in (0, 1):
            for i in range(nb):
                ph0 = TAU * (i + 0.5 * couche) / nb + rnd.uniform(-0.04, 0.04)
                ph0 = (ph0 + math.pi) % TAU - math.pi
                a = abs(ph0)
                th_s = (0.1 if couche == 0 else 0.36) + rnd.uniform(0, 0.1)
                th_e = LIGNE(a) - (0.05 if couche else 0) + rnd.uniform(-0.03, 0.03)
                w = (CHEV["w"] if couche == 0 else CHEV["w2"]) * rnd.uniform(0.9, 1.1)
                if a < 0.85:
                    th_e = 1.03 + rnd.uniform(-0.03, 0.03) + (0.07 if style == "longs" else 0.0)
                    if style == "longs":
                        swirl = math.copysign(0.42, ph0) * (1 - a / 0.85) + math.copysign(0.05, ph0)
                    else:
                        swirl = 0.28 * (1 - a / 0.85) + 0.05
                    bout, pointe = -0.002, 0.6
                    w *= 1.1
                else:
                    swirl, bout, pointe = rnd.uniform(-0.05, 0.05), 0.012, 0.85
                volume = 0.012 if style == "boucles" else CHEV["vol"]
                n = 14
                cible = None
                if style == "queue" and a > 1.55:
                    cible = noeud
                if style == "tresses" and a > 1.55:
                    cible = attaches[1 if ph0 > 0 else -1]
                pts = []
                if cible is not None:
                    d0 = _dir(th_s, ph0)
                    d1 = (cible - O_TETE).normalized()
                    for k in range(n):
                        t = k / (n - 1)
                        loc, nn = T["rayon"](O_TETE, d0.slerp(d1, t))
                        pts.append(loc + nn * (0.0025 + volume * math.sin(math.pi * t)))
                    poser(pts, w, pointe=0.7)
                    continue
                th_fin = min(th_e, 1.85) if style == "longs" else th_e
                for k in range(n):
                    t = k / (n - 1)
                    th = th_s + (th_fin - th_s) * t
                    ph = ph0 + swirl * t * t
                    lift = CHEV["leve"] + volume * math.sin(math.pi * min(1.0, t * 1.15)) + bout * _lisse((t - 0.72) / 0.28)
                    pts.append(surf(th, ph, lift))
                if style == "longs" and th_e > 1.85:
                    p = pts[-1]
                    hx, hz = p.x, p.z
                    R = math.hypot(hx, hz)
                    y_bas = -0.38 + 0.12 * (1 - _lisse((a - 1.3) / 1.2))
                    for k in range(1, 7):
                        t = k / 6
                        RR = R * (1 + 0.16 * math.sin(math.pi * t * 0.8))
                        pts.append(Vector((hx / R * RR, p.y + (y_bas - p.y) * t, hz / R * RR - 0.03 * t)))
                    pts[-1] = pts[-1] + Vector((hx / R * 0.02, 0.015, hz / R * 0.02))
                if style == "boucles":
                    pts, _ = lisser3(pts, [(0, 0)] * len(pts), 3)
                    m = len(pts)
                    tours = rnd.uniform(2.0, 3.0)
                    q = []
                    for k in range(m):
                        t = k / (m - 1)
                        Tg = (pts[min(m - 1, k + 1)] - pts[max(0, k - 1)]).normalized()
                        Nn = (pts[k] - O_TETE).normalized()
                        Bv = Tg.cross(Nn).normalized()
                        an = TAU * tours * t + i
                        q.append(pts[k] + (Nn * math.cos(an) + Bv * math.sin(an)) * 0.011 * _lisse(t / 0.3))
                    pts = q
                    pointe = 0.5
                poser(pts, w, pointe=pointe)
    if style == "queue":
        anneau_axe(g, "#3a2418", "cuir", noeud + Vector((0, -0.006, -0.012)), 0.019, 0.005, Vector((0, -0.4, -1)))
        for k in range(11):
            a = TAU * k / 11
            dx, dz = math.cos(a) * 0.014, math.sin(a) * 0.01
            bc = 0.02 * math.sin(a * 2 + 0.5)
            ch = [noeud + Vector(v) for v in ((dx * 0.4, 0, -0.012 + dz * 0.4), (dx, -0.03, -0.05 + dz), (dx * 1.4, -0.11, -0.07 + dz),
                                              (dx * 1.3 + bc, -0.2, -0.055 + dz), (dx * 0.9 + bc * 1.5, -0.27, -0.025 + dz))]
            poser(ch, 0.014, 1, False, okf=lambda v: True)
    if style == "tresses":
        for sx in (-1, 1):
            A = attaches[sx]
            ch = [A, A + Vector((sx * 0.012, -0.05, -0.03)), A + Vector((sx * 0.02, -0.15, -0.045)), A + Vector((sx * 0.02, -0.27, -0.05)), A + Vector((sx * 0.018, -0.36, -0.045))]
            bout_t = tresse(brins, ch, 0.011)
            anneau_axe(g, "#3a2418", "cuir", bout_t, 0.012, 0.0045, Vector((0, 1, 0)))
            for k in range(5):
                a = TAU * k / 5
                poser([bout_t, bout_t + Vector((math.cos(a) * 0.006, -0.02, math.sin(a) * 0.006)), bout_t + Vector((math.cos(a) * 0.012, -0.045, math.sin(a) * 0.012))], 0.008, 0, False, 0.9, okf=lambda v: True)
    if style == "crete":
        for k in range(26):
            s = k / 25
            beta = -0.95 + 2.7 * s
            for xo in (-0.012, 0.0, 0.012):
                d = Vector((xo * 4, math.cos(beta), -math.sin(beta)))
                loc, nn = T["rayon"](O_TETE, d)
                haut = 0.055 + 0.045 * math.sin(math.pi * min(1.0, s * 1.1)) - (0.012 if xo else 0.0)
                dirp = (nn * 0.75 + Vector((0, 0.35, -0.45)) * 0.6).normalized()
                ch = [loc - nn * 0.002, loc + dirp * haut * 0.35 + nn * 0.004, loc + dirp * haut * 0.7, loc + dirp * haut]
                poser(ch, 0.012, 1, False, 0.95, okf=lambda v: True)
    if style == "chignon":
        B = surf(0.7, math.pi, 0.035)
        for couche in (0, 1):
            for i in range(32):
                ph0 = TAU * (i + 0.5 * couche) / 32
                ph0 = (ph0 + math.pi) % TAU - math.pi
                th0 = LIGNE(abs(ph0)) - 0.02 - (0.08 if couche else 0)
                d0 = _dir(th0, ph0)
                d1 = (B - O_TETE).normalized()
                pts = []
                for k in range(12):
                    t = k / 11
                    loc, nn = T["rayon"](O_TETE, d0.slerp(d1, t))
                    pts.append(loc + nn * (0.003 + 0.004 * math.sin(math.pi * t) + couche * 0.002))
                poser(pts[::-1], 0.012, 2, False, 0.4)
        sphere(g, sombre(c, 0.8), "cheveux", tuple(B), 0.04, sub=2)
        for k in range(8):
            q = Quaternion(Vector((rnd.uniform(-1, 1), rnd.uniform(-1, 1), rnd.uniform(-1, 1))).normalized(), rnd.uniform(0, math.pi))
            pts = [B + q @ Vector((math.cos(a) * 0.043, math.sin(a) * 0.043, 0.0)) for a in [TAU * j / 14 for j in range(12)]]
            poser(pts, 0.013, 1, False, 0.3, okf=lambda v: True)
        for sx in (-1, 1):
            p0 = B + Vector((sx * 0.06, 0.03, -0.01))
            courbes("pique", [([p0, B, B - (p0 - B) * 0.8], [0.003, 0.003, 0.0025])], mat("#6b4529", "bois"), g)
    if style == "dreads":
        n_d = 44
        for i in range(n_d):
            ph0 = (i * 2.39996) % TAU - math.pi
            a = abs(ph0)
            th0 = 0.15 + (LIGNE(a) - 0.3) * math.sqrt((i + 0.5) / n_d)
            if a < 0.9 and CHEV["fins"] == 0:
                continue   # figurine : pas de dreadlocks devant le visage
            p0 = surf(th0, ph0, 0.004)
            p1 = surf(min(th0 + 0.3, LIGNE(a) + 0.05), ph0 * (1 if a > 0.8 else 1.6), 0.016)
            R = math.hypot(p1.x, p1.z)
            hx, hz = p1.x / R, p1.z / R
            y_bas = -0.33 + 0.12 * (1 - _lisse((a - 1.0) / 1.6))
            if a < 0.8:
                y_bas = -0.12
            pts = [p0, p1] + [Vector((hx * R * (1 + 0.18 * t), p1.y + (y_bas - p1.y) * t, hz * R * (1 + 0.18 * t) - 0.03 * t)) for t in (0.33, 0.66, 1.0)]
            if not ok(p0):
                continue
            dreads.append((pts, [0.0105] * 4 + [0.009]))
            if i % 5 == 0:
                anneau_axe(g, "#d9a441" if i % 10 == 0 else "#7b4f2f", "laiton" if i % 10 == 0 else "bois", pts[3], 0.0125, 0.004, pts[4] - pts[2])
        courbes("dreadlocks", dreads, mat(c, "dread"), g, res=8)
    if brins:
        courbes("meches", brins, mat(c, "cheveux"), g)
    if fins:
        courbes("fines-meches", fins, mat(sombre(c, 1.12), "cheveux"), g, res=5)


def barbe3(T, P):
    style, c = P["barbe"], P["cheveux"]
    if style == "aucune":
        return
    g, surf = T["g"], T["surf"]
    force = {"3jours": 0.92, "collier": 0.6, "bouc": 0.55, "moustache": 0.5}.get(style, 0.8)
    calotte(T, lambda p: masque_barbe(p) > 0.02, 0.0012, "ombre-barbe", mat_ombre(sombre(c, 0.75), force), attribut=masque_barbe)
    if style == "3jours":
        return
    brins, fins = [], []
    libre = lambda v: True

    def moustache(guidon=False):
        for sx in (-1, 1):
            pts = [T["face"](sx * x, y, 0.004)[0] for x, y in zip(MOUST["xs"], MOUST["ys"])]
            if guidon:
                pts = pts[:4] + [T["face"](sx * x, y, 0.006)[0] for x, y in MOUST["guidon"]]
            _poser3(brins, fins, pts, MOUST["w"], libre, 1, False, 0.7)

    if style in ("longue", "tressee", "bouc", "collier"):
        if style == "collier":
            phis = [-1.5 + 3.0 * i / 18 for i in range(19)]
        elif style == "bouc":
            phis = [-0.55 + 1.1 * i / 8 for i in range(9)]
        else:
            nb_b = BARBE["n"]
            phis = [-1.45 + 2.9 * i / (nb_b - 1) for i in range(nb_b)]
        if BARBE["masse"] and style in ("longue", "tressee", "collier", "bouc"):
            seuil = 0.35 if style != "bouc" else 0.6
            garde = (lambda p: masque_barbe(p) > seuil and abs(p.x) < 0.05) if style == "bouc" else (lambda p: masque_barbe(p) > seuil)
            calotte(T, garde, 0.01, "barbe-masse", mat(c, "cheveux"), sub=2, bosse=lambda p: 0.012 * masque_barbe(p))
            if style == "longue":
                sphere(g, c, "cheveux", (0, -0.2, 0.035), 0.09, (1.0, 1.15, 0.6), sub=2)
        rb = random.Random(5)
        for ph0 in phis:
            a = abs(ph0)
            if style == "bouc":
                th_s, th_e = 2.32, 2.78
            elif style == "collier":
                th_s = 2.42 - 0.42 * _lisse(a / 1.4)
                th_e = th_s + 0.28
            else:
                th_s = 2.22 - 0.38 * _lisse(a / 1.4)
                th_e = 2.8
            pts = []
            for k in range(9):
                t = k / 8
                pts.append(surf(th_s + (th_e - th_s) * t, ph0 * (1 - (0.55 if style != "collier" else 0.15) * t * t), 0.006 + 0.01 * math.sin(math.pi * t)))
            if style in ("longue", "tressee", "bouc"):
                bout = Vector((0, BARBE[style], 0.1))
                dern = pts[-1]
                for k in range(1, 5):
                    t = k / 4
                    pts.append(dern.lerp(bout + Vector((ph0 * ((0.025 if BARBE["masse"] else 0.05) if style == "longue" else 0.02), rb.uniform(-0.03, 0.02) if BARBE["masse"] else 0.0, 0)), t) + Vector((0, 0, 0.02 * math.sin(math.pi * t))))
            _poser3(brins, fins, pts, BARBE["w"] if style == "longue" else BARBE["w2"], libre, 2, False, 0.6 if BARBE["masse"] else 0.8)
        if style == "tressee":
            bout_t = tresse(brins, [Vector(v) for v in BARBE["tresse"]], 0.01, 5)
            anneau_axe(g, "#d9a441", "laiton", bout_t + Vector((0, 0.012, 0)), 0.013, 0.005, Vector((0, 1, 0)))
    if style in ("longue", "tressee", "bouc", "moustache"):
        moustache(guidon=(style == "moustache"))
    courbes("barbe", brins, mat(c, "cheveux"), g)
    if fins:
        courbes("barbe-fine", fins, mat(sombre(c, 1.12), "cheveux"), g, res=5)


# ================================================================ v3 : les chapeaux
CHAPEAU_ECHELLE = (0.34, 0.36, 0.34)
CAPUCHE_ECHELLE = (0.36, 0.41, 0.37)
LARGEBORD_ECHELLE = (1.0, 1.0, 1.0)


def bord_coupe(T, coupe, decal):
    """Les points du bord d'un bandana / bonnet (là où la tête passe sous la coupe)."""
    pts = []
    for k in range(48):
        u = TAU * k / 48
        prec = None
        for j in range(70):
            th = 0.3 + 2.4 * j / 69
            p = T["surf"](th, u, 0.0)
            if p.y < coupe(p):
                break
            prec = p
        p = prec if prec is not None else T["surf"](1.5, u)
        loc, nn = T["rayon"](O_TETE, p - O_TETE)
        pts.append(tuple(loc + nn * decal))
    return pts


def chapeau3(T, P):
    h = P["chapeau"]
    g = T["g"]
    c, l = P["chapeauCouleur"], P["lisere"]
    if h in ("tricorne", "bicorne", "hautdeforme"):
        e = vide("chapeau", g, (0, 0.0, -0.008), (0.02, 0, 0))
        e.scale = CHAPEAU_ECHELLE
        chapeau(e, P)
    elif h == "capuche":
        e = vide("chapeau", g, (0, 0.0, -0.002))
        e.scale = CAPUCHE_ECHELLE
        chapeau(e, P)
    elif h == "bandana":
        coupe = COUPE["bandana"]
        calotte(T, lambda p: p.y > coupe(p), 0.007, "bandana", mat_bandana(c, l, 34), epais=0.004)
        bord = bord_coupe(T, coupe, 0.008)
        courbe("bandana-bord", bord, 0.0085, mat(c, "lin"), g, ferme=True)
        k = Vector(bord[27]) + Vector((0, 0, -0.012))
        sphere(g, c, "lin", tuple(k), 0.022, (1.1, 0.9, 0.9))
        m = mat_bandana(c, l, 34)
        for sx, lg in ((1, 0.11), (-1, 0.09)):
            ch = [k, k + Vector((sx * 0.01, -0.03, -0.02)), k + Vector((sx * 0.02, -lg, -0.03))]
            objet("pan", forme_loft(ch, [(0.016, 0.004), (0.02, 0.004), (0.014, 0.003)], 12, 3.0, ref=(0, 0, -1)), m, g, sub=1)
    elif h == "bonnet":
        coupe = COUPE["bonnet"]
        bosse = lambda p: 0.012 * _lisse((p.y - 0.06) / 0.12) * _lisse((-p.z + 0.06) / 0.16)
        calotte(T, lambda p: p.y > coupe(p) - 0.01, 0.014, "bonnet", mat(c, "tricot"), epais=0.006, bosse=bosse)
        courbe("bonnet-revers", bord_coupe(T, coupe, 0.02), 0.019, mat(sombre(c, 0.92), "tricot"), g, ferme=True)
    elif h == "largebord":
        g = vide("largebord", g)
        g.scale = LARGEBORD_ECHELLE
        f = mat(c, "feutre")
        objet("calotte", forme_anneaux([(0.085, 0.148, 0.172, 2.3, 0, -0.008), (0.15, 0.142, 0.165, 2.3, 0, -0.008), (0.205, 0.127, 0.15, 2.4, 0, -0.008), (0.235, 0.104, 0.124, 2.5, 0, -0.008), (0.228, 0.03, 0.04, 2.2, 0, -0.008)], 64, ferme_haut=True), f, g, sub=2, epais=0.006)
        objet("ruban", forme_anneaux([(0.09, 0.151, 0.175, 2.3, 0, -0.008), (0.122, 0.149, 0.172, 2.3, 0, -0.008)], 64), mat(sombre(l, 0.8), "soie"), g, sub=1, epais=0.003)
        V, F = [], []
        nu, nr = 72, 6
        for i in range(nu + 1):
            u = TAU * i / nu
            for j in range(nr + 1):
                t = j / nr
                x, z = _se(u, 0.148 + (0.34 - 0.148) * t, 0.172 + (0.36 - 0.172) * t, 2.2)
                y = 0.09 - 0.034 * t * t * (1 + 0.6 * math.sin(2 * u + 0.5)) + 0.022 * t * math.cos(u)
                V.append((x, y, z - 0.008))
        for i in range(nu):
            for j in range(nr):
                a_ = i * (nr + 1) + j
                b_ = a_ + nr + 1
                F.append((a_, b_, b_ + 1, a_ + 1))
        objet("bord", (V, F), f, g, sub=2, epais=0.007)
        if P.get("plume"):
            e = vide("plume", g)
            e.scale = (0.36, 0.36, 0.36)
            plume(e, P["plume"], (0.3, 0.3, -0.2), (0.8, 0.55, -0.3), 0.85)


COUPE["bandana"] = lambda p: 0.085 - 0.13 * _lisse((-p.z + 0.02) / 0.18)
COUPE["bonnet"] = lambda p: 0.07 - 0.1 * _lisse((-p.z + 0.02) / 0.18)


# ================================================================ v3 : le corps
LONGUES = ("harpon", "trident", "mousquet")


def squelette(P):
    L = {"petit": 0.88, "moyen": 1.0, "grand": 1.1}.get(P["taille"], 1.0)
    T = (1 + L) / 2
    c = P["carrure"]
    W = {"mince": 0.86, "normal": 1.0, "costaud": 1.16, "ventru": 1.06}.get(c, 1.0)
    hip = 0.96 * L
    S = dict(L=L, T=T, W=W, hip=hip, knee=0.5 * L, y_w=hip + 0.16 * T, y_c=hip + 0.40 * T, y_s=hip + 0.555 * T, y_n=hip + 0.6 * T)
    S["y_h"] = S["y_n"] + 0.245
    S["xs"] = 0.215 * W + (0.02 if c == "costaud" else 0.0)
    S["xj"] = 0.095 * W
    A_c, B_c = 0.19 * W, 0.125 * W
    A_w, B_w, cz_w = 0.165 * W, 0.12 * W, 0.0
    A_h, B_h = 0.175 * W, 0.12 * W
    if c == "costaud":
        A_c, B_c, A_w, B_w = 0.235, 0.15, 0.2, 0.135
    if c == "ventru":
        A_w, B_w, cz_w, A_h, B_h = 0.215, 0.19, 0.045, 0.2, 0.14
    S.update(A_c=A_c, B_c=B_c, A_w=A_w, B_w=B_w, cz_w=cz_w, A_h=A_h, B_h=B_h)
    return S


def anneaux_torse(S, d=0.0, db=None):
    db = d if db is None else db
    W, v = S["W"], S["cz_w"]
    return [
        (S["hip"] - 0.03, S["A_h"] + d, S["B_h"] + db, 2.6, 0, 0),
        (S["hip"] + 0.05, S["A_h"] * 0.98 + d, S["B_h"] + db, 2.6, 0, v * 0.3),
        (S["y_w"], S["A_w"] + d, S["B_w"] + db, 2.5, 0, v),
        (S["y_w"] + 0.1, (S["A_w"] + S["A_c"]) / 2 + d, (S["B_w"] + S["B_c"]) / 2 + db, 2.6, 0, v * 0.6),
        (S["y_c"], S["A_c"] + d, S["B_c"] + db, 2.9, 0, 0.005),
        (S["y_c"] + 0.08, S["A_c"] * 0.98 + d, S["B_c"] * 0.95 + db, 3.0, 0, 0.0),
        (S["y_s"] + 0.005, S["A_c"] * 0.93 + d, S["B_c"] * 0.82 + db, 3.2, 0, -0.01),
        (S["y_n"] - 0.005, 0.085 * W + d, 0.075 * W + db, 2.2, 0, -0.02),
    ]


def couper(anneaux, y0):
    """Les anneaux au-dessus de y0 (avec un anneau exactement à y0)."""
    return [interp_anneau(anneaux, y0)] + [a for a in anneaux if a[0] > y0 + 1e-4]


def froisse(u, t):
    return 0.05 * math.sin(4 * u + 12 * t + 0.5) * (0.35 + 0.65 * _lisse(1 - abs(t - 0.5) / 0.25))


def forme_prisme(contour, y0, y1):
    n = len(contour)
    V = [(x, y0, z) for x, z in contour] + [(x, y1, z) for x, z in contour]
    F = [tuple(range(n - 1, -1, -1)), tuple(range(n, 2 * n))]
    for i in range(n):
        j = (i + 1) % n
        F.append((i, j, n + j, n + i))
    return V, F


def contour_pied(x0, fp, fr, marge, z0=None, z1=None):
    zs = [p[2] for p in fp]
    def largeur(z):
        if z <= zs[0]:
            return fr[0][0]
        for k in range(len(zs) - 1):
            if zs[k] <= z <= zs[k + 1]:
                t = (z - zs[k]) / (zs[k + 1] - zs[k])
                return fr[k][0] + (fr[k + 1][0] - fr[k][0]) * t
        return fr[-1][0]
    a, b = (zs[0] - 0.035 if z0 is None else z0), (zs[-1] + 0.022 if z1 is None else z1)
    pas = [a + (b - a) * k / 16 for k in range(17)]
    droite = [(x0 + largeur(z) + marge, z) for z in pas]
    gauche = [(x0 - largeur(z) - marge, z) for z in reversed(pas)]
    return droite + gauche


def botte3(g, P, S, sx, haute):
    x0 = sx * S["xj"] * 1.05
    W = S["W"] ** 0.7
    c = P["bottesCouleur"]
    cm = mat(c, "cuir+sale")
    clair = melange(c, "#d8c6a6", 0.55)
    top = S["knee"] + 0.05 if haute else 0.3
    ch = [(x0, 0.06, -0.012), (x0, 0.14, -0.006), (x0, 0.25, 0.0), (x0, top - 0.02, 0.004), (x0, top, 0.005)]
    ray = [(0.058 * W, 0.062 * W), (0.06 * W, 0.064 * W), (0.07 * W, 0.074 * W), (0.076 * W, 0.08 * W), (0.079 * W, 0.083 * W)]
    if not haute:
        ch = [(x0, 0.06, -0.012), (x0, 0.14, -0.006), (x0, 0.22, 0.0), (x0, top, 0.003)]
        ray = [(0.058 * W, 0.062 * W), (0.061 * W, 0.065 * W), (0.066 * W, 0.07 * W), (0.072 * W, 0.076 * W)]
    pts, rr = lisser3(ch, ray, 3)
    objet("tige", forme_loft(pts, rr, 32, 2.3, ref=(0, 0, 1), fermer=(True, False)), cm, g, sub=2, epais=0.006)
    fp = [(x0, 0.06, -0.072), (x0, 0.068, -0.02), (x0, 0.06, 0.05), (x0, 0.048, 0.12), (x0, 0.042, 0.158)]
    fr = [(0.05 * W, 0.05), (0.056 * W, 0.058), (0.055 * W, 0.045), (0.05 * W, 0.034), (0.042 * W, 0.026)]
    pts, rr = lisser3(fp, fr, 3)
    objet("pied", forme_loft(pts, rr, 28, 2.9, ref=(0, 1, 0)), cm, g, sub=2)
    semelle = mat(sombre(c, 0.45), "cuir+sale")
    objet("semelle", forme_prisme(contour_pied(x0, fp, fr, 0.006), 0.0, 0.026), semelle, g, sub=0, biseau=0.006)
    objet("talon", forme_prisme(contour_pied(x0, fp, fr, 0.004, -0.108, -0.035), 0.0, 0.045), semelle, g, sub=0, biseau=0.005)
    bord = [(x, 0.0275, z) for x, z in contour_pied(x0, fp, fr, 0.004)]
    couture(g, bord + [bord[0]], clair, axe=(x0, 0.03))
    if haute:
        objet("revers", forme_loft([(x0, top - 0.07, 0.004), (x0, top - 0.03, 0.005), (x0, top + 0.012, 0.006)], [(0.088 * W, 0.092 * W), (0.092 * W, 0.096 * W), (0.094 * W, 0.098 * W)], 32, 2.3, fermer=(False, False)),
              mat(melange(c, "#8a6a4a", 0.25), "cuir+sale"), g, sub=1, epais=0.006)
        couture(g, [(x0 + math.sin(u) * 0.096 * W, top - 0.06, 0.004 + math.cos(u) * 0.1 * W) for u in [TAU * i / 48 for i in range(49)]], clair, axe=(x0, 0.004))
    anneau(g, sombre(c, 0.7), "cuir", (x0, 0.12, -0.004), 0.066 * W, 0.009, r=(math.pi / 2, 0, 0), ech=(1, 1, 1.0))
    boite(g, "#d9a441", "laiton", (x0 + sx * 0.06 * W, 0.12, 0.02), (0.012, 0.03, 0.028), biseau=0.003)


def pied_nu3(g, P, S, sx):
    x0 = sx * S["xj"] * 1.04
    W = S["W"] ** 0.6
    pm = mat(P["peau"], "peau")
    objet("cheville", forme_loft([(x0, 0.2, -0.01), (x0, 0.12, -0.012), (x0, 0.07, -0.02)], [(0.046 * W, 0.048 * W), (0.042 * W, 0.045 * W), (0.044 * W, 0.05 * W)], 24, 2.2), pm, g, sub=2)
    fp = [(x0, 0.045, -0.07), (x0, 0.05, -0.02), (x0, 0.04, 0.05), (x0, 0.028, 0.1)]
    fr = [(0.042 * W, 0.042), (0.047 * W, 0.045), (0.05 * W, 0.032), (0.052 * W, 0.022)]
    pts, rr = lisser3(fp, fr, 3)
    objet("pied", forme_loft(pts, rr, 24, 2.4, ref=(0, 1, 0)), pm, g, sub=2)
    ongle = mat(melange(P["peau"], "#f3dcd6", 0.45), "ongle")
    for k in range(5):
        x = x0 + (-sx) * 0.038 * W + sx * k * 0.019 * W
        r = (0.017, 0.013, 0.012, 0.011, 0.01)[k] * W
        z = 0.118 - k * 0.006 - (0.006 if k == 0 else 0)
        sphere(g, P["peau"], "peau", (x, 0.018 + r * 0.3, z), r, (1, 0.85, 1.25), sub=2)
        objet("ongle", forme_sphere(1, 12, 6, ech=(r * 0.6, r * 0.25, r * 0.6)), ongle, g, (x, 0.018 + r * 0.95, z + r * 0.4), sub=1)


def jambe_bois3(g, P, S, sx):
    x0 = sx * S["xj"] * 1.04
    yk = S["knee"]
    profil = [(0.0, yk + 0.03), (0.072, yk + 0.03), (0.074, yk - 0.03), (0.062, yk - 0.09), (0.044, yk - 0.14), (0.037, 0.25), (0.031, 0.08), (0.0, 0.08)]
    objet("jambe-de-bois", forme_tour(profil, 32), mat("#7b4f2f", "bois"), g, (x0, 0, 0.01), sub=1)
    cylindre(g, "#4a4644", "fer", (x0, 0.04, 0.01), 0.033, 0.029, 0.08, biseau=0.004)
    for y in (yk - 0.02, yk + 0.06):
        anneau(g, "#3a2418", "cuir", (x0, y, 0.01), 0.078, 0.009, r=(math.pi / 2, 0, 0))


def jambes3(g, P, S):
    mp = mat(P["pantalonCouleur"], "tissu+sale")
    L, W = S["L"], S["W"]
    yk = S["knee"]
    for sx in (-1, 1):
        bois = P["jambeBois"] and sx < 0
        x0 = sx * S["xj"]
        typ, bt = P["pantalon"], P["bottes"]
        ch = [(x0, S["hip"] + 0.02, 0.0), (x0 * 1.02, S["hip"] - 0.2 * L, 0.004), (x0 * 1.04, yk + 0.03, 0.012), (x0 * 1.05, yk - 0.12 * L, -0.002), (x0 * 1.05, 0.12, 0.0)]
        ray = [(0.095 * W, 0.098 * W), (0.082 * W, 0.085 * W), (0.064 * W, 0.068 * W), (0.068 * W, 0.072 * W), (0.05 * W, 0.052 * W)]
        if typ == "large":
            ray = [ray[0], (ray[1][0] * 1.12, ray[1][1] * 1.12), (ray[2][0] * 1.3, ray[2][1] * 1.3), (ray[3][0] * 1.45, ray[3][1] * 1.45), (ray[4][0] * 1.6, ray[4][1] * 1.6)]
        if bois or typ == "court":
            ch, ray = ch[:3] + [(x0 * 1.04, yk - 0.05, 0.01)], ray[:3] + [(ray[2][0] * 1.08, ray[2][1] * 1.08)]
            fin = "genou"
        elif bt in ("hautes", "courtes"):
            yb = (yk + 0.05 if bt == "hautes" else 0.3) - 0.035
            rb = 0.079 * S["W"] ** 0.7 * (1.0 if bt == "hautes" else 0.92) * 0.9
            garde = [(p, r) for p, r in zip(ch, ray) if p[1] > yb + 0.04]
            ch = [p for p, r in garde] + [(x0 * 1.05, yb, 0.003)]
            ray = [r for p, r in garde] + [(min(rb, ray[2][0] * 1.2), min(rb, ray[2][1] * 1.2))]
            fin = "botte"
        else:
            if typ == "large":
                ch, ray = ch[:4] + [(x0 * 1.06, 0.2, 0.0)], ray[:4] + [(ray[4][0], ray[4][1])]
            fin = "cheville"
        pts, rr = lisser3(ch, ray, 4)
        objet("jambe", forme_loft(pts, rr, 32, 2.3, ref=(0, 0, 1), plis=lambda u, t: 0.035 * math.sin(5 * u + 9 * t) * _lisse(t / 0.4)), mp, g, sub=2)
        if fin in ("genou", "cheville"):
            p_bas, r_bas = Vector(ch[-1]), ray[-1]
            anneau(g, sombre(P["pantalonCouleur"], 0.8), "tissu", tuple(p_bas), r_bas[0] * 1.02, 0.009, r=(math.pi / 2, 0, 0), ech=(1, r_bas[1] / r_bas[0], 1))
        if bois:
            jambe_bois3(g, P, S, sx)
            continue
        if fin == "genou":
            bas = mat_rayures("#f2ebdd", "#9e2b25", 0.035) if bt == "pieds" else mat("#efe6d6", "lin")
            objet("bas", forme_loft([(x0 * 1.04, yk - 0.03, 0.01), (x0 * 1.05, yk - 0.12 * L, -0.002), (x0 * 1.05, 0.12, 0.0)], [(0.063 * W, 0.066 * W), (0.066 * W, 0.07 * W), (0.048 * W, 0.05 * W)], 28, 2.2), bas, g, sub=2)
        if bt == "pieds":
            pied_nu3(g, P, S, sx)
        else:
            botte3(g, P, S, sx, bt == "hautes")


def main3(g, P, S, Wr, Dv, sx, poing):
    peau = P["peau"]
    hs = S["W"] ** 0.4 * S.get("main", 1.0)
    Pn = Vector((-sx, 0, 0))
    Pn = (Pn - Dv * Pn.dot(Dv)).normalized()
    Th = (Pn.cross(Dv) * sx).normalized()

    def L(u, v, w):
        return Wr + Dv * (u * hs) + Pn * (v * hs) + Th * (w * hs)

    boite_orientee(g, peau, "peau", L(0.05, 0, -0.003), (Dv, Pn, Th), (0.088 * hs, 0.036 * hs, 0.082 * hs), biseau=0.013, sub=2)
    doigts, bouts, ongles = [], [], []
    angles = (1.35, 1.65, 1.05) if poing else (0.22, 0.32, 0.22)
    for j, w in enumerate((0.03, 0.01, -0.01, -0.03)):
        l = (0.95, 1.0, 0.94, 0.78)[j] * 0.088
        segs = (0.45 * l, 0.32 * l, 0.23 * l)
        r = 0.0118 * (1, 1, 0.95, 0.85)[j] * hs
        u, v, a = 0.092, 0.0, 0.0
        pts, rr = [L(u, v, w)], [r]
        for k, sg in enumerate(segs):
            a += angles[k] * (1 - 0.08 * j)
            u += math.cos(a) * sg
            v += math.sin(a) * sg
            pts.append(L(u, v, w * (1 + 0.06 * (k + 1))))
            rr.append(r * (1.05 if k < 2 else 0.9))
        doigts.append((pts, rr))
        bouts.append((pts[-1], r * 0.86))
        dos = Dv * math.sin(a) - Pn * math.cos(a)
        av = Dv * math.cos(a) + Pn * math.sin(a)
        ongles.append((pts[-1] - av * 0.005 + dos * (r * 0.72), dos, r))
        sphere(g, peau, "peau", tuple(L(0.09, -0.012, w)), 0.0105 * hs, (1, 1, 1), sub=1)
        if "bagues" in P["bijoux"] and j == 1:
            anneau_axe(g, "#d9a441", "laiton", (pts[0] + pts[1]) / 2, r * 1.08, 0.0026, pts[1] - pts[0])
    pouce = [(0.015, 0.012, 0.036), (0.045, 0.026, 0.056), (0.07, 0.046, 0.046), (0.084, 0.052, 0.026)] if poing else \
        [(0.015, 0.012, 0.036), (0.045, 0.02, 0.056), (0.074, 0.022, 0.063), (0.094, 0.02, 0.065)]
    pts = [L(*q) for q in pouce]
    doigts.append((pts, [0.0145 * hs, 0.014 * hs, 0.0128 * hs, 0.0122 * hs]))
    bouts.append((pts[-1], 0.0112 * hs))
    courbes("doigts", doigts, mat(peau, "peau"), g)
    for p, r in bouts:
        sphere(g, peau, "peau", tuple(p), r, sub=1)
    mo = mat(melange(peau, "#f3dcd6", 0.45), "ongle")
    for cn, nrm, r in ongles:
        objet("ongle", forme_sphere(1, 16, 8, ech=(r * 0.8, r * 0.95, r * 0.3)), mo, g, tuple(cn), q=viser(nrm), sub=1)
    return dict(prise=L(0.072, 0.04, 0.0), D=Dv, Pn=Pn, Th=Th)


def crochet3(g, Wr, Dv, sx):
    Pn = Vector((-sx, 0, 0))
    Pn = (Pn - Dv * Pn.dot(Dv)).normalized()

    def L(u, v):
        return Wr + Dv * u + Pn * v

    objet("manchon", forme_loft([Wr - Dv * 0.04, Wr + Dv * 0.03, Wr + Dv * 0.065], [(0.05, 0.05), (0.052, 0.052), (0.04, 0.04)], 24, 2.2), mat("#4a2e1e", "cuir"), g, sub=1)
    anneau_axe(g, "#8d8a84", "fer", Wr + Dv * 0.03, 0.053, 0.006, Dv)
    pts = [L(0.06, 0), L(0.11, 0), L(0.15, 0.02), L(0.168, 0.052), L(0.152, 0.08), L(0.124, 0.082)]
    courbes("crochet", [(pts, [0.009, 0.0085, 0.008, 0.007, 0.0055, 0.004])], mat("#c8ccd2", "acier"), g)


def bras3(g, P, S, sx, pose, chemise_m):
    T_, W = S["T"], S["W"]
    Sh = Vector((sx * S["xs"], S["y_s"] - 0.035, -0.005))
    if pose == "arme":
        E = Sh + Vector((sx * 0.07, -0.27 * T_, -0.03))
        Wr = E + Vector((sx * 0.015, -0.07 * T_, 0.24 * T_ * S.get("avant", 1.0)))
    elif pose == "long":
        E = Sh + Vector((sx * 0.07, -0.28 * T_, -0.02))
        Wr = E + Vector((sx * 0.02, -0.13 * T_, 0.21 * T_ * S.get("avant", 1.0)))
    else:
        E = Sh + Vector((sx * 0.045, -0.29 * T_, -0.02))
        Wr = E + Vector((sx * 0.02, -0.26 * T_, 0.035))
    Dv = (Wr - E).normalized()
    manteau = P["manteau"] in ("long", "court")
    retrousse = P["manches"] == "retroussees" and not manteau
    rw = W ** 0.8
    base = [(0.068 * rw, 0.066 * rw), (0.062 * rw, 0.06 * rw), (0.054 * rw, 0.052 * rw), (0.05 * rw, 0.048 * rw), (0.044 * rw, 0.042 * rw)]
    if manteau:
        cm = P["manteauCouleur"]
        ray = [(a + 0.017, b + 0.017) for a, b in base]
        pts, rr = lisser3([Sh, Sh.lerp(E, 0.5), E, E.lerp(Wr, 0.5), Wr - Dv * 0.06], ray, 5)
        objet("manche", forme_loft(pts, rr, 28, 2.3, ref=(0, 0, 1), plis=froisse), mat(cm, "tissu"), g, sub=2)
        sphere(g, cm, "tissu", tuple(Sh), 0.082 * rw, sub=2)
        rv = [Wr - Dv * 0.11, Wr - Dv * 0.06, Wr - Dv * 0.014]
        objet("revers-manche", forme_loft(rv, [(0.068 * rw, 0.066 * rw), (0.072 * rw, 0.07 * rw), (0.075 * rw, 0.073 * rw)], 28, 2.4, ref=(0, 0, 1), fermer=(False, False)),
              mat(P["doublure"], "tissu"), g, sub=1, epais=0.008)
        haut = (Vector((0, 1, 0)) - Dv * Dv.dot(Vector((0, 1, 0)))).normalized()
        for k in (0.035, 0.075):
            p = Wr - Dv * k + haut * 0.078 * rw
            bouton(g, P["lisere"], tuple(p), rad=0.012, q=viser(haut))
        objet("dentelle", forme_loft([Wr - Dv * 0.03, Wr + Dv * 0.012], [(0.046, 0.044), (0.056, 0.054)], 28, 2.0, fermer=(False, False)), mat(P["chemise"], "lin"), g, sub=1, epais=0.003)
    else:
        sphere(g, P["chemise"], "lin", tuple(Sh), 0.072 * rw, sub=2).data.materials[0] = chemise_m
        if retrousse:
            cut = E.lerp(Wr, 0.32)
            pts, rr = lisser3([Sh, Sh.lerp(E, 0.5), E, cut], base[:3] + [(0.056 * rw, 0.054 * rw)], 5)
            objet("manche", forme_loft(pts, rr, 28, 2.3, ref=(0, 0, 1), plis=froisse), chemise_m, g, sub=2)
            objet("roulé", forme_loft([cut - Dv * 0.022, cut, cut + Dv * 0.022], [(0.058 * rw, 0.056 * rw), (0.066 * rw, 0.064 * rw), (0.058 * rw, 0.056 * rw)], 28, 2.2), chemise_m, g, sub=1)
            peau_m = mat_tatouage(P["peau"]) if "tatouage" in P["marques"] else mat(P["peau"], "peau")
            objet("avant-bras", forme_loft([E.lerp(Wr, 0.22), E.lerp(Wr, 0.6), Wr + Dv * 0.01], [(0.047 * rw, 0.045 * rw), (0.045 * rw, 0.043 * rw), (0.038 * rw, 0.036 * rw)], 28, 2.2, ref=(0, 0, 1)), peau_m, g, sub=2)
        else:
            pts, rr = lisser3([Sh, Sh.lerp(E, 0.5), E, E.lerp(Wr, 0.5), Wr - Dv * 0.03], base, 5)
            objet("manche", forme_loft(pts, rr, 28, 2.3, ref=(0, 0, 1), plis=froisse), chemise_m, g, sub=2)
            objet("poignet", forme_loft([Wr - Dv * 0.06, Wr - Dv * 0.012], [(0.05 * rw, 0.048 * rw), (0.05 * rw, 0.048 * rw)], 28, 2.3), chemise_m, g, sub=1)
    if P["crochet"] and sx < 0:
        crochet3(g, Wr, Dv, sx)
        return None
    return main3(g, P, S, Wr, Dv, sx, poing=pose in ("arme", "long"))


# ================================================================ v3 : manteaux, cape, ceinture, bandoulière, collier
def manteau3(g, P, S, fil, buste=False):
    typ = P["manteau"]
    if typ not in ("long", "court", "gilet"):
        return None
    W, L = S["W"], S["L"]
    base = anneaux_torse(S, 0.022, 0.026)
    if typ == "long":
        hem = S["knee"] + 0.03
        anneaux = [(hem, S["A_h"] + 0.15, S["B_h"] + 0.13, 2.2, 0, 0), (S["hip"] - 0.24 * L, S["A_h"] + 0.1, S["B_h"] + 0.09, 2.3, 0, 0)] + base
        ouvs = [(hem, 1.35), (S["hip"], 1.0), (S["y_w"], 0.85), (S["y_c"], 0.7), (S["y_n"], 0.95)]
    elif typ == "court":
        hem = S["hip"] - 0.1
        anneaux = [(hem, S["A_h"] + 0.065, S["B_h"] + 0.06, 2.4, 0, 0)] + base
        ouvs = [(hem, 1.15), (S["hip"], 1.0), (S["y_w"], 0.85), (S["y_c"], 0.7), (S["y_n"], 0.95)]
    else:
        hem = S["y_w"] - 0.06
        b2 = anneaux_torse(S, 0.016, 0.018)
        anneaux = [interp_anneau(b2, hem)] + [r for r in b2 if hem < r[0] < S["y_s"]] + [(S["y_s"] + 0.005, S["A_c"] * 0.84, S["B_c"] * 0.8 + 0.018, 3.2, 0, -0.01)]
        ouvs = [(hem, 1.5), (S["y_w"], 1.35), (S["y_c"], 1.2), (S["y_s"], 1.7)]
    if buste:
        anneaux = couper(anneaux, S["y_c"] - 0.06)

    def ouv(y):
        if y <= ouvs[0][0]:
            return ouvs[0][1]
        for (y0, o0), (y1, o1) in zip(ouvs, ouvs[1:]):
            if y0 <= y <= y1:
                return o0 + (o1 - o0) * (y - y0) / (y1 - y0)
        return ouvs[-1][1]

    anneaux = [tuple(r[:6]) + (ouv(r[0]),) for r in sorted(anneaux, key=lambda r: r[0])]
    pf = plis_tissu(0.075 if typ == "long" else (0.035 if typ == "court" else 0.0), S["y_w"], hem)
    cm = P["manteauCouleur"]
    objet("manteau", forme_anneaux(anneaux, 96, plis=pf, ouvert=True), mat(cm, "tissu+sale"), g, sub=2, epais=0.02)
    objet("doublure", forme_anneaux([(r[0], r[1] - 0.012, r[2] - 0.012) + tuple(r[3:]) for r in anneaux], 96, plis=pf, ouvert=True), mat(P["doublure"], "soie"), g, sub=2)
    liseret = mat(P["lisere"], "laiton")
    for sgn in (-1, 1):
        courbe("bord", [tuple(point_anneau(r, sgn * r[6] / 2, 0.01, pf)) for r in anneaux], 0.0075, liseret, g)
        couture(g, [tuple(point_anneau(r, sgn * (r[6] / 2 + 0.07), 0.011, pf)) for r in anneaux if r[0] > hem + 0.04], fil)
    if not buste:
        r0 = anneaux[0]
        us = [r0[6] / 2 + (TAU - r0[6]) * i / 96 for i in range(97)]
        courbe("ourlet", [tuple(point_anneau(r0, u, 0.01, pf)) for u in us], 0.0085, liseret, g)
        r1 = interp_anneau(anneaux, hem + 0.045)
        couture(g, [tuple(point_anneau(r1, u, 0.011, pf)) for u in us[2:-2]], fil)
    if typ != "gilet":
        for sgn in (-1, 1):
            ra, rb = interp_anneau(anneaux, S["y_n"] - 0.012), interp_anneau(anneaux, S["y_c"] - 0.03)
            rc, rd = interp_anneau(anneaux, S["y_c"] + 0.045), interp_anneau(anneaux, S["y_n"] - 0.004)
            Vr = [tuple(point_anneau(ra, sgn * ra[6] / 2, 0.012)), tuple(point_anneau(rb, sgn * rb[6] / 2, 0.012)),
                  tuple(point_anneau(rc, sgn * (rc[6] / 2 + 0.45), 0.016)), tuple(point_anneau(rd, sgn * (rd[6] / 2 + 0.32), 0.016))]
            objet("revers", (Vr, [(0, 1, 2, 3)]), mat(P["doublure"], "soie"), g, sub=1, epais=0.006)
        objet("col", forme_anneaux([(S["y_n"] - 0.02, 0.1 * W + 0.03, 0.09 * W + 0.03, 2.3, 0, -0.02, 2.0), (S["y_n"] + 0.05, 0.108 * W + 0.032, 0.1 * W + 0.032, 2.3, 0, -0.03, 2.0)], 48, ouvert=True),
              mat(cm, "tissu"), g, sub=1, epais=0.012)
    ys = [S["y_c"] + 0.05, S["y_c"] - 0.03, S["y_w"] + 0.08] if typ != "gilet" else [S["y_c"] - 0.02, S["y_w"] + 0.07, S["y_w"] + 0.0]
    for y in ys:
        if buste and y < S["y_c"] - 0.05:
            continue
        r = interp_anneau(anneaux, y)
        for sgn in (-1, 1):
            p = point_anneau(r, sgn * (r[6] / 2 + 0.16), 0.008, pf)
            bouton(g, P["lisere"], tuple(p), rad=0.019, q=viser((p.x - r[4], 0, p.z - r[5])))
    if typ != "gilet" and not buste:
        yp = S["hip"] - 0.04 if typ == "long" else S["hip"] - 0.05
        r = interp_anneau(anneaux, yp)
        for sgn in (-1, 1):
            u = sgn * 1.25
            p = point_anneau(r, u, 0.012, pf)
            nn = Vector((p.x - r[4], 0, p.z - r[5])).normalized()
            tg = Vector((0, 1, 0)).cross(nn).normalized()
            boite_orientee(g, cm, "tissu", p, (tg, Vector((0, 1, 0)), nn), (0.15, 0.05, 0.016), biseau=0.006)
            bouton(g, P["lisere"], tuple(p + nn * 0.01 - Vector((0, 0.008, 0))), rad=0.012, q=viser(nn))
    return anneaux


def cape3(g, P, S):
    c = P["cape"]
    xs, W = S["xs"], S["W"]
    anneaux = [(S["knee"] - 0.02, xs + 0.2, 0.27 * W, 2.2, 0, -0.05, 3.05), (S["hip"], xs + 0.16, 0.23 * W, 2.3, 0, -0.04, 3.0),
               (S["y_c"], xs + 0.12, S["B_c"] + 0.08, 2.6, 0, -0.025, 2.9), (S["y_s"] + 0.03, xs + 0.085, S["B_c"] + 0.055, 3.0, 0, -0.02, 2.4),
               (S["y_n"] + 0.005, 0.1 * W, 0.09 * W, 2.3, 0, -0.02, 1.4)]
    pf = plis_tissu(0.11, S["y_c"], S["knee"], 1.3)
    objet("cape", forme_anneaux(anneaux, 96, plis=pf, ouvert=True), mat(c, "feutre+sale"), g, sub=2, epais=0.012)
    objet("cape-doublure", forme_anneaux([(r[0], r[1] - 0.01, r[2] - 0.01) + tuple(r[3:]) for r in anneaux], 96, plis=pf, ouvert=True), mat(sombre(c, 0.55), "soie"), g, sub=2)
    r = anneaux[-1]
    pa, pb = point_anneau(r, -0.7, 0.012), point_anneau(r, 0.7, 0.012)
    for p in (pa, pb):
        objet("fermoir", forme_cylindre(0.018, 0.018, 0.006, 24), mat("#d9a441", "laiton"), g, tuple(p), q=viser((p.x, 0, p.z + 0.02)) @ Quaternion((1, 0, 0), math.pi / 2), sub=0, biseau=0.002)
    mid = (pa + pb) / 2 + Vector((0, -0.03, 0.01))
    courbe("chaine", [tuple(pa), tuple(mid), tuple(pb)], 0.003, mat("#d9a441", "laiton"), g)


def ceinture3(g, P, S):
    y = S["y_w"]
    r = interp_anneau(anneaux_torse(S), y)
    _, a, b, e, cx, cz = r[:6]
    cuir = P["ceinture"]
    objet("ceinture", forme_anneaux([(y - 0.035, a + 0.012, b + 0.012, e, cx, cz), (y + 0.035, a + 0.012, b + 0.012, e, cx, cz)], 64), mat(cuir, "cuir"), g, sub=1, epais=0.01)
    clair = melange(cuir, "#d8c6a6", 0.55)
    for dy in (-0.026, 0.026):
        rr = (y + dy, a + 0.018, b + 0.018, e, cx, cz)
        couture(g, [tuple(point_anneau(rr, u)) for u in [TAU * i / 90 for i in range(91)]], clair, axe=(cx, cz))
    p = point_anneau((y, a, b, e, cx, cz), 0.0, 0.026)
    for x, yy, w, h in ((0, 0.03, 0.075, 0.012), (0, -0.03, 0.075, 0.012), (-0.033, 0, 0.012, 0.07), (0.033, 0, 0.012, 0.07)):
        boite(g, P["boucle"], "laiton", (p.x + x, y + yy, p.z), (w, h, 0.012), biseau=0.003)
    boite(g, "#c9cdd4", "acier", (p.x, y, p.z + 0.004), (0.006, 0.05, 0.01), biseau=0.002)
    ys = y + 0.065
    re = (ys, a + 0.02, b + 0.02, e, cx, cz)
    objet("echarpe", forme_anneaux([(ys - 0.028, a + 0.016, b + 0.016, e, cx, cz), (ys, a + 0.024, b + 0.024, e, cx, cz), (ys + 0.028, a + 0.014, b + 0.014, e, cx, cz)], 64,
                                   plis=lambda u, yy: 0.03 * math.sin(9 * u)), mat(P["echarpe"], "soie"), g, sub=1)
    k = point_anneau(re, -0.6, 0.012)
    sphere(g, P["echarpe"], "soie", tuple(k), 0.03, (1, 0.9, 0.7))
    for dx, lg in ((0.0, 0.2), (0.02, 0.16)):
        ch = [k, k + Vector((dx - 0.01, -0.06, 0.01)), k + Vector((dx - 0.02, -lg, 0.005))]
        objet("pan", forme_loft(ch, [(0.025, 0.006), (0.03, 0.006), (0.026, 0.005)], 12, 3.0, ref=(0, 0, 1), plis=lambda u, t: 0.15 * math.sin(3 * u + 6 * t)), mat(P["echarpe"], "soie"), g, sub=1)


def bandouliere3(g, P, S, anneaux):
    W = S["W"]
    dec = 0.034 if anneaux is not None and P["manteau"] != "gilet" else 0.016
    ref_an = anneaux if anneaux is not None else anneaux_torse(S)

    def sur(x, y, sgn):
        r = interp_anneau(ref_an, y)
        yy, a, b, e, cx, cz = r[:6]
        q = min(0.999, abs(x - cx) / (a + dec))
        return Vector((x, y, cz + sgn * (b + dec) * (1 - q ** e) ** (1 / e)))

    cuir = mat(P["ceinture"], "cuir")
    y0, y1 = S["y_s"] - 0.005, S["hip"] + 0.03
    for sgn in (1, -1):
        pts = [sur(-0.13 * W + 0.31 * W * t, y0 + (y1 - y0) * t, sgn) for t in [k / 10 for k in range(11)]]
        objet("bandouliere", forme_loft(pts, [(0.028, 0.004)] * 11, 16, 4.0, ref=(0, 0, sgn)), cuir, g, sub=1)
        if sgn > 0:
            p = pts[3]
            tg = (pts[4] - pts[2]).normalized()
            nn = Vector((0, 0, 1))
            sd = tg.cross(nn).normalized()
            for off, sz in (((0.022, 0), (0.008, 0.06)), ((-0.022, 0), (0.008, 0.06)), ((0, 0.03), (0.05, 0.008)), ((0, -0.03), (0.05, 0.008))):
                c = p + tg * off[1] + sd * off[0] + nn * 0.006
                boite_orientee(g, "#d9a441", "laiton", c, (sd, tg, nn), (sz[0], sz[1], 0.007), biseau=0.002, sub=0)
    top = [sur(-0.13 * W, y0, 1), Vector((-0.135 * W, S["y_s"] + 0.04, -0.005)), sur(-0.13 * W, y0, -1)]
    objet("bandouliere-epaule", forme_loft(top, [(0.028, 0.004)] * 3, 16, 4.0, ref=(0, 1, 0)), cuir, g, sub=1)


def collier3(g, P, S):
    W = S["W"]
    tors = anneaux_torse(S)
    pts = []
    for k in range(48):
        u = TAU * k / 48
        y = S["y_n"] - 0.004 - 0.075 * max(0.0, math.cos(u)) ** 3
        pts.append(tuple(point_anneau(interp_anneau(tors, y), u, 0.007)))
    courbe("collier", pts, 0.0026, mat("#2a1d14", "cuir"), g, ferme=True)
    bas = Vector(pts[0])
    objet("dent", forme_cylindre(0.0, 0.011, 0.042, 16), mat("#efe6cf", "ongle"), g, tuple(bas + Vector((0, -0.024, 0.006))), (math.pi, 0, 0), sub=1)
    anneau(g, "#d9a441", "laiton", tuple(bas + Vector((0, -0.004, 0.006))), 0.009, 0.003, r=(math.pi / 2, 0, 0))


# ================================================================ v3 : les armes
def construire_arme(a, nom):
    """Construit l'arme dans le groupe « a » (debout sur Y) ; rend (le centre de la prise, l'échelle)."""
    acier, laiton, bois = "#e6ebf2", "#d9a441", "#8a5a36"

    def courbe2(p0, c, p1, n=16):
        return [((1 - t) ** 2 * p0[0] + 2 * (1 - t) * t * c[0] + t * t * p1[0], (1 - t) ** 2 * p0[1] + 2 * (1 - t) * t * c[1] + t * t * p1[1]) for t in [i / n for i in range(n + 1)]]

    if nom == "sabre":
        dos = courbe2((-0.035, 0.0), (0.02, 0.5), (0.17, 0.95))
        tranchant = courbe2((0.17, 0.95), (0.1, 0.55), (0.035, 0.0))[1:]
        objet("lame", forme_extrusion([(x, y + 0.1) for x, y in dos + tranchant], 0.016), mat(acier, "acier"), a, sub=0, biseau=0.005)
        gorge = courbe2((-0.012, 0.06), (0.03, 0.45), (0.13, 0.78))
        for z in (0.0085, -0.0085):
            courbes("gorge", [([Vector((x, y + 0.1, z)) for x, y in gorge], [0.0035] * len(gorge))], mat("#9aa3b0", "acier"), a)
        for k in range(3):
            anneau(a, laiton, "laiton", (0.02 * k, 0.03, 0.01), 0.085 - k * 0.012, 0.012, r=(0, math.pi / 2 + k * 0.25, math.pi), arc=math.pi)
        boite(a, laiton, "laiton", (0, 0.085, 0), (0.16, 0.025, 0.04))
        for k in range(7):
            anneau(a, "#3a2418", "cuir", (0, 0.06 - k * 0.025, 0), 0.03, 0.012, r=(math.pi / 2, 0, 0.2))
        sphere(a, laiton, "laiton", (0, -0.12, 0), 0.042)
        return Vector((0, -0.02, 0)), 0.9
    if nom == "pistolet":
        cylindre(a, "#3e424b", "fer", (0, 0.06, 0.25), 0.03, 0.036, 0.44, r=(math.pi / 2, 0, 0))
        anneau(a, laiton, "laiton", (0, 0.06, 0.47), 0.034, 0.012)
        boite(a, bois, "bois", (0, 0.04, 0.05), (0.085, 0.1, 0.24), biseau=0.015)
        objet("crosse", forme_cylindre(0.05, 0.045, 0.22, ech=(1, 1, 0.85)), mat(bois, "bois"), a, (0, -0.07, -0.08), (0.55, 0, 0), sub=0, biseau=0.012)
        sphere(a, laiton, "laiton", (0, -0.16, -0.14), 0.045, (1, 0.8, 1))
        for z in (0.18, 0.34):
            anneau(a, laiton, "laiton", (0, 0.06, z), 0.04, 0.011)
        boite(a, "#5a5f6a", "fer", (0.05, 0.1, -0.02), (0.02, 0.06, 0.08))
        boite(a, "#5a5f6a", "fer", (0.05, 0.14, 0.01), (0.015, 0.04, 0.03), r=(0.5, 0, 0))
        anneau(a, laiton, "laiton", (0, -0.02, 0.06), 0.035, 0.006, r=(0, math.pi / 2, 0), arc=math.pi)
        return Vector((0, -0.07, -0.085)), 0.78
    if nom == "harpon":
        cylindre(a, bois, "bois", (0, 0.35, 0), 0.03, 0.03, 1.75, biseau=0.006)
        objet("pointe", forme_cylindre(0.0, 0.065, 0.26), mat(acier, "acier"), a, (0, 1.34, 0), sub=0, biseau=0.004)
        cylindre(a, "#5a5f6a", "fer", (0, 1.18, 0), 0.035, 0.035, 0.1)
        for sx in (-1, 1):
            objet("barbe", forme_cylindre(0.0, 0.03, 0.16), mat(acier, "acier"), a, (sx * 0.055, 1.18, 0), (0, 0, -sx * 2.6), sub=0)
        for k in range(10):
            anneau(a, "#c8b48a", "lin", (0, 0.05 + k * 0.022, 0), 0.033, 0.01, r=(math.pi / 2, 0, 0.15))
        return Vector((0, 0.15, 0)), 0.72
    if nom == "longuevue":
        z = -0.05
        for r_, l_, m_, c_ in ((0.06, 0.24, "cuir", "#4a2e1e"), (0.05, 0.2, "laiton", laiton), (0.042, 0.18, "laiton", laiton)):
            cylindre(a, c_, m_, (0, 0, z + l_ / 2), r_, r_, l_, r=(math.pi / 2, 0, 0))
            anneau(a, laiton, "laiton", (0, 0, z + l_), r_ + 0.004, 0.012)
            z += l_ - 0.02
        cylindre(a, "#9fd3ff", "verre", (0, 0, z + 0.012), 0.038, 0.038, 0.01, r=(math.pi / 2, 0, 0), biseau=0.002)
        return Vector((0, 0, 0.07)), 0.72
    if nom == "hache":
        cylindre(a, bois, "bois", (0, 0.25, 0), 0.03, 0.035, 0.8, biseau=0.006)
        for k in range(5):
            anneau(a, "#3a2418", "cuir", (0, -0.05 + k * 0.025, 0), 0.036, 0.011, r=(math.pi / 2, 0, 0.2))
        pts = courbe2((0, -0.12), (0.34, -0.2), (0.32, 0.0), 14) + courbe2((0.32, 0.0), (0.34, 0.2), (0, 0.12), 14)[1:]
        objet("fer", forme_extrusion([(x + 0.02, y + 0.55) for x, y in pts], 0.03), mat(acier, "acier"), a, sub=0, biseau=0.01)
        return Vector((0, 0.0, 0)), 0.8
    if nom == "mousquet":
        cylindre(a, "#3e424b", "fer", (0, 0.55, 0.012), 0.017, 0.021, 1.0, biseau=0.003)
        anneau(a, "#3e424b", "fer", (0, 1.05, 0.012), 0.02, 0.006, r=(math.pi / 2, 0, 0))
        objet("fut", forme_boite(0.034, 0.78, 0.03), mat(bois, "bois"), a, (0, 0.42, -0.012), sub=0, biseau=0.008)
        crosse = [(-0.03, -0.02), (0.03, -0.02), (0.045, -0.2), (0.085, -0.46), (0.08, -0.53), (-0.045, -0.53), (-0.04, -0.3)]
        objet("crosse", forme_extrusion(crosse, 0.046), mat(bois, "bois"), a, (0, 0, -0.008), (0, math.pi / 2, 0), sub=0, biseau=0.012)
        for y in (0.3, 0.6, 0.88):
            anneau(a, laiton, "laiton", (0, y, 0.0), 0.03, 0.006, r=(math.pi / 2, 0, 0), ech=(1, 0.8, 1))
        boite(a, "#5a5f6a", "fer", (0.026, 0.03, 0.0), (0.008, 0.11, 0.035), biseau=0.002)
        boite(a, "#5a5f6a", "fer", (0.03, 0.09, 0.01), (0.01, 0.035, 0.012), r=(0.5, 0, 0), biseau=0.002)
        anneau(a, laiton, "laiton", (0, -0.02, -0.035), 0.03, 0.005, r=(0, math.pi / 2, 0), arc=math.pi)
        sphere(a, laiton, "laiton", (0, -0.535, -0.008), 0.03, (1.6, 0.35, 1.2))
        return Vector((0, -0.06, 0)), 0.9
    if nom == "trident":
        cylindre(a, bois, "bois", (0, 0.35, 0), 0.02, 0.02, 1.75, biseau=0.004)
        boite(a, "#5a5f6a", "fer", (0, 1.24, 0), (0.22, 0.034, 0.034), biseau=0.006)
        for x in (-0.095, 0.0, 0.095):
            h = 0.28 if x == 0 else 0.21
            cylindre(a, acier, "acier", (x, 1.25 + h / 2, 0), 0.012, 0.014, h, biseau=0.002)
            objet("pointe", forme_cylindre(0.0, 0.024, 0.075), mat(acier, "acier"), a, (x, 1.25 + h + 0.035, 0), sub=0, biseau=0.002)
            objet("barbelure", forme_cylindre(0.0, 0.012, 0.05), mat(acier, "acier"), a, (x + 0.016, 1.25 + h - 0.012, 0), (0, 0, -2.6), sub=0)
        for k in range(10):
            anneau(a, "#c8b48a", "lin", (0, 0.05 + k * 0.022, 0), 0.023, 0.008, r=(math.pi / 2, 0, 0.15))
        return Vector((0, 0.15, 0)), 0.75
    if nom == "dague":
        objet("lame", forme_extrusion([(-0.018, 0.04), (0.018, 0.04), (0.012, 0.25), (0.0, 0.33), (-0.012, 0.25)], 0.008), mat(acier, "acier"), a, sub=0, biseau=0.003)
        boite(a, laiton, "laiton", (0, 0.035, 0), (0.1, 0.014, 0.02), biseau=0.004)
        for x in (-0.05, 0.05):
            sphere(a, laiton, "laiton", (x, 0.035, 0), 0.012)
        cylindre(a, "#3a2418", "cuir", (0, -0.025, 0), 0.016, 0.018, 0.1, biseau=0.004)
        sphere(a, laiton, "laiton", (0, -0.085, 0), 0.02)
        return Vector((0, -0.025, 0)), 1.0
    return Vector((0, 0, 0)), 1.0


ARME_K = 1.0


def tenir(g, nom, prise):
    D = prise["D"].normalized()
    Th = (prise["Th"] - D * prise["Th"].dot(D)).normalized()
    if nom in ("sabre", "hache", "dague"):
        an = 0.35
        Y = Th * math.cos(an) + D * math.sin(an)
        X = D * math.cos(an) - Th * math.sin(an)
        Z = X.cross(Y)
    elif nom == "pistolet":
        Y, Z = Th, D
        X = Y.cross(Z)
    elif nom == "longuevue":
        Z = (D + Th * 0.5).normalized()
        Y = (Th - Z * Th.dot(Z)).normalized()
        X = Y.cross(Z)
    else:
        an = 0.12
        Y = Th * math.cos(an) + D * math.sin(an)
        X = D * math.cos(an) - Th * math.sin(an)
        Z = X.cross(Y)
    a = vide("arme", g)
    prise_locale, ech = construire_arme(a, nom)
    R = Matrix((X.normalized(), Y.normalized(), Z.normalized())).transposed().to_4x4()
    a.matrix_basis = Matrix.Translation(prise["prise"]) @ R @ Matrix.Scale(ech * ARME_K, 4) @ Matrix.Translation(-prise_locale)
    return a


# ================================================================ v3 : le pirate entier
DEFAUT3 = dict(taille="moyen", carrure="normal", visage="ovale", nez="droit", yeux="amande", yeuxCouleur="#5a3a24", sourcils="epais",
               expression="sourire", age="adulte", peau="#e0a982", coiffure="court", cheveux="#3b2416", barbe="aucune",
               chapeau="tricorne", chapeauCouleur="#231d2e", lisere="#d9a441", plume=None, cocarde=None,
               haut="chemise", chemise="#efe6d6", manches="normales", manteau="long", manteauCouleur="#24345e", doublure=None, cape=None,
               pantalon="droit", pantalonCouleur="#3d3a52", bottes="hautes", bottesCouleur="#3a2418", ceinture="#5a3a22", echarpe="#9e2b25",
               boucle="#d9a441", bandouliere=False, bijoux=(), marques=(), jambeBois=False, crochet=False, arme="sabre", rot_tete=0.0)


def creer_pirate3(choix, cadre, buste=False):
    P = dict(DEFAUT3, **choix)
    if not P["doublure"]:
        P["doublure"] = sombre(P["manteauCouleur"], 0.5)
    S = squelette(P)
    W = S["W"]
    g = vide("pirate", cadre, r=(math.pi / 2, 0, 0))
    fil = melange(P["manteauCouleur"], "#e8dcc0", 0.5)
    chemise_m = mat_rayures("#f2ede2", "#24345e") if P["haut"] == "mariniere" else mat(P["chemise"], "lin")
    torse = anneaux_torse(S)
    if not buste:
        bassin = [(S["hip"] - 0.1, S["A_h"] * 0.8, S["B_h"] * 0.82, 2.4, 0, 0)] + [r for r in torse if r[0] <= S["y_w"] + 1e-6]
        bassin[-1] = (S["y_w"] + 0.012,) + tuple(bassin[-1][1:])
        objet("bassin", forme_anneaux(bassin, 48, ferme_bas=True), mat(P["pantalonCouleur"], "tissu+sale"), g, sub=2)
        jambes3(g, P, S)
    haut_t = [r for r in torse if r[0] > S["y_w"]]
    chemise_an = [(S["y_w"] - 0.012,) + tuple(interp_anneau(torse, S["y_w"])[1:])] + haut_t + [(S["y_n"] + 0.012, 0.062 * W, 0.058 * W, 2, 0, -0.02)]
    if buste:
        chemise_an = couper(chemise_an, S["y_c"] - 0.08)
    objet("chemise", forme_anneaux(chemise_an, 64, plis=plis_tissu(0.04, S["y_w"] + 0.16, S["y_w"]), ferme_haut=True, ferme_bas=buste), chemise_m, g, sub=2)
    wn = W ** 0.6
    objet("cou", forme_anneaux([(S["y_n"] - 0.03, 0.056 * wn, 0.054 * wn, 2.1, 0, -0.025), (S["y_n"] + 0.06, 0.052 * wn, 0.05 * wn, 2.1, 0, -0.03), (S["y_h"] - 0.12, 0.05 * wn, 0.048 * wn, 2.0, 0, -0.03)], 32), mat(P["peau"], "peau"), g, sub=2)
    if P["haut"] == "chemise":
        r0 = interp_anneau(chemise_an, S["y_n"] - 0.008)
        r1 = interp_anneau(chemise_an, S["y_n"] - 0.1)
        zf0, zf1 = r0[5] + r0[2] + 0.003, r1[5] + r1[2] + 0.003
        objet("encolure", ([(-0.04, S["y_n"] - 0.008, zf0), (0.04, S["y_n"] - 0.008, zf0), (0, S["y_n"] - 0.1, zf1)], [(0, 1, 2)]), mat(P["peau"], "peau"), g, sub=0, epais=0.002)
        for k in range(3):
            y = S["y_n"] - 0.03 - k * 0.022
            rk = interp_anneau(chemise_an, y)
            z = rk[5] + rk[2] + 0.007
            l = 0.06 - k * 0.012
            for sx in (-1, 1):
                cylindre(g, "#6b4529", "cuir", (0, y, z), 0.0028, 0.0028, l, r=(0, 0, math.pi / 2 + sx * 0.5), biseau=0.0008)
                anneau(g, "#8d8a84", "fer", (sx * (0.018 + k * 0.004), y, z - 0.002), 0.004, 0.0012)
    if not buste:
        ceinture3(g, P, S)
        arme = P["arme"]
        pose_d = "long" if arme in LONGUES else ("arme" if arme else "repos")
        pose_g = "arme" if arme == "deuxpistolets" and not P["crochet"] else "repos"
        prise_d = bras3(g, P, S, 1, pose_d, chemise_m)
        prise_g = bras3(g, P, S, -1, pose_g, chemise_m)
        if arme == "deuxpistolets":
            tenir(g, "pistolet", prise_d)
            if prise_g is not None:
                tenir(g, "pistolet", prise_g)
        elif arme and prise_d is not None:
            tenir(g, arme, prise_d)
    else:
        for sx in (-1, 1):
            Sh = Vector((sx * S["xs"], S["y_s"] - 0.035, -0.005))
            m_ = mat(P["manteauCouleur"], "tissu") if P["manteau"] in ("long", "court") else chemise_m
            o = sphere(g, P["chemise"], "lin", tuple(Sh), (0.082 if P["manteau"] in ("long", "court") else 0.072) * W ** 0.8, sub=2)
            o.data.materials[0] = m_
            pts = [Sh, Sh + Vector((sx * 0.03, -0.14, -0.01))]
            objet("bras", forme_loft(pts, [(0.07 * W, 0.068 * W), (0.066 * W, 0.064 * W)], 24, 2.3), m_, g, sub=2)
    an_m = manteau3(g, P, S, fil, buste)
    if P["cape"]:
        cape3(g, P, S)
    if P["bandouliere"] and not buste:
        bandouliere3(g, P, S, an_m)
    if "collier" in P["bijoux"]:
        collier3(g, P, S)
    T = creer_tete(P, g, (0, S["y_h"], 0.0), (0.02, P.get("rot_tete", 0.0), 0.0))
    coiffure3(T, P)
    barbe3(T, P)
    chapeau3(T, P)
    T["bm"].free()
    return g


# ================================================================ v3 : la scène
def studio3(cx=0.0, cz=1.1, large=1.0, sol_z=0.0):
    c = (cx, 0, cz)
    lampe("cle", (cx - 2.6, -4.2, 4.6), c, 850 * large, 2.4 * large, (1.0, 0.93, 0.84))
    lampe("debouche", (cx + 3.4, -3.6, 2.0), c, 170 * large, 3.0 * large, (0.78, 0.85, 1.0))
    lampe("contre", (cx + 2.6, 3.4, 3.4), c, 700 * large, 1.6 * large, (1.0, 0.62, 0.86))
    lampe("contre2", (cx - 2.8, 3.2, 3.0), c, 260 * large, 1.6 * large, (0.75, 0.8, 1.0))
    lampe("dessus", (cx, 0, 6.0), c, 110 * large, 4.0 * large, (1, 1, 1))
    sol = bpy.data.objects.new("sol", _maillage("sol", [(-30, -6, 0), (30, -6, 0), (30, 6, 0), (-30, 6, 0)], [(0, 1, 2, 3)]))
    COLL.objects.link(sol)
    sol.location.z = sol_z
    sol.is_shadow_catcher = True


def camera_ortho(cx, cz, largeur_monde, L, H, hauteur_cam=0.5):
    sc = bpy.context.scene
    cd = bpy.data.cameras.new("cam")
    cd.type = "ORTHO"
    cd.ortho_scale = largeur_monde
    cd.sensor_fit = "HORIZONTAL"
    ob = bpy.data.objects.new("cam", cd)
    COLL.objects.link(ob)
    ob.location = (cx, -12, cz + hauteur_cam)
    ob.rotation_mode = "QUATERNION"
    ob.rotation_quaternion = (Vector((cx, 0, cz)) - ob.location).to_track_quat("-Z", "Y")
    sc.camera = ob
    sc.render.resolution_x = L
    sc.render.resolution_y = H
    sc.render.resolution_percentage = 100


PIRATES = {
    "brume": dict(rot=0.32, choix=dict(taille="grand", carrure="costaud", visage="carre", nez="crochu", yeux="plisses", sourcils="broussailleux", expression="feroce",
                                       peau="#e8b48f", coiffure="longs", cheveux="#1d1717", barbe="tressee", chapeau="tricorne", chapeauCouleur="#231d2e", plume="#efe7d6",
                                       manteau="long", manteauCouleur="#24345e", bandouliere=True, bijoux=("boucle",), marques=("cicatrice",), arme="sabre")),
    "corail": dict(rot=-0.3, choix=dict(taille="petit", carrure="mince", visage="ovale", nez="retrousse", yeux="ronds", sourcils="fins", expression="rieur", age="jeune",
                                        peau="#c98f63", coiffure="boucles", cheveux="#c4542a", chapeau="bandana", chapeauCouleur="#18a39a", lisere="#ffffff",
                                        haut="mariniere", manches="retroussees", manteau="gilet", manteauCouleur="#e8833a", pantalon="large", pantalonCouleur="#3b4d6b",
                                        bottes="pieds", bijoux=("boucle", "bagues"), marques=("tatouage",), arme="deuxpistolets")),
    "lanterne": dict(rot=0.25, choix=dict(carrure="mince", visage="long", nez="droit", yeux="amande", sourcils="fins", expression="serieux", peau="#8d5a3b",
                                          coiffure="tresses", cheveux="#231b22", chapeau="capuche", chapeauCouleur="#5b2d8f", cape="#3a1f5c",
                                          manteau="court", manteauCouleur="#5b2d8f", bottes="courtes", marques=("cacheoeil",), bijoux=("collier",), arme="longuevue")),
    "mistral": dict(rot=-0.38, choix=dict(visage="anguleux", nez="casse", yeux="amande", sourcils="epais", expression="rieur", peau="#e9b48c", coiffure="crete",
                                          cheveux="#17121c", barbe="bouc", chapeau="sans", manches="retroussees", manteau="gilet", manteauCouleur="#2f5d4a",
                                          pantalonCouleur="#e8e1d2", bottesCouleur="#1b1820", bandouliere=True, marques=("tatouage",),
                                          bijoux=("boucle", "collier", "dent"), arme="trident")),
    "perle": dict(rot=0.3, choix=dict(carrure="mince", visage="ovale", nez="droit", yeux="amande", sourcils="fins", expression="sourire", age="jeune", peau="#f6d5bd",
                                      coiffure="chignon", cheveux="#f29ac0", chapeau="bicorne", chapeauCouleur="#6d1b3a", cocarde="#f2c14e", lisere="#f2c14e",
                                      manteau="court", manteauCouleur="#efe6d6", chemise="#6d1b3a", pantalonCouleur="#5a2b3e", bijoux=("boucle",), arme="hache")),
    "tonnerre": dict(rot=-0.25, choix=dict(taille="grand", carrure="ventru", visage="carre", nez="gros", yeux="plisses", sourcils="broussailleux", expression="sourire",
                                           age="vieux", peau="#5e3a26", coiffure="rase", cheveux="#d8d4cc", barbe="longue", chapeau="bonnet", chapeauCouleur="#7a2a2a",
                                           manteau="long", manteauCouleur="#2a2233", pantalonCouleur="#6b5b45", jambeBois=True, crochet=True,
                                           bijoux=("boucle",), arme="mousquet")),
    "editeur": dict(rot=0.42, socle=True, distance=6.6, cible=1.08, taille=(1400, 1520),
                    choix=dict(visage="ovale", nez="droit", yeux="amande", sourcils="epais", expression="sourire", peau="#e0a982", coiffure="court",
                               cheveux="#4a2c1a", barbe="3jours", chapeau="tricorne", chapeauCouleur="#6d1b3a", plume="#f3ecdf", manteau="long",
                               manteauCouleur="#1e1b2b", pantalonCouleur="#5a4a3a", marques=("cacheoeil",), arme="sabre")),
}

BUSTE = dict(coiffure="court", cheveux="#4a2c1a", chapeau="sans", manteau="aucun", haut="chemise", chemise="#e9e0cf", barbe="aucune", peau="#e0a982", expression="serieux")
CORPS = dict(chapeau="sans", manteau="aucun", haut="chemise", arme=None, bottes="hautes", coiffure="court", expression="sourire")
PLANCHES = {
    "visages": ("buste", 0.35, [dict(visage=v) for v in ("ovale", "carre", "long", "anguleux")]),
    "nez": ("buste", 0.75, [dict(nez=v) for v in ("droit", "crochu", "gros", "retrousse", "casse")]),
    "yeux": ("buste", 0.2, [dict(yeux="amande"), dict(yeux="ronds"), dict(yeux="plisses"), dict(sourcils="fins"), dict(sourcils="epais"), dict(sourcils="broussailleux")]),
    "expressions": ("buste", 0.25, [dict(expression="sourire"), dict(expression="serieux"), dict(expression="feroce"), dict(expression="rieur", bijoux=("dent",)),
                                    dict(age="jeune"), dict(age="vieux", cheveux="#d8d4cc")]),
    "coiffures": ("buste", 0.6, [dict(coiffure=v) for v in ("court", "longs", "queue", "tresses", "crete", "chignon", "rase", "dreads", "boucles")]),
    "barbes": ("buste", 0.3, [dict(barbe=v) for v in ("aucune", "3jours", "bouc", "collier", "longue", "tressee", "moustache")]),
    "chapeaux": ("buste", 0.35, [dict(chapeau=v, chapeauCouleur=c, plume=pl) for v, c, pl in (("tricorne", "#231d2e", "#efe7d6"), ("bicorne", "#1d2a4a", None), ("bandana", "#b8312f", None),
                                 ("hautdeforme", "#3a2440", None), ("capuche", "#5b2d8f", None), ("bonnet", "#7a2a2a", None), ("largebord", "#5a3e2b", None), ("sans", "#000000", None))]),
    "marques": ("buste", 0.3, [dict(marques=("cicatrice",)), dict(marques=("cacheoeil",)), dict(bijoux=("boucle",), rot_tete=0.5), dict(bijoux=("collier",)), dict(expression="rieur", bijoux=("dent",))]),
    "corps": ("corps", 0.25, [dict(carrure="mince"), dict(carrure="normal"), dict(carrure="costaud"), dict(carrure="ventru"), dict(taille="petit"), dict(taille="grand")]),
    "tenues": ("corps", 0.3, [dict(manteau="long"), dict(manteau="court", manteauCouleur="#2f5d4a"), dict(manteau="gilet", manteauCouleur="#7a2a2a"),
                              dict(cape="#3a1f5c", manteau="court", manteauCouleur="#5b2d8f"), dict(haut="mariniere", manches="retroussees", marques=("tatouage",), pantalon="large", bottes="pieds"),
                              dict(jambeBois=True, crochet=True, manteau="long", pantalon="court", bandouliere=True)]),
    "armes": ("armes", 0.0, ["sabre", "pistolet", "harpon", "longuevue", "hache", "mousquet", "deuxpistolets", "trident", "dague"]),
}


def rendre(nom):
    sc = scene_neuve()
    if nom in PIRATES:
        d = PIRATES[nom]
        cadre = vide("cadre", None, r=(0, 0, d["rot"]))
        creer_pirate3(d["choix"], cadre)
        if d.get("socle"):
            socle()
        studio3(sol_z=-0.19 if d.get("socle") else 0.0)
        L, H = d.get("taille", (900, 880))
        camera(d.get("distance", 6.2), d.get("cible", 1.12), L, H)
        sc.render.filepath = os.path.join(SORTIE, f"pirate-{nom}.png")
    else:
        sorte, rot, items = PLANCHES[nom]
        n = len(items)
        if sorte == "buste":
            pas = 0.52
            for i, ch in enumerate(items):
                cadre = vide("cadre", None, (i * pas, 0, 0), (0, 0, rot))
                creer_pirate3(dict(BUSTE, **ch), cadre, buste=True)
            cx, cz = (n - 1) * pas / 2, 1.83
            studio3(cx, cz, 1.6, sol_z=-10)
            camera_ortho(cx, cz, n * pas, int(n * 300), 430, 0.35)
            bpy.data.objects["cam"].data.ortho_scale = n * pas
        elif sorte == "corps":
            pas = 0.95
            for i, ch in enumerate(items):
                cadre = vide("cadre", None, (i * pas, 0, 0), (0, 0, rot))
                creer_pirate3(dict(CORPS, **ch), cadre)
            cx, cz = (n - 1) * pas / 2, 1.08
            studio3(cx, 1.1, 2.0)
            camera_ortho(cx, cz, n * pas, int(n * 300), 760, 0.6)
        else:
            pas = 0.5
            for i, nm in enumerate(items):
                cadre = vide("cadre", None, (i * pas, 0, 0), (math.pi / 2, 0, 0))
                noms = ["pistolet", "pistolet"] if nm == "deuxpistolets" else [nm]
                for j, nm2 in enumerate(noms):
                    a = vide("arme", cadre)
                    prise, ech = construire_arme(a, nm2)
                    rot_y = math.pi / 2 if nm2 in ("pistolet", "longuevue") else 0.0
                    if nm == "deuxpistolets":
                        rot_y = math.pi / 2 if j == 0 else -math.pi / 2
                    a.matrix_basis = Matrix.Translation((0.0, 0.85 + (0.12 * j if nm == "deuxpistolets" else 0.0), 0.0)) @ Matrix.Rotation(rot_y, 4, "Y") @ Matrix.Scale(ech, 4) @ Matrix.Translation(-prise)
            cx = (n - 1) * pas / 2
            studio3(cx, 1.1, 2.0)
            camera_ortho(cx, 1.1, n * pas, int(n * 260), 860, 0.4)
        sc.render.filepath = os.path.join(SORTIE, f"planche-{nom}.png")
    t = time.time()
    bpy.ops.render.render(write_still=True)
    return round(time.time() - t, 1)




# ================================================================ v4 : le style « figurine vinyle »
# Grosse tête carrée aux coins arrondis, petit corps trapu, yeux noirs brillants, matière vinyle peinte (mate, lisse).
SALE = False
ECRASE = (1.12, 0.6, 1.1)       # le corps : plus court, un peu plus large
TETE_K = 2.6                     # la grosse tête
TETE = dict(a=0.175, b=0.16, c=0.152)
ARME_K = 0.78
CHEV.update(nb=16, nb_boucles=20, w=0.024, w2=0.021, fins=0, vol=0.01, leve=0.005)
BARBE.update(n=9, masse=True, longue=-0.34, tressee=-0.24, bouc=-0.2, w=0.022, w2=0.02, fins=0, tresse=[(0, -0.22, 0.1), (0, -0.27, 0.11), (0, -0.32, 0.11), (0, -0.37, 0.1)])
MOUST.update(xs=[0.004, 0.014, 0.026, 0.037, 0.043], ys=[-0.054, -0.057, -0.062, -0.068, -0.075], guidon=[(0.052, -0.066), (0.058, -0.05)], w=0.012)
CHAPEAU_ECHELLE = (0.39, 0.38, 0.39)
CAPUCHE_ECHELLE = (0.44, 0.42, 0.44)
LARGEBORD_ECHELLE = (1.22, 0.95, 1.08)
COUPE["bandana"] = lambda p: 0.07 - 0.1 * _lisse((-p.z + 0.02) / 0.18)
COUPE["bonnet"] = lambda p: 0.06 - 0.09 * _lisse((-p.z + 0.02) / 0.18)

PROFILS.update({
    "peau": dict(r=0.42, sss=0.12, sss_s=0.02, var=(0.015, 3), cav=0.18, coat=0.08),
    "tissu": dict(r=0.55, var=(0.02, 3), cav=0.28, coat=0.05),
    "lin": dict(r=0.52, var=(0.015, 3), cav=0.25, coat=0.05),
    "feutre": dict(r=0.58, var=(0.02, 3), cav=0.28),
    "soie": dict(r=0.38, var=(0.015, 3), cav=0.22, coat=0.1),
    "plume": dict(r=0.5, var=(0.02, 4), cav=0.25),
    "cuir": dict(r=0.45, var=(0.03, 4), cav=0.3, coat=0.12),
    "bois": dict(r=0.5, relief=("bois", 0.08), cav=0.3),
    "laiton": dict(r=0.3, metal=0.85, cav=0.35),
    "acier": dict(r=0.22, metal=0.85, cav=0.25),
    "fer": dict(r=0.38, metal=0.75, cav=0.35),
    "cheveux": dict(r=0.36, coat=0.15, var=(0.03, 3), cav=0.4),
    "dread": dict(r=0.45, coat=0.1, var=(0.04, 4), cav=0.45),
    "tricot": dict(r=0.6, relief=("cotes", 0.25), var=(0.02, 3), cav=0.32),
    "levre": dict(r=0.4, cav=0.1),
    "ongle": dict(r=0.35, coat=0.2),
    "oeil": dict(r=0.05, coat=0.7),
})


_scene_neuve_v3 = scene_neuve


def scene_neuve():
    sc = _scene_neuve_v3()
    try:
        sc.view_settings.look = "AgX - Punchy"
    except Exception:
        pass
    return sc


def viser2(n):
    """La plus petite rotation qui tourne l'avant (+Z) vers n (garde l'horizontale à peu près horizontale)."""
    return Vector((0, 0, 1)).rotation_difference(Vector(n).normalized())


def permis3(P):
    h = P["chapeau"]
    if h == "tricorne":
        return lambda v: v.y < 0.112 + 0.12 * v.z
    if h == "hautdeforme":
        return lambda v: v.y < 0.18
    if h == "largebord":
        return lambda v: v.y < 0.078
    if h in ("bandana", "bonnet"):
        c = COUPE[h]
        return lambda v: v.y < c(v) - 0.004
    return lambda v: True


def masque_barbe(p):
    p = Vector(p)
    if p.z < -0.04:
        return 0.0
    y_haut = -0.066 + 0.042 * _lisse((abs(p.x) - 0.07) / 0.08)   # la barbe suit la mâchoire, plus haut près des oreilles
    m = _lisse((y_haut - p.y) / 0.03 + 0.5) * _lisse((p.z + 0.03) / 0.05)
    mo = _lisse(1 - abs(p.x) / 0.042) * _lisse(1 - abs(p.y + 0.057) / 0.012) * _lisse((p.z - 0.1) / 0.03)
    m = max(m, mo)
    dl = (p.x / 0.034) ** 2 + ((p.y + 0.072) / 0.012) ** 2
    return m * _lisse((dl - 1.0) / 0.6)


def forme_tete(P):
    vis, age = P["visage"], P["age"]
    a, b, c = TETE["a"], TETE["b"], TETE["c"]
    n, menton = 2.7, 0.12
    if vis == "ovale":
        n, menton = 2.35, 0.16
    elif vis == "carre":
        n, menton = 3.4, 0.03
        a *= 1.03
    elif vis == "long":
        a, b, n, menton = a * 0.93, b * 1.1, 2.8, 0.1
    elif vis == "anguleux":
        n, menton = 2.6, 0.3
    if age == "jeune":
        b *= 0.97
        menton += 0.04
    V, F = forme_sphere(1.0, 72, 54)
    out = []
    for x, y, z in V:
        px = a * math.copysign(abs(x) ** (2 / n), x)
        py = b * math.copysign(abs(y) ** (2 / max(2.0, n - 0.3)), y)
        pz = c * math.copysign(abs(z) ** (2 / n), z)
        if py < 0:
            t = _lisse(-py / b)
            px *= 1 - menton * t * t
            pz *= 1 - 0.4 * menton * t * t
        p = Vector((px, py, pz))
        for sx in (-1, 1):   # des joues un peu pleines
            d = (p - Vector((sx * 0.1, -0.06, 0.11)))
            p += Vector((sx * 0.004, 0, 0.006)) * math.exp(-(d.x / 0.05) ** 2 - (d.y / 0.04) ** 2 - (d.z / 0.05) ** 2)
        out.append(tuple(p))
    return out, F


def creer_tete(P, parent, p, r=(0, 0, 0)):
    g = vide("tete", parent, p, r)
    V, F = forme_tete(P)
    bm = bmesh.new()
    vs = [bm.verts.new(v) for v in V]
    for f in F:
        try:
            bm.faces.new([vs[i] for i in f])
        except ValueError:
            pass
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-6)
    bmesh.ops.dissolve_degenerate(bm, dist=1e-7, edges=bm.edges)
    bm.normal_update()
    haut = max(bm.verts, key=lambda v: v.co.y)
    if haut.normal.y < 0:
        bmesh.ops.reverse_faces(bm, faces=bm.faces)
        bm.normal_update()
    bm.verts.index_update()
    bvh = BVHTree.FromBMesh(bm)
    me = bpy.data.meshes.new("tete")
    bm.to_mesh(me)
    ob = bpy.data.objects.new("tete", me)
    COLL.objects.link(ob)
    ob.parent = g
    me.materials.append(mat(P["peau"], "peau"))
    for poly in me.polygons:
        poly.use_smooth = True
    s = ob.modifiers.new("lisse", "SUBSURF")
    s.levels = 1
    s.render_levels = 2

    def rayon(o, d):
        d = Vector(d).normalized()
        loc, nrm, idx, dist = bvh.ray_cast(Vector(o), d)
        if loc is None:
            return Vector(o) + d * 0.15, d
        if nrm.dot(d) < 0:
            nrm = -nrm
        return loc, nrm

    def surf(th, ph, lift=0.0):
        loc, n = rayon(O_TETE, _dir(th, ph))
        return loc + n * lift

    def face(x, y, lift=0.0):
        loc, n = rayon((x, y, -0.03), (0, 0, 1))
        return loc + n * lift, n

    T = dict(g=g, bm=bm, bvh=bvh, surf=surf, face=face, rayon=rayon, P=P)
    for sx in (-1, 1):
        if sx < 0 and "cacheoeil" in P["marques"]:
            cache_oeil(T)
            continue
        oeil_pop(T, sx)
    sourcils_pop(T)
    nez_pop(T)
    bouche_pop(T)
    oreilles_pop(T)
    for sx in (-1, 1):
        h, nn = face(sx * 0.108, -0.05)
        o = objet("joue", forme_disque(0.075), mat_joue(), g, tuple(h + nn * 0.0015), q=viser(nn), sub=0)
        o.scale = (0.4, 0.4, 0.4)
    if P["age"] == "vieux":
        rides_pop(T)
    if "cicatrice" in P["marques"]:
        cicatrice_pop(T)
    return T


def oeil_pop(T, sx):
    P = T["P"]
    typ = P["yeux"]
    x, y = sx * 0.066, -0.012
    noir = mat("#121014", "oeil")
    k = 1.12 if P["age"] == "jeune" else 1.0
    rx, ry = {"ronds": (0.024, 0.029), "amande": (0.029, 0.021), "plisses": (0.027, 0.009)}[typ]
    tilt = sx * 0.22 if typ == "amande" else 0.0
    if P["expression"] == "feroce":
        ry *= 0.85
    hit, n = T["face"](x, y)
    objet("oeil", forme_sphere(1, 32, 16, ech=(rx * k, ry * k, 0.012)), noir, T["g"], tuple(hit - n * 0.003), q=viser2(n) @ Quaternion((0, 0, 1), tilt), sub=2)
    if typ != "plisses":
        h, nn = T["face"](x - 0.008 * k, y + ry * 0.42 * k)
        sphere(T["g"], "#ffffff", "ongle", tuple(h + nn * 0.008), 0.0042 * k, sub=1)


def cache_oeil(T):
    hit, n = T["face"](-0.066, -0.012)
    objet("cache-oeil", forme_sphere(1, 32, 16, ech=(0.036, 0.038, 0.011)), mat("#1a1418", "cuir"), T["g"], tuple(hit + n * 0.003), q=viser2(n), sub=2)
    reperes = [(-0.42, -0.012), (0.0, 0.05), (0.55, 0.075), (1.57, 0.07), (3.14, 0.04), (-1.57, 0.02), (-0.9, 0.005)]
    R = sorted(reperes)
    ext = [(R[-1][0] - TAU, R[-1][1])] + R + [(R[0][0] + TAU, R[0][1])]

    def y_de(u):
        u = (u + math.pi) % TAU - math.pi
        for (u0, y0), (u1, y1) in zip(ext, ext[1:]):
            if u0 <= u <= u1:
                return y0 + (y1 - y0) * _lisse((u - u0) / max(1e-6, u1 - u0))
        return 0.04

    pts = []
    for k in range(56):
        u = TAU * k / 56
        y = y_de(u)
        loc, nn = T["rayon"](O_TETE, (math.sin(u), (y - O_TETE.y) / 0.16, math.cos(u)))
        pts.append(tuple(loc + nn * 0.0035))
    courbe("laniere", pts, 0.0042, mat("#1a1418", "cuir"), T["g"], ferme=True)


def sourcils_pop(T):
    P = T["P"]
    typ, expr = P["sourcils"], P["expression"]
    rad = {"fins": 0.0065, "epais": 0.0105, "broussailleux": 0.0125}[typ]
    brins = []
    rnd = random.Random(3)
    for sx in (-1, 1):
        pts, rr = [], []
        for k in range(7):
            u = k / 6
            x = sx * (0.04 + 0.06 * u)
            pente = {"feroce": -0.017 * (1 - u), "sourire": 0.004, "rieur": 0.007, "serieux": -0.004 * (1 - u)}[expr]
            y = 0.03 + 0.008 * math.sin(math.pi * (0.2 + 0.8 * u)) + pente
            hit, nn = T["face"](x, y)
            pts.append(hit + nn * rad * 0.5)
            rr.append(rad * (1.0 - 0.45 * u))
        brins.append((pts, rr))
        if typ == "broussailleux":
            for k in range(10):
                u = rnd.uniform(0, 1)
                x = sx * (0.04 + 0.06 * u)
                y = 0.03 + 0.008 * math.sin(math.pi * (0.2 + 0.8 * u)) + rnd.uniform(-0.004, 0.008)
                hit, nn = T["face"](x, y)
                d = Vector((sx * rnd.uniform(0.2, 1.0), rnd.uniform(0.3, 0.9), 0.3)).normalized()
                p0 = hit + nn * 0.005
                brins.append(([p0, p0 + d * 0.008 + nn * 0.002, p0 + d * 0.016], [0.004, 0.003, 0.0015]))
    courbes("sourcils", brins, mat(sombre(P["cheveux"], 0.85), "cheveux"), T["g"])


def nez_pop(T):
    P = T["P"]
    t = P["nez"]
    cn = melange(P["peau"], "#d07070", 0.12)
    g = T["g"]
    if t == "crochu":
        pts = [T["face"](0, y, l)[0] for y, l in ((-0.012, 0.002), (-0.028, 0.013), (-0.043, 0.014), (-0.05, 0.005))]
        objet("nez", forme_loft(pts, [(0.008, 0.008), (0.011, 0.01), (0.011, 0.009), (0.008, 0.006)], 16, 2.2), mat(cn, "peau"), g, sub=2)
        return
    y, r, ech, dx = {"droit": (-0.034, 0.013, (1, 0.85, 0.9), 0.0), "gros": (-0.036, 0.02, (1.15, 0.9, 0.85), 0.0),
                     "retrousse": (-0.03, 0.012, (1, 0.8, 1.0), 0.0), "casse": (-0.034, 0.013, (1, 0.85, 0.9), 0.006)}[t]
    hit, n = T["face"](dx, y)
    sphere(g, cn, "peau", tuple(hit + n * r * 0.35 + Vector((0, 0.003 if t == "retrousse" else 0, 0))), r, ech, sub=2)
    if t == "casse":
        h2, n2 = T["face"](0.002, -0.018)
        sphere(g, cn, "peau", tuple(h2 + n2 * 0.002), 0.008, (1, 1.2, 0.7), sub=1)


def bouche_pop(T):
    P = T["P"]
    expr = P["expression"]
    coin = dict(sourire=0.007, serieux=0.0, feroce=-0.006, rieur=0.009)[expr]
    ouv = dict(sourire=0.0, serieux=0.0, feroce=0.007, rieur=0.013)[expr]
    W = dict(sourire=0.028, serieux=0.013, feroce=0.026, rieur=0.032)[expr]
    cy = -0.072
    trait = mat("#4a2226", "levre")
    hautes, basses, ys = [], [], []
    for k in range(11):
        u = -1 + 2 * k / 10
        x = u * W
        yu = cy + coin * u * u + 0.5 * ouv * (1 - u * u)
        yl = cy + coin * u * u - ouv * (1 - u * u)
        pu, nu = T["face"](x, yu)
        pl, nl = T["face"](x, yl)
        hautes.append(pu + nu * 0.0008)
        basses.append(pl + nl * 0.0008)
        ys.append((x, yu, nu))
    brins = [(hautes, [0.0026] * 11)]
    if ouv > 0:
        brins.append((basses, [0.0026] * 11))
        V, F = [], []
        for k in range(11):
            V.append(tuple(hautes[k] - ys[k][2] * 0.002))
            V.append(tuple(basses[k] - ys[k][2] * 0.002))
        for k in range(10):
            F.append((2 * k, 2 * k + 1, 2 * k + 3, 2 * k + 2))
        objet("bouche", (V, F), mat("#3a1216", "pupille"), T["g"], sub=1)
        h = min(0.007, ouv * 0.6)
        for k in range(-2, 3):
            x = k * 0.0085
            u = x / W
            yu = cy + coin * u * u + 0.5 * ouv * (1 - u * u)
            p, nn = T["face"](x, yu - h / 2 - 0.0016)
            or_ = "dent" in P["bijoux"] and k == 1
            objet("dent", forme_boite(0.0078, h, 0.003), mat("#d9a441" if or_ else "#f4efe4", "laiton" if or_ else "ongle"), T["g"], tuple(p - nn * 0.0012), q=viser2(nn), sub=0, biseau=0.0012)
    courbes("bouche-trait", brins, trait, T["g"])


def oreilles_pop(T):
    P = T["P"]
    peau = P["peau"]
    for sx in (-1, 1):
        hit, n = T["rayon"]((0.0, -0.012, -0.004), (sx, 0, 0))
        e = vide("oreille", T["g"], tuple(hit), (0, -sx * 0.2, 0))
        sphere(e, peau, "peau", (sx * 0.004, 0, 0), 0.034, (0.36, 1.0, 0.72), sub=2)
        sphere(e, sombre(peau, 0.8), "peau", (sx * 0.0085, 0.0, 0.002), 0.02, (0.22, 0.72, 0.52))
        if "boucle" in P["bijoux"]:
            anneau(e, "#d9a441", "laiton", (sx * 0.008, -0.04, 0.004), 0.012, 0.003, r=(0, math.pi / 2, 0))


def rides_pop(T):
    P = T["P"]
    pc = mat(sombre(P["peau"], 0.72), "levre")
    brins = []
    for y in (0.095, 0.11):
        pts = [T["face"](x, y + 0.003 * math.cos(x / 0.04 * 1.5), 0.0005)[0] for x in [-0.04 + 0.08 * k / 6 for k in range(7)]]
        brins.append((pts, [0.0018] * 7))
    for sx in (-1, 1):
        for dy in (-0.008, 0.004):
            p0 = T["face"](sx * 0.1, -0.012 + dy, 0.0005)[0]
            p1 = T["face"](sx * 0.116, -0.012 + dy * 1.8, 0.0005)[0]
            brins.append(([p0, p0.lerp(p1, 0.5), p1], [0.0016, 0.0015, 0.001]))
        pts = [T["face"](sx * (0.02 + 0.014 * t), -0.044 - 0.026 * t, 0.0005)[0] for t in [k / 5 for k in range(6)]]
        brins.append((pts, [0.0018] * 6))
    courbes("rides", brins, pc, T["g"])


def cicatrice_pop(T):
    P = T["P"]
    pts = [T["face"](x, y, 0.0012)[0] for x, y in [(0.048, 0.05), (0.058, 0.025), (0.068, 0.0), (0.078, -0.025), (0.088, -0.045)]]
    brins = [(pts, [0.004, 0.0048, 0.005, 0.0046, 0.0034])]
    for t in (0.2, 0.45, 0.7, 0.9):
        i = min(len(pts) - 2, int(t * (len(pts) - 1)))
        p = pts[i].lerp(pts[i + 1], t * (len(pts) - 1) - i)
        d = (pts[i + 1] - pts[i]).normalized()
        nn = (p - O_TETE).normalized()
        cc = d.cross(nn).normalized()
        brins.append(([p - cc * 0.009, p + nn * 0.002, p + cc * 0.009], [0.0019, 0.0022, 0.0019]))
    courbes("cicatrice", brins, mat(melange(P["peau"], "#9a4040", 0.55), "levre"), T["g"])


def creer_pirate3(choix, cadre, buste=False):
    P = dict(DEFAUT3, **choix)
    if not P["doublure"]:
        P["doublure"] = sombre(P["manteauCouleur"], 0.5)
    S = squelette(P)
    S["avant"], S["main"] = 0.72, 1.3
    W = S["W"]
    g = vide("pirate", cadre, r=(math.pi / 2, 0, 0))   # debout sur Y (three.js) -> debout sur Z (Blender)
    gc = vide("corps", g)
    gc.scale = ECRASE
    M = Matrix.Diagonal(ECRASE)
    fil = melange(P["manteauCouleur"], "#e8dcc0", 0.5)
    chemise_m = mat_rayures("#f2ede2", "#24345e", 0.07) if P["haut"] == "mariniere" else mat(P["chemise"], "lin")
    torse = anneaux_torse(S)
    if not buste:
        bassin = [(S["hip"] - 0.1, S["A_h"] * 0.8, S["B_h"] * 0.82, 2.4, 0, 0)] + [r for r in torse if r[0] <= S["y_w"] + 1e-6]
        bassin[-1] = (S["y_w"] + 0.012,) + tuple(bassin[-1][1:])
        objet("bassin", forme_anneaux(bassin, 48, ferme_bas=True), mat(P["pantalonCouleur"], "tissu"), gc, sub=2)
        jambes3(gc, P, S)
    haut_t = [r for r in torse if r[0] > S["y_w"]]
    chemise_an = [(S["y_w"] - 0.012,) + tuple(interp_anneau(torse, S["y_w"])[1:])] + haut_t + [(S["y_n"] + 0.012, 0.062 * W, 0.058 * W, 2, 0, -0.02)]
    if buste:
        chemise_an = couper(chemise_an, S["y_c"] - 0.08)
    objet("chemise", forme_anneaux(chemise_an, 64, plis=plis_tissu(0.04, S["y_w"] + 0.16, S["y_w"]), ferme_haut=True, ferme_bas=buste), chemise_m, gc, sub=2)
    wn = W ** 0.6
    objet("cou", forme_anneaux([(S["y_n"] - 0.03, 0.07 * wn, 0.066 * wn, 2.1, 0, -0.02), (S["y_n"] + 0.06, 0.066 * wn, 0.062 * wn, 2.1, 0, -0.02), (S["y_n"] + 0.14, 0.064 * wn, 0.06 * wn, 2.0, 0, -0.02)], 32), mat(P["peau"], "peau"), gc, sub=2)
    if P["haut"] == "chemise":
        r0 = interp_anneau(chemise_an, S["y_n"] - 0.008)
        r1 = interp_anneau(chemise_an, S["y_n"] - 0.1)
        zf0, zf1 = r0[5] + r0[2] + 0.003, r1[5] + r1[2] + 0.003
        objet("encolure", ([(-0.045, S["y_n"] - 0.008, zf0), (0.045, S["y_n"] - 0.008, zf0), (0, S["y_n"] - 0.11, zf1)], [(0, 1, 2)]), mat(P["peau"], "peau"), gc, sub=0, epais=0.002)
        for k in range(3):
            y = S["y_n"] - 0.032 - k * 0.024
            rk = interp_anneau(chemise_an, y)
            z = rk[5] + rk[2] + 0.007
            l = 0.065 - k * 0.013
            for sx in (-1, 1):
                cylindre(gc, "#6b4529", "cuir", (0, y, z), 0.004, 0.004, l, r=(0, 0, math.pi / 2 + sx * 0.5), biseau=0.001)

    def vers_g(prise):
        if prise is None:
            return None
        M3 = M.to_3x3()
        return dict(prise=M3 @ prise["prise"], D=(M3 @ prise["D"]).normalized(), Th=(M3 @ prise["Th"]).normalized(), Pn=prise["Pn"])

    if not buste:
        ceinture3(gc, P, S)
        arme = P["arme"]
        pose_d = "long" if arme in LONGUES else ("arme" if arme else "repos")
        pose_g = "arme" if arme == "deuxpistolets" and not P["crochet"] else "repos"
        prise_d = vers_g(bras3(gc, P, S, 1, pose_d, chemise_m))
        prise_g = vers_g(bras3(gc, P, S, -1, pose_g, chemise_m))
        if arme == "deuxpistolets":
            tenir(g, "pistolet", prise_d)
            if prise_g is not None:
                tenir(g, "pistolet", prise_g)
        elif arme and prise_d is not None:
            tenir(g, arme, prise_d)
    else:
        for sx in (-1, 1):
            Sh = Vector((sx * S["xs"], S["y_s"] - 0.035, -0.005))
            m_ = mat(P["manteauCouleur"], "tissu") if P["manteau"] in ("long", "court") else chemise_m
            o = sphere(gc, P["chemise"], "lin", tuple(Sh), (0.082 if P["manteau"] in ("long", "court") else 0.072) * W ** 0.8, sub=2)
            o.data.materials[0] = m_
            objet("bras", forme_loft([Sh, Sh + Vector((sx * 0.03, -0.14, -0.01))], [(0.07 * W, 0.068 * W), (0.066 * W, 0.064 * W)], 24, 2.3), m_, gc, sub=2)
    an_m = manteau3(gc, P, S, fil, buste)
    if P["cape"]:
        cape3(gc, P, S)
    if P["bandouliere"] and not buste:
        bandouliere3(gc, P, S, an_m)
    if "collier" in P["bijoux"]:
        collier3(gc, P, S)
    y_tete = S["y_n"] * ECRASE[1] + 0.07 + TETE["b"] * TETE_K * 0.9
    T = creer_tete(P, g, (0, y_tete, 0.0), (0.03, P.get("rot_tete", 0.0), 0.0))
    coiffure3(T, P)
    barbe3(T, P)
    chapeau3(T, P)
    T["g"].scale = (TETE_K, TETE_K, TETE_K)
    T["bm"].free()
    return g


PIRATES["editeur"]["cible"] = 0.98
for _n in PIRATES:
    PIRATES[_n].setdefault("cible", 1.0)


def rendre(nom):
    sc = scene_neuve()
    if nom in PIRATES:
        d = PIRATES[nom]
        cadre = vide("cadre", None, r=(0, 0, d["rot"]))
        creer_pirate3(d["choix"], cadre)
        if d.get("socle"):
            socle()
        studio3(sol_z=-0.19 if d.get("socle") else 0.0)
        L, H = d.get("taille", (900, 880))
        camera(d.get("distance", 6.2), d.get("cible", 1.0), L, H)
        sc.render.filepath = os.path.join(SORTIE, f"pirate-{nom}.png")
    else:
        sorte, rot, items = PLANCHES[nom]
        n = len(items)
        if sorte == "buste":
            pas = 1.6 if nom == "chapeaux" else 1.1
            for i, ch in enumerate(items):
                cadre = vide("cadre", None, (i * pas, 0, 0), (0, 0, rot))
                creer_pirate3(dict(BUSTE, **ch), cadre, buste=True)
            haut = 2.3 if nom == "chapeaux" else 1.8
            cx, cz = (n - 1) * pas / 2, (1.68 if nom == "chapeaux" else 1.5)
            studio3(cx, cz, 1.8 * pas / 1.1, sol_z=-10)
            camera_ortho(cx, cz, n * pas, int(n * 330), int(330 * haut / pas), 0.3)
        elif sorte == "corps":
            pas = 1.6 if nom == "genre" else 1.12
            for i, ch in enumerate(items):
                cadre = vide("cadre", None, (i * pas, 0, 0), (0, 0, rot))
                creer_pirate3(dict(CORPS, **ch), cadre)
            cx = (n - 1) * pas / 2
            studio3(cx, 1.0, 2.0 * pas / 1.12)
            if nom == "genre":
                camera_ortho(cx, 1.16, n * pas, int(n * 400), 640, 0.6)
            else:
                camera_ortho(cx, 1.02, n * pas, int(n * 320), 680, 0.6)
        else:
            pas = 0.5
            for i, nm in enumerate(items):
                cadre = vide("cadre", None, (i * pas, 0, 0), (math.pi / 2, 0, 0))
                noms = ["pistolet", "pistolet"] if nm == "deuxpistolets" else [nm]
                for j, nm2 in enumerate(noms):
                    a = vide("arme", cadre)
                    prise, ech = construire_arme(a, nm2)
                    rot_y = math.pi / 2 if nm2 in ("pistolet", "longuevue", "mousquet") else 0.0
                    dy = (0.2 * j - 0.1) if nm == "deuxpistolets" else 0.0
                    a.matrix_basis = Matrix.Translation((0.0, 0.85 + dy, 0.0)) @ Matrix.Rotation(rot_y, 4, "Y") @ Matrix.Scale(ech, 4) @ Matrix.Translation(-prise)
            cx = (n - 1) * pas / 2
            studio3(cx, 1.1, 2.0)
            camera_ortho(cx, 1.1, n * pas, int(n * 260), 860, 0.4)
        sc.render.filepath = os.path.join(SORTIE, f"planche-{nom}.png")
    t = time.time()
    bpy.ops.render.render(write_still=True)
    return round(time.time() - t, 1)


# ================================================================ v4 : homme / femme
DEFAUT3["genre"] = "homme"
_squelette_v3 = squelette
_anneaux_torse_v3 = anneaux_torse
_forme_tete_v4 = forme_tete
_creer_tete_v4 = creer_tete
_bouche_pop_v4 = bouche_pop
_sourcils_pop_v4 = sourcils_pop


def squelette(P):
    S = _squelette_v3(P)
    S["femme"] = P.get("genre") == "femme"
    if S["femme"]:
        # épaules et taille plus fines, hanches un peu plus larges
        S["xs"] *= 0.86
        S["A_c"] *= 0.86
        S["A_w"] *= 0.78
        S["B_w"] *= 0.9
        S["A_h"] *= 1.12
        S["B_h"] *= 1.06
    return S


def anneaux_torse(S, d=0.0, db=None):
    R = _anneaux_torse_v3(S, d, db)
    if not S.get("femme"):
        return R
    out = []
    for r in R:
        y = r[0]
        if abs(y - S["y_c"]) < 1e-6:
            out.append((S["y_c"] - 0.07, r[1] * 0.95, r[2] * 0.94) + tuple(r[3:5]) + (r[5],))
            out.append(r[:5] + (r[5] + 0.018,))          # une poitrine discrète
        elif abs(y - (S["y_c"] + 0.08)) < 1e-6:
            out.append(r[:5] + (r[5] + 0.01,))
        else:
            out.append(r)
    return sorted(out, key=lambda r: r[0])


def forme_tete(P):
    if P.get("genre") != "femme":
        return _forme_tete_v4(P)
    P2 = dict(P)
    V, F = _forme_tete_v4(P2)
    out = []
    for x, y, z in V:   # un menton un peu plus fin, des joues plus douces
        if y < 0:
            t = _lisse(-y / TETE["b"])
            x *= 1 - 0.07 * t * t
        out.append((x, y, z))
    return out, F


def creer_tete(P, parent, p, r=(0, 0, 0)):
    T = _creer_tete_v4(P, parent, p, r)
    if P.get("genre") == "femme":
        for sx in (-1, 1):
            if sx < 0 and "cacheoeil" in P["marques"]:
                continue
            cils_pop(T, sx)
    return T


def cils_pop(T, sx):
    """Des cils peints : le bord du haut de l'œil, et trois petits cils vers l'extérieur."""
    P = T["P"]
    typ = P["yeux"]
    k = 1.12 if P["age"] == "jeune" else 1.0
    rx, ry = {"ronds": (0.024, 0.029), "amande": (0.029, 0.021), "plisses": (0.027, 0.009)}[typ]
    rx, ry = rx * k, ry * k
    x0, y0 = sx * 0.066, -0.012
    tilt = sx * 0.22 if typ == "amande" else 0.0
    noir = mat("#121014", "oeil")
    bord = []
    for i in range(9):
        a = math.pi * (0.08 + 0.84 * i / 8)
        dx, dy = math.cos(a) * rx * 1.08, math.sin(a) * ry * 1.12
        dx, dy = dx * math.cos(tilt) - dy * math.sin(tilt), dx * math.sin(tilt) + dy * math.cos(tilt)
        bord.append(T["face"](x0 + dx, y0 + dy, 0.0025)[0])
    brins = [(bord, [0.0032] * 9)]
    ext = bord[0] if sx > 0 else bord[-1]
    for j in range(3):
        a = 0.25 + 0.35 * j
        d = Vector((sx * math.cos(a), math.sin(a), 0.25)).normalized()
        base = bord[min(8, j)] if sx > 0 else bord[max(0, 8 - j)]
        brins.append(([base, base + d * 0.006, base + d * 0.012 + Vector((0, 0.003, 0))], [0.0026, 0.0018, 0.0008]))
    courbes("cils", brins, noir, T["g"])


def bouche_pop(T):
    _bouche_pop_v4(T)
    P = T["P"]
    if P.get("genre") == "femme":
        # des lèvres peintes, rose foncé
        for ob in T["g"].children:
            if ob.name.startswith("bouche-trait"):
                ob.data.materials[0] = mat(melange(P["peau"], "#b0435a", 0.75), "levre")
                ob.data.bevel_depth *= 1.25


def sourcils_pop(T):
    if T["P"].get("genre") == "femme":
        P = dict(T["P"])
        T2 = dict(T)
        P["sourcils"] = {"epais": "fins", "broussailleux": "epais"}.get(P["sourcils"], "fins")
        T2["P"] = P
        return _sourcils_pop_v4(T2)
    return _sourcils_pop_v4(T)


_creer_pirate3_v4 = creer_pirate3


def creer_pirate3(choix, cadre, buste=False):
    g = _creer_pirate3_v4(choix, cadre, buste)
    return g


PLANCHES["genre"] = ("corps", 0.22, [dict(genre="homme"), dict(genre="femme", coiffure="longs"),
                                     dict(genre="homme", manteau="long", chapeau="tricorne", chapeauCouleur="#231d2e", barbe="3jours"),
                                     dict(genre="femme", manteau="long", manteauCouleur="#6d1b3a", chapeau="tricorne", chapeauCouleur="#231d2e", coiffure="queue", plume="#efe7d6")])
PIRATES["perle"]["choix"]["genre"] = "femme"
PIRATES["lanterne"]["choix"]["genre"] = "femme"


if __name__ == "__main__":
    bilan = {}
    for nom in (QUI or list(PIRATES) + list(PLANCHES)):
        try:
            bilan[nom] = rendre(nom)
        except Exception:
            import traceback
            bilan[nom] = "erreur : " + traceback.format_exc()[-1500:]
        with open(os.path.join(SORTIE, "bilan.json"), "w", encoding="utf-8") as f:
            json.dump(bilan, f, ensure_ascii=False, indent=1)
