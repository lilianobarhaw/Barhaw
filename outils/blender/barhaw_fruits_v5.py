# Les fruits du démon de Barhaw, lot 4 : six fruits INVENTÉS de plus (aucun dessin existant n'est repris).
#   · dragon   : un fruit long et sinueux, enroulé sur lui-même comme un dragon endormi ; des écailles bleu-vert nacrées,
#                une crinière de nuages blancs, deux petites cornes ; il ondule lentement.
#   · amour    : une fleur fermée en marbre rose poli, comme une statue ; ses pétales de pierre s'entrouvrent sur une lueur
#                rose, puis se referment.
#   · fantome  : un fruit blanc et lilas, à moitié transparent ; de petites flammes blanches en sortent et y rentrent.
#   · leopard  : un fruit allongé et nerveux, à la peau dorée couverte de rosettes noires, deux crocs d'ivoire au pied de
#                sa queue ; il se ramasse et se détend comme un félin prêt à bondir.
#   · bulles   : une bulle de savon irisée, une mousse blanche qui tourne dedans ; de petites bulles s'en échappent et
#                éclatent en étoiles.
#   · glissant : un galet mouillé d'un rose nacré parfait ; la lumière glisse dessus en traits fins, une goutte d'eau file
#                autour de lui sans jamais s'arrêter, la poussière n'arrive pas à s'y poser.
# Dans Blender :  import barhaw_fruits_v5 as J ; J.F.construire("dragon") ; J.F.tour("dragon")
import bpy, math, os, time
import numpy as np
import barhaw_fruit_essai as E
import barhaw_fruits_v1 as F
import barhaw_fruits_v2 as G
import barhaw_fruits_v3 as H
import barhaw_fruits_v4 as I4

PI = math.pi
tube, joindre, directions, remplacer = F.tube, F.joindre, F.directions, F.remplacer
_temps, _bruit, _bruit_boucle, _melange, _shader = F._temps, F._bruit, F._bruit_boucle, F._melange, F._shader
_principled, _coul, _pouls, regler, billes, cristal, pencher, tourner = G._principled, G._coul, G._pouls, G.regler, G.billes, G.cristal, G.pencher, G.tourner
battement, mat_uni, _bilan = G.battement, G.mat_uni, G._bilan
lisse, cloche, surface, tour_de, mat_verre, mat_pouls, mat_flamme_coul, _petale = H.lisse, H.cloche, H.surface, H.tour_de, H.mat_verre, H.mat_pouls, H.mat_flamme_coul, H._petale
_norme, _boule = I4._norme, I4._boule
PRE = F.PREFIXE
VERSION = "lot4-2"
MEM = {}


def _bord(nt, bsdf, couleur, force, puissance=2.5, melange=0.3):
    """Le bord de la matière accroche une lueur (elle se lit même dans le noir de la salle)."""
    lw = nt.nodes.new("ShaderNodeLayerWeight")
    lw.inputs["Blend"].default_value = melange
    _coul(bsdf, "Emission Color", couleur)
    nt.links.new(E._math(nt, "MULTIPLY", E._math(nt, "POWER", lw.outputs["Facing"], puissance), force), bsdf.inputs["Emission Strength"])


# ---------- 22. le fruit du Dragon azur ----------
COTES_DRAGON, RANGS_ECAILLES, TOURS_ECAILLES = 48, 44.0, 6


def mat_ecailles():
    """Des écailles nacrées, en losanges (« long » : le long du corps, « alea » : le sinus du tour, sans couture)."""
    m, nt, bsdf = _principled("br_f_ecailles")
    sx = E._math(nt, "SINE", E._math(nt, "MULTIPLY", E._attr(nt, "long"), 2 * PI * RANGS_ECAILLES))
    sy = E._attr(nt, "alea")
    f = E._math(nt, "ABSOLUTE", E._math(nt, "SUBTRACT", E._math(nt, "MULTIPLY", sx, sx), E._math(nt, "MULTIPLY", sy, sy)))
    ecaille = E._borne(nt, E._math(nt, "MULTIPLY", E._math(nt, "POWER", f, 0.45), 1.25))   # 0 : le joint, 1 : le milieu de l'écaille
    nacre = E._mel(nt, _bruit(nt, 2.4, 3.0), (0.02, 0.36, 0.46), (0.22, 0.92, 0.78))
    nt.links.new(E._mel(nt, ecaille, (0.004, 0.06, 0.10), nacre), bsdf.inputs["Base Color"])
    E._regler(bsdf, "Metallic", 0.55)
    E._regler(bsdf, "Roughness", 0.24)
    E._regler(bsdf, "Coat Weight", 0.8)
    E._regler(bsdf, "Coat Roughness", 0.10)
    bosse = nt.nodes.new("ShaderNodeBump")
    bosse.inputs["Strength"].default_value = 0.7
    bosse.inputs["Distance"].default_value = 0.02
    nt.links.new(ecaille, bosse.inputs["Height"])
    nt.links.new(bosse.outputs[0], bsdf.inputs["Normal"])
    _bord(nt, bsdf, (0.15, 0.95, 0.85), 0.55)
    return m


