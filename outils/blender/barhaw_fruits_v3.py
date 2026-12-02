# Les fruits du démon de Barhaw, lot 2 : six fruits INVENTÉS de plus (aucun dessin existant n'est repris).
#   · operation    : un fruit de verre bleu coupé en tranches parfaites, qui glissent l'une sur l'autre puis se remettent
#                    en place ; un cœur de lumière qui bat ; sa queue est une lame fine.
#   · sable        : un sablier vivant de verre ambré, où le sable remonte en spirale ; une couronne de petites dunes,
#                    une queue de sable durci qui s'effrite.
#   · resurrection : une lanterne de papier blanc, une flamme verte et froide dedans ; sa queue est un archet ; du givre
#                    au bord du papier, une brume froide, trois feux follets.
#   · fil          : une pelote de fils rose et blanc ; des fils tendus dans l'air comme une toile, qui vibrent ; une
#                    aiguille d'or pour queue.
#   · eclosion     : un bouton de fleur violet et nacré, veiné d'or ; il s'entrouvre, des pétales s'en échappent.
#   · decoupage    : un fruit de laque rouge en morceaux qui flottent écartés, tournent, puis se recollent d'un coup.
# Dans Blender :  import barhaw_fruits_v3 as H ; H.F.construire("fil") ; H.F.tour("fil")
import bpy, math, os, time
import numpy as np
import barhaw_fruit_essai as E
import barhaw_fruits_v1 as F
import barhaw_fruits_v2 as G

PI = math.pi
tube, joindre, directions, remplacer = F.tube, F.joindre, F.directions, F.remplacer
_temps, _bruit, _bruit_boucle, _melange, _shader = F._temps, F._bruit, F._bruit_boucle, F._melange, F._shader
_principled, _coul, _pouls, regler, billes, cristal, cercle, pencher, tourner = G._principled, G._coul, G._pouls, G.regler, G.billes, G.cristal, G.cercle, G.pencher, G.tourner
battement, mat_uni, _bilan = G.battement, G.mat_uni, G._bilan
PRE = F.PREFIXE
VERSION = "lot2-3"
MEM = {}  # ce que chaque fruit garde entre construire() et son animation


# ---------- les outils ----------
def lisse(a, b, x):
    t = np.clip((np.asarray(x, np.float64) - a) / (b - a), 0.0, 1.0)
    return t * t * (3 - 2 * t)


def cloche(u, a, b, c, d):
    """0 avant a, monte jusqu'à b, tient, redescend de c à d : nul à u = 0 et à u = 1 (la boucle se referme)."""
    return float(lisse(a, b, u) - lisse(c, d, u))


def surface(P, boucle=True, haut_en_bas=True):
    """P : (rangs, colonnes, 3) → V, F (des quadrilatères) ; boucle : la surface se referme dans le sens des colonnes."""
    P = np.asarray(P, np.float64)
    nv, na = P.shape[:2]
    i = np.arange(nv - 1)[:, None] * na
    j = np.arange(na if boucle else na - 1)[None, :]
    j2 = (j + 1) % na
    if haut_en_bas:
        Fq = np.stack([i + j, i + na + j, i + na + j2, i + j2], -1)
    else:
        Fq = np.stack([i + j, i + j2, i + na + j2, i + na + j], -1)
    return P.reshape(-1, 3), Fq.reshape(-1, 4)


def tour_de(r, z, na=64):
    """Un profil (rayons r aux hauteurs z) tourné autour de l'axe vertical."""
    r, z = np.asarray(r, np.float64), np.asarray(z, np.float64)
    az = np.linspace(0, 2 * PI, na, endpoint=False)
    P = np.stack([r[:, None] * np.cos(az)[None, :], r[:, None] * np.sin(az)[None, :], np.broadcast_to(z[:, None], (len(r), na))], -1)
    return surface(P, True, haut_en_bas=bool(z[0] > z[-1]))


def lame(pied, axe, longueur, largeur, epaisseur, cote=(1.0, 0.0, 0.0), n=10, pointe=1.4):
    """Une lame plate qui s'affine jusqu'à la pointe (une section en losange)."""
    d = np.asarray(axe, np.float64)
    d = d / np.linalg.norm(d)
    a = np.asarray(cote, np.float64)
    a = a - d * (a @ d)
    a = a / np.linalg.norm(a)
    b = np.cross(d, a)
    s = np.linspace(0, 1, n)
    w = largeur * (1 - s ** pointe) + 1e-4
    e = epaisseur * (1 - s ** pointe) + 1e-4
    C = np.asarray(pied, np.float64)[None, :] + d[None, :] * (longueur * s)[:, None]
    P = np.stack([C + a[None, :] * w[:, None], C + b[None, :] * e[:, None], C - a[None, :] * w[:, None], C - b[None, :] * e[:, None]], 1)
    return surface(P, True, haut_en_bas=False)


def _valeur(nt, nom):
    v = nt.nodes.new("ShaderNodeValue")
    v.name = v.label = nom
    v.outputs[0].default_value = 0.0
    return v.outputs[0]


def mat_verre(nom, couleur, ior=1.45, rugueux=0.03, lueur=None, force=0.6, bord=0.35):
    """Un verre teinté ; son bord accroche une lueur (il se lit même dans le noir de la salle)."""
    m, nt, bsdf = _principled(nom)
    _coul(bsdf, "Base Color", couleur)
    E._regler(bsdf, "Transmission Weight", 1.0)
    E._regler(bsdf, "IOR", ior)
    E._regler(bsdf, "Roughness", rugueux)
    if lueur:
        lw = nt.nodes.new("ShaderNodeLayerWeight")
        lw.inputs["Blend"].default_value = bord
        _coul(bsdf, "Emission Color", lueur)
        nt.links.new(E._math(nt, "MULTIPLY", E._math(nt, "POWER", lw.outputs["Facing"], 2.0), force), bsdf.inputs["Emission Strength"])
    return m


def mat_pouls(nom, couleur, base, ampli):
    """Ce qui brille et bat (le nœud « anim_p », réglé à chaque image)."""
    m, nt = E._mat(nom)
    sortie = nt.nodes.new("ShaderNodeOutputMaterial")
    e = nt.nodes.new("ShaderNodeEmission")
    e.inputs[0].default_value = (*couleur, 1)
    nt.links.new(E._math(nt, "ADD", base, E._math(nt, "MULTIPLY", _pouls(nt), ampli)), e.inputs[1])
    nt.links.new(e.outputs[0], sortie.inputs[0])
    return m


