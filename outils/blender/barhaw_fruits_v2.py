# Les fruits du démon de Barhaw, première vague, lot 1 : six fruits INVENTÉS de plus (aucun dessin existant n'est repris).
#   · caoutchouc : un fruit de gomme rouge serré par deux élastiques, dont un bout de peau est tiré comme un chewing-gum ;
#                  sa queue en tire-bouchon, un anneau de paille tressée ; il bat comme un tambour.
#   · tenebres   : un fruit noir qui avale la lumière : des sillons en spirale vers un puits, des langues d'ombre, un anneau
#                  de lumière violette, des débris qui tombent dedans.
#   · seisme     : une pierre claire fendue de part en part ; les fissures continuent dans l'air autour d'elle.
#   · glace      : un cristal de glace taillé, un cœur gelé, une couronne d'aiguilles, des stalactites, du givre qui tombe.
#   · magma      : des plaques de croûte noire sur la lave, un cratère qui bouillonne, des gouttes qui tombent.
#   · lumiere    : une carambole de cristal d'or, un cœur blanc, des arêtes où la lumière file, des photons en orbite.
# Dans Blender :  import barhaw_fruits_v2 as G ; G.F.construire("glace") ; G.F.tour("glace")
import bpy, math, os, time
import numpy as np
import barhaw_fruit_essai as E
import barhaw_fruits_v1 as F

PI = math.pi
tube, joindre, directions, remplacer = F.tube, F.joindre, F.directions, F.remplacer
_temps, _bruit, _bruit_boucle, _melange, _shader = F._temps, F._bruit, F._bruit_boucle, F._melange, F._shader
PRE = F.PREFIXE
VERSION = "lot1-3"
MEM = {}  # ce que chaque fruit garde entre construire() et son animation


# ---------- les outils ----------
def _principled(nom):
    m, nt = E._mat(nom)
    sortie = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    nt.links.new(bsdf.outputs[0], sortie.inputs[0])
    return m, nt, bsdf


def _coul(bsdf, nom, c):
    try:
        bsdf.inputs[nom].default_value = (*c, 1)
    except Exception:
        pass


def _pouls(nt):
    """Le nœud « anim_p » d'une matière : une valeur que l'animation règle à chaque image (un battement, un éclat)."""
    v = nt.nodes.new("ShaderNodeValue")
    v.name = v.label = "anim_p"
    v.outputs[0].default_value = 0.0
    return v.outputs[0]


def regler(coll, noeud, valeur):
    vus = set()
    for o in coll.objects:
        if o.type != "MESH":
            continue
        for m in o.data.materials:
            if m and m.name not in vus and m.node_tree:
                vus.add(m.name)
                n = m.node_tree.nodes.get(noeud)
                if n:
                    n.outputs[0].default_value = valeur


def battement(u, par_tour=4):
    """Deux coups rapprochés puis un temps, par_tour fois par boucle (comme un cœur)."""
    b = (u * par_tour) % 1.0
    return math.exp(-((b - 0.10) / 0.055) ** 2) + 0.7 * math.exp(-((b - 0.30) / 0.07) ** 2)


def secousse(u, instants=(0.10, 0.60), duree=0.06):
    """Un choc qui part d'un coup et retombe, aux instants donnés de la boucle."""
    p = 0.0
    for t0 in instants:
        d = (u - t0) % 1.0
        if d < 0.5:
            p += math.exp(-d / duree)
    return p


def plaques(V0, S, largeur=0.05):
    """Pour chaque point : le joint entre plaques (1 dans le joint), l'angle à sa graine, et sa plaque."""
    cosinus = V0 @ S.T
    ordre = np.argsort(-cosinus, axis=1)[:, :2]
    a1 = np.arccos(np.clip(np.take_along_axis(cosinus, ordre[:, :1], 1)[:, 0], -1, 1))
    a2 = np.arccos(np.clip(np.take_along_axis(cosinus, ordre[:, 1:2], 1)[:, 0], -1, 1))
    return 1 - E.lisse(0.0, largeur, a2 - a1), a1, ordre[:, 0]


def cercle(rayon, n=64, z=0.0, phase=0.0):
    a = np.linspace(0, 2 * PI, n + 1) + phase
    return np.stack([rayon * np.cos(a), rayon * np.sin(a), np.full(n + 1, z)], 1)


def tourner(Pts, axe, angle):
    """Des points tournés autour d'un axe qui passe par le centre."""
    k = np.asarray(axe, np.float64)
    k = k / np.linalg.norm(k)
    Pts = np.asarray(Pts, np.float64)
    c, s = math.cos(angle), math.sin(angle)
    return Pts * c + np.cross(k, Pts) * s + np.outer(Pts @ k, k) * (1 - c)


def pencher(Pts, normale):
    """Des points du plan horizontal couchés dans le plan de normale donnée."""
    n = np.asarray(normale, np.float64)
    n = n / np.linalg.norm(n)
    axe = np.cross((0, 0, 1.0), n)
    if np.linalg.norm(axe) < 1e-6:
        return np.asarray(Pts, np.float64)
    return tourner(Pts, axe, math.acos(float(np.clip(n[2], -1, 1))))


def billes(coll, nom, C, R, mat, alea=None, sub=2, doux=True):
    """Des petites boules (centres C, rayons R) en un seul objet, refait à chaque appel."""
    C = np.asarray(C, np.float64).reshape(-1, 3)
    R = np.broadcast_to(np.asarray(R, np.float64), (len(C),))
    alea = np.zeros(len(C)) if alea is None else np.broadcast_to(np.asarray(alea, np.float64), (len(C),))
    V0, F0 = E._ico(sub)
    places = [(C[k], (0, 0, 1.0), (max(R[k], 1e-4),) * 3, 0.0, alea[k]) for k in range(len(C))]
    V, Fa, A = E.semer((V0, F0), places)
    return remplacer(coll, nom, V, Fa, mat, {"alea": A}, doux=doux)


def cristal(pied, axe, longueur, rayon, cotes=6, pointe=0.72):
    """Un cristal : un prisme à pans, qui finit en pointe."""
    d = np.asarray(axe, np.float64)
    d = d / np.linalg.norm(d)
    s = np.array([0.0, pointe, 1.0])
    C = np.asarray(pied, np.float64)[None, :] + d[None, :] * (longueur * s)[:, None]
    return tube(C, np.array([rayon, rayon * 0.86, rayon * 0.02]), cotes)


def _bilan(coll, nom, t0):
    return {"fruit": nom, "objets": len(coll.objects), "points": int(sum(len(o.data.vertices) for o in coll.objects if o.type == "MESH")), "temps": round(time.time() - t0, 1)}


# ---------- le fruit du Caoutchouc ----------
D_TIRE = np.array((0.62, -0.62, 0.48))
D_TIRE /= np.linalg.norm(D_TIRE)
N_ELASTIQUES = np.array([(0.10, 0.18, 1.0), (1.0, 0.25, 0.18), (-0.30, 1.0, -0.15)])  # les plans des trois élastiques
N_ELASTIQUES /= np.linalg.norm(N_ELASTIQUES, axis=1, keepdims=True)