def _dragon_vivant(coll, u, i=0):
    Pm = MEM.get("dragon")
    if Pm is None:
        return
    n = 260
    s = np.linspace(0, 1, n)
    onde = np.sin(2 * PI * (3 * s - u))                       # il ondule : une vague court de la queue à la tête
    ang = 2 * PI * 2.4 * s + 0.10 * np.sin(2 * PI * (2 * s - u))
    R = 0.62 - 0.36 * s + 0.10 * lisse(0.88, 1.0, s) + 0.020 * onde
    z = -0.52 + 1.00 * s + 0.030 * onde + 0.16 * lisse(0.86, 1.0, s) ** 1.5
    C = np.stack([R * np.cos(ang), R * np.sin(ang), z], 1)
    r = 0.205 * lisse(0.0, 0.22, s) ** 0.8 * (1 - 0.10 * s) + 0.022
    r = r * (1 + 0.24 * np.exp(-((s - 0.945) / 0.04) ** 2))  # la tête, un peu plus grosse
    r = r * np.sqrt(np.clip(1 - np.clip((s - 0.955) / 0.045, 0, 1) ** 2, 0.0004, 1))   # … et son museau arrondi
    V, Fq = tube(C, r, COTES_DRAGON)
    tour_ = np.arange(COTES_DRAGON) / COTES_DRAGON
    remplacer(coll, "br_f_dragon_corps", V, Fq, bpy.data.materials["br_f_ecailles"], {"long": np.repeat(s, COTES_DRAGON), "alea": np.tile(np.sin(2 * PI * TOURS_ECAILLES * tour_), n)})
    dehors = np.stack([np.cos(ang), np.sin(ang), np.zeros(n)], 1)
    # la crinière : des nuages blancs le long du dos (le dehors de la spirale), plus gros vers la tête
    B = Pm["nuages"]  # (place le long du corps, écart, taille, phase)
    k = np.clip((B[:, 0] * (n - 1)).astype(int), 0, n - 1)
    Cn = C[k] + dehors[k] * (r[k] * 0.92)[:, None] + np.stack([np.zeros(len(k)), np.zeros(len(k)), B[:, 1] * r[k]], 1)
    billes(coll, "br_f_dragon_criniere", Cn, B[:, 2] * (1 + 0.10 * np.sin(2 * PI * (2 * u + B[:, 3]))), bpy.data.materials["br_f_nuage"], B[:, 3], sub=3)
    # deux petites cornes, et deux moustaches qui flottent
    it = int(0.935 * (n - 1))
    T = _norme(C[it + 3] - C[it - 3])
    haut = np.array((0.0, 0.0, 1.0))
    cote = _norme(np.cross(T, haut))
    parts = []
    for sens in (1.0, -1.0):
        pied = C[it] + haut * r[it] * 0.80 + cote * sens * r[it] * 0.42
        tt = np.linspace(0, 1, 9)
        Cc = pied[None, :] + (haut * 0.9 - T * 0.55 + cote * sens * 0.35)[None, :] * (0.24 * tt)[:, None] - T[None, :] * (0.06 * tt ** 2)[:, None]
        parts.append((*tube(Cc, 0.036 * (1 - tt) ** 0.8 + 0.003, 8), {}))
    V, Fa, _ = joindre(parts)
    remplacer(coll, "br_f_dragon_cornes", V, Fa, bpy.data.materials["br_f_corne"])
    parts = []
    ib = int(0.985 * (n - 1))
    for sens in (1.0, -1.0):
        tt = np.linspace(0, 1, 16)
        pied = C[ib] + cote * sens * r[ib] * 0.9
        Cm = pied[None, :] + (cote * sens * 0.75 + T * 0.45)[None, :] * (0.42 * tt)[:, None] + haut[None, :] * (0.07 * np.sin(2 * PI * (1.2 * tt - 2 * u)) * tt)[:, None]
        parts.append((*tube(Cm, 0.012 * (1 - tt) + 0.002, 6), {}))
    V, Fa, _ = joindre(parts)
    remplacer(coll, "br_f_dragon_moustaches", V, Fa, bpy.data.materials["br_f_corne"])


