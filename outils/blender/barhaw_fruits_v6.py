# Les fruits du démon de Barhaw, lot 5 : six fruits INVENTÉS de plus (aucun dessin existant n'est repris).
#   · chant      : une boîte à musique en forme de fruit : une sphère de nacre rose et blanche, gravée de portées, qui
#                  s'ouvre en quatre pétales sur un cylindre doré à picots ; une note de lumière flotte au-dessus.
#   · repulsion  : un fruit de velours bleu pâle que rien ne touche : la poussière s'écarte en cercle autour de lui,
#                  trois bulles d'air comprimé tournent en orbite.
#   · magnetisme : un aimant refermé en anneau, moitié rouge, moitié bleu ; la limaille de fer dessine les lignes du
#                  champ, des boulons tournent en orbite.
#   · girafe     : un fruit très haut et étroit, comme une flamme, couleur sable à taches brunes en mosaïque ; deux
#                  petites cornes rondes au sommet ; il se balance doucement.
#   · cire       : une poire de cire blanche qui coule doucement, une petite flamme de mèche au sommet.
#   · glouton    : un fruit rond à la peau épaisse, fendu d'une grande ouverture qui s'ouvre et se referme comme un
#                  coffre ; il avale les petits cailloux autour de lui.
# Dans Blender :  import barhaw_fruits_v6 as K ; K.F.construire("chant") ; K.F.tour("chant")
import bpy, math, os, time
import numpy as np
import barhaw_fruit_essai as E
import barhaw_fruits_v1 as F
import barhaw_fruits_v2 as G
import barhaw_fruits_v3 as H
import barhaw_fruits_v4 as I4
import barhaw_fruits_v5 as J5

PI = math.pi
tube, joindre, directions, remplacer = F.tube, F.joindre, F.directions, F.remplacer
_temps, _bruit, _bruit_boucle, _melange, _shader = F._temps, F._bruit, F._bruit_boucle, F._melange, F._shader
_principled, _coul, _pouls, regler, billes, cristal, pencher, tourner = G._principled, G._coul, G._pouls, G.regler, G.billes, G.cristal, G.pencher, G.tourner
battement, mat_uni, _bilan = G.battement, G.mat_uni, G._bilan
lisse, cloche, surface, tour_de, mat_verre, mat_pouls = H.lisse, H.cloche, H.surface, H.tour_de, H.mat_verre, H.mat_pouls
_norme, _boule, _bord = I4._norme, I4._boule, J5._bord
PRE = F.PREFIXE
VERSION = "lot5-3"
MEM = {}


def _repos(nt):
    """La place de chaque point au repos (les attributs rx, ry, rz) : un dessin qui suit la matière quand elle bouge."""
    c = nt.nodes.new("ShaderNodeCombineXYZ")
    for k, nom in enumerate(("rx", "ry", "rz")):
        nt.links.new(E._attr(nt, nom), c.inputs[k])
    return c.outputs[0]


# ---------- 28. le fruit du Chant ----------
def mat_nacre():
    """Une nacre rose et blanche, gravée de portées dorées (« long » : la hauteur sur la sphère, de 0 en haut à 1 en bas)."""
    m, nt, bsdf = _principled("br_f_nacre")
    s = E._attr(nt, "long")
    # cinq lignes fines, serrées, à deux hauteurs : deux portées
    portee = None
    for centre in (0.36, 0.62):
        x = E._math(nt, "MULTIPLY", E._math(nt, "SUBTRACT", s, centre), 2 * PI * 34.0)
        lignes = E._math(nt, "MULTIPLY", E._math(nt, "POWER", E._math(nt, "ABSOLUTE", E._math(nt, "COSINE", E._math(nt, "MULTIPLY", x, 0.5))), 26.0), E._math(nt, "LESS_THAN", E._math(nt, "ABSOLUTE", E._math(nt, "SUBTRACT", s, centre)), 0.068))
        portee = lignes if portee is None else E._math(nt, "ADD", portee, lignes)
    portee = E._borne(nt, portee)
    nacre = E._mel(nt, _bruit(nt, 2.6, 4.0), (1.0, 0.62, 0.74), (1.0, 0.97, 0.95))
    nt.links.new(E._mel(nt, portee, nacre, (1.0, 0.74, 0.25)), bsdf.inputs["Base Color"])
    nt.links.new(portee, bsdf.inputs["Metallic"])
    E._regler(bsdf, "Roughness", 0.16)
    E._regler(bsdf, "Coat Weight", 1.0)
    E._regler(bsdf, "Coat Roughness", 0.05)
    E._regler(bsdf, "Sheen Weight", 0.5)
    lw = nt.nodes.new("ShaderNodeLayerWeight")
    lw.inputs["Blend"].default_value = 0.3
    _coul(bsdf, "Emission Color", (1.0, 0.70, 0.60))
    nt.links.new(E._math(nt, "ADD", E._math(nt, "MULTIPLY", portee, 0.9), E._math(nt, "MULTIPLY", E._math(nt, "POWER", lw.outputs["Facing"], 2.5), 0.45)), bsdf.inputs["Emission Strength"])
    return m