def _corps_gomme(V0, u):
    """Le corps de gomme au temps u : deux tailles serrées, et le bout de peau qu'on tire (il s'allonge et ondule)."""
    ecart = np.abs(V0 @ N_ELASTIQUES.T)  # à quelle distance de chaque élastique
    serre = np.exp(-(ecart / 0.070) ** 2).max(axis=1)
    gonfle = np.prod(1 - np.exp(-(ecart / 0.30) ** 2), axis=1)  # les joues, entre les élastiques
    r = 0.74 * (1 - 0.15 * serre + 0.13 * gonfle)
    Pts = V0 * r[:, None] * (1.0, 1.0, 0.95)
    e1 = np.cross(D_TIRE, (0, 0, 1.0))
    e1 /= np.linalg.norm(e1)
    e2 = np.cross(D_TIRE, e1)
    d = D_TIRE + 0.11 * math.sin(2 * PI * 2 * u) * e1 + 0.09 * math.cos(2 * PI * 3 * u) * e2
    d /= np.linalg.norm(d)
    w = np.exp(-(np.arccos(np.clip(V0 @ D_TIRE, -1, 1)) / 0.26) ** 2)
    lg = 0.70 + 0.10 * math.sin(2 * PI * 2 * u + 0.6)
    Pts = Pts + d[None, :] * (w ** 1.7 * lg)[:, None]
    axe = Pts @ d
    perp = Pts - np.outer(axe, d)
    cou = np.exp(-((w - 0.50) / 0.20) ** 2) * (w > 0.10)
    return np.outer(axe, d) + perp * (1 - 0.40 * cou)[:, None], serre, w


def mat_gomme():
    m, nt, bsdf = _principled("br_f_gomme")
    tire, serre = E._attr(nt, "tire"), E._attr(nt, "serre")
    rouge = E._mel(nt, _bruit(nt, 2.5, 3.0), (0.50, 0.018, 0.020), (0.76, 0.050, 0.030))
    coul = E._mel(nt, E._borne(nt, E._math(nt, "MULTIPLY", E._math(nt, "POWER", tire, 1.25), 1.2)), rouge, (1.0, 0.58, 0.46))  # (la gomme blanchit là où on la tire)
    coul = E._mel(nt, E._math(nt, "MULTIPLY", serre, 0.55), coul, (0.26, 0.006, 0.012))
    nt.links.new(coul, bsdf.inputs["Base Color"])
    E._regler(bsdf, "Roughness", 0.23)
    E._regler(bsdf, "Coat Weight", 0.9)
    E._regler(bsdf, "Coat Roughness", 0.05)
    E._regler(bsdf, "Subsurface Weight", 0.45)
    E._regler(bsdf, "Subsurface Radius", (1.0, 0.25, 0.12))
    E._regler(bsdf, "Subsurface Scale", 0.09)
    return m


def mat_uni(nom, couleur, rugueux=0.4, metal=0.0, vernis=0.0, lueur=None, force=0.0, grain=0.0):
    m, nt, bsdf = _principled(nom)
    _coul(bsdf, "Base Color", couleur)
    E._regler(bsdf, "Roughness", rugueux)
    E._regler(bsdf, "Metallic", metal)
    E._regler(bsdf, "Coat Weight", vernis)
    if lueur:
        _coul(bsdf, "Emission Color", lueur)
        E._regler(bsdf, "Emission Strength", force)
    if grain:
        b = _bruit(nt, grain, 4.0)
        bosse = nt.nodes.new("ShaderNodeBump")
        bosse.inputs["Strength"].default_value = 0.4
        bosse.inputs["Distance"].default_value = 0.012
        nt.links.new(b, bosse.inputs["Height"])
        nt.links.new(bosse.outputs[0], bsdf.inputs["Normal"])
    return m


def _gomme_vivante(coll, u, i=0):
    if "gomme" not in MEM:
        return
    V0, F0 = MEM["gomme"]
    Pts, serre, w = _corps_gomme(V0, u)
    remplacer(coll, "br_f_caoutchouc_corps", Pts, F0, bpy.data.materials["br_f_gomme"], {"tire": w, "serre": serre})
    # il bat comme un tambour : il s'écrase et se regonfle
    b = battement(u)
    sz = 1 - 0.060 * b
    sxy = 1 / math.sqrt(sz)
    for o in coll.objects:
        if o.type == "MESH":
            o.scale = (sxy, sxy, sz)


def construire_caoutchouc(graine=3):
    t0 = time.time()
    coll = E.collection(PRE + "caoutchouc")
    mat_gomme()
    V0, F0 = E._ico(7)
    MEM["gomme"] = (V0, F0)
    # les deux élastiques, dans leur gorge
    elastique = mat_uni("br_f_elastique", (0.93, 0.68, 0.10), 0.36, vernis=0.5)
    parts = []
    for n_k in N_ELASTIQUES:
        Dk = pencher(cercle(1.0, 120), n_k)
        Pk = _corps_gomme(Dk, 0.0)[0] * 1.030
        Vt, Ft = tube(Pk, 0.036, 10)
        parts.append((Vt, Ft, {}))
    V, Fa, _ = joindre(parts)
    E.objet(coll, "br_f_caoutchouc_elastiques", V, Fa, elastique)
    # la queue en tire-bouchon, et l'anneau de paille tressée à son pied
    haut = float(_corps_gomme(np.array([[0.0, 0.0, 1.0]]), 0.0)[0][0, 2]) + 0.02
    s = np.linspace(0, 1, 70)
    ray = 0.105 * np.sin(PI * s) ** 0.8
    Q = np.stack([ray * np.cos(3.2 * PI * s), ray * np.sin(3.2 * PI * s), haut - 0.04 + 0.56 * s], 1)
    Vt, Ft = tube(Q, 0.050 - 0.026 * s, 10)
    E.objet(coll, "br_f_caoutchouc_queue", Vt, Ft, mat_uni("br_f_gomme_sombre", (0.36, 0.012, 0.016), 0.26, vernis=0.8))
    paille = mat_uni("br_f_paille", (0.80, 0.58, 0.20), 0.72, grain=70.0)
    parts = []
    a = np.linspace(0, 2 * PI, 161)
    for brin in range(3):
        ph = 2 * PI * brin / 3
        rr = 0.215 + 0.030 * np.cos(9 * a + ph)
        zz = haut - 0.065 + 0.030 * np.sin(9 * a + ph)
        Vt, Ft = tube(np.stack([rr * np.cos(a), rr * np.sin(a), zz], 1), 0.024, 7)
        parts.append((Vt, Ft, {}))
    V, Fa, _ = joindre(parts)
    E.objet(coll, "br_f_caoutchouc_paille", V, Fa, paille)
    _gomme_vivante(coll, 0.0)
    for o in coll.objects:
        if o.type == "MESH":
            o.scale = (1, 1, 1)
    return _bilan(coll, "caoutchouc", t0)


# ---------- le fruit des Ténèbres ----------
P_PUITS = np.array((0.30, -0.92, 0.20))
P_PUITS /= np.linalg.norm(P_PUITS)
N_ANNEAU = (0.22, -0.42, 0.88)


def mat_vide():
    m, nt, bsdf = _principled("br_f_vide")
    t = _temps(nt)
    spire, levre, phi = (E._attr(nt, n) for n in ("spire", "levre", "phi"))
    _coul(bsdf, "Base Color", (0.0015, 0.0012, 0.003))
    E._regler(bsdf, "Roughness", 0.20)
    E._regler(bsdf, "Coat Weight", 0.7)
    E._regler(bsdf, "Coat Roughness", 0.04)
    lw = nt.nodes.new("ShaderNodeLayerWeight")
    lw.inputs["Blend"].default_value = 0.20
    bord = E._math(nt, "POWER", lw.outputs["Facing"], 4.0)
    # l'énergie file dans les sillons, vers le puits (trois vagues par boucle)
    flux = E._math(nt, "FRACT", E._math(nt, "ADD", E._math(nt, "MULTIPLY", phi, 6.0), E._math(nt, "MULTIPLY", t, 3.0)))
    trait = E._math(nt, "MULTIPLY", E._math(nt, "POWER", spire, 9.0), E._math(nt, "POWER", flux, 3.0))
    force = E._math(nt, "ADD", E._math(nt, "MULTIPLY", bord, 1.1), E._math(nt, "ADD", E._math(nt, "MULTIPLY", trait, 2.0), E._math(nt, "MULTIPLY", levre, 5.0)))
    nt.links.new(E._mel(nt, levre, (0.40, 0.10, 1.0), (0.95, 0.55, 1.0)), bsdf.inputs["Emission Color"])
    nt.links.new(force, bsdf.inputs["Emission Strength"])
    return m


