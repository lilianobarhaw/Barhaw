# Les fruits du démon de Barhaw, lot 3 : six fruits INVENTÉS de plus (aucun dessin existant n'est repris).
#   · phenix    : une goutte de verre turquoise où dansent des flammes bleues et or ; une traîne de longues plumes de feu
#                 bleu ; des étincelles qui tombent… et se rallument.
#   · mochi     : une boule de pâte de riz nacrée, poudrée de farine, qui respire, se pince et s'étire en longs filaments ;
#                 un nœud de ruban rose.
#   · fumee     : une boule de fumée solidifiée, grise et blanche, dont les bords s'effilochent en volutes ; une braise
#                 rouge bat au cœur ; sa queue est une volute qui ne se défait jamais.
#   · ombre     : un fruit noir mat, sans aucun reflet, couronné d'épines ; son ombre s'est détachée et danse à côté de lui.
#   · imitation : une goutte de chrome liquide, qui prend tour à tour la forme d'autres fruits puis redevient une goutte.
#   · poids     : un fruit de fonte noire, gradué comme un poids de balance, lourd… une plume blanche à sa queue : d'un
#                 coup il s'envole comme elle, puis retombe.
# Dans Blender :  import barhaw_fruits_v4 as I ; I.F.construire("mochi") ; I.F.tour("mochi")
import bpy, math, os, time
import numpy as np
import barhaw_fruit_essai as E
import barhaw_fruits_v1 as F
import barhaw_fruits_v2 as G
import barhaw_fruits_v3 as H

PI = math.pi
tube, joindre, directions, remplacer = F.tube, F.joindre, F.directions, F.remplacer
_temps, _bruit, _bruit_boucle, _melange, _shader = F._temps, F._bruit, F._bruit_boucle, F._melange, F._shader
_principled, _coul, _pouls, regler, billes, cristal, cercle, pencher, tourner = G._principled, G._coul, G._pouls, G.regler, G.billes, G.cristal, G.cercle, G.pencher, G.tourner
battement, mat_uni, _bilan = G.battement, G.mat_uni, G._bilan
lisse, cloche, surface, tour_de, mat_verre, mat_pouls, mat_flamme_coul = H.lisse, H.cloche, H.surface, H.tour_de, H.mat_verre, H.mat_pouls, H.mat_flamme_coul
PRE = F.PREFIXE
VERSION = "lot3-3"
MEM = {}


def _norme(v):
    v = np.asarray(v, np.float64)
    return v / np.linalg.norm(v)


def _boule(sub):
    """Les directions d'une boule fine (et ses faces) : pour les corps qui se déforment."""
    V0, F0 = E._ico(sub)
    return V0 / np.linalg.norm(V0, axis=1, keepdims=True), F0


# ---------- 16. le fruit du Phénix ----------
def _rayon_goutte(th):
    return 0.95 * np.sin(th) * np.sin(th / 2) ** 1.3


def plume_de_feu(pied, direction, longueur, largeur, phase, u, n=22, tours=2):
    """Une longue plume de feu : deux rubans croisés le long d'une ligne qui ondule et retombe ; « long » : 0 au pied."""
    d = _norme(direction)
    a = np.cross(d, (0.0, 0.0, 1.0))
    if np.linalg.norm(a) < 1e-3:
        a = np.array((1.0, 0.0, 0.0))
    a = _norme(a)
    b = np.cross(d, a)
    s = np.linspace(0, 1, n)
    o1 = np.sin(2 * PI * (1.1 * s - tours * u) + phase) * 0.10 * longueur * s ** 1.4
    o2 = np.cos(2 * PI * (0.8 * s - tours * u) + 1.7 * phase) * 0.06 * longueur * s ** 1.4
    C = np.asarray(pied, np.float64)[None, :] + d[None, :] * (longueur * s)[:, None] + a[None, :] * o1[:, None] + b[None, :] * o2[:, None]
    C[:, 2] -= 0.24 * longueur * s ** 2
    w = largeur * np.sin(PI * s ** 0.55) ** 0.8 + 1e-4
    parts = []
    for axe in (a, b):
        P = np.stack([C + axe[None, :] * w[:, None], C, C - axe[None, :] * w[:, None]], 1)
        V, Fq = surface(P, False, haut_en_bas=False)
        bord = 0.22 + 0.62 * s  # (les bords de la plume s'éteignent avant son milieu, qui reste plein presque jusqu'au bout)
        parts.append((V, Fq, {"long": np.stack([bord, 0.72 * s, bord], 1).ravel(), "alea": np.full(len(V), phase % 1.0)}))
    return parts


def _phenix_vivant(coll, u, i=0):
    Pm = MEM.get("phenix")
    if Pm is None:
        return
    bleu, dore = [], []
    for k, (x, y, z, h, l, ph, px, py, or_) in enumerate(Pm["flammes"]):  # les flammes qui dansent dans le verre
        (dore if or_ else bleu).append(F._flamme((x, y, z), h, l, ph, u, penche=(px, py), cotes=8, rangs=16, tours=2 + (k % 2)))
    for (pied, d, lg, la, ph, or_) in Pm["plumes"]:  # la traîne
        (dore if or_ else bleu).extend(plume_de_feu(pied, d, lg, la, ph, u))
    dore.append(F._flamme((0.0, 0.0, 0.98), 0.40, 0.055, 0.7, u, cotes=8, rangs=14, tours=3))  # l'aigrette
    V, Fa, at = joindre(bleu)
    remplacer(coll, "br_f_phenix_feu_bleu", V, Fa, bpy.data.materials["br_f_flamme_bleue"], at)
    V, Fa, at = joindre(dore)
    remplacer(coll, "br_f_phenix_feu_or", V, Fa, bpy.data.materials["br_f_flamme_or"], at)
    B = Pm["etincelles"]  # (angle, rayon, phase, taille, vitesse) : elles tombent, pâlissent… et se rallument
    g = (B[:, 2] + u * B[:, 4]) % 1.0
    C = np.stack([B[:, 1] * (1 + 0.5 * g) * np.cos(B[:, 0] + 1.5 * g), B[:, 1] * (1 + 0.5 * g) * np.sin(B[:, 0] + 1.5 * g), 0.1 - 1.15 * g ** 1.3], 1)
    R = B[:, 3] * ((1 - 0.85 * lisse(0.08, 0.55, g)) + 1.3 * np.exp(-((g - 0.80) / 0.06) ** 2)) * (1 - lisse(0.90, 1.0, g))
    billes(coll, "br_f_phenix_etincelles", C, np.maximum(R, 1e-4), bpy.data.materials["br_f_etincelle_bleue"], B[:, 2], sub=1, doux=False)


