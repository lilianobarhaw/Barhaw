# Les fruits du démon de Barhaw, lot 6 : six fruits INVENTÉS de plus (aucun dessin existant n'est repris).
#   · loup     : un fruit rond, blanc comme la neige, à la fourrure givrée ; un croissant de lune bleu gravé, une
#                mèche de vent en guise de queue, de la neige qui tourne autour.
#   · jouet    : un fruit de bois peint, à bandes rouges et jaunes vernies ; une clé de remontage dorée dans le dos ;
#                il tourne par à-coups, comme un mécanisme.
#   · serpent  : un nœud de huit tiges tressées, aux écailles vert sombre et or ; chaque bout finit par une lueur
#                rouge ; le nœud se tord lentement.
#   · lame     : un fruit d'acier poli, taillé en facettes comme un diamant de métal ; ses arêtes brillent.
#   · axolotl  : un fruit gélatineux rose pâle, translucide, des branchies en plumes de chaque côté ; une petite
#                entaille sur sa peau se referme sans arrêt.
#   · pinceau  : une goutte d'encre noire dont la pointe s'étire en pinceau ; des traits d'or se dessinent sur sa peau
#                (un oiseau, une vague, un nuage), puis s'effacent.
# Dans Blender :  import barhaw_fruits_v7 as L7 ; L7.F.construire("loup") ; L7.F.tour("loup")
import bpy, math, os, time
import numpy as np
import barhaw_fruit_essai as E
import barhaw_fruits_v1 as F
import barhaw_fruits_v2 as G
import barhaw_fruits_v3 as H
import barhaw_fruits_v4 as I4
import barhaw_fruits_v5 as J5

PI = math.pi
tube, joindre, directions, remplacer, _flamme = F.tube, F.joindre, F.directions, F.remplacer, F._flamme
_temps, _bruit, _bruit_boucle = F._temps, F._bruit, F._bruit_boucle
_principled, _coul, _pouls, regler, billes, cristal, pencher, tourner = G._principled, G._coul, G._pouls, G.regler, G.billes, G.cristal, G.pencher, G.tourner
battement, mat_uni, _bilan = G.battement, G.mat_uni, G._bilan
lisse, cloche, surface, tour_de, lame, mat_verre, mat_pouls, mat_flamme_coul = H.lisse, H.cloche, H.surface, H.tour_de, H.lame, H.mat_verre, H.mat_pouls, H.mat_flamme_coul
_norme, _boule, _bord = I4._norme, I4._boule, J5._bord
PRE = F.PREFIXE
VERSION = "lot6-2"
MEM = {}


def _sph(c, r, sub=3, ech=(1.0, 1.0, 1.0)):
    V0, F0 = E._ico(sub)
    return V0 * (np.asarray(ech, np.float64) * r) + np.asarray(c, np.float64), F0


def _ferme(P):
    return np.vstack([P, P[:1]])


def _arc2(cx, cy, r, a0, a1, n=14):
    a = np.linspace(a0, a1, n)
    return np.stack([cx + r * np.cos(a), cy + r * np.sin(a)], 1)


# ---------- 34. le fruit du Loup gardien ----------
LUNE = _norme((0.25, -1.0, 0.22))     # où le croissant est gravé (face à nous, un peu de côté)


def _loup_vivant(coll, u, i=0):
    M = MEM.get("loup")
    if M is None:
        return
    regler(coll, "anim_p", 0.5 + 0.5 * math.sin(2 * PI * 2 * u))
    # la mèche de vent, en guise de queue : deux volutes qui montent du sommet
    fl = [_flamme((0.0, 0.0, 0.70), 0.52, 0.060, 0.4, u, penche=(0.14, 0.02)), _flamme((0.03, 0.02, 0.70), 0.36, 0.045, 2.6, u, penche=(-0.10, 0.06))]
    V, Fa, A = joindre(fl)
    remplacer(coll, "br_f_loup_vent", V, Fa, bpy.data.materials["br_f_vent"], A)
    # la neige qui tourne autour de lui
    Gr = M["neige"]
    a = Gr[:, 0] + 2 * PI * u * Gr[:, 4]
    C = np.stack([Gr[:, 1] * np.cos(a), Gr[:, 1] * np.sin(a), Gr[:, 2] + 0.06 * np.sin(2 * PI * (u + Gr[:, 3]))], 1)
    billes(coll, "br_f_loup_neige", C, 0.008 + 0.012 * Gr[:, 3], bpy.data.materials["br_f_neige"], Gr[:, 3], sub=1, doux=False)