def mat_flamme_coul(nom, rampe, force=3.4, base=0.9):
    """Une flamme d'une autre couleur que le feu : « long » va de 0 (le pied) à 1 (la pointe)."""
    m, nt = E._mat(nom)
    sortie = nt.nodes.new("ShaderNodeOutputMaterial")
    long_, alea = E._attr(nt, "long"), E._attr(nt, "alea")
    t = _temps(nt)
    e = nt.nodes.new("ShaderNodeEmission")
    coul = E._rampe(nt, rampe)
    nt.links.new(long_, coul.inputs[0])
    nt.links.new(coul.outputs[0], e.inputs[0])
    nt.links.new(E._math(nt, "ADD", base, E._math(nt, "MULTIPLY", E._math(nt, "POWER", E._math(nt, "SUBTRACT", 1.0, long_), 1.5), force)), e.inputs[1])
    langue = _bruit_boucle(nt, 5.0, 3.0, t, 9.0, decal=alea)
    plein = E._math(nt, "SUBTRACT", E._math(nt, "MULTIPLY", E._math(nt, "SUBTRACT", 1.0, E._math(nt, "POWER", long_, 1.6)), E._math(nt, "ADD", 0.55, E._math(nt, "MULTIPLY", langue, 0.9))), E._math(nt, "MULTIPLY", long_, 0.22))
    vide = _shader(nt, "ShaderNodeBsdfTransparent")
    nt.links.new(_melange(nt, E._borne(nt, E._math(nt, "MULTIPLY", plein, 1.25)), vide.outputs[0], e.outputs[0]), sortie.inputs[0])
    return m


# ---------- 10. le fruit de l'Opération ----------
COUPES_OPE = np.array([-0.80, -0.50, -0.27, -0.05, 0.17, 0.39, 0.60, 0.80])  # les plans qui le découpent (sept tranches)


def _rayon_ope(z):
    t = np.clip(np.asarray(z, np.float64) / 0.80, -1, 1)
    return 0.78 * np.maximum(1 - t * t, 0) ** 0.45 * (1 + 0.10 * t)


def mat_coupe(nom, couleur, force, opacite):
    """La face d'une tranche : un plan de lumière, plus vif au bord qu'au centre (« long » : 1 au bord)."""
    m, nt = E._mat(nom)
    sortie = nt.nodes.new("ShaderNodeOutputMaterial")
    e = nt.nodes.new("ShaderNodeEmission")
    e.inputs[0].default_value = (*couleur, 1)
    bord = E._math(nt, "POWER", E._attr(nt, "long"), 3.0)
    nt.links.new(E._math(nt, "MULTIPLY", force, E._math(nt, "ADD", 0.2, bord)), e.inputs[1])
    vide = _shader(nt, "ShaderNodeBsdfTransparent")
    nt.links.new(_melange(nt, E._math(nt, "ADD", opacite * 0.35, E._math(nt, "MULTIPLY", bord, opacite * 0.65)), vide.outputs[0], e.outputs[0]), sortie.inputs[0])
    return m


def _ope_vivant(coll, u, i=0):
    Pm = MEM.get("operation")
    if Pm is None:
        return
    s = cloche(u, 0.10, 0.30, 0.58, 0.80)
    regler(coll, "anim_p", battement(u, 4))
    na = 72
    az = np.linspace(0, 2 * PI, na, endpoint=False)
    n = len(COUPES_OPE) - 1
    dep = [np.array([Pm["amp"][k] * s * math.cos(Pm["dir"][k]), Pm["amp"][k] * s * math.sin(Pm["dir"][k]), 0.0]) for k in range(n)]
    murs, coupes, anneaux = [], [], []
    for k in range(n):
        z0 = COUPES_OPE[k] + (0.012 if k else 0.0)
        z1 = COUPES_OPE[k + 1] - (0.012 if k < n - 1 else 0.0)
        zz = np.linspace(z1, z0, 8)  # de haut en bas
        rr = _rayon_ope(zz)
        rot = Pm["rot"][k] * s
        P = np.stack([rr[:, None] * np.cos(az + rot)[None, :] + dep[k][0], rr[:, None] * np.sin(az + rot)[None, :] + dep[k][1], np.broadcast_to(zz[:, None], (8, na))], -1)
        murs.append((*surface(P, True, True), {}))
        for (zc, rc, haut) in ((z1, rr[0], True), (z0, rr[-1], False)):
            if rc < 0.03:
                continue
            bord = np.stack([rc * np.cos(az + rot) + dep[k][0], rc * np.sin(az + rot) + dep[k][1], np.full(na, zc)], 1)
            Vc = np.concatenate([bord, [[dep[k][0], dep[k][1], zc]]])
            j = np.arange(na)
            j2 = (j + 1) % na
            Fc = np.stack([j, j2, np.full(na, na)], 1) if haut else np.stack([j2, j, np.full(na, na)], 1)
            coupes.append((Vc, Fc, {"long": np.concatenate([np.ones(na), [0.0]])}))
        if k < n - 1:  # le trait de lumière du plan de coupe, entre cette tranche et la suivante
            rc = float(_rayon_ope(COUPES_OPE[k + 1])) * 1.07
            C = cercle(rc, 72, float(COUPES_OPE[k + 1])) + ((dep[k] + dep[k + 1]) / 2)[None, :]
            anneaux.append((*tube(C, 0.0065, 6), {}))
    V, Fa, _ = joindre(murs)
    remplacer(coll, "br_f_operation_tranches", V, Fa, bpy.data.materials["br_f_verre_ope"])
    V, Fa, at = joindre(coupes)
    remplacer(coll, "br_f_operation_coupes", V, Fa, bpy.data.materials["br_f_coupe_ope"], at)
    V, Fa, _ = joindre(anneaux)
    remplacer(coll, "br_f_operation_traits", V, Fa, bpy.data.materials["br_f_trait_ope"])


def construire_operation(graine=61):
    t0 = time.time()
    coll = E.collection(PRE + "operation")
    mat_verre("br_f_verre_ope", (0.20, 0.56, 1.0), 1.45, 0.025, (0.12, 0.50, 1.0), 0.8)
    mat_coupe("br_f_coupe_ope", (0.30, 0.72, 1.0), 1.8, 0.55)
    E.mat_lueur("br_f_trait_ope", (0.40, 0.82, 1.0), 7.0)
    V0, F0 = E._ico(3)
    E.objet(coll, "br_f_operation_coeur", V0 * 0.105, F0, mat_pouls("br_f_coeur_ope", (0.70, 0.95, 1.0), 4.0, 9.0))
    n = len(COUPES_OPE) - 1
    MEM["operation"] = {"dir": [2.4 * k + 0.5 for k in range(n)], "amp": [0.0, 0.17, 0.11, 0.20, 0.13, 0.18, 0.0], "rot": [0.0, 0.5, -0.35, 0.7, -0.5, 0.35, 0.0]}
    # la queue : un manche d'acier sombre, une lame fine
    axe = np.array((0.16, -0.05, 1.0))
    axe /= np.linalg.norm(axe)
    pied = np.array((0.0, 0.0, 0.76))
    s = np.linspace(0, 1, 8)
    sombre = mat_uni("br_f_acier_sombre", (0.10, 0.14, 0.22), 0.32, 1.0)
    E.objet(coll, "br_f_operation_manche", *tube(pied[None, :] + axe[None, :] * (0.27 * s)[:, None], 0.021 - 0.004 * s, 8), sombre)
    E.objet(coll, "br_f_operation_col", *tube(cercle(0.055, 24, 0.775), 0.013, 6), sombre)
    E.objet(coll, "br_f_operation_lame", *lame(pied + axe * 0.26, axe, 0.36, 0.048, 0.007, cote=(1.0, 0.3, 0.0)), mat_uni("br_f_acier", (0.82, 0.88, 0.95), 0.12, 1.0), doux=False)
    _ope_vivant(coll, 0.0)
    return _bilan(coll, "operation", t0)