def construire_dragon(graine=113):
    t0 = time.time()
    rng = np.random.default_rng(graine)
    coll = E.collection(PRE + "dragon")
    mat_ecailles()
    mat_uni("br_f_nuage", (0.95, 0.97, 1.0), 1.0, lueur=(0.70, 0.86, 1.0), force=0.32)
    mat_uni("br_f_corne", (1.0, 0.84, 0.46), 0.28, 0.7, lueur=(1.0, 0.8, 0.4), force=0.12)
    m = 26
    place = np.sort(0.30 + 0.63 * rng.random(m))
    MEM["dragon"] = {"nuages": np.stack([place, 0.5 * rng.normal(0, 1, m), 0.055 + 0.075 * (place - 0.3) / 0.63 + 0.02 * rng.random(m), rng.random(m)], 1)}
    _dragon_vivant(coll, 0.0)
    return _bilan(coll, "dragon", t0)


# ---------- 23. le fruit de l'Amour ----------
def mat_marbre(nom="br_f_marbre_rose", a=(0.80, 0.30, 0.46), b=(1.0, 0.66, 0.74)):
    """Un marbre rose poli, veiné de blanc."""
    m, nt, bsdf = _principled(nom)
    n = _bruit(nt, 1.9, 6.0)
    veine = E._math(nt, "POWER", E._math(nt, "SUBTRACT", 1.0, E._math(nt, "ABSOLUTE", E._math(nt, "SINE", E._math(nt, "MULTIPLY", n, 30.0)))), 9.0)
    rose = E._mel(nt, _bruit(nt, 3.2, 3.0), a, b)
    nt.links.new(E._mel(nt, E._math(nt, "MULTIPLY", veine, 0.85), rose, (1.0, 0.94, 0.93)), bsdf.inputs["Base Color"])
    E._regler(bsdf, "Roughness", 0.10)
    E._regler(bsdf, "Coat Weight", 0.7)
    E._regler(bsdf, "Coat Roughness", 0.04)
    E._regler(bsdf, "Subsurface Weight", 0.35)
    E._regler(bsdf, "Subsurface Scale", 0.08)
    try:
        bsdf.inputs["Subsurface Radius"].default_value = (1.0, 0.45, 0.55)
    except Exception:
        pass
    _bord(nt, bsdf, (1.0, 0.40, 0.62), 0.35)
    return m


def _amour_vivant(coll, u, i=0):
    Pm = MEM.get("amour")
    if Pm is None:
        return
    o = float(cloche(u, 0.20, 0.42, 0.62, 0.86))
    regler(coll, "anim_p", 0.25 + 0.75 * o + 0.15 * battement(u, 4))
    parts = []
    for (nb, dec, base_z, longueur, largeur, bombe, ouvre, vrille) in Pm["couches"]:
        for k in range(nb):
            P, S, T = _petale(2 * PI * k / nb + dec, base_z, longueur, largeur, ouvre * o, bombe, ns=26, nt=15, vrille=vrille)
            V, Fq = surface(P, False, haut_en_bas=False)
            parts.append((V, Fq, {}))
    V, Fa, _ = joindre(parts)
    remplacer(coll, "br_f_amour_petales", V, Fa, bpy.data.materials["br_f_marbre_rose"])
    B = Pm["lueurs"]  # (angle, rayon, phase, taille) : des grains de lumière rose qui montent quand elle s'entrouvre
    g = (B[:, 2] + 2 * u) % 1.0
    C = np.stack([B[:, 1] * (0.4 + g) * np.cos(B[:, 0] + 2 * g), B[:, 1] * (0.4 + g) * np.sin(B[:, 0] + 2 * g), 0.35 + 1.0 * g], 1)
    billes(coll, "br_f_amour_lueurs", C, np.maximum(B[:, 3] * np.sin(PI * g) ** 0.7 * o, 1e-4), bpy.data.materials["br_f_lueur_rose"], B[:, 2], sub=1, doux=False)


def construire_amour(graine=127):
    t0 = time.time()
    rng = np.random.default_rng(graine)
    coll = E.collection(PRE + "amour")
    marbre = mat_marbre()
    E.mat_lueur("br_f_lueur_rose", (1.0, 0.42, 0.66), 9.0, par_alea=0.4)
    V0, F0 = E._ico(4)
    E.objet(coll, "br_f_amour_coeur", V0 * np.array((0.27, 0.27, 0.36)) + np.array((0.0, 0.0, 0.02)), F0, mat_pouls("br_f_coeur_rose", (1.0, 0.22, 0.48), 1.5, 16.0))
    # le socle de marbre, sous la fleur
    rr = np.array([0.02, 0.30, 0.36, 0.37, 0.33, 0.22, 0.12, 0.03])
    zz = np.array([-0.60, -0.62, -0.66, -0.71, -0.75, -0.77, -0.775, -0.78])
    E.objet(coll, "br_f_amour_socle", *tour_de(rr, zz, 56), mat_marbre("br_f_marbre_fonce", (0.52, 0.16, 0.30), (0.78, 0.34, 0.48)))
    couches = [(6, 0.0, -0.64, 1.46, 0.42, 0.50, 0.26, 0.28), (6, PI / 6, -0.62, 1.38, 0.38, 0.41, 0.19, 0.34), (4, 0.3, -0.60, 1.26, 0.32, 0.29, 0.12, 0.45)]
    m = 14
    MEM["amour"] = {"couches": couches, "lueurs": np.stack([rng.random(m) * 2 * PI, 0.10 + 0.20 * rng.random(m), rng.random(m), 0.014 + 0.014 * rng.random(m)], 1)}
    _amour_vivant(coll, 0.0)
    return _bilan(coll, "amour", t0)