def construire_loup(graine=181):
    t0 = time.time()
    rng = np.random.default_rng(graine)
    coll = E.collection(PRE + "loup")
    m, nt, bsdf = _principled("br_f_fourrure")
    nt.links.new(E._mel(nt, _bruit(nt, 9.0, 3.0), (0.80, 0.88, 1.0), (1.0, 1.0, 1.0)), bsdf.inputs["Base Color"])
    E._regler(bsdf, "Roughness", 0.55)
    E._regler(bsdf, "Sheen Weight", 0.6)
    E._regler(bsdf, "Subsurface Weight", 0.3)
    E._regler(bsdf, "Subsurface Scale", 0.06)
    _bord(nt, bsdf, (0.55, 0.80, 1.0), 0.45, 2.0, 0.4)
    fourrure = m
    mat_pouls("br_f_lune", (0.15, 0.45, 1.0), 1.1, 1.6)
    mat_flamme_coul("br_f_vent", [(0.0, (0.75, 0.90, 1.0)), (0.5, (0.50, 0.75, 1.0)), (1.0, (0.92, 0.97, 1.0))], force=1.3, base=0.5)
    E.mat_lueur("br_f_neige", (0.90, 0.96, 1.0), 2.4, par_alea=0.5)
    V0, F0 = _boule(5)
    E.objet(coll, "br_f_loup_corps", V0 * np.array((0.70, 0.70, 0.66)), F0, fourrure)
    # la fourrure : des mèches courtes, couchées vers le bas ; rases là où la lune est gravée
    D = directions(1500, graine)
    pres = np.arccos(np.clip(D @ LUNE, -1, 1)) < 0.52
    gab = cristal((0, 0, 0), (0, 0, 1.0), 1.0, 0.30, 5, 0.25)
    places = []
    for k in range(len(D)):
        d = D[k]
        axe = _norme(d + np.array((0.0, 0.0, -0.55)) + rng.normal(0, 0.18, 3))
        longueur = (0.03 if pres[k] else 0.085 + 0.05 * rng.random())
        places.append((d * np.array((0.70, 0.70, 0.66)) * 0.985, axe, (0.05, 0.05, longueur), 0.0, rng.random()))
    Vf, Ff, _ = E.semer(gab, places)
    E.objet(coll, "br_f_loup_meches", Vf, Ff, fourrure)
    # le croissant de lune, gravé en bleu : deux arcs qui se rejoignent en pointes
    t1 = _norme(np.cross((0.0, 0.0, 1.0), LUNE))
    t2 = np.cross(LUNE, t1)
    parts = []
    for arc in (_arc2(-0.10, 0.0, 0.75, -1.1, 1.1, 22), _arc2(-0.60, 0.0, 1.073, -0.672, 0.672, 22)):
        Dp = LUNE[None, :] + (arc[:, :1] * t1[None, :] + arc[:, 1:] * t2[None, :]) * 0.42
        Dp /= np.linalg.norm(Dp, axis=1, keepdims=True)
        parts.append((*tube(Dp * np.array((0.70, 0.70, 0.66)) * 1.045, 0.014, 8), {}))
    V, Fa, _ = joindre(parts)
    E.objet(coll, "br_f_loup_lune", V, Fa, bpy.data.materials["br_f_lune"])
    n = 46
    MEM["loup"] = {"neige": np.stack([rng.random(n) * 2 * PI, 0.86 + 0.26 * rng.random(n), rng.uniform(-0.6, 0.7, n), rng.random(n), rng.integers(1, 3, n)], 1)}
    _loup_vivant(coll, 0.0)
    return _bilan(coll, "loup", t0)


# ---------- 35. le fruit du Jouet ----------
def mat_jouet():
    """Un bois peint et verni : des bandes rouges et jaunes, un filet d'or entre deux (« long » : la hauteur, de 0 à 1)."""
    m, nt, bsdf = _principled("br_f_jouet")
    s = E._math(nt, "MULTIPLY", E._attr(nt, "long"), 7.0)
    f = E._math(nt, "FRACT", s)
    bande = E._math(nt, "LESS_THAN", E._math(nt, "FRACT", E._math(nt, "MULTIPLY", s, 0.5)), 0.5)
    filet = E._math(nt, "LESS_THAN", E._math(nt, "ABSOLUTE", E._math(nt, "SUBTRACT", f, 0.5)), 0.46)   # 0 : dans le filet
    peint = E._mel(nt, bande, (0.86, 0.06, 0.05), (1.0, 0.74, 0.08))
    nt.links.new(E._mel(nt, filet, (1.0, 0.82, 0.35), peint), bsdf.inputs["Base Color"])
    nt.links.new(E._math(nt, "SUBTRACT", 1.0, filet), bsdf.inputs["Metallic"])
    E._regler(bsdf, "Roughness", 0.16)
    E._regler(bsdf, "Coat Weight", 1.0)
    E._regler(bsdf, "Coat Roughness", 0.04)
    b = _bruit(nt, 26.0, 3.0)
    bosse = nt.nodes.new("ShaderNodeBump")
    bosse.inputs["Strength"].default_value = 0.12
    bosse.inputs["Distance"].default_value = 0.01
    nt.links.new(b, bosse.inputs["Height"])
    nt.links.new(bosse.outputs[0], bsdf.inputs["Normal"])
    return m


def _cran(u, crans=12):
    """Le tour par à-coups : crans arrêts par tour, un petit élan entre deux."""
    x = u * crans
    return (math.floor(x) + lisse(0.0, 0.45, x - math.floor(x))) / crans