def construire_phenix(graine=91):
    t0 = time.time()
    rng = np.random.default_rng(graine)
    coll = E.collection(PRE + "phenix")
    verre = mat_verre("br_f_verre_turquoise", (0.30, 0.92, 0.88), 1.45, 0.03, (0.10, 0.75, 0.85), 0.7)
    mat_flamme_coul("br_f_flamme_bleue", [(0.0, (0.90, 1.0, 1.0)), (0.2, (0.30, 0.88, 1.0)), (0.55, (0.04, 0.42, 1.0)), (1.0, (0.0, 0.10, 0.50))])
    mat_flamme_coul("br_f_flamme_or", [(0.0, (1.0, 0.96, 0.72)), (0.3, (1.0, 0.74, 0.20)), (1.0, (0.60, 0.25, 0.0))])
    E.mat_lueur("br_f_etincelle_bleue", (0.45, 0.85, 1.0), 9.0, par_alea=0.4)
    th = np.linspace(0.02, PI, 64)
    E.objet(coll, "br_f_phenix_goutte", *tour_de(_rayon_goutte(th), 0.92 * np.cos(th) + 0.10, 72), verre)
    flammes = []
    for k in range(7):
        a = 2 * PI * k / 7 + 0.4 * rng.random()
        ray = 0.0 if k == 0 else 0.26 + 0.10 * rng.random()
        flammes.append((ray * math.cos(a), ray * math.sin(a), -0.55, 0.95 if k == 0 else 0.45 + 0.35 * rng.random(), 0.14 if k == 0 else 0.07 + 0.04 * rng.random(), float(rng.random() * 6.283), -0.25 * math.cos(a) * (k > 0), -0.25 * math.sin(a) * (k > 0), k in (2, 5)))
    plumes = []
    for k in range(9):  # la traîne : un grand éventail de plumes, derrière et sur les côtés, qui remonte comme une queue d'oiseau
        a = PI / 2 + (k - 4) * 0.36
        plumes.append(((0.40 * math.cos(a), 0.40 * math.sin(a), -0.46), (math.cos(a), math.sin(a), 0.42 + 0.22 * (k % 2)), 1.05 + 0.35 * float(rng.random()), 0.135 + 0.04 * float(rng.random()), float(rng.random() * 6.283), k in (1, 4, 7)))
    n = 34
    MEM["phenix"] = {"flammes": flammes, "plumes": plumes, "etincelles": np.stack([rng.random(n) * 2 * PI, 0.35 + 0.55 * rng.random(n), rng.random(n), 0.020 + 0.016 * rng.random(n), 1.0 + (np.arange(n) % 2)], 1)}
    _phenix_vivant(coll, 0.0)
    return _bilan(coll, "phenix", t0)


# ---------- 17. le fruit du Mochi ----------
def mat_mochi():
    """La pâte de riz : nacrée, un peu translucide, poudrée de farine par endroits."""
    m, nt, bsdf = _principled("br_f_mochi")
    farine = E._borne(nt, E._math(nt, "MULTIPLY", E._math(nt, "SUBTRACT", _bruit(nt, 9.0, 5.0), 0.45), 4.0))
    nt.links.new(E._mel(nt, farine, (0.84, 0.75, 0.64), (1.0, 0.98, 0.95)), bsdf.inputs["Base Color"])
    nt.links.new(E._math(nt, "ADD", 0.28, E._math(nt, "MULTIPLY", farine, 0.62)), bsdf.inputs["Roughness"])
    E._regler(bsdf, "Subsurface Weight", 0.8)
    E._regler(bsdf, "Subsurface Scale", 0.12)
    try:
        bsdf.inputs["Subsurface Radius"].default_value = (1.0, 0.75, 0.6)
    except Exception:
        pass
    E._regler(bsdf, "Sheen Weight", 0.4)
    E._regler(bsdf, "Coat Weight", 0.25)
    E._regler(bsdf, "Coat Roughness", 0.3)
    return m


TASSE = (1.07, 1.07, 0.84)


def _mochi_vivant(coll, u, i=0):
    Pm = MEM.get("mochi")
    if Pm is None:
        return
    D = Pm["D"]
    souffle = 0.028 * math.sin(2 * PI * 2 * u)
    r = np.full(len(D), 0.72 * (1 + souffle))
    plis = []
    for (p, cote, l0, dl, w, ph, k, tombe) in Pm["tires"]:  # là où on la pince : elle s'étire en filament, puis revient
        lg = l0 + dl * math.sin(2 * PI * k * u + ph)
        e = lg * np.exp(-(1 - D @ p) / w)
        r = r + e
        plis.append((e, lg, cote, ph, k, tombe))
    P = D * r[:, None]
    for (e, lg, cote, ph, k, tombe) in plis:  # le filament se balance et retombe sous son poids
        f = e * e / max(lg, 1e-3)
        P = P + cote[None, :] * (0.30 * f * math.sin(2 * PI * k * u + ph + 1.3))[:, None]
        P[:, 2] -= tombe * f
    P = P * np.array(TASSE)                                                        # tassée : plus large que haute
    P[:, 2] = np.where(P[:, 2] < -0.50, -0.50 + (P[:, 2] + 0.50) * 0.3, P[:, 2])  # elle s'affaisse : le dessous s'aplatit
    P[:, :2] *= 1 - 0.5 * souffle
    remplacer(coll, "br_f_mochi_pate", P, Pm["F"], bpy.data.materials["br_f_mochi"])
    B = Pm["farine"]  # (angle, rayon, phase, taille) : la farine qui flotte dans la lumière
    g = (B[:, 2] + u) % 1.0
    C = np.stack([B[:, 1] * np.cos(B[:, 0] + 0.6 * g), B[:, 1] * np.sin(B[:, 0] + 0.6 * g), 1.0 - 1.7 * g], 1)
    billes(coll, "br_f_mochi_farine", C, np.maximum(B[:, 3] * np.sin(PI * g) ** 0.6, 1e-4), bpy.data.materials["br_f_farine"], B[:, 2], sub=1, doux=False)


