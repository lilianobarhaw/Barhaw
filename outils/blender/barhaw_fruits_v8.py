# Les fruits du démon de Barhaw, lot 7 : six fruits INVENTÉS de plus (aucun dessin existant n'est repris).
#   · or       : un fruit d'or liquide qui coule sans jamais tomber ; des pièces d'or tournent autour ; sa queue est une
#                petite couronne de joaillier.
#   · vampire  : une goutte pourpre presque noire, deux fines ailes membraneuses repliées, une perle rouge à la pointe ;
#                de temps en temps, il bat des ailes une fois.
#   · humain   : un fruit simple et rond, couleur de miel, dans un halo de petites lumières comme des pensées ; sa
#                feuille a la forme d'un livre ouvert.
#   · papier   : un fruit en origami : des feuilles couleur crème pliées en facettes, couvertes d'écriture ; elles se
#                déplient et se replient sans arrêt, quelques pages s'envolent.
#   · couture  : un fruit en patchwork de tissus colorés, cousus à gros points ; une aiguille d'argent plantée dedans,
#                son fil qui flotte ; une couture lâche et se recoud toute seule.
#   · bison    : un fruit lourd et laineux, brun sombre, deux cornes courbes à sa base ; il souffle de la vapeur.
# Dans Blender :  import barhaw_fruits_v8 as M8 ; M8.F.construire("or") ; M8.F.tour("or")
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
VERSION = "lot7-1"
MEM = {}


def _sph(c, r, sub=3, ech=(1.0, 1.0, 1.0)):
    V0, F0 = E._ico(sub)
    return V0 * (np.asarray(ech, np.float64) * r) + np.asarray(c, np.float64), F0


def _ferme(P):
    return np.vstack([P, P[:1]])


def _studio(coll, nom, forces=(5.0, 3.0, 1.1, 4.0, 2.5), chaude=(1.0, 0.80, 0.55), froide=(0.30, 0.60, 1.0)):
    """Ce qu'un métal poli reflète : des boîtes à lumière, comme dans un studio (elles ne tournent pas, la caméra ne les voit pas).
    Leur nom contient « fond » : le tour ne les fait pas tourner ; le fruit doit donc avoir "caches": ()."""
    blanc = (0.92, 0.96, 1.0)
    for q, (c, cote, haut, coul) in enumerate((((-2.6, -3.2, 1.2), (0.55, -0.45, 0.0), (0.0, 0.0, 1.9), blanc), ((3.3, -1.6, 0.6), (0.30, 0.62, 0.0), (0.0, 0.0, 1.6), blanc),
                                              ((0.0, 0.0, 4.2), (2.4, 0.0, 0.0), (0.0, 2.4, 0.0), blanc), ((-3.2, 2.4, 0.2), (0.5, 0.6, 0.0), (0.0, 0.0, 1.4), froide), ((2.2, 3.0, -0.4), (-0.6, 0.45, 0.0), (0.0, 0.0, 1.2), chaude))):
        c, cote, haut = np.array(c), np.array(cote), np.array(haut)
        o = E.objet(coll, f"br_f_{nom}_fond_reflet_{q}", np.array([c - cote - haut, c + cote - haut, c + cote + haut, c - cote + haut]), np.array([[0, 1, 2, 3]]), E.mat_lueur(f"br_f_{nom}_reflet_{q}", coul, forces[q]), doux=False)
        try:
            o.visible_camera = False
        except Exception:
            pass


# ---------- 40. le fruit de l'Or ----------
def _or_vivant(coll, u, i=0):
    M = MEM.get("or")
    if M is None:
        return
    regler(coll, "anim_p", 0.5 + 0.5 * math.sin(2 * PI * 2 * u))
    # l'or liquide : la boule ondule lentement, de longues gouttes pendent et remontent sans jamais tomber
    D = M["D"]
    coule = 0.045 * np.sin(2 * PI * u + 4.0 * D[:, 2] + 2.0 * D[:, 0]) + 0.030 * np.sin(2 * PI * 2 * u + 5.0 * D[:, 1] - 3.0 * D[:, 2])
    r = 0.62 * (1 + coule) * (1 + 0.10 * np.maximum(-D[:, 2], 0) ** 2)
    remplacer(coll, "br_f_or_corps", D * r[:, None] * np.array((1.0, 1.0, 0.94)), M["F"], bpy.data.materials["br_f_or_liquide"])
    parts = []
    for k, (az, ray, phase) in enumerate(M["gouttes"]):
        longueur = 0.20 + 0.13 * math.sin(2 * PI * u + phase)
        s = np.linspace(0, 1, 16)
        z0 = -0.56 * math.sqrt(max(0.05, 1 - (ray / 0.62) ** 2))
        P = np.stack([np.full(16, ray * math.cos(az)), np.full(16, ray * math.sin(az)), z0 - longueur * s], 1)
        rr = 0.060 * (1 - s) ** 1.4 + 0.012 + 0.045 * np.exp(-((s - 0.86) / 0.11) ** 2)
        parts.append((*tube(P, rr, 12), {}))
    V, Fa, _ = joindre(parts)
    remplacer(coll, "br_f_or_gouttes", V, Fa, bpy.data.materials["br_f_or_liquide"])
    places = [((ray * math.cos(az), ray * math.sin(az), -0.56 * math.sqrt(max(0.05, 1 - (ray / 0.62) ** 2)) - 0.20 - 0.13 * math.sin(2 * PI * u + phase) - 0.022), (0, 0, 1.0), (0.048, 0.048, 0.056), 0.0, 0.0) for az, ray, phase in M["gouttes"]]
    V, Fa, _ = E.semer(E._ico(3), places)
    remplacer(coll, "br_f_or_bouts", V, Fa, bpy.data.materials["br_f_or_liquide"])
    # les pièces d'or : elles tournent autour de lui, et sur elles-mêmes
    Vp, Fp = M["piece"]
    parts = []
    for k, (a0, ray, z, vitesse) in enumerate(M["pieces"]):
        a = a0 + 2 * PI * u * vitesse
        c = np.array((ray * math.cos(a), ray * math.sin(a), z + 0.06 * math.sin(2 * PI * u + k)))
        axe = (math.cos(2 * PI * 2 * u + k * 1.3), math.sin(2 * PI * 2 * u + k * 1.3), 0.35 * math.sin(2 * PI * u + k))
        parts.append((pencher(Vp, axe) + c, Fp, {}))
    V, Fa, _ = joindre(parts)
    remplacer(coll, "br_f_or_pieces", V, Fa, bpy.data.materials["br_f_or_piece"])