def _jouet_vivant(coll, u, i=0):
    M = MEM.get("jouet")
    if M is None:
        return
    # il tourne par à-coups (le tour ajoute sa rotation régulière : on la corrige), et tressaute à chaque cran
    x = u * 12 - math.floor(u * 12)
    saut = 0.03 * math.exp(-((x - 0.45) / 0.10) ** 2)
    delta = 2 * PI * (_cran(u) - u)
    pose = lambda V: tourner(V + np.array((0.0, 0.0, saut)), (0, 0, 1.0), delta)
    for nom, mat in (("corps", "br_f_jouet"), ("bouton", "br_f_jouet_rouge"), ("clous", "br_f_jouet_or"), ("tige", "br_f_jouet_or")):
        V, Fa, A = M[nom]
        remplacer(coll, f"br_f_jouet_{nom}", pose(V), Fa, bpy.data.materials[mat], A)
    # la clé de remontage, dans le dos : elle tourne d'un quart de tour à chaque cran
    V, Fa = M["cle"]
    Vc = tourner(V, (0, 1.0, 0), 2 * PI * _cran(u, 12) * 3)
    remplacer(coll, "br_f_jouet_cle", pose(Vc + np.array((0.0, 0.86, 0.05))), Fa, bpy.data.materials["br_f_jouet_or"])
    # les confettis qui tombent autour
    Gr = M["confettis"]
    s = (Gr[:, 3] + u) % 1.0
    a = Gr[:, 0] + 2 * PI * 0.5 * s
    C = np.stack([Gr[:, 1] * np.cos(a), Gr[:, 1] * np.sin(a), 0.95 - 1.7 * s], 1)
    for k in range(3):
        qui = (np.arange(len(Gr)) % 3) == k
        billes(coll, f"br_f_jouet_confettis_{k}", C[qui], 0.016 * np.sin(PI * s[qui]) + 1e-4, bpy.data.materials[f"br_f_confetti_{k}"], Gr[qui, 3], sub=1, doux=False)


def construire_jouet(graine=191):
    t0 = time.time()
    rng = np.random.default_rng(graine)
    coll = E.collection(PRE + "jouet")
    mat_jouet()
    mat_uni("br_f_jouet_rouge", (0.86, 0.06, 0.05), 0.16, 0.0, vernis=1.0)
    mat_uni("br_f_jouet_or", (1.0, 0.72, 0.25), 0.22, 1.0)
    for k, c in enumerate(((1.0, 0.25, 0.20), (1.0, 0.80, 0.15), (0.30, 0.70, 1.0))):
        E.mat_lueur(f"br_f_confetti_{k}", c, 2.2, par_alea=0.4)
    # le corps : une toupie ronde, tournée dans le bois
    t = np.linspace(0, PI, 64)
    rr = 0.72 * np.sin(t) ** 0.85 * (1 + 0.06 * np.cos(2 * t))
    zz = 0.62 * np.cos(t) - 0.02
    V, Fq = tour_de(rr, zz, 72)
    corps = (V, Fq, {"long": (V[:, 2] - zz.min()) / (zz.max() - zz.min())})
    bV, bF = tour_de([0.0, 0.05, 0.05, 0.10, 0.11, 0.07, 0.0], [0.58, 0.58, 0.72, 0.76, 0.84, 0.90, 0.91], 28)
    # une rangée de clous dorés sur l'équateur
    a = np.linspace(0, 2 * PI, 16, endpoint=False)
    k0 = int(np.argmax(rr))
    Vc, Fc, _ = E.semer(E._ico(2), [((1.0 * rr[k0] * math.cos(x), 1.0 * rr[k0] * math.sin(x), zz[k0]), (0, 0, 1.0), (0.028, 0.028, 0.028), 0.0, 0.0) for x in a])
    tV, tF = tube(np.array([(0.0, 0.60, 0.05), (0.0, 0.88, 0.05)]), 0.034, 10)
    # la clé : une tige et deux boucles, comme un papillon (faite autour de l'axe y, posée dans le dos par l'animation)
    parts = []
    for sens in (-1.0, 1.0):
        aa = np.linspace(0, 2 * PI, 28, endpoint=False)
        boucle = np.stack([sens * (0.165 + 0.125 * np.cos(aa)), np.zeros(28), 0.155 * np.sin(aa)], 1)
        parts.append((*tube(_ferme(boucle), 0.028, 8), {}))
    parts.append((*tube(np.array([(0.0, -0.12, 0.0), (0.0, 0.04, 0.0)]), 0.030, 8), {}))
    cV, cF, _ = joindre(parts)
    MEM["jouet"] = {"corps": corps, "bouton": (bV, bF, None), "clous": (Vc, Fc, None), "tige": (tV, tF, None), "cle": (cV, cF),
                    "confettis": np.stack([rng.random(30) * 2 * PI, 0.80 + 0.30 * rng.random(30), np.zeros(30), rng.random(30)], 1)}
    _jouet_vivant(coll, 0.0)
    return _bilan(coll, "jouet", t0)


# ---------- 36. le fruit du Serpent à huit têtes ----------
RANGS_SERPENT = 46.0


