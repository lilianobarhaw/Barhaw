# Les fruits du démon de Barhaw, lot 8 : les cinq derniers fruits INVENTÉS (aucun dessin existant n'est repris).
#   · assemblage : un fruit fait de pièces mécaniques imbriquées (plaques, engrenages, rivets) qui se démontent et se
#                  remontent en tournant ; de la vapeur fuit par les joints.
#   · nue        : une nuée noire roulée en boule, d'où dépassent une queue de serpent et des rayures de tigre ; un
#                  éclair violet court à l'intérieur.
#   · ame        : un cocon de soie dorée ; dedans, une petite flamme bleue bouge comme un être vivant ; parfois elle
#                  sort, fait un tour, et revient.
#   · clone      : une grappe de petits fruits identiques serrés les uns contre les autres ; de temps en temps l'un
#                  d'eux se dédouble, et le nouveau trouve sa place.
#   · vision     : une lanterne magique en forme de fruit : une sphère de verre dépoli couleur de miel, où défilent des
#                  images lumineuses qu'elle projette autour d'elle.
# Dans Blender :  import barhaw_fruits_v9 as N9 ; N9.F.construire("ame") ; N9.F.tour("ame")
import bpy, math, os, time
import numpy as np
import barhaw_fruit_essai as E
import barhaw_fruits_v1 as F
import barhaw_fruits_v2 as G
import barhaw_fruits_v3 as H
import barhaw_fruits_v4 as I4
import barhaw_fruits_v5 as J5
import barhaw_fruits_v7 as L7
import barhaw_fruits_v8 as M8

PI = math.pi
tube, joindre, directions, remplacer, _flamme, _eclair = F.tube, F.joindre, F.directions, F.remplacer, F._flamme, F._eclair
_temps, _bruit, _bruit_boucle = F._temps, F._bruit, F._bruit_boucle
_principled, _coul, _pouls, regler, billes, pencher, tourner = G._principled, G._coul, G._pouls, G.regler, G.billes, G.pencher, G.tourner
battement, mat_uni, _bilan = G.battement, G.mat_uni, G._bilan
lisse, cloche, surface, tour_de, mat_pouls, mat_flamme_coul = H.lisse, H.cloche, H.surface, H.tour_de, H.mat_pouls, H.mat_flamme_coul
_norme, _boule, _bord = I4._norme, I4._boule, J5._bord
_sph, _ferme, _studio, _arc2 = M8._sph, M8._ferme, M8._studio, L7._arc2
PRE = F.PREFIXE
VERSION = "lot8-5"
MEM = {}


# ---------- 46. le fruit de l'Assemblage ----------
def _icosaedre():
    """Vingt faces en triangle, un sommet en haut et un en bas (toujours dans le même ordre, dans Blender comme ailleurs)."""
    z, r = 1 / math.sqrt(5), 2 / math.sqrt(5)
    V = [(0.0, 0.0, 1.0)] + [(r * math.cos(k * 2 * PI / 5), r * math.sin(k * 2 * PI / 5), z) for k in range(5)]
    V += [(r * math.cos((k + 0.5) * 2 * PI / 5), r * math.sin((k + 0.5) * 2 * PI / 5), -z) for k in range(5)] + [(0.0, 0.0, -1.0)]
    Fa = []
    for k in range(5):
        a, b, c, d = 1 + k, 1 + (k + 1) % 5, 6 + k, 6 + (k + 1) % 5
        Fa += [(0, a, b), (a, c, b), (b, c, d), (11, d, c)]
    return np.array(V), np.array(Fa)


def _trois_couleurs(Fa):
    """Une couleur (0, 1 ou 2) par face : deux faces voisines n'ont jamais la même."""
    n = len(Fa)
    voisins = [[j for j in range(n) if j != i and len(set(Fa[i]) & set(Fa[j])) == 2] for i in range(n)]
    coul = [-1] * n

    def pose(i):
        if i == n:
            return True
        for c in ((i + 0) % 3, (i + 1) % 3, (i + 2) % 3):
            if all(coul[j] != c for j in voisins[i]):
                coul[i] = c
                if pose(i + 1):
                    return True
        coul[i] = -1
        return False
    pose(0)
    return coul


def _engrenage(rayon, dents, epais, trou=0.35):
    """Une roue dentée couchée à plat (autour de l'axe vertical) : son tour, ses deux faces, son moyeu. Renvoie V, F (quadrilatères)."""
    n = dents * 4
    a = np.arange(n) * 2 * PI / n
    r = rayon * np.where((np.arange(n) % 4) < 2, 1.0, 0.78)
    dehors = np.stack([r * np.cos(a), r * np.sin(a)], 1)
    dedans = np.stack([rayon * trou * np.cos(a), rayon * trou * np.sin(a)], 1)
    anneau = lambda P2, z: np.concatenate([P2, np.full((n, 1), z)], 1)
    # quatre couronnes de points (dehors haut, dehors bas, dedans bas, dedans haut), puis on revient à la première
    return surface(np.stack([anneau(dehors, epais), anneau(dehors, -epais), anneau(dedans, -epais), anneau(dedans, epais), anneau(dehors, epais)], 0), boucle=True)