def construire_or(graine=307):
    t0 = time.time()
    rng = np.random.default_rng(graine)
    coll = E.collection(PRE + "or")
    m, nt, bsdf = _principled("br_f_or_liquide")
    _coul(bsdf, "Base Color", (1.0, 0.70, 0.20))
    E._regler(bsdf, "Metallic", 1.0)
    E._regler(bsdf, "Roughness", 0.10)
    E._regler(bsdf, "Coat Weight", 0.6)
    _bord(nt, bsdf, (1.0, 0.62, 0.15), 0.45, 2.2, 0.35)
    mat_uni("br_f_or_piece", (1.0, 0.74, 0.24), 0.20, 1.0, lueur=(1.0, 0.65, 0.2), force=0.12)
    mat_pouls("br_f_or_rubis", (1.0, 0.05, 0.08), 1.0, 1.6)
    D, Fa = _boule(5)
    # la queue : une petite couronne de joaillier (un jonc, cinq pointes, une pierre rouge)
    parts = [(*tube(_ferme(np.stack([0.085 * np.cos(np.linspace(0, 2 * PI, 24, endpoint=False)), 0.085 * np.sin(np.linspace(0, 2 * PI, 24, endpoint=False)), np.full(24, 0.61)], 1)), 0.018, 8), {})]
    for k in range(5):
        a = k * 2 * PI / 5
        parts.append((*cristal((0.085 * math.cos(a), 0.085 * math.sin(a), 0.61), (0.25 * math.cos(a), 0.25 * math.sin(a), 1.0), 0.15, 0.024, 8, 0.55), {}))
    V, Fq, _ = joindre(parts)
    E.objet(coll, "br_f_or_couronne", V, Fq, bpy.data.materials["br_f_or_piece"])
    E.objet(coll, "br_f_or_pierre", *_sph((0.0, 0.0, 0.66), 0.045, 3), bpy.data.materials["br_f_or_rubis"])
    _studio(coll, "or", chaude=(1.0, 0.75, 0.40), froide=(1.0, 0.85, 0.60))
    # une pièce : un disque à bord relevé
    piece = tour_de([0.0, 0.058, 0.070, 0.070, 0.058, 0.0], [0.006, 0.006, 0.010, -0.010, -0.006, -0.006], 22)
    n = 11
    MEM["or"] = {"D": D, "F": Fa, "piece": piece,
                 "gouttes": [(k * 2 * PI / 5 + 0.4, 0.20 + 0.16 * (k % 2), k * 1.7) for k in range(5)],
                 "pieces": np.stack([rng.random(n) * 2 * PI, 0.86 + 0.20 * rng.random(n), rng.uniform(-0.45, 0.55, n), np.where(np.arange(n) % 2 == 0, 1.0, 2.0)], 1)}
    _or_vivant(coll, 0.0)
    return _bilan(coll, "or", t0)


# ---------- 41. le fruit du Vampire ----------
def _profil_goutte(n=60, rayon=0.52, haut=0.80):
    t = np.linspace(0, PI, n)
    return rayon * np.sin(t) * np.sin(t / 2) ** 1.1 / 0.77, haut * np.cos(t) * (1 + 0.10 * np.cos(t)) + 0.04