def mat_ecailles_serpent():
    """Des écailles vert sombre bordées d'or (« long » : le long de la tige, « alea » : le sinus du tour)."""
    m, nt, bsdf = _principled("br_f_ecailles_serpent")
    sx = E._math(nt, "SINE", E._math(nt, "MULTIPLY", E._attr(nt, "long"), 2 * PI * RANGS_SERPENT))
    sy = E._attr(nt, "alea")
    f = E._math(nt, "ABSOLUTE", E._math(nt, "SUBTRACT", E._math(nt, "MULTIPLY", sx, sx), E._math(nt, "MULTIPLY", sy, sy)))
    ecaille = E._borne(nt, E._math(nt, "MULTIPLY", E._math(nt, "POWER", f, 0.45), 1.25))   # 0 : le joint, 1 : le milieu de l'écaille
    vert = E._mel(nt, _bruit(nt, 2.4, 3.0), (0.01, 0.16, 0.06), (0.05, 0.42, 0.14))
    nt.links.new(E._mel(nt, ecaille, (1.0, 0.70, 0.20), vert), bsdf.inputs["Base Color"])
    nt.links.new(E._math(nt, "SUBTRACT", 1.0, E._math(nt, "MULTIPLY", ecaille, 0.6)), bsdf.inputs["Metallic"])
    E._regler(bsdf, "Roughness", 0.26)
    E._regler(bsdf, "Coat Weight", 0.8)
    bosse = nt.nodes.new("ShaderNodeBump")
    bosse.inputs["Strength"].default_value = 0.7
    bosse.inputs["Distance"].default_value = 0.02
    nt.links.new(ecaille, bosse.inputs["Height"])
    nt.links.new(bosse.outputs[0], bsdf.inputs["Normal"])
    _bord(nt, bsdf, (0.35, 1.0, 0.45), 0.4)
    return m


def _tige_serpent(k, u, n=96):
    """La tige k (0 à 7) : elle s'enroule dans le nœud (une pelote serrée), puis en sort et se dresse comme un cou."""
    sens = 1.0 if k % 2 == 0 else -1.0
    tors = 0.20 * math.sin(2 * PI * u + k * PI / 4)
    # dans le nœud : une boucle penchée qui ondule autour de la pelote, tantôt dessus, tantôt dessous
    nc = n * 5 // 8
    sc = np.linspace(0, 1, nc)
    az = k * PI / 4 * 3 + sens * 2 * PI * 1.35 * sc + tors
    lat = 0.95 * np.sin(2 * PI * 1.0 * sc + k * PI / 2)
    ray = 0.345 + 0.05 * np.sin(2 * PI * 4 * sc + k * PI)
    Pc = np.stack([ray * np.cos(lat) * np.cos(az), ray * np.cos(lat) * np.sin(az), ray * np.sin(lat) * 0.95], 1)
    # hors du nœud : le cou monte vers sa place (huit têtes en éventail, quatre hautes, quatre basses) et se balance
    azt = k * PI / 4 + 0.10 * math.sin(2 * PI * u + k)
    latt = (0.95 if k % 2 == 0 else 0.30) + 0.07 * math.sin(2 * PI * (u + k / 8))
    rt = 0.86 if k % 2 == 0 else 0.92
    Hd = np.array((math.cos(latt) * math.cos(azt), math.cos(latt) * math.sin(azt), math.sin(latt)))
    P0, T0 = Pc[-1], (Pc[-1] - Pc[-3]) * (nc / 2.0) * 0.55
    T1 = (Hd * 0.9 + np.array((0.0, 0.0, 0.5))) * 0.75
    t = np.linspace(0, 1, n - nc + 1)[1:, None]
    Pn = (2 * t ** 3 - 3 * t ** 2 + 1) * P0 + (t ** 3 - 2 * t ** 2 + t) * T0 + (-2 * t ** 3 + 3 * t ** 2) * (Hd * rt) + (t ** 3 - t ** 2) * T1
    P = np.concatenate([Pc, Pn])
    s = np.linspace(0, 1, n)
    r = 0.066 * (1 - 0.45 * s ** 2.2) + 0.016 * np.exp(-((s - 0.955) / 0.035) ** 2) - 0.030 * lisse(0.975, 1.0, s)
    return P, r, s


def _serpent_vivant(coll, u, i=0):
    if "serpent" not in MEM:
        return
    regler(coll, "anim_p", battement(u, 4))
    parts, bouts = [], []
    ang = np.arange(12) * 2 * PI / 12
    for k in range(8):
        P, r, s = _tige_serpent(k, u)
        V, Fq = tube(P, r, 12)
        parts.append((V, Fq, {"long": np.repeat(s, 12), "alea": np.tile(np.sin(ang), len(s))}))
        bouts.append(P[-1] + (P[-1] - P[-3]) * 0.6)
    V, Fa, A = joindre(parts)
    remplacer(coll, "br_f_serpent_tiges", V, Fa, bpy.data.materials["br_f_ecailles_serpent"], A)
    billes(coll, "br_f_serpent_lueurs", np.array(bouts), 0.034, bpy.data.materials["br_f_oeil_serpent"], sub=2)


def construire_serpent(graine=193):
    t0 = time.time()
    coll = E.collection(PRE + "serpent")
    mat_ecailles_serpent()
    mat_pouls("br_f_oeil_serpent", (1.0, 0.06, 0.03), 1.3, 2.2)
    E.objet(coll, "br_f_serpent_coeur", *_sph((0.0, 0.0, 0.0), 0.27, 3), mat_uni("br_f_serpent_noir", (0.01, 0.04, 0.02), 0.5, 0.2))
    MEM["serpent"] = {}
    _serpent_vivant(coll, 0.0)
    return _bilan(coll, "serpent", t0)


