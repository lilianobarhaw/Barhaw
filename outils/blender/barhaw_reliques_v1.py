# Les reliques des techniques de Barhaw : treize objets INVENTÉS (aucun dessin existant n'est repris). Une technique
# n'est pas un fruit : chaque pirate en pioche une à la roulette, et c'est sa relique qu'on lui montre.
#   · observation : un demi-masque de bois noir percé d'un seul œil ; une petite lumière blanche y tourne lentement.
#   · armement    : un gantelet de plaques noires, veiné de rouge ; de petits éclairs sautent entre ses doigts.
#   · rois        : une couronne de fer noir fendue en deux ; des éclairs rouges crépitent dans la fente. (unique)
#   · rokushiki   : un cube de pierre ancienne posé sur un coin ; un signe gravé sur chaque face, qui s'allument un par un.
#   · sabres      : une lame plantée dans un rocher ; trois gardes tournent autour (un, deux ou trois sabres).
#   · jambe       : une botte de cuir noir aux renforts d'acier rougeoyants ; elle fume.
#   · karate      : une goutte d'eau de mer qui ne tombe jamais ; une petite vague tourne dedans.
#   · cyborg      : un cœur de cuivre et d'acier hérissé de tubes, qui bat à la vapeur ; son petit réservoir de cola.
#   · rumble      : une boîte d'apothicaire en bronze, ouverte sur sept capsules ambrées.
#   · electro     : un long croc blanc en croissant de lune, au bout d'un cordon ; il crépite.
#   · tir         : une fronde de bois noir, sa bourse de graines qui brillent (verte, rouge, dorée).
#   · clima       : un bâton d'acier bleu ; trois bulles tournent autour (une chaude, une froide, une d'orage).
#   · okama       : une paire de chaussons de danse roses à pointes d'acier, noués de longs rubans.
# Elles s'ajoutent à la liste des fruits (F.FRUITS) : le même tour de 96 images, la même salle.
# Dans Blender :  import barhaw_reliques_v1 as RQ ; RQ.F.construire("sabres") ; RQ.F.tour("sabres")
import bpy, math, os, time
import numpy as np
import barhaw_fruit_essai as E
import barhaw_fruits_v1 as F
import barhaw_fruits_v2 as G
import barhaw_fruits_v3 as H
import barhaw_fruits_v4 as I4
import barhaw_fruits_v5 as J5

PI = math.pi
tube, joindre, remplacer, _eclair, _flamme = F.tube, F.joindre, F.remplacer, F._eclair, F._flamme
_bruit, _temps = F._bruit, F._temps
_principled, _coul, _pouls, regler, billes, pencher, tourner = G._principled, G._coul, G._pouls, G.regler, G.billes, G.pencher, G.tourner
battement, mat_uni, _bilan = G.battement, G.mat_uni, G._bilan
lisse, cloche, surface, tour_de, lame, mat_verre, mat_pouls, mat_flamme_coul = H.lisse, H.cloche, H.surface, H.tour_de, H.lame, H.mat_verre, H.mat_pouls, H.mat_flamme_coul
_norme, _boule, _bord = I4._norme, I4._boule, J5._bord
PRE = F.PREFIXE
VERSION = "reliques-4"
MEM = {}
RELIQUES = ("observation", "armement", "rois", "rokushiki", "sabres", "jambe", "karate", "cyborg", "rumble", "electro", "tir", "clima", "okama")


# ---------- ce qui sert à plusieurs reliques ----------
def _sph(c, r, sub=3, ech=(1.0, 1.0, 1.0)):
    """Une boule (ou un galet : ech) posée en c. Renvoie V, F (des triangles)."""
    V0, F0 = E._ico(sub)
    return V0 * (np.asarray(ech, np.float64) * r) + np.asarray(c, np.float64), F0


def _ferme(P):
    return np.vstack([P, P[:1]])


def _anneau(c, normale, rayon, epais, n=48, cotes=10, forme=None):
    """Un anneau couché dans le plan de normale donnée, autour de c ; forme(a) change son rayon selon l'angle."""
    a = np.linspace(0, 2 * PI, n, endpoint=False)
    rr = rayon * (forme(a) if forme else np.ones(n))
    P = pencher(np.stack([rr * np.cos(a), rr * np.sin(a), np.zeros(n)], 1), normale) + np.asarray(c, np.float64)
    return tube(_ferme(P), epais, cotes)


def _adoucir(P, n=60, passes=4):
    """Une ligne brisée rendue souple : n points, les deux bouts gardés."""
    P = np.asarray(P, np.float64)
    d = np.concatenate([[0.0], np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))])
    s = np.linspace(0, d[-1], n)
    Q = np.stack([np.interp(s, d, P[:, k]) for k in range(3)], 1)
    for _ in range(passes):
        Q[1:-1] = (Q[:-2] + 2 * Q[1:-1] + Q[2:]) / 4
    return Q


def _le_long(P, valeurs, n):
    """Des valeurs données aux points de P, remises sur n points à pas égaux (comme _adoucir)."""
    P = np.asarray(P, np.float64)
    d = np.concatenate([[0.0], np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))])
    return np.interp(np.linspace(0, d[-1], n), d, np.asarray(valeurs, np.float64))


def _tourne_tour(V, axe, c):
    """Un solide de révolution (fait autour de l'axe vertical) couché le long de axe, posé en c."""
    return pencher(V, axe) + np.asarray(c, np.float64)


def mat_veines(nom, base, veine, echelle=3.2, force=5.0, rugueux=0.2, metal=0.8, largeur=0.03):
    """Un métal sombre parcouru de veines de lumière, qui battent (le nœud « anim_p »)."""
    m, nt, bsdf = _principled(nom)
    _coul(bsdf, "Base Color", base)
    E._regler(bsdf, "Roughness", rugueux)
    E._regler(bsdf, "Metallic", metal)
    E._regler(bsdf, "Coat Weight", 0.8)
    trait = E._math(nt, "POWER", E._math(nt, "SUBTRACT", 1.0, E._math(nt, "ABSOLUTE", E._math(nt, "SINE", E._math(nt, "MULTIPLY", _bruit(nt, echelle, 5.0), 26.0)))), 1.0 / max(largeur, 0.01) * 0.5)
    _coul(bsdf, "Emission Color", veine)
    nt.links.new(E._math(nt, "MULTIPLY", trait, E._math(nt, "ADD", force * 0.55, E._math(nt, "MULTIPLY", _pouls(nt), force))), bsdf.inputs["Emission Strength"])
    return m


def mat_eclat(nom, couleur, rugueux, metal, lueur, base, ampli, vernis=1.0):
    """Une matière qui a sa lueur propre, plus vive au battement (« anim_p »)."""
    m, nt, bsdf = _principled(nom)
    _coul(bsdf, "Base Color", couleur)
    E._regler(bsdf, "Roughness", rugueux)
    E._regler(bsdf, "Metallic", metal)
    E._regler(bsdf, "Coat Weight", vernis)
    _coul(bsdf, "Emission Color", lueur)
    nt.links.new(E._math(nt, "ADD", base, E._math(nt, "MULTIPLY", _pouls(nt), ampli)), bsdf.inputs["Emission Strength"])
    return m


def _or():
    return mat_uni("br_r_or", (1.0, 0.70, 0.24), 0.24, 1.0)


def _acier():
    return mat_uni("br_r_acier", (0.74, 0.77, 0.82), 0.26, 1.0)


# ---------- 1. le Haki de l'observation : le masque à l'œil de lumière ----------
OEIL = (0.0, 0.26, 0.36, 0.17)   # l'œil du masque : son centre (autour, en hauteur), sa demi-largeur, sa demi-hauteur


def _coque_masque(A, Ev):
    """Un point de la coque du masque : A autour (0 : le nez, face à nous), Ev en hauteur."""
    A, Ev = np.asarray(A, np.float64), np.asarray(Ev, np.float64)
    r = 0.80 + 0.05 * np.cos(2 * A)
    return np.stack([r * np.sin(A) * np.cos(0.8 * Ev), 0.40 - r * np.cos(A) * np.cos(0.8 * Ev), 0.78 * np.sin(Ev) + 0.02], -1)


def _observation_vivante(coll, u, i=0):
    M = MEM.get("observation")
    if M is None:
        return
    regler(coll, "anim_p", 0.5 + 0.5 * math.sin(2 * PI * 2 * u))
    # la pupille : une petite lumière qui tourne lentement derrière l'œil
    c0 = _coque_masque(OEIL[0], OEIL[1]) + np.array((0.0, 0.11, 0.0))
    a = 2 * PI * u
    c = c0 + np.array((0.17 * math.cos(a), 0.02 * math.sin(2 * a), 0.07 * math.sin(a)))
    billes(coll, "br_f_observation_pupille", [c], [0.055], bpy.data.materials["br_r_pupille"], sub=3)
    # une poussière de lumière qui s'échappe de l'œil, vers nous
    Gr = M["grains"]
    s = (Gr[:, 3] + u) % 1.0
    C = np.stack([Gr[:, 0] * (0.4 + s), -0.40 - 0.55 * s, 0.24 + Gr[:, 2] * (0.4 + s) + 0.05 * np.sin(2 * PI * (s + Gr[:, 3]))], 1)
    billes(coll, "br_f_observation_grains", C, 0.004 + 0.011 * np.sin(PI * s), bpy.data.materials["br_r_grain_lumiere"], Gr[:, 3], sub=1, doux=False)


