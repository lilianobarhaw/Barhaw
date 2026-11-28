# Les fruits du démon de Barhaw, première vague. Chaque fruit est INVENTÉ (aucun dessin existant n'est repris) : une idée
# par pouvoir, modelée et animée ici.
#   · feu      : une lanterne. Une cosse en dentelle de charbon (comme la cage d'un amour-en-cage), un cœur de lave qui
#                l'éclaire du dedans, la queue qui brûle comme une mèche, des flammes qui passent entre les mailles.
#   · foudre   : une bogue d'orage. Une coque bleu nuit en plaques, une pique par plaque (pointe d'or), l'éclair qui court
#                dans les joints et qui saute d'une pique à l'autre.
#   · explosion: la grenade de charbon de l'essai (barhaw_fruit_essai.py).
# Dans Blender :  import barhaw_fruits_v1 as F ; F.construire("feu") ; F.tour("feu")
# tour() rend le fruit qui tourne sur fond transparent (rendus/fruits/<id>/000.png…), fait vivre ce qui doit vivre à
# chaque image (anim), puis range les images dans rendus/fruits/<id>.zip. Rien d'autre n'est touché dans la scène : les
# autres collections, la caméra, le monde et les réglages sont remis comme avant.
import bpy, math, os, json, time, zipfile
import numpy as np
from mathutils import Vector
import barhaw_fruit_essai as E

PI = math.pi
DOSSIER = E.DOSSIER
PREFIXE = "br_f_"  # les collections : br_f_feu, br_f_foudre…


# ---------- les outils ----------
def tube(P, r, cotes=6):
    """Un tuyau le long des points P (n, 3) ; r : un rayon, ou un par point. Renvoie V, F (des quadrilatères)."""
    P = np.asarray(P, np.float64)
    n = len(P)
    r = np.broadcast_to(np.asarray(r, np.float64), (n,))
    T = np.gradient(P, axis=0)
    T /= np.linalg.norm(T, axis=1, keepdims=True) + 1e-12
    a = np.cross(T[0], (0.31, 0.23, 0.92))
    if np.linalg.norm(a) < 1e-3:
        a = np.cross(T[0], (1.0, 0, 0))
    a /= np.linalg.norm(a)
    A = [a]
    for i in range(1, n):  # le repère suit la courbe sans se tordre
        a = A[-1] - T[i] * np.dot(A[-1], T[i])
        a /= np.linalg.norm(a) + 1e-12
        A.append(a)
    A = np.array(A)
    B = np.cross(T, A)
    ang = np.arange(cotes) * 2 * PI / cotes
    V = (P[:, None, :] + r[:, None, None] * (np.cos(ang)[None, :, None] * A[:, None, :] + np.sin(ang)[None, :, None] * B[:, None, :])).reshape(-1, 3)
    i = np.arange(n - 1)[:, None] * cotes
    j = np.arange(cotes)[None, :]
    j2 = (j + 1) % cotes
    F = np.stack([i + j, i + j2, i + cotes + j2, i + cotes + j], -1).reshape(-1, 4)
    return V, F


def joindre(parts):
    """[(V, F, {attribut: valeurs})…] → V, F, attributs (toutes les faces ont le même nombre de côtés)."""
    Vs, Fs, A, n = [], [], {}, 0
    for V, F, at in parts:
        Vs.append(V)
        Fs.append(np.asarray(F, np.int64) + n)
        for k, v in at.items():
            A.setdefault(k, []).append(np.broadcast_to(np.asarray(v, np.float64), (len(V),)))
        n += len(V)
    return np.concatenate(Vs), np.concatenate(Fs), {k: np.concatenate(v) for k, v in A.items()}


def directions(n, graine=0, flou=0.35):
    """n directions bien réparties sur la sphère (un peu bousculées si graine)."""
    i = np.arange(n) + 0.5
    z = 1 - 2 * i / n
    a = i * PI * (3 - math.sqrt(5))
    r = np.sqrt(1 - z * z)
    D = np.stack([r * np.cos(a), r * np.sin(a), z], 1)
    if graine:
        D = D + np.random.default_rng(graine).normal(0, flou / math.sqrt(n), D.shape)
        D /= np.linalg.norm(D, axis=1, keepdims=True)
    return D


def remplacer(coll, nom, V, F, mat, attributs=None, doux=True):
    """Pose (ou refait) l'objet nom de la collection : pour ce qui change à chaque image."""
    o = coll.objects.get(nom)
    rot = tuple(o.rotation_euler) if o else (0.0, 0.0, 0.0)
    if o:
        me = o.data
        bpy.data.objects.remove(o, do_unlink=True)
        if me and me.users == 0:
            bpy.data.meshes.remove(me)
    o = E.objet(coll, nom, V, F, mat, attributs, doux)
    o.rotation_euler = rot
    return o


def _temps(nt):
    """Le nœud « anim_t » d'une matière : le temps de la boucle (0 → 1), réglé à chaque image par tour()."""
    v = nt.nodes.new("ShaderNodeValue")
    v.name = v.label = "anim_t"
    v.outputs[0].default_value = 0.0
    return v.outputs[0]


def _bruit(nt, echelle, detail=4.0, w=None, vecteur=None, rugosite=0.55):
    b = nt.nodes.new("ShaderNodeTexNoise")
    if w is not None:
        b.noise_dimensions = "4D"
        if isinstance(w, (int, float)):
            b.inputs["W"].default_value = w
        else:
            nt.links.new(w, b.inputs["W"])
    b.inputs["Scale"].default_value = echelle
    b.inputs["Detail"].default_value = detail
    b.inputs["Roughness"].default_value = rugosite
    if vecteur is None:
        tc = nt.nodes.new("ShaderNodeTexCoord")
        vecteur = tc.outputs["Object"]
    nt.links.new(vecteur, b.inputs["Vector"])
    return b.outputs[0]