# ---------- 37. le fruit de la Lame ----------
def _diamant():
    """Un diamant de métal : une table, une couronne, un rondiste, une culasse en pointe. Renvoie V, F (triangles), les arêtes."""
    n = 8
    a = np.arange(n) * 2 * PI / n
    A1 = np.stack([0.34 * np.cos(a), 0.34 * np.sin(a), np.full(n, 0.56)], 1)                        # la table
    B = np.stack([0.76 * np.cos(a + PI / n), 0.76 * np.sin(a + PI / n), np.full(n, 0.14)], 1)       # le rondiste (haut)
    C = np.stack([0.72 * np.cos(a + PI / n), 0.72 * np.sin(a + PI / n), np.full(n, -0.04)], 1)      # le rondiste (bas)
    V = np.concatenate([A1, B, C, [(0.0, 0.0, 0.56)], [(0.0, 0.0, -0.88)]])
    iA, iB, iC, haut, bas = np.arange(n), n + np.arange(n), 2 * n + np.arange(n), 3 * n, 3 * n + 1
    Fa = []
    for k in range(n):
        k2 = (k + 1) % n
        Fa += [(haut, iA[k], iA[k2]), (iA[k], iB[k], iA[k2]), (iA[k], iB[(k - 1) % n], iB[k]), (iB[k], iC[k], iB[k2]), (iB[k2], iC[k], iC[k2]), (iC[k], bas, iC[k2])]
    Fa = np.array(Fa, np.int64)
    aretes = {tuple(sorted((int(f[j]), int(f[(j + 1) % 3])))) for f in Fa for j in range(3)}
    aretes = [e for e in aretes if haut not in e]
    return V, Fa, np.array(aretes)


def _lame_vivante(coll, u, i=0):
    M = MEM.get("lame")
    if M is None:
        return
    # un éclat court sur les arêtes, quatre fois par boucle
    regler(coll, "anim_p", cloche((u * 4) % 1.0, 0.0, 0.10, 0.16, 0.5))
    # trois croissants d'acier tournent autour de lui, comme des coups de lame
    parts = []
    for k in range(3):
        a = 2 * PI * (2 * u + k / 3)
        c = np.array((0.98 * math.cos(a), 0.98 * math.sin(a), 0.10 + 0.34 * math.sin(a + 2.0 * k)))
        tang = np.array((-math.sin(a), math.cos(a), 0.3 * math.cos(a + 2.0 * k)))
        V, Fq = lame(c - _norme(tang) * 0.17, tang, 0.34, 0.034, 0.008, cote=(0.0, 0.0, 1.0), n=10, pointe=1.6)
        parts.append((V, Fq, {}))
    V, Fa, _ = joindre(parts)
    remplacer(coll, "br_f_lame_croissants", V, Fa, bpy.data.materials["br_f_fil_lame"], doux=False)


def construire_lame(graine=197):
    t0 = time.time()
    coll = E.collection(PRE + "lame")
    acier = mat_uni("br_f_acier_poli", (0.80, 0.84, 0.90), 0.06, 1.0, vernis=1.0, lueur=(0.5, 0.75, 1.0), force=0.06)
    mat_pouls("br_f_fil_lame", (0.80, 0.93, 1.0), 0.6, 5.0)
    V, Fa, aretes = _diamant()
    E.objet(coll, "br_f_lame_diamant", V, Fa, acier, doux=False)
    parts = [(*tube(np.stack([V[a] * 1.004, V[b] * 1.004]), 0.0045, 5), {}) for a, b in aretes]
    Va, Fq, _ = joindre(parts)
    E.objet(coll, "br_f_lame_aretes", Va, Fq, bpy.data.materials["br_f_fil_lame"], doux=False)
    # la queue : une petite lame courbe, au milieu de la table
    s = np.linspace(0, 1, 14)[:, None]
    Pq = np.array((0.0, 0.0, 0.56)) + s * np.array((0.0, 0.0, 0.30)) + (s ** 2) * np.array((0.14, 0.0, 0.02))
    E.objet(coll, "br_f_lame_queue", *tube(Pq, 0.034 * (1 - 0.9 * s[:, 0]) + 0.003, 4), acier, doux=False)
    # ce que l'acier reflète : des boîtes à lumière, comme dans un studio (elles ne tournent pas, la caméra ne les voit pas)
    for q, (c, cote, haut, coul, force) in enumerate((((-2.6, -3.2, 1.2), (0.55, -0.45, 0.0), (0.0, 0.0, 1.9), (0.92, 0.96, 1.0), 5.0), ((3.3, -1.6, 0.6), (0.30, 0.62, 0.0), (0.0, 0.0, 1.6), (0.92, 0.96, 1.0), 3.0),
                                                     ((0.0, 0.0, 4.2), (2.4, 0.0, 0.0), (0.0, 2.4, 0.0), (0.92, 0.96, 1.0), 1.1), ((-3.2, 2.4, 0.2), (0.5, 0.6, 0.0), (0.0, 0.0, 1.4), (0.30, 0.60, 1.0), 4.0), ((2.2, 3.0, -0.4), (-0.6, 0.45, 0.0), (0.0, 0.0, 1.2), (1.0, 0.80, 0.55), 2.5))):
        c, cote, haut = np.array(c), np.array(cote), np.array(haut)
        o = E.objet(coll, f"br_f_lame_fond_reflet_{q}", np.array([c - cote - haut, c + cote - haut, c + cote + haut, c - cote + haut]), np.array([[0, 1, 2, 3]]), E.mat_lueur(f"br_f_lame_reflet_{q}", coul, force), doux=False)
        try:
            o.visible_camera = False
        except Exception:
            pass
    MEM["lame"] = {}
    _lame_vivante(coll, 0.0)
    return _bilan(coll, "lame", t0)