def _aile(sens, ouvre):
    """Une aile membraneuse : quatre doigts en éventail depuis l'épaule ; ouvre : 0 (repliée le long du corps) à 1 (grande ouverte)."""
    racine = np.array((sens * 0.33, 0.08, 0.30))
    nb, pas = 4, 9
    ang0 = -1.25 + 0.95 * ouvre                 # l'angle du premier doigt (depuis l'horizontale, vers le dehors)
    ecart = 0.34 + 1.10 * ouvre                 # l'éventail entre le premier et le dernier doigt (repliée, elle reste entrouverte)
    longueurs = (0.98, 0.92, 0.80, 0.62)
    f = np.linspace(0, nb - 1, (nb - 1) * pas + 1)          # d'un doigt à l'autre
    ang = ang0 + ecart * f / (nb - 1)
    longueur = np.interp(f, np.arange(nb), longueurs) * (1 - 0.20 * np.abs(np.sin(PI * f)) ** 0.8)   # la membrane se creuse entre deux doigts
    recul = 0.22 * (1 - ouvre)                  # repliée, l'aile se couche contre le dos
    s = np.linspace(0, 1, 10)
    sens_des_doigts = np.stack([sens * np.cos(ang), recul * 0.6 + 0.10 * np.sin(PI * f / (nb - 1)), np.sin(ang)], 1)
    P = racine[None, None, :] + s[:, None, None] * longueur[None, :, None] * sens_des_doigts[None, :, :]
    membrane = surface(P, boucle=False)
    os_ = [(*tube(P[:, j * pas], 0.014 * (1 - 0.6 * s) + 0.003, 6), {}) for j in range(nb)]
    return membrane, os_


def _vampire_vivant(coll, u, i=0):
    if "vampire" not in MEM:
        return
    regler(coll, "anim_p", battement(u, 3))
    # de temps en temps, il bat des ailes une fois (deux fois par boucle)
    x = (u * 2 + 0.44) % 1.0                    # (grandes ouvertes quand il est de face, puis de dos)
    ouvre = cloche(x, 0.30, 0.42, 0.46, 0.66) ** 0.8
    peaux, osses = [], []
    for sens in (-1.0, 1.0):
        (Vm, Fm), os_ = _aile(sens, ouvre)
        peaux.append((Vm, Fm, {}))
        osses += os_
    V, Fa, _ = joindre(peaux)
    remplacer(coll, "br_f_vampire_membranes", V, Fa, bpy.data.materials["br_f_membrane"])
    V, Fa, _ = joindre(osses)
    remplacer(coll, "br_f_vampire_doigts", V, Fa, bpy.data.materials["br_f_vampire_os"])
    Gr = MEM["vampire"]["etincelles"]
    a = Gr[:, 0] + 2 * PI * u
    C = np.stack([Gr[:, 1] * np.cos(a), Gr[:, 1] * np.sin(a), Gr[:, 2] + 0.05 * np.sin(2 * PI * (u + Gr[:, 3]))], 1)
    billes(coll, "br_f_vampire_etincelles", C, 0.008 + 0.010 * np.sin(2 * PI * (2 * u + Gr[:, 3])) ** 2, bpy.data.materials["br_f_perle_sang"], Gr[:, 3], sub=1, doux=False)


def construire_vampire(graine=311):
    t0 = time.time()
    rng = np.random.default_rng(graine)
    coll = E.collection(PRE + "vampire")
    m, nt, bsdf = _principled("br_f_pourpre")
    nt.links.new(E._mel(nt, _bruit(nt, 2.2, 3.0), (0.035, 0.004, 0.03), (0.16, 0.012, 0.11)), bsdf.inputs["Base Color"])
    E._regler(bsdf, "Roughness", 0.12)
    E._regler(bsdf, "Coat Weight", 1.0)
    E._regler(bsdf, "Coat Roughness", 0.04)
    _bord(nt, bsdf, (0.90, 0.10, 0.40), 0.7, 2.2, 0.35)
    mm, nt2, b2 = _principled("br_f_membrane")
    _coul(b2, "Base Color", (0.20, 0.01, 0.06))
    E._regler(b2, "Roughness", 0.45)
    E._regler(b2, "Transmission Weight", 0.35)
    _bord(nt2, b2, (1.0, 0.10, 0.20), 0.9, 1.6, 0.5)
    mat_uni("br_f_vampire_os", (0.05, 0.005, 0.03), 0.3, 0.0, vernis=0.6, lueur=(0.8, 0.05, 0.2), force=0.25)
    mat_pouls("br_f_perle_sang", (1.0, 0.03, 0.06), 1.4, 2.4)
    r, z = _profil_goutte()
    E.objet(coll, "br_f_vampire_goutte", *tour_de(r, z, 72), m)
    E.objet(coll, "br_f_vampire_perle", *_sph((0.0, 0.0, float(z.max()) + 0.035), 0.062, 3), bpy.data.materials["br_f_perle_sang"])
    n = 14
    MEM["vampire"] = {"etincelles": np.stack([rng.random(n) * 2 * PI, 0.75 + 0.35 * rng.random(n), rng.uniform(-0.6, 0.7, n), rng.random(n)], 1)}
    _vampire_vivant(coll, 0.0)
    return _bilan(coll, "vampire", t0)