# ---------- 11. le fruit du Sable ----------
def _rayon_sablier(z):
    """Le rayon du sablier à la hauteur z (de -0,85 à 0,85) : deux bulbes et une taille fine."""
    t = np.clip(np.abs(np.asarray(z, np.float64)) / 0.85, 0, 1)
    return 0.10 + 0.52 * np.sin(PI * 0.92 * t ** 0.8) ** 0.8


def mat_sable(nom="br_f_sable", couleur=(0.86, 0.62, 0.27), lueur=0.10):
    m, nt, bsdf = _principled(nom)
    grain = _bruit(nt, 90.0, 3.0)
    dune = _bruit(nt, 7.0, 3.0)
    nt.links.new(E._mel(nt, dune, tuple(c * 0.70 for c in couleur), tuple(min(1.0, c * 1.14) for c in couleur)), bsdf.inputs["Base Color"])
    E._regler(bsdf, "Roughness", 0.92)
    bosse = nt.nodes.new("ShaderNodeBump")
    bosse.inputs["Strength"].default_value = 0.6
    bosse.inputs["Distance"].default_value = 0.006
    nt.links.new(grain, bosse.inputs["Height"])
    nt.links.new(bosse.outputs[0], bsdf.inputs["Normal"])
    _coul(bsdf, "Emission Color", couleur)
    E._regler(bsdf, "Emission Strength", lueur)
    return m


def _sable_vivant(coll, u, i=0):
    Pm = MEM.get("sable")
    if Pm is None:
        return
    B = Pm["grains"]  # (brin, phase, taille, hasard) : le sable qui remonte en spirale dans le verre
    g = (B[:, 1] + u) % 1.0
    z = -0.50 + 1.06 * g
    ray = (0.03 + 0.42 * (_rayon_sablier(z) - 0.10)) * (0.55 + 0.45 * B[:, 3])
    ang = 2 * PI * (2.5 * g + B[:, 0] / 3.0) + 0.5 * B[:, 3]
    C1 = np.stack([ray * np.cos(ang), ray * np.sin(ang), z], 1)
    R1 = B[:, 2] * np.sin(PI * g) ** 0.5
    T = Pm["vent"]  # (angle, rayon, phase, taille) : le tourbillon de sable autour du fruit
    g2 = (T[:, 2] + u) % 1.0
    ang2 = T[:, 0] + 2 * PI * g2
    ray2 = T[:, 1] * (0.80 + 0.30 * g2)
    C2 = np.stack([ray2 * np.cos(ang2), ray2 * np.sin(ang2), -0.95 + 2.0 * g2], 1)
    R2 = T[:, 3] * np.sin(PI * g2) ** 0.6
    Q = Pm["miettes"]  # (angle, rayon, phase, taille) : la queue qui s'effrite
    g3 = (Q[:, 2] + 2 * u) % 1.0
    C3 = np.stack([Q[:, 1] * np.cos(Q[:, 0]), Q[:, 1] * np.sin(Q[:, 0]) - 0.02, 1.36 - 0.42 * g3 ** 1.6], 1)
    R3 = Q[:, 3] * (1 - g3) ** 0.5
    billes(coll, "br_f_sable_grains", np.concatenate([C1, C2, C3]), np.maximum(np.concatenate([R1, R2, R3]), 1e-4), bpy.data.materials["br_f_grain_sable"], np.concatenate([B[:, 3], T[:, 2], Q[:, 2]]), sub=1, doux=False)


def construire_sable(graine=67):
    t0 = time.time()
    rng = np.random.default_rng(graine)
    coll = E.collection(PRE + "sable")
    verre = mat_verre("br_f_verre_ambre", (1.0, 0.84, 0.52), 1.48, 0.03, (1.0, 0.62, 0.22), 0.75)
    sable = mat_sable()
    gres = mat_sable("br_f_gres", (0.42, 0.26, 0.13), 0.03)
    E.mat_lueur("br_f_grain_sable", (1.0, 0.76, 0.32), 3.6, par_alea=0.5)
    zz = np.linspace(0.85, -0.85, 61)
    E.objet(coll, "br_f_sable_verre", *tour_de(_rayon_sablier(zz), zz, 72), verre)
    # le sable : un tas en bas… et un tas collé en haut (il tombe vers le haut)
    zb = np.linspace(-0.62, -0.845, 10)
    E.objet(coll, "br_f_sable_tas_bas", *tour_de(np.concatenate([[0.0], _rayon_sablier(zb) * 0.965, [0.0]]), np.concatenate([[-0.44], zb, [-0.845]]), 48), sable)
    zh = np.linspace(0.845, 0.70, 8)
    E.objet(coll, "br_f_sable_tas_haut", *tour_de(np.concatenate([[0.0], _rayon_sablier(zh) * 0.965, [0.0]]), np.concatenate([[0.845], zh, [0.56]]), 48), sable)
    rr = float(_rayon_sablier(0.85)) + 0.035
    for nom_c, z0, z1 in (("haut", 0.85, 0.93), ("bas", -0.93, -0.85)):
        E.objet(coll, "br_f_sable_socle_" + nom_c, *tour_de(np.array([0.0, rr * 0.9, rr, rr, rr * 0.9, 0.0]), np.array([z1 + 0.012, z1 + 0.012, z1, z0, z0 - 0.012, z0 - 0.012]), 48), gres)
    # la couronne de petites dunes
    parts = []
    for k in range(9):
        s = np.linspace(0, 1, 10)
        a = 2 * PI * k / 9 + (s - 0.5) * 0.62
        C = np.stack([0.26 * np.cos(a), 0.26 * np.sin(a), 0.945 + 0.085 * np.sin(PI * s)], 1)
        parts.append((*tube(C, 0.05 * np.sin(PI * s) ** 0.7 + 0.004, 7), {}))
    V, Fa, _ = joindre(parts)
    E.objet(coll, "br_f_sable_dunes", V, Fa, sable)
    # la queue de sable durci, vrillée
    s = np.linspace(0, 1, 16)
    C = np.stack([0.035 * np.sin(5.0 * s) * (1 - s), 0.035 * np.cos(5.0 * s) * (1 - s) - 0.035, 0.94 + 0.46 * s], 1)
    E.objet(coll, "br_f_sable_queue", *tube(C, 0.062 * (1 - s) ** 0.8 + 0.006, 8), sable)
    n = 170
    grains = np.stack([np.arange(n) % 3, rng.random(n), 0.015 + 0.015 * rng.random(n), rng.random(n)], 1).astype(np.float64)
    m = 46
    vent = np.stack([rng.random(m) * 2 * PI, 0.95 + 0.25 * rng.random(m), rng.random(m), 0.008 + 0.010 * rng.random(m)], 1)
    q = 16
    miettes = np.stack([rng.random(q) * 2 * PI, 0.05 + 0.10 * rng.random(q), rng.random(q), 0.008 + 0.010 * rng.random(q)], 1)
    MEM["sable"] = {"grains": grains, "vent": vent, "miettes": miettes}
    _sable_vivant(coll, 0.0)
    return _bilan(coll, "sable", t0)