def _bruit_boucle(nt, echelle, detail, t, vitesse, decal=None, rugosite=0.55):
    """Un bruit qui change avec le temps t (0 → 1) et revient à son point de départ : la boucle se referme."""
    w1 = E._math(nt, "MULTIPLY", t, vitesse)
    w2 = E._math(nt, "MULTIPLY", E._math(nt, "SUBTRACT", t, 1.0), vitesse)
    if decal is not None:
        w1 = E._math(nt, "ADD", w1, decal)
        w2 = E._math(nt, "ADD", w2, decal)
    tc = nt.nodes.new("ShaderNodeTexCoord")
    a = _bruit(nt, echelle, detail, w=w1, vecteur=tc.outputs["Object"], rugosite=rugosite)
    b = _bruit(nt, echelle, detail, w=w2, vecteur=tc.outputs["Object"], rugosite=rugosite)
    return E._math(nt, "ADD", E._math(nt, "MULTIPLY", a, E._math(nt, "SUBTRACT", 1.0, t)), E._math(nt, "MULTIPLY", b, t))


def _shader(nt, genre):
    return nt.nodes.new(genre)


def _melange(nt, f, a, b):
    """Mélange de deux matières (f : 0 = a, 1 = b)."""
    m = nt.nodes.new("ShaderNodeMixShader")
    if isinstance(f, (int, float)):
        m.inputs[0].default_value = f
    else:
        nt.links.new(f, m.inputs[0])
    nt.links.new(a, m.inputs[1])
    nt.links.new(b, m.inputs[2])
    return m.outputs[0]


# ---------- le fruit du Feu ----------
ECH_FEU = 0.80  # la lanterne, ramenée à la taille des autres fruits
HAUT_FEU = 0.10


def _lanterne(D):
    """Les points de la cosse pour des directions D : une goutte côtelée, la pointe en bas."""
    D = np.asarray(D, np.float64)
    t = np.arccos(np.clip(D[:, 2], -1, 1)) / PI
    az = np.arctan2(D[:, 1], D[:, 0])
    s = np.sin(PI * t)
    R = s ** 0.78 * (1 + 0.10 * (1 - t)) * (1 + 0.05 * np.cos(10 * az) * s)
    Z = 0.86 - 1.98 * t ** 1.22 + 0.10 * s
    return np.stack([R * np.cos(az), R * np.sin(az), Z], 1) * ECH_FEU + (0, 0, HAUT_FEU), t


def _slerp(a, b, k):
    w = np.arccos(np.clip(np.dot(a, b), -1, 1))
    if w < 1e-6:
        return np.repeat(a[None], len(k), 0)
    return (np.sin((1 - k) * w)[:, None] * a + np.sin(k * w)[:, None] * b) / math.sin(w)


def mat_cosse():
    m, nt = E._mat("br_f_cosse")
    sortie = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    nt.links.new(bsdf.outputs[0], sortie.inputs[0])
    t = _temps(nt)
    chaud, alea = E._attr(nt, "chaud"), E._attr(nt, "alea")
    grain = _bruit(nt, 38.0, 5.0)
    souffle = _bruit_boucle(nt, 2.2, 2.0, t, 3.0)  # la braise respire
    nt.links.new(E._mel(nt, grain, (0.010, 0.007, 0.006), (0.035, 0.016, 0.010)), bsdf.inputs["Base Color"])
    E._regler(bsdf, "Roughness", 0.62)
    braise = E._math(nt, "MULTIPLY", E._math(nt, "POWER", chaud, 2.0), E._math(nt, "ADD", 0.20, E._math(nt, "MULTIPLY", souffle, 1.3)))
    braise = E._math(nt, "MULTIPLY", braise, E._math(nt, "ADD", 0.35, E._math(nt, "MULTIPLY", alea, 1.0)))
    coul = E._rampe(nt, [(0.0, (0.75, 0.03, 0.0)), (0.45, (1.0, 0.16, 0.008)), (1.0, (1.0, 0.50, 0.07))])
    nt.links.new(braise, coul.inputs[0])
    nt.links.new(coul.outputs[0], bsdf.inputs["Emission Color"])
    nt.links.new(E._math(nt, "MULTIPLY", braise, 3.4), bsdf.inputs["Emission Strength"])
    bosse = nt.nodes.new("ShaderNodeBump")
    bosse.inputs["Strength"].default_value = 0.35
    bosse.inputs["Distance"].default_value = 0.01
    nt.links.new(grain, bosse.inputs["Height"])
    nt.links.new(bosse.outputs[0], bsdf.inputs["Normal"])
    return m


def mat_voile():
    """Les restes de peau entre les mailles : un papier brûlé, troué, que le cœur éclaire par transparence."""
    m, nt = E._mat("br_f_voile")
    sortie = nt.nodes.new("ShaderNodeOutputMaterial")
    alea = E._attr(nt, "alea")
    trous = _bruit(nt, 9.0, 6.0)
    fin = _bruit(nt, 46.0, 3.0)
    papier = _shader(nt, "ShaderNodeBsdfDiffuse")
    nt.links.new(E._mel(nt, fin, (0.020, 0.010, 0.007), (0.070, 0.028, 0.012)), papier.inputs[0])
    jour = _shader(nt, "ShaderNodeBsdfTranslucent")
    nt.links.new(E._mel(nt, alea, (0.70, 0.13, 0.015), (0.85, 0.26, 0.04)), jour.inputs[0])
    peau = _melange(nt, 0.42, papier.outputs[0], jour.outputs[0])
    vide = _shader(nt, "ShaderNodeBsdfTransparent")
    # troué là où le bruit est fort : des bords déchiquetés
    plein = E._borne(nt, E._math(nt, "MULTIPLY", E._math(nt, "SUBTRACT", 0.60, trous), 14.0))
    nt.links.new(_melange(nt, plein, vide.outputs[0], peau), sortie.inputs[0])
    return m