def mat_ombre():
    """Les langues d'ombre : noires et luisantes, violettes vers la pointe, où elles s'effacent."""
    m, nt = E._mat("br_f_ombre")
    sortie = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    long_ = E._attr(nt, "long")
    _coul(bsdf, "Base Color", (0.002, 0.0015, 0.004))
    E._regler(bsdf, "Roughness", 0.28)
    E._regler(bsdf, "Coat Weight", 0.5)
    _coul(bsdf, "Emission Color", (0.38, 0.08, 1.0))
    nt.links.new(E._math(nt, "MULTIPLY", E._math(nt, "POWER", long_, 2.0), 1.1), bsdf.inputs["Emission Strength"])
    vide = _shader(nt, "ShaderNodeBsdfTransparent")
    plein = E._borne(nt, E._math(nt, "MULTIPLY", E._math(nt, "SUBTRACT", 1.0, E._math(nt, "POWER", long_, 2.2)), 1.3))
    nt.links.new(_melange(nt, plein, vide.outputs[0], bsdf.outputs[0]), sortie.inputs[0])
    return m


def _tenebres_vivantes(coll, u, i=0):
    Pm = MEM.get("tenebres")
    if Pm is None:
        return
    parts = []
    for (dx, dy, dz, lg, ph, sens) in Pm["langues"]:
        D0 = np.array((dx, dy, dz))
        s = np.linspace(0, 1, 24)
        tors = sens * (1.25 * s + 0.40 * np.sin(2 * PI * (u * 2 + ph) + 3 * s))
        base = D0[None, :] * (0.66 + (lg * (1 + 0.18 * math.sin(2 * PI * (u * 3 + ph)))) * s ** 1.1)[:, None]
        c, sn = np.cos(tors), np.sin(tors)
        C = np.stack([base[:, 0] * c - base[:, 1] * sn, base[:, 0] * sn + base[:, 1] * c, base[:, 2] + 0.24 * s ** 2], 1)
        V, Fa = tube(C, 0.085 * (1 - s) ** 1.5 + 0.002, 8)
        parts.append((V, Fa, {"long": np.repeat(s, 8), "alea": ph}))
    V, Fa, at = joindre(parts)
    remplacer(coll, "br_f_tenebres_langues", V, Fa, bpy.data.materials["br_f_ombre"], at)
    # l'anneau reste penché face à nous pendant que le fruit tourne : on le pose à rebours du tour
    retour = -2 * PI * u
    parts = []
    for ray, ep in ((1.10, 0.011), (1.21, 0.0055), (1.02, 0.004)):
        V, Fa = tube(tourner(pencher(cercle(ray, 120), N_ANNEAU), (0, 0, 1.0), retour), ep, 6)
        parts.append((V, Fa, {"alea": ray % 1.0}))
    V, Fa, at = joindre(parts)
    remplacer(coll, "br_f_tenebres_anneau", V, Fa, bpy.data.materials["br_f_halo"], at)
    # les points chauds de l'anneau, et les débris qui tombent en spirale dans le puits
    A = np.asarray(Pm["points"])
    ang = A[:, 0] + 2 * PI * A[:, 2] * u
    C = np.stack([A[:, 1] * np.cos(ang), A[:, 1] * np.sin(ang), np.zeros(len(A))], 1)
    billes(coll, "br_f_tenebres_points", tourner(pencher(C, N_ANNEAU), (0, 0, 1.0), retour), A[:, 3], bpy.data.materials["br_f_halo"], A[:, 4], sub=1)
    B = np.asarray(Pm["debris"])
    g = (B[:, 3] + u * B[:, 4]) % 1.0
    ray = 1.55 - 0.85 * g ** 0.8
    ang = B[:, 0] + 5.5 * g
    C = np.stack([ray * np.cos(ang), ray * np.sin(ang), B[:, 1] * (1 - g)], 1)
    billes(coll, "br_f_tenebres_debris", tourner(pencher(C, N_ANNEAU), (0, 0, 1.0), retour), B[:, 2] * np.sin(PI * g) ** 0.5, bpy.data.materials["br_f_debris"], B[:, 5], sub=1, doux=False)


def construire_tenebres(graine=13):
    t0 = time.time()
    rng = np.random.default_rng(graine)
    coll = E.collection(PRE + "tenebres")
    vide = mat_vide()
    mat_ombre()
    E.mat_lueur("br_f_halo", (0.42, 0.14, 1.0), 1.5, par_alea=0.3)
    E.mat_lueur("br_f_debris", (0.55, 0.28, 1.0), 1.3, par_alea=0.6)
    V0, F0 = E._ico(7)
    phi = np.arccos(np.clip(V0 @ P_PUITS, -1, 1))
    e1 = np.cross(P_PUITS, (0, 0, 1.0))
    e1 /= np.linalg.norm(e1)
    e2 = np.cross(P_PUITS, e1)
    psi = np.arctan2(V0 @ e2, V0 @ e1)
    spire = 0.5 + 0.5 * np.sin(7 * psi + 7.5 * phi)
    puits = np.exp(-(phi / 0.36) ** 2)
    levre = np.exp(-((phi - 0.40) / 0.075) ** 2)
    r = 0.74 * (1 - 0.036 * spire ** 3 * E.lisse(0.2, 0.7, phi) - 0.42 * puits + 0.03 * levre + 0.014 * E.onde(V0 * 2.5, 2.0))
    E.objet(coll, "br_f_tenebres_corps", V0 * r[:, None], F0, vide, {"spire": spire, "levre": levre, "phi": phi / PI})
    # la queue : une épine noire
    s = np.linspace(0, 1, 24)
    Q = np.stack([0.10 * s ** 2, -0.05 * np.sin(2.5 * s), 0.70 + 0.50 * s], 1)
    Vt, Ft = tube(Q, 0.050 * (1 - s) ** 0.8 + 0.004, 8)
    E.objet(coll, "br_f_tenebres_epine", Vt, Ft, mat_uni("br_f_noir", (0.002, 0.002, 0.004), 0.22, vernis=0.6, lueur=(0.4, 0.1, 1.0), force=0.25))
    langues = []
    for k in range(12):
        for _ in range(40):
            d = rng.normal(0, 1, 3)
            d /= np.linalg.norm(d)
            if d @ P_PUITS < 0.55 and abs(d[2]) < 0.85:
                break
        langues.append((float(d[0]), float(d[1]), float(d[2]), 0.26 + 0.30 * float(rng.random()), float(rng.random()), 1.0 if k % 3 else -1.0))
    points = [(float(rng.random() * 6.283), 1.10 if k % 3 else 1.21, float(1 + k % 2), 0.014 + 0.018 * float(rng.random()), float(rng.random())) for k in range(26)]
    debris = [(float(rng.random() * 6.283), float(rng.normal(0, 0.10)), 0.012 + 0.022 * float(rng.random()), float(rng.random()), float(1 + (k % 4 == 0)), float(rng.random())) for k in range(40)]
    MEM["tenebres"] = {"langues": langues, "points": points, "debris": debris}
    _tenebres_vivantes(coll, 0.0)
    return _bilan(coll, "tenebres", t0)