def construire_mochi(graine=97):
    t0 = time.time()
    rng = np.random.default_rng(graine)
    coll = E.collection(PRE + "mochi")
    mat_mochi()
    E.mat_lueur("br_f_farine", (1.0, 0.97, 0.92), 1.6, par_alea=0.5)
    satin = mat_uni("br_f_ruban_rose", (1.0, 0.36, 0.56), 0.32, lueur=(1.0, 0.36, 0.56), force=0.10)
    try:
        satin.node_tree.nodes["Principled BSDF"].inputs["Sheen Weight"].default_value = 0.6
    except Exception:
        pass
    D, F0 = _boule(7)
    haut = _norme((0.06, -0.04, 1.0))
    tires = [
        (haut, _norme((1.0, 0.2, 0.0)), 0.52, 0.16, 0.0040, 0.0, 2, 0.0),
        (_norme((-0.80, -0.35, 0.42)), _norme((0.3, -0.9, 0.2)), 0.46, 0.17, 0.0110, 1.7, 1, 0.46),
        (_norme((0.72, 0.52, 0.26)), _norme((-0.5, 0.8, 0.1)), 0.38, 0.15, 0.0120, 3.4, 3, 0.55),
        (_norme((0.35, -0.86, -0.06)), _norme((0.9, 0.3, 0.2)), 0.16, 0.08, 0.020, 0.6, 2, 0.25),
    ]
    # le nœud de ruban rose, noué autour du grand filament : un anneau, deux coques bombées, deux pans, le nœud
    axe_x, axe_y, zn = 0.054, -0.036, 0.90
    an = np.linspace(0, 2 * PI, 33)
    Va, Fan = tube(np.stack([axe_x + 0.100 * np.cos(an), axe_y + 0.100 * np.sin(an), np.full(33, zn)], 1), 0.024, 8)
    E.objet(coll, "br_f_mochi_anneau", Va * np.array(TASSE), Fan, satin)
    kx, ky = axe_x, axe_y - 0.125
    parts = []
    s = np.broadcast_to(np.linspace(0, 1, 16)[:, None], (16, 9))
    t = np.broadcast_to(np.linspace(-1, 1, 9)[None, :], (16, 9))
    for sens in (1.0, -1.0):
        # une coque : elle part du nœud, se gonfle et se referme en pointe
        P = np.stack([kx + sens * (0.03 + 0.27 * s), ky - 0.075 * np.sin(PI * s) * (1 - 0.6 * t * t) + 0.05 * s, zn + 0.06 * s + t * (0.022 + 0.125 * np.sin(PI * s ** 0.75) ** 0.9)], -1)
        parts.append((*surface(P, False, haut_en_bas=False), {}))
        # un pan : il retombe sur la pâte, vers nous, en s'écartant
        ray = 0.775 + 0.14 * (1 - s) ** 3
        pol = 0.17 + 0.62 * s
        azi = -PI / 2 + sens * (0.20 + 0.30 * s) + 0.05 * np.sin(7 * s)
        C = np.stack([ray * np.sin(pol) * np.cos(azi), ray * np.sin(pol) * np.sin(azi), ray * np.cos(pol)], -1)
        large = 0.050 * (1 - 0.15 * s) * (1 + 0.5 * (s > 0.93) * 0)
        P = C + np.stack([-np.sin(azi), np.cos(azi), 0 * azi], -1) * (t * large)[..., None]
        P[..., 2] -= 0.035 * np.abs(t) * (s > 0.9)   # le bout du pan, coupé en pointe
        parts.append((*surface(P, False, haut_en_bas=False), {}))
    V, Fa, _ = joindre(parts)
    E.objet(coll, "br_f_mochi_ruban", V * np.array(TASSE), Fa, satin)
    V0, F0b = E._ico(3)
    E.objet(coll, "br_f_mochi_noeud", (V0 * np.array((0.050, 0.040, 0.046)) + np.array((kx, ky, zn))) * np.array(TASSE), F0b, satin)
    n = 44
    MEM["mochi"] = {"D": D, "F": F0, "tires": tires, "farine": np.stack([rng.random(n) * 2 * PI, 0.85 + 0.45 * rng.random(n), rng.random(n), 0.006 + 0.008 * rng.random(n)], 1)}
    _mochi_vivant(coll, 0.0)
    return _bilan(coll, "mochi", t0)


# ---------- 18. le fruit de la Fumée ----------
def mat_fumee():
    """De la fumée devenue solide : mate, grise et blanche, elle laisse passer la lueur de la braise."""
    m, nt = E._mat("br_f_fumee")
    sortie = nt.nodes.new("ShaderNodeOutputMaterial")
    d = _shader(nt, "ShaderNodeBsdfDiffuse")
    nt.links.new(E._mel(nt, _bruit(nt, 3.5, 4.0), (0.20, 0.21, 0.27), (0.74, 0.74, 0.80)), d.inputs[0])
    tr = _shader(nt, "ShaderNodeBsdfTranslucent")
    tr.inputs[0].default_value = (1.0, 0.78, 0.70, 1)
    nt.links.new(_melange(nt, 0.42, d.outputs[0], tr.outputs[0]), sortie.inputs[0])
    return m


def _volute(pied, dehors, cote, r0, tours, epais, n=40):
    """Une volute : elle part du pied vers le dehors et s'enroule sur elle-même (une crosse de fougère)."""
    t = np.linspace(0, 1, n)
    rho = r0 * (1 - t) ** 1.15 + 0.012
    phi = PI + 2 * PI * tours * t ** 0.85
    centre = np.asarray(pied, np.float64) + dehors * (r0 + 0.012)
    C = centre[None, :] + dehors[None, :] * (rho * np.cos(phi))[:, None] + cote[None, :] * (rho * np.sin(phi))[:, None]
    return tube(C, epais * (1 - t) ** 0.8 + 0.004, 7)