def _note(pied, taille, penche=0.0):
    """Une note de musique (une croche) : sa tête, sa hampe, son crochet. Renvoie des morceaux à joindre."""
    V0, F0 = E._ico(3)
    c, s = math.cos(-0.45), math.sin(-0.45)
    T = V0 * np.array((0.30, 0.16, 0.21)) * taille
    T = np.stack([T[:, 0] * c - T[:, 2] * s, T[:, 1], T[:, 0] * s + T[:, 2] * c], 1) + np.asarray(pied)
    parts = [(T, F0, {})]
    haut = np.asarray(pied) + np.array((0.26 * taille, 0.0, 0.0))
    hampe = np.stack([haut, haut + np.array((penche * taille, 0.0, 0.95 * taille))])
    Vh, Fh = tube(hampe, 0.035 * taille, 6)
    tt = np.linspace(0, 1, 10)
    croc = hampe[1][None, :] + np.stack([0.34 * taille * np.sin(PI * 0.75 * tt), np.zeros(10), -0.48 * taille * tt], 1)
    Vc, Fc = tube(croc, 0.034 * taille * (1 - 0.6 * tt) + 0.002, 6)
    # (des triangles partout, pour pouvoir joindre la tête et les tuyaux)
    for Vq, Fq in ((Vh, Fh), (Vc, Fc)):
        parts.append((Vq, np.concatenate([Fq[:, [0, 1, 2]], Fq[:, [0, 2, 3]]]), {}))
    return parts


def _chant_vivant(coll, u, i=0):
    Pm = MEM.get("chant")
    if Pm is None:
        return
    o = float(cloche(u, 0.14, 0.34, 0.66, 0.86))
    regler(coll, "anim_p", 0.2 + 0.8 * o)
    # les quatre pétales de nacre : des quartiers de sphère, qui basculent vers le dehors autour de leur pied
    parts = []
    nlat, nlon = 30, 18
    lat = np.linspace(0.10, PI - 0.30, nlat)
    for q in range(4):
        lon = np.linspace(q * PI / 2 + 0.035, (q + 1) * PI / 2 - 0.035, nlon)
        LA, LO = np.meshgrid(lat, lon, indexing="ij")
        P = np.stack([0.70 * np.sin(LA) * np.cos(LO), 0.70 * np.sin(LA) * np.sin(LO), 0.70 * np.cos(LA) + 0.02], -1)
        am = (q + 0.5) * PI / 2
        dehors, axe = np.array((math.cos(am), math.sin(am), 0.0)), np.array((-math.sin(am), math.cos(am), 0.0))
        pied = dehors * 0.20 + np.array((0.0, 0.0, -0.64))
        Pr = tourner((P - pied).reshape(-1, 3), axe, 0.80 * o * (1 + 0.05 * math.sin(2 * PI * (4 * u + q / 4)))) + pied
        V, Fq = surface(Pr.reshape(nlat, nlon, 3), False, haut_en_bas=True)
        parts.append((V, Fq, {"long": (LA / PI).ravel()}))
    V, Fa, at = joindre(parts)
    remplacer(coll, "br_f_chant_petales", V, Fa, bpy.data.materials["br_f_nacre"], at)
    # le cylindre à picots tourne (deux tours par boucle)
    B = Pm["picots"]  # (angle, hauteur)
    ang = B[:, 0] + 2 * PI * 2 * u
    billes(coll, "br_f_chant_picots", np.stack([0.215 * np.cos(ang), 0.215 * np.sin(ang), B[:, 1]], 1), 0.022, bpy.data.materials["br_f_or_chant"], None, sub=1)
    # la note de lumière, au-dessus, et de petites notes qui montent quand la boîte est ouverte
    parts = _note((-0.10, 0.0, 1.02 + 0.06 * math.sin(2 * PI * 2 * u)), 0.42, 0.04 * math.sin(2 * PI * 2 * u))
    for (a0, ph, ray) in Pm["notes"]:
        g = (ph + 2 * u) % 1.0
        k = 0.20 * math.sin(PI * g) ** 0.6 * o
        if k < 0.02:
            continue
        a = a0 + 2.2 * g
        parts += _note((ray * (0.5 + g) * math.cos(a), ray * (0.5 + g) * math.sin(a), 0.15 + 1.25 * g), k)
    V, Fa, _ = joindre(parts)
    remplacer(coll, "br_f_chant_notes", tourner(V, (0.0, 0.0, 1.0), -2 * PI * u), Fa, bpy.data.materials["br_f_note"])   # (les notes restent de face)