# ---------- le fruit du Séisme ----------
def mat_pierre_fendue():
    m, nt, bsdf = _principled("br_f_pierre_fendue")
    p = _pouls(nt)
    sillon, alea = E._attr(nt, "sillon"), E._attr(nt, "alea")
    gros = _bruit(nt, 3.5, 6.0)
    fin = _bruit(nt, 48.0, 4.0)
    teinte = E._rampe(nt, [(0.0, (0.15, 0.15, 0.16)), (0.5, (0.27, 0.27, 0.28)), (1.0, (0.42, 0.41, 0.40))])
    nt.links.new(E._math(nt, "ADD", E._math(nt, "MULTIPLY", gros, 0.6), E._math(nt, "MULTIPLY", alea, 0.45)), teinte.inputs[0])
    nt.links.new(E._mel(nt, sillon, teinte.outputs[0], (0.03, 0.05, 0.07)), bsdf.inputs["Base Color"])
    nt.links.new(E._math(nt, "ADD", 0.52, E._math(nt, "MULTIPLY", fin, 0.2)), bsdf.inputs["Roughness"])
    trait = E._math(nt, "POWER", sillon, 1.6)
    _coul(bsdf, "Emission Color", (0.12, 0.58, 1.0))
    nt.links.new(E._math(nt, "MULTIPLY", trait, E._math(nt, "ADD", 2.2, E._math(nt, "MULTIPLY", p, 6.0))), bsdf.inputs["Emission Strength"])
    bosse = nt.nodes.new("ShaderNodeBump")
    bosse.inputs["Strength"].default_value = 0.45
    bosse.inputs["Distance"].default_value = 0.02
    nt.links.new(E._math(nt, "ADD", E._math(nt, "MULTIPLY", gros, 0.6), E._math(nt, "MULTIPLY", fin, 0.4)), bosse.inputs["Height"])
    nt.links.new(bosse.outputs[0], bsdf.inputs["Normal"])
    return m


def mat_fissure():
    """Les fissures dans l'air : un trait de lumière froide, qui claque avec la secousse et s'éteint vers le bout."""
    m, nt = E._mat("br_f_fissure")
    sortie = nt.nodes.new("ShaderNodeOutputMaterial")
    e = nt.nodes.new("ShaderNodeEmission")
    p = _pouls(nt)
    long_ = E._attr(nt, "long")
    e.inputs[0].default_value = (0.08, 0.50, 1.0, 1)
    force = E._math(nt, "ADD", 1.3, E._math(nt, "MULTIPLY", p, 3.2))
    nt.links.new(E._math(nt, "MULTIPLY", force, E._math(nt, "SUBTRACT", 1.0, E._math(nt, "MULTIPLY", long_, 0.7))), e.inputs[1])
    nt.links.new(e.outputs[0], sortie.inputs[0])
    return m


def mat_vitre():
    """Les éclats d'air entre les fissures : presque rien, un reflet."""
    m, nt = E._mat("br_f_vitre")
    sortie = nt.nodes.new("ShaderNodeOutputMaterial")
    vide = _shader(nt, "ShaderNodeBsdfTransparent")
    try:
        reflet = _shader(nt, "ShaderNodeBsdfGlossy")
    except Exception:
        reflet = _shader(nt, "ShaderNodeBsdfAnisotropic")
    reflet.inputs[0].default_value = (0.75, 0.92, 1.0, 1)
    reflet.inputs["Roughness"].default_value = 0.06
    e = nt.nodes.new("ShaderNodeEmission")
    e.inputs[0].default_value = (0.45, 0.80, 1.0, 1)
    nt.links.new(E._math(nt, "ADD", 0.05, E._math(nt, "MULTIPLY", _pouls(nt), 0.9)), e.inputs[1])
    a = nt.nodes.new("ShaderNodeAddShader")
    nt.links.new(reflet.outputs[0], a.inputs[0])
    nt.links.new(e.outputs[0], a.inputs[1])
    nt.links.new(_melange(nt, 0.20, vide.outputs[0], a.outputs[0]), sortie.inputs[0])
    return m


def _toile_brisee(rng, centre, rayon, n_rayons=8, portee=0.46):
    """L'air qui se brise comme une vitre autour d'un point d'impact : des fêlures en étoile, presque droites,
    un anneau serré près de l'impact, un autre plus large et troué, quelques éclats de vitre entre les deux.
    Rend des lignes (points, avancée de 0 au centre à 1 au bout, grosseur) et des éclats (trois points, avancée)."""
    c = np.asarray(centre, np.float64)
    c = c / np.linalg.norm(c)
    t1 = np.cross(c, (0.0, 0.0, 1.0) if abs(c[2]) < 0.9 else (1.0, 0.0, 0.0))
    t1 /= np.linalg.norm(t1)
    t2 = np.cross(c, t1)

    def place(xy, creux=0.0):
        xy = np.asarray(xy, np.float64).reshape(-1, 2)
        d = c[None, :] + xy[:, :1] * t1[None, :] + xy[:, 1:2] * t2[None, :]
        d /= np.linalg.norm(d, axis=1, keepdims=True)
        return d * (rayon + creux)

    lignes, vitres, rayons = [], [], []
    N = 6
    caps = (np.arange(n_rayons) + rng.uniform(-0.24, 0.24, n_rayons)) * 2 * PI / n_rayons + rng.uniform(0, 2 * PI)
    for cap0 in caps:
        lon = portee * (0.58 + 0.42 * rng.random())
        d_ = np.linspace(0, lon, N + 1)
        ecart = np.cumsum(rng.normal(0, 0.013, N + 1))
        ecart[0] = 0.0
        pts = np.stack([d_ * math.cos(cap0) - ecart * math.sin(cap0), d_ * math.sin(cap0) + ecart * math.cos(cap0)], 1)
        av = d_ / portee
        rayons.append((pts, av))
        lignes.append((place(pts), av, 1.0))
        if rng.random() < 0.45:  # une fêlure qui part de côté
            k0 = int(rng.integers(2, N - 1))
            capb = cap0 + (0.62 if rng.random() < 0.5 else -0.62)
            lb = 0.09 + 0.08 * rng.random()
            u1 = np.array((math.cos(capb), math.sin(capb)))
            u2 = np.array((math.cos(capb + 0.3), math.sin(capb + 0.3)))
            br = np.array([pts[k0], pts[k0] + 0.55 * lb * u1 + rng.normal(0, 0.006, 2), pts[k0] + lb * u2])
            lignes.append((place(br), av[k0] + np.array((0.0, 0.12, 0.25)), 0.6))
    for (k, proba, eclat) in ((2, 1.0, 0.45), (4, 0.60, 0.28)):
        for i_ in range(n_rayons):
            A, avA = rayons[i_]
            B, avB = rayons[(i_ + 1) % n_rayons]
            if rng.random() >= proba:
                continue
            av_k = float(max(avA[k], avB[k]))
            milieu = (A[k] + B[k]) / 2 * (0.90 + 0.06 * rng.random())
            lignes.append((place([A[k], milieu, B[k]]), np.full(3, av_k), 0.6))
            if rng.random() < eclat:
                if k == 2:
                    vitres.append((place([(0.0, 0.0), A[k], B[k]], creux=0.004), av_k))
                else:
                    vitres.append((place([A[2], A[k], B[k]], creux=0.004), av_k))
                    vitres.append((place([A[2], B[k], B[2]], creux=0.004), av_k))
    return lignes, vitres