def _fumee_vivante(coll, u, i=0):
    Pm = MEM.get("fumee")
    if Pm is None:
        return
    regler(coll, "anim_p", battement(u, 4))
    B = Pm["bouffees"]  # (direction (3), rayon de la place, taille, phase, tours)
    ph = 2 * PI * (B[:, 6] * u) + B[:, 5]
    C = B[:, :3] * (B[:, 3] * (1 + 0.05 * np.sin(ph)))[:, None]
    billes(coll, "br_f_fumee_boule", C, B[:, 4] * (1 + 0.09 * np.sin(ph + 1.0)), bpy.data.materials["br_f_fumee"], B[:, 5] / 6.283, sub=3)
    parts = []
    for (pied, dehors, cote, r0, tours, epais, pha, k) in Pm["volutes"]:  # elles se déroulent et se réenroulent
        parts.append((*_volute(pied, dehors, cote, r0 * (1 + 0.14 * math.sin(2 * PI * k * u + pha)), tours + 0.30 * math.sin(2 * PI * k * u + pha + 0.8), epais), {}))
    V, Fa, _ = joindre(parts)
    remplacer(coll, "br_f_fumee_volutes", V, Fa, bpy.data.materials["br_f_fumee"])
    Q = Pm["flocons"]  # (direction (3), phase, taille, vitesse) : de petites bouffées qui s'échappent et se défont
    g = (Q[:, 3] + u * Q[:, 5]) % 1.0
    C = Q[:, :3] * (0.72 + 0.60 * g)[:, None]
    C[:, 2] += 0.35 * g ** 1.5
    billes(coll, "br_f_fumee_flocons", C, np.maximum(Q[:, 4] * np.sin(PI * g) ** 0.7, 1e-4), bpy.data.materials["br_f_fumee"], Q[:, 3], sub=2)
    Tn = Pm["tisons"]  # (direction (3), phase, taille, vitesse) : des tisons rouges qui sortent de la fumée et montent
    g = (Tn[:, 3] + u * Tn[:, 5]) % 1.0
    C = Tn[:, :3] * (0.55 + 0.55 * g)[:, None]
    C[:, 2] += 0.55 * g ** 1.3
    billes(coll, "br_f_fumee_tisons", C, np.maximum(Tn[:, 4] * np.sin(PI * g) ** 0.5 * (0.7 + 0.3 * np.sin(2 * PI * 6 * u + 9 * Tn[:, 3])), 1e-4), bpy.data.materials["br_f_tison"], Tn[:, 3], sub=1, doux=False)


def construire_fumee(graine=101):
    t0 = time.time()
    rng = np.random.default_rng(graine)
    coll = E.collection(PRE + "fumee")
    mat_fumee()
    V0, F0 = E._ico(4)
    E.objet(coll, "br_f_fumee_braise", V0 * 0.30, F0, mat_pouls("br_f_braise_fumee", (1.0, 0.22, 0.06), 9.0, 22.0))
    n = 38
    Dn = directions(n, graine, 0.5)
    bouffees = np.concatenate([Dn, (0.50 + 0.07 * rng.random(n))[:, None], (0.20 + 0.07 * rng.random(n))[:, None], (rng.random(n) * 6.283)[:, None], (1 + np.arange(n) % 2)[:, None].astype(np.float64)], 1)
    volutes = []
    for k, d in enumerate(directions(10, graine + 3, 0.8)):
        if d[2] < -0.55:
            continue
        cote = _norme(np.cross(d, rng.normal(0, 1, 3)))
        volutes.append((d * 0.62, d, cote, 0.13 + 0.09 * float(rng.random()), 1.25 + 0.4 * float(rng.random()), 0.045 + 0.02 * float(rng.random()), float(rng.random() * 6.283), 1 + k % 2))
    haut = _norme((0.05, 0.0, 1.0))
    volutes.append((haut * 0.66, haut, _norme((1.0, 0.25, 0.0)), 0.30, 1.6, 0.085, 0.4, 1))  # la queue : une volute qui ne se défait jamais
    m = 26
    Dq = directions(m, graine + 7, 0.9)
    flocons = np.concatenate([Dq, rng.random(m)[:, None], (0.035 + 0.045 * rng.random(m))[:, None], (1 + np.arange(m) % 2)[:, None].astype(np.float64)], 1)
    E.mat_lueur("br_f_tison", (1.0, 0.30, 0.07), 16.0, par_alea=0.5)
    mt = 16
    tisons = np.concatenate([directions(mt, graine + 11, 0.9), rng.random(mt)[:, None], (0.016 + 0.014 * rng.random(mt))[:, None], (1 + np.arange(mt) % 2)[:, None].astype(np.float64)], 1)
    MEM["fumee"] = {"bouffees": bouffees, "volutes": volutes, "flocons": flocons, "tisons": tisons}
    _fumee_vivante(coll, 0.0)
    return _bilan(coll, "fumee", t0)


# ---------- 19. le fruit des Ombres ----------
CAM_DROITE = np.array((0.986, 0.169, 0.0))   # la droite de la caméra des tours (elle regarde depuis -y)
CAM_VERS = np.array((0.169, -0.986, 0.0))    # vers la caméra


def mat_noir_mat():
    """Un noir mat qui ne renvoie rien ; seul son bord accroche une lueur violette (sinon on ne le verrait pas)."""
    m, nt, bsdf = _principled("br_f_noir_mat")
    _coul(bsdf, "Base Color", (0.004, 0.004, 0.006))
    E._regler(bsdf, "Roughness", 1.0)
    E._regler(bsdf, "Specular IOR Level", 0.0)
    lw = nt.nodes.new("ShaderNodeLayerWeight")
    lw.inputs["Blend"].default_value = 0.22
    _coul(bsdf, "Emission Color", (0.42, 0.22, 0.95))
    nt.links.new(E._math(nt, "MULTIPLY", E._math(nt, "POWER", lw.outputs["Facing"], 3.0), 1.7), bsdf.inputs["Emission Strength"])
    return m