def construire_observation(graine=201):
    t0 = time.time()
    rng = np.random.default_rng(graine)
    coll = E.collection(PRE + "observation")
    bois = mat_uni("br_r_bois_noir", (0.030, 0.026, 0.034), 0.20, 0.0, vernis=1.0, grain=10.0)
    or_ = _or()
    mat_pouls("br_r_pupille", (0.85, 0.95, 1.0), 3.0, 5.0)
    E.mat_lueur("br_r_grain_lumiere", (0.80, 0.92, 1.0), 2.6, par_alea=0.6)
    # le demi-masque : un morceau de coque ; son bord du bas remonte au-dessus du nez
    na, nv = 84, 48
    A = np.linspace(-1.2, 1.2, na)
    haut = 0.95 - 0.28 * (A / 1.2) ** 2
    bas = -0.52 + 0.30 * np.exp(-(A / 0.20) ** 2)
    v = np.linspace(0, 1, nv)[:, None]
    Ev = haut[None, :] + (bas - haut)[None, :] * v
    AA = np.broadcast_to(A[None, :], Ev.shape)
    P = _coque_masque(AA, Ev)
    V, Fq = surface(P, boucle=False)
    # l'œil : on retire les faces qui tombent dedans
    cA, cE = AA.reshape(-1)[Fq].mean(1), Ev.reshape(-1)[Fq].mean(1)
    dehors = ((cA - OEIL[0]) / OEIL[2]) ** 2 + ((cE - OEIL[1]) / OEIL[3]) ** 2 > 1.0
    E.objet(coll, "br_f_observation_masque", V, Fq[dehors], bois)
    t = np.linspace(0, 2 * PI, 72, endpoint=False)
    cil = _coque_masque(OEIL[0] + OEIL[2] * 1.03 * np.cos(t), OEIL[1] + OEIL[3] * 1.06 * np.sin(t))
    E.objet(coll, "br_f_observation_cil", *tube(_ferme(cil), 0.017, 8), or_)
    bord = np.concatenate([P[0, :], P[:, -1], P[-1, ::-1], P[::-1, 0]])
    E.objet(coll, "br_f_observation_bord", *tube(bord, 0.015, 8), bois)
    # des filets d'or qui rayonnent de l'œil, sur le front
    parts = []
    for k in range(7):
        a = PI * (0.12 + 0.76 * k / 6)
        s = np.linspace(1.3, 2.0 + 0.5 * math.sin(a), 8)
        parts.append((*tube(_coque_masque(OEIL[0] + OEIL[2] * s * math.cos(a), OEIL[1] + OEIL[3] * s * math.sin(a)) + np.array((0.0, -0.005, 0.0)), 0.007, 6), {}))
    Vr, Fr, _ = joindre(parts)
    E.objet(coll, "br_f_observation_filets", Vr, Fr, or_)
    MEM["observation"] = {"grains": np.stack([rng.normal(0, 0.16, 26), np.zeros(26), rng.normal(0, 0.10, 26), rng.random(26)], 1)}
    _observation_vivante(coll, 0.0)
    return _bilan(coll, "observation", t0)


# ---------- 2. le Haki de l'armement : le gantelet noir ----------
def _doigt(base, longueur, courbe, r0, n=14):
    """Un doigt qui se replie vers la paume (vers l'arrière) : ses points et ses rayons (les jointures gonflent)."""
    s = np.linspace(0, 1, n)
    ang = courbe * s ** 1.3
    pas = longueur / (n - 1)
    z = np.concatenate([[0.0], np.cumsum((np.cos(ang)[1:] + np.cos(ang)[:-1]) / 2)]) * pas
    y = np.concatenate([[0.0], np.cumsum((np.sin(ang)[1:] + np.sin(ang)[:-1]) / 2)]) * pas
    P = np.stack([np.full(n, float(base[0])), base[1] + y, base[2] + z], 1)
    r = r0 * (1 - 0.28 * s) * (1 + 0.12 * np.cos(3 * PI * s) ** 8)
    return P, r