def _seisme_vivant(coll, u, i=0):
    Pm = MEM.get("seisme")
    if Pm is None:
        return
    p = secousse(u)
    regler(coll, "anim_p", min(1.0, p))
    rng = np.random.default_rng(900 + i)
    # les fissures avancent d'un coup à chaque secousse, puis se referment doucement
    ouvert = 0.50 + 0.50 * min(1.0, sum(math.exp(-((u - t0) % 1.0) / 0.20) for t0 in (0.10, 0.60)))
    parts, Vv, Fv = [], [], []
    for (Pl, av, gros) in Pm["lignes"]:
        garde = av <= ouvert
        if garde.sum() < 2:
            continue
        P2 = Pl[garde]
        s_ = av[garde] / max(ouvert, 1e-6)
        V, Fa = tube(P2, gros * (0.0105 * (1 - 0.85 * s_) + 0.0014) * (1 + 0.5 * min(1.0, p)), 5)
        parts.append((V, Fa, {"long": np.repeat(s_, 5)}))
    if parts:
        V, Fa, A = joindre(parts)
        remplacer(coll, "br_f_seisme_fissures", V, Fa, bpy.data.materials["br_f_fissure"], A, doux=False)
    for (T, av) in Pm["vitres"]:
        if av <= ouvert:
            Fv.append([len(Vv), len(Vv) + 1, len(Vv) + 2])
            Vv += [T[0], T[1], T[2]]
    if Vv:
        remplacer(coll, "br_f_seisme_vitres", np.array(Vv), np.array(Fv, np.int64), bpy.data.materials["br_f_vitre"], None, doux=False)
    # la pierre tremble
    d = rng.normal(0, 0.022 * p, 3)
    for o in coll.objects:
        if o.type == "MESH":
            o.location = (float(d[0]), float(d[1]), float(d[2]))


def construire_seisme(graine=21):
    t0 = time.time()
    rng = np.random.default_rng(graine)
    coll = E.collection(PRE + "seisme")
    pierre = mat_pierre_fendue()
    mat_fissure()
    mat_vitre()
    K = 30
    S = directions(K, graine, flou=0.6)
    V0, F0 = E._ico(7)
    sillon, a1, idx = plaques(V0, S, 0.055)
    saut = rng.uniform(-0.02, 0.055, K)[idx]
    # la grande faille : les deux moitiés ont glissé l'une contre l'autre
    n0 = np.array((0.52, 0.28, 0.80))
    n0 /= np.linalg.norm(n0)
    g0 = np.cross(n0, (0.3, -0.9, 0.1))
    g0 /= np.linalg.norm(g0)
    cote = V0 @ n0
    faille = np.exp(-(cote / 0.035) ** 2)
    sillon = np.maximum(sillon, faille)
    r = 0.72 * (1 + saut * (1 - sillon) - 0.055 * sillon + 0.012 * E.onde(V0 * 3.0, 4.0))
    Pts = V0 * r[:, None] + np.sign(cote)[:, None] * g0[None, :] * 0.040 * (1 - faille)[:, None]
    E.objet(coll, "br_f_seisme_corps", Pts, F0, pierre, {"sillon": sillon, "alea": rng.random(K)[idx]})
    # la queue : un moignon de pierre
    s = np.linspace(0, 1, 8)
    Q = np.stack([0.03 * s, 0.02 * s, 0.70 + 0.22 * s], 1)
    Vt, Ft = tube(Q, 0.075 - 0.02 * s, 7)
    E.objet(coll, "br_f_seisme_queue", Vt, Ft, mat_uni("br_f_pierre_claire", (0.30, 0.30, 0.31), 0.6, grain=40.0), doux=False)
    # les fissures dans l'air : l'air se brise comme une vitre, autour de cinq points d'impact
    centres = np.array([(0.85, -0.45, 0.30), (-0.80, -0.35, -0.15), (-0.25, 0.60, 0.75), (0.35, 0.75, -0.50), (0.10, -0.80, -0.60)])
    lignes, vitres = [], []
    for k, c in enumerate(centres):
        L, Vi = _toile_brisee(rng, c, 1.12 + 0.16 * rng.random(), n_rayons=7 + k % 3, portee=0.40 + 0.14 * rng.random())
        lignes += L
        vitres += Vi
    MEM["seisme"] = {"lignes": lignes, "vitres": vitres}
    _seisme_vivant(coll, 0.3)
    for o in coll.objects:
        if o.type == "MESH":
            o.location = (0, 0, 0)
    return _bilan(coll, "seisme", t0)


# ---------- le fruit de la Glace ----------
def mat_glace():
    m, nt, bsdf = _principled("br_f_glace")
    _coul(bsdf, "Base Color", (0.74, 0.90, 1.0))
    E._regler(bsdf, "Transmission Weight", 1.0)
    E._regler(bsdf, "IOR", 1.31)
    givre = E._borne(nt, E._math(nt, "MULTIPLY", E._math(nt, "SUBTRACT", _bruit(nt, 5.0, 6.0), 0.48), 5.0))
    nt.links.new(E._math(nt, "ADD", 0.03, E._math(nt, "MULTIPLY", givre, 0.34)), bsdf.inputs["Roughness"])
    # le bord des facettes accroche un bleu froid (la glace se lit même dans le noir)
    lw = nt.nodes.new("ShaderNodeLayerWeight")
    lw.inputs["Blend"].default_value = 0.35
    _coul(bsdf, "Emission Color", (0.30, 0.68, 1.0))
    nt.links.new(E._math(nt, "ADD", E._math(nt, "MULTIPLY", E._math(nt, "POWER", lw.outputs["Facing"], 2.0), 0.9), E._math(nt, "MULTIPLY", givre, 0.10)), bsdf.inputs["Emission Strength"])
    return m


def mat_coeur_gele():
    m, nt = E._mat("br_f_coeur_gele")
    sortie = nt.nodes.new("ShaderNodeOutputMaterial")
    e = nt.nodes.new("ShaderNodeEmission")
    e.inputs[0].default_value = (0.08, 0.42, 1.0, 1)
    nt.links.new(E._math(nt, "ADD", 0.55, E._math(nt, "MULTIPLY", _pouls(nt), 0.75)), e.inputs[1])
    nt.links.new(e.outputs[0], sortie.inputs[0])
    return m


def _glace_vivante(coll, u, i=0):
    Pm = MEM.get("glace")
    if Pm is None:
        return
    regler(coll, "anim_p", 0.5 + 0.5 * math.sin(2 * PI * 2 * u))
    G = np.asarray(Pm["givre"])
    g = (G[:, 3] + u * G[:, 4]) % 1.0
    ang = G[:, 0] + 0.7 * np.sin(2 * PI * (g + G[:, 5]))
    C = np.stack([G[:, 1] * np.cos(ang), G[:, 1] * np.sin(ang), 1.55 - 3.0 * g], 1)
    taille = G[:, 2] * (0.35 + 0.65 * np.abs(np.sin(2 * PI * (3 * u + G[:, 5])))) * np.sin(PI * g) ** 0.4
    billes(coll, "br_f_glace_givre", C, taille, bpy.data.materials["br_f_givre"], G[:, 5], sub=1, doux=False)