# ---------- 42. le fruit de l'Humain ----------
def _humain_vivant(coll, u, i=0):
    M = MEM.get("humain")
    if M is None:
        return
    regler(coll, "anim_p", 0.5 + 0.5 * math.sin(2 * PI * 2 * u))
    # le halo : de petites lumières tournent autour de lui, comme des pensées ; elles s'allument chacune leur tour
    L = M["lumieres"]
    a = L[:, 0] + 2 * PI * u * L[:, 4]
    C = np.stack([L[:, 1] * np.cos(a), L[:, 1] * np.sin(a), L[:, 2] + 0.05 * np.sin(2 * PI * (u + L[:, 3]))], 1)
    eclat = 0.35 + 0.65 * np.sin(PI * ((u * 3 + L[:, 3]) % 1.0)) ** 6
    billes(coll, "br_f_humain_pensees", C, 0.010 + 0.022 * eclat, bpy.data.materials["br_f_pensee"], L[:, 3], sub=2)
    # un fil de lumière relie quelques pensées voisines (une idée qui se forme)
    proches = np.argsort(np.linalg.norm(C - C[0], axis=1))[:5]
    remplacer(coll, "br_f_humain_fil", *tube(C[proches], 0.0030, 5), bpy.data.materials["br_f_fil_pensee"], doux=False)
    # les pages du livre ouvert respirent
    ouv = 0.62 + 0.10 * math.sin(2 * PI * u)
    parts = []
    for sens in (-1.0, 1.0):
        s = np.linspace(0, 1, 10)[:, None]
        t = np.linspace(-0.5, 0.5, 6)[None, :]
        larg = 0.26 * s
        P = np.stack([sens * (larg * math.cos(ouv)) + 0 * t, t * 0.30 + 0 * s, 0.80 + larg * math.sin(ouv) + 0.05 * np.sin(PI * s) + 0 * t], -1) + np.array((0.10, 0.0, 0.0))
        parts.append((*surface(P, boucle=False), {}))
    V, Fa, _ = joindre(parts)
    remplacer(coll, "br_f_humain_livre", V, Fa, bpy.data.materials["br_f_feuille_livre"])


def construire_humain(graine=313):
    t0 = time.time()
    rng = np.random.default_rng(graine)
    coll = E.collection(PRE + "humain")
    m, nt, bsdf = _principled("br_f_miel")
    nt.links.new(E._mel(nt, _bruit(nt, 1.6, 3.0), (0.86, 0.46, 0.08), (1.0, 0.72, 0.24)), bsdf.inputs["Base Color"])
    E._regler(bsdf, "Roughness", 0.20)
    E._regler(bsdf, "Coat Weight", 0.9)
    E._regler(bsdf, "Subsurface Weight", 0.45)
    E._regler(bsdf, "Subsurface Scale", 0.12)
    try:
        bsdf.inputs["Subsurface Radius"].default_value = (1.0, 0.55, 0.20)
    except Exception:
        pass
    _bord(nt, bsdf, (1.0, 0.70, 0.25), 0.40, 2.2, 0.35)
    mat_pouls("br_f_pensee", (1.0, 0.86, 0.55), 1.6, 2.0)
    E.mat_lueur("br_f_fil_pensee", (1.0, 0.80, 0.45), 1.2)
    mat_uni("br_f_feuille_livre", (0.20, 0.48, 0.16), 0.5, 0.0, lueur=(0.5, 0.9, 0.35), force=0.15)
    brun = mat_uni("br_f_queue_brune", (0.20, 0.10, 0.04), 0.6, 0.0)
    # un fruit simple et rond : un creux en haut, un peu plus large aux épaules
    t = np.linspace(0, PI, 60)
    rr = 0.66 * np.sin(t) ** 0.9 * (1 + 0.07 * np.cos(t))
    zz = 0.60 * np.cos(t) - 0.10 * np.exp(-(t / 0.34) ** 2) + 0.02 * np.exp(-((t - PI) / 0.3) ** 2)
    E.objet(coll, "br_f_humain_corps", *tour_de(rr, zz, 72), m)
    s = np.linspace(0, 1, 14)[:, None]
    Pq = np.array((0.0, 0.0, 0.46)) + s * np.array((0.0, 0.0, 0.34)) + (s ** 2) * np.array((0.10, 0.0, 0.02))
    E.objet(coll, "br_f_humain_queue", *tube(Pq, 0.030 * (1 - 0.3 * s[:, 0]), 8), brun)
    n = 34
    MEM["humain"] = {"lumieres": np.stack([rng.random(n) * 2 * PI, 0.84 + 0.30 * rng.random(n), rng.uniform(-0.55, 0.75, n), rng.random(n), np.where(rng.random(n) < 0.5, 1.0, -1.0)], 1)}
    _humain_vivant(coll, 0.0)
    return _bilan(coll, "humain", t0)