# ---------- 38. le fruit de l'Axolotl ----------
def _branchie(pied, sens, monte, u, phase, n=22):
    """Une branchie en plume : une tige qui part sur le côté et remonte, garnie de filaments ; elle ondule."""
    s = np.linspace(0, 1, n)
    bat = 0.10 * math.sin(2 * PI * (2 * u) + phase)
    P = np.stack([pied[0] + sens * (0.34 * s + 0.05 * s ** 2), pied[1] + 0.05 * np.sin(PI * s) + bat * s ** 1.5, pied[2] + (monte + bat) * s ** 1.3 * 0.42], 1)
    parts = [(*tube(P, 0.034 * (1 - 0.7 * s) + 0.004, 8), {})]
    for k in range(3, n, 1):
        d = _norme((P[k] - P[k - 1]))
        for cote in (-1.0, 1.0):
            hors = _norme(np.cross(d, (0.0, 1.0, 0.0))) * cote
            bout = P[k] + (hors * 0.9 + d * 0.5) * 0.105 * math.sin(PI * (k / n) ** 0.8) + np.array((0.0, 0.02 * math.sin(2 * PI * (3 * u) + k + phase), 0.0))
            parts.append((*tube(np.stack([P[k], (P[k] + bout) / 2 + np.array((0.0, 0.0, 0.012)), bout]), np.array((0.011, 0.009, 0.004)), 8), {}))
    return parts


def _axolotl_vivant(coll, u, i=0):
    M = MEM.get("axolotl")
    if M is None:
        return
    regler(coll, "anim_p", 0.5 + 0.5 * math.sin(2 * PI * 2 * u))
    # le corps de gelée tremble doucement
    D = M["D"]
    r = 0.66 * (1 + 0.025 * np.sin(2 * PI * (2 * u) + 5 * D[:, 2] + 2 * D[:, 0]))
    remplacer(coll, "br_f_axolotl_corps", D * r[:, None] * np.array((1.0, 0.94, 0.90)), M["F"], bpy.data.materials["br_f_gelee"])
    # les six branchies, trois de chaque côté
    parts = []
    for sens in (-1.0, 1.0):
        for j, (z, monte) in enumerate(((0.30, 1.0), (0.10, 0.45), (-0.10, -0.15))):
            x = sens * 0.66 * math.sqrt(max(0.05, 1 - (z / 0.60) ** 2)) * 0.93
            parts += _branchie((x, 0.0, z), sens, monte, u, j * 1.7 + (0.0 if sens > 0 else 0.9))
    V, Fa, _ = joindre(parts)
    remplacer(coll, "br_f_axolotl_branchies", V, Fa, bpy.data.materials["br_f_branchie"])
    # l'entaille qui se referme sans arrêt, trois fois par boucle (chaque fois ailleurs)
    k = int(u * 3) % 3
    f = (u * 3) % 1.0
    ouvert = (1 - lisse(0.15, 0.9, f)) * lisse(0.0, 0.06, f)
    az0, z0 = (-1.75, -1.2, -2.2)[k], (0.12, -0.18, 0.30)[k]
    s = np.linspace(-1, 1, 14)
    az = az0 + 0.17 * s * max(ouvert, 0.02)
    zc = z0 + 0.06 * s * max(ouvert, 0.02) + 0.02 * (1 - s ** 2)
    rho = np.sqrt(np.maximum(0.02, 1 - (zc / 0.594) ** 2))
    Pe = np.stack([0.675 * rho * np.cos(az), 0.675 * 0.94 * rho * np.sin(az), zc], 1)
    remplacer(coll, "br_f_axolotl_entaille", *tube(Pe, 0.018 * max(ouvert, 0.02) * (1 - 0.8 * s ** 2) + 1e-4, 6), bpy.data.materials["br_f_entaille"])
    # des bulles qui montent lentement, comme sous l'eau
    Bu = M["bulles"]
    t = (Bu[:, 3] + u) % 1.0
    C = np.stack([Bu[:, 1] * np.cos(Bu[:, 0] + t), Bu[:, 1] * np.sin(Bu[:, 0] + t), -0.80 + 1.7 * t], 1)
    billes(coll, "br_f_axolotl_bulles", C, 0.022 * np.sin(PI * t) * (0.5 + Bu[:, 3]) + 1e-4, bpy.data.materials["br_f_bulle_rose"], Bu[:, 3], sub=2)