# ---------- 12. le fruit de la Résurrection ----------
def _rayon_lanterne(z):
    t = np.clip(np.abs(np.asarray(z, np.float64)) / 0.60, 0, 1)
    return 0.60 * (1 - 0.55 * t ** 2.6)


def mat_papier():
    """Le papier de la lanterne : il laisse passer la lumière de la flamme."""
    m, nt = E._mat("br_f_papier")
    sortie = nt.nodes.new("ShaderNodeOutputMaterial")
    d = _shader(nt, "ShaderNodeBsdfDiffuse")
    d.inputs[0].default_value = (0.93, 0.95, 0.90, 1)
    tr = _shader(nt, "ShaderNodeBsdfTranslucent")
    tr.inputs[0].default_value = (0.60, 1.0, 0.74, 1)
    bosse = nt.nodes.new("ShaderNodeBump")
    bosse.inputs["Strength"].default_value = 0.25
    bosse.inputs["Distance"].default_value = 0.01
    nt.links.new(_bruit(nt, 38.0, 5.0), bosse.inputs["Height"])
    nt.links.new(bosse.outputs[0], d.inputs["Normal"])
    nt.links.new(_melange(nt, 0.62, d.outputs[0], tr.outputs[0]), sortie.inputs[0])
    return m


def _resurrection_vivante(coll, u, i=0):
    Pm = MEM.get("resurrection")
    if Pm is None:
        return
    regler(coll, "anim_p", 0.55 + 0.45 * math.sin(2 * PI * 5 * u) * math.sin(2 * PI * 3 * u))
    parts = [F._flamme((0.0, 0.0, -0.46), 0.86, 0.15, 0.4, u, cotes=10, rangs=20), F._flamme((0.0, 0.0, -0.46), 0.52, 0.085, 2.3, u, cotes=8, rangs=16, tours=3)]
    C, R, A = [], [], []
    for k in range(3):  # les trois feux follets, qui tournent autour de la lanterne
        ang = 2 * PI * (u + k / 3.0)
        ray = 1.02 + 0.06 * math.sin(2 * PI * (2 * u + k / 3.0))
        z = (-0.30, 0.12, 0.50)[k] + 0.07 * math.sin(2 * PI * (u + 0.37 * k))
        pied = (ray * math.cos(ang), ray * math.sin(ang), z)
        parts.append(F._flamme(pied, 0.30, 0.055, 1.1 + 2.0 * k, u, penche=(0.16 * math.sin(ang), -0.16 * math.cos(ang)), cotes=7, rangs=12, tours=3))
        C.append(pied)
        R.append(0.038)
        A.append(k / 3.0)
    V, Fa, at = joindre(parts)
    remplacer(coll, "br_f_resurrection_flammes", V, Fa, bpy.data.materials["br_f_flamme_verte"], at)
    B = Pm["brume"]  # (angle, phase, taille, hasard) : le souffle glacé qui tombe le long du papier
    g = (B[:, 1] + u * (1 + (B[:, 3] > 0.5))) % 1.0
    z = 0.72 - 1.55 * g
    ray = _rayon_lanterne(np.clip(z, -0.6, 0.6)) + 0.07 + 0.12 * g
    ang = B[:, 0] + 0.8 * np.sin(2 * PI * (g + B[:, 3]))
    Cb = np.stack([ray * np.cos(ang), ray * np.sin(ang), z], 1)
    Rb = np.maximum(B[:, 2] * np.sin(PI * g) ** 0.6, 1e-4)
    billes(coll, "br_f_resurrection_brume", np.concatenate([np.asarray(C), Cb]), np.concatenate([R, Rb]), bpy.data.materials["br_f_brume_froide"], np.concatenate([A, B[:, 3]]), sub=1)