def _ombre_vivante(coll, u, i=0):
    Pm = MEM.get("ombre")
    if Pm is None:
        return
    # l'ombre : une silhouette plate, toujours face à nous, qui danse à côté du fruit (elle ne tourne pas avec lui)
    n = 96
    th = np.linspace(0, 2 * PI, n, endpoint=False)
    R = 0.40 * (1 + 0.10 * np.sin(3 * th + 2 * PI * 2 * u) + 0.07 * np.sin(5 * th - 2 * PI * 3 * u))
    R = R + 0.13 * np.maximum(np.sin(th), 0) ** 3 * np.abs(np.sin(5.5 * th + 0.4)) ** 1.5      # sa couronne d'épines
    R = R + 0.30 * np.maximum(-np.sin(th), 0) ** 10                                              # elle tient encore au sol par un fil
    X = R * np.cos(th)
    Y = R * np.sin(th) * (1.15 + 0.22 * math.sin(2 * PI * u))
    X = X + 0.28 * Y * math.sin(2 * PI * u + 1.0)
    centre = CAM_DROITE * (1.08 + 0.07 * math.sin(2 * PI * 2 * u)) + np.array((0.0, 0.0, -0.10 + 0.06 * math.sin(2 * PI * u + 2.0)))
    bord = centre[None, :] + CAM_DROITE[None, :] * X[:, None] + np.array((0.0, 0.0, 1.0))[None, :] * Y[:, None]
    V = np.concatenate([bord, centre[None, :]])
    j = np.arange(n)
    Fa = np.stack([j, (j + 1) % n, np.full(n, n)], 1)
    tourne = lambda Pts: tourner(Pts, (0.0, 0.0, 1.0), -2 * PI * u)
    remplacer(coll, "br_f_ombre_silhouette", tourne(V), Fa, bpy.data.materials["br_f_ombre_plate"], doux=False)
    remplacer(coll, "br_f_ombre_lisere", *tube(tourne(np.concatenate([bord, bord[:1]]) + CAM_VERS[None, :] * 0.01), 0.008, 5), bpy.data.materials["br_f_ombre_lisere"])
    # ses deux yeux, qui clignent une fois par tour
    cligne = 1 - 0.92 * math.exp(-((u - 0.55) / 0.035) ** 2)
    Vy, Fy = [], []
    for q, sx in enumerate((-1.0, 1.0)):
        a = np.linspace(0, 2 * PI, 14, endpoint=False)
        ex = centre + CAM_DROITE * (sx * 0.12 + 0.28 * 0.10 * math.sin(2 * PI * u + 1.0)) + np.array((0.0, 0.0, 0.10 * (1.15 + 0.22 * math.sin(2 * PI * u)))) + CAM_VERS * 0.03
        pts = ex[None, :] + CAM_DROITE[None, :] * (0.055 * np.cos(a) + sx * 0.012 * np.sin(a))[:, None] + np.array((0.0, 0.0, 1.0))[None, :] * (0.030 * cligne * np.sin(a) + sx * 0.012 * np.cos(a))[:, None]
        Vy.append(np.concatenate([pts, ex[None, :]]))
        jj = np.arange(14)
        Fy.append(np.stack([jj, (jj + 1) % 14, np.full(14, 14)], 1) + q * 15)
    remplacer(coll, "br_f_ombre_yeux", tourne(np.concatenate(Vy)), np.concatenate(Fy), bpy.data.materials["br_f_ombre_oeil"], doux=False)
    B = Pm["miettes"]  # (angle, rayon, phase, taille) : des miettes d'ombre qui montent du fruit
    g = (B[:, 2] + u) % 1.0
    C = np.stack([B[:, 1] * np.cos(B[:, 0] + g), B[:, 1] * np.sin(B[:, 0] + g), -0.6 + 1.7 * g], 1)
    billes(coll, "br_f_ombre_miettes", C, np.maximum(B[:, 3] * np.sin(PI * g) ** 0.6, 1e-4), bpy.data.materials["br_f_ombre_lisere"], B[:, 2], sub=1, doux=False)


def construire_ombre(graine=103):
    t0 = time.time()
    rng = np.random.default_rng(graine)
    coll = E.collection(PRE + "ombre")
    noir = mat_noir_mat()
    E.mat_lueur("br_f_ombre_plate", (0.016, 0.005, 0.040), 1.0)
    E.mat_lueur("br_f_ombre_lisere", (0.50, 0.26, 1.0), 4.0)
    E.mat_lueur("br_f_ombre_oeil", (0.86, 0.78, 1.0), 7.0)
    D, F0 = _boule(6)
    az = np.arctan2(D[:, 1], D[:, 0])
    r = 0.72 * (1 - 0.12 * D[:, 2]) * (1 + 0.035 * np.cos(5 * az) * np.sqrt(np.maximum(1 - D[:, 2] ** 2, 0)))
    E.objet(coll, "br_f_ombre_fruit", D * r[:, None], F0, noir)
    parts = []
    for k in range(11):  # la couronne d'épines
        a = 2 * PI * k / 11
        lg = 0.26 + 0.14 * float(rng.random())
        parts.append((*cristal((0.36 * math.cos(a), 0.36 * math.sin(a), 0.50), (0.55 * math.cos(a), 0.55 * math.sin(a), 1.0), lg, 0.068, 6, pointe=0.05), {}))
    parts.append((*cristal((0.0, 0.0, 0.58), (0.10, 0.0, 1.0), 0.50, 0.080, 6, pointe=0.05), {}))
    V, Fa, _ = joindre(parts)
    E.objet(coll, "br_f_ombre_epines", V, Fa, noir, doux=False)
    n = 22
    MEM["ombre"] = {"miettes": np.stack([rng.random(n) * 2 * PI, 0.55 + 0.45 * rng.random(n), rng.random(n), 0.010 + 0.012 * rng.random(n)], 1)}
    _ombre_vivante(coll, 0.0)
    return _bilan(coll, "ombre", t0)