# ---------- 24. le fruit des Fantômes ----------
def _fantome_vivant(coll, u, i=0):
    Pm = MEM.get("fantome")
    if Pm is None:
        return
    regler(coll, "anim_p", battement(u, 2))
    D, az, el = Pm["D"], Pm["az"], Pm["el"]
    r = 0.62 * (1 + 0.045 * np.sin(3 * az + 2 * PI * u) * el + 0.030 * np.sin(2 * az - 2 * PI * 2 * u + 2.0 * D[:, 2]))
    P = D * r[:, None]
    P[:, 2] *= 1.06
    remplacer(coll, "br_f_fantome_corps", P, Pm["F"], bpy.data.materials["br_f_spectre"])
    # les petites flammes blanches : elles sortent du fruit, et y rentrent
    parts = [F._flamme((0.0, 0.0, 0.60), 0.34 + 0.05 * math.sin(2 * PI * 2 * u), 0.060, 0.4, u, cotes=8, rangs=14, tours=2)]   # (sa queue : une flammèche)
    for (d, ph, k, h0, la) in Pm["flammes"]:
        h = h0 * max(0.0, math.sin(2 * PI * (k * u + ph))) ** 0.8
        if h < 0.03:
            continue
        V, Fq, at = F._flamme((0.0, 0.0, 0.0), h, la, 6.283 * ph, u, cotes=8, rangs=12, tours=2)
        parts.append((pencher(V, d) + d[None, :] * 0.56, Fq, at))
    V, Fa, at = joindre(parts)
    remplacer(coll, "br_f_fantome_flammes", V, Fa, bpy.data.materials["br_f_flamme_spectre"], at)


def construire_fantome(graine=131):
    t0 = time.time()
    rng = np.random.default_rng(graine)
    coll = E.collection(PRE + "fantome")
    mat_verre("br_f_spectre", (0.93, 0.88, 1.0), 1.12, 0.26, (0.70, 0.52, 1.0), 1.3, 0.45)
    mat_flamme_coul("br_f_flamme_spectre", [(0.0, (1.0, 1.0, 1.0)), (0.35, (0.88, 0.82, 1.0)), (1.0, (0.42, 0.28, 0.90))], force=2.4, base=0.8)
    V0, F0 = E._ico(4)
    E.objet(coll, "br_f_fantome_ame", V0 * 0.15, F0, mat_pouls("br_f_ame", (0.80, 0.66, 1.0), 0.9, 2.6))
    D, Fb = _boule(6)
    flammes = []
    for k, d in enumerate(directions(26, graine, 0.7)):
        if d[2] > 0.86:
            continue
        flammes.append((d, float(rng.random()), 1 + k % 2, 0.38 + 0.36 * float(rng.random()), 0.062 + 0.030 * float(rng.random())))
    MEM["fantome"] = {"D": D, "F": Fb, "az": np.arctan2(D[:, 1], D[:, 0]), "el": np.sqrt(np.maximum(1 - D[:, 2] ** 2, 0)), "flammes": flammes}
    _fantome_vivant(coll, 0.0)
    return _bilan(coll, "fantome", t0)


# ---------- 25. le fruit du Léopard ----------
def mat_leopard():
    """Une peau dorée, couverte de rosettes noires (des anneaux brisés autour d'un cœur plus fauve)."""
    m, nt, bsdf = _principled("br_f_leopard")
    tc = nt.nodes.new("ShaderNodeTexCoord")
    vor = nt.nodes.new("ShaderNodeTexVoronoi")
    vor.inputs["Scale"].default_value = 4.6
    nt.links.new(tc.outputs["Object"], vor.inputs["Vector"])
    d = vor.outputs["Distance"]
    n1, n2 = _bruit(nt, 8.0, 3.0), _bruit(nt, 13.0, 2.0)
    dedans = E._math(nt, "ADD", 0.17, E._math(nt, "MULTIPLY", n1, 0.12))
    dehors = E._math(nt, "ADD", 0.33, E._math(nt, "MULTIPLY", n1, 0.10))
    anneau = E._math(nt, "MULTIPLY", E._math(nt, "MULTIPLY", E._math(nt, "GREATER_THAN", d, dedans), E._math(nt, "LESS_THAN", d, dehors)), E._math(nt, "GREATER_THAN", n2, 0.40))
    coeur = E._math(nt, "LESS_THAN", d, dedans)
    dore = E._mel(nt, _bruit(nt, 2.6, 3.0), (0.80, 0.42, 0.06), (1.0, 0.70, 0.20))
    fond = E._mel(nt, E._math(nt, "MULTIPLY", coeur, 0.75), dore, (0.56, 0.25, 0.03))
    nt.links.new(E._mel(nt, anneau, fond, (0.018, 0.010, 0.006)), bsdf.inputs["Base Color"])
    E._regler(bsdf, "Roughness", 0.44)
    E._regler(bsdf, "Sheen Weight", 0.7)
    E._regler(bsdf, "Coat Weight", 0.15)
    _bord(nt, bsdf, (1.0, 0.72, 0.25), 0.40)
    return m