def construire_chant(graine=151):
    t0 = time.time()
    rng = np.random.default_rng(graine)
    coll = E.collection(PRE + "chant")
    mat_nacre()
    orr = mat_uni("br_f_or_chant", (1.0, 0.76, 0.30), 0.22, 1.0, lueur=(1.0, 0.75, 0.3), force=0.25)
    E.mat_lueur("br_f_note", (1.0, 0.78, 0.36), 3.4)
    # le cylindre doré, son axe, son socle
    rr = np.array([0.0, 0.20, 0.20, 0.0])
    zz = np.array([0.34, 0.34, -0.34, -0.34])
    E.objet(coll, "br_f_chant_cylindre", *tour_de(rr, zz, 40), orr, doux=False)
    E.objet(coll, "br_f_chant_axe", *tube(np.array([(0.0, 0.0, -0.62), (0.0, 0.0, 0.50)]), 0.035, 10), orr)
    rs = np.array([0.02, 0.34, 0.40, 0.36, 0.20, 0.02])
    zs = np.array([-0.60, -0.62, -0.68, -0.74, -0.77, -0.775])
    E.objet(coll, "br_f_chant_socle", *tour_de(rs, zs, 48), orr)
    V0, F0 = E._ico(4)
    E.objet(coll, "br_f_chant_lueur", V0 * 0.12 + np.array((0.0, 0.0, 0.46)), F0, mat_pouls("br_f_lueur_chant", (1.0, 0.72, 0.50), 0.4, 9.0))
    n = 64
    k = np.arange(n)
    MEM["chant"] = {"picots": np.stack([k * 2.399 + 0.3 * rng.random(n), -0.30 + 0.60 * ((k * 0.618) % 1.0)], 1), "notes": [(float(rng.random() * 6.283), q / 5.0, 0.30 + 0.25 * float(rng.random())) for q in range(5)]}
    _chant_vivant(coll, 0.0)
    return _bilan(coll, "chant", t0)


# ---------- 29. le fruit de la Répulsion ----------
def _repulsion_vivant(coll, u, i=0):
    Pm = MEM.get("repulsion")
    if Pm is None:
        return
    # trois bulles d'air comprimé, en orbite
    C = []
    for k in range(3):
        a = 2 * PI * (u * 2 + k / 3)
        d = np.array((math.cos(a), math.sin(a), 0.0))
        C.append(tourner(d[None, :] * 1.02, (math.cos(2.1 * k), math.sin(2.1 * k), 0.0), 0.45)[0] + np.array((0.0, 0.0, 0.05)))
    billes(coll, "br_f_repulsion_bulles", np.array(C), 0.115 * (1 + 0.08 * math.sin(2 * PI * 4 * u)), bpy.data.materials["br_f_air"], None, sub=3)
    # l'onde qui repousse l'air (deux fois par boucle), et la poussière qui s'écarte en cercle devant elle
    g = (2 * u) % 1.0
    onde = 0.75 + 0.95 * g
    a = np.linspace(0, 2 * PI, 97)
    remplacer(coll, "br_f_repulsion_onde", *tube(np.stack([onde * np.cos(a), onde * np.sin(a), np.full(97, -0.05)], 1), max(0.002, 0.016 * (1 - g) ** 1.5), 6), bpy.data.materials["br_f_onde"])
    B = Pm["poussiere"]  # (angle, rayon au repos, hauteur, taille, phase)
    pousse = 0.20 * np.exp(-((B[:, 1] - onde) / 0.16) ** 2)
    ray = B[:, 1] + pousse
    ang = B[:, 0] + 0.5 * math.sin(2 * PI * u) * 0.3
    billes(coll, "br_f_repulsion_poussiere", np.stack([ray * np.cos(ang), ray * np.sin(ang), B[:, 2] + 0.5 * pousse + 0.02 * np.sin(2 * PI * (2 * u + B[:, 4]))], 1), B[:, 3], bpy.data.materials["br_f_grain_bleu"], B[:, 4], sub=1, doux=False)