def _armement_vivant(coll, u, i=0):
    M = MEM.get("armement")
    if M is None:
        return
    regler(coll, "anim_p", battement(u, 4))
    # les éclairs : ils sautent d'un doigt à l'autre, et changent toutes les deux images
    rng = np.random.default_rng(900 + i // 2)
    B = M["bouts"]
    parts = []
    for k in range(len(B) - 1):
        if rng.random() < 0.7:
            parts.append((*tube(_eclair(B[k], B[k + 1], rng, 3, 0.30), 0.007, 5), {}))
    a = rng.random() * 2 * PI
    parts.append((*tube(_eclair(B[int(rng.integers(0, len(B)))], (0.33 * math.cos(a), 0.33 * math.sin(a), -0.66), rng, 4, 0.16), 0.006, 5), {}))
    V, Fa, _ = joindre(parts)
    remplacer(coll, "br_f_armement_arcs", V, Fa, bpy.data.materials["br_r_eclair_rouge"], doux=False)


def construire_armement(graine=211):
    t0 = time.time()
    coll = E.collection(PRE + "armement")
    noir = mat_veines("br_r_gantelet", (0.018, 0.018, 0.022), (1.0, 0.07, 0.03), 3.4, 5.0)
    plaque = mat_uni("br_r_plaque_noire", (0.022, 0.022, 0.028), 0.12, 1.0, vernis=1.0)
    E.mat_lueur("br_r_eclair_rouge", (1.0, 0.10, 0.06), 7.0)
    # la manchette (évasée vers le bas), le dos de la main
    E.objet(coll, "br_f_armement_manchette", *tour_de([0.0, 0.36, 0.345, 0.30, 0.235, 0.0], [-0.88, -0.86, -0.72, -0.56, -0.36, -0.30], 56), noir)
    E.objet(coll, "br_f_armement_main", *_sph((0.0, 0.0, -0.08), 1.0, 4, (0.31, 0.15, 0.30)), noir)
    E.objet(coll, "br_f_armement_dos", *_sph((0.0, -0.105, -0.06), 1.0, 3, (0.22, 0.07, 0.20)), plaque)
    # les quatre doigts et le pouce
    parts, bouts, jointures = [], [], []
    for x, longueur, courbe in ((-0.215, 0.44, 0.95), (-0.072, 0.52, 0.80), (0.072, 0.48, 0.88), (0.215, 0.38, 1.05)):
        base = (x, 0.0, 0.15 + 0.045 * (1 - (x / 0.215) ** 2))
        P, r = _doigt(base, longueur, courbe, 0.068)
        parts.append((*tube(P, r, 12), {}))
        bouts.append(P[-1])
        jointures.append(base)
    s = np.linspace(0, 1, 12)[:, None]
    Pp = np.array((-0.27, 0.01, -0.20)) + s * np.array((-0.20, 0.08, 0.34)) + (s ** 2) * np.array((0.05, 0.10, 0.04))
    parts.append((*tube(Pp, 0.078 * (1 - 0.3 * s[:, 0]), 12), {}))
    bouts.insert(0, Pp[-1])
    V, Fa, _ = joindre(parts)
    E.objet(coll, "br_f_armement_doigts", V, Fa, noir)
    # les bouts des doigts (fermés), les plaques des jointures
    places = [(b, (0, 0, 1.0), (0.052, 0.052, 0.052), 0.0, 0.0) for b in bouts]
    V, Fa, _ = E.semer(E._ico(2), places)
    E.objet(coll, "br_f_armement_bouts", V, Fa, noir)
    places = [((j[0], j[1] - 0.03, j[2] + 0.01), (0, 0, 1.0), (0.085, 0.07, 0.07), 0.0, 0.0) for j in jointures]
    V, Fa, _ = E.semer(E._ico(3), places)
    E.objet(coll, "br_f_armement_jointures", V, Fa, plaque)
    parts = [(*_anneau((0, 0, z), (0, 0, 1.0), r, 0.024, 56), {}) for z, r in ((-0.84, 0.365), (-0.60, 0.315), (-0.38, 0.245))]
    V, Fa, _ = joindre(parts)
    E.objet(coll, "br_f_armement_cercles", V, Fa, plaque)
    MEM["armement"] = {"bouts": np.array(bouts)}
    _armement_vivant(coll, 0.0)
    return _bilan(coll, "armement", t0)


# ---------- 3. le Haki des rois : la couronne brisée ----------
ROIS_A0 = -PI / 2 + 0.22   # l'angle de la cassure (au départ : presque face à nous)


def _poser_moitie(P, k, u):
    """Des points de la moitié k (0 ou 1) de la couronne, à leur place : les deux moitiés s'écartent et respirent."""
    sens = 1.0 if k == 0 else -1.0
    axe = np.array((math.cos(ROIS_A0), math.sin(ROIS_A0), 0.0))
    n = np.array((-math.sin(ROIS_A0), math.cos(ROIS_A0), 0.0)) * sens
    P = tourner(P, axe, (0.13 + 0.03 * math.sin(2 * PI * u)) * sens)
    return P + n * (0.07 + 0.02 * math.sin(2 * PI * u)) + np.array((0.0, 0.0, 0.03 - 0.07 * k + 0.015 * math.sin(2 * PI * (u + 0.5 * k))))


def _demi_couronne(a0, a1, n=110):
    """Une moitié de couronne : un bandeau, cinq pointes par tour ; une peau dehors, une peau dedans."""
    a = np.linspace(a0, a1, n)
    s = np.linspace(0, 1, 12)[:, None]
    tri = 1 - np.abs(2 * ((a * 5 / (2 * PI)) % 1.0) - 1)
    z = -0.20 + (0.30 + 0.34 * tri ** 1.4)[None, :] * s
    r = 0.56 + 0.06 * s - 0.05 * s * tri[None, :]
    peau = lambda dr: np.stack([(r + dr) * np.cos(a)[None, :], (r + dr) * np.sin(a)[None, :], z], -1)
    Vo, Fo = surface(peau(0.0), boucle=False)
    Vi, Fi = surface(peau(-0.05), boucle=False, haut_en_bas=False)
    V, Fq, _ = joindre([(Vo, Fo, {}), (Vi, Fi, {})])
    return V, Fq


def _rois_vivant(coll, u, i=0):
    if "rois" not in MEM:
        return
    regler(coll, "anim_p", battement(u, 4))
    fer = bpy.data.materials["br_r_fer_noir"]
    pointes = []
    for k in (0, 1):
        a0 = ROIS_A0 + k * PI
        V, Fq = _demi_couronne(a0 + 0.07, a0 + PI - 0.07)
        remplacer(coll, f"br_f_rois_moitie_{k}", _poser_moitie(V, k, u), Fq, fer)
        a = np.linspace(a0 + 0.07, a0 + PI - 0.07, 110)
        tri = 1 - np.abs(2 * ((a * 5 / (2 * PI)) % 1.0) - 1)
        haut = np.stack([(0.595 - 0.05 * tri) * np.cos(a), (0.595 - 0.05 * tri) * np.sin(a), 0.10 + 0.34 * tri ** 1.4], 1)
        bas = np.stack([0.535 * np.cos(a), 0.535 * np.sin(a), np.full(110, -0.20)], 1)
        bords = [(*tube(haut, 0.027, 8), {}), (*tube(bas, 0.036, 8), {}), (*tube(np.stack([bas[0], haut[0]]), 0.027, 8), {}), (*tube(np.stack([bas[-1], haut[-1]]), 0.027, 8), {})]
        Vb, Fb, _ = joindre(bords)
        remplacer(coll, f"br_f_rois_bords_{k}", _poser_moitie(Vb, k, u), Fb, fer)
        # une pierre rouge au sommet de chaque pointe
        for j in range(5):
            a = 2 * PI * (j + 0.5) / 5
            if a0 + 0.07 < a + (2 * PI if a < a0 else 0.0) < a0 + PI - 0.07:
                pointes.append(_poser_moitie(np.array([(0.57 * math.cos(a), 0.57 * math.sin(a), 0.455)]), k, u)[0])
    billes(coll, "br_f_rois_pierres", np.array(pointes), 0.035, bpy.data.materials["br_r_rubis"], sub=2)
    # les éclairs dans la fente : d'une moitié à l'autre, aux deux cassures ; ils changent toutes les deux images
    rng = np.random.default_rng(700 + i // 2)
    vifs, sombres = [], []
    for cassure in (0, 1):
        for _ in range(3):
            aA = ROIS_A0 + cassure * PI + (0.07 if cassure == 0 else -0.07)
            aB = aA + (-0.14 if cassure == 0 else 0.14)
            zA, zB = rng.uniform(-0.16, 0.14), rng.uniform(-0.16, 0.14)
            pA = _poser_moitie(np.array([(0.59 * math.cos(aA), 0.59 * math.sin(aA), zA)]), 0, u)[0]
            pB = _poser_moitie(np.array([(0.59 * math.cos(aB), 0.59 * math.sin(aB), zB)]), 1, u)[0]
            arc = _eclair(pA, pB + rng.normal(0, 0.03, 3), rng, 3, 0.45)
            (vifs if rng.random() < 0.6 else sombres).append((*tube(arc, 0.008, 5), {}))
        # un éclair qui s'échappe de la fente, vers le haut
        c = np.array((0.60 * math.cos(ROIS_A0 + cassure * PI), 0.60 * math.sin(ROIS_A0 + cassure * PI), 0.0))
        vifs.append((*tube(_eclair(c, c * rng.uniform(1.15, 1.45) + np.array((0.0, 0.0, rng.uniform(0.25, 0.6))), rng, 4, 0.22), 0.006, 5), {}))
    for nom, parts, mat in (("vifs", vifs, "br_r_eclair_roi"), ("sombres", sombres, "br_r_eclair_noir")):
        if not parts:
            parts = [(*tube(np.array([(0.0, 0.0, -0.1), (0.0, 0.0, -0.1001)]), 1e-4, 5), {})]
        V, Fa, _ = joindre(parts)
        remplacer(coll, f"br_f_rois_eclairs_{nom}", V, Fa, bpy.data.materials[mat], doux=False)


def construire_rois(graine=217):
    t0 = time.time()
    coll = E.collection(PRE + "rois")
    mat_uni("br_r_fer_noir", (0.05, 0.05, 0.06), 0.27, 1.0, vernis=0.5, grain=16.0)
    mat_pouls("br_r_rubis", (1.0, 0.02, 0.03), 0.8, 2.0)
    E.mat_lueur("br_r_eclair_roi", (1.0, 0.05, 0.03), 7.0)
    E.mat_lueur("br_r_eclair_noir", (0.55, 0.0, 0.03), 1.6)
    MEM["rois"] = {}
    _rois_vivant(coll, 0.0)
    return _bilan(coll, "rois", t0)


# ---------- 4. le Rokushiki : le sceau à six faces ----------
def _arc(cx, cy, r, a0, a1, n=14):
    a = np.linspace(a0, a1, n)
    return np.stack([cx + r * np.cos(a), cy + r * np.sin(a)], 1)


# un signe inventé par face (dans le carré -1…1) : le pas, le pied sur l'air, le corps de fer, le doigt, la jambe-lame, la feuille
GLYPHES = [
    [np.array([(-0.8, 0.5), (0.2, 0.5)]), np.array([(-0.4, 0.0), (0.6, 0.0)]), np.array([(-0.8, -0.5), (0.2, -0.5)]), _arc(0.72, 0.5, 0.14, 0, 2 * PI, 13)],
    [_arc(0.0, 0.55, 0.6, PI * 1.2, PI * 1.8), _arc(0.0, 0.05, 0.6, PI * 1.2, PI * 1.8), np.array([(0.0, 0.25), (0.0, 0.85)])],
    [np.array([(-0.6, -0.6), (0.6, -0.6), (0.6, 0.6), (-0.6, 0.6), (-0.6, -0.6)]), _arc(0.0, 0.0, 0.16, 0, 2 * PI, 13)],
    [np.array([(0.0, -0.8), (0.0, 0.35)]), _arc(0.0, 0.58, 0.2, 0, 2 * PI, 15)],
    [_arc(-0.25, 0.0, 0.75, -1.1, 1.1), _arc(-0.75, 0.0, 1.073, -0.672, 0.672)],
    [_arc(-0.695, 0.0, 0.95, -0.75, 0.75), _arc(0.695, 0.0, 0.95, PI - 0.75, PI + 0.75), np.array([(0.0, -0.75), (0.0, 0.75)])],
]
FACES = [((1, 0, 0), (0, 1, 0), (0, 0, 1)), ((-1, 0, 0), (0, -1, 0), (0, 0, 1)), ((0, 1, 0), (-1, 0, 0), (0, 0, 1)),
         ((0, -1, 0), (1, 0, 0), (0, 0, 1)), ((0, 0, 1), (1, 0, 0), (0, 1, 0)), ((0, 0, -1), (1, 0, 0), (0, -1, 0))]
COTE = 0.44   # le demi-côté du cube


def _sur_un_coin(V):
    """Le cube posé sur un coin : sa grande diagonale est verticale."""
    return tourner(tourner(V, (0, 0, 1.0), PI / 4), (1.0, 0, 0), math.atan(math.sqrt(2.0)))


def _rokushiki_vivant(coll, u, i=0):
    if "rokushiki" not in MEM:
        return
    # les signes s'allument un par un, chacun son tour
    actif = int(u * 6) % 6
    for k, (n, t1, t2) in enumerate(FACES):
        n, t1, t2 = np.array(n, float), np.array(t1, float), np.array(t2, float)
        parts = []
        for trait in GLYPHES[k]:
            P = (n[None, :] * 1.012 + (trait[:, :1] * t1[None, :] + trait[:, 1:] * t2[None, :]) * 0.60) * COTE
            parts.append((*tube(_sur_un_coin(P), 0.021 if k == actif else 0.013, 6), {}))
        V, Fa, _ = joindre(parts)
        remplacer(coll, f"br_f_rokushiki_signe_{k}", V, Fa, bpy.data.materials["br_r_signe_vif" if k == actif else "br_r_signe_doux"])
    # une poussière de pierre qui tourne lentement autour
    Gr = MEM["rokushiki"]["grains"]
    a = Gr[:, 0] + 2 * PI * u
    C = np.stack([Gr[:, 1] * np.cos(a), Gr[:, 1] * np.sin(a), Gr[:, 2] + 0.04 * np.sin(2 * PI * (u + Gr[:, 3]))], 1)
    billes(coll, "br_f_rokushiki_grains", C, 0.010 + 0.008 * Gr[:, 3], bpy.data.materials["br_r_signe_doux"], Gr[:, 3], sub=1, doux=False)


def construire_rokushiki(graine=219):
    t0 = time.time()
    rng = np.random.default_rng(graine)
    coll = E.collection(PRE + "rokushiki")
    pierre = E.mat_pierre("br_r_pierre_sceau", (0.042, 0.039, 0.035), 0.72)
    E.mat_lueur("br_r_signe_vif", (0.50, 0.90, 1.0), 14.0)
    E.mat_lueur("br_r_signe_doux", (0.30, 0.52, 0.66), 0.7)
    D, Fa = _boule(5)
    k = (np.abs(D) ** 7.0).sum(1) ** (1.0 / 7.0)
    E.objet(coll, "br_f_rokushiki_cube", _sur_un_coin(D / k[:, None] * COTE), Fa, pierre)
    MEM["rokushiki"] = {"grains": np.stack([rng.random(22) * 2 * PI, 0.78 + 0.16 * rng.random(22), rng.uniform(-0.55, 0.55, 22), rng.random(22)], 1)}
    _rokushiki_vivant(coll, 0.0)
    return _bilan(coll, "rokushiki", t0)


# ---------- 5. les sabres : la lame plantée ----------
SABRE_AXE = _norme((0.10, 0.0, 1.0))                 # de la pointe vers la poignée (un peu penché)
SABRE_GARDE = np.array((-0.02, 0.0, -0.58)) + SABRE_AXE * 0.92


def _sabres_vivant(coll, u, i=0):
    if "sabres" not in MEM:
        return
    # un éclat qui file sur la lame, trois fois par boucle
    regler(coll, "anim_p", cloche((u * 3) % 1.0, 0.0, 0.12, 0.18, 0.5))
    # les trois gardes (une ronde, une à quatre lobes, une à six) tournent autour de la lame
    parts = []
    for k, (lobes, creux) in enumerate(((0, 0.0), (4, 0.16), (6, 0.12))):
        a = 2 * PI * (u + k / 3)
        c = np.array((0.60 * math.cos(a), 0.60 * math.sin(a), -0.02 + 0.20 * math.sin(2 * a + 2.1 * k)))
        nrm = _norme((math.cos(a + 0.6), math.sin(a + 0.6), 0.9 * math.sin(2 * PI * 2 * u + k)))
        parts.append((*_anneau(c, nrm, 0.125, 0.017, 48, 8, forme=(lambda t, l=lobes, cr=creux: 1 + cr * np.cos(l * t))), {}))
        parts.append((*_anneau(c, nrm, 0.045, 0.012, 20, 6), {}))
    V, Fa, _ = joindre(parts)
    remplacer(coll, "br_f_sabres_gardes", V, Fa, bpy.data.materials["br_r_or"])


def construire_sabres(graine=223):
    t0 = time.time()
    coll = E.collection(PRE + "sabres")
    acier = mat_eclat("br_r_lame", (0.86, 0.89, 0.94), 0.10, 1.0, (0.55, 0.78, 1.0), 0.05, 0.9)
    or_ = _or()
    roche = E.mat_pierre("br_r_roche", (0.032, 0.032, 0.038), 0.8)
    cuir = mat_uni("br_r_poignee", (0.07, 0.03, 0.10), 0.5, 0.0, grain=34.0)
    # le rocher
    D, Fa = _boule(4)
    rr = 1 + 0.22 * E.onde(D * 1.7, 3.0) + 0.10 * E.onde(D * 4.1, 1.0)
    E.objet(coll, "br_f_sabres_rocher", D * rr[:, None] * np.array((0.50, 0.46, 0.27)) + np.array((0.0, 0.0, -0.66)), Fa, roche, doux=False)
    # la lame (sa pointe est dans le rocher), la garde, la poignée, le pommeau
    E.objet(coll, "br_f_sabres_lame", *lame(SABRE_GARDE, -SABRE_AXE, 0.92, 0.060, 0.016, cote=(1.0, 0.0, 0.0), n=18, pointe=5.0), acier, doux=False)
    Vg, Fg = tour_de([0.0, 0.155, 0.165, 0.155, 0.0], [-0.014, -0.014, 0.0, 0.014, 0.014], 40)
    E.objet(coll, "br_f_sabres_garde", _tourne_tour(Vg, SABRE_AXE, SABRE_GARDE), Fg, or_)
    E.objet(coll, "br_f_sabres_collet", *tube(np.stack([SABRE_GARDE - SABRE_AXE * 0.06, SABRE_GARDE]), 0.040, 10), or_)
    sp = np.linspace(0, 1, 40)
    Pp = SABRE_GARDE[None, :] + SABRE_AXE[None, :] * (0.015 + 0.36 * sp)[:, None]
    E.objet(coll, "br_f_sabres_poignee", *tube(Pp, 0.034 * (1 + 0.10 * np.abs(np.sin(9 * PI * sp))), 12), cuir)
    E.objet(coll, "br_f_sabres_pommeau", *_sph(SABRE_GARDE + SABRE_AXE * 0.39, 0.046, 2, (1.0, 1.0, 0.7)), or_)
    MEM["sabres"] = {}
    _sabres_vivant(coll, 0.0)
    return _bilan(coll, "sabres", t0)


# ---------- 6. la jambe noire : la botte chauffée à blanc ----------
BOTTE = np.array([(-0.16, 0, 0.80), (-0.15, 0, 0.55), (-0.13, 0, 0.28), (-0.11, 0, 0.02), (-0.06, 0, -0.22), (0.08, 0, -0.34), (0.30, 0, -0.38), (0.50, 0, -0.40), (0.63, 0, -0.41)], float)
BOTTE_R = np.array([0.255, 0.225, 0.20, 0.178, 0.20, 0.205, 0.19, 0.16, 0.05])
SOL_BOTTE = -0.56


def _jambe_vivante(coll, u, i=0):
    M = MEM.get("jambe")
    if M is None:
        return
    regler(coll, "anim_p", 0.5 + 0.5 * math.sin(2 * PI * 3 * u))
    # elle fume : trois fumerolles, et des braises qui montent de la pointe
    fl = [_flamme((0.52, 0.0, -0.24), 0.55, 0.055, 0.3, u, penche=(0.07, 0.0)), _flamme((-0.19, 0.05, 0.80), 0.42, 0.065, 1.9, u, penche=(-0.05, 0.04)), _flamme((0.22, -0.10, -0.20), 0.40, 0.045, 4.1, u)]
    V, Fa, A = joindre(fl)
    remplacer(coll, "br_f_jambe_fumee", V, Fa, bpy.data.materials["br_r_fumee"], A)
    Gr = M["braises"]
    s = (Gr[:, 3] + u) % 1.0
    C = np.stack([0.45 + Gr[:, 0] + 0.05 * np.sin(2 * PI * (s + Gr[:, 3])), Gr[:, 1], -0.30 + 0.75 * s], 1)
    billes(coll, "br_f_jambe_braises", C, 0.013 * np.sin(PI * s) + 1e-4, bpy.data.materials["br_r_braise_botte"], Gr[:, 3], sub=1, doux=False)


def construire_jambe(graine=227):
    t0 = time.time()
    rng = np.random.default_rng(graine)
    coll = E.collection(PRE + "jambe")
    cuir = mat_uni("br_r_cuir_noir", (0.024, 0.019, 0.019), 0.40, 0.0, vernis=0.4, grain=24.0)
    chaud = mat_eclat("br_r_acier_chaud", (0.25, 0.08, 0.03), 0.35, 1.0, (1.0, 0.20, 0.03), 1.1, 1.6, vernis=0.3)
    semelle = mat_uni("br_r_semelle", (0.06, 0.04, 0.03), 0.7, 0.0)
    mat_flamme_coul("br_r_fumee", [(0.0, (1.0, 0.55, 0.25)), (0.3, (0.60, 0.55, 0.55)), (1.0, (0.30, 0.30, 0.34))], force=0.9, base=0.22)
    E.mat_lueur("br_r_braise_botte", (1.0, 0.45, 0.10), 6.0, par_alea=0.5)
    # la tige et le pied : un tuyau qui se coude, aplati sous le pied
    n = 64
    P, r = _adoucir(BOTTE, n), _le_long(BOTTE, BOTTE_R, n)
    V, Fq = tube(P, r, 30)
    V[:, 2] = np.maximum(V[:, 2], SOL_BOTTE)
    E.objet(coll, "br_f_jambe_botte", V, Fq, cuir)
    # la semelle et le talon
    pied = P[:, 0] > -0.12
    Vs, Fs = tube(P[pied], r[pied] * 1.07, 30)
    Vs[:, 2] = np.clip(Vs[:, 2], SOL_BOTTE - 0.055, SOL_BOTTE + 0.004)
    E.objet(coll, "br_f_jambe_semelle", Vs, Fs, semelle, doux=False)
    E.objet(coll, "br_f_jambe_talon", *_sph((-0.10, 0.0, SOL_BOTTE - 0.07), 1.0, 3, (0.15, 0.17, 0.085)), semelle)
    # les renforts d'acier, chauffés à blanc : la coque du bout, le contrefort du talon, deux cercles sur la tige
    bout = P[:, 0] > 0.34
    Vb, Fb = tube(P[bout], r[bout] * 1.045, 30)
    Vb[:, 2] = np.maximum(Vb[:, 2], SOL_BOTTE)
    E.objet(coll, "br_f_jambe_coque", Vb, Fb, chaud)
    E.objet(coll, "br_f_jambe_bout", *_sph(P[-1], 1.0, 3, (0.058, 0.058, 0.058)), chaud)
    E.objet(coll, "br_f_jambe_contrefort", *_sph((-0.150, 0.0, -0.33), 1.0, 3, (0.105, 0.185, 0.17)), chaud)
    parts = []
    for z in (0.60, 0.20):
        k = int(np.argmin(np.abs(P[:, 2] - z) + (P[:, 0] > 0.0) * 9.0))
        parts.append((*_anneau(P[k], (0.03, 0.0, 1.0), r[k] + 0.012, 0.024, 56), {}))
    V, Fa, _ = joindre(parts)
    E.objet(coll, "br_f_jambe_cercles", V, Fa, chaud)
    E.objet(coll, "br_f_jambe_revers", *_anneau(P[0], (0.03, 0.0, 1.0), r[0] + 0.004, 0.030, 56), cuir)
    MEM["jambe"] = {"braises": np.stack([rng.normal(0, 0.07, 18), rng.normal(0, 0.07, 18), np.zeros(18), rng.random(18)], 1)}
    _jambe_vivante(coll, 0.0)
    return _bilan(coll, "jambe", t0)


# ---------- 7. le karaté des hommes-poissons : la goutte d'eau figée ----------
def _karate_vivant(coll, u, i=0):
    M = MEM.get("karate")
    if M is None:
        return
    regler(coll, "anim_p", 0.5 + 0.5 * math.sin(2 * PI * 2 * u))
    # la petite vague qui tourne sans fin dans la goutte : une spirale dont la crête se lève
    s = np.linspace(0, 1, 70)
    a = 2 * PI * (1.6 * s + u)
    ray = 0.30 * (0.25 + 0.75 * s)
    P = np.stack([ray * np.cos(a), ray * np.sin(a), -0.16 + 0.12 * s + 0.07 * np.sin(2 * PI * (2 * s - 2 * u))], 1)
    remplacer(coll, "br_f_karate_vague", *tube(P, 0.010 + 0.030 * np.sin(PI * s) ** 1.5, 8), bpy.data.materials["br_r_vague"])
    # des bulles qui montent dedans, et trois gouttelettes qui tournent dessous sans jamais tomber
    Bu = M["bulles"]
    t = (Bu[:, 2] + u) % 1.0
    z = -0.45 + 0.85 * t
    borne = 0.62 * np.sin(np.clip((0.82 - z) / 1.44, 0, 1) * PI)        # (elles restent dans la goutte)
    C = np.stack([np.minimum(Bu[:, 1], borne * 0.8) * np.cos(Bu[:, 0] + 3 * t), np.minimum(Bu[:, 1], borne * 0.8) * np.sin(Bu[:, 0] + 3 * t), z], 1)
    billes(coll, "br_f_karate_bulles", C, 0.013 * np.sin(PI * t) + 1e-4, bpy.data.materials["br_r_bulle_eau"], Bu[:, 2], sub=1)
    places = []
    for k in range(3):
        b = 2 * PI * (u + k / 3)
        places.append(((0.42 * math.cos(b), 0.42 * math.sin(b), -0.74 + 0.03 * math.sin(2 * b + k)), (0, 0, 1.0), (0.05, 0.05, 0.068), 0.0, 0.0))
    V, Fa, _ = E.semer(E._ico(3), places)
    remplacer(coll, "br_f_karate_gouttelettes", V, Fa, bpy.data.materials["br_r_eau"])


def construire_karate(graine=229):
    t0 = time.time()
    rng = np.random.default_rng(graine)
    coll = E.collection(PRE + "karate")
    eau = mat_verre("br_r_eau", (0.55, 0.86, 1.0), ior=1.33, rugueux=0.02, lueur=(0.30, 0.72, 1.0), force=0.9, bord=0.4)
    mat_pouls("br_r_vague", (0.35, 0.85, 1.0), 1.1, 1.3)
    E.mat_lueur("br_r_bulle_eau", (0.85, 0.97, 1.0), 2.2, par_alea=0.5)
    # la goutte : pointue en haut, ronde en bas
    t = np.linspace(0, PI, 56)
    E.objet(coll, "br_f_karate_goutte", *tour_de(0.74 * np.sin(t) * np.sin(t / 2) ** 1.25, 0.72 * np.cos(t) + 0.10, 80), eau)
    MEM["karate"] = {"bulles": np.stack([rng.random(16) * 2 * PI, 0.05 + 0.30 * rng.random(16), rng.random(16)], 1)}
    _karate_vivant(coll, 0.0)
    return _bilan(coll, "karate", t0)


# ---------- 8. le cyborg : le cœur mécanique ----------
def _coeur(D, bat=0.0):
    """Les points du cœur pour des directions D : deux lobes en haut, une pointe en bas ; bat le gonfle."""
    x, y, z = D[:, 0], D[:, 1], D[:, 2]
    haut, bas = np.maximum(z, 0.0), np.minimum(z, 0.0)
    larg = 1.0 + 0.62 * bas
    px = 0.50 * x * larg * (1 + 0.18 * haut)
    py = 0.40 * y * larg
    pz = 0.46 * z - 0.22 * bas ** 2 - 0.26 * np.exp(-(x / 0.20) ** 2) * haut ** 2 + 0.10 * np.abs(x) * haut
    return np.stack([px, py, pz], 1) * (1.0 + 0.035 * bat)


TUYAUX = [
    ([(0.10, 0.0, 0.34), (0.13, 0.0, 0.62), (0.0, 0.0, 0.82), (-0.22, 0.0, 0.82), (-0.40, 0.0, 0.68)], 0.085, "br_r_cuivre"),
    ([(-0.17, 0.02, 0.36), (-0.21, 0.05, 0.60), (-0.14, 0.22, 0.74)], 0.055, "br_r_acier"),
    ([(0.24, -0.02, 0.28), (0.42, -0.04, 0.42), (0.58, -0.02, 0.36)], 0.050, "br_r_acier"),
    ([(0.0, 0.18, 0.22), (0.05, 0.40, 0.38), (0.0, 0.48, 0.58)], 0.045, "br_r_cuivre"),
]


def _cyborg_vivant(coll, u, i=0):
    M = MEM.get("cyborg")
    if M is None:
        return
    bat = battement(u, 4)
    regler(coll, "anim_p", bat)
    remplacer(coll, "br_f_cyborg_coeur", _coeur(M["D"], bat), M["F"], bpy.data.materials["br_r_cuivre"])
    # la vapeur : de fines gouttes qui sortent de deux tuyaux
    Gr = M["vapeur"]
    s = (Gr[:, 3] + 4 * u) % 1.0
    C = M["sorties"][Gr[:, 4].astype(int)] + np.stack([Gr[:, 0] * s, Gr[:, 1] * s, 0.34 * s ** 0.8], 1)
    billes(coll, "br_f_cyborg_vapeur", C, 0.006 + 0.020 * s * (1 - s) * 2, bpy.data.materials["br_r_vapeur"], Gr[:, 3], sub=1)


def construire_cyborg(graine=233):
    t0 = time.time()
    rng = np.random.default_rng(graine)
    coll = E.collection(PRE + "cyborg")
    cuivre = mat_uni("br_r_cuivre", (0.86, 0.40, 0.20), 0.26, 1.0, grain=18.0)
    acier = _acier()
    mat_pouls("br_r_hublot", (0.25, 0.85, 1.0), 1.0, 3.5)
    cola = mat_uni("br_r_cola", (0.30, 0.10, 0.03), 0.2, 0.0, lueur=(1.0, 0.45, 0.10), force=1.4)
    verre = mat_verre("br_r_verre_clair", (0.92, 0.97, 1.0), lueur=(0.6, 0.85, 1.0), force=0.5)
    E.mat_lueur("br_r_vapeur", (0.90, 0.96, 1.0), 1.3, par_alea=0.4)
    D, Fa = _boule(5)
    # les deux cerclages d'acier et leurs rivets
    a = np.linspace(0, 2 * PI, 72, endpoint=False)
    ceinture = _coeur(np.stack([np.cos(a), np.sin(a), np.full(72, -0.08)], 1) / math.sqrt(1 + 0.08 ** 2)) * 1.045
    meridien = _coeur(np.stack([np.zeros(72), np.cos(a), np.sin(a)], 1)) * 1.045
    for nom, Pc in (("ceinture", ceinture), ("meridien", meridien)):
        E.objet(coll, f"br_f_cyborg_{nom}", *tube(_ferme(Pc), 0.030, 8), acier)
    billes(coll, "br_f_cyborg_rivets", np.concatenate([ceinture[::6], meridien[::6]]) * 1.03, 0.024, acier, sub=2)
    # les tuyaux, leurs brides
    sorties = []
    for k, (pts, ray, mat) in enumerate(TUYAUX):
        P = _adoucir(pts, 26, 3)
        E.objet(coll, f"br_f_cyborg_tuyau_{k}", *tube(P, ray, 14), bpy.data.materials[mat])
        E.objet(coll, f"br_f_cyborg_bride_{k}", *_anneau(P[-1], P[-1] - P[-2], ray * 1.28, 0.022, 28, 8), acier)
        E.objet(coll, f"br_f_cyborg_pied_{k}", *_anneau(P[2], P[3] - P[1], ray * 1.22, 0.020, 28, 8), acier)
        sorties.append(P[-1])
    # le hublot (une lumière bleue qui bat) et le petit réservoir de cola
    c = _coeur(_norme((0.12, -1.0, 0.10))[None, :])[0]
    E.objet(coll, "br_f_cyborg_hublot", *_sph(c + np.array((0.0, 0.03, 0.0)), 1.0, 3, (0.13, 0.05, 0.13)), bpy.data.materials["br_r_hublot"])
    E.objet(coll, "br_f_cyborg_hublot_cercle", *_anneau(c + np.array((0.0, 0.012, 0.0)), (0.12, -1.0, 0.10), 0.135, 0.022, 32, 8), acier)
    for o_nom, rr_, zz_, mat in (("reservoir", [0.0, 0.085, 0.085, 0.0], [-0.28, -0.28, 0.08, 0.08], verre), ("cola", [0.0, 0.068, 0.068, 0.0], [-0.265, -0.265, -0.04, -0.04], cola),
                                 ("bouchon", [0.0, 0.095, 0.095, 0.0], [0.08, 0.08, 0.12, 0.12], acier), ("socle", [0.0, 0.095, 0.095, 0.0], [-0.32, -0.32, -0.28, -0.28], acier)):
        Vt, Ft = tour_de(rr_, zz_, 28)
        E.objet(coll, f"br_f_cyborg_{o_nom}", Vt + np.array((-0.56, -0.06, -0.06)), Ft, mat)
    E.objet(coll, "br_f_cyborg_durite", *tube(_adoucir([(-0.56, -0.06, 0.06), (-0.50, -0.05, 0.22), (-0.36, -0.03, 0.20), (-0.30, -0.02, 0.10)], 20, 3), 0.022, 8), acier)
    MEM["cyborg"] = {"D": D, "F": Fa, "sorties": np.array([sorties[0], sorties[2]]),
                     "vapeur": np.stack([rng.normal(0, 0.10, 22), rng.normal(0, 0.10, 22), np.zeros(22), rng.random(22), rng.integers(0, 2, 22)], 1)}
    _cyborg_vivant(coll, 0.0)
    return _bilan(coll, "cyborg", t0)


# ---------- 9. la Rumble Ball : la boîte d'apothicaire ----------
CHARNIERE = np.array((0.0, 0.53, 0.0))


def _rumble_vivant(coll, u, i=0):
    M = MEM.get("rumble")
    if M is None:
        return
    regler(coll, "anim_p", battement(u, 4))
    # le couvercle, ouvert vers l'arrière : il respire un peu
    ang = -(1.05 + 0.07 * math.sin(2 * PI * u))
    poser = lambda V: CHARNIERE + tourner(V - CHARNIERE, (1.0, 0, 0), ang)
    remplacer(coll, "br_f_rumble_couvercle", poser(M["cV"]), M["cF"], bpy.data.materials["br_r_bronze"])
    remplacer(coll, "br_f_rumble_etoile", poser(M["eV"]), M["eF"], bpy.data.materials["br_r_or"])
    # la capsule choisie flotte au-dessus de la boîte et tourne ; des éclats autour d'elle
    c = np.array((0.0, -0.05, 0.40 + 0.05 * math.sin(2 * PI * u)))
    axe = (math.sin(2 * PI * u) * 0.5, math.cos(2 * PI * u) * 0.5, 1.0)
    V, Fa, _ = E.semer(E._ico(3), [(c, axe, (0.085, 0.085, 0.125), 0.0, 0.0)])
    remplacer(coll, "br_f_rumble_capsule", V, Fa, bpy.data.materials["br_r_ambre_vif"])
    Gr = M["eclats"]
    a = Gr[:, 0] + 2 * PI * u * 2
    C = c[None, :] + np.stack([Gr[:, 1] * np.cos(a), Gr[:, 1] * np.sin(a), Gr[:, 2]], 1)
    billes(coll, "br_f_rumble_eclats", C, 0.010 * (0.5 + 0.5 * np.sin(2 * PI * (3 * u + Gr[:, 3])) ** 2) + 1e-4, bpy.data.materials["br_r_eclat_ambre"], Gr[:, 3], sub=1, doux=False)


def construire_rumble(graine=239):
    t0 = time.time()
    rng = np.random.default_rng(graine)
    coll = E.collection(PRE + "rumble")
    bronze = mat_uni("br_r_bronze", (0.40, 0.24, 0.09), 0.30, 1.0, grain=22.0)
    or_ = _or()
    ambre = mat_uni("br_r_ambre", (1.0, 0.52, 0.06), 0.12, 0.0, vernis=1.0, lueur=(1.0, 0.48, 0.05), force=0.45)
    mat_pouls("br_r_ambre_vif", (1.0, 0.50, 0.08), 1.2, 1.8)
    E.mat_lueur("br_r_eclat_ambre", (1.0, 0.78, 0.35), 5.0, par_alea=0.5)
    velours = mat_uni("br_r_velours", (0.20, 0.03, 0.05), 0.9, 0.0)
    # la boîte ronde (creuse), son fond de velours
    E.objet(coll, "br_f_rumble_boite", *tour_de([0.0, 0.50, 0.53, 0.53, 0.50, 0.455, 0.455], [-0.34, -0.34, -0.30, -0.03, 0.0, 0.0, -0.20], 72), bronze)
    E.objet(coll, "br_f_rumble_velours", *tour_de([0.455, 0.0], [-0.20, -0.20], 72), velours)
    parts = [(*_anneau((0, 0, z), (0, 0, 1.0), 0.535, 0.009, 72, 6), {}) for z in (-0.08, -0.13, -0.26)]
    V, Fa, _ = joindre(parts)
    E.objet(coll, "br_f_rumble_filets", V, Fa, or_)
    # six capsules ambrées dans leur logement (la septième flotte au-dessus)
    places = [((0.27 * math.cos(k * PI / 3 + 0.3), 0.27 * math.sin(k * PI / 3 + 0.3), -0.13), (0.3 * math.cos(k * 1.7), 0.3 * math.sin(k * 1.7), 1.0), (0.075, 0.075, 0.105), 0.0, 0.0) for k in range(6)]
    V, Fa, _ = E.semer(E._ico(3), places)
    E.objet(coll, "br_f_rumble_capsules", V, Fa, ambre)
    # le couvercle (posé fermé ici, ouvert par l'animation), son bouton, son étoile à sept branches
    cV, cF = tour_de([0.0, 0.53, 0.545, 0.545, 0.50, 0.12, 0.10, 0.11, 0.06, 0.0], [0.005, 0.005, 0.03, 0.07, 0.10, 0.12, 0.15, 0.18, 0.20, 0.20], 72)
    a = np.linspace(0, 2 * PI, 15)
    ray = np.where(np.arange(15) % 2 == 0, 0.40, 0.19)
    etoile = np.stack([ray * np.cos(a), ray * np.sin(a), 0.104 + 0.016 * (1 - ray / 0.40) / 0.525], 1)
    eV, eF = tube(etoile, 0.009, 6)
    MEM["rumble"] = {"cV": cV, "cF": cF, "eV": eV, "eF": eF,
                     "eclats": np.stack([rng.random(14) * 2 * PI, 0.14 + 0.10 * rng.random(14), rng.normal(0, 0.09, 14), rng.random(14)], 1)}
    _rumble_vivant(coll, 0.0)
    return _bilan(coll, "rumble", t0)


# ---------- 10. l'électro : le croc de lune ----------
def _croc(n=70):
    """La ligne du croc (un croissant : le gros bout en haut, la pointe en bas) et ses rayons."""
    s = np.linspace(0, 1, n)
    th = 1.15 - 2.40 * s
    P = np.stack([0.62 * np.cos(th) - 0.42, np.zeros(n), 0.62 * np.sin(th)], 1)
    return P, 0.200 * (1 - s) ** 0.75 + 0.004


def _electro_vivant(coll, u, i=0):
    M = MEM.get("electro")
    if M is None:
        return
    regler(coll, "anim_p", battement(u, 6))
    # les arcs bleus : ils courent sur le croc, en sautent parfois, et changent toutes les deux images
    rng = np.random.default_rng(1300 + i // 2)
    P, r = M["P"], M["r"]
    hors = lambda k: P[k] + _norme(rng.normal(0, 1, 3) * (1.0, 1.0, 0.3)) * (r[k] + 0.014)
    parts = []
    for _ in range(5):
        k0 = int(rng.integers(4, len(P) - 26))
        k1 = k0 + int(rng.integers(12, 22))
        parts.append((*tube(_eclair(hors(k0), hors(k1), rng, 4, 0.24), 0.011, 5), {}))
    for _ in range(2):      # ceux qui sautent dans l'air
        k0 = int(rng.integers(8, len(P) - 8))
        a = hors(k0)
        parts.append((*tube(_eclair(a, a + _norme(a - P[k0]) * rng.uniform(0.16, 0.30) + rng.normal(0, 0.05, 3), rng, 3, 0.30), 0.008, 5), {}))
    for _ in range(3):      # la pointe crépite
        parts.append((*tube(_eclair(P[-1], P[-1] + _norme(rng.normal(0, 1, 3) + np.array((0.0, 0.0, -0.8))) * rng.uniform(0.08, 0.17), rng, 2, 0.30), 0.007, 5), {}))
    V, Fa, _ = joindre(parts)
    remplacer(coll, "br_f_electro_arcs", V, Fa, bpy.data.materials["br_r_arc_bleu"], doux=False)
    # des étincelles autour du croc : elles s'allument et s'éteignent
    Et = M["etincelles"]
    k = Et[:, 0].astype(int)
    C = P[k] + np.stack([np.cos(Et[:, 1]), np.sin(Et[:, 1]), np.zeros(len(Et))], 1) * (r[k] + 0.05 + 0.12 * Et[:, 2])[:, None]
    billes(coll, "br_f_electro_etincelles", C, np.where(np.sin(2 * PI * (3 * u + Et[:, 3])) > 0.2, 0.012, 1e-4), bpy.data.materials["br_r_arc_bleu"], sub=1)
    # le cordon : une boucle passée dans l'anneau (on porte le croc au cou), qui se balance un peu
    t = np.linspace(0, 1, 49)[:-1]
    att = M["attache"]
    L = np.stack([att[0] + 0.19 * np.sin(2 * PI * t) + 0.05 * math.sin(2 * PI * u) * (1 - np.cos(2 * PI * t)) / 2,
                  att[1] + 0.035 * np.sin(2 * PI * (2 * t - u)) * np.sin(PI * t),
                  att[2] + 0.23 * (1 - np.cos(2 * PI * t))], 1)
    remplacer(coll, "br_f_electro_cordon", *tube(_ferme(L), 0.015, 8), bpy.data.materials["br_r_cordon"])
    V, Fa, _ = E.semer(E._ico(2), [(L[q], (0, 0, 1.0), (0.034, 0.034, 0.034), 0.0, 0.0) for q in (3, 45)])
    remplacer(coll, "br_f_electro_perles", V, Fa, bpy.data.materials["br_r_or"])


def construire_electro(graine=241):
    t0 = time.time()
    rng = np.random.default_rng(graine)
    coll = E.collection(PRE + "electro")
    m, nt, bsdf = _principled("br_r_ivoire")
    _coul(bsdf, "Base Color", (0.96, 0.93, 0.85))
    E._regler(bsdf, "Roughness", 0.26)
    E._regler(bsdf, "Coat Weight", 0.6)
    E._regler(bsdf, "Subsurface Weight", 0.25)
    E._regler(bsdf, "Subsurface Scale", 0.05)
    _bord(nt, bsdf, (0.25, 0.60, 1.0), 0.6, 2.2, 0.35)
    or_ = _or()
    E.mat_lueur("br_r_arc_bleu", (0.03, 0.18, 1.0), 4.5)
    mat_uni("br_r_cordon", (0.10, 0.20, 0.45), 0.6, 0.0)
    P, r = _croc()
    V, Fq = tube(P, r, 24)
    E.objet(coll, "br_f_electro_croc", V, Fq, m)
    # la coiffe d'or du gros bout, son anneau
    E.objet(coll, "br_f_electro_coiffe", *tube(P[:9] + np.array((0.0, 0.0, 0.0)), r[:9] * 1.10, 24), or_)
    E.objet(coll, "br_f_electro_calotte", *_sph(P[0], 1.0, 3, (r[0] * 1.10,) * 3), or_)
    haut = P[0] + _norme(P[0] - P[3]) * (r[0] * 1.10 + 0.045)
    E.objet(coll, "br_f_electro_anneau", *_anneau(haut, (0.0, 1.0, 0.0), 0.055, 0.014, 24, 8), or_)
    MEM["electro"] = {"P": P, "r": r, "attache": haut + _norme(P[0] - P[3]) * 0.05,
                      "etincelles": np.stack([rng.integers(4, len(P) - 4, 18).astype(np.float64), rng.random(18) * 2 * PI, rng.random(18), rng.random(18)], 1)}
    _electro_vivant(coll, 0.0)
    return _bilan(coll, "electro", t0)


# ---------- 11. le tir d'élite : la fronde du tireur ----------
GRAINES = ((0.20, 1.0, 0.30), (1.0, 0.16, 0.12), (1.0, 0.78, 0.18))    # verte, rouge, dorée
POCHE = np.array((0.0, 0.46, 0.40))                                    # la poche de cuir, tirée vers l'arrière


def _branche(sens, n=24):
    s = np.linspace(0, 1, n)[:, None]
    a, b, c = np.array((0.0, 0.0, -0.06)), np.array((sens * 0.42, 0.0, 0.02)), np.array((sens * 0.36, 0.0, 0.56))
    return (1 - s) ** 2 * a + 2 * s * (1 - s) * b + s ** 2 * c


def _tir_vivant(coll, u, i=0):
    M = MEM.get("tir")
    if M is None:
        return
    regler(coll, "anim_p", battement(u, 4))
    # les deux élastiques tendus jusqu'à la poche : ils vibrent
    parts = []
    for k, sens in enumerate((-1.0, 1.0)):
        s = np.linspace(0, 1, 18)[:, None]
        bout = np.array((sens * 0.36, 0.0, 0.56))
        P = bout + (POCHE + np.array((sens * 0.07, 0.0, 0.0)) - bout) * s + np.array((0.0, 0.0, 1.0)) * (0.012 * np.sin(PI * s) * math.sin(2 * PI * (8 * u + 0.5 * k)))
        parts.append((*tube(P, 0.013, 6), {}))
    V, Fa, _ = joindre(parts)
    remplacer(coll, "br_f_tir_elastiques", V, Fa, bpy.data.materials["br_r_elastique"])
    # les trois graines qui tournent autour du manche (chacune sa couleur)
    for k in range(3):
        a = 2 * PI * (u + k / 3)
        c = (0.50 * math.cos(a), 0.50 * math.sin(a), -0.30 + 0.16 * math.sin(a + 1.3 * k))
        V, Fa, _ = E.semer(E._ico(3), [(c, (math.cos(a), math.sin(a), 0.8), (0.050, 0.050, 0.078), 0.0, 0.0)])
        remplacer(coll, f"br_f_tir_graine_{k}", V, Fa, bpy.data.materials[f"br_r_graine_{k}"])


def construire_tir(graine=251):
    t0 = time.time()
    coll = E.collection(PRE + "tir")
    bois = mat_uni("br_r_bois_fronde", (0.040, 0.030, 0.028), 0.28, 0.0, vernis=0.9, grain=12.0)
    cuir = mat_uni("br_r_cuir_fauve", (0.34, 0.17, 0.07), 0.6, 0.0, grain=26.0)
    or_ = _or()
    mat_uni("br_r_elastique", (0.75, 0.42, 0.12), 0.5, 0.0, lueur=(1.0, 0.6, 0.2), force=0.25)
    for k, c in enumerate(GRAINES):
        mat_pouls(f"br_r_graine_{k}", c, 0.9, 1.4)
    # le manche (une poignée de cuir), la fourche
    s = np.linspace(0, 1, 30)
    E.objet(coll, "br_f_tir_manche", *tube(np.stack([np.zeros(30), np.zeros(30), -0.80 + 0.76 * s], 1), 0.070 + 0.012 * s, 14), bois)
    E.objet(coll, "br_f_tir_poignee", *tube(np.stack([np.zeros(24), np.zeros(24), -0.72 + 0.36 * np.linspace(0, 1, 24)], 1), 0.079 * (1 + 0.06 * np.abs(np.sin(8 * PI * np.linspace(0, 1, 24)))), 14), cuir)
    E.objet(coll, "br_f_tir_culot", *_sph((0.0, 0.0, -0.81), 1.0, 2, (0.082, 0.082, 0.05)), or_)
    parts = [(*tube(_branche(sens), 0.072 - 0.016 * np.linspace(0, 1, 24), 14), {}) for sens in (-1.0, 1.0)]
    V, Fa, _ = joindre(parts)
    E.objet(coll, "br_f_tir_fourche", V, Fa, bois)
    places = [((sens * 0.36, 0.0, 0.565), (0, 0, 1.0), (0.062, 0.062, 0.062), 0.0, 0.0) for sens in (-1.0, 1.0)] + [((0.0, 0.0, -0.045), (0, 0, 1.0), (0.088, 0.088, 0.07), 0.0, 0.0)]
    V, Fa, _ = E.semer(E._ico(3), places)
    E.objet(coll, "br_f_tir_bouts", V, Fa, bois)
    parts = [(*_anneau((sens * 0.37, 0.0, 0.47), (sens * 0.10, 0.0, 1.0), 0.064, 0.012, 24, 6), {}) for sens in (-1.0, 1.0)]
    V, Fa, _ = joindre(parts)
    E.objet(coll, "br_f_tir_bagues", V, Fa, or_)
    # la poche de cuir et la graine verte qu'elle tient
    E.objet(coll, "br_f_tir_poche", *_sph(POCHE + np.array((0.0, 0.025, 0.0)), 1.0, 3, (0.10, 0.03, 0.065)), cuir)
    E.objet(coll, "br_f_tir_graine_prete", *_sph(POCHE + np.array((0.0, -0.035, 0.0)), 1.0, 3, (0.050, 0.050, 0.050)), bpy.data.materials["br_r_graine_0"])
    # la bourse de graines, nouée au manche : trois graines en dépassent
    E.objet(coll, "br_f_tir_bourse", *_sph((0.23, 0.0, -0.56), 1.0, 4, (0.17, 0.16, 0.19)), cuir)
    Vc, Fc = tour_de([0.085, 0.060, 0.095], [-0.40, -0.36, -0.31], 24)
    E.objet(coll, "br_f_tir_col", Vc + np.array((0.23, 0.0, 0.0)), Fc, cuir)
    E.objet(coll, "br_f_tir_lacet", *tube(_adoucir([(0.23, 0.0, -0.36), (0.16, -0.02, -0.30), (0.07, -0.04, -0.28), (0.0, -0.08, -0.30)], 16, 2), 0.012, 6), cuir)
    for k, (dx, dy) in enumerate(((-0.035, -0.02), (0.04, -0.01), (0.0, 0.04))):
        E.objet(coll, f"br_f_tir_reserve_{k}", *_sph((0.23 + dx, dy, -0.315), 1.0, 2, (0.036, 0.036, 0.045)), bpy.data.materials[f"br_r_graine_{k}"])
    MEM["tir"] = {}
    _tir_vivant(coll, 0.0)
    return _bilan(coll, "tir", t0)


# ---------- 12. le Clima-Tact : le sceptre aux trois bulles ----------
BULLES_CLIMA = ((1.0, 0.25, 0.12), (0.25, 0.60, 1.0), (1.0, 0.86, 0.20))    # la chaude, la froide, celle d'orage
CLIMA_AXE = _norme((0.16, 0.0, 1.0))


def _clima_vivant(coll, u, i=0):
    M = MEM.get("clima")
    if M is None:
        return
    regler(coll, "anim_p", battement(u, 4))
    rng = np.random.default_rng(1700 + i // 2)
    centres = []
    for k in range(3):
        a = 2 * PI * (u + k / 3)
        c = CLIMA_AXE * (0.36 - 0.36 * k) + np.array((0.50 * math.cos(a), 0.50 * math.sin(a), 0.05 * math.sin(2 * a + k)))
        centres.append(c)
        remplacer(coll, f"br_f_clima_bulle_{k}", *_sph(c, 0.15, 4), bpy.data.materials[f"br_r_bulle_clima_{k}"])
        remplacer(coll, f"br_f_clima_coeur_{k}", *_sph(c, 0.062, 3), bpy.data.materials[f"br_r_coeur_clima_{k}"])
    # la météo de chaque bulle : des braises au-dessus de la chaude, des flocons sous la froide, un éclair sous celle d'orage
    Gr = M["grains"]
    s = (Gr[:, 3] + 2 * u) % 1.0
    chaud = centres[0][None, :] + np.stack([Gr[:, 0], Gr[:, 1], 0.14 + 0.30 * s], 1)
    billes(coll, "br_f_clima_braises", chaud, 0.011 * np.sin(PI * s) + 1e-4, bpy.data.materials["br_r_coeur_clima_0"], Gr[:, 3], sub=1, doux=False)
    froid = centres[1][None, :] + np.stack([Gr[:, 1] * 1.3, Gr[:, 0] * 1.3, -0.14 - 0.30 * s], 1)
    billes(coll, "br_f_clima_flocons", froid, 0.010 * np.sin(PI * s) + 1e-4, bpy.data.materials["br_r_flocon"], Gr[:, 3], sub=1, doux=False)
    bas = centres[2] + np.array((rng.normal(0, 0.10), rng.normal(0, 0.10), -0.46))
    remplacer(coll, "br_f_clima_eclair", *tube(_eclair(centres[2] + np.array((0.0, 0.0, -0.15)), bas, rng, 4, 0.22), 0.008 if rng.random() < 0.7 else 0.0008, 5), bpy.data.materials["br_r_coeur_clima_2"], doux=False)


def construire_clima(graine=257):
    t0 = time.time()
    rng = np.random.default_rng(graine)
    coll = E.collection(PRE + "clima")
    bleu = mat_uni("br_r_acier_bleu", (0.20, 0.36, 0.72), 0.18, 1.0, vernis=1.0, lueur=(0.2, 0.45, 1.0), force=0.12)
    or_ = _or()
    for k, c in enumerate(BULLES_CLIMA):
        mat_verre(f"br_r_bulle_clima_{k}", tuple(0.55 + 0.45 * x for x in c), ior=1.25, rugueux=0.02, lueur=c, force=1.4, bord=0.45)
        mat_pouls(f"br_r_coeur_clima_{k}", c, 1.3, 2.2)
    E.mat_lueur("br_r_flocon", (0.85, 0.95, 1.0), 2.4, par_alea=0.5)
    # le bâton, en trois morceaux : deux viroles d'or, deux embouts
    s = np.linspace(-0.86, 0.86, 30)
    E.objet(coll, "br_f_clima_baton", *tube(CLIMA_AXE[None, :] * s[:, None], 0.044, 14), bleu)
    parts = [(*tube(CLIMA_AXE[None, :] * np.array((z - 0.045, z + 0.045))[:, None], 0.062, 14), {}) for z in (-0.29, 0.29)]
    V, Fa, _ = joindre(parts)
    E.objet(coll, "br_f_clima_viroles", V, Fa, or_)
    places = [(CLIMA_AXE * z, CLIMA_AXE, (0.066, 0.066, 0.085), 0.0, 0.0) for z in (-0.88, 0.88)]
    V, Fa, _ = E.semer(E._ico(3), places)
    E.objet(coll, "br_f_clima_embouts", V, Fa, or_)
    MEM["clima"] = {"grains": np.stack([rng.normal(0, 0.05, 12), rng.normal(0, 0.05, 12), np.zeros(12), rng.random(12)], 1)}
    _clima_vivant(coll, 0.0)
    return _bilan(coll, "clima", t0)


# ---------- 13. l'Okama Kenpo : les chaussons à pointes de fer ----------
def _chausson(talon, pointe, haut, ouvert=True, n=40, na=28):
    """Un chausson de danse entre son talon et sa pointe ; haut : la direction du dessus du pied. Renvoie le satin et la pointe d'acier."""
    talon, pointe = np.asarray(talon, np.float64), np.asarray(pointe, np.float64)
    axe = _norme(pointe - talon)
    haut = _norme(np.asarray(haut, np.float64) - axe * (np.asarray(haut, np.float64) @ axe))
    cote = np.cross(axe, haut)
    s = np.linspace(0, 1, n)
    larg = np.interp(s, [0.0, 0.03, 0.10, 0.28, 0.55, 0.75, 0.90, 0.975, 1.0], [0.004, 0.055, 0.084, 0.098, 0.095, 0.080, 0.062, 0.052, 0.004])
    ep = larg * (0.95 - 0.20 * s)
    a = np.linspace(0, 2 * PI, na, endpoint=False)
    C = talon[None, :] + (pointe - talon)[None, :] * s[:, None]
    P = C[:, None, :] + larg[:, None, None] * np.cos(a)[None, :, None] * cote[None, None, :] + ep[:, None, None] * np.sin(a)[None, :, None] * haut[None, None, :]
    V, Fq = surface(P, boucle=True, haut_en_bas=False)
    sf = np.repeat(s, na)[Fq].mean(1)
    af = np.sin(np.tile(a, n))[Fq].mean(1)
    garde = ~((sf > 0.10) & (sf < 0.60) & (af > 0.45)) if ouvert else np.ones(len(Fq), bool)
    return (V, Fq[garde & (sf <= 0.86)]), (V * 1.0, Fq[sf > 0.84]), C, haut


def _ruban(P, largeur, vers):
    """Un ruban plat le long des points P ; vers : la direction de sa largeur (une par point, ou une seule)."""
    P = np.asarray(P, np.float64)
    w = np.broadcast_to(np.asarray(vers, np.float64), P.shape)
    w = w / (np.linalg.norm(w, axis=1, keepdims=True) + 1e-9)
    return surface(np.stack([P - w * largeur / 2, P + w * largeur / 2], 1), boucle=False)


def _okama_vivant(coll, u, i=0):
    M = MEM.get("okama")
    if M is None:
        return
    regler(coll, "anim_p", 0.5 + 0.5 * math.sin(2 * PI * 2 * u))
    # les rubans : ils montent des chevilles en spirale et ondulent
    parts = []
    for k, (pied, sens) in enumerate(M["chevilles"]):
        for j in (0, 1):
            s = np.linspace(0, 1, 44)
            a = sens * (2 * PI * (1.15 * s) + PI * j) + 0.6 * k
            ray = 0.10 + 0.22 * s ** 1.3
            P = pied[None, :] + np.stack([ray * np.cos(a), ray * np.sin(a), 0.80 * s + 0.05 * np.sin(2 * PI * (2.0 * s - 2 * u + 0.25 * j + 0.5 * k)) * s], 1)
            vers = np.stack([-np.sin(a) * 0.3, np.cos(a) * 0.3, np.ones(44)], 1)
            parts.append((*_ruban(P, 0.042, vers), {}))
    V, Fa, _ = joindre(parts)
    remplacer(coll, "br_f_okama_rubans", V, Fa, bpy.data.materials["br_r_ruban"])
    Gr = M["etoiles"]
    a = Gr[:, 0] + 2 * PI * u
    C = np.stack([Gr[:, 1] * np.cos(a), Gr[:, 1] * np.sin(a), Gr[:, 2]], 1)
    billes(coll, "br_f_okama_etoiles", C, 0.012 * np.sin(2 * PI * (2 * u + Gr[:, 3])) ** 2 + 1e-4, bpy.data.materials["br_r_etoile_rose"], Gr[:, 3], sub=1, doux=False)


def construire_okama(graine=263):
    t0 = time.time()
    rng = np.random.default_rng(graine)
    coll = E.collection(PRE + "okama")
    satin = mat_uni("br_r_satin", (1.0, 0.42, 0.60), 0.30, 0.0, vernis=0.5, lueur=(1.0, 0.30, 0.52), force=0.14)
    mat_uni("br_r_ruban", (1.0, 0.62, 0.74), 0.34, 0.0, vernis=0.3, lueur=(1.0, 0.45, 0.62), force=0.22)
    acier = mat_eclat("br_r_pointe_acier", (0.80, 0.82, 0.88), 0.14, 1.0, (1.0, 0.55, 0.75), 0.0, 0.15)
    E.mat_lueur("br_r_etoile_rose", (1.0, 0.60, 0.80), 4.0, par_alea=0.5)
    # deux chaussons dressés sur leurs pointes, croisés comme les pieds d'une danseuse
    chevilles = []
    for k, (talon, pointe, haut, sens) in enumerate((((-0.20, 0.06, -0.02), (-0.06, -0.04, -0.78), (0.3, -1.0, 0.1), 1.0), ((0.22, -0.02, 0.10), (0.07, 0.07, -0.76), (-0.2, -1.0, 0.1), -1.0))):
        (Vs, Fs), (Vp, Fp), C, h = _chausson(talon, pointe, haut)
        E.objet(coll, f"br_f_okama_chausson_{k}", Vs, Fs, satin)
        E.objet(coll, f"br_f_okama_pointe_{k}", Vp + (Vp - C[-1]) * 0.03, Fp, acier)
        E.objet(coll, f"br_f_okama_embout_{k}", *_sph(C[-1], 1.0, 2, (0.038, 0.038, 0.038)), acier)
        chevilles.append((C[8] + h * 0.02, sens))
    MEM["okama"] = {"chevilles": chevilles, "etoiles": np.stack([rng.random(16) * 2 * PI, 0.35 + 0.40 * rng.random(16), rng.uniform(-0.6, 0.8, 16), rng.random(16)], 1)}
    _okama_vivant(coll, 0.0)
    return _bilan(coll, "okama", t0)


# ---------- la liste ----------
def _fiche(nom, construire, anim, froide, feu, lampes, cle, cible, recul, **plus):
    return {"coll": PRE + nom, "construire": construire, "anim": anim, "teintes": {"froide": froide, "feu": feu}, "lampes": lampes, "cle": cle, "cible": cible, "recul": recul, **plus}


F.FRUITS.update({
    "observation": _fiche("observation", construire_observation, _observation_vivante, (0.60, 0.80, 1.0), (1.0, 0.78, 0.45), (0.8, 0.6, 0.9), 78.0, (0.0, 0.0, 0.14), 1.0),
    "armement": _fiche("armement", construire_armement, _armement_vivant, (0.55, 0.65, 1.0), (1.0, 0.25, 0.12), (1.0, 0.9, 1.0), 110.0, (0.0, 0.0, -0.06), 1.06),
    "rois": _fiche("rois", construire_rois, _rois_vivant, (0.70, 0.55, 1.0), (1.0, 0.20, 0.10), (1.2, 1.3, 1.2), 175.0, (0.0, 0.0, 0.10), 0.96),
    "rokushiki": _fiche("rokushiki", construire_rokushiki, _rokushiki_vivant, (0.55, 0.80, 1.0), (1.0, 0.75, 0.45), (0.8, 0.7, 0.9), 60.0, (0.0, 0.0, 0.0), 1.0),
    "sabres": _fiche("sabres", construire_sabres, _sabres_vivant, (0.50, 0.72, 1.0), (1.0, 0.70, 0.35), (0.9, 0.7, 0.9), 60.0, (0.0, 0.0, 0.02), 1.06),
    "jambe": _fiche("jambe", construire_jambe, _jambe_vivante, (0.45, 0.60, 1.0), (1.0, 0.42, 0.12), (0.9, 0.8, 0.9), 96.0, (0.10, 0.0, 0.12), 1.08),
    "karate": _fiche("karate", construire_karate, _karate_vivant, (0.40, 0.75, 1.0), (0.55, 0.90, 1.0), (0.8, 0.6, 0.9), 70.0, (0.0, 0.0, 0.04), 1.0),
    "cyborg": _fiche("cyborg", construire_cyborg, _cyborg_vivant, (0.50, 0.75, 1.0), (1.0, 0.55, 0.25), (1.3, 1.3, 1.0), 84.0, (-0.04, 0.0, 0.10), 1.06),
    "rumble": _fiche("rumble", construire_rumble, _rumble_vivant, (0.60, 0.75, 1.0), (1.0, 0.62, 0.22), (0.8, 0.8, 0.9), 64.0, (0.0, 0.0, 0.10), 1.04),
    "electro": _fiche("electro", construire_electro, _electro_vivant, (0.35, 0.70, 1.0), (0.75, 0.90, 1.0), (0.7, 0.5, 0.8), 42.0, (-0.10, 0.0, 0.27), 0.88),
    "tir": _fiche("tir", construire_tir, _tir_vivant, (0.50, 0.80, 0.70), (1.0, 0.70, 0.30), (0.9, 0.8, 0.9), 96.0, (0.0, 0.0, -0.10), 1.06),
    "clima": _fiche("clima", construire_clima, _clima_vivant, (0.40, 0.65, 1.0), (1.0, 0.70, 0.30), (0.8, 0.7, 0.9), 84.0, (0.0, 0.0, 0.0), 1.10),
    "okama": _fiche("okama", construire_okama, _okama_vivant, (0.85, 0.65, 1.0), (1.0, 0.50, 0.65), (0.8, 0.7, 0.9), 74.0, (0.0, 0.0, 0.02), 1.06),
})