def mat_lave():
    """Le cœur : une boule de lave, sa croûte sombre et ses veines blanches de chaleur, qui bougent lentement."""
    m, nt = E._mat("br_f_lave")
    sortie = nt.nodes.new("ShaderNodeOutputMaterial")
    e = nt.nodes.new("ShaderNodeEmission")
    t = _temps(nt)
    gros = _bruit_boucle(nt, 2.4, 6.0, t, 2.0)
    fin = _bruit_boucle(nt, 9.0, 4.0, t, 3.0)
    v = E._math(nt, "ADD", E._math(nt, "MULTIPLY", gros, 0.78), E._math(nt, "MULTIPLY", fin, 0.22))
    coul = E._rampe(nt, [(0.0, (0.012, 0.002, 0.0)), (0.44, (0.30, 0.008, 0.0)), (0.55, (0.95, 0.10, 0.003)), (0.68, (1.0, 0.36, 0.03)), (0.86, (1.0, 0.80, 0.40))])
    nt.links.new(v, coul.inputs[0])
    nt.links.new(coul.outputs[0], e.inputs[0])
    force = E._math(nt, "ADD", 0.5, E._math(nt, "MULTIPLY", E._math(nt, "POWER", E._borne(nt, E._math(nt, "MULTIPLY", E._math(nt, "SUBTRACT", v, 0.40), 2.8)), 2.2), 9.0))
    nt.links.new(force, e.inputs[1])
    nt.links.new(e.outputs[0], sortie.inputs[0])
    return m


def mat_flamme():
    """Une flamme : blanche à la base, orange, rouge, puis rien ; « long » va de 0 (le pied) à 1 (la pointe)."""
    m, nt = E._mat("br_f_flamme")
    sortie = nt.nodes.new("ShaderNodeOutputMaterial")
    long_, alea = E._attr(nt, "long"), E._attr(nt, "alea")
    t = _temps(nt)
    e = nt.nodes.new("ShaderNodeEmission")
    coul = E._rampe(nt, [(0.0, (1.0, 0.78, 0.40)), (0.18, (1.0, 0.46, 0.05)), (0.50, (1.0, 0.15, 0.005)), (1.0, (0.42, 0.018, 0.0))])
    nt.links.new(long_, coul.inputs[0])
    nt.links.new(coul.outputs[0], e.inputs[0])
    nt.links.new(E._math(nt, "ADD", 0.9, E._math(nt, "MULTIPLY", E._math(nt, "POWER", E._math(nt, "SUBTRACT", 1.0, long_), 1.5), 3.4)), e.inputs[1])
    langue = _bruit_boucle(nt, 5.0, 3.0, t, 9.0, decal=alea)
    # pleine au pied, mangée vers la pointe
    plein = E._math(nt, "SUBTRACT", E._math(nt, "MULTIPLY", E._math(nt, "SUBTRACT", 1.0, E._math(nt, "POWER", long_, 1.6)), E._math(nt, "ADD", 0.55, E._math(nt, "MULTIPLY", langue, 0.9))), E._math(nt, "MULTIPLY", long_, 0.22))
    vide = _shader(nt, "ShaderNodeBsdfTransparent")
    nt.links.new(_melange(nt, E._borne(nt, E._math(nt, "MULTIPLY", plein, 1.25)), vide.outputs[0], e.outputs[0]), sortie.inputs[0])
    return m


def _flamme(pied, haut, large, phase, u, penche=(0.0, 0.0), cotes=9, rangs=16, tours=2):
    """Une langue de feu qui monte du pied : u (0 → 1) est le temps de la boucle ; elle ondule tours fois par boucle."""
    s = np.linspace(0, 1, rangs)
    onde1 = np.sin(2 * PI * (1.25 * s - tours * u) + phase)
    onde2 = np.cos(2 * PI * (0.9 * s - tours * u) + phase * 1.7)
    amp = large * 1.15 * s ** 1.5
    C = np.stack([pied[0] + penche[0] * s + amp * onde1, pied[1] + penche[1] * s + amp * onde2, pied[2] + haut * s * (1 + 0.06 * np.sin(2 * PI * tours * u + phase))], 1)
    r = np.where(s < 0.2, large * np.sqrt(np.maximum(s, 0) / 0.2), large * ((1 - s) / 0.8) ** 0.85) + 1e-4
    V, F = tube(C, r, cotes)
    return V, F, {"long": np.repeat(s, cotes), "alea": phase % 1.0}


def _feu_vivant(coll, u):
    """Ce qui bouge dans le fruit du Feu au temps u (0 → 1, la boucle se referme) : les flammes et les braises."""
    P = coll.get("_feu")
    if P is None:
        return
    parts = [_flamme(P["meche"], 0.72, 0.135, 0.3, u, cotes=10, rangs=20), _flamme(P["meche"], 0.46, 0.075, 2.1, u, cotes=8, rangs=16, tours=3)]
    for k, (x, y, z, h, l, ph, px, py) in enumerate(P["langues"]):
        parts.append(_flamme((x, y, z), h, l, ph, u, penche=(px, py), tours=2 + (k % 2)))
    V, F, at = joindre(parts)
    remplacer(coll, "br_f_feu_flammes", V, F, bpy.data.materials["br_f_flamme"], at)
    # les braises montent en tournant (chacune fait un ou deux tours de boucle : la boucle se referme)
    B = np.asarray(P["braises"])
    g = (B[:, 3] + u * B[:, 4]) % 1.0
    ray = B[:, 1] * (0.55 + 0.75 * g)
    ang = B[:, 0] + 2.2 * g + 0.6 * np.sin(2 * PI * (g + B[:, 3]))
    C = np.stack([ray * np.cos(ang), ray * np.sin(ang), -0.55 + 2.35 * g], 1)
    taille = B[:, 2] * np.sin(PI * np.clip(g, 0, 1)) ** 0.6
    V0, F0 = E._ico(1)
    places = [(C[k], (0, 0, 1.0), (taille[k],) * 3, 0.0, B[k, 5]) for k in range(len(B)) if taille[k] > 0.002]
    if places:
        V, F, A = E.semer((V0, F0), places)
        remplacer(coll, "br_f_feu_braises", V, F, bpy.data.materials["br_f_braise"], {"alea": A}, doux=False)