def construire_repulsion(graine=157):
    t0 = time.time()
    rng = np.random.default_rng(graine)
    coll = E.collection(PRE + "repulsion")
    m, nt, bsdf = _principled("br_f_velours")
    nt.links.new(E._mel(nt, _bruit(nt, 1.6, 2.0), (0.16, 0.40, 0.92), (0.40, 0.68, 1.0)), bsdf.inputs["Base Color"])
    E._regler(bsdf, "Roughness", 0.92)
    E._regler(bsdf, "Sheen Weight", 1.0)
    E._regler(bsdf, "Sheen Roughness", 0.35)
    _bord(nt, bsdf, (0.70, 0.88, 1.0), 0.9, 2.0, 0.35)
    mat_verre("br_f_air", (0.90, 0.97, 1.0), 1.08, 0.0, (0.75, 0.92, 1.0), 1.4, 0.4)
    E.mat_lueur("br_f_onde", (0.62, 0.85, 1.0), 2.4)
    E.mat_lueur("br_f_grain_bleu", (0.80, 0.90, 1.0), 2.0, par_alea=0.5)
    D, Fb = _boule(6)
    r = 0.66 * (1 - 0.06 * D[:, 2] + 0.03 * D[:, 2] ** 2)
    E.objet(coll, "br_f_repulsion_fruit", D * r[:, None], Fb, m)
    tq = np.linspace(0, 1, 22)
    E.objet(coll, "br_f_repulsion_queue", *tube(np.stack([0.05 * np.sin(4 * tq) * tq, 0.05 * (1 - np.cos(4 * tq)) * tq, 0.60 + 0.26 * tq], 1), 0.040 * (1 - 0.6 * tq) + 0.004, 10), m)
    n = 110
    MEM["repulsion"] = {"poussiere": np.stack([rng.random(n) * 2 * PI, 0.95 + 0.55 * rng.random(n), -0.25 + 0.5 * rng.random(n) ** 2, 0.008 + 0.010 * rng.random(n), rng.random(n)], 1)}
    _repulsion_vivant(coll, 0.0)
    return _bilan(coll, "repulsion", t0)


# ---------- 30. le fruit du Magnétisme ----------
POLE = 0.66   # la hauteur des deux pôles de l'aimant (là où ses moitiés se rejoignent)


def _magnetisme_vivant(coll, u, i=0):
    Pm = MEM.get("magnetisme")
    if Pm is None:
        return
    regler(coll, "anim_p", battement(u, 4))
    # la limaille de fer : des grains qui glissent le long des lignes du champ, d'un pôle à l'autre
    L = Pm["lignes"]  # (plan, écart, phase le long de la ligne, taille)
    s = (L[:, 2] + u) % 1.0
    d = L[:, 1]
    ray = np.sqrt(POLE ** 2 + d ** 2)                # un cercle qui passe par les deux pôles, bombé vers le dehors
    t0 = PI - np.arctan2(POLE, d)
    t = t0 * (1 - 2 * s)                             # du pôle du haut (s = 0) au pôle du bas (s = 1)
    rho, z = d + ray * np.cos(t), ray * np.sin(t)
    C = np.stack([rho * np.cos(L[:, 0]), rho * np.sin(L[:, 0]), z], 1)
    billes(coll, "br_f_magnetisme_limaille", C, L[:, 3] * (0.6 + 0.4 * np.sin(PI * s) ** 0.5), bpy.data.materials["br_f_limaille"], L[:, 2], sub=1, doux=False)
    # les boulons, en orbite
    parts = []
    for k in range(5):
        a = 2 * PI * (u + k / 5)
        c = np.array((1.08 * math.cos(a), 1.08 * math.sin(a), 0.28 * math.sin(2 * a + k)))
        axe = _norme((math.cos(a * 2 + k), math.sin(a * 2 + k), 0.6 * math.sin(2 * PI * 2 * u + k)))
        Vt, Ft = tube(np.stack([c - axe * 0.02, c + axe * 0.035]), 0.055, 6)
        Vs, Fs = tube(np.stack([c + axe * 0.035, c + axe * 0.17]), 0.026, 6)
        parts += [(Vt, Ft, {}), (Vs, Fs, {})]
    V, Fa, _ = joindre(parts)
    remplacer(coll, "br_f_magnetisme_boulons", V, Fa, bpy.data.materials["br_f_acier"], doux=False)


def construire_magnetisme(graine=163):
    t0 = time.time()
    rng = np.random.default_rng(graine)
    coll = E.collection(PRE + "magnetisme")
    rouge = mat_uni("br_f_aimant_rouge", (0.85, 0.05, 0.04), 0.22, 0.2, vernis=1.0, lueur=(1.0, 0.15, 0.08), force=0.25)
    bleu = mat_uni("br_f_aimant_bleu", (0.04, 0.16, 0.85), 0.22, 0.2, vernis=1.0, lueur=(0.15, 0.35, 1.0), force=0.25)
    acier = mat_uni("br_f_acier", (0.78, 0.80, 0.84), 0.28, 1.0)
    E.mat_lueur("br_f_limaille", (0.62, 0.66, 0.74), 1.5, par_alea=0.5)
    # l'anneau : debout, ses deux moitiés se rejoignent en haut et en bas (les pôles), sous deux bagues d'acier
    for nom, mat, a0 in (("rouge", rouge, -PI / 2), ("bleu", bleu, PI / 2)):
        a = np.linspace(a0 + 0.10, a0 + PI - 0.10, 60)
        E.objet(coll, f"br_f_magnetisme_{nom}", *tube(np.stack([0.50 * np.cos(a), np.zeros(60), 0.50 * np.sin(a)], 1), 0.17, 28), mat)
    for zs in (0.50, -0.50):
        a = np.linspace(PI / 2 - 0.13, PI / 2 + 0.13, 8) * (1 if zs > 0 else -1)
        E.objet(coll, f"br_f_magnetisme_bague_{'h' if zs > 0 else 'b'}", *tube(np.stack([0.50 * np.cos(a), np.zeros(8), 0.50 * np.sin(a)], 1), 0.185, 28), acier)
    V0, F0 = E._ico(4)
    E.objet(coll, "br_f_magnetisme_coeur", V0 * 0.10, F0, mat_pouls("br_f_coeur_aimant", (0.80, 0.70, 1.0), 1.5, 6.0))
    lignes = []
    for plan in range(10):
        for ecart in (0.15, 0.40, 0.70):
            for k in range(11):
                lignes.append((plan * PI / 5 + 0.31, ecart, (k + rng.random() * 0.4) / 11.0, 0.012 + 0.006 * rng.random()))
    MEM["magnetisme"] = {"lignes": np.array(lignes)}
    _magnetisme_vivant(coll, 0.0)
    return _bilan(coll, "magnetisme", t0)