def _plaque(P3, n=5, retrait=0.90, dedans=0.615, dehors=0.675):
    """Une plaque bombée posée sur un triangle de la boule (ses coins rentrés vers son milieu) : dessus, dessous, chants. Renvoie V, F (triangles)."""
    c = P3.mean(0)
    Q = c + (P3 - c) * retrait
    idx, pts = {}, []
    for i in range(n + 1):
        for j in range(n + 1 - i):
            idx[(i, j)] = len(pts)
            pts.append(_norme((Q[0] * i + Q[1] * j + Q[2] * (n - i - j)) / n))
    D = np.array(pts)
    tris = []
    for i in range(n):
        for j in range(n - i):
            tris.append((idx[(i, j)], idx[(i + 1, j)], idx[(i, j + 1)]))
            if i + j < n - 1:
                tris.append((idx[(i + 1, j)], idx[(i + 1, j + 1)], idx[(i, j + 1)]))
    tris = np.array(tris)
    bord = [idx[(i, 0)] for i in range(n + 1)] + [idx[(n - j, j)] for j in range(1, n + 1)] + [idx[(0, n - i)] for i in range(1, n)]
    m0, mb = len(D), len(bord)
    k = np.arange(mb)
    k2 = (k + 1) % mb
    chants = np.concatenate([np.stack([k, k2, k2 + mb], 1), np.stack([k, k2 + mb, k + mb], 1)]) + 2 * m0
    V = np.concatenate([D * dehors, D * dedans, D[bord] * dehors, D[bord] * dedans])
    return V, np.concatenate([tris, tris[:, ::-1] + m0, chants])


def _assemblage_vivant(coll, u, i=0):
    M = MEM.get("assemblage")
    if M is None:
        return
    regler(coll, "anim_p", battement(u, 4))
    # les plaques se démontent et se remontent en tournant, les unes après les autres (une vague fait le tour du fruit)
    lots = {0: [], 1: [], 2: []}
    for k, f in enumerate(M["F"]):
        n = M["N"][k]
        sort = 0.0 if k in M["fixes"] else cloche((u * 2 + M["phases"][k]) % 1.0, 0.04, 0.22, 0.30, 0.52)
        V, Ft = M["plaques"][k]
        lots[M["coul"][k]].append((tourner(V, n, 2 * PI / 3 * float(lisse(0.0, 1.0, sort))) + n * 0.21 * sort, Ft, {}))
    for c, mat in enumerate(M["metaux"]):
        V, Fa, _ = joindre(lots[c])
        remplacer(coll, f"br_f_assemblage_plaques_{c}", V, Fa, bpy.data.materials[mat])
    # les engrenages : ceux du dessus (sur les plaques qui ne bougent pas) et ceux du dedans (on les voit quand une plaque se lève)
    lots = {0: [], 1: []}
    for k, (d, ray, dents, sens, haut, epais, m_) in enumerate(M["roues"]):
        Vg, Fg = _engrenage(ray, dents, epais)
        Vg = tourner(Vg, (0, 0, 1.0), sens * 2 * PI * u * (2 if dents > 9 else 3) + k)
        lots[m_].append((pencher(Vg, d) + np.asarray(d) * haut, Fg, {}))
    for m_, mat in ((0, "br_f_laiton"), (1, "br_f_acier_mat")):
        V, Fa, _ = joindre(lots[m_])
        remplacer(coll, f"br_f_assemblage_engrenages_{m_}", V, Fa, bpy.data.materials[mat], doux=False)
    # le volant de la queue : il tourne d'un côté puis de l'autre
    Vg, Fg = _engrenage(0.15, 8, 0.020, 0.50)
    remplacer(coll, "br_f_assemblage_volant", tourner(Vg, (0, 0, 1.0), 1.2 * math.sin(2 * PI * u)) + np.array((0.0, 0.0, 0.93)), Fg, bpy.data.materials["br_f_laiton"], doux=False)
    # la vapeur qui fuit par les joints : trois jets courts, par bouffées
    fl = []
    for k, d in enumerate(M["fuites"]):
        force = cloche((u * 3 + k / 3) % 1.0, 0.0, 0.15, 0.30, 0.70)
        L = 0.06 + 0.36 * force
        fl.append(_flamme(tuple(d * 0.665), L * (d[2] + 0.75), 0.018 + 0.05 * force, 1.3 * k, u, penche=(d[0] * L, d[1] * L)))
    V, Fa, A = joindre(fl)
    remplacer(coll, "br_f_assemblage_vapeur", V, Fa, bpy.data.materials["br_f_vapeur_joints"], A)