# ---------- 43. le fruit du Papier ----------
def mat_papier_ecrit():
    """Un papier crème couvert de lignes d'écriture (des traits d'encre interrompus, rangés en lignes)."""
    m, nt, bsdf = _principled("br_f_papier_ecrit")
    tc = nt.nodes.new("ShaderNodeTexCoord")
    sep = nt.nodes.new("ShaderNodeSeparateXYZ")
    nt.links.new(tc.outputs["Object"], sep.inputs[0])
    ligne = E._math(nt, "POWER", E._math(nt, "ABSOLUTE", E._math(nt, "SINE", E._math(nt, "MULTIPLY", sep.outputs["Z"], 46.0))), 10.0)
    mots = E._math(nt, "GREATER_THAN", _bruit(nt, 34.0, 2.0), 0.47)
    encre = E._math(nt, "MULTIPLY", E._math(nt, "MULTIPLY", ligne, mots), 0.85)
    creme = E._mel(nt, _bruit(nt, 3.0, 3.0), (0.86, 0.78, 0.60), (0.98, 0.93, 0.80))
    nt.links.new(E._mel(nt, encre, creme, (0.10, 0.06, 0.04)), bsdf.inputs["Base Color"])
    E._regler(bsdf, "Roughness", 0.75)
    E._regler(bsdf, "Sheen Weight", 0.3)
    _coul(bsdf, "Emission Color", (1.0, 0.90, 0.70))
    E._regler(bsdf, "Emission Strength", 0.05)
    return m


def _papier_vivant(coll, u, i=0):
    M = MEM.get("papier")
    if M is None:
        return
    # les facettes se déplient et se replient : chacune se soulève et pivote autour d'une arête, à son tour
    V0, Fa, N, phases = M["V"], M["F"], M["N"], M["phases"]
    Vs, Fs = [], []
    for k, f in enumerate(Fa):
        P = V0[f]
        ouv = cloche((u * 2 + phases[k]) % 1.0, 0.05, 0.30, 0.45, 0.80)
        axe = _norme(P[1] - P[0])
        Q = P[0] + tourner(P - P[0], axe, -0.85 * ouv)        # elle pivote autour de sa première arête
        Vs.append(Q + N[k] * (0.012 + 0.05 * ouv))
        Fs.append((3 * k, 3 * k + 1, 3 * k + 2))
    remplacer(coll, "br_f_papier_facettes", np.concatenate(Vs), np.array(Fs, np.int64), bpy.data.materials["br_f_papier_ecrit"], doux=False)
    # quelques pages s'envolent : elles tournent autour de lui en battant
    parts = []
    for k, (a0, ray, z, ph) in enumerate(M["pages"]):
        a = a0 + 2 * PI * u
        c = np.array((ray * math.cos(a), ray * math.sin(a), z + 0.10 * math.sin(2 * PI * (u + ph))))
        s = np.linspace(-1, 1, 7)[:, None]
        t = np.linspace(-1, 1, 5)[None, :]
        pli = 0.05 * np.sin(PI * s) * math.sin(2 * PI * (3 * u + ph)) + 0.03 * s ** 2
        P = np.stack([s * 0.085 + 0 * t, t * 0.12 + 0 * s, pli + 0 * t], -1)
        axe = _norme((math.cos(a + ph * 6), math.sin(a + ph * 6), 0.6 + 0.4 * math.sin(2 * PI * (2 * u + ph))))
        V, Fq = surface(P, boucle=False)
        parts.append((pencher(V, axe) + c, Fq, {}))
    V, Fq, _ = joindre(parts)
    remplacer(coll, "br_f_papier_pages", V, Fq, bpy.data.materials["br_f_papier_ecrit"], doux=False)


def construire_papier(graine=317):
    t0 = time.time()
    rng = np.random.default_rng(graine)
    coll = E.collection(PRE + "papier")
    mat_papier_ecrit()
    # le corps : une boule à facettes (un pliage), une boule plus sombre dessous (ce qu'on voit quand une facette se soulève)
    V0, Fa = E._ico(2)
    V0 = V0 / np.linalg.norm(V0, axis=1, keepdims=True) * np.array((0.66, 0.66, 0.62))
    N = np.array([_norme(np.cross(V0[f[1]] - V0[f[0]], V0[f[2]] - V0[f[0]])) for f in Fa])
    N = np.where(((N * V0[Fa].mean(1)).sum(1) < 0)[:, None], -N, N)
    E.objet(coll, "br_f_papier_coeur", *_sph((0.0, 0.0, 0.0), 0.56, 3, (1.0, 1.0, 0.94)), mat_uni("br_f_papier_ombre", (0.30, 0.22, 0.12), 0.8, 0.0, lueur=(1.0, 0.75, 0.40), force=0.25))
    # la queue : un petit cornet de papier plié
    E.objet(coll, "br_f_papier_queue", *cristal((0.0, 0.0, 0.58), (0.12, 0.0, 1.0), 0.30, 0.05, 4, 0.3), bpy.data.materials["br_f_papier_ecrit"], doux=False)
    n = 7
    MEM["papier"] = {"V": V0, "F": Fa, "N": N, "phases": rng.random(len(Fa)),
                     "pages": np.stack([rng.random(n) * 2 * PI, 0.92 + 0.20 * rng.random(n), rng.uniform(-0.45, 0.65, n), rng.random(n)], 1)}
    _papier_vivant(coll, 0.0)
    return _bilan(coll, "papier", t0)