def construire_glace(graine=31):
    t0 = time.time()
    rng = np.random.default_rng(graine)
    coll = E.collection(PRE + "glace")
    glace = mat_glace()
    E.mat_lueur("br_f_givre", (0.80, 0.95, 1.0), 6.0, par_alea=0.5)
    # le corps : une poire de cristal, taillée à facettes
    V0, F0 = E._ico(3)
    D = V0 + rng.normal(0, 0.035, V0.shape)
    D /= np.linalg.norm(D, axis=1, keepdims=True)
    r = 0.66 * (1 - 0.24 * D[:, 2]) * (1 + 0.07 * rng.random(len(D)))
    corps = D * r[:, None] * (1.0, 1.0, 1.16)
    E.objet(coll, "br_f_glace_corps", corps, F0, glace, doux=False)
    # le cœur gelé : une petite étoile de cristaux bleus, prise dans la glace
    parts = []
    for k in range(7):
        if k < 2:
            d = (0.0, 0.0, 1.0 if k == 0 else -1.0)
        else:
            d = (math.cos(2 * PI * k / 5 + 0.3), math.sin(2 * PI * k / 5 + 0.3), 0.28 * (-1) ** k)
        parts.append((*cristal((0.0, 0.0, -0.04), d, 0.30 if k < 2 else 0.19, 0.042, 6, pointe=0.35), {}))
    Vc, Fc, _ = joindre(parts)
    E.objet(coll, "br_f_glace_coeur", Vc, Fc, mat_coeur_gele(), doux=False)
    # la couronne d'aiguilles, les stalactites, le givre à la surface
    parts = []
    for k in range(11):
        az = 2 * PI * k / 11 + 0.5 * rng.random()
        incl = 0.10 + 0.62 * rng.random() if k else 0.0
        axe = (math.sin(incl) * math.cos(az), math.sin(incl) * math.sin(az), math.cos(incl))
        pied = (0.16 * math.sin(incl) * math.cos(az), 0.16 * math.sin(incl) * math.sin(az), 0.50)
        lg = (0.78 if k == 0 else 0.26 + 0.42 * rng.random())
        parts.append((*cristal(pied, axe, lg, 0.050 + 0.045 * rng.random() + (0.02 if k == 0 else 0)), {}))
    for k in range(7):
        az = 2 * PI * k / 7 + 0.6 * rng.random()
        zz = -0.30 - 0.36 * rng.random()
        rr = 0.66 * (1 - 0.24 * zz) * math.sqrt(max(0.05, 1 - zz * zz)) * 0.98
        parts.append((*cristal((rr * math.cos(az), rr * math.sin(az), zz * 1.16 + 0.03), (0.04 * math.cos(az), 0.04 * math.sin(az), -1.0), 0.20 + 0.34 * rng.random(), 0.035 + 0.035 * rng.random(), pointe=0.25), {}))
    for k in range(34):
        d = rng.normal(0, 1, 3)
        d /= np.linalg.norm(d)
        pied = d * 0.66 * (1 - 0.24 * d[2]) * np.array((1.0, 1.0, 1.16)) * 0.97
        parts.append((*cristal(pied, d + rng.normal(0, 0.25, 3), 0.05 + 0.10 * rng.random(), 0.012 + 0.014 * rng.random(), 5), {}))
    V, Fa, _ = joindre(parts)
    E.objet(coll, "br_f_glace_aiguilles", V, Fa, glace, doux=False)
    givre = [(float(rng.random() * 6.283), 0.25 + 1.15 * float(rng.random()), 0.008 + 0.014 * float(rng.random()), float(rng.random()), float(1 + (k % 5 == 0)), float(rng.random())) for k in range(80)]
    MEM["glace"] = {"givre": givre}
    _glace_vivante(coll, 0.0)
    return _bilan(coll, "glace", t0)


# ---------- le fruit du Magma ----------
def mat_magma():
    m, nt, bsdf = _principled("br_f_magma")
    t = _temps(nt)
    lave, alea = E._attr(nt, "lave"), E._attr(nt, "alea")
    grain = _bruit(nt, 26.0, 5.0)
    croute = E._mel(nt, E._math(nt, "ADD", E._math(nt, "MULTIPLY", grain, 0.7), E._math(nt, "MULTIPLY", alea, 0.3)), (0.010, 0.008, 0.007), (0.050, 0.034, 0.026))
    nt.links.new(E._mel(nt, lave, croute, (0.10, 0.008, 0.0)), bsdf.inputs["Base Color"])
    nt.links.new(E._math(nt, "SUBTRACT", 0.88, E._math(nt, "MULTIPLY", lave, 0.5)), bsdf.inputs["Roughness"])
    coule = _bruit_boucle(nt, 3.4, 5.0, t, 2.0)
    chaud = E._math(nt, "POWER", E._borne(nt, E._math(nt, "MULTIPLY", E._math(nt, "SUBTRACT", coule, 0.30), 2.4)), 1.8)
    coul = E._rampe(nt, [(0.0, (0.80, 0.035, 0.0)), (0.45, (1.0, 0.22, 0.008)), (0.8, (1.0, 0.55, 0.06)), (1.0, (1.0, 0.86, 0.45))])
    nt.links.new(chaud, coul.inputs[0])
    nt.links.new(coul.outputs[0], bsdf.inputs["Emission Color"])
    nt.links.new(E._math(nt, "MULTIPLY", E._math(nt, "POWER", lave, 1.25), E._math(nt, "ADD", 1.3, E._math(nt, "MULTIPLY", chaud, 7.5))), bsdf.inputs["Emission Strength"])
    bosse = nt.nodes.new("ShaderNodeBump")
    bosse.inputs["Strength"].default_value = 0.6
    bosse.inputs["Distance"].default_value = 0.03
    nt.links.new(grain, bosse.inputs["Height"])
    nt.links.new(bosse.outputs[0], bsdf.inputs["Normal"])
    return m


def _magma_vivant(coll, u, i=0):
    Pm = MEM.get("magma")
    if Pm is None:
        return
    parts, C, R = [], [], []
    for (x, y, z, ph, lmax) in Pm["gouttes"]:
        g = (ph + u) % 1.0
        pend = min(1.0, g / 0.70)
        lg = (0.05 + lmax * pend ** 1.7) if g < 0.70 else (0.05 + lmax) * max(0.0, 1 - (g - 0.70) / 0.10)
        s = np.linspace(0, 1, 10)
        fil = np.stack([np.full(10, x) * (1 + 0.03 * s), np.full(10, y) * (1 + 0.03 * s), z - lg * s], 1)
        V, Fa = tube(fil, 0.046 * (1 - 0.70 * s) + 0.005, 8)
        parts.append((V, Fa, {"alea": ph}))
        if g < 0.70:
            C.append((x * 1.03, y * 1.03, z - lg - 0.02))
            R.append(0.034 + 0.040 * pend)
        else:
            chute = (g - 0.70) / 0.30
            C.append((x * 1.03, y * 1.03, z - (0.05 + lmax) - 0.02 - 1.25 * chute ** 2))
            R.append(0.074 * (1 - chute ** 3))
    if parts:
        V, Fa, at = joindre(parts)
        remplacer(coll, "br_f_magma_fils", V, Fa, bpy.data.materials["br_f_goutte"], at)
        billes(coll, "br_f_magma_gouttes", C, R, bpy.data.materials["br_f_goutte"], 0.5)
    # le cratère bouillonne
    B = np.asarray(Pm["bulles"])
    g = (B[:, 3] + 2 * u) % 1.0
    billes(coll, "br_f_magma_bulles", B[:, :3], B[:, 4] * np.sin(PI * np.clip(g / 0.85, 0, 1)) ** 0.6 * (g < 0.85), bpy.data.materials["br_f_bulle"], B[:, 3])
    Bz = np.asarray(Pm["braises"])
    g = (Bz[:, 3] + u * Bz[:, 4]) % 1.0
    ang = Bz[:, 0] + 1.6 * g
    C = np.stack([Bz[:, 1] * (0.3 + g) * np.cos(ang), Bz[:, 1] * (0.3 + g) * np.sin(ang), 0.55 + 1.3 * g], 1)
    billes(coll, "br_f_magma_braises", C, Bz[:, 2] * np.sin(PI * g) ** 0.6, bpy.data.materials["br_f_braise_magma"], Bz[:, 5], sub=1, doux=False)