def construire_axolotl(graine=199):
    t0 = time.time()
    rng = np.random.default_rng(graine)
    coll = E.collection(PRE + "axolotl")
    m, nt, bsdf = _principled("br_f_gelee")
    _coul(bsdf, "Base Color", (1.0, 0.70, 0.80))
    E._regler(bsdf, "Transmission Weight", 0.85)
    E._regler(bsdf, "IOR", 1.22)
    E._regler(bsdf, "Roughness", 0.20)
    E._regler(bsdf, "Coat Weight", 1.0)
    E._regler(bsdf, "Coat Roughness", 0.03)
    _bord(nt, bsdf, (1.0, 0.45, 0.68), 0.9, 2.0, 0.4)
    mat_pouls("br_f_coeur_gelee", (1.0, 0.42, 0.60), 0.6, 0.8)
    mat_uni("br_f_branchie", (0.95, 0.22, 0.42), 0.35, 0.0, vernis=0.6, lueur=(1.0, 0.25, 0.50), force=0.7)
    E.mat_lueur("br_f_entaille", (1.0, 0.12, 0.30), 4.0)
    mat_verre("br_f_bulle_rose", (1.0, 0.90, 0.94), ior=1.1, lueur=(1.0, 0.7, 0.85), force=1.2)
    D, Fa = _boule(5)
    E.objet(coll, "br_f_axolotl_coeur", D * 0.24 + np.array((0.0, 0.0, -0.04)), Fa, bpy.data.materials["br_f_coeur_gelee"])
    # la queue du fruit : une petite boucle rose, au sommet
    s = np.linspace(0, 1, 18)
    Pq = np.stack([0.10 * np.sin(2.6 * s) * s, np.zeros(18), 0.58 + 0.26 * s - 0.05 * s ** 2], 1)
    E.objet(coll, "br_f_axolotl_queue", *tube(Pq, 0.036 * (1 - 0.6 * s), 10), bpy.data.materials["br_f_branchie"])
    MEM["axolotl"] = {"D": D, "F": Fa, "bulles": np.stack([rng.random(14) * 2 * PI, 0.80 + 0.25 * rng.random(14), np.zeros(14), rng.random(14)], 1)}
    _axolotl_vivant(coll, 0.0)
    return _bilan(coll, "axolotl", t0)


# ---------- 39. le fruit du Pinceau ----------
def _profil_encre(n=70):
    """La goutte d'encre : ronde en bas, sa pointe s'étire très haut (le pinceau)."""
    t = np.linspace(0, PI, n)
    r = 0.70 * np.sin(t) * np.sin(t / 2) ** 2.3 + 0.012 * np.sin(t) ** 0.3
    z = 0.86 * np.cos(t) * (1 + 0.22 * np.cos(t)) + 0.06
    return r, z


def _rayon_encre(z):
    r, zz = _profil_encre(200)
    return np.interp(z, zz[::-1], r[::-1])


# les trois petits dessins (dans le carré -1…1) : un oiseau, une vague, un nuage
DESSINS = [
    [_arc2(-0.5, -0.1, 0.5, 0.25, PI - 0.5, 12)[::-1], _arc2(0.5, -0.1, 0.5, 0.5, PI - 0.25, 12)[::-1]],
    [np.array([(-1.0, -0.5), (-0.3, -0.5)]), _arc2(0.05, 0.0, 0.5, -PI / 2 - 0.7, PI * 0.85, 16), _arc2(0.20, 0.10, 0.22, PI * 0.85, -PI * 0.6, 10), np.array([(0.45, -0.5), (1.0, -0.5)])],
    [_arc2(-0.5, 0.0, 0.34, PI * 1.25, PI * 0.2, 10), _arc2(0.0, 0.28, 0.40, PI * 0.9, PI * 0.1, 10), _arc2(0.52, 0.0, 0.32, PI * 0.8, -PI * 0.25, 10), np.array([(0.72, -0.26), (-0.72, -0.26)])],
]
PLACES_DESSINS = ((-1.9, -0.14), (0.2, -0.08), (2.3, -0.16))     # où ils se dessinent : (autour, en hauteur)


def _pinceau_vivant(coll, u, i=0):
    M = MEM.get("pinceau")
    if M is None:
        return
    regler(coll, "anim_p", 0.5 + 0.5 * math.sin(2 * PI * 2 * u))
    # les dessins d'or : chacun se trace, vit un instant (il ondule), puis s'efface ; ils se relaient
    parts = []
    for k, dessin in enumerate(DESSINS):
        f = (u + k / 3) % 1.0
        trace = lisse(0.0, 0.24, f)
        efface = lisse(0.80, 0.97, f)
        if efface >= 0.999:
            continue
        az0, z0 = PLACES_DESSINS[k]
        total = sum(len(t) for t in dessin)
        fait = 0
        for trait in dessin:
            debut, fin = fait / total, (fait + len(trait)) / total
            fait += len(trait)
            part = (trace - debut) / max(1e-6, fin - debut)
            if part <= 0.02:
                continue
            nb = max(2, int(round(min(1.0, part) * len(trait))))
            T = trait[:nb]
            vit = 0.05 * math.sin(2 * PI * (3 * u) + k) * lisse(0.30, 0.5, f)
            az = az0 + (T[:, 0] + vit * T[:, 1]) * 0.52
            zc = z0 + (T[:, 1] + vit * np.sin(3 * T[:, 0])) * 0.25
            rho = _rayon_encre(zc) * 1.012 + 0.004
            P = np.stack([rho * np.cos(az), rho * np.sin(az), zc], 1)
            parts.append((*tube(P, 0.015 * (1 - efface), 6), {}))
    if not parts:
        parts = [(*tube(np.array([(0.0, 0.0, 0.0), (0.0, 0.0, 0.001)]), 1e-4, 6), {})]
    V, Fa, _ = joindre(parts)
    remplacer(coll, "br_f_pinceau_dessins", V, Fa, bpy.data.materials["br_f_trait_or"])
    # les poils du pinceau, au bout de la pointe : ils se courbent comme s'ils peignaient
    parts = []
    haut = np.array((0.0, 0.0, M["sommet"]))
    for j in range(9):
        a = j * 2 * PI / 9
        s = np.linspace(0, 1, 10)[:, None]
        pli = np.array((0.16 * math.sin(2 * PI * u), 0.10 * math.cos(2 * PI * u), 0.0))
        P = haut + np.array((0.012 * math.cos(a), 0.012 * math.sin(a), -0.06)) * (1 - s) + s * np.array((0.0, 0.0, 0.17)) + (s ** 2) * pli
        parts.append((*tube(P, 0.010 * (1 - 0.85 * s[:, 0]) + 0.001, 5), {}))
    V, Fa, _ = joindre(parts)
    remplacer(coll, "br_f_pinceau_poils", V, Fa, bpy.data.materials["br_f_encre"])
    # des gouttes d'encre tournent autour, une éclaboussure qui ne retombe pas
    Gr = M["gouttes"]
    a = Gr[:, 0] + 2 * PI * u
    places = [((Gr[k, 1] * math.cos(a[k]), Gr[k, 1] * math.sin(a[k]), Gr[k, 2] + 0.05 * math.sin(2 * PI * (u + Gr[k, 3]))), (0, 0, 1.0), (Gr[k, 4], Gr[k, 4], Gr[k, 4] * 1.4), 0.0, 0.0) for k in range(len(Gr))]
    V, Fa, _ = E.semer(E._ico(2), places)
    remplacer(coll, "br_f_pinceau_gouttes", V, Fa, bpy.data.materials["br_f_encre"])