# ---------- 44. le fruit de la Couture ----------
TISSUS = [(0.82, 0.10, 0.12), (0.10, 0.32, 0.78), (0.98, 0.72, 0.10), (0.12, 0.60, 0.30), (0.92, 0.36, 0.60), (0.48, 0.20, 0.70), (0.95, 0.48, 0.10), (0.10, 0.62, 0.66)]


def mat_patchwork():
    """Des pièces de tissu de toutes les couleurs (« alea » : le numéro de la pièce, de 0 à 1 ; « long » : 1 sur la couture)."""
    m, nt, bsdf = _principled("br_f_patchwork")
    rampe = E._rampe(nt, [(k / len(TISSUS), c) for k, c in enumerate(TISSUS)])     # (chaque couleur commence à k / 8)
    rampe.color_ramp.interpolation = "CONSTANT"
    nt.links.new(E._attr(nt, "alea"), rampe.inputs[0])
    trame = E._math(nt, "MULTIPLY", E._math(nt, "ADD", 0.82, E._math(nt, "MULTIPLY", _bruit(nt, 60.0, 2.0), 0.36)), 1.0)
    tissu = E._mel(nt, 1.0, rampe.outputs[0], trame, mode="MULTIPLY")
    nt.links.new(E._mel(nt, E._borne(nt, E._attr(nt, "long")), tissu, (0.05, 0.03, 0.03)), bsdf.inputs["Base Color"])
    E._regler(bsdf, "Roughness", 0.85)
    E._regler(bsdf, "Sheen Weight", 0.5)
    b = _bruit(nt, 70.0, 2.0)
    bosse = nt.nodes.new("ShaderNodeBump")
    bosse.inputs["Strength"].default_value = 0.35
    bosse.inputs["Distance"].default_value = 0.008
    nt.links.new(b, bosse.inputs["Height"])
    nt.links.new(bosse.outputs[0], bsdf.inputs["Normal"])
    return m


def _couture_vivante(coll, u, i=0):
    M = MEM.get("couture")
    if M is None:
        return
    # les gros points blancs ; une couture lâche puis se recoud toute seule, point après point (deux fois par boucle)
    quelle = int(u * 2) % 2
    f = (u * 2) % 1.0
    lache = cloche(f, 0.05, 0.20, 0.35, 0.90)                 # 1 : la couture est défaite
    parts = []
    for k, (a, b, couture, rang, total) in enumerate(M["points"]):
        if couture == M["laches"][quelle]:
            refait = lisse(0.35, 0.90, f) * total             # combien de points sont déjà recousus
            if lache > 0.02 and rang >= refait and f > 0.12:
                continue
        parts.append((*tube(np.stack([a, (a + b) / 2 * 1.012, b]), 0.0085, 6), {}))
    if parts:
        V, Fa, _ = joindre(parts)
        remplacer(coll, "br_f_couture_points", V, Fa, bpy.data.materials["br_f_fil_blanc"])
    # le fil qui flotte, depuis le chas de l'aiguille
    s = np.linspace(0, 1, 40)
    chas = M["chas"]
    P = chas[None, :] + np.stack([0.50 * s + 0.08 * np.sin(2 * PI * (1.5 * s - u)) * s, 0.10 * np.sin(2 * PI * (s - 2 * u)) * s, 0.16 * np.sin(PI * s) + 0.07 * np.sin(2 * PI * (2 * s - u)) * s], 1)
    remplacer(coll, "br_f_couture_fil", *tube(P, 0.0075, 6), bpy.data.materials["br_f_fil_blanc"])