def construire_feu(graine=5):
    t0 = time.time()
    rng = np.random.default_rng(graine)
    coll = E.collection(PREFIXE + "feu")
    cosse, voile, lave = mat_cosse(), mat_voile(), mat_lave()
    mat_flamme()
    E.mat_lueur("br_f_braise", (1.0, 0.30, 0.03), 7.0, par_alea=0.6)
    # --- la cosse : dix côtes, et la dentelle entre elles (les arêtes d'une sphère de triangles, bousculées)
    V0, F0 = E._ico(4)
    D = V0 + rng.normal(0, 0.030, V0.shape)
    D /= np.linalg.norm(D, axis=1, keepdims=True)
    aretes = set()
    for a, b, c in F0:
        for i, j in ((a, b), (b, c), (c, a)):
            aretes.add((min(i, j), max(i, j)))
    aretes = sorted(aretes)
    parts = []
    k4 = np.linspace(0, 1, 4)
    for (i, j) in aretes:
        if rng.random() < 0.15:
            continue  # une maille rompue
        Pk, tk = _lanterne(_slerp(D[i], D[j], k4))
        if tk.mean() < 0.045:
            continue
        # du charbon noir ; une maille sur cinq est encore en braise (et toutes un peu, près de la couronne)
        chaud = float(np.clip(0.02 + (0.55 + 0.45 * rng.random() if rng.random() < 0.20 else 0.0) + 0.9 * max(0.0, 0.26 - tk.mean()), 0.0, 1.0))
        Vt, Ft = tube(Pk, 0.0105 + 0.004 * rng.random(), 5)
        parts.append((Vt, Ft, {"chaud": chaud, "alea": rng.random()}))
    for c in range(10):  # les côtes : plus épaisses, de la couronne à la pointe
        az = 2 * PI * (c + 0.5) / 10
        tt = np.linspace(0.035, 0.992, 44)
        Dk = np.stack([np.sin(PI * tt) * math.cos(az), np.sin(PI * tt) * math.sin(az), np.cos(PI * tt)], 1)
        Pk, tk = _lanterne(Dk)
        Vt, Ft = tube(Pk, 0.030 - 0.019 * tt ** 0.8, 7)
        parts.append((Vt, Ft, {"chaud": np.repeat(np.clip(0.62 - 2.4 * tt, 0.03, 1.0), 7), "alea": rng.random()}))
    for tt in (0.055, 0.30, 0.62):  # trois cercles
        az = np.linspace(0, 2 * PI, 61)
        Dk = np.stack([math.sin(PI * tt) * np.cos(az), math.sin(PI * tt) * np.sin(az), np.full(61, math.cos(PI * tt))], 1)
        Pk, _ = _lanterne(Dk)
        Vt, Ft = tube(Pk, 0.022 if tt < 0.1 else 0.013, 6)
        parts.append((Vt, Ft, {"chaud": float(np.clip(0.62 - 2.4 * tt, 0.03, 1.0)), "alea": rng.random()}))
    V, F, at = joindre(parts)
    E.objet(coll, "br_f_feu_cosse", V, F, cosse, at)
    # --- les restes de peau : un triangle sur quatre, plus souvent vers le bas
    Pv, tv = _lanterne(D * 1.0)
    Pv = (Pv - (0, 0, HAUT_FEU)) * 0.994 + (0, 0, HAUT_FEU)
    tf = tv[F0].mean(axis=1)
    garde = (rng.random(len(F0)) < 0.10 + 0.34 * tf) & (tf > 0.10)
    Fv = F0[garde]
    idx = np.unique(Fv)
    carte = -np.ones(len(Pv), np.int64)
    carte[idx] = np.arange(len(idx))
    E.objet(coll, "br_f_feu_voile", Pv[idx], carte[Fv], voile, {"alea": rng.random(len(idx))}, doux=True)
    # --- le cœur de lave
    Vc, Fc = E._ico(6)
    Vc = Vc * (0.50 * (1 + 0.035 * E.onde(Vc * 2.1, 3.0)))[:, None] * (1.0, 1.0, 1.08) + (0, 0, HAUT_FEU - 0.02)
    E.objet(coll, "br_f_feu_coeur", Vc, Fc, lave)
    # --- la couronne (cinq sépales brûlés) et la queue, qui brûle comme une mèche
    sommet = float(_lanterne(np.array([[0.0, 0.0, 1.0]]))[0][0, 2])
    parts = []
    for c in range(5):
        az = 2 * PI * c / 5 + 0.3
        m, q = 12, 5
        u = np.linspace(0, 1, m)[:, None]
        v = np.linspace(-1, 1, q)[None, :]
        tt = 0.012 + 0.21 * u
        larg = 0.20 * np.sin(PI * np.clip(u, 0.03, 1) ** 0.75) * (1 - 0.35 * u)
        azv = az + v * larg / np.maximum(np.sin(PI * tt), 0.08)
        Dk = np.stack([np.sin(PI * tt) * np.cos(azv), np.sin(PI * tt) * np.sin(azv), np.cos(PI * tt) * np.ones_like(azv)], -1).reshape(-1, 3)
        Pk, _ = _lanterne(Dk)
        n_ = Pk - (0, 0, HAUT_FEU)
        n_ /= np.linalg.norm(n_, axis=1, keepdims=True)
        leve = (0.018 + 0.16 * np.clip(u - 0.55, 0, 1) ** 1.6 * np.ones_like(v)).reshape(-1)
        Pk = Pk + n_ * leve[:, None] + (0, 0, 1.0) * (0.10 * np.clip(u - 0.6, 0, 1) ** 2 * np.ones_like(v)).reshape(-1)[:, None]
        ii = np.arange(m - 1)[:, None] * q
        jj = np.arange(q - 1)[None, :]
        Fk = np.stack([ii + jj, ii + jj + 1, ii + q + jj + 1, ii + q + jj], -1).reshape(-1, 4)
        parts.append((Pk, Fk, {"rive": (np.abs(v) ** 1.5 * np.ones_like(u) * (0.35 + 0.65 * u)).reshape(-1), "long": (u * np.ones_like(v)).reshape(-1)}))
    V, F, at = joindre(parts)
    E.objet(coll, "br_f_feu_sepales", V, F, E.mat_sepale(), at)
    s = np.linspace(0, 1, 26)
    Q = np.stack([0.10 * np.sin(2.4 * s) * s, -0.07 * np.sin(3.1 * s + 0.4) * s, sommet - 0.02 + 0.52 * s ** 0.9], 1)
    Vt, Ft = tube(Q, 0.052 - 0.030 * s ** 0.7, 9)
    E.objet(coll, "br_f_feu_tige", Vt, Ft, E.mat_pierre("br_f_tige", (0.030, 0.014, 0.010), 0.62))
    # --- ce qui vit : la flamme de la mèche, les langues de feu qui passent entre les mailles, les braises
    langues = []
    for k in range(9):
        az = 2 * PI * (k + rng.random() * 0.7) / 9
        tt = 0.13 + 0.25 * rng.random()
        p, _ = _lanterne(np.array([[math.sin(PI * tt) * math.cos(az), math.sin(PI * tt) * math.sin(az), math.cos(PI * tt)]]))
        p = p[0] * (0.90, 0.90, 1.0)
        langues.append((float(p[0]), float(p[1]), float(p[2]) - 0.05, 0.50 + 0.45 * rng.random(), 0.072 + 0.045 * rng.random(), float(rng.random() * 6.28), float(-p[0] * 0.38), float(-p[1] * 0.38)))
    braises = [(float(rng.random() * 6.28), 0.30 + 0.62 * float(rng.random()), 0.010 + 0.016 * float(rng.random()), float(rng.random()), float(1 + (k % 3 == 0)), float(rng.random())) for k in range(54)]
    coll["_feu"] = {"meche": [float(Q[-1, 0]), float(Q[-1, 1]), float(Q[-1, 2]) - 0.03], "langues": langues, "braises": braises}
    _feu_vivant(coll, 0.0)
    return {"fruit": "feu", "objets": len(coll.objects), "points": int(sum(len(o.data.vertices) for o in coll.objects if o.type == "MESH")), "temps": round(time.time() - t0, 1)}