# ---------- 20. le fruit de l'Imitation ----------
def _imitation_vivante(coll, u, i=0):
    Pm = MEM.get("imitation")
    if Pm is None:
        return
    D, az, z, el = Pm["D"], Pm["az"], Pm["D"][:, 2], Pm["el"]
    goutte = 0.60 * (1 + 0.28 * np.maximum(z, 0) ** 3 + 0.80 * np.exp(-(1 - z) / 0.03)) * (1 - 0.06 * z)
    etoile = 0.42 + 0.44 * np.abs(np.cos(2.5 * az)) ** 0.9 * el + 0.20 * np.abs(z) ** 3
    courge = 0.74 * (1 + 0.10 * np.cos(8 * az) * el) * (1 - 0.22 * z * z) * (1 - 0.10 * np.exp(-(1 - np.abs(z)) / 0.03))
    piquant = 0.50 + 0.44 * np.exp(-(1 - np.max(D @ Pm["piques"].T, axis=1)) / 0.012)
    wa, wb, wc = cloche(u, 0.10, 0.18, 0.26, 0.34), cloche(u, 0.40, 0.48, 0.56, 0.64), cloche(u, 0.70, 0.78, 0.86, 0.94)
    r = (1 - wa - wb - wc) * goutte + wa * etoile + wb * courge + wc * piquant
    remous = 4 * (wa * (1 - wa) + wb * (1 - wb) + wc * (1 - wc))  # le chrome frémit pendant qu'il change de forme
    r = r * (1 + 0.035 * remous * np.sin(13 * z + 2 * PI * 4 * u) * np.cos(3 * az + 2 * PI * 2 * u))
    remplacer(coll, "br_f_imitation_goutte", D * r[:, None], Pm["F"], bpy.data.materials["br_f_chrome"])
    B = Pm["gouttes"]  # (angle, rayon, hauteur, taille, tours)
    ang = B[:, 0] + 2 * PI * B[:, 4] * u
    C = np.stack([B[:, 1] * np.cos(ang), B[:, 1] * np.sin(ang), B[:, 2] + 0.08 * np.sin(2 * PI * 2 * u + B[:, 0])], 1)
    C = np.concatenate([C, [[0.0, 0.0, 1.22 + 0.10 * math.sin(2 * PI * 2 * u)], [0.0, 0.0, 1.46 + 0.07 * math.sin(2 * PI * 2 * u + 1.0)]]])
    billes(coll, "br_f_imitation_gouttes", C, np.concatenate([B[:, 3], [0.085, 0.045]]), bpy.data.materials["br_f_chrome"], None, sub=3)


def construire_imitation(graine=107):
    t0 = time.time()
    rng = np.random.default_rng(graine)
    coll = E.collection(PRE + "imitation")
    m, nt, bsdf = _principled("br_f_chrome")
    _coul(bsdf, "Base Color", (0.97, 0.97, 1.0))
    E._regler(bsdf, "Metallic", 1.0)
    E._regler(bsdf, "Roughness", 0.045)
    lw = nt.nodes.new("ShaderNodeLayerWeight")
    lw.inputs["Blend"].default_value = 0.30
    _coul(bsdf, "Emission Color", (0.55, 0.78, 1.0))
    nt.links.new(E._math(nt, "MULTIPLY", E._math(nt, "POWER", lw.outputs["Facing"], 2.5), 0.55), bsdf.inputs["Emission Strength"])
    # ce que le chrome reflète : des panneaux de lumière aux couleurs d'autres fruits (la caméra ne les voit pas)
    Vp, Fp, k = [], [], 0
    couleurs = [(1.0, 0.38, 0.06), (0.30, 0.62, 1.0), (0.62, 0.30, 1.0), (1.0, 0.82, 0.30), (0.40, 1.0, 0.62), (1.0, 0.36, 0.70)]
    for q, coul in enumerate(couleurs):
        a = 2 * PI * q / len(couleurs) + 0.3
        c = np.array((3.4 * math.cos(a), 3.4 * math.sin(a), (-0.6, 1.3, 0.2, 1.8, -0.9, 0.8)[q]))
        cote = np.array((-math.sin(a), math.cos(a), 0.0)) * 0.55
        haut = np.array((0.0, 0.0, 1.0)) * 1.0
        V = np.array([c - cote - haut, c + cote - haut, c + cote + haut, c - cote + haut])
        o = E.objet(coll, f"br_f_imitation_reflet_{q}", V, np.array([[0, 1, 2, 3]]), E.mat_lueur(f"br_f_reflet_{q}", coul, 7.0), doux=False)
        try:
            o.visible_camera = False
        except Exception:
            pass
    # deux grandes bandes blanches (comme les boîtes à lumière d'un studio) et un plafond doux : le chrome a de quoi briller
    for q, (c, cote, haut, force) in enumerate((((-2.6, -3.2, 1.2), (0.55, -0.45, 0.0), (0.0, 0.0, 1.9), 5.0), ((3.3, -1.6, 0.6), (0.30, 0.62, 0.0), (0.0, 0.0, 1.6), 3.0), ((0.0, 0.0, 4.2), (2.4, 0.0, 0.0), (0.0, 2.4, 0.0), 1.1))):
        c, cote, haut = np.array(c), np.array(cote), np.array(haut)
        V = np.array([c - cote - haut, c + cote - haut, c + cote + haut, c - cote + haut])
        o = E.objet(coll, f"br_f_imitation_fond_reflet_{q}", V, np.array([[0, 1, 2, 3]]), E.mat_lueur(f"br_f_reflet_blanc_{q}", (0.92, 0.96, 1.0), force), doux=False)
        try:
            o.visible_camera = False
        except Exception:
            pass
    D, F0 = _boule(7)
    m = 6
    gouttes = np.stack([rng.random(m) * 2 * PI, 0.95 + 0.25 * rng.random(m), -0.5 + 1.1 * rng.random(m), 0.035 + 0.03 * rng.random(m), np.where(np.arange(m) % 2 == 0, 1.0, -1.0)], 1)
    MEM["imitation"] = {"D": D, "F": F0, "az": np.arctan2(D[:, 1], D[:, 0]), "el": np.sqrt(np.maximum(1 - D[:, 2] ** 2, 0)), "piques": directions(14, graine, 0.4), "gouttes": gouttes}
    _imitation_vivante(coll, 0.0)
    return _bilan(coll, "imitation", t0)