def construire_resurrection(graine=73):
    t0 = time.time()
    rng = np.random.default_rng(graine)
    coll = E.collection(PRE + "resurrection")
    papier = mat_papier()
    bois = mat_uni("br_f_bois_noir", (0.06, 0.045, 0.04), 0.35, 0.0, 0.6)
    mat_flamme_coul("br_f_flamme_verte", [(0.0, (0.85, 1.0, 0.80)), (0.2, (0.30, 1.0, 0.45)), (0.55, (0.05, 0.75, 0.30)), (1.0, (0.0, 0.25, 0.14))])
    E.mat_lueur("br_f_brume_froide", (0.70, 1.0, 0.88), 2.2, par_alea=0.5)
    glace = G.mat_glace()
    zz = np.linspace(0.60, -0.60, 97)
    rr = _rayon_lanterne(zz) * (1 + 0.016 * np.cos(2 * PI * zz / 0.1))
    E.objet(coll, "br_f_resurrection_papier", *tour_de(rr, zz, 80), papier)
    parts = [(*tube(cercle(float(_rayon_lanterne(z)) * 1.018, 64, float(z)), 0.008, 5), {}) for z in np.arange(-0.55, 0.56, 0.1)]
    V, Fa, _ = joindre(parts)
    E.objet(coll, "br_f_resurrection_cercles", V, Fa, bois)
    r0 = float(_rayon_lanterne(0.60)) + 0.012
    for nom_c, za, zb in (("haut", 0.69, 0.59), ("bas", -0.59, -0.69)):
        E.objet(coll, "br_f_resurrection_bord_" + nom_c, *tour_de(np.array([0.0, r0, r0, 0.0]), np.array([za, za, zb, zb]), 48), bois)
    V0, F0 = E._ico(2)
    E.objet(coll, "br_f_resurrection_coeur", V0 * 0.11 + np.array((0.0, 0.0, -0.22)), F0, mat_pouls("br_f_coeur_vert", (0.35, 1.0, 0.55), 8.0, 6.0))
    # la queue : un archet (la baguette cambrée, la mèche tendue, la hausse)
    s = np.linspace(0, 1, 24)
    a, b = np.array((0.02, 0.0, 0.69)), np.array((0.42, -0.06, 1.52))
    d = b - a
    lg = float(np.linalg.norm(d))
    d /= lg
    cote = np.cross(d, (0.0, 1.0, 0.0))
    cote /= np.linalg.norm(cote)
    C = a[None, :] + d[None, :] * (lg * s)[:, None] + cote[None, :] * (0.045 * np.sin(PI * s))[:, None]
    E.objet(coll, "br_f_resurrection_archet", *tube(C, 0.022 - 0.007 * s, 7), bois)
    p0, p1 = C[1] - cote * 0.045, C[-2] - cote * 0.03
    E.objet(coll, "br_f_resurrection_meche", *tube(np.stack([p0, p1]), 0.0065, 5), mat_uni("br_f_crin", (0.95, 0.95, 0.90), 0.5, lueur=(0.8, 1.0, 0.9), force=0.4))
    E.objet(coll, "br_f_resurrection_hausse", *tube(np.stack([C[1] + cote * 0.016, p0 - cote * 0.010]), 0.032, 4), bois, doux=False)
    # le givre au bord du papier
    parts = []
    for k in range(18):
        az = 2 * PI * k / 18 + 0.3 * rng.random()
        axe = (math.cos(az) * 0.8, math.sin(az) * 0.8, 0.5 + 0.5 * rng.random())
        parts.append((*cristal((r0 * math.cos(az), r0 * math.sin(az), 0.66), axe, 0.06 + 0.10 * rng.random(), 0.016 + 0.012 * rng.random(), 5), {}))
    for k in range(14):
        az = 2 * PI * k / 14 + 0.3 * rng.random()
        axe = (math.cos(az) * 0.5, math.sin(az) * 0.5, -1.0)
        parts.append((*cristal((r0 * math.cos(az), r0 * math.sin(az), -0.67), axe, 0.08 + 0.16 * rng.random(), 0.016 + 0.012 * rng.random(), 5, pointe=0.3), {}))
    V, Fa, _ = joindre(parts)
    E.objet(coll, "br_f_resurrection_givre", V, Fa, glace, doux=False)
    n = 60
    MEM["resurrection"] = {"brume": np.stack([rng.random(n) * 2 * PI, rng.random(n), 0.010 + 0.014 * rng.random(n), rng.random(n)], 1)}
    _resurrection_vivante(coll, 0.0)
    return _bilan(coll, "resurrection", t0)


# ---------- 13. le fruit du Fil ----------
def mat_fil(nom, couleur):
    m, nt, bsdf = _principled(nom)
    _coul(bsdf, "Base Color", couleur)
    E._regler(bsdf, "Roughness", 0.55)
    E._regler(bsdf, "Sheen Weight", 0.7)
    _coul(bsdf, "Emission Color", couleur)
    E._regler(bsdf, "Emission Strength", 0.07)
    return m


def _fil_tendu(Pm, k, s, u):
    """Les points (s de 0 à 1) du fil tendu k, qui vibre comme une corde."""
    d, cote, ph = Pm["dirs"][k], Pm["cotes"][k], Pm["phases"][k]
    s = np.asarray(s, np.float64)
    return d[None, :] * (0.70 + 1.02 * s)[:, None] + cote[None, :] * (0.024 * np.sin(PI * s) * math.sin(2 * PI * 3 * u + ph))[:, None]


def _fil_vivant(coll, u, i=0):
    Pm = MEM.get("fil")
    if Pm is None:
        return
    n = len(Pm["dirs"])
    parts = [(*tube(_fil_tendu(Pm, k, np.linspace(0, 1, 24), u), 0.0055, 4), {}) for k in range(n)]
    for niveau in (0.36, 0.62, 0.88):  # les traverses de la toile
        for k in range(n - 1):
            a, b = _fil_tendu(Pm, k, [niveau], u)[0], _fil_tendu(Pm, k + 1, [niveau], u)[0]
            t = np.linspace(0, 1, 8)[:, None]
            vers = (a + b) / np.linalg.norm(a + b)
            C = a[None, :] * (1 - t) + b[None, :] * t - vers[None, :] * (0.05 * np.sin(PI * t))
            parts.append((*tube(C, 0.0042, 4), {}))
    V, Fa, _ = joindre(parts)
    remplacer(coll, "br_f_fil_toile", V, Fa, bpy.data.materials["br_f_fil_blanc"])
    C, R, A = [], [], []
    for k in range(n):  # la lumière qui file le long des fils
        for j in range(2):
            g = (u + k / n + j / 2.0) % 1.0
            C.append(_fil_tendu(Pm, k, [g], u)[0])
            R.append(0.020 * math.sin(PI * g) ** 0.5 + 1e-4)
            A.append(k / n)
    billes(coll, "br_f_fil_perles", C, R, bpy.data.materials["br_f_perle_fil"], A, sub=1)