def _leopard_vivant(coll, u, i=0):
    # il se ramasse lentement… et se détend d'un coup, comme un félin qui bondit
    c = float(cloche(u, 0.28, 0.48, 0.52, 0.58))
    rebond = math.exp(-((u - 0.62) / 0.035) ** 2) - 0.5 * math.exp(-((u - 0.70) / 0.04) ** 2)
    sz = 1 - 0.17 * c + 0.11 * rebond
    sx = 1 / math.sqrt(sz)
    for o in coll.objects:
        if o.type == "MESH":
            o.scale = (sx, sx, sz)
            o.location = (0.0, 0.0, 0.86 * (sz - 1) + 0.16 * max(0.0, rebond))


def construire_leopard(graine=137):
    t0 = time.time()
    coll = E.collection(PRE + "leopard")
    D, Fb = _boule(6)
    P = D * np.array((0.58, 0.58, 0.86))
    P[:, 0] += 0.09 * np.sin(1.9 * P[:, 2])
    P[:, :2] *= (1 - 0.10 * D[:, 2])[:, None]
    E.objet(coll, "br_f_leopard_corps", P, Fb, mat_leopard())
    ivoire = mat_uni("br_f_ivoire", (0.96, 0.92, 0.80), 0.22, vernis=0.6, lueur=(1.0, 0.95, 0.8), force=0.08)
    parts = []
    tt = np.linspace(0, 1, 14)
    for sens in (1.0, -1.0):   # les deux crocs, au pied de la queue
        pied = np.array((0.02 + sens * 0.15, -0.10, 0.72))
        Cc = pied[None, :] + np.array((sens * 0.30, -0.25, 1.0))[None, :] * (0.34 * tt)[:, None] + np.array((sens * 1.0, -0.4, 0.0))[None, :] * (0.10 * tt ** 2)[:, None]
        parts.append((*tube(Cc, 0.058 * (1 - tt) ** 0.9 + 0.003, 10), {}))
    V, Fa, _ = joindre(parts)
    E.objet(coll, "br_f_leopard_crocs", V, Fa, ivoire)
    # la queue : longue, recourbée, au bout noir
    tq = np.linspace(0, 1, 30)
    Cq = np.stack([0.06 + 0.30 * tq ** 1.6 * np.cos(2.6 * tq), 0.04 + 0.30 * tq ** 1.6 * np.sin(2.6 * tq), 0.80 + 0.50 * tq - 0.16 * tq ** 3], 1)
    Vq, Fq = tube(Cq, 0.048 * (1 - 0.45 * tq), 10)
    E.objet(coll, "br_f_leopard_queue", Vq, Fq, bpy.data.materials["br_f_leopard"])
    Vb, Fb2 = E._ico(3)
    E.objet(coll, "br_f_leopard_bout", Vb * 0.050 + Cq[-1], Fb2, mat_uni("br_f_bout_noir", (0.02, 0.012, 0.008), 0.5))
    MEM["leopard"] = {}
    _leopard_vivant(coll, 0.0)
    return _bilan(coll, "leopard", t0)