# ---------- 31. le fruit de la Girafe ----------
def mat_girafe():
    """Une robe couleur sable, à grandes taches brunes en mosaïque (le dessin suit le fruit quand il se balance)."""
    m, nt, bsdf = _principled("br_f_girafe")
    vor = nt.nodes.new("ShaderNodeTexVoronoi")
    try:
        vor.feature = "DISTANCE_TO_EDGE"
    except Exception:
        pass
    vor.inputs["Scale"].default_value = 3.4
    nt.links.new(_repos(nt), vor.inputs["Vector"])
    tache = E._borne(nt, E._math(nt, "MULTIPLY", E._math(nt, "SUBTRACT", vor.outputs["Distance"], 0.045), 30.0))
    brun = E._mel(nt, _bruit(nt, 3.0, 3.0), (0.22, 0.09, 0.02), (0.40, 0.19, 0.05))
    nt.links.new(E._mel(nt, tache, (0.95, 0.84, 0.56), brun), bsdf.inputs["Base Color"])
    E._regler(bsdf, "Roughness", 0.5)
    E._regler(bsdf, "Sheen Weight", 0.6)
    _bord(nt, bsdf, (1.0, 0.82, 0.45), 0.40)
    return m


def _girafe_vivant(coll, u, i=0):
    Pm = MEM.get("girafe")
    if Pm is None:
        return
    P0 = Pm["P0"]
    k = ((P0[:, 2] + 0.80) / 2.0) ** 2            # il se balance doucement : le pied ne bouge pas
    P = P0.copy()
    P[:, 0] += 0.16 * math.sin(2 * PI * u) * k
    P[:, 1] += 0.07 * math.sin(2 * PI * 2 * u + 1.0) * k
    P[:, 2] *= 1 + 0.025 * math.sin(2 * PI * 2 * u)  # … et s'étire un peu vers le plafond
    for nom, (a, b), mat in (("corps", Pm["corps"], "br_f_girafe"), ("cornes", Pm["cornes"], "br_f_corne_girafe")):
        remplacer(coll, f"br_f_girafe_{nom}", P[a:b], Pm["F_" + nom], bpy.data.materials[mat], {"rx": P0[a:b, 0], "ry": P0[a:b, 1], "rz": P0[a:b, 2]})


def construire_girafe(graine=167):
    t0 = time.time()
    coll = E.collection(PRE + "girafe")
    mat_girafe()
    mat_uni("br_f_corne_girafe", (0.30, 0.15, 0.06), 0.6)
    D, Fb = _boule(6)
    # très haut et étroit, comme une flamme : large au pied, il s'affine vers le haut
    h = (D[:, 2] + 1) / 2
    el = np.sqrt(np.maximum(1 - D[:, 2] ** 2, 1e-9))
    R = 0.44 * (1 - 0.56 * h ** 1.2) * (0.56 + 0.44 * np.sin(PI * np.minimum(1.0, h * 1.7)) ** 0.5) * np.minimum(1.0, 2.3 * el) ** 0.7
    P = np.stack([D[:, 0] / el * R, D[:, 1] / el * R, -0.80 + 2.0 * h], 1)
    parts = []
    V0, F0 = E._ico(3)
    for sens in (1.0, -1.0):   # deux petites cornes rondes, au sommet
        pied = np.array((sens * 0.055, 0.0, 1.14))
        Vt, Ft = tube(np.stack([pied, pied + np.array((sens * 0.05, 0.0, 0.16))]), 0.026, 8)
        parts.append((Vt, np.concatenate([Ft[:, [0, 1, 2]], Ft[:, [0, 2, 3]]]), {}))
        parts.append((V0 * 0.048 + pied + np.array((sens * 0.055, 0.0, 0.18)), F0, {}))
    Vc, Fc, _ = joindre(parts)
    P0 = np.concatenate([P, Vc])
    MEM["girafe"] = {"P0": P0, "corps": (0, len(P)), "cornes": (len(P), len(P0)), "F_corps": Fb, "F_cornes": Fc}
    _girafe_vivant(coll, 0.0)
    return _bilan(coll, "girafe", t0)