def construire_fil(graine=71):
    t0 = time.time()
    rng = np.random.default_rng(graine)
    coll = E.collection(PRE + "fil")
    rose = mat_fil("br_f_fil_rose", (1.0, 0.24, 0.54))
    blanc = mat_fil("br_f_fil_blanc", (0.98, 0.93, 0.95))
    E.mat_lueur("br_f_perle_fil", (1.0, 0.70, 0.88), 9.0, par_alea=0.3)
    V0, F0 = E._ico(3)
    E.objet(coll, "br_f_fil_fond", V0 * 0.69 * np.array((1.0, 1.0, 1.05)), F0, mat_uni("br_f_fil_dessous", (0.50, 0.10, 0.28), 0.8))
    for nom_c, mat, nb in (("rose", rose, 62), ("blanc", blanc, 24)):  # la pelote : des tours de fil dans tous les sens
        parts = []
        for k in range(nb):
            nrm = rng.normal(0, 1, 3)
            nrm /= np.linalg.norm(nrm)
            ray = 0.70 + 0.035 * rng.random()
            h = 0.30 * (rng.random() - 0.5)
            C = pencher(cercle(math.sqrt(ray * ray - h * h), 56, h), nrm)
            C[:, 2] *= 1.05
            parts.append((*tube(C, 0.0125, 5), {}))
        V, Fa, _ = joindre(parts)
        E.objet(coll, "br_f_fil_pelote_" + nom_c, V, Fa, mat)
    # les fils tendus dans l'air : un éventail, comme un quart de toile
    b0 = np.array((0.72, -0.42, 0.55))
    b0 /= np.linalg.norm(b0)
    p = np.cross(b0, (0.0, 0.0, 1.0))
    p /= np.linalg.norm(p)
    q = np.cross(p, b0)
    dirs = []
    for al in np.linspace(-0.62, 0.62, 6):
        d = b0 * math.cos(al) + q * math.sin(al)
        dirs.append(d / np.linalg.norm(d))
    MEM["fil"] = {"dirs": dirs, "cotes": [p] * 6, "phases": [float(x) for x in rng.random(6) * 2 * PI]}
    # la queue : une aiguille d'or plantée dans la pelote, son chas, et le brin qui y passe
    axe = np.array((-0.38, 0.12, 0.92))
    axe /= np.linalg.norm(axe)
    pied = axe * 0.25
    s = np.linspace(0, 1, 14)
    or_ = mat_uni("br_f_or", (1.0, 0.76, 0.28), 0.16, 1.0)
    E.objet(coll, "br_f_fil_aiguille", *tube(pied[None, :] + axe[None, :] * (1.12 * s)[:, None], 0.004 + 0.012 * np.minimum(1.0, 6 * s), 7), or_)
    haut = pied + axe * 1.15
    a1 = np.cross(axe, (0.0, 1.0, 0.0))
    a1 /= np.linalg.norm(a1)
    t = np.linspace(0, 2 * PI, 25)
    E.objet(coll, "br_f_fil_chas", *tube(haut[None, :] + axe[None, :] * (0.055 * np.cos(t))[:, None] + a1[None, :] * (0.028 * np.sin(t))[:, None], 0.009, 6), or_)
    fin = np.array((0.30, 0.28, 0.58))
    fin = fin / np.linalg.norm(fin) * 0.72
    t = np.linspace(0, 1, 26)[:, None]
    C = haut[None, :] * (1 - t) + fin[None, :] * t + np.array((0.0, 0.0, -1.0))[None, :] * (0.26 * np.sin(PI * t) ** 1.2)
    E.objet(coll, "br_f_fil_brin", *tube(C, 0.008, 5), rose)
    _fil_vivant(coll, 0.0)
    return _bilan(coll, "fil", t0)


# ---------- 14. le fruit de l'Éclosion ----------
def mat_petale():
    """Un pétale violet et nacré, veiné d'or (« long » : du pied à la pointe, « alea » : d'un bord à l'autre)."""
    m, nt, bsdf = _principled("br_f_petale")
    s, t = E._attr(nt, "long"), E._attr(nt, "alea")
    at = E._math(nt, "ABSOLUTE", t)
    centre = E._math(nt, "POWER", E._math(nt, "SUBTRACT", 1.0, at), 22.0)
    cotes = E._math(nt, "POWER", E._math(nt, "ABSOLUTE", E._math(nt, "SINE", E._math(nt, "SUBTRACT", E._math(nt, "MULTIPLY", at, 10.0), E._math(nt, "MULTIPLY", s, 5.0)))), 30.0)
    veines = E._math(nt, "MULTIPLY", E._math(nt, "MAXIMUM", centre, E._math(nt, "MULTIPLY", cotes, 0.75)), E._math(nt, "SUBTRACT", 1.0, E._math(nt, "POWER", s, 6.0)))
    violet = E._mel(nt, s, (0.07, 0.02, 0.19), (0.33, 0.13, 0.70))
    nt.links.new(E._mel(nt, veines, violet, (1.0, 0.72, 0.26)), bsdf.inputs["Base Color"])
    nt.links.new(veines, bsdf.inputs["Metallic"])
    E._regler(bsdf, "Roughness", 0.30)
    E._regler(bsdf, "Coat Weight", 0.8)
    E._regler(bsdf, "Coat Roughness", 0.12)
    E._regler(bsdf, "Sheen Weight", 0.5)
    _coul(bsdf, "Emission Color", (1.0, 0.70, 0.25))
    nt.links.new(E._math(nt, "MULTIPLY", veines, E._math(nt, "ADD", 0.5, E._math(nt, "MULTIPLY", _pouls(nt), 1.6))), bsdf.inputs["Emission Strength"])
    return m


def _petale(theta, base_z, longueur, largeur, ouvre, bombe=0.34, ns=24, nt=13, vrille=0.0):
    """Un pétale : il part du pied, se bombe et rejoint l'axe à sa pointe ; ouvre : l'angle dont il se couche vers le dehors."""
    s = np.broadcast_to(np.linspace(0, 1, ns)[:, None], (ns, nt))
    t = np.broadcast_to(np.linspace(-1, 1, nt)[None, :], (ns, nt))
    w = largeur * np.sin(PI * s ** 0.75) ** 0.8 * (1 - 0.15 * s)
    x = bombe * np.sin(PI * s) ** 0.9 * (1 - 0.35 * t * t) + 0.02
    y = w * t
    z = longueur * s
    c, sn = math.cos(ouvre), math.sin(ouvre)
    x2, z2 = x * c + z * sn, -x * sn + z * c
    a = theta + vrille * s
    P = np.stack([x2 * np.cos(a) - y * np.sin(a), x2 * np.sin(a) + y * np.cos(a), base_z + z2], -1)
    return P, s, t


def _eclosion_vivante(coll, u, i=0):
    Pm = MEM.get("eclosion")
    if Pm is None:
        return
    o = cloche(u, 0.18, 0.42, 0.60, 0.86)
    regler(coll, "anim_p", o)
    parts = []
    for (n, dec, base_z, longueur, largeur, bombe, ouvre, vrille) in Pm["couches"]:
        for k in range(n):
            P, S, T = _petale(2 * PI * k / n + dec, base_z, longueur, largeur, ouvre * o * (1 + 0.12 * math.sin(2 * PI * (2 * u + k / n))), bombe, vrille=vrille)
            V, Fq = surface(P, False, haut_en_bas=False)
            parts.append((V, Fq, {"long": S.ravel(), "alea": T.ravel()}))
    V, Fa, at = joindre(parts)
    remplacer(coll, "br_f_eclosion_petales", V, Fa, bpy.data.materials["br_f_petale"], at)
    Vp, Fp = [], []
    for j, (a0, ph, vit, ray, taille, al) in enumerate(Pm["volants"]):  # les pétales qui s'échappent en tourbillon
        g = (ph + u * vit) % 1.0
        ang = a0 + 2 * PI * 1.25 * g
        c = np.array([(ray + 0.30 * g) * math.cos(ang), (ray + 0.30 * g) * math.sin(ang), -0.25 + 1.55 * g])
        tw = 2 * PI * (3 * g + al)
        a = np.array([math.cos(tw) * math.cos(ang), math.cos(tw) * math.sin(ang), math.sin(tw)])
        b = np.cross(a, (math.sin(ang + al), -math.cos(ang + al), 0.3))
        b /= np.linalg.norm(b) + 1e-9
        k = taille * math.sin(PI * g) ** 0.6 * (0.30 + 0.70 * o) + 1e-4
        Vp += [c + a * k, c + b * k * 0.5, c - a * k, c - b * k * 0.5]
        Fp.append([4 * j, 4 * j + 1, 4 * j + 2, 4 * j + 3])
    remplacer(coll, "br_f_eclosion_envol", np.array(Vp), np.array(Fp), bpy.data.materials["br_f_petale_volant"], doux=False)