# ---------- 26. le fruit des Bulles ----------
def mat_bulle():
    """Une bulle de savon : presque rien au milieu, un arc-en-ciel qui glisse sur ses bords, deux reflets de lampe.
    (Un vide teinté + une lueur : rien n'est tiré au sort, la transparence reste nette.)"""
    m, nt = E._mat("br_f_bulle")
    sortie = nt.nodes.new("ShaderNodeOutputMaterial")
    lw = nt.nodes.new("ShaderNodeLayerWeight")
    lw.inputs["Blend"].default_value = 0.42
    face = lw.outputs["Facing"]
    t = _temps(nt)
    remous = _bruit_boucle(nt, 2.2, 2.0, t, 2.0)
    teinte = E._math(nt, "FRACT", E._math(nt, "ADD", E._math(nt, "MULTIPLY", face, 1.5), E._math(nt, "MULTIPLY", remous, 1.6)))
    arc = E._rampe(nt, [(0.0, (1.0, 0.25, 0.62)), (0.2, (1.0, 0.82, 0.22)), (0.4, (0.25, 1.0, 0.52)), (0.6, (0.22, 0.78, 1.0)), (0.8, (0.62, 0.34, 1.0)), (1.0, (1.0, 0.25, 0.62))])
    nt.links.new(teinte, arc.inputs[0])
    opacite = E._borne(nt, E._math(nt, "ADD", 0.05, E._math(nt, "MULTIPLY", E._math(nt, "POWER", face, 1.6), 0.70)))
    # les reflets : là où la surface regarde une lampe (deux taches nettes, comme sur une vraie bulle)
    geo = nt.nodes.new("ShaderNodeNewGeometry")
    reflets = None
    for (lx, ly, lz, force) in ((-0.42, -0.70, 0.58, 7.0), (0.55, -0.60, 0.58, 3.0)):
        dot = nt.nodes.new("ShaderNodeVectorMath")
        dot.operation = "DOT_PRODUCT"
        nt.links.new(geo.outputs["Normal"], dot.inputs[0])
        dot.inputs[1].default_value = (lx, ly, lz)
        tache = E._math(nt, "MULTIPLY", E._math(nt, "POWER", E._math(nt, "MAXIMUM", dot.outputs["Value"], 0.0), 260.0), force)
        reflets = tache if reflets is None else E._math(nt, "ADD", reflets, tache)
    e = nt.nodes.new("ShaderNodeEmission")
    nt.links.new(arc.outputs[0], e.inputs[0])
    nt.links.new(E._math(nt, "MULTIPLY", opacite, 1.5), e.inputs[1])
    e2 = nt.nodes.new("ShaderNodeEmission")
    e2.inputs[0].default_value = (1.0, 1.0, 1.0, 1)
    nt.links.new(reflets, e2.inputs[1])
    vide = _shader(nt, "ShaderNodeBsdfTransparent")
    nt.links.new(E._math(nt, "SUBTRACT", 1.0, opacite), vide.inputs[0])
    plus = nt.nodes.new("ShaderNodeAddShader")
    nt.links.new(vide.outputs[0], plus.inputs[0])
    nt.links.new(e.outputs[0], plus.inputs[1])
    plus2 = nt.nodes.new("ShaderNodeAddShader")
    nt.links.new(plus.outputs[0], plus2.inputs[0])
    nt.links.new(e2.outputs[0], plus2.inputs[1])
    nt.links.new(plus2.outputs[0], sortie.inputs[0])
    return m


def _bulles_vivant(coll, u, i=0):
    Pm = MEM.get("bulles")
    if Pm is None:
        return
    D, az, el = Pm["D"], Pm["az"], Pm["el"]
    r = 0.74 * (1 + 0.020 * np.sin(2 * az + 2 * PI * 2 * u) * el + 0.016 * np.sin(3 * D[:, 2] * 2.0 - 2 * PI * u))
    remplacer(coll, "br_f_bulles_bulle", D * r[:, None], Pm["F"], bpy.data.materials["br_f_bulle"])
    M = Pm["mousse"]  # (angle, rayon, hauteur, taille, tours, phase) : la mousse blanche qui tourne à l'intérieur
    ang = M[:, 0] + 2 * PI * M[:, 4] * u
    C = np.stack([M[:, 1] * np.cos(ang), M[:, 1] * np.sin(ang), M[:, 2] + 0.04 * np.sin(2 * PI * (2 * u + M[:, 5]))], 1)
    billes(coll, "br_f_bulles_mousse", C, M[:, 3] * (1 + 0.12 * np.sin(2 * PI * (3 * u + M[:, 5]))), bpy.data.materials["br_f_mousse"], M[:, 5], sub=2)
    B = Pm["petites"]  # (direction (3), phase, taille, vitesse) : les petites bulles qui s'échappent… et éclatent en étoiles
    g = (B[:, 3] + u * B[:, 5]) % 1.0
    C = B[:, :3] * (0.80 + 0.55 * g)[:, None]
    C[:, 2] += 0.45 * g ** 1.2
    vivante = g < 0.82
    billes(coll, "br_f_bulles_petites", C, np.where(vivante, B[:, 4] * (0.35 + 0.65 * g / 0.82), 1e-4), bpy.data.materials["br_f_bulle"], B[:, 3], sub=3)
    k = np.clip((g - 0.82) / 0.18, 0, 1)
    Ce, Re = [], []
    for j in range(len(B)):
        a = _norme(np.cross(B[j, :3], (0.3, 0.2, 0.9)))
        b = np.cross(B[j, :3], a)
        for d in (a, -a, b, -b, B[j, :3]):
            Ce.append(C[j] + d * 0.13 * k[j])
            Re.append(0.020 * (1 - k[j]) if not vivante[j] else 1e-4)
    billes(coll, "br_f_bulles_etoiles", np.array(Ce), np.array(Re), bpy.data.materials["br_f_etoile_bulle"], None, sub=1, doux=False)