# ---------- 32. le fruit de la Cire ----------
def _rayon_poire(z):
    """Le rayon de la poire de cire à la hauteur z (de -0,72 à 0,80)."""
    h = np.clip((np.asarray(z, np.float64) + 0.72) / 1.52, 0, 1)
    return 0.60 * np.sin(PI * np.clip(h * 0.62 + 0.06, 0, 1)) ** 0.75 * (1 - 0.62 * lisse(0.45, 1.0, h)) + 0.06 * (1 - h)


def _cire_vivante(coll, u, i=0):
    Pm = MEM.get("cire")
    if Pm is None:
        return
    regler(coll, "anim_p", 0.6 + 0.4 * math.sin(2 * PI * 5 * u) * math.sin(2 * PI * 3 * u + 1.0))
    # les coulures : chacune descend lentement le long de la poire, sa goutte au bout ; puis la goutte tombe
    parts, gouttes, rg = [], [], []
    for (az, z0, lg, ep, ph, k) in Pm["coulures"]:
        g = (ph + k * u) % 1.0
        bas = z0 - lg * min(1.0, g / 0.78)
        zs = np.linspace(z0, bas, 16)
        rs = _rayon_poire(zs) + ep * 0.55
        tt = np.linspace(0, 1, 16)
        C = np.stack([rs * math.cos(az), rs * math.sin(az), zs], 1)
        parts.append((*tube(C, ep * (0.55 + 0.45 * tt ** 2) + 0.004, 8), {}))
        if g > 0.78:            # la goutte se détache et tombe
            c = (g - 0.78) / 0.22
            gouttes.append((rs[-1] * math.cos(az), rs[-1] * math.sin(az), bas - (bas + 0.78) * c ** 1.6))
            rg.append(ep * 1.25 * (1 - 0.3 * c))
        else:
            gouttes.append(C[-1])
            rg.append(ep * (0.9 + 0.5 * g / 0.78))
    V, Fa, _ = joindre(parts)
    remplacer(coll, "br_f_cire_coulures", V, Fa, bpy.data.materials["br_f_cire"])
    billes(coll, "br_f_cire_gouttes", np.array(gouttes), np.array(rg), bpy.data.materials["br_f_cire"], None, sub=3)
    fl = F._flamme((0.0, 0.0, 0.93), 0.30 + 0.04 * math.sin(2 * PI * 4 * u), 0.060, 0.3, u, cotes=9, rangs=16, tours=3)
    V, Fa, at = joindre([fl])
    remplacer(coll, "br_f_cire_flamme", V, Fa, bpy.data.materials["br_f_flamme"], at)


def construire_cire(graine=173):
    t0 = time.time()
    rng = np.random.default_rng(graine)
    coll = E.collection(PRE + "cire")
    F.mat_flamme()
    m, nt, bsdf = _principled("br_f_cire")
    nt.links.new(E._mel(nt, _bruit(nt, 2.0, 3.0), (0.93, 0.86, 0.70), (1.0, 0.97, 0.90)), bsdf.inputs["Base Color"])
    E._regler(bsdf, "Roughness", 0.34)
    E._regler(bsdf, "Subsurface Weight", 0.9)
    E._regler(bsdf, "Subsurface Scale", 0.14)
    try:
        bsdf.inputs["Subsurface Radius"].default_value = (1.0, 0.62, 0.36)
    except Exception:
        pass
    E._regler(bsdf, "Coat Weight", 0.35)
    _coul(bsdf, "Emission Color", (1.0, 0.62, 0.25))
    tc = nt.nodes.new("ShaderNodeTexCoord")
    sep = nt.nodes.new("ShaderNodeSeparateXYZ")
    nt.links.new(tc.outputs["Object"], sep.inputs[0])
    # (la lueur de la bougie : la cire s'éclaire près de la mèche)
    nt.links.new(E._math(nt, "MULTIPLY", E._math(nt, "POWER", E._borne(nt, E._math(nt, "MULTIPLY", E._math(nt, "ADD", sep.outputs["Z"], 0.1), 1.05)), 3.0), E._math(nt, "ADD", 0.28, E._math(nt, "MULTIPLY", _pouls(nt), 0.30))), bsdf.inputs["Emission Strength"])
    zz = np.linspace(0.80, -0.72, 70)
    rr = _rayon_poire(zz)
    rr[0], rr[-1] = 0.004, 0.004
    E.objet(coll, "br_f_cire_poire", *tour_de(rr, zz, 64), m)
    # la flaque de cire durcie, au pied, en dentelle
    a = np.linspace(0, 2 * PI, 49)
    for q, (ray, ep) in enumerate(((0.52, 0.060), (0.66, 0.040), (0.78, 0.026))):
        E.objet(coll, f"br_f_cire_flaque_{q}", *tube(np.stack([ray * (1 + 0.06 * np.sin(7 * a + q)) * np.cos(a), ray * (1 + 0.06 * np.sin(7 * a + q)) * np.sin(a), np.full(49, -0.74)], 1), ep, 8), m)
    E.objet(coll, "br_f_cire_meche", *tube(np.array([(0.0, 0.0, 0.78), (0.01, 0.0, 0.88), (0.03, 0.0, 0.96)]), 0.014, 6), mat_uni("br_f_meche", (0.03, 0.02, 0.02), 0.8))
    coulures = [(2 * PI * k / 11 + 0.3 * float(rng.random()), 0.55 - 0.25 * float(rng.random()), 0.45 + 0.50 * float(rng.random()), 0.045 + 0.030 * float(rng.random()), float(rng.random()), 1 + k % 2) for k in range(11)]
    MEM["cire"] = {"coulures": coulures}
    _cire_vivante(coll, 0.0)
    return _bilan(coll, "cire", t0)