def construire_assemblage(graine=401):
    t0 = time.time()
    coll = E.collection(PRE + "assemblage")
    mat_uni("br_f_laiton", (0.86, 0.58, 0.18), 0.24, 1.0, grain=20.0)
    acier = mat_uni("br_f_acier_mat", (0.44, 0.47, 0.52), 0.32, 1.0, grain=24.0)
    mat_uni("br_f_cuivre", (0.80, 0.34, 0.20), 0.28, 1.0, grain=20.0)
    mat_pouls("br_f_coeur_machine", (1.0, 0.42, 0.10), 0.7, 1.5)
    mat_flamme_coul("br_f_vapeur_joints", [(0.0, (1.0, 1.0, 1.0)), (0.5, (0.80, 0.86, 0.95)), (1.0, (0.60, 0.66, 0.76))], force=0.8, base=0.35)
    # le cœur : une chaudière qui rougeoie entre les plaques
    E.objet(coll, "br_f_assemblage_coeur", *_sph((0.0, 0.0, 0.0), 0.555, 4), bpy.data.materials["br_f_coeur_machine"])
    V0, Fa = _icosaedre()
    N = np.array([_norme(V0[f].mean(0)) for f in Fa])
    # les rivets : un à chaque coin des plaques (celui du haut porte la queue : une tige et un volant de vanne)
    billes(coll, "br_f_assemblage_rivets", V0 * 0.640, 0.062, acier, sub=2)
    E.objet(coll, "br_f_assemblage_tige", *tube(np.array([(0.0, 0.0, 0.64), (0.0, 0.0, 0.93)]), 0.030, 8), acier)
    E.objet(coll, "br_f_assemblage_ecrou", *_sph((0.0, 0.0, 0.955), 0.042, 2), acier)
    _studio(coll, "assemblage", chaude=(1.0, 0.70, 0.40))
    fixes = (1, 10, 14, 4, 16)
    coul = _trois_couleurs(Fa)
    roues = []
    for k in range(len(Fa)):
        if k in fixes:      # dessus : une grande roue (d'un autre métal que sa plaque) et son pignon
            roues.append((N[k], 0.185, 12, 1.0 if k % 2 else -1.0, 0.700, 0.026, 1 if coul[k] == 0 else 0))
            roues.append((N[k], 0.070, 8, -1.0 if k % 2 else 1.0, 0.745, 0.022, 0 if coul[k] == 0 else 1))
        else:               # dedans
            roues.append((N[k], 0.20, 10, 1.0 if k % 2 else -1.0, 0.585, 0.018, k % 2))
    # la vague : l'ordre où les plaques sortent (elle tourne autour du fruit en descendant)
    phases = (np.arctan2(N[:, 1], N[:, 0]) / (2 * PI) + 0.35 * N[:, 2]) % 1.0
    aretes = sorted({(min(a, b), max(a, b)) for f in Fa for a, b in ((f[0], f[1]), (f[1], f[2]), (f[2], f[0]))})
    milieux = np.array([_norme(V0[a] + V0[b]) for a, b in aretes])
    fuites = [milieux[int(np.argmax(milieux @ _norme(d)))] for d in ((0.7, -0.5, 0.5), (-0.6, -0.6, 0.4), (0.1, 0.8, 0.6))]
    MEM["assemblage"] = {"F": Fa, "N": N, "plaques": [_plaque(V0[f]) for f in Fa], "coul": coul, "fixes": fixes, "phases": phases, "roues": roues, "fuites": fuites,
                         "metaux": ("br_f_laiton", "br_f_acier_mat", "br_f_cuivre")}
    _assemblage_vivant(coll, 0.0)
    return _bilan(coll, "assemblage", t0)


# ---------- 47. le fruit du Nue ----------
def mat_tigre():
    """Les rayures du tigre : orange et noir (« long » : le long de la bande, « alea » : le sinus du tour)."""
    m, nt, bsdf = _principled("br_f_tigre")
    onde = E._math(nt, "ADD", E._math(nt, "ADD", E._math(nt, "MULTIPLY", E._attr(nt, "long"), 2 * PI * 7.0), E._math(nt, "MULTIPLY", E._attr(nt, "alea"), 1.8)), E._math(nt, "MULTIPLY", _bruit(nt, 4.0, 3.0), 5.0))
    raie = E._math(nt, "GREATER_THAN", E._math(nt, "SINE", onde), 0.42)
    nt.links.new(E._mel(nt, raie, (1.0, 0.24, 0.015), (0.010, 0.008, 0.010)), bsdf.inputs["Base Color"])
    E._regler(bsdf, "Roughness", 0.6)
    E._regler(bsdf, "Sheen Weight", 0.5)
    _coul(bsdf, "Emission Color", (1.0, 0.22, 0.02))
    nt.links.new(E._math(nt, "MULTIPLY", E._math(nt, "SUBTRACT", 1.0, raie), 0.10), bsdf.inputs["Emission Strength"])
    return m


def _sur_boule(az, lat, ray):
    return np.stack([ray * np.cos(lat) * np.cos(az), ray * np.cos(lat) * np.sin(az), ray * np.sin(lat) * 0.94], -1)