# ---------- le fruit de la Foudre ----------
K_FOUDRE = 58


def mat_orage():
    m, nt = E._mat("br_f_orage")
    sortie = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    nt.links.new(bsdf.outputs[0], sortie.inputs[0])
    t = _temps(nt)
    sillon, alea, bombe = E._attr(nt, "sillon"), E._attr(nt, "alea"), E._attr(nt, "bombe")
    nuage = _bruit(nt, 3.0, 6.0)
    fin = _bruit(nt, 60.0, 3.0)
    teinte = E._rampe(nt, [(0.0, (0.006, 0.008, 0.030)), (0.5, (0.016, 0.022, 0.085)), (1.0, (0.045, 0.060, 0.19))])
    nt.links.new(E._math(nt, "ADD", E._math(nt, "MULTIPLY", nuage, 0.7), E._math(nt, "MULTIPLY", bombe, 0.35)), teinte.inputs[0])
    nt.links.new(E._mel(nt, sillon, teinte.outputs[0], (0.002, 0.004, 0.012)), bsdf.inputs["Base Color"])
    E._regler(bsdf, "Metallic", 0.82)
    nt.links.new(E._math(nt, "ADD", 0.20, E._math(nt, "ADD", E._math(nt, "MULTIPLY", fin, 0.16), E._math(nt, "MULTIPLY", sillon, 0.3))), bsdf.inputs["Roughness"])
    E._regler(bsdf, "Coat Weight", 0.6)
    E._regler(bsdf, "Coat Roughness", 0.08)
    # l'éclair dans les joints : il court (un bruit qui passe), plaque par plaque
    court = _bruit_boucle(nt, 2.6, 2.0, t, 7.0)
    pic = E._math(nt, "POWER", E._borne(nt, E._math(nt, "MULTIPLY", E._math(nt, "SUBTRACT", court, 0.40), 4.0)), 2.0)
    trait = E._math(nt, "POWER", sillon, 1.8)
    force = E._math(nt, "MULTIPLY", trait, E._math(nt, "ADD", 1.1, E._math(nt, "MULTIPLY", pic, 16.0)))
    coul = E._mel(nt, pic, (0.10, 0.42, 1.0), (0.62, 0.90, 1.0))
    nt.links.new(coul, bsdf.inputs["Emission Color"])
    nt.links.new(force, bsdf.inputs["Emission Strength"])
    bosse = nt.nodes.new("ShaderNodeBump")
    bosse.inputs["Strength"].default_value = 0.18
    bosse.inputs["Distance"].default_value = 0.015
    nt.links.new(fin, bosse.inputs["Height"])
    nt.links.new(bosse.outputs[0], bsdf.inputs["Normal"])
    return m


def mat_pique():
    m, nt = E._mat("br_f_pique")
    sortie = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    nt.links.new(bsdf.outputs[0], sortie.inputs[0])
    t = _temps(nt)
    long_, alea = E._attr(nt, "long"), E._attr(nt, "alea")
    coul = E._rampe(nt, [(0.0, (0.010, 0.014, 0.055)), (0.50, (0.030, 0.036, 0.085)), (0.74, (0.55, 0.36, 0.10)), (1.0, (1.0, 0.76, 0.30))])
    nt.links.new(long_, coul.inputs[0])
    nt.links.new(coul.outputs[0], bsdf.inputs["Base Color"])
    E._regler(bsdf, "Metallic", 1.0)
    E._regler(bsdf, "Roughness", 0.22)
    E._regler(bsdf, "Coat Weight", 0.4)
    # le bout de la pique s'allume, chacun son tour
    tour_ = E._math(nt, "FRACT", E._math(nt, "ADD", E._math(nt, "MULTIPLY", t, 3.0), alea))
    etincelle = E._math(nt, "POWER", E._math(nt, "SUBTRACT", 1.0, E._math(nt, "ABSOLUTE", E._math(nt, "SUBTRACT", E._math(nt, "MULTIPLY", tour_, 2.0), 1.0))), 6.0)
    bout = E._borne(nt, E._math(nt, "MULTIPLY", E._math(nt, "SUBTRACT", long_, 0.90), 12.0))
    bsdf.inputs["Emission Color"].default_value = (0.55, 0.86, 1.0, 1)
    nt.links.new(E._math(nt, "MULTIPLY", bout, E._math(nt, "ADD", 1.5, E._math(nt, "MULTIPLY", etincelle, 26.0))), bsdf.inputs["Emission Strength"])
    return m