def construire_magma(graine=41):
    t0 = time.time()
    rng = np.random.default_rng(graine)
    coll = E.collection(PRE + "magma")
    magma = mat_magma()
    E.mat_lueur("br_f_goutte", (1.0, 0.15, 0.008), 1.7)
    E.mat_lueur("br_f_bulle", (1.0, 0.24, 0.02), 2.2, par_alea=0.3)
    E.mat_lueur("br_f_braise_magma", (1.0, 0.24, 0.02), 3.4, par_alea=0.6)
    K = 36
    S = directions(K, graine, flou=1.5)
    V0, F0 = E._ico(7)
    sillon, a1, idx = plaques(V0, S, 0.085)
    sillon = np.clip(sillon * (0.75 + 0.9 * (0.5 + 0.5 * E.onde(V0 * 3.1, 7.0))), 0, 1)  # (des coulées inégales)
    crat = np.exp(-(np.arccos(np.clip(V0[:, 2], -1, 1)) / 0.56) ** 2)
    lave = np.maximum(sillon ** 1.3, E.lisse(0.35, 0.62, crat))
    leve = (0.5 + 0.5 * rng.random(K))[idx]
    r = 0.76 * (1 + 0.115 * leve * (1 - lave) - 0.30 * crat + 0.060 * E.onde(V0 * 1.7, 5.0) + 0.018 * E.onde(V0 * 6.0, 2.0))
    Pts = V0 * r[:, None] * (1.0, 1.0, 0.95)
    E.objet(coll, "br_f_magma_corps", Pts, F0, magma, {"lave": lave, "alea": rng.random(K)[idx]})
    # une corne de basalte au bord du cratère
    s = np.linspace(0, 1, 20)
    Q = np.stack([0.30 + 0.10 * s ** 1.5, 0.05 * np.sin(3 * s), 0.52 + 0.50 * s], 1)
    Vt, Ft = tube(Q, 0.070 * (1 - s) ** 0.9 + 0.006, 7)
    E.objet(coll, "br_f_magma_corne", Vt, Ft, mat_uni("br_f_basalte", (0.022, 0.018, 0.016), 0.8, grain=30.0), doux=False)
    # d'où tombent les gouttes : six points de lave, sous l'équateur
    cand = np.flatnonzero((lave > 0.85) & (V0[:, 2] < -0.18) & (V0[:, 2] > -0.72))
    gouttes, pris = [], []
    for j in rng.permutation(cand):
        az = math.atan2(V0[j, 1], V0[j, 0])
        if all(abs(math.atan2(math.sin(az - a), math.cos(az - a))) > 0.75 for a in pris):
            pris.append(az)
            gouttes.append((float(Pts[j, 0]), float(Pts[j, 1]), float(Pts[j, 2]) + 0.02, float(rng.random()), 0.30 + 0.30 * float(rng.random())))
        if len(gouttes) >= 6:
            break
    fond = float(Pts[np.argmax(V0[:, 2]), 2])
    bulles = [(0.20 * float(rng.normal()), 0.20 * float(rng.normal()), fond + 0.03, float(rng.random()), 0.045 + 0.05 * float(rng.random())) for _ in range(7)]
    braises = [(float(rng.random() * 6.283), 0.35 + 0.5 * float(rng.random()), 0.009 + 0.014 * float(rng.random()), float(rng.random()), float(1 + (k % 3 == 0)), float(rng.random())) for k in range(30)]
    MEM["magma"] = {"gouttes": gouttes, "bulles": bulles, "braises": braises}
    _magma_vivant(coll, 0.0)
    return _bilan(coll, "magma", t0)


# ---------- le fruit de la Lumière ----------
def _etoile(az):
    return 0.20 + 0.46 * np.abs(np.cos(2.5 * az)) ** 0.95


def _carambole(az, v, gonfle=1.0):
    """Un point de la carambole : az autour, v de 0 (en haut) à pi (en bas) ; elle vrille un peu."""
    z = np.cos(v)
    az2 = az + 0.30 * z
    f = np.sin(v) ** 0.62
    return np.stack([_etoile(az) * f * np.cos(az2) * gonfle, _etoile(az) * f * np.sin(az2) * gonfle, 0.88 * z], -1)


def mat_cristal_or():
    m, nt, bsdf = _principled("br_f_cristal_or")
    _coul(bsdf, "Base Color", (1.0, 0.76, 0.20))
    E._regler(bsdf, "Transmission Weight", 1.0)
    E._regler(bsdf, "IOR", 1.50)
    E._regler(bsdf, "Roughness", 0.045)
    lw = nt.nodes.new("ShaderNodeLayerWeight")
    lw.inputs["Blend"].default_value = 0.30
    _coul(bsdf, "Emission Color", (1.0, 0.70, 0.16))
    nt.links.new(E._math(nt, "ADD", 0.25, E._math(nt, "MULTIPLY", E._math(nt, "POWER", lw.outputs["Facing"], 2.0), 1.4)), bsdf.inputs["Emission Strength"])
    return m


def mat_arete():
    """Les arêtes : la lumière y file (quatre éclats par boucle), de bas en haut."""
    m, nt = E._mat("br_f_arete")
    sortie = nt.nodes.new("ShaderNodeOutputMaterial")
    e = nt.nodes.new("ShaderNodeEmission")
    t = _temps(nt)
    long_, alea = E._attr(nt, "long"), E._attr(nt, "alea")
    e.inputs[0].default_value = (1.0, 0.90, 0.62, 1)
    file_ = E._math(nt, "FRACT", E._math(nt, "ADD", E._math(nt, "SUBTRACT", E._math(nt, "MULTIPLY", long_, 1.5), E._math(nt, "MULTIPLY", t, 4.0)), alea))
    nt.links.new(E._math(nt, "ADD", 1.2, E._math(nt, "MULTIPLY", E._math(nt, "POWER", file_, 7.0), 14.0)), e.inputs[1])
    nt.links.new(e.outputs[0], sortie.inputs[0])
    return m


def mat_rayon():
    """Les rayons qui sortent des pointes : blancs au pied, puis plus rien."""
    m, nt = E._mat("br_f_rayon")
    sortie = nt.nodes.new("ShaderNodeOutputMaterial")
    e = nt.nodes.new("ShaderNodeEmission")
    long_ = E._attr(nt, "long")
    e.inputs[0].default_value = (1.0, 0.93, 0.70, 1)
    nt.links.new(E._math(nt, "ADD", 1.5, E._math(nt, "MULTIPLY", _pouls(nt), 5.0)), e.inputs[1])
    vide = _shader(nt, "ShaderNodeBsdfTransparent")
    nt.links.new(_melange(nt, E._math(nt, "POWER", E._math(nt, "SUBTRACT", 1.0, long_), 1.8), vide.outputs[0], e.outputs[0]), sortie.inputs[0])
    return m