# ---------- 21. le fruit du Poids ----------
PROFIL_POIDS = np.array([(0.0, 0.56), (0.20, 0.56), (0.26, 0.50), (0.30, 0.42), (0.52, 0.26), (0.68, 0.02), (0.72, -0.18), (0.66, -0.42), (0.54, -0.58), (0.50, -0.62), (0.0, -0.62)])


def _rayon_poids(z):
    """Le rayon du poids à la hauteur z (son flanc)."""
    return np.interp(np.asarray(z, np.float64), PROFIL_POIDS[1:-1, 1][::-1], PROFIL_POIDS[1:-1, 0][::-1])


def mat_fonte():
    m, nt, bsdf = _principled("br_f_fonte")
    _coul(bsdf, "Base Color", (0.035, 0.036, 0.042))
    E._regler(bsdf, "Metallic", 0.85)
    E._regler(bsdf, "Roughness", 0.52)
    bosse = nt.nodes.new("ShaderNodeBump")
    bosse.inputs["Strength"].default_value = 0.5
    bosse.inputs["Distance"].default_value = 0.01
    nt.links.new(_bruit(nt, 55.0, 4.0), bosse.inputs["Height"])
    nt.links.new(bosse.outputs[0], bsdf.inputs["Normal"])
    return m


def mat_plume():
    """La plume blanche : ses barbes se séparent par endroits (« long » : le long de la tige, « alea » : d'un bord à l'autre)."""
    m, nt = E._mat("br_f_plume")
    sortie = nt.nodes.new("ShaderNodeOutputMaterial")
    d = _shader(nt, "ShaderNodeBsdfDiffuse")
    d.inputs[0].default_value = (0.97, 0.97, 0.94, 1)
    tr = _shader(nt, "ShaderNodeBsdfTranslucent")
    tr.inputs[0].default_value = (1.0, 1.0, 0.96, 1)
    blanc = _melange(nt, 0.4, d.outputs[0], tr.outputs[0])
    s, t = E._attr(nt, "long"), E._attr(nt, "alea")
    fente = E._math(nt, "MULTIPLY", E._math(nt, "GREATER_THAN", E._math(nt, "SINE", E._math(nt, "ADD", E._math(nt, "MULTIPLY", s, 150.0), E._math(nt, "MULTIPLY", E._math(nt, "ABSOLUTE", t), 9.0))), 0.90), E._math(nt, "GREATER_THAN", E._math(nt, "ABSOLUTE", t), 0.35))
    vide = _shader(nt, "ShaderNodeBsdfTransparent")
    nt.links.new(_melange(nt, fente, blanc, vide.outputs[0]), sortie.inputs[0])
    return m


def _chiffres(coll, nom, texte, z0, taille, angle0, mat):
    """Des chiffres en relief, enroulés sur le flanc du poids (le texte de Blender, changé en forme)."""
    cu = bpy.data.curves.new(nom + "_txt", "FONT")
    cu.body = texte
    cu.size = taille
    cu.extrude = 0.012
    cu.align_x = "CENTER"
    cu.align_y = "CENTER"
    ob = bpy.data.objects.new(nom + "_tmp", cu)
    coll.objects.link(ob)
    dg = bpy.context.evaluated_depsgraph_get()
    dg.update()
    me = bpy.data.meshes.new_from_object(ob.evaluated_get(dg))
    V = np.empty(len(me.vertices) * 3, np.float64)
    me.vertices.foreach_get("co", V)
    V = V.reshape(-1, 3)
    faces = [list(p.vertices) for p in me.polygons]
    bpy.data.objects.remove(ob, do_unlink=True)
    bpy.data.curves.remove(cu)
    bpy.data.meshes.remove(me)
    zz = z0 + V[:, 1]
    r = _rayon_poids(zz) + V[:, 2] + 0.006
    ang = angle0 + V[:, 0] / float(_rayon_poids(z0))
    return E.objet(coll, nom, np.stack([r * np.cos(ang), r * np.sin(ang), zz], 1), faces, mat, doux=False)


def _plume(pied, u, k=0.0):
    """La plume : sa tige courbe, ses barbes ; elle se balance."""
    s = np.broadcast_to(np.linspace(0, 1, 26)[:, None], (26, 9))
    t = np.broadcast_to(np.linspace(-1, 1, 9)[None, :], (26, 9))
    penche = 0.20 * math.sin(2 * PI * 2 * u + k)
    axe = _norme((0.45 + penche, 0.10, 1.0))
    cote = _norme(np.cross(axe, (0.0, -1.0, 0.0)))
    face = np.cross(axe, cote)
    lg = 0.76
    C = np.asarray(pied, np.float64) + axe * (lg * s)[..., None] + cote * (0.10 * np.sin(PI * s * 0.9) * (1 + penche))[..., None]
    w = 0.170 * np.sin(PI * np.clip(0.06 + 0.94 * s, 0, 1) ** 0.7) ** 0.6 * (1 - 0.25 * s) * (s > 0.14)
    P = C + cote * (t * w)[..., None] + axe * (np.abs(t) * w * 0.55)[..., None] + face * (0.38 * np.abs(t) * w)[..., None]
    return P, s, t