def _eclair(a, b, rng, niveaux=5, ecart=0.18):
    """Une ligne brisée de a à b (le milieu de chaque morceau est poussé de côté, plusieurs fois)."""
    P = [np.asarray(a, np.float64), np.asarray(b, np.float64)]
    amp = np.linalg.norm(P[1] - P[0]) * ecart
    for _ in range(niveaux):
        Q = [P[0]]
        for i in range(len(P) - 1):
            mil = (P[i] + P[i + 1]) / 2 + rng.normal(0, amp, 3)
            Q += [mil, P[i + 1]]
        P = Q
        amp *= 0.55
    return np.array(P)


def _foudre_vivante(coll, u, image=0):
    """Les arcs du fruit de la Foudre : ils sautent d'une pique à l'autre, et changent toutes les deux images."""
    P = coll.get("_foudre")
    if P is None:
        return
    bouts = np.asarray(P["bouts"])
    voisins = P["voisins"]
    rng_choix = np.random.default_rng(1000 + image // 2)
    rng_forme = np.random.default_rng(5000 + image)
    parts = []
    n_arcs = 4 + int(rng_choix.integers(0, 4))
    for _ in range(n_arcs):
        i = int(rng_choix.integers(0, len(bouts)))
        v = voisins[i]
        j = int(v[int(rng_choix.integers(0, len(v)))])
        L = _eclair(bouts[i], bouts[j], rng_forme, 5, 0.17)
        mil = bouts[i] + bouts[j]
        mil = mil / (np.linalg.norm(mil) + 1e-9)
        L = L + mil[None, :] * ((0.10 + 0.16 * rng_choix.random()) * np.sin(PI * np.linspace(0, 1, len(L))))[:, None]
        V, F = tube(L, 0.0048 + 0.0030 * rng_choix.random(), 5)
        parts.append((V, F, {"alea": rng_choix.random()}))
    for _ in range(2 + int(rng_choix.integers(0, 2))):  # ceux qui partent dans le vide, et se divisent
        i = int(rng_choix.integers(0, len(bouts)))
        d = bouts[i] / np.linalg.norm(bouts[i])
        fin = bouts[i] + d * (0.45 + 0.5 * rng_choix.random()) + rng_choix.normal(0, 0.16, 3)
        L = _eclair(bouts[i], fin, rng_forme, 5, 0.22)
        ray = np.linspace(0.0080, 0.0012, len(L))
        V, F = tube(L, ray, 5)
        parts.append((V, F, {"alea": rng_choix.random()}))
        k = len(L) // 2
        L2 = _eclair(L[k], L[k] + (fin - bouts[i]) * 0.45 + rng_choix.normal(0, 0.14, 3), rng_forme, 4, 0.25)
        V, F = tube(L2, np.linspace(0.0050, 0.0010, len(L2)), 5)
        parts.append((V, F, {"alea": rng_choix.random()}))
    V, F, at = joindre(parts)
    remplacer(coll, "br_f_foudre_arcs", V, F, bpy.data.materials["br_f_arc"], at)
    # l'éclair qui claque : deux fois par tour, la lampe « orage » s'allume d'un coup
    lampe = next((o for o in coll.objects if o.name.startswith("br_lampe_eclair")), None)
    if lampe:
        coup = max((1 - abs((u - c) * 34.0)) for c in (0.18, 0.21, 0.63, 0.86))
        lampe.data.energy = 60.0 + 1100.0 * max(0.0, coup)


def construire_foudre(graine=9):
    t0 = time.time()
    rng = np.random.default_rng(graine)
    coll = E.collection(PREFIXE + "foudre")
    orage, pique = mat_orage(), mat_pique()
    E.mat_lueur("br_f_arc", (0.42, 0.76, 1.0), 14.0, par_alea=0.35)
    S = directions(K_FOUDRE, graine)
    # --- la coque : une plaque par graine, bombée, des joints creusés
    V0, F0 = E._ico(7)
    cosinus = V0 @ S.T
    ordre = np.argsort(-cosinus, axis=1)[:, :2]
    a1 = np.arccos(np.clip(np.take_along_axis(cosinus, ordre[:, :1], 1)[:, 0], -1, 1))
    a2 = np.arccos(np.clip(np.take_along_axis(cosinus, ordre[:, 1:2], 1)[:, 0], -1, 1))
    sillon = 1 - E.lisse(0.0, 0.050, a2 - a1)
    cellule = math.sqrt(4 * PI / K_FOUDRE) * 0.62
    bombe = 1 - E.lisse(0.0, cellule, a1)
    rayon = 0.70 * (1 + 0.105 * bombe ** 1.4 - 0.040 * sillon + 0.012 * E.onde(V0 * 3.0, 1.0))
    Vc = V0 * rayon[:, None] * (1.0, 1.0, 0.96)
    alea_plaque = rng.random(K_FOUDRE)[ordre[:, 0]]
    E.objet(coll, "br_f_foudre_coque", Vc, F0, orage, {"sillon": sillon, "alea": alea_plaque, "bombe": bombe})
    # --- les piques : une par plaque (quelques-unes bien plus longues)
    parts, bouts = [], []
    for k in range(K_FOUDRE):
        d = S[k] + rng.normal(0, 0.05, 3)
        d /= np.linalg.norm(d)
        lg = 0.24 + 0.20 * rng.random() + (0.26 if rng.random() < 0.2 else 0.0)
        if S[k][2] > 0.93:
            lg *= 0.5  # (autour de la queue)
        s = np.linspace(0, 1, 9)
        pied = S[k] * 0.70 * 1.06 * np.array((1.0, 1.0, 0.96))
        C = pied[None, :] + d[None, :] * (lg * s)[:, None] - d[None, :] * 0.03
        r = 0.058 * (1 - s) ** 1.25 + 0.0012
        Vt, Ft = tube(C, r, 10)
        parts.append((Vt, Ft, {"long": np.repeat(s, 10), "alea": rng.random()}))
        bouts.append(C[-1])
    V, F, at = joindre(parts)
    E.objet(coll, "br_f_foudre_piques", V, F, pique, at)
    bouts = np.array(bouts)
    # (les voisines de chaque pique : là où l'arc peut sauter)
    dist = np.linalg.norm(bouts[:, None, :] - bouts[None, :, :], axis=2)
    voisins = [[int(j) for j in np.argsort(dist[i])[1:6]] for i in range(K_FOUDRE)]
    # --- la queue : deux fils d'or torsadés
    haut = 0.70 * 0.96 * 1.04
    s = np.linspace(0, 1, 60)
    axe = np.stack([0.09 * np.sin(2.2 * s) * s, 0.06 * s ** 2, haut - 0.03 + 0.50 * s], 1)
    parts = []
    for ph in (0.0, PI):
        fil = axe + np.stack([np.cos(9.0 * s + ph), np.sin(9.0 * s + ph), np.zeros_like(s)], 1) * (0.030 * (1 - 0.6 * s))[:, None]
        Vt, Ft = tube(fil, 0.021 - 0.011 * s, 7)
        parts.append((Vt, Ft, {"long": np.repeat(0.74 + 0.26 * s, 7), "alea": 0.5}))
    V, F, at = joindre(parts)
    E.objet(coll, "br_f_foudre_tige", V, F, pique, at)
    bouts_tous = np.concatenate([bouts, axe[-1:]])
    coll["_foudre"] = {"bouts": bouts.tolist(), "voisins": voisins}
    _foudre_vivante(coll, 0.0, 0)
    return {"fruit": "foudre", "objets": len(coll.objects), "points": int(sum(len(o.data.vertices) for o in coll.objects if o.type == "MESH")), "temps": round(time.time() - t0, 1)}


# ---------- le fruit de l'Explosion (celui de l'essai) ----------
def _pouls(coll, facteur):
    """Fait battre toutes les lueurs d'une collection (les matières de l'essai n'ont pas de temps)."""
    vus = set()
    for o in coll.objects:
        if o.type != "MESH":
            continue
        for m in o.data.materials:
            if not m or m.name in vus or not m.node_tree or "fond" in m.name:
                continue
            vus.add(m.name)
            nt = m.node_tree
            for n in list(nt.nodes):
                if n.type not in ("BSDF_PRINCIPLED", "EMISSION"):
                    continue
                e = n.inputs["Emission Strength"] if n.type == "BSDF_PRINCIPLED" else n.inputs[1]
                p = nt.nodes.get("anim_pouls_" + n.name)
                if p is None:
                    p = nt.nodes.new("ShaderNodeMath")
                    p.operation = "MULTIPLY"
                    p.name = "anim_pouls_" + n.name
                    if e.is_linked:
                        nt.links.new(e.links[0].from_socket, p.inputs[0])
                    else:
                        p.inputs[0].default_value = e.default_value
                    nt.links.new(p.outputs[0], e)
                p.inputs[1].default_value = facteur


def _explosion_vivante(coll, u, image=0):
    # la braise bat comme un cœur : deux coups rapprochés, puis un temps
    b = (u * 4.0) % 1.0
    coup = math.exp(-((b - 0.10) / 0.055) ** 2) + 0.7 * math.exp(-((b - 0.30) / 0.07) ** 2)
    _pouls(coll, 0.72 + 0.85 * coup)


def construire_explosion():
    b = E.construire()
    coll = bpy.data.collections[E.COLL]
    return {"fruit": "explosion", "objets": len(coll.objects), "essai": {k: v for k, v in (b or {}).items() if isinstance(v, (int, float, str))} if isinstance(b, dict) else None}


# ---------- la liste ----------
FRUITS = {
    "feu": {"coll": PREFIXE + "feu", "construire": construire_feu, "anim": lambda c, u, i: _feu_vivant(c, u), "teintes": {"froide": (0.16, 0.34, 1.0), "feu": (1.0, 0.32, 0.05)}, "lampes": (0.55, 0.9, 0.7), "cle": 110.0, "cible": (0.0, 0.0, 0.50), "recul": 0.88},
    "foudre": {"coll": PREFIXE + "foudre", "construire": construire_foudre, "anim": _foudre_vivante, "teintes": {"froide": (0.20, 0.45, 1.0), "feu": (0.55, 0.30, 1.0)}, "lampes": (1.0, 0.9, 1.0), "cle": 120.0, "cible": (0.0, 0.0, 0.08), "recul": 0.80, "eclair": True},
    "explosion": {"coll": E.COLL, "construire": construire_explosion, "anim": _explosion_vivante, "teintes": {}, "lampes": (1.0, 1.0, 1.0), "cle": 95.0, "cible": (0.02, 0.0, 0.16), "recul": 0.93, "caches": ("socle", "sceau", "sol", "fond")},
}


def construire(fruit):
    return FRUITS[fruit]["construire"]()


def _regler_temps(coll, u):
    vus = set()
    for o in coll.objects:
        if o.type != "MESH":
            continue
        for m in o.data.materials:
            if m and m.name not in vus and m.node_tree:
                vus.add(m.name)
                n = m.node_tree.nodes.get("anim_t")
                if n:
                    n.outputs[0].default_value = u


def tour(fruit, n=108, taille=(900, 900), echantillons=72, images=None, nom=None, archive=True):
    """Le fruit qui tourne sur lui-même, sur fond transparent : n images (ou seulement celles de « images »)."""
    t0 = time.time()
    R = FRUITS[fruit]
    nom = nom or fruit
    sc = bpy.context.scene
    coll = bpy.data.collections[R["coll"]]
    dossier = os.path.join(DOSSIER, "rendus", "fruits", nom)
    os.makedirs(dossier, exist_ok=True)
    suivi = os.path.join(DOSSIER, "rendus", "fruits", nom + ".json")
    im = sc.render.image_settings
    avant = {
        "cols": {c.name: (c.hide_render, c.hide_viewport) for c in sc.collection.children}, "objs": {o.name: o.hide_render for o in sc.collection.objects},
        "monde": sc.world, "cam": sc.camera, "res": (sc.render.resolution_x, sc.render.resolution_y, sc.render.resolution_percentage), "moteur": sc.render.engine,
        "vue": (sc.view_settings.view_transform, sc.view_settings.look, sc.view_settings.exposure), "format": (im.file_format, im.color_mode, im.color_depth),
        "fichier": sc.render.filepath, "transp": sc.render.film_transparent, "ech": sc.cycles.samples,
    }
    erreurs, faites = [], 0
    caches = []
    try:
        for c in sc.collection.children:
            c.hide_render = c.name != coll.name
        coll.hide_viewport = False
        for o in sc.collection.objects:
            o.hide_render = True
        for o in list(coll.objects):
            if o.name.startswith(("br_fruit_lampe", "br_fruit_cam", "br_lampe_", "br_cam")):
                bpy.data.objects.remove(o, do_unlink=True)
            elif any(m in o.name for m in R.get("caches", ("fond",))) and not o.hide_render:
                o.hide_render = True
                caches.append(o.name)
        tn = R.get("teintes", {})
        lp = R.get("lampes", (1.0, 1.0, 1.0))
        E._lampe(coll, "br_lampe_cle", (-3.0, -5.0, 3.6), (0, 0, 0.1), (1.0, 0.92, 0.84), R.get("cle", 95.0), 2.6, 62)
        E._lampe(coll, "br_lampe_froide", (4.2, 3.6, 2.2), (0, 0, 0.1), tn.get("froide", (0.20, 0.50, 1.0)), 640.0 * lp[0], 2.6, 70)
        E._lampe(coll, "br_lampe_feu", (-4.0, 3.2, 1.3), (0, 0, 0.25), tn.get("feu", (1.0, 0.30, 0.06)), 300.0 * lp[1], 2.4, 46)
        E._lampe(coll, "br_lampe_dessus", (0.4, 1.4, 4.4), (0, 0, 0.7), (0.6, 0.75, 1.0), 70.0 * lp[2], 1.6, 50)
        if R.get("eclair"):
            E._lampe(coll, "br_lampe_eclair", (1.5, -4.5, 3.2), (0, 0, 0.1), (0.62, 0.82, 1.0), 60.0, 3.0, 80)
        w = bpy.data.worlds.get("br_fruit_monde") or bpy.data.worlds.new("br_fruit_monde")
        w.use_nodes = True
        f = w.node_tree.nodes.get("Background")
        if f:
            f.inputs[0].default_value = (0.01, 0.016, 0.04, 1)
            f.inputs[1].default_value = 0.25
        sc.world = w
        cible = Vector(R.get("cible", (0.0, 0.0, 0.0)))
        pos = cible + (Vector((1.2, -7.0, 0.95)) - Vector((0.02, 0.0, -0.18))) * R.get("recul", 1.0)
        c = bpy.data.cameras.new("br_cam")
        c.lens = 64
        c.dof.use_dof = True
        c.dof.focus_distance = (pos - Vector((0.25, -0.75, cible.z))).length
        c.dof.aperture_fstop = 6.3
        co = bpy.data.objects.new("br_cam", c)
        co.location = pos
        co.rotation_euler = (cible - pos).to_track_quat("-Z", "Y").to_euler()
        coll.objects.link(co)
        sc.camera = co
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
        try:
            sc.view_settings.view_transform = "Standard"
            sc.view_settings.look = "None"
        except Exception:
            pass
        sc.view_settings.exposure = 0.0
        sc.render.resolution_x, sc.render.resolution_y = taille
        sc.render.resolution_percentage = 100
        sc.render.film_transparent = True
        im.file_format = "PNG"
        im.color_mode = "RGBA"
        try:
            im.color_depth = "8"
            im.compression = 40
        except Exception:
            pass
        liste = list(range(n)) if images is None else list(images)
        for k, i in enumerate(liste):
            u = i / n
            for o in coll.objects:
                if o.type == "MESH" and "fond" not in o.name:
                    o.rotation_euler = (0, 0, 2 * PI * u)
            _regler_temps(coll, u)
            if R.get("anim"):
                R["anim"](coll, u, i)
                for o in coll.objects:
                    if o.type == "MESH" and "fond" not in o.name:
                        o.rotation_euler = (0, 0, 2 * PI * u)
            sc.render.filepath = os.path.join(dossier, f"{i:03d}.png")
            bpy.ops.render.render(write_still=True)
            faites += 1
            with open(suivi, "w", encoding="utf-8") as fch:
                json.dump({"fruit": fruit, "etape": "rendu", "fait": faites, "sur": len(liste), "temps": round(time.time() - t0, 1)}, fch)
    except Exception as e:
        erreurs.append(repr(e)[:400])
    finally:
        for c in sc.collection.children:
            if c.name in avant["cols"]:
                c.hide_render, c.hide_viewport = avant["cols"][c.name]
        coll.hide_render = True
        for o in sc.collection.objects:
            if o.name in avant["objs"]:
                o.hide_render = avant["objs"][o.name]
        for nom_o in caches:
            if coll.objects.get(nom_o):
                coll.objects[nom_o].hide_render = False
        for o in coll.objects:
            if o.type == "MESH":
                o.rotation_euler = (0, 0, 0)
                o.scale = (1, 1, 1)
                o.location = (0, 0, 0)
        sc.world, sc.camera = avant["monde"], avant["cam"]
        sc.render.resolution_x, sc.render.resolution_y, sc.render.resolution_percentage = avant["res"]
        sc.render.engine = avant["moteur"]
        try:
            sc.view_settings.view_transform, sc.view_settings.look, sc.view_settings.exposure = avant["vue"]
            im.file_format = avant["format"][0]
            im.color_mode = avant["format"][1]
            im.color_depth = avant["format"][2]
            sc.cycles.samples = avant["ech"]
        except Exception:
            pass
        sc.render.filepath, sc.render.film_transparent = avant["fichier"], avant["transp"]
    bilan = {"fruit": fruit, "etape": "fini", "fait": faites, "sur": n if images is None else len(images), "temps": round(time.time() - t0, 1), "erreurs": erreurs[:5], "dossier": dossier}
    if archive and images is None and not erreurs:
        z = os.path.join(DOSSIER, "rendus", "fruits", nom + ".zip")
        with zipfile.ZipFile(z, "w", zipfile.ZIP_STORED) as a:
            for i in range(n):
                a.write(os.path.join(dossier, f"{i:03d}.png"), f"{i:03d}.png")
        bilan["archive"] = z
        bilan["octets"] = os.path.getsize(z)
    with open(suivi, "w", encoding="utf-8") as fch:
        json.dump(bilan, fch)
    return bilan