def construire_bulles(graine=139):
    t0 = time.time()
    rng = np.random.default_rng(graine)
    coll = E.collection(PRE + "bulles")
    mat_bulle()
    mat_uni("br_f_mousse", (1.0, 1.0, 1.0), 0.85, lueur=(0.85, 0.95, 1.0), force=0.30)
    E.mat_lueur("br_f_etoile_bulle", (1.0, 0.96, 0.80), 12.0)
    D, Fb = _boule(5)
    m = 64
    ray = 0.50 * np.sqrt(rng.random(m))
    mousse = np.stack([rng.random(m) * 2 * PI, ray, -0.52 + 0.30 * rng.random(m) * (1 - ray / 0.6), 0.055 + 0.065 * rng.random(m), np.where(ray > 0.25, 1.0, 2.0), rng.random(m)], 1)
    q = 12
    Dq = directions(q, graine, 0.8)
    petites = np.concatenate([Dq, rng.random(q)[:, None], (0.070 + 0.060 * rng.random(q))[:, None], (1 + np.arange(q) % 2)[:, None].astype(np.float64)], 1)
    MEM["bulles"] = {"D": D, "F": Fb, "az": np.arctan2(D[:, 1], D[:, 0]), "el": np.sqrt(np.maximum(1 - D[:, 2] ** 2, 0)), "mousse": mousse, "petites": petites}
    _bulles_vivant(coll, 0.0)
    return _bilan(coll, "bulles", t0)


# ---------- 27. le fruit du Glissant ----------
GALET = np.array((0.80, 0.72, 0.58))


def mat_galet():
    """Un galet mouillé, d'un rose nacré ; des traits de lumière glissent dessus sans s'arrêter."""
    m, nt, bsdf = _principled("br_f_galet")
    nt.links.new(E._mel(nt, _bruit(nt, 1.3, 2.0), (0.95, 0.30, 0.50), (1.0, 0.58, 0.70)), bsdf.inputs["Base Color"])
    E._regler(bsdf, "Roughness", 0.07)
    E._regler(bsdf, "Coat Weight", 1.0)
    E._regler(bsdf, "Coat Roughness", 0.02)
    E._regler(bsdf, "Sheen Weight", 0.3)
    E._regler(bsdf, "Subsurface Weight", 0.25)
    E._regler(bsdf, "Subsurface Scale", 0.10)
    tc = nt.nodes.new("ShaderNodeTexCoord")
    sep = nt.nodes.new("ShaderNodeSeparateXYZ")
    nt.links.new(tc.outputs["Object"], sep.inputs[0])
    t = _temps(nt)
    phase = E._math(nt, "ADD", E._math(nt, "ADD", E._math(nt, "MULTIPLY", sep.outputs["Z"], 7.0), E._math(nt, "MULTIPLY", sep.outputs["X"], 2.2)), E._math(nt, "MULTIPLY", t, -2 * PI * 2))
    trait = E._math(nt, "POWER", E._math(nt, "MAXIMUM", E._math(nt, "SINE", phase), 0.0), 34.0)
    lw = nt.nodes.new("ShaderNodeLayerWeight")
    lw.inputs["Blend"].default_value = 0.3
    _coul(bsdf, "Emission Color", (1.0, 0.86, 0.92))
    nt.links.new(E._math(nt, "ADD", E._math(nt, "MULTIPLY", trait, 2.6), E._math(nt, "MULTIPLY", E._math(nt, "POWER", lw.outputs["Facing"], 2.5), 0.45)), bsdf.inputs["Emission Strength"])
    return m


def _glissant_vivant(coll, u, i=0):
    Pm = MEM.get("glissant")
    if Pm is None:
        return
    # la goutte d'eau : elle file autour du galet (trois tours par boucle), suivie d'une traîne de gouttelettes
    C, R = [], []
    for j in range(8):
        phi = 2 * PI * 3 * u - 0.13 * j - 0.02 * j * j
        d = np.array((math.cos(phi), math.sin(phi) * math.cos(0.55), math.sin(phi) * math.sin(0.55)))
        d = tourner(d[None, :], (0.0, 0.0, 1.0), 2 * PI * u)[0]          # (le plan de sa course tourne lentement lui aussi)
        ray = 0.062 * (1 - j / 8) ** 1.3 if j else 0.066
        C.append(d * GALET * (1 + (ray * 0.75) / float(np.linalg.norm(d * GALET))))
        R.append(ray)
    billes(coll, "br_f_glissant_goutte", np.array(C), np.array(R), bpy.data.materials["br_f_eau"], None, sub=3)
    B = Pm["poussiere"]  # (azimut, phase, taille, vitesse) : la poussière tombe dessus… et glisse jusqu'en bas sans s'y poser
    g = (B[:, 1] + u * B[:, 3]) % 1.0
    th = 0.12 + 2.0 * lisse(0.15, 0.80, g)
    chute = np.clip((0.15 - g) / 0.15, 0, 1)        # avant de toucher : elle tombe d'en haut
    D = np.stack([np.sin(th) * np.cos(B[:, 0]), np.sin(th) * np.sin(B[:, 0]), np.cos(th)], 1)
    C = D * GALET * 1.035
    C[:, 2] += 0.55 * chute - 0.9 * np.clip((g - 0.80) / 0.20, 0, 1) ** 1.5
    billes(coll, "br_f_glissant_poussiere", C, np.maximum(B[:, 2] * np.sin(PI * g) ** 0.4, 1e-4), bpy.data.materials["br_f_grain"], B[:, 1], sub=1, doux=False)