# ---------- 33. le fruit du Glouton ----------
def _demi(haut, na=48, nv=20, r1=0.72, r2=0.58):
    """Une moitié du fruit, coupé à plat : sa peau, sa chair, le bord entre les deux. haut : la moitié du dessus."""
    th = np.linspace(0, PI / 2, nv)
    az = np.linspace(0, 2 * PI, na, endpoint=False)
    s = 1.0 if haut else -1.0
    parts = []
    for r, dedans in ((r1, False), (r2, True)):
        P = np.stack([r * np.sin(th)[:, None] * np.cos(az)[None, :], r * np.sin(th)[:, None] * np.sin(az)[None, :], s * r * np.cos(th)[:, None] * np.ones(na)[None, :]], -1)
        V, Fq = surface(P, True, haut_en_bas=(haut != dedans))
        parts.append((V, Fq, {"alea": np.full(len(V), 1.0 if dedans else 0.0)}))
    bord = np.stack([np.stack([r * np.cos(az), r * np.sin(az), np.zeros(na)], 1) for r in (r1, r2)], 0)
    V, Fq = surface(bord, True, haut_en_bas=haut)
    parts.append((V, Fq, {"alea": np.full(len(V), 0.5)}))
    return joindre(parts)


def mat_glouton():
    """Une peau épaisse et bosselée, vert sombre ; la chair rouge ; le bord crème (« alea » : 0 la peau, 1 la chair)."""
    m, nt, bsdf = _principled("br_f_glouton")
    a = E._attr(nt, "alea")
    peau = E._mel(nt, _bruit(nt, 5.0, 4.0), (0.05, 0.20, 0.07), (0.20, 0.44, 0.12))
    chair = E._mel(nt, _bruit(nt, 3.0, 3.0), (0.62, 0.06, 0.12), (0.95, 0.26, 0.26))
    dedans = E._borne(nt, E._math(nt, "MULTIPLY", E._math(nt, "SUBTRACT", a, 0.72), 12.0))
    bordure = E._math(nt, "MULTIPLY", E._math(nt, "GREATER_THAN", a, 0.2), E._math(nt, "LESS_THAN", a, 0.8))
    nt.links.new(E._mel(nt, bordure, E._mel(nt, dedans, peau, chair), (0.98, 0.90, 0.70)), bsdf.inputs["Base Color"])
    nt.links.new(E._math(nt, "ADD", 0.32, E._math(nt, "MULTIPLY", dedans, 0.15)), bsdf.inputs["Roughness"])
    E._regler(bsdf, "Coat Weight", 0.5)
    bosse = nt.nodes.new("ShaderNodeBump")
    bosse.inputs["Strength"].default_value = 0.55
    bosse.inputs["Distance"].default_value = 0.03
    nt.links.new(_bruit(nt, 16.0, 3.0), bosse.inputs["Height"])
    nt.links.new(bosse.outputs[0], bsdf.inputs["Normal"])
    _coul(bsdf, "Emission Color", (1.0, 0.25, 0.20))
    nt.links.new(E._math(nt, "MULTIPLY", dedans, 0.5), bsdf.inputs["Emission Strength"])
    return m


PENCHE_GLOUTON = -0.42      # la bouche regarde un peu vers nous (vers le haut et l'avant)