def construire_pinceau(graine=211):
    t0 = time.time()
    rng = np.random.default_rng(graine)
    coll = E.collection(PRE + "pinceau")
    m, nt, bsdf = _principled("br_f_encre")
    _coul(bsdf, "Base Color", (0.008, 0.008, 0.014))
    E._regler(bsdf, "Roughness", 0.05)
    E._regler(bsdf, "Coat Weight", 1.0)
    E._regler(bsdf, "Coat Roughness", 0.02)
    _bord(nt, bsdf, (0.40, 0.48, 1.0), 0.55, 2.2, 0.35)
    mat_pouls("br_f_trait_or", (1.0, 0.70, 0.18), 3.0, 2.0)
    or_ = mat_uni("br_f_virole_or", (1.0, 0.72, 0.25), 0.22, 1.0)
    r, z = _profil_encre()
    E.objet(coll, "br_f_pinceau_goutte", *tour_de(r, z, 80), m)
    sommet = float(z.max())
    # la virole d'or, là où la goutte devient pinceau
    zv = sommet - 0.16
    Vv, Fv = tour_de([_rayon_encre(zv - 0.03) + 0.006, _rayon_encre(zv) + 0.012, _rayon_encre(zv + 0.03) + 0.006], [zv - 0.03, zv, zv + 0.03], 24)
    E.objet(coll, "br_f_pinceau_virole", Vv, Fv, or_)
    n = 9
    MEM["pinceau"] = {"sommet": sommet, "gouttes": np.stack([rng.random(n) * 2 * PI, 0.78 + 0.22 * rng.random(n), rng.uniform(-0.6, 0.3, n), rng.random(n), 0.022 + 0.030 * rng.random(n)], 1)}
    _pinceau_vivant(coll, 0.0)
    return _bilan(coll, "pinceau", t0)


# ---------- la liste ----------
F.FRUITS.update({
    "loup": {"coll": PRE + "loup", "construire": construire_loup, "anim": _loup_vivant, "teintes": {"froide": (0.55, 0.78, 1.0), "feu": (0.80, 0.90, 1.0)}, "lampes": (0.5, 0.45, 0.6), "cle": 36.0, "cible": (0.0, 0.0, 0.12), "recul": 1.06},
    "jouet": {"coll": PRE + "jouet", "construire": construire_jouet, "anim": _jouet_vivant, "teintes": {"froide": (0.70, 0.80, 1.0), "feu": (1.0, 0.65, 0.30)}, "lampes": (0.7, 0.7, 0.8), "cle": 70.0, "cible": (0.0, 0.0, 0.08), "recul": 1.06},
    "serpent": {"coll": PRE + "serpent", "construire": construire_serpent, "anim": _serpent_vivant, "teintes": {"froide": (0.45, 1.0, 0.60), "feu": (1.0, 0.60, 0.20)}, "lampes": (0.9, 0.9, 1.0), "cle": 100.0, "cible": (0.0, 0.0, 0.06), "recul": 1.10},
    "lame": {"coll": PRE + "lame", "construire": construire_lame, "anim": _lame_vivante, "caches": (), "teintes": {"froide": (0.55, 0.78, 1.0), "feu": (1.0, 0.85, 0.70)}, "lampes": (0.9, 0.7, 0.9), "cle": 80.0, "cible": (0.0, 0.0, 0.0), "recul": 1.10},
    "axolotl": {"coll": PRE + "axolotl", "construire": construire_axolotl, "anim": _axolotl_vivant, "teintes": {"froide": (1.0, 0.70, 0.85), "feu": (1.0, 0.55, 0.60)}, "lampes": (0.6, 0.6, 0.8), "cle": 56.0, "cible": (0.0, 0.0, 0.06), "recul": 1.12},
    "pinceau": {"coll": PRE + "pinceau", "construire": construire_pinceau, "anim": _pinceau_vivant, "teintes": {"froide": (0.50, 0.60, 1.0), "feu": (1.0, 0.75, 0.35)}, "lampes": (1.0, 0.9, 1.0), "cle": 110.0, "cible": (0.0, 0.0, 0.10), "recul": 1.06},
})