def _poids_vivant(coll, u, i=0):
    Pm = MEM.get("poids")
    if Pm is None:
        return
    # lourd : il pèse sur la pierre… puis d'un coup il s'envole comme la plume, flotte, et retombe d'un bloc
    haut = float(lisse(0.46, 0.58, u) - lisse(0.80, 0.85, u))
    dz = -0.08 + 0.36 * haut + 0.025 * haut * math.sin(2 * PI * 4 * u)
    for o in coll.objects:
        if o.type == "MESH":
            o.location = (0.0, 0.0, dz)
    P, S, T = _plume((0.0, 0.0, 1.00 + 0.10 * (1 - haut)), u)
    V, Fq = surface(P, False, haut_en_bas=False)
    refaits = [remplacer(coll, "br_f_poids_plume", V, Fq, bpy.data.materials["br_f_plume"], {"long": S.ravel(), "alea": T.ravel()})]
    tige = P[:, 4, :]
    refaits.append(remplacer(coll, "br_f_poids_tige", *tube(tige, 0.010 * (1 - 0.7 * np.linspace(0, 1, len(tige))), 5), bpy.data.materials["br_f_plume_tige"]))
    refaits.append(remplacer(coll, "br_f_poids_ficelle", *tube(np.stack([np.array((0.0, 0.0, 0.90)), tige[0]]), 0.006, 5), bpy.data.materials["br_f_plume_tige"]))
    # la poussière soulevée quand il retombe (elle reste au sol : on retire sa montée)
    B = Pm["poussiere"]  # (angle, rayon, taille, hasard)
    g = float(np.clip((u - 0.85) / 0.15, 0, 1))
    ray = 0.55 + (0.35 + 0.5 * B[:, 3]) * g ** 0.5 + B[:, 1] * 0.1
    C = np.stack([ray * np.cos(B[:, 0]), ray * np.sin(B[:, 0]), -0.72 + 0.25 * B[:, 3] * math.sin(PI * g) - dz], 1)
    R = B[:, 2] * (math.sin(PI * g) ** 0.6 if 0 < g < 1 else 0.0)
    refaits.append(billes(coll, "br_f_poids_poussiere", C, np.maximum(R, 1e-4), bpy.data.materials["br_f_poussiere"], B[:, 3], sub=1, doux=False))
    for o in refaits:
        if o is not None:
            o.location = (0.0, 0.0, dz)


def construire_poids(graine=109):
    t0 = time.time()
    rng = np.random.default_rng(graine)
    coll = E.collection(PRE + "poids")
    fonte = mat_fonte()
    laiton = mat_uni("br_f_laiton", (1.0, 0.72, 0.30), 0.32, 1.0)
    mat_plume()
    mat_uni("br_f_plume_tige", (0.93, 0.92, 0.86), 0.5)
    E.mat_lueur("br_f_poussiere", (0.75, 0.70, 0.62), 0.9, par_alea=0.4)
    # le corps : un poids de balance en fonte (le profil est adouci)
    p = np.linspace(0, 1, 140)
    rr = np.interp(p, np.linspace(0, 1, len(PROFIL_POIDS)), PROFIL_POIDS[:, 0])
    zz = np.interp(p, np.linspace(0, 1, len(PROFIL_POIDS)), PROFIL_POIDS[:, 1])
    noyau = np.ones(7) / 7
    rr[3:-3] = np.convolve(rr, noyau, mode="valid")
    zz[3:-3] = np.convolve(zz, noyau, mode="valid")
    E.objet(coll, "br_f_poids_corps", *tour_de(rr, zz, 80), fonte)
    # l'anneau de fonte, en haut
    a = np.linspace(0, 2 * PI, 41)
    E.objet(coll, "br_f_poids_anneau", *tube(np.stack([0.17 * np.cos(a), np.zeros(41), 0.72 + 0.17 * np.sin(a)], 1), 0.042, 10), fonte)
    # les graduations de laiton, tout autour
    parts = []
    for k in range(48):
        az = 2 * PI * k / 48
        z1 = -0.20 if k % 4 else -0.12
        zs = np.linspace(-0.32, z1, 4)
        rs = _rayon_poids(zs) + 0.004
        parts.append((*tube(np.stack([rs * math.cos(az), rs * math.sin(az), zs], 1), 0.009, 4), {}))
    V, Fa, _ = joindre(parts)
    E.objet(coll, "br_f_poids_graduations", V, Fa, laiton, doux=False)
    for q, (texte, ang) in enumerate((("10 000", -PI / 2), ("KG", PI / 2 - 0.9), ("10 000", PI / 2 + 0.25))):
        try:
            _chiffres(coll, f"br_f_poids_chiffres_{q}", texte, 0.10, 0.20, ang, laiton)
        except Exception:
            pass
    n = 30
    MEM["poids"] = {"poussiere": np.stack([rng.random(n) * 2 * PI, rng.random(n), 0.030 + 0.035 * rng.random(n), rng.random(n)], 1)}
    _poids_vivant(coll, 0.0)
    return _bilan(coll, "poids", t0)


# ---------- la liste ----------
F.FRUITS.update({
    "phenix": {"coll": PRE + "phenix", "construire": construire_phenix, "anim": _phenix_vivant, "teintes": {"froide": (0.35, 0.80, 1.0), "feu": (1.0, 0.75, 0.30)}, "lampes": (0.8, 0.7, 0.9), "cle": 110.0, "cible": (0.0, 0.0, 0.14), "recul": 1.06},
    "mochi": {"coll": PRE + "mochi", "construire": construire_mochi, "anim": _mochi_vivant, "teintes": {"froide": (1.0, 0.85, 0.92), "feu": (1.0, 0.58, 0.70)}, "lampes": (0.5, 0.45, 0.6), "cle": 58.0, "cible": (0.0, 0.0, 0.16), "recul": 1.0},
    "fumee": {"coll": PRE + "fumee", "construire": construire_fumee, "anim": _fumee_vivante, "teintes": {"froide": (0.70, 0.80, 1.0), "feu": (1.0, 0.35, 0.20)}, "lampes": (0.7, 0.8, 0.8), "cle": 78.0, "cible": (0.0, 0.0, 0.20), "recul": 1.05},
    "ombre": {"coll": PRE + "ombre", "construire": construire_ombre, "anim": _ombre_vivante, "teintes": {"froide": (0.55, 0.40, 1.0), "feu": (0.70, 0.30, 1.0)}, "lampes": (1.2, 1.0, 1.0), "cle": 60.0, "cible": (0.38, 0.0, 0.08), "recul": 1.15},
    "imitation": {"coll": PRE + "imitation", "construire": construire_imitation, "anim": _imitation_vivante, "caches": (), "teintes": {"froide": (0.60, 0.80, 1.0), "feu": (1.0, 0.50, 0.30)}, "lampes": (1.0, 1.0, 1.0), "cle": 150.0, "cible": (0.0, 0.0, 0.20), "recul": 1.05},
    "poids": {"coll": PRE + "poids", "construire": construire_poids, "anim": _poids_vivant, "teintes": {"froide": (0.80, 0.85, 1.0), "feu": (1.0, 0.60, 0.30)}, "lampes": (1.0, 0.9, 1.0), "cle": 170.0, "cible": (0.08, 0.0, 0.42), "recul": 1.08},
})