def construire_eclosion(graine=79):
    t0 = time.time()
    rng = np.random.default_rng(graine)
    coll = E.collection(PRE + "eclosion")
    mat_petale()
    mat_uni("br_f_petale_volant", (0.52, 0.22, 0.95), 0.4, lueur=(0.72, 0.36, 1.0), force=0.45)
    vert = mat_uni("br_f_sepale_sombre", (0.07, 0.16, 0.10), 0.55, grain=30.0)
    V0, F0 = E._ico(2)
    E.objet(coll, "br_f_eclosion_coeur", V0 * 0.16 + np.array((0.0, 0.0, 0.05)), F0, mat_pouls("br_f_coeur_fleur", (1.0, 0.62, 0.70), 1.2, 14.0))
    parts = []
    for k in range(5):  # les sépales au pied du bouton
        P, S, T = _petale(2 * PI * (k + 0.5) / 5, -0.66, 0.50, 0.22, -0.05, 0.40, ns=10, nt=7)
        parts.append((*surface(P, False, haut_en_bas=False), {}))
    V, Fa, _ = joindre(parts)
    E.objet(coll, "br_f_eclosion_sepales", V, Fa, vert)
    s = np.linspace(0, 1, 14)
    C = np.stack([0.16 * s ** 2, 0.06 * np.sin(PI * s), -0.64 - 0.40 * s], 1)
    E.objet(coll, "br_f_eclosion_queue", *tube(C, 0.040 - 0.014 * s, 8), vert)
    couches = [(5, 0.0, -0.62, 1.16, 0.37, 0.41, 0.52, 0.25), (5, PI / 5, -0.60, 1.24, 0.31, 0.32, 0.32, 0.35), (3, 0.5, -0.56, 1.28, 0.24, 0.21, 0.13, 0.5)]
    m = 20
    volants = [(float(rng.random() * 2 * PI), float(rng.random()), float(1 + (j % 2)), 0.72 + 0.30 * float(rng.random()), 0.060 + 0.035 * float(rng.random()), float(rng.random())) for j in range(m)]
    MEM["eclosion"] = {"couches": couches, "volants": volants}
    _eclosion_vivante(coll, 0.0)
    return _bilan(coll, "eclosion", t0)


# ---------- 15. le fruit du Découpage ----------
def mat_laque():
    """Une laque rouge profonde, deux filets d'or et des paillettes ; le décor est pris sur la place de repos de chaque
    point (les attributs rx, ry, rz) : il suit les morceaux quand ils bougent."""
    m, nt, bsdf = _principled("br_f_laque")
    rz = E._attr(nt, "rz")
    comb = nt.nodes.new("ShaderNodeCombineXYZ")
    nt.links.new(E._attr(nt, "rx"), comb.inputs[0])
    nt.links.new(E._attr(nt, "ry"), comb.inputs[1])
    nt.links.new(rz, comb.inputs[2])
    paillettes = E._borne(nt, E._math(nt, "MULTIPLY", E._math(nt, "SUBTRACT", _bruit(nt, 70.0, 2.0, vecteur=comb.outputs[0]), 0.64), 30.0))
    filets = E._math(nt, "MAXIMUM", E._math(nt, "LESS_THAN", E._math(nt, "ABSOLUTE", E._math(nt, "SUBTRACT", rz, 0.30)), 0.020), E._math(nt, "LESS_THAN", E._math(nt, "ABSOLUTE", E._math(nt, "ADD", rz, 0.34)), 0.020))
    dore = E._math(nt, "MAXIMUM", paillettes, filets)
    rouge = E._mel(nt, _bruit(nt, 3.0, 3.0, vecteur=comb.outputs[0]), (0.34, 0.012, 0.03), (0.72, 0.06, 0.07))
    nt.links.new(E._mel(nt, dore, rouge, (1.0, 0.76, 0.28)), bsdf.inputs["Base Color"])
    nt.links.new(dore, bsdf.inputs["Metallic"])
    E._regler(bsdf, "Roughness", 0.20)
    E._regler(bsdf, "Coat Weight", 1.0)
    E._regler(bsdf, "Coat Roughness", 0.05)
    return m


def mat_creme():
    """La chair du fruit, là où il est coupé : elle s'allume quand les morceaux se recollent."""
    m, nt, bsdf = _principled("br_f_creme")
    _coul(bsdf, "Base Color", (0.97, 0.88, 0.66))
    E._regler(bsdf, "Roughness", 0.5)
    _coul(bsdf, "Emission Color", (1.0, 0.72, 0.25))
    nt.links.new(E._math(nt, "ADD", 0.22, E._math(nt, "MULTIPLY", _pouls(nt), 3.0)), bsdf.inputs["Emission Strength"])
    return m


def _decoupage_vivant(coll, u, i=0):
    Pm = MEM.get("decoupage")
    if Pm is None:
        return
    e = float(lisse(0.06, 0.26, u) - lisse(0.84, 0.90, u))  # écartés… puis recollés d'un coup
    regler(coll, "anim_p", math.exp(-((u - 0.905) / 0.03) ** 2) + 0.25 * e)
    Vd, Fd, Vi, Fi = [], [], [], []
    nd = ni = 0
    for M in Pm["morceaux"]:
        ang = e * (M["incl"] + M["amp"] * math.sin(2 * PI * M["m"] * u + M["ph"]))
        dep = M["dir"] * (0.20 * e + 0.035 * e * math.sin(2 * PI * 2 * u + M["ph"]))
        a = tourner(M["Vd"] - M["centre"], M["axe"], ang) + M["centre"] + dep
        b = tourner(M["Vi"] - M["centre"], M["axe"], ang) + M["centre"] + dep
        Vd.append(a)
        Fd.append(M["Fd"] + nd)
        nd += len(a)
        Vi.append(np.concatenate([a, b]))
        Fi.append(M["Fi"] + ni)
        ni += 2 * len(a)
    remplacer(coll, "br_f_decoupage_dehors", np.concatenate(Vd), np.concatenate(Fd), bpy.data.materials["br_f_laque"], Pm["repos"])
    remplacer(coll, "br_f_decoupage_dedans", np.concatenate(Vi), np.concatenate(Fi), bpy.data.materials["br_f_creme"], doux=False)
    Q = Pm["queue"]  # la queue et sa feuille : un morceau comme les autres, qui flotte au-dessus
    ang = e * 0.5 * math.sin(2 * PI * u + 1.0)
    dep = np.array((0.0, 0.0, 1.0)) * (0.22 * e + 0.03 * e * math.sin(2 * PI * 2 * u))
    remplacer(coll, "br_f_decoupage_queue", tourner(Q["V"] - Q["centre"], (0.3, 1.0, 0.2), ang) + Q["centre"] + dep, Q["F"], bpy.data.materials["br_f_queue_decoupage"])