def construire_glissant(graine=149):
    t0 = time.time()
    rng = np.random.default_rng(graine)
    coll = E.collection(PRE + "glissant")
    galet = mat_galet()
    mat_verre("br_f_eau", (0.86, 0.95, 1.0), 1.33, 0.0, (0.80, 0.92, 1.0), 0.8, 0.30)
    E.mat_lueur("br_f_grain", (0.92, 0.86, 0.80), 1.6, par_alea=0.4)
    D, Fb = _boule(6)
    r = 1 + 0.06 * D[:, 0] - 0.05 * D[:, 1] * D[:, 2] + 0.03 * D[:, 0] * D[:, 1]
    E.objet(coll, "br_f_glissant_galet", D * GALET * r[:, None], Fb, galet)
    tq = np.linspace(0, 1, 26)
    Cq = np.stack([0.02 + 0.07 * np.sin(5.5 * tq) * tq, 0.07 * (1 - np.cos(5.5 * tq)) * tq, 0.555 + 0.30 * tq], 1)
    E.objet(coll, "br_f_glissant_queue", *tube(Cq, 0.040 * (1 - 0.6 * tq) + 0.004, 10), galet)
    m = 18
    MEM["glissant"] = {"poussiere": np.stack([rng.random(m) * 2 * PI, rng.random(m), 0.010 + 0.008 * rng.random(m), (1 + np.arange(m) % 2).astype(np.float64)], 1)}
    _glissant_vivant(coll, 0.0)
    return _bilan(coll, "glissant", t0)


# ---------- la liste ----------
F.FRUITS.update({
    "dragon": {"coll": PRE + "dragon", "construire": construire_dragon, "anim": _dragon_vivant, "teintes": {"froide": (0.30, 0.85, 1.0), "feu": (0.30, 1.0, 0.75)}, "lampes": (0.9, 0.8, 1.0), "cle": 120.0, "cible": (0.0, 0.0, 0.12), "recul": 0.86},
    "amour": {"coll": PRE + "amour", "construire": construire_amour, "anim": _amour_vivant, "teintes": {"froide": (1.0, 0.70, 0.85), "feu": (1.0, 0.40, 0.60)}, "lampes": (0.7, 0.7, 0.9), "cle": 92.0, "cible": (0.0, 0.0, 0.10), "recul": 0.90},
    "fantome": {"coll": PRE + "fantome", "construire": construire_fantome, "anim": _fantome_vivant, "teintes": {"froide": (0.70, 0.60, 1.0), "feu": (0.85, 0.70, 1.0)}, "lampes": (0.8, 0.7, 0.9), "cle": 85.0, "cible": (0.0, 0.0, -0.08), "recul": 0.98},
    "leopard": {"coll": PRE + "leopard", "construire": construire_leopard, "anim": _leopard_vivant, "teintes": {"froide": (1.0, 0.85, 0.60), "feu": (1.0, 0.55, 0.15)}, "lampes": (0.8, 0.9, 1.0), "cle": 120.0, "cible": (0.05, 0.0, 0.20), "recul": 0.98},
    "bulles": {"coll": PRE + "bulles", "construire": construire_bulles, "anim": _bulles_vivant, "teintes": {"froide": (0.55, 0.85, 1.0), "feu": (1.0, 0.60, 0.90)}, "lampes": (1.0, 1.0, 1.0), "cle": 130.0, "cible": (0.0, 0.0, 0.14), "recul": 1.02},
    "glissant": {"coll": PRE + "glissant", "construire": construire_glissant, "anim": _glissant_vivant, "teintes": {"froide": (0.80, 0.85, 1.0), "feu": (1.0, 0.60, 0.75)}, "lampes": (0.5, 0.5, 0.6), "cle": 46.0, "cible": (0.0, 0.0, 0.10), "recul": 0.92},
})