def _glouton_vivant(coll, u, i=0):
    Pm = MEM.get("glouton")
    if Pm is None:
        return
    # il ouvre grand, attend… et referme d'un coup (deux bouchées par boucle)
    o = float(cloche(u, 0.06, 0.20, 0.40, 0.44) + cloche(u, 0.56, 0.70, 0.90, 0.94))
    pose = lambda P: tourner(P, (0.0, 1.0, 0.0), PENCHE_GLOUTON)
    V, Fa, at = Pm["bas"]
    remplacer(coll, "br_f_glouton_bas", pose(V), Fa, bpy.data.materials["br_f_glouton"], at)
    V, Fa, at = Pm["haut"]
    charniere = np.array((-0.72, 0.0, 0.0))
    remplacer(coll, "br_f_glouton_haut", pose(tourner(V - charniere, (0.0, 1.0, 0.0), -0.95 * o) + charniere), Fa, bpy.data.materials["br_f_glouton"], at)
    Vq, Fq = Pm["queue"]
    remplacer(coll, "br_f_glouton_queue", pose(tourner(Vq - charniere, (0.0, 1.0, 0.0), -0.95 * o) + charniere), Fq, bpy.data.materials["br_f_queue_glouton"])
    # les petits cailloux : aspirés vers la bouche tant qu'elle est ouverte
    B = Pm["cailloux"]  # (angle, rayon, hauteur, taille, phase)
    bouche = pose(np.array([[0.15, 0.0, 0.10]]))[0]
    C, R = [], []
    for (a, ray, hz, taille, ph) in B:
        g = ((u * 2 + ph) % 1.0)
        dep = np.array((ray * math.cos(a), ray * math.sin(a), hz))
        k = lisse(0.10, 0.80, g) ** 1.6
        c = dep * (1 - k) + bouche * k + np.array((0.0, 0.0, 0.35 * math.sin(PI * k)))
        C.append(c)
        R.append(taille * (1 - lisse(0.74, 0.84, g)) * lisse(0.0, 0.08, g))
    billes(coll, "br_f_glouton_cailloux", np.array(C), np.maximum(np.array(R), 1e-4), bpy.data.materials["br_f_caillou"], B[:, 4], sub=1, doux=False)


def construire_glouton(graine=179):
    t0 = time.time()
    rng = np.random.default_rng(graine)
    coll = E.collection(PRE + "glouton")
    mat_glouton()
    mat_uni("br_f_queue_glouton", (0.20, 0.12, 0.05), 0.6)
    mat_uni("br_f_caillou", (0.16, 0.15, 0.14), 0.8, grain=9.0)
    tq = np.linspace(0, 1, 16)
    Cq = np.stack([0.02 + 0.10 * tq ** 2, np.zeros(16), 0.70 + 0.30 * tq], 1)
    n = 18
    MEM["glouton"] = {"bas": _demi(False), "haut": _demi(True), "queue": tube(Cq, 0.042 * (1 - 0.5 * tq), 8),
                      "cailloux": np.stack([rng.random(n) * 2 * PI, 1.0 + 0.45 * rng.random(n), -0.55 + 0.35 * rng.random(n), 0.035 + 0.04 * rng.random(n), rng.random(n)], 1)}
    _glouton_vivant(coll, 0.0)
    return _bilan(coll, "glouton", t0)


# ---------- la liste ----------
F.FRUITS.update({
    "chant": {"coll": PRE + "chant", "construire": construire_chant, "anim": _chant_vivant, "teintes": {"froide": (1.0, 0.75, 0.85), "feu": (1.0, 0.75, 0.40)}, "lampes": (0.6, 0.6, 0.8), "cle": 56.0, "cible": (0.0, 0.0, 0.22), "recul": 1.10},
    "repulsion": {"coll": PRE + "repulsion", "construire": construire_repulsion, "anim": _repulsion_vivant, "teintes": {"froide": (0.60, 0.80, 1.0), "feu": (0.75, 0.85, 1.0)}, "lampes": (0.7, 0.6, 0.8), "cle": 60.0, "cible": (0.0, 0.0, 0.08), "recul": 1.10},
    "magnetisme": {"coll": PRE + "magnetisme", "construire": construire_magnetisme, "anim": _magnetisme_vivant, "teintes": {"froide": (0.45, 0.60, 1.0), "feu": (1.0, 0.35, 0.25)}, "lampes": (1.0, 1.0, 1.0), "cle": 125.0, "cible": (0.0, 0.0, 0.0), "recul": 1.0},
    "girafe": {"coll": PRE + "girafe", "construire": construire_girafe, "anim": _girafe_vivant, "teintes": {"froide": (1.0, 0.90, 0.70), "feu": (1.0, 0.65, 0.30)}, "lampes": (0.7, 0.8, 0.9), "cle": 84.0, "cible": (0.0, 0.0, 0.26), "recul": 1.06},
    "cire": {"coll": PRE + "cire", "construire": construire_cire, "anim": _cire_vivante, "teintes": {"froide": (1.0, 0.92, 0.80), "feu": (1.0, 0.60, 0.25)}, "lampes": (0.4, 0.5, 0.5), "cle": 36.0, "cible": (0.0, 0.0, 0.10), "recul": 0.98},
    "glouton": {"coll": PRE + "glouton", "construire": construire_glouton, "anim": _glouton_vivant, "teintes": {"froide": (0.70, 1.0, 0.75), "feu": (1.0, 0.45, 0.35)}, "lampes": (0.7, 0.7, 0.8), "cle": 78.0, "cible": (0.0, 0.0, 0.14), "recul": 1.02},
})