def construire_decoupage(graine=83, k_morceaux=13):
    t0 = time.time()
    rng = np.random.default_rng(graine)
    coll = E.collection(PRE + "decoupage")
    mat_laque()
    mat_creme()
    mat_uni("br_f_queue_decoupage", (0.16, 0.30, 0.12), 0.5, grain=24.0)
    V0, F0 = E._ico(7)
    D = V0 / np.linalg.norm(V0, axis=1, keepdims=True)
    r = 0.80 * (1 - 0.10 * D[:, 2]) * (1 - 0.16 * np.exp(-(1 - D[:, 2]) / 0.05))  # rond, plus large en bas, un creux en haut
    P = D * r[:, None] * np.array((1.0, 1.0, 0.94))
    S = directions(k_morceaux, graine, 0.9)
    centres = P[F0].mean(axis=1)
    centres /= np.linalg.norm(centres, axis=1, keepdims=True)
    cellule = np.argmax(centres @ S.T, axis=1)
    morceaux = []
    for c in range(k_morceaux):
        Fc = F0[cellule == c]
        if len(Fc) == 0:
            continue
        ids, inv = np.unique(Fc, return_inverse=True)
        Fl = np.asarray(inv).reshape(-1, 3)
        n = len(ids)
        Vd = P[ids]
        aretes = set()
        for a, b, c2 in Fl.tolist():
            aretes.update(((a, b), (b, c2), (c2, a)))
        murs = []
        for (a, b) in aretes:
            if (b, a) not in aretes:  # un bord du morceau : son flanc, jusqu'à la chair
                murs += [(b, a, a + n), (b, a + n, b + n)]
        Fi = np.concatenate([Fl[:, ::-1] + n, np.array(murs, np.int64).reshape(-1, 3)])
        centre = Vd.mean(axis=0)
        axe = rng.normal(0, 1, 3)
        axe /= np.linalg.norm(axe)
        morceaux.append({"Vd": Vd, "Vi": Vd * 0.60, "Fd": Fl, "Fi": Fi, "centre": centre, "dir": centre / np.linalg.norm(centre), "axe": axe,
                         "amp": 0.25 + 0.5 * float(rng.random()), "m": int(1 + rng.integers(0, 3)), "ph": float(rng.random() * 2 * PI), "incl": float(rng.normal(0, 0.35))})
    V0b, F0b = E._ico(4)
    E.objet(coll, "br_f_decoupage_coeur", V0b * 0.24, F0b, mat_pouls("br_f_coeur_or", (1.0, 0.80, 0.40), 2.2, 10.0))
    # la queue et sa feuille
    s = np.linspace(0, 1, 10)
    Vq, Fq = tube(np.stack([0.05 * s ** 2, np.zeros(10), 0.70 + 0.26 * s], 1), 0.034 - 0.012 * s, 8)
    Pf, _, _ = _petale(0.4, 0.0, 0.34, 0.11, 1.15, 0.05, ns=8, nt=5)
    Vf, Ff = surface(Pf + np.array((0.02, 0.0, 0.86)), False, haut_en_bas=False)
    Vt, Ft, _ = joindre([(Vq, Fq, {}), (Vf, Ff, {})])
    tout = np.concatenate([M["Vd"] for M in morceaux])
    MEM["decoupage"] = {"morceaux": morceaux, "repos": {"rx": tout[:, 0], "ry": tout[:, 1], "rz": tout[:, 2]}, "queue": {"V": Vt, "F": Ft, "centre": np.array((0.0, 0.0, 0.80))}}
    _decoupage_vivant(coll, 0.0)
    return _bilan(coll, "decoupage", t0)


# ---------- la liste : ces fruits rejoignent ceux des deux premiers modules ----------
F.FRUITS.update({
    "operation": {"coll": PRE + "operation", "construire": construire_operation, "anim": _ope_vivant, "teintes": {"froide": (0.45, 0.62, 1.0), "feu": (0.30, 1.0, 0.92)}, "lampes": (1.0, 0.8, 1.0), "cle": 150.0, "cible": (0.03, 0.0, 0.16), "recul": 0.95},
    "sable": {"coll": PRE + "sable", "construire": construire_sable, "anim": _sable_vivant, "teintes": {"froide": (1.0, 0.86, 0.58), "feu": (1.0, 0.50, 0.15)}, "lampes": (0.8, 0.9, 1.0), "cle": 140.0, "cible": (0.0, 0.0, 0.20), "recul": 1.08},
    "resurrection": {"coll": PRE + "resurrection", "construire": construire_resurrection, "anim": _resurrection_vivante, "teintes": {"froide": (0.50, 1.0, 0.80), "feu": (0.30, 1.0, 0.50)}, "lampes": (0.6, 0.5, 0.7), "cle": 60.0, "cible": (0.08, 0.0, 0.30), "recul": 1.08},
    "fil": {"coll": PRE + "fil", "construire": construire_fil, "anim": _fil_vivant, "teintes": {"froide": (1.0, 0.78, 0.92), "feu": (1.0, 0.35, 0.60)}, "lampes": (0.9, 0.8, 1.0), "cle": 112.0, "cible": (0.12, 0.0, 0.22), "recul": 1.12},
    "eclosion": {"coll": PRE + "eclosion", "construire": construire_eclosion, "anim": _eclosion_vivante, "teintes": {"froide": (0.70, 0.55, 1.0), "feu": (1.0, 0.45, 0.80)}, "lampes": (1.0, 0.8, 1.0), "cle": 118.0, "cible": (0.0, 0.0, 0.05), "recul": 1.0},
    "decoupage": {"coll": PRE + "decoupage", "construire": construire_decoupage, "anim": _decoupage_vivant, "teintes": {"froide": (1.0, 0.82, 0.62), "feu": (1.0, 0.30, 0.20)}, "lampes": (0.9, 0.8, 1.0), "cle": 125.0, "cible": (0.0, 0.0, 0.08), "recul": 1.0},
})