def _lumiere_vivante(coll, u, i=0):
    Pm = MEM.get("lumiere")
    if Pm is None:
        return
    regler(coll, "anim_p", 0.5 + 0.5 * math.sin(2 * PI * 4 * u) * math.sin(2 * PI * 7 * u))
    C, R, A = [], [], []
    for (ray, nx, ny, nz, a0, tours) in Pm["photons"]:
        for q in range(7):  # le photon, et sa traînée
            ang = a0 + 2 * PI * tours * u - 0.075 * q * (1 if tours > 0 else -1)
            C.append(pencher(np.array([[ray * math.cos(ang), ray * math.sin(ang), 0.0]]), (nx, ny, nz))[0])
            R.append(0.030 * (1 - q / 7.5) ** 1.5)
            A.append(a0 % 1.0)
    billes(coll, "br_f_lumiere_photons", C, R, bpy.data.materials["br_f_photon"], A, sub=1)


def construire_lumiere(graine=51):
    t0 = time.time()
    rng = np.random.default_rng(graine)
    coll = E.collection(PRE + "lumiere")
    cristal_or = mat_cristal_or()
    arete = mat_arete()
    rayon = mat_rayon()
    E.mat_lueur("br_f_photon", (1.0, 0.92, 0.62), 12.0, par_alea=0.3)
    # le corps : une carambole (cinq ailes), vrillée
    na, nv = 150, 72
    az = np.linspace(0, 2 * PI, na, endpoint=False)[None, :]
    v = np.linspace(0.02, PI - 0.02, nv)[:, None]
    Pts = _carambole(az + 0 * v, v + 0 * az).reshape(-1, 3)
    i_ = np.arange(nv - 1)[:, None] * na
    j_ = np.arange(na)[None, :]
    j2 = (j_ + 1) % na
    Fq = np.stack([i_ + j_, i_ + na + j_, i_ + na + j2, i_ + j2], -1).reshape(-1, 4)
    E.objet(coll, "br_f_lumiere_corps", Pts, Fq, cristal_or)
    # les deux bouts : fermés par une pointe
    parts = []
    for bout, signe in ((0.02, 1.0), (PI - 0.02, -1.0)):
        c = _carambole(az[0], np.full(na, bout))
        centre = np.array([[0.0, 0.0, 0.895 * signe]])
        Vb = np.concatenate([c, centre])
        Fb = np.array([(k, (k + 1) % na, na) if signe > 0 else ((k + 1) % na, k, na) for k in range(na)])
        E.objet(coll, "br_f_lumiere_bout" + ("h" if signe > 0 else "b"), Vb, Fb, cristal_or)
    # le cœur de lumière, et les cinq arêtes où elle file
    s = np.linspace(0, 1, 30)
    Q = np.stack([np.zeros(30), np.zeros(30), -0.52 + 1.04 * s], 1)
    Vt, Ft = tube(Q, 0.085 * np.sin(PI * s) ** 0.6 + 0.004, 12)
    E.objet(coll, "br_f_lumiere_coeur", Vt, Ft, E.mat_lueur("br_f_coeur_lumiere", (1.0, 0.90, 0.60), 5.0))
    parts = []
    vv = np.linspace(0.10, PI - 0.10, 60)
    for k in range(5):
        a_k = 2 * PI * k / 5
        Vt, Ft = tube(_carambole(np.full(60, a_k), vv, 1.012), 0.011, 6)
        parts.append((Vt, Ft, {"long": np.repeat(np.linspace(1, 0, 60), 6), "alea": k / 5.0}))
    V, Fa, at = joindre(parts)
    E.objet(coll, "br_f_lumiere_aretes", V, Fa, arete, at)
    # les rayons qui partent des cinq ailes (et deux des pointes)
    parts = []
    for k in range(5):
        a_k = 2 * PI * k / 5
        pied = _carambole(np.array([a_k]), np.array([PI / 2]))[0]
        d = pied / np.linalg.norm(pied)
        s = np.linspace(0, 1, 12)
        Vt, Ft = tube(pied[None, :] + d[None, :] * (0.95 * s)[:, None], 0.020 * (1 - s) + 0.0015, 6)
        parts.append((Vt, Ft, {"long": np.repeat(s, 6)}))
    for signe in (1.0, -1.0):
        s = np.linspace(0, 1, 12)
        Vt, Ft = tube(np.stack([np.zeros(12), np.zeros(12), signe * (0.89 + 0.55 * s)], 1), 0.016 * (1 - s) + 0.0015, 6)
        parts.append((Vt, Ft, {"long": np.repeat(s, 6)}))
    V, Fa, at = joindre(parts)
    E.objet(coll, "br_f_lumiere_rayons", V, Fa, rayon, at)
    photons = []
    for (ray, n, tours) in ((1.02, (0.25, -0.35, 0.90), 2), (1.16, (-0.55, -0.20, 0.80), -2), (1.30, (0.10, 0.62, 0.78), 3)):
        for q in range(4):
            photons.append((ray, n[0], n[1], n[2], float(2 * PI * q / 4 + rng.random()), float(tours)))
    MEM["lumiere"] = {"photons": photons}
    _lumiere_vivante(coll, 0.0)
    return _bilan(coll, "lumiere", t0)


# ---------- la liste : ces fruits rejoignent ceux du premier module ----------
F.FRUITS.update({
    "caoutchouc": {"coll": PRE + "caoutchouc", "construire": construire_caoutchouc, "anim": _gomme_vivante, "teintes": {"froide": (1.0, 0.84, 0.50), "feu": (1.0, 0.40, 0.22)}, "lampes": (0.8, 0.7, 1.0), "cle": 150.0, "cible": (0.10, 0.0, 0.14), "recul": 0.90},
    "tenebres": {"coll": PRE + "tenebres", "construire": construire_tenebres, "anim": _tenebres_vivantes, "teintes": {"froide": (0.45, 0.25, 1.0), "feu": (1.0, 0.15, 0.55)}, "lampes": (0.55, 0.35, 0.4), "cle": 34.0, "cible": (0.0, 0.0, 0.10), "recul": 0.95},
    "seisme": {"coll": PRE + "seisme", "construire": construire_seisme, "anim": _seisme_vivant, "teintes": {"froide": (0.50, 0.80, 1.0), "feu": (0.70, 0.90, 1.0)}, "lampes": (0.9, 0.6, 1.0), "cle": 120.0, "cible": (0.0, 0.0, 0.04), "recul": 0.95},
    "glace": {"coll": PRE + "glace", "construire": construire_glace, "anim": _glace_vivante, "teintes": {"froide": (0.45, 0.72, 1.0), "feu": (0.55, 0.92, 1.0)}, "lampes": (1.2, 1.0, 1.2), "cle": 170.0, "cible": (0.0, 0.0, 0.16), "recul": 0.90},
    "magma": {"coll": PRE + "magma", "construire": construire_magma, "anim": _magma_vivant, "teintes": {"froide": (0.25, 0.30, 0.90), "feu": (1.0, 0.30, 0.05)}, "lampes": (0.5, 1.0, 0.6), "cle": 80.0, "cible": (0.0, 0.0, -0.02), "recul": 0.90},
    "lumiere": {"coll": PRE + "lumiere", "construire": construire_lumiere, "anim": _lumiere_vivante, "teintes": {"froide": (1.0, 0.90, 0.60), "feu": (1.0, 0.70, 0.30)}, "lampes": (0.8, 0.8, 1.0), "cle": 130.0, "cible": (0.0, 0.0, 0.0), "recul": 0.95},
})