def construire_couture(graine=331):
    t0 = time.time()
    rng = np.random.default_rng(graine)
    coll = E.collection(PRE + "couture")
    mat_patchwork()
    mat_uni("br_f_fil_blanc", (0.95, 0.95, 0.92), 0.6, 0.0, lueur=(1.0, 1.0, 0.95), force=0.35)
    argent = mat_uni("br_f_argent", (0.86, 0.88, 0.92), 0.12, 1.0, vernis=1.0, lueur=(0.7, 0.85, 1.0), force=0.10)
    # le corps : une boule un peu molle, découpée en pièces de tissu (chaque point appartient à la graine la plus proche)
    D, Fa = _boule(6)
    S = directions(15, graine, 0.5)
    prox = D @ S.T
    ordre = np.argsort(-prox, axis=1)
    piece, voisine = ordre[:, 0], ordre[:, 1]
    ecart = np.take_along_axis(prox, ordre[:, :1], 1)[:, 0] - np.take_along_axis(prox, ordre[:, 1:2], 1)[:, 0]
    couture = np.clip(1 - ecart / 0.030, 0, 1)                # 1 : sur la couture
    r = 0.66 * (1 - 0.035 * couture ** 2 + 0.02 * E.onde(D * 2.0, 1.0))      # les coutures creusent un peu le tissu
    V = D * r[:, None] * np.array((1.0, 1.0, 0.93))
    E.objet(coll, "br_f_couture_corps", V, Fa, bpy.data.materials["br_f_patchwork"], {"alea": (piece % len(TISSUS) + 0.5) / len(TISSUS), "long": couture})
    # les gros points : de petits fils blancs en travers de chaque couture, entre deux pièces voisines
    points, coutures = [], {}
    for i in range(len(S)):
        for j in range(i + 1, len(S)):
            if S[i] @ S[j] < 0.25:
                continue
            mil = _norme(S[i] + S[j])
            le_long = _norme(np.cross(S[i] - S[j], mil))
            travers = _norme(S[i] - S[j])
            serie = []
            for tau in np.linspace(-0.55, 0.55, 12):
                p = _norme(mil + le_long * tau)
                pr = S @ p
                o2 = np.argsort(-pr)[:2]
                if set(o2.tolist()) != {i, j} or abs(pr[i] - pr[j]) > 0.02:
                    continue
                a, b = _norme(p + travers * 0.055), _norme(p - travers * 0.055)
                serie.append((a * 0.664 * np.array((1.0, 1.0, 0.93)), b * 0.664 * np.array((1.0, 1.0, 0.93))))
            if len(serie) >= 3:
                coutures[len(coutures)] = serie
    for c, serie in coutures.items():
        for rang, (a, b) in enumerate(serie):
            points.append((a, b, c, rang, len(serie)))
    # deux coutures bien visibles (les plus longues) lâcheront à tour de rôle
    longues = sorted(coutures, key=lambda c: -len(coutures[c]))[:2] if coutures else [0, 0]
    # l'aiguille d'argent, plantée de biais ; son chas
    axe = _norme((0.45, -0.25, 1.0))
    pied = axe * 0.45
    s = np.linspace(0, 1, 16)
    E.objet(coll, "br_f_couture_aiguille", *tube(pied[None, :] + axe[None, :] * (0.62 * s)[:, None], 0.020 * (0.35 + 0.65 * np.sin(PI * (0.12 + 0.88 * s)) ** 0.5), 8), argent)
    chas = pied + axe * 0.66
    a = np.linspace(0, 2 * PI, 16, endpoint=False)
    cote = _norme(np.cross(axe, (0.0, 1.0, 0.0)))
    E.objet(coll, "br_f_couture_chas", *tube(_ferme(chas[None, :] + 0.030 * np.cos(a)[:, None] * cote[None, :] + 0.052 * np.sin(a)[:, None] * axe[None, :]), 0.009, 6), argent)
    MEM["couture"] = {"points": points, "laches": longues if len(longues) == 2 else [longues[0], longues[0]], "chas": chas}
    _couture_vivante(coll, 0.0)
    return _bilan(coll, "couture", t0)


# ---------- 45. le fruit du Bison ----------
def _corne(sens, n=22):
    s = np.linspace(0, 1, n)
    P = np.stack([sens * (0.46 + 0.36 * np.sin(PI * 0.55 * s)), -0.10 + 0.06 * s, -0.36 + 0.10 * s + 0.50 * s ** 2.0], 1)
    return P, 0.105 * (1 - s) ** 0.8 + 0.008, s


def _bison_vivant(coll, u, i=0):
    M = MEM.get("bison")
    if M is None:
        return
    # il souffle de la vapeur par moments (deux fois par boucle), comme un bison en hiver
    x = (u * 2) % 1.0
    souffle = cloche(x, 0.10, 0.22, 0.40, 0.75)
    fl = []
    for sens in (-1.0, 1.0):
        fl.append(_flamme((sens * 0.13, -0.60, -0.20), 0.10 + 0.42 * souffle, 0.02 + 0.07 * souffle, 0.6 + sens, u, penche=(sens * 0.10, -0.30 * souffle)))
    V, Fa, A = joindre(fl)
    remplacer(coll, "br_f_bison_vapeur", V, Fa, bpy.data.materials["br_f_vapeur_bison"], A)
    # il respire : le corps gonfle un peu avant de souffler
    gonfle = 1 + 0.03 * cloche(x, 0.0, 0.10, 0.14, 0.40)
    remplacer(coll, "br_f_bison_corps", M["V"] * gonfle, M["F"], bpy.data.materials["br_f_laine"])
    remplacer(coll, "br_f_bison_boucles", M["Vb"] * gonfle, M["Fb"], bpy.data.materials["br_f_laine"])