def _nue_vivant(coll, u, i=0):
    M = MEM.get("nue")
    if M is None:
        return
    # la nuée roule sur elle-même : ses boules de nuage gonflent et glissent
    Pu = M["puffs"]
    C = _sur_boule(Pu[:, 0] + 0.30 * np.sin(2 * PI * u + Pu[:, 4] * 6), Pu[:, 1] + 0.16 * np.sin(2 * PI * u + Pu[:, 4] * 9), Pu[:, 2])
    billes(coll, "br_f_nue_nuee", C, Pu[:, 3] * (1 + 0.10 * np.sin(2 * PI * (2 * u + Pu[:, 4]))), bpy.data.materials["br_f_nuee"], Pu[:, 4], sub=3)
    # l'éclair violet qui court dans la nuée : il change toutes les deux images, et s'éteint par moments
    rng = np.random.default_rng(2100 + i // 2)
    parts = []
    calme = math.sin(2 * PI * (3 * u + 0.1)) < -0.25          # (trois accalmies par tour)
    for _ in range(3):
        if not calme and rng.random() < 0.60:
            p = _norme(rng.normal(0, 1, 3))
            q = _norme(p + rng.normal(0, 1.0, 3))
            parts.append((*tube(_eclair(p * 0.77, q * 0.77, rng, 4, 0.20), 0.013, 5), {}))
    vifs = len(parts)
    if not parts:
        parts = [(*tube(np.array([(0.0, 0.0, 0.0), (0.0, 0.0, 0.001)]), 1e-4, 5), {})]
    V, Fa, _ = joindre(parts)
    remplacer(coll, "br_f_nue_eclairs", V, Fa, bpy.data.materials["br_f_eclair_violet"], doux=False)
    regler(coll, "anim_p", min(vifs, 2) / 2.0)
    # la queue de serpent, qui dépasse en bas et ondule
    s = np.linspace(0, 1, 60)
    ang = np.arange(12) * 2 * PI / 12
    P = np.stack([0.28 + 0.74 * s + 0.10 * np.sin(2 * PI * (1.4 * s - u)) * s, 0.12 + 0.22 * np.sin(2 * PI * (1.0 * s - u) + 1.0) * s, -0.34 - 0.52 * s + 0.78 * s ** 2 + 0.07 * np.sin(2 * PI * (2 * s - 2 * u)) * s], 1)
    Vq, Fq = tube(P, 0.150 * (1 - s) ** 0.8 + 0.008, 12)
    remplacer(coll, "br_f_nue_queue", Vq, Fq, bpy.data.materials["br_f_ecailles_serpent"], {"long": np.repeat(s, 12) * 0.80, "alea": np.tile(np.sin(ang), 60)})


def construire_nue(graine=409):
    t0 = time.time()
    rng = np.random.default_rng(graine)
    coll = E.collection(PRE + "nue")
    m, nt, bsdf = _principled("br_f_nuee")
    nt.links.new(E._mel(nt, _bruit(nt, 3.0, 4.0), (0.006, 0.005, 0.012), (0.030, 0.020, 0.052)), bsdf.inputs["Base Color"])
    E._regler(bsdf, "Roughness", 0.95)
    E._regler(bsdf, "Sheen Weight", 0.25)
    _coul(bsdf, "Sheen Tint", (0.40, 0.28, 0.85))
    lw = nt.nodes.new("ShaderNodeLayerWeight")
    lw.inputs["Blend"].default_value = 0.45
    _coul(bsdf, "Emission Color", (0.42, 0.16, 1.0))
    nt.links.new(E._math(nt, "MULTIPLY", E._math(nt, "POWER", lw.outputs["Facing"], 3.0), E._math(nt, "ADD", 0.07, E._math(nt, "MULTIPLY", _pouls(nt), 0.60))), bsdf.inputs["Emission Strength"])
    E.mat_lueur("br_f_eclair_violet", (0.28, 0.05, 1.0), 5.0)
    mat_pouls("br_f_coeur_orage", (0.40, 0.10, 1.0), 0.04, 2.2)
    mat_tigre()
    L7.mat_ecailles_serpent()
    # au cœur de la nuée, la lueur de l'orage (on la devine entre les boules de nuage)
    E.objet(coll, "br_f_nue_coeur", *_sph((0.0, 0.0, 0.0), 0.42, 3), bpy.data.materials["br_f_coeur_orage"])
    # les rayures de tigre : quatre bandes de fourrure qui sortent de la nuée et s'y replongent
    ang = np.arange(10) * 2 * PI / 10
    for k, (az0, lat0, sens) in enumerate(((0.3, 0.40, 1.0), (1.9, -0.20, -1.0), (3.4, 0.25, -1.0), (5.0, -0.05, 1.0))):
        s = np.linspace(0, 1, 44)
        Pc = _sur_boule(az0 + sens * 1.2 * (s - 0.5), lat0 + 0.34 * np.sin(PI * s) * sens, 0.66 + 0.20 * np.sin(PI * s))
        Vt, Ft = tube(Pc, 0.105 * np.sin(PI * s) ** 0.6 + 0.012, 10)
        # la bande est plate et large (un dos de fauve qui affleure), pas ronde
        C0 = np.repeat(Pc, 10, axis=0)
        n = C0 / np.linalg.norm(C0, axis=1, keepdims=True)
        ecart = Vt - C0
        rad = (ecart * n).sum(1, keepdims=True) * n
        Vt = C0 + rad * 0.50 + (ecart - rad) * 1.75
        E.objet(coll, f"br_f_nue_rayures_{k}", Vt, Ft, bpy.data.materials["br_f_tigre"], {"long": np.repeat(s, 10), "alea": np.tile(np.sin(ang), 44)})
    # la nuée : de grosses boules au milieu, des petites par-dessus
    n1, n2 = 30, 26
    D1, D2 = directions(n1, graine, 0.6), directions(n2, graine + 1, 0.6)
    az = np.concatenate([np.arctan2(D1[:, 1], D1[:, 0]), np.arctan2(D2[:, 1], D2[:, 0])])
    lat = np.concatenate([np.arcsin(np.clip(D1[:, 2], -1, 1)), np.arcsin(np.clip(D2[:, 2], -1, 1))])
    ray = np.concatenate([0.34 + 0.12 * rng.random(n1), 0.60 + 0.08 * rng.random(n2)])
    gros = np.concatenate([0.24 + 0.12 * rng.random(n1), 0.11 + 0.07 * rng.random(n2)])
    MEM["nue"] = {"puffs": np.stack([az, lat, ray, gros, rng.random(n1 + n2)], 1)}
    _nue_vivant(coll, 0.0)
    return _bilan(coll, "nue", t0)


# ---------- 48. le fruit de l'Âme ----------
def _rayon_cocon(z):
    """Le rayon du cocon à la hauteur z (de -0,78 à 0,78) : un œuf allongé, un peu plus rond en bas."""
    t = np.clip((np.asarray(z, np.float64) + 0.78) / 1.56, 0, 1)
    return 0.50 * np.sin(PI * t) ** 0.62 * (1 - 0.12 * t)


SEUIL_AME = np.array((0.0, 0.24 * math.sin(0.6), -0.10 + 0.30 * math.sin(1.2)))   # là où la flamme quitte sa ronde et là où elle la reprend
HAUT_AME = np.array((0.0, 0.0, 0.96))


def _chemin_ame(u):
    """Où est la flamme bleue au temps u : dans le cocon (elle frappe la paroi), puis elle sort par le haut, fait un tour, et revient."""
    if u < 0.44:
        v = u / 0.44
        return np.array((0.24 * math.sin(2 * PI * 3 * v), 0.24 * math.sin(2 * PI * 2 * v + 0.6) * math.cos(2 * PI * v), -0.10 + 0.30 * math.sin(2 * PI * 2 * v + 1.2))), True
    if u < 0.54:
        v = float(lisse(0.0, 1.0, (u - 0.44) / 0.10))
        return SEUIL_AME * (1 - v) + HAUT_AME * v, v < 0.75
    if u < 0.88:
        v = (u - 0.54) / 0.34
        a = 2 * PI * v + PI / 2
        ray = 0.92 * math.sin(PI * v) ** 0.5
        return np.array((ray * math.cos(a), ray * math.sin(a), HAUT_AME[2] - 0.80 * math.sin(PI * v))), False
    v = float(lisse(0.0, 1.0, (u - 0.88) / 0.12))
    return HAUT_AME * (1 - v) + SEUIL_AME * v, v > 0.25


def _ame_vivante(coll, u, i=0):
    M = MEM.get("ame")
    if M is None:
        return
    c, dedans = _chemin_ame(u)
    regler(coll, "anim_p", battement(u, 4))
    # la petite flamme bleue (un cœur de lumière, une mèche qui ondule) et sa traînée
    fl = [_flamme((c[0], c[1], c[2] - 0.02), 0.24, 0.050, 0.5, u, tours=4), _flamme((c[0] + 0.01, c[1], c[2] - 0.02), 0.16, 0.036, 2.9, u, tours=4)]
    V, Fa, A = joindre(fl)
    remplacer(coll, "br_f_ame_flamme", V, Fa, bpy.data.materials["br_f_flamme_ame"], A)
    remplacer(coll, "br_f_ame_esprit", *_sph(c, 0.062, 3), bpy.data.materials["br_f_esprit"])
    remplacer(coll, "br_f_ame_halo", *_sph((c[0], c[1], c[2] + 0.02), 0.115, 3), bpy.data.materials["br_f_halo_ame"])
    traine = np.array([_chemin_ame((u - 0.010 * k) % 1.0)[0] for k in range(1, 9)])
    billes(coll, "br_f_ame_traine", traine, 0.034 * (1 - np.arange(8) / 9.0), bpy.data.materials["br_f_esprit"], np.arange(8) / 8.0, sub=2)
    # la soie tremble là où la flamme frappe : le cocon (et ses fils) se bombe un peu vers elle
    for nom, V0, Fq, mat, at in (("cocon", M["V"], M["F"], "br_f_soie", {}), ("fils", M["Vf"], M["Ff"], "br_f_fil_soie", {})):
        pres = np.exp(-(np.linalg.norm(V0 - c[None, :], axis=1) / 0.30) ** 2) * (1.0 if dedans else 0.0)
        hors = V0 * np.array((1.0, 1.0, 0.3))
        remplacer(coll, f"br_f_ame_{nom}", V0 + hors / (np.linalg.norm(hors, axis=1, keepdims=True) + 1e-9) * (0.045 * pres)[:, None], Fq, bpy.data.materials[mat], at)


def mat_soie():
    """Un cocon tissé : deux nappes de fils d'or qui se croisent, et du vide entre les fils (on voit la flamme au travers)."""
    m, nt, bsdf = _principled("br_f_soie")
    tc = nt.nodes.new("ShaderNodeTexCoord")
    sep = nt.nodes.new("ShaderNodeSeparateXYZ")
    nt.links.new(tc.outputs["Object"], sep.inputs[0])
    az = E._math(nt, "MULTIPLY", E._math(nt, "ARCTAN2", sep.outputs["Y"], sep.outputs["X"]), 21.0)
    h = E._math(nt, "ADD", E._math(nt, "MULTIPLY", sep.outputs["Z"], 44.0), E._math(nt, "MULTIPLY", _bruit(nt, 3.0, 3.0), 2.6))
    a1 = E._math(nt, "ABSOLUTE", E._math(nt, "SINE", E._math(nt, "ADD", az, h)))
    a2 = E._math(nt, "ABSOLUTE", E._math(nt, "SINE", E._math(nt, "SUBTRACT", az, h)))
    fil = E._math(nt, "MAXIMUM", a1, a2)
    nt.links.new(E._mel(nt, _bruit(nt, 2.0, 2.0), (0.95, 0.60, 0.16), (1.0, 0.84, 0.46)), bsdf.inputs["Base Color"])
    E._regler(bsdf, "Roughness", 0.34)
    E._regler(bsdf, "Sheen Weight", 0.7)
    E._regler(bsdf, "Coat Weight", 0.3)
    nt.links.new(E._math(nt, "GREATER_THAN", fil, 0.86), bsdf.inputs["Alpha"])
    bosse = nt.nodes.new("ShaderNodeBump")
    bosse.inputs["Strength"].default_value = 0.6
    bosse.inputs["Distance"].default_value = 0.02
    nt.links.new(fil, bosse.inputs["Height"])
    nt.links.new(bosse.outputs[0], bsdf.inputs["Normal"])
    _bord(nt, bsdf, (1.0, 0.72, 0.28), 0.55, 2.0, 0.4)
    return m


def construire_ame(graine=419):
    t0 = time.time()
    rng = np.random.default_rng(graine)
    coll = E.collection(PRE + "ame")
    mat_soie()
    mat_flamme_coul("br_f_flamme_ame", [(0.0, (0.40, 0.72, 1.0)), (0.35, (0.08, 0.36, 1.0)), (1.0, (0.03, 0.10, 0.90))], force=2.6, base=1.0)
    mat_pouls("br_f_esprit", (0.06, 0.30, 1.0), 2.6, 1.4)
    mat_pouls("br_f_halo_ame", (0.05, 0.24, 1.0), 5.0, 3.0)
    mat_uni("br_f_fil_soie", (1.0, 0.80, 0.35), 0.3, 0.6, lueur=(1.0, 0.75, 0.3), force=0.25)
    z = np.linspace(0.78, -0.78, 64)
    V, Fq = tour_de(_rayon_cocon(z), z, 72)
    # des fils de soie plus épais, enroulés autour du cocon, et celui qui le tient suspendu (la queue du fruit)
    parts = []
    for k in range(9):
        s = np.linspace(0.02, 0.98, 90)
        zc = 0.78 - 1.56 * s
        a = 2 * PI * (rng.random() + (2.2 + rng.random()) * s * (1 if k % 2 == 0 else -1))
        ray = _rayon_cocon(zc) * 1.012 + 0.005
        parts.append((*tube(np.stack([ray * np.cos(a), ray * np.sin(a), zc], 1), 0.0065, 5), {}))
    s = np.linspace(0, 1, 16)
    parts.append((*tube(np.stack([0.04 * np.sin(2 * PI * s), np.zeros(16), 0.775 + 0.34 * s], 1), 0.008, 5), {}))
    Vf, Ff, _ = joindre(parts)
    MEM["ame"] = {"V": V, "F": Fq, "Vf": Vf, "Ff": Ff}
    _ame_vivante(coll, 0.0)
    return _bilan(coll, "ame", t0)


# ---------- 49. le fruit du Clone ----------
def _clone_vivant(coll, u, i=0):
    M = MEM.get("clone")
    if M is None:
        return
    regler(coll, "anim_p", 0.5 + 0.5 * math.sin(2 * PI * 2 * u))
    C, R = M["C"].copy(), np.full(len(M["C"]), M["r"])
    a, b = M["mere"], M["place"]
    # le petit fruit du bas se détache et tombe…
    t = float(np.clip((u - 0.04) / 0.20, 0.0, 1.0))
    C[b] = C[b] + np.array((0.0, 0.0, -1.5 * t * t))
    R[b] = M["r"] * (1 - float(lisse(0.55, 1.0, t)))
    # … alors un autre gonfle, se dédouble, et son double passe par-dessus la grappe pour prendre la place libre
    R[a] = M["r"] * (1 + 0.24 * cloche(u, 0.26, 0.40, 0.44, 0.54))
    if u >= 0.42:
        v = float(lisse(0.42, 0.92, u))
        double = C[a] * (1 - v) + M["C"][b] * v + _norme(C[a] + M["C"][b]) * (0.34 * math.sin(PI * v))
        C = np.vstack([C, double])
        R = np.append(R, M["r"] * (0.50 + 0.50 * float(lisse(0.0, 0.45, v))))
    garde = R > 0.004
    places = [(C[k], _norme(C[k] - M["centre"]), (R[k], R[k], R[k] * 1.06), 0.0, 0.0) for k in range(len(C)) if garde[k]]
    V, Fa, _ = E.semer(E._ico(3), places)
    remplacer(coll, "br_f_clone_grains", V, Fa, bpy.data.materials["br_f_grain_clone"])
    # sur chaque petit fruit, la même marque claire (un anneau et son point), tournée vers le dehors
    parts, points = [], []
    aa = np.linspace(0, 2 * PI, 16, endpoint=False)
    for k in range(len(C)):
        if not garde[k]:
            continue
        n = _norme(C[k] - M["centre"])
        cercle = pencher(np.stack([0.40 * R[k] * np.cos(aa), 0.40 * R[k] * np.sin(aa), np.zeros(16)], 1), n) + C[k] + n * R[k] * 0.955
        parts.append((*tube(_ferme(cercle), 0.045 * R[k], 5), {}))
        points.append(C[k] + n * R[k] * 1.04)
    V, Fa, _ = joindre(parts)
    remplacer(coll, "br_f_clone_marques", V, Fa, bpy.data.materials["br_f_marque_clone"])
    billes(coll, "br_f_clone_points", np.array(points), 0.11 * R[garde], bpy.data.materials["br_f_marque_clone"], sub=2)


def construire_clone(graine=421):
    t0 = time.time()
    coll = E.collection(PRE + "clone")
    m, nt, bsdf = _principled("br_f_grain_clone")
    nt.links.new(E._mel(nt, _bruit(nt, 2.0, 2.0), (0.04, 0.55, 0.46), (0.24, 0.86, 0.68)), bsdf.inputs["Base Color"])
    E._regler(bsdf, "Roughness", 0.14)
    E._regler(bsdf, "Coat Weight", 1.0)
    E._regler(bsdf, "Subsurface Weight", 0.4)
    E._regler(bsdf, "Subsurface Scale", 0.08)
    _bord(nt, bsdf, (0.40, 1.0, 0.80), 0.40, 2.2, 0.35)
    mat_pouls("br_f_marque_clone", (0.80, 1.0, 0.92), 0.7, 0.9)
    brun = mat_uni("br_f_rafle", (0.22, 0.12, 0.05), 0.6, 0.0)
    # la grappe : des petits fruits tous pareils, serrés autour d'une boule un peu allongée vers le bas
    r, centre = 0.215, np.array((0.0, 0.0, -0.04))
    D = directions(17, graine, 0.25)
    C = D * np.array((0.47, 0.47, 0.53)) + centre
    E.objet(coll, "br_f_clone_coeur", *_sph(centre, 0.40, 3), bpy.data.materials["br_f_grain_clone"])
    # la rafle : une tige au sommet, une feuille
    s = np.linspace(0, 1, 14)[:, None]
    E.objet(coll, "br_f_clone_tige", *tube(np.array((0.0, 0.0, 0.50)) + s * np.array((0.0, 0.0, 0.36)) + (s ** 2) * np.array((0.10, 0.0, 0.0)), 0.030 * (1 - 0.3 * s[:, 0]), 8), brun)
    Pp = H._petale(0.4, 0.80, 0.36, 0.16, 1.15)[0]
    Vp, Fp = surface(Pp, boucle=False)
    E.objet(coll, "br_f_clone_feuille", Vp + np.array((0.07, 0.0, 0.0)), Fp, mat_uni("br_f_feuille_clone", (0.10, 0.45, 0.20), 0.45, 0.0, lueur=(0.3, 0.9, 0.5), force=0.12))
    # celui qui tombe (le plus bas), et celui qui se dédouble (sur le flanc, face à nous au départ)
    b = int(np.argmin(C[:, 2]))
    flanc = [k for k in range(len(C)) if k != b and abs(C[k, 2] - centre[2]) < 0.22]
    a = int(min(flanc, key=lambda k: C[k, 1]))
    MEM["clone"] = {"C": C, "r": r, "centre": centre, "mere": a, "place": b}
    _clone_vivant(coll, 0.0)
    return _bilan(coll, "clone", t0)


# ---------- 50. le fruit de la Vision ----------
# les images de la lanterne (dans le carré -1…1) : un navire, une vague, un oiseau, un palmier, une étoile
IMAGES = [
    [np.array([(-0.8, -0.2), (-0.5, -0.6), (0.5, -0.6), (0.8, -0.2), (-0.8, -0.2)]), np.array([(0.0, -0.2), (0.0, 0.8)]), np.array([(0.0, 0.75), (0.6, 0.0), (0.0, 0.0)]), np.array([(0.0, 0.6), (-0.5, 0.0), (0.0, 0.0)])],
    [_arc2(-0.5, -0.2, 0.5, PI, 0.0, 12), _arc2(0.25, -0.2, 0.25, PI, -0.6, 10), np.array([(-1.0, -0.6), (1.0, -0.6)])],
    [_arc2(-0.45, 0.0, 0.45, 0.2, PI - 0.4, 10)[::-1], _arc2(0.45, 0.0, 0.45, 0.4, PI - 0.2, 10)[::-1]],
    [np.array([(0.0, -0.8), (0.08, -0.2), (0.0, 0.35)]), _arc2(-0.4, 0.05, 0.42, 0.75, 2.6, 8), _arc2(0.4, 0.05, 0.42, PI - 2.6, PI - 0.75, 8), _arc2(0.0, -0.15, 0.55, 0.9, PI - 0.9, 8)],
    [np.array([(0.8 * math.cos(PI / 2 + k * 4 * PI / 5), 0.8 * math.sin(PI / 2 + k * 4 * PI / 5)) for k in range(6)])],
]
VERRE = (0.66, 0.66, 0.62)


def _affine(trait, pas=0.16):
    """Le même trait, avec assez de points pour épouser la boule."""
    pts = [trait[0]]
    for p, q in zip(trait[:-1], trait[1:]):
        n = max(1, int(np.ceil(np.linalg.norm(q - p) / pas)))
        pts += [p + (q - p) * t for t in np.linspace(0, 1, n + 1)[1:]]
    return np.array(pts)


def _image(k, az0, lat0, rayon, taille, epais):
    """L'image k posée sur une boule (rayon : celui du verre, ou plus grand pour l'image projetée), autour de l'angle az0 et de la hauteur lat0."""
    parts = []
    for trait in IMAGES[k]:
        trait = _affine(trait)
        az, lat = az0 + trait[:, 0] * taille, lat0 + trait[:, 1] * taille
        parts.append((*tube(np.stack([rayon * VERRE[0] * np.cos(lat) * np.cos(az), rayon * VERRE[1] * np.cos(lat) * np.sin(az), rayon * VERRE[2] * np.sin(lat)], 1), epais, 5), {}))
    return parts


def _vision_vivante(coll, u, i=0):
    if "vision" not in MEM:
        return
    regler(coll, "anim_p", 0.5 + 0.5 * math.sin(2 * PI * 4 * u))
    # les images défilent sur le verre (à contresens du tour : elles passent devant nous l'une après l'autre)…
    verre, autour = [], []
    for k in range(5):
        az = -PI / 2 + 2 * PI * (k / 5) - 2 * PI * u * 2
        verre += _image(k, az, 0.04, 1.025, 0.30, 0.011)
        # … et la lanterne les projette, en grand, tout autour d'elle
        autour += _image(k, az + 0.63, 0.10 + 0.22 * math.sin(2 * PI * (u + k / 5)), 1.72, 0.25, 0.007)
    V, Fa, _ = joindre(verre)
    remplacer(coll, "br_f_vision_images", V, Fa, bpy.data.materials["br_f_image_vive"], doux=False)
    V, Fa, _ = joindre(autour)
    remplacer(coll, "br_f_vision_projections", V, Fa, bpy.data.materials["br_f_image_projetee"], doux=False)


def construire_vision(graine=431):
    t0 = time.time()
    coll = E.collection(PRE + "vision")
    # le verre dépoli, couleur de miel
    m, nt, bsdf = _principled("br_f_verre_miel")
    _coul(bsdf, "Base Color", (1.0, 0.72, 0.30))
    E._regler(bsdf, "Transmission Weight", 0.92)
    E._regler(bsdf, "IOR", 1.20)
    E._regler(bsdf, "Roughness", 0.30)
    _bord(nt, bsdf, (1.0, 0.66, 0.22), 0.6, 2.0, 0.4)
    mat_pouls("br_f_image_vive", (1.0, 0.86, 0.50), 2.6, 1.0)
    E.mat_lueur("br_f_image_projetee", (1.0, 0.70, 0.30), 1.1)
    mat_pouls("br_f_lampe_lanterne", (1.0, 0.66, 0.24), 1.6, 0.8)
    laiton = mat_uni("br_f_laiton_lanterne", (0.62, 0.42, 0.14), 0.28, 1.0, grain=18.0)
    V0, F0 = _boule(5)
    E.objet(coll, "br_f_vision_verre", V0 * np.array(VERRE), F0, m)
    E.objet(coll, "br_f_vision_lampe", *_sph((0.0, 0.0, 0.0), 0.11, 3), bpy.data.materials["br_f_lampe_lanterne"])
    # la monture de laiton : une calotte en haut, un pied en bas, six montants, un anneau pour la tenir (la queue du fruit)
    E.objet(coll, "br_f_vision_calotte", *tour_de([0.001, 0.10, 0.30, 0.37, 0.35], [0.73, 0.73, 0.63, 0.545, 0.50], 40), laiton)
    E.objet(coll, "br_f_vision_pied", *tour_de([0.34, 0.37, 0.31, 0.21, 0.001], [-0.50, -0.545, -0.63, -0.69, -0.69], 40), laiton)
    a = np.linspace(0, 2 * PI, 28, endpoint=False)
    E.objet(coll, "br_f_vision_anneau", *tube(_ferme(np.stack([0.085 * np.cos(a), np.zeros(28), 0.815 + 0.085 * np.sin(a)], 1)), 0.016, 8), laiton)
    lat = np.linspace(-0.95, 0.95, 22)
    parts = [(*tube(np.stack([0.665 * math.cos(k * PI / 3) * np.cos(lat), 0.665 * math.sin(k * PI / 3) * np.cos(lat), 0.625 * np.sin(lat)], 1), 0.012, 6), {}) for k in range(6)]
    V, Fa, _ = joindre(parts)
    E.objet(coll, "br_f_vision_montants", V, Fa, laiton)
    MEM["vision"] = {}
    _vision_vivante(coll, 0.0)
    return _bilan(coll, "vision", t0)


# ---------- la liste ----------
F.FRUITS.update({
    "assemblage": {"coll": PRE + "assemblage", "construire": construire_assemblage, "anim": _assemblage_vivant, "caches": (), "teintes": {"froide": (0.70, 0.82, 1.0), "feu": (1.0, 0.60, 0.25)}, "lampes": (0.8, 0.8, 0.8), "cle": 80.0, "cible": (0.0, 0.0, 0.08), "recul": 1.14},
    "nue": {"coll": PRE + "nue", "construire": construire_nue, "anim": _nue_vivant, "teintes": {"froide": (0.60, 0.40, 1.0), "feu": (1.0, 0.50, 0.20)}, "lampes": (1.2, 1.1, 1.0), "cle": 125.0, "cible": (0.0, 0.0, -0.04), "recul": 1.18},
    "ame": {"coll": PRE + "ame", "construire": construire_ame, "anim": _ame_vivante, "teintes": {"froide": (0.50, 0.75, 1.0), "feu": (1.0, 0.75, 0.40)}, "lampes": (0.6, 0.6, 0.8), "cle": 54.0, "cible": (0.0, 0.0, 0.14), "recul": 1.16},
    "clone": {"coll": PRE + "clone", "construire": construire_clone, "anim": _clone_vivant, "teintes": {"froide": (0.55, 1.0, 0.85), "feu": (1.0, 0.80, 0.50)}, "lampes": (0.6, 0.6, 0.8), "cle": 54.0, "cible": (0.0, 0.0, 0.06), "recul": 1.10},
    "vision": {"coll": PRE + "vision", "construire": construire_vision, "anim": _vision_vivante, "teintes": {"froide": (0.75, 0.85, 1.0), "feu": (1.0, 0.70, 0.35)}, "lampes": (0.6, 0.6, 0.8), "cle": 54.0, "cible": (0.0, 0.0, 0.04), "recul": 1.22},
})