def construire_bison(graine=337):
    t0 = time.time()
    rng = np.random.default_rng(graine)
    coll = E.collection(PRE + "bison")
    m, nt, bsdf = _principled("br_f_laine")
    nt.links.new(E._mel(nt, _bruit(nt, 7.0, 4.0), (0.07, 0.035, 0.018), (0.26, 0.14, 0.07)), bsdf.inputs["Base Color"])
    E._regler(bsdf, "Roughness", 0.9)
    E._regler(bsdf, "Sheen Weight", 0.8)
    _bord(nt, bsdf, (1.0, 0.62, 0.30), 0.30, 2.0, 0.4)
    mh, nth, bh = _principled("br_f_corne_bison")
    nth.links.new(E._mel(nth, E._attr(nth, "long"), (0.10, 0.07, 0.05), (0.92, 0.86, 0.72)), bh.inputs["Base Color"])
    E._regler(bh, "Roughness", 0.25)
    E._regler(bh, "Coat Weight", 0.6)
    mat_flamme_coul("br_f_vapeur_bison", [(0.0, (0.95, 0.97, 1.0)), (0.5, (0.75, 0.82, 0.92)), (1.0, (0.55, 0.62, 0.72))], force=0.8, base=0.35)
    # un corps lourd, plus large en bas, une bosse sur le dos
    D, Fa = _boule(5)
    z = D[:, 2]
    r = 0.62 * (1 + 0.16 * np.maximum(-z, 0) + 0.10 * np.exp(-((z - 0.55) / 0.35) ** 2) * np.maximum(D[:, 1], 0)) * (1 + 0.03 * E.onde(D * 3.0, 2.0))
    V = D * r[:, None] * np.array((1.0, 0.96, 0.92))
    # la laine : de grosses boucles serrées, partout
    Db = directions(620, graine, 0.5)
    zb = Db[:, 2]
    rb = 0.62 * (1 + 0.16 * np.maximum(-zb, 0) + 0.10 * np.exp(-((zb - 0.55) / 0.35) ** 2) * np.maximum(Db[:, 1], 0))
    places = [(Db[k] * rb[k] * np.array((1.0, 0.96, 0.92)) * 0.985, Db[k], (0.055 + 0.03 * rng.random(),) * 2 + (0.045 + 0.02 * rng.random(),), 0.0, rng.random()) for k in range(len(Db))]
    Vb, Fb, _ = E.semer(E._ico(2), places)
    # les deux cornes courbes, à sa base ; la queue, courte et épaisse
    for k, sens in enumerate((-1.0, 1.0)):
        P, rr, s = _corne(sens)
        Vc, Fc = tube(P, rr, 14)
        E.objet(coll, f"br_f_bison_corne_{k}", Vc, Fc, mh, {"long": np.repeat(s, 14)})
    s = np.linspace(0, 1, 10)[:, None]
    Pq = np.array((0.0, 0.0, 0.55)) + s * np.array((0.0, 0.0, 0.22)) + (s ** 2) * np.array((0.08, 0.0, 0.0))
    E.objet(coll, "br_f_bison_queue", *tube(Pq, 0.05 * (1 - 0.4 * s[:, 0]), 8), mat_uni("br_f_queue_bison", (0.10, 0.06, 0.03), 0.7, 0.0))
    MEM["bison"] = {"V": V, "F": Fa, "Vb": Vb, "Fb": Fb}
    _bison_vivant(coll, 0.0)
    return _bilan(coll, "bison", t0)


# ---------- la liste ----------
F.FRUITS.update({
    "or": {"coll": PRE + "or", "construire": construire_or, "anim": _or_vivant, "caches": (), "teintes": {"froide": (1.0, 0.85, 0.60), "feu": (1.0, 0.60, 0.20)}, "lampes": (0.7, 0.7, 0.8), "cle": 70.0, "cible": (0.0, 0.0, 0.0), "recul": 1.10},
    "vampire": {"coll": PRE + "vampire", "construire": construire_vampire, "anim": _vampire_vivant, "teintes": {"froide": (0.70, 0.40, 1.0), "feu": (1.0, 0.15, 0.25)}, "lampes": (1.1, 1.1, 1.0), "cle": 130.0, "cible": (0.0, 0.0, 0.14), "recul": 1.16},
    "humain": {"coll": PRE + "humain", "construire": construire_humain, "anim": _humain_vivant, "teintes": {"froide": (0.80, 0.85, 1.0), "feu": (1.0, 0.70, 0.35)}, "lampes": (0.6, 0.6, 0.8), "cle": 54.0, "cible": (0.0, 0.0, 0.12), "recul": 1.10},
    "papier": {"coll": PRE + "papier", "construire": construire_papier, "anim": _papier_vivant, "teintes": {"froide": (0.75, 0.85, 1.0), "feu": (1.0, 0.75, 0.45)}, "lampes": (0.5, 0.5, 0.7), "cle": 40.0, "cible": (0.0, 0.0, 0.08), "recul": 1.10},
    "couture": {"coll": PRE + "couture", "construire": construire_couture, "anim": _couture_vivante, "teintes": {"froide": (0.75, 0.85, 1.0), "feu": (1.0, 0.70, 0.45)}, "lampes": (0.7, 0.7, 0.8), "cle": 66.0, "cible": (0.06, 0.0, 0.12), "recul": 1.10},
    "bison": {"coll": PRE + "bison", "construire": construire_bison, "anim": _bison_vivant, "teintes": {"froide": (0.70, 0.80, 1.0), "feu": (1.0, 0.60, 0.30)}, "lampes": (1.1, 1.1, 1.0), "cle": 130.0, "cible": (0.0, 0.0, 0.04), "recul": 1.12},
})
