# Les effets des attaques des fruits du démon (Battle Royale 3D du site Barhaw), faits dans Blender :
#  - des PLANCHES D'IMAGES ANIMÉES (flipbooks), rendues image par image : flamme (en boucle), explosion, fumée, éclair (16
#    formes), éclat de glace, gerbe de lave, éclat de lumière. Claude les assemble ensuite en atlas pour le site ;
#  - des MODÈLES INVENTÉS pour les ultimes, exportés en GLB (couleurs dans les sommets, aucune texture) : un dragon de braise
#    (tête, anneau du corps, queue : le site les enfile le long de son vol), un poing de lave, une statue de glace (coque
#    d'éclats qui volent en morceaux).
# Tout est inventé : aucun dessin existant n'est repris.
# Règles : le script ne touche qu'à SES collections (br_att_*), n'ouvre aucun fichier, ne réinitialise rien et n'enregistre
# JAMAIS le fichier ouvert ; chaque rendu et chaque export remettent la scène comme avant (collections, caméra, monde,
# réglages, sélection).
# Dans Blender : import barhaw_attaques_v1 as A ; A.planche("explosion") (ou A.toutes_les_planches()) ; A.modele("dragon")
# (ou A.tous_les_modeles()). Suivi : rendus\attaques\<nom>.json ; archives : rendus\attaques\<nom>.zip et export\attaques\.
import bpy, bmesh, math, os, json, time, zipfile, random
from mathutils import Vector, Matrix, noise

VERSION = "att-5"
DOSSIER = os.path.join(os.path.expanduser("~"), "Documents", "Barhaw-3D")
RENDUS = os.path.join(DOSSIER, "rendus", "attaques")
EXPORT = os.path.join(DOSSIER, "export", "attaques")
PI = math.pi


# ---------------------------------------------------------------- outils
def collection(nom, vider=True):
    """La collection à moi (créée au besoin) ; vider : on enlève ce qu'elle contenait (et ses données orphelines)."""
    c = bpy.data.collections.get(nom)
    if c is None:
        c = bpy.data.collections.new(nom)
        bpy.context.scene.collection.children.link(c)
    elif vider:
        for o in list(c.objects):
            d = o.data
            bpy.data.objects.remove(o, do_unlink=True)
            if d is not None and d.users == 0:
                for genre, liste in ((bpy.types.Mesh, bpy.data.meshes), (bpy.types.Curve, bpy.data.curves), (bpy.types.MetaBall, bpy.data.metaballs),
                                     (bpy.types.Camera, bpy.data.cameras), (bpy.types.Light, bpy.data.lights)):
                    if isinstance(d, genre):
                        liste.remove(d)
                        break
    return c


def _mat(nom):
    m = bpy.data.materials.get(nom) or bpy.data.materials.new(nom)
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.clear()
    return m, nt


def _math(nt, op, a, b=None, c=None, borne=False):
    n = nt.nodes.new("ShaderNodeMath")
    n.operation = op
    n.use_clamp = borne
    for k, x in enumerate((a, b, c)):
        if x is None:
            continue
        if isinstance(x, (int, float)):
            n.inputs[k].default_value = x
        else:
            nt.links.new(x, n.inputs[k])
    return n.outputs[0]


def _rampe(nt, entree, points):
    n = nt.nodes.new("ShaderNodeValToRGB")
    el = n.color_ramp.elements
    el[0].position, el[0].color = points[0][0], (*points[0][1], 1)
    el[1].position, el[1].color = points[-1][0], (*points[-1][1], 1)
    for p, c in points[1:-1]:
        e = el.new(p)
        e.color = (*c, 1)
    nt.links.new(entree, n.inputs[0])
    return n.outputs[0]


def _anim(nt):
    """Le nœud « anim_t » : le temps de l'effet (0 → 1), réglé à chaque image."""
    v = nt.nodes.new("ShaderNodeValue")
    v.name = v.label = "anim_t"
    v.outputs[0].default_value = 0.0
    return v.outputs[0]


def _coord(nt, echelle=1.0, decalage=None):
    tc = nt.nodes.new("ShaderNodeTexCoord")
    sortie = tc.outputs["Object"]
    if echelle != 1.0 or decalage is not None:
        v = nt.nodes.new("ShaderNodeVectorMath")
        v.operation = "MULTIPLY_ADD"
        v.inputs[1].default_value = (echelle, echelle, echelle)
        v.inputs[2].default_value = decalage or (0, 0, 0)
        nt.links.new(sortie, v.inputs[0])
        sortie = v.outputs[0]
    return sortie


def _sep(nt, vecteur):
    s = nt.nodes.new("ShaderNodeSeparateXYZ")
    nt.links.new(vecteur, s.inputs[0])
    return s.outputs[0], s.outputs[1], s.outputs[2]


def _bruit(nt, vecteur, echelle, detail=4.0, w=None, rugosite=0.55):
    b = nt.nodes.new("ShaderNodeTexNoise")
    if w is not None:
        b.noise_dimensions = "4D"
        if isinstance(w, (int, float)):
            b.inputs["W"].default_value = w
        else:
            nt.links.new(w, b.inputs["W"])
    b.inputs["Scale"].default_value = echelle
    b.inputs["Detail"].default_value = detail
    try:
        b.inputs["Roughness"].default_value = rugosite
    except Exception:
        pass
    nt.links.new(vecteur, b.inputs["Vector"])
    return b.outputs[0]


def _bruit_boucle(nt, t, echelle, detail, vitesse, defile=0.0, rugosite=0.55):
    """Un bruit qui bouge avec t (0 → 1) et revient exactement à son départ (deux bruits fondus l'un dans l'autre) ;
    defile : il monte aussi (une flamme), d'une hauteur qui boucle avec lui."""
    def un(decal_t):
        w = _math(nt, "MULTIPLY", _math(nt, "SUBTRACT", t, decal_t), vitesse)
        v = nt.nodes.new("ShaderNodeVectorMath")
        v.operation = "SUBTRACT"
        nt.links.new(_coord(nt), v.inputs[0])
        cz = nt.nodes.new("ShaderNodeCombineXYZ")
        nt.links.new(_math(nt, "MULTIPLY", _math(nt, "SUBTRACT", t, decal_t), defile), cz.inputs[2])
        nt.links.new(cz.outputs[0], v.inputs[1])
        return _bruit(nt, v.outputs[0], echelle, detail, w=w, rugosite=rugosite)
    a, b = un(0.0), un(1.0)
    return _math(nt, "ADD", _math(nt, "MULTIPLY", a, _math(nt, "SUBTRACT", 1.0, t)), _math(nt, "MULTIPLY", b, t))


def _lisse(nt, a, b, x):
    m = nt.nodes.new("ShaderNodeMapRange")
    m.interpolation_type = "SMOOTHSTEP"
    m.inputs["From Min"].default_value = a
    m.inputs["From Max"].default_value = b
    nt.links.new(x, m.inputs["Value"])
    return m.outputs[0]


def _volume(nt, densite, couleur_emission, force_emission, couleur=(0.05, 0.05, 0.05), absorption=None):
    v = nt.nodes.new("ShaderNodeVolumePrincipled")
    v.inputs["Color"].default_value = (*couleur, 1)
    nt.links.new(densite, v.inputs["Density"])
    if absorption is not None:
        v.inputs["Absorption Color"].default_value = (*absorption, 1)
    if isinstance(couleur_emission, tuple):
        v.inputs["Emission Color"].default_value = (*couleur_emission, 1)
    else:
        nt.links.new(couleur_emission, v.inputs["Emission Color"])
    if isinstance(force_emission, (int, float)):
        v.inputs["Emission Strength"].default_value = force_emission
    else:
        nt.links.new(force_emission, v.inputs["Emission Strength"])
    sortie = nt.nodes.new("ShaderNodeOutputMaterial")
    nt.links.new(v.outputs[0], sortie.inputs["Volume"])
    return v


def _lueur(nom, couleur, force):
    m, nt = _mat(nom)
    e = nt.nodes.new("ShaderNodeEmission")
    e.inputs[0].default_value = (*couleur, 1)
    e.inputs[1].default_value = force
    s = nt.nodes.new("ShaderNodeOutputMaterial")
    nt.links.new(e.outputs[0], s.inputs[0])
    return m


def _cube(coll, nom, taille, pos=(0, 0, 0), mat=None):
    me = bpy.data.meshes.new(nom)
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.scale(bm, vec=Vector(taille), verts=bm.verts)
    bm.to_mesh(me)
    bm.free()
    if mat:
        me.materials.append(mat)
    o = bpy.data.objects.new(nom, me)
    o.location = pos
    coll.objects.link(o)
    return o


def _sphere(coll, nom, rayon, pos=(0, 0, 0), mat=None, sub=3):
    me = bpy.data.meshes.new(nom)
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=sub, radius=rayon)
    bm.to_mesh(me)
    bm.free()
    if mat:
        me.materials.append(mat)
    o = bpy.data.objects.new(nom, me)
    o.location = pos
    coll.objects.link(o)
    return o


def _regler_temps(coll, u):
    for o in coll.objects:
        for slot in getattr(o, "material_slots", []):
            m = slot.material
            if m and m.node_tree:
                n = m.node_tree.nodes.get("anim_t")
                if n:
                    n.outputs[0].default_value = u


def _valeur(nt, nom, defaut=0.0):
    """Un nœud « Valeur » nommé, que l'animation règle à chaque image (_regler)."""
    v = nt.nodes.new("ShaderNodeValue")
    v.name = v.label = nom
    v.outputs[0].default_value = defaut
    return v.outputs[0]


def _regler(mat, **valeurs):
    for nom, x in valeurs.items():
        n = mat.node_tree.nodes.get(nom)
        if n:
            n.outputs[0].default_value = x


def _ss(a, b, x):
    """smoothstep (côté Python, pour les animations)."""
    if a == b:
        return 1.0 if x >= b else 0.0
    k = max(0.0, min(1.0, (x - a) / (b - a)))
    return k * k * (3 - 2 * k)


def _exp(nt, x, facteur):
    """exp(facteur · x)"""
    return _math(nt, "EXPONENT", _math(nt, "MULTIPLY", x, facteur))


def _borne(nt, x, a=0.0, b=1.0):
    return _math(nt, "MAXIMUM", _math(nt, "MINIMUM", x, b), a)


def _bruit_cycle(nt, t, echelle, detail, vitesse, defile=0.0, rugosite=0.55, etire=None, decal=None):
    """Un bruit qui bouge avec t (0 → 1) et revient exactement à son départ, comme _bruit_boucle, mais le mélange des deux
    bruits garde le même contraste tout du long (pas de « respiration » au milieu de la boucle). etire : (sx, sy, sz),
    < 1 = étiré dans ce sens ; defile : il monte (une flamme)."""
    co = _coord(nt)
    if etire is not None or decal is not None:
        v = nt.nodes.new("ShaderNodeVectorMath")
        v.operation = "MULTIPLY_ADD"
        v.inputs[1].default_value = etire or (1.0, 1.0, 1.0)
        v.inputs[2].default_value = decal or (0.0, 0.0, 0.0)
        nt.links.new(co, v.inputs[0])
        co = v.outputs[0]

    def un(d):
        td = _math(nt, "SUBTRACT", t, d)
        cz = nt.nodes.new("ShaderNodeCombineXYZ")
        nt.links.new(_math(nt, "MULTIPLY", td, defile), cz.inputs[2])
        v = nt.nodes.new("ShaderNodeVectorMath")
        v.operation = "SUBTRACT"
        nt.links.new(co, v.inputs[0])
        nt.links.new(cz.outputs[0], v.inputs[1])
        return _bruit(nt, v.outputs[0], echelle, detail, w=_math(nt, "MULTIPLY", td, vitesse), rugosite=rugosite)
    a, b = un(0.0), un(1.0)
    s = _math(nt, "SUBTRACT", 1.0, t)
    num = _math(nt, "ADD", _math(nt, "MULTIPLY", _math(nt, "SUBTRACT", a, 0.5), s), _math(nt, "MULTIPLY", _math(nt, "SUBTRACT", b, 0.5), t))
    den = _math(nt, "SQRT", _math(nt, "ADD", _math(nt, "MULTIPLY", s, s), _math(nt, "MULTIPLY", t, t)))
    return _math(nt, "ADD", 0.5, _math(nt, "DIVIDE", num, den))


def _emission(nt, couleur, force):
    e = nt.nodes.new("ShaderNodeEmission")
    if isinstance(couleur, tuple):
        e.inputs[0].default_value = (*couleur, 1)
    else:
        nt.links.new(couleur, e.inputs[0])
    if isinstance(force, (int, float)):
        e.inputs[1].default_value = force
    else:
        nt.links.new(force, e.inputs[1])
    return e.outputs[0]


def _ajouter(nt, a, b):
    n = nt.nodes.new("ShaderNodeAddShader")
    nt.links.new(a, n.inputs[0])
    nt.links.new(b, n.inputs[1])
    return n.outputs[0]


def _additif(nt, *emissions):
    """De la lumière qui s'ajoute à ce qu'il y a derrière, sans rien cacher (pour les planches sur fond noir) :
    transparent + les émissions données [(couleur, force), …]."""
    sortie = nt.nodes.new("ShaderNodeBsdfTransparent").outputs[0]
    for couleur, force in emissions:
        sortie = _ajouter(nt, sortie, _emission(nt, couleur, force))
    s = nt.nodes.new("ShaderNodeOutputMaterial")
    nt.links.new(sortie, s.inputs[0])
    return sortie


def _face(nt):
    """1 quand la surface regarde la caméra, 0 sur sa tranche (des halos doux sur des tubes)."""
    lw = nt.nodes.new("ShaderNodeLayerWeight")
    lw.inputs["Blend"].default_value = 0.5
    return _math(nt, "SUBTRACT", 1.0, lw.outputs["Facing"])


def _objet_bm(coll, nom, bm, mat=None, pos=(0, 0, 0), lisse=False):
    me = bpy.data.meshes.new(nom)
    bm.to_mesh(me)
    bm.free()
    if lisse:
        for p in me.polygons:
            p.use_smooth = True
    if mat:
        me.materials.append(mat)
    o = bpy.data.objects.new(nom, me)
    o.location = pos
    coll.objects.link(o)
    return o


def _plan(coll, nom, demi, pos=(0, 0, 0), mat=None, demi_z=None):
    """Un rectangle face à la caméra (plan x-z), de demi-largeur « demi » (et de demi-hauteur demi_z)."""
    bm = bmesh.new()
    hz = demi if demi_z is None else demi_z
    vs = [bm.verts.new((x * demi, 0, z * hz)) for x, z in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
    bm.faces.new(vs)
    return _objet_bm(coll, nom, bm, mat, pos)


def _boite(coll, nom, x0, x1, y0, y1, z0, z1, mat=None):
    """Une boîte (le domaine d'un volume), placée par ses bords ; son origine reste au centre du monde."""
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    for v in bm.verts:
        v.co = Vector((x0 + (v.co.x + 0.5) * (x1 - x0), y0 + (v.co.y + 0.5) * (y1 - y0), z0 + (v.co.z + 0.5) * (z1 - z0)))
    return _objet_bm(coll, nom, bm, mat)


def _soleil(coll, nom, force, rot, couleur=(1.0, 1.0, 1.0), angle=None):
    l = bpy.data.lights.new(nom, "SUN")
    l.energy = force
    l.color = couleur
    if angle is not None:
        l.angle = angle
    o = bpy.data.objects.new(nom, l)
    o.rotation_euler = tuple(math.radians(a) for a in rot)
    coll.objects.link(o)
    return o


# ---------------------------------------------------------------- les planches (flipbooks)
# chacune : images, taille d'une image (px), fond ("noir" : à ajouter en lumière sur le site ; "transparent" : à poser
# par-dessus), le cadre (ortho, en mètres), le centre visé, et sa fabrique (qui rend une fonction anim(coll, u, i))
def _flamme(coll):
    """Une flamme vivante, en boucle : une base large et chaude, un corps orange qui se balance, des langues qui se
    séparent en montant et des flammèches qui s'envolent. De la pure lumière (le site l'ajoute à l'image)."""
    m, nt = _mat("br_att_m_flamme")
    t = _anim(nt)
    x, y, z = _sep(nt, _coord(nt))
    h = _math(nt, "MULTIPLY", z, 1 / 2.0)  # 0 au pied, 1 en haut
    hc = _borne(nt, h)
    nW = _bruit_cycle(nt, t, 0.9, 2.0, 0.9, defile=2.2)  # le grand balancement
    nT = _bruit_cycle(nt, t, 3.0, 5.0, 1.7, defile=5.6, etire=(1.0, 1.0, 0.42), decal=(3.1, 1.7, 0.0), rugosite=0.6)  # les langues
    nF = _bruit_cycle(nt, t, 7.5, 3.0, 2.6, defile=9.5, decal=(-2.3, 5.1, 0.0))  # le scintillement
    balance = _math(nt, "MULTIPLY", _math(nt, "SUBTRACT", nW, 0.5), _math(nt, "ADD", 0.05, _math(nt, "MULTIPLY", hc, 1.15)))
    xr = _math(nt, "ADD", x, balance)
    yp = _math(nt, "MULTIPLY", y, 2.6)  # (une flamme plus mince en profondeur : ses langues restent nettes de face)
    r = _math(nt, "SQRT", _math(nt, "ADD", _math(nt, "MULTIPLY", xr, xr), _math(nt, "MULTIPLY", yp, yp)))
    # la silhouette : un pied arrondi, de plus en plus fine en montant
    pied = _math(nt, "SQRT", _borne(nt, _math(nt, "DIVIDE", _math(nt, "ADD", h, 0.05), 0.16)))
    largeur = _math(nt, "MULTIPLY", _math(nt, "MULTIPLY", pied, _math(nt, "POWER", _math(nt, "MAXIMUM", _math(nt, "SUBTRACT", 1.0, h), 0.0), 0.8)), 0.62)
    bord = _math(nt, "ADD", _math(nt, "SUBTRACT", largeur, r),
                 _math(nt, "ADD", _math(nt, "MULTIPLY", _math(nt, "SUBTRACT", nT, 0.5), _math(nt, "ADD", 0.2, _math(nt, "MULTIPLY", hc, 0.95))),
                       _math(nt, "MULTIPLY", _math(nt, "SUBTRACT", nF, 0.5), 0.17)))
    haut = _lisse(nt, 1.0, 0.6, _math(nt, "ADD", h, _math(nt, "MULTIPLY", _math(nt, "SUBTRACT", nT, 0.5), 0.75)))
    corps = _math(nt, "MULTIPLY", _lisse(nt, 0.0, 0.045, bord), haut)
    monte = _math(nt, "SUBTRACT", 1.0, _math(nt, "MULTIPLY", _math(nt, "ABSOLUTE", _math(nt, "SUBTRACT", h, 0.16)), 1.25))  # (le plus chaud un peu au-dessus du pied)
    chaleur = _borne(nt, _math(nt, "MULTIPLY", _math(nt, "POWER", _borne(nt, _math(nt, "DIVIDE", bord, _math(nt, "MAXIMUM", largeur, 0.07))), 0.8),
                               _math(nt, "ADD", 0.05, _math(nt, "MULTIPLY", monte, 1.02))))
    teinte = _rampe(nt, chaleur, [(0.0, (0.3, 0.02, 0.0)), (0.2, (0.75, 0.07, 0.003)), (0.42, (1.0, 0.24, 0.015)), (0.64, (1.0, 0.48, 0.06)),
                                  (0.84, (1.0, 0.76, 0.3)), (1.0, (1.0, 0.95, 0.8))])
    force = _math(nt, "MULTIPLY", corps, _math(nt, "ADD", 1.1, _math(nt, "MULTIPLY", _math(nt, "POWER", chaleur, 2.2), 8.5)))
    _volume(nt, corps, teinte, force, couleur=(0.0, 0.0, 0.0), absorption=(1.0, 1.0, 1.0))  # (pure lumière : rien n'absorbe)
    _boite(coll, "br_att_flamme", -1.0, 1.0, -1.0, 1.0, -0.25, 2.45, m)
    return lambda coll, u, i: None


def _explosion(coll):
    """Une boule de feu : un cœur blanc qui gonfle en choux-fleurs de flammes, refroidit en orange puis en rouge sombre,
    et finit en fumée grise qui monte et se troue."""
    m, nt = _mat("br_att_m_explosion")
    t = _anim(nt)
    # le rayon : très vite au début, puis il ralentit
    rayon = _math(nt, "ADD", 0.18, _math(nt, "MULTIPLY", 1.08, _math(nt, "SUBTRACT", 1.0, _math(nt, "POWER", _math(nt, "SUBTRACT", 1.0, t), 3.2))))
    # la fumée monte un peu en fin d'explosion
    co = _coord(nt)
    monte = nt.nodes.new("ShaderNodeCombineXYZ")
    nt.links.new(_math(nt, "MULTIPLY", _math(nt, "POWER", t, 2.0), 0.35), monte.inputs[2])
    co2 = nt.nodes.new("ShaderNodeVectorMath")
    co2.operation = "SUBTRACT"
    nt.links.new(co, co2.inputs[0])
    nt.links.new(monte.outputs[0], co2.inputs[1])
    co = co2.outputs[0]
    lg = nt.nodes.new("ShaderNodeVectorMath")
    lg.operation = "LENGTH"
    nt.links.new(co, lg.inputs[0])
    d = _math(nt, "DIVIDE", lg.outputs[1], rayon)
    # des boules de chou-fleur (gros bruit) et des volutes fines (petit bruit), qui changent avec le temps
    gros = _bruit(nt, co, 1.6, 3.0, w=_math(nt, "MULTIPLY", t, 1.8), rugosite=0.5)
    fin = _bruit(nt, co, 5.5, 8.0, w=_math(nt, "ADD", _math(nt, "MULTIPLY", t, 3.0), 7.0), rugosite=0.62)
    bord = _math(nt, "ADD", d, _math(nt, "ADD", _math(nt, "MULTIPLY", _math(nt, "SUBTRACT", gros, 0.5), 1.25), _math(nt, "MULTIPLY", _math(nt, "SUBTRACT", fin, 0.5), 0.55)))
    forme = _lisse(nt, 1.0, 0.72, bord)
    # à la fin, la fumée se troue et s'efface
    trous = _lisse(nt, 0.35, 0.65, _math(nt, "ADD", fin, _math(nt, "MULTIPLY", _lisse(nt, 0.55, 1.0, t), 0.55)))
    densite = _math(nt, "MULTIPLY", _math(nt, "MULTIPLY", forme, _math(nt, "SUBTRACT", 1.0, _math(nt, "MULTIPLY", trous, _lisse(nt, 0.5, 0.9, t)))), _math(nt, "SUBTRACT", 14.0, _math(nt, "MULTIPLY", t, 10.0)))
    # la chaleur : forte au cœur et au début, mangée par le bruit (les flammes dans la fumée)
    chaleur = _math(nt, "MULTIPLY", _math(nt, "SUBTRACT", 1.05, _math(nt, "MULTIPLY", t, 1.35)),
                    _math(nt, "SUBTRACT", 1.35, _math(nt, "ADD", _math(nt, "MULTIPLY", d, 0.95), _math(nt, "MULTIPLY", _math(nt, "SUBTRACT", fin, 0.5), 1.1))), borne=True)
    teinte = _rampe(nt, chaleur, [(0.0, (0.02, 0.015, 0.012)), (0.12, (0.32, 0.04, 0.008)), (0.32, (0.95, 0.22, 0.02)), (0.55, (1.0, 0.5, 0.06)), (0.78, (1.0, 0.82, 0.35)), (1.0, (1.0, 0.98, 0.9))])
    force = _math(nt, "MULTIPLY", _math(nt, "POWER", chaleur, 1.4), 45.0)
    _volume(nt, densite, teinte, force, couleur=(0.34, 0.32, 0.3))
    _sphere(coll, "br_att_explosion", 1.75, (0, 0, 0.15), m, sub=3)
    lampe = bpy.data.lights.new("br_att_lampe_explosion", "SUN")
    lampe.energy = 3.0
    lampe.color = (1.0, 0.92, 0.85)
    lo = bpy.data.objects.new("br_att_lampe_explosion", lampe)
    lo.rotation_euler = (math.radians(50), math.radians(-30), 0)
    coll.objects.link(lo)
    return lambda coll, u, i: None


def _fumee(coll):
    """Une bouffée de fumée : des volutes en choux-fleurs qui roulent vers l'extérieur et montent un peu, éclairées d'en
    haut (dessous plus sombre et bleuté), puis qui se trouent et se dissipent."""
    m, nt = _mat("br_att_m_fumee")
    t = _anim(nt)
    rayon = _math(nt, "ADD", 0.3, _math(nt, "MULTIPLY", 0.95, _math(nt, "SUBTRACT", 1.0, _math(nt, "POWER", _math(nt, "SUBTRACT", 1.0, t), 2.4))))
    co = _coord(nt)
    monte = nt.nodes.new("ShaderNodeCombineXYZ")
    nt.links.new(_math(nt, "MULTIPLY", _math(nt, "POWER", t, 1.6), 0.3), monte.inputs[2])
    co2 = nt.nodes.new("ShaderNodeVectorMath")
    co2.operation = "SUBTRACT"
    nt.links.new(co, co2.inputs[0])
    nt.links.new(monte.outputs[0], co2.inputs[1])
    co = co2.outputs[0]
    lg = nt.nodes.new("ShaderNodeVectorMath")
    lg.operation = "LENGTH"
    nt.links.new(co, lg.inputs[0])
    d = _math(nt, "DIVIDE", lg.outputs[1], rayon)
    # (les volutes grossissent avec la bouffée : le bruit est pris dans l'espace « gonflé »)
    gonfle = nt.nodes.new("ShaderNodeVectorMath")
    gonfle.operation = "DIVIDE"
    nt.links.new(co, gonfle.inputs[0])
    nt.links.new(rayon, gonfle.inputs[1])
    gros = _bruit(nt, gonfle.outputs[0], 1.25, 3.0, w=_math(nt, "MULTIPLY", t, 0.9), rugosite=0.5)
    fin = _bruit(nt, co, 4.2, 8.0, w=_math(nt, "ADD", _math(nt, "MULTIPLY", t, 1.6), 3.0), rugosite=0.62)
    bord = _math(nt, "ADD", d, _math(nt, "ADD", _math(nt, "MULTIPLY", _math(nt, "SUBTRACT", gros, 0.5), 1.45), _math(nt, "MULTIPLY", _math(nt, "SUBTRACT", fin, 0.5), 0.55)))
    forme = _lisse(nt, 1.0, 0.82, bord)
    melange = _math(nt, "ADD", _math(nt, "MULTIPLY", gros, 0.55), _math(nt, "MULTIPLY", fin, 0.45))
    seuil = _math(nt, "ADD", 0.35, _math(nt, "MULTIPLY", _borne(nt, _math(nt, "DIVIDE", _math(nt, "SUBTRACT", t, 0.35), 0.65)), 0.3))
    garde = _lisse(nt, 0.0, 0.06, _math(nt, "SUBTRACT", melange, seuil))  # (1 : la fumée reste ; elle se troue de plus en plus)
    densite = _math(nt, "MULTIPLY", _math(nt, "MULTIPLY", forme, garde),
                    _math(nt, "MULTIPLY", _math(nt, "SUBTRACT", 16.0, _math(nt, "MULTIPLY", t, 10.0)), _lisse(nt, 1.0, 0.85, t)))
    v = _volume(nt, densite, (0, 0, 0), 0.0, couleur=(0.66, 0.64, 0.62))
    try:
        v.inputs["Anisotropy"].default_value = 0.2
    except Exception:
        pass
    _sphere(coll, "br_att_fumee", 2.0, (0, 0, 0), m, sub=3)
    _soleil(coll, "br_att_soleil_fumee", 4.2, (32, -38, 0), (1.0, 0.96, 0.9))
    return lambda coll, u, i: None


def _eclair_forme(graine):
    """Un éclair de haut en bas : un tronc très brisé (déplacement du milieu) et des branches plus fines qui s'en détachent
    vers le bas, parfois fourchues. Rend [(points, rayon au départ, rayon au bout)]."""
    rnd = random.Random(graine)

    def briser(a, b, ecart, niveaux, decroit=0.55):
        pts = [a, b]
        for _ in range(niveaux):
            nv = [pts[0]]
            for p, q in zip(pts, pts[1:]):
                d = q - p
                perp = Vector((-d.z, 0.0, d.x))
                perp = perp.normalized() if perp.length > 1e-9 else Vector((1.0, 0.0, 0.0))
                mi = (p + q) * 0.5 + perp * rnd.uniform(-ecart, ecart) + Vector((0.0, rnd.uniform(-ecart, ecart) * 0.3, 0.0))
                nv += [mi, q]
            pts = nv
            ecart *= decroit
        return pts
    haut = Vector((rnd.uniform(-0.3, 0.3), 0, 1.22))
    bas = Vector((rnd.uniform(-0.15, 0.15), 0, -1.12))
    tronc = briser(haut, bas, 0.3, 7)
    lignes = [(tronc, 1.0, 0.8)]
    for _ in range(rnd.randint(3, 6)):
        k = rnd.randrange(len(tronc) // 8, len(tronc) * 7 // 10)
        d = tronc[k].copy()
        cote = rnd.choice((-1, 1))
        ang = math.radians(rnd.uniform(18, 62))
        lon = rnd.uniform(0.3, 0.85) * (1.0 - 0.4 * k / len(tronc))
        fin = d + Vector((cote * math.sin(ang) * lon, rnd.uniform(-0.1, 0.1), -math.cos(ang) * lon))
        br = briser(d, fin, 0.11 * lon / 0.5, 6)
        lignes.append((br, 0.62, 0.15))
        for _ in range(rnd.randint(0, 2)):
            k2 = rnd.randrange(len(br) // 5, len(br) * 4 // 5)
            d2 = br[k2].copy()
            ang2 = ang + math.radians(rnd.uniform(-35, 35))
            lon2 = lon * rnd.uniform(0.3, 0.5)
            fin2 = d2 + Vector((cote * math.sin(ang2) * lon2, 0, -math.cos(ang2) * lon2))
            lignes.append((briser(d2, fin2, 0.055 * lon2 / 0.25, 5), 0.42, 0.12))
    return lignes


def _eclair(coll):
    """16 éclairs différents (une forme par image), de haut en bas : un cœur blanc très fin, un halo bleu clair serré, un
    grand halo bleu doux ; de la lumière qui s'ajoute (fond noir)."""
    mats = []
    for nom, couleur, force, p, rayon in (("coeur", (0.92, 0.96, 1.0), 9.0, 0.3, 0.0085), ("halo", (0.45, 0.72, 1.0), 1.25, 2.0, 0.028),
                                          ("halo2", (0.24, 0.36, 1.0), 0.42, 3.0, 0.085)):
        m, nt = _mat(f"br_att_m_eclair_{nom}")
        _additif(nt, (couleur, _math(nt, "MULTIPLY", _math(nt, "POWER", _face(nt), p), force)))
        mats.append((nom, m, rayon))

    def anim(coll, u, i):
        for o in list(coll.objects):
            if o.name.startswith("br_att_eclair_"):
                d = o.data
                bpy.data.objects.remove(o, do_unlink=True)
                bpy.data.curves.remove(d)
        for k, (pts, r0, r1) in enumerate(_eclair_forme(2000 + i)):
            n = len(pts)
            for nom, m, rayon in mats:
                cu = bpy.data.curves.new(f"br_att_eclair_{nom}_{k}", "CURVE")
                cu.dimensions = "3D"
                cu.bevel_depth = rayon
                cu.bevel_resolution = 3
                try:
                    cu.use_fill_caps = True
                except Exception:
                    pass
                sp = cu.splines.new("POLY")
                sp.points.add(n - 1)
                for j, p in enumerate(pts):
                    sp.points[j].co = (p.x, p.y, p.z, 1)
                    sp.points[j].radius = r0 + (r1 - r0) * j / (n - 1)
                sp.use_smooth = True
                cu.materials.append(m)
                o = bpy.data.objects.new(f"br_att_eclair_{nom}_{k}", cu)
                coll.objects.link(o)
    return anim


def _cristal(bm, rayon, longueur, cotes=6, pointe=0.3, talon=0.1, aplati=1.0):
    """Un cristal (axe z) : un prisme à « cotes » faces, une pointe en haut, un petit talon pointu en bas."""
    bas = bm.verts.new((0, 0, -talon * longueur))
    zb = (1 - pointe) * longueur
    a = [bm.verts.new((math.cos(2 * PI * j / cotes) * rayon, math.sin(2 * PI * j / cotes) * rayon * aplati, 0)) for j in range(cotes)]
    b = [bm.verts.new((math.cos(2 * PI * j / cotes) * rayon * 0.9, math.sin(2 * PI * j / cotes) * rayon * 0.9 * aplati, zb)) for j in range(cotes)]
    haut = bm.verts.new((0, 0, longueur))
    for j in range(cotes):
        k = (j + 1) % cotes
        bm.faces.new((a[j], a[k], b[k], b[j]))
        bm.faces.new((b[j], b[k], haut))
        bm.faces.new((a[k], a[j], bas))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)


def _matiere_glace():
    """La glace : bleu profond de face, blanc-cyan sur les arêtes (Fresnel), des reflets nets ; « eclat » la fait briller."""
    m, nt = _mat("br_att_m_glace")
    lw = nt.nodes.new("ShaderNodeLayerWeight")
    lw.inputs["Blend"].default_value = 0.35
    fr = lw.outputs["Fresnel"]
    eclat = _valeur(nt, "eclat", 0.0)
    b = nt.nodes.new("ShaderNodeBsdfPrincipled")
    b.inputs["Base Color"].default_value = (0.12, 0.42, 0.85, 1)
    b.inputs["Roughness"].default_value = 0.06
    try:
        b.inputs["Specular IOR Level"].default_value = 1.0
    except Exception:
        pass
    couleur = _rampe(nt, _math(nt, "POWER", fr, 1.4), [(0.0, (0.01, 0.07, 0.26)), (0.5, (0.1, 0.42, 0.85)), (0.8, (0.5, 0.85, 1.0)), (1.0, (0.88, 0.98, 1.0))])
    nt.links.new(couleur, b.inputs["Emission Color"])
    nt.links.new(_math(nt, "ADD", _math(nt, "ADD", 0.35, _math(nt, "MULTIPLY", _math(nt, "POWER", fr, 2.4), 2.4)), _math(nt, "MULTIPLY", eclat, 1.8)),
                 b.inputs["Emission Strength"])
    b.inputs["Alpha"].default_value = 0.94
    s = nt.nodes.new("ShaderNodeOutputMaterial")
    nt.links.new(b.outputs[0], s.inputs[0])
    return m


def _matiere_paillette():
    """Une paillette : une petite étoile à quatre branches, blanche et bleutée, sur un carré (le reste transparent)."""
    m, nt = _mat("br_att_m_paillette")
    x, y, z = _sep(nt, _coord(nt))
    ax, az = _math(nt, "ABSOLUTE", x), _math(nt, "ABSOLUTE", z)
    bras_h = _math(nt, "MULTIPLY", _math(nt, "POWER", _math(nt, "MAXIMUM", _math(nt, "SUBTRACT", 1.0, ax), 0.0), 3.0), _exp(nt, _math(nt, "MULTIPLY", az, az), -700.0))
    bras_v = _math(nt, "MULTIPLY", _math(nt, "POWER", _math(nt, "MAXIMUM", _math(nt, "SUBTRACT", 1.0, az), 0.0), 3.0), _exp(nt, _math(nt, "MULTIPLY", ax, ax), -700.0))
    coeur = _exp(nt, _math(nt, "ADD", _math(nt, "MULTIPLY", ax, ax), _math(nt, "MULTIPLY", az, az)), -45.0)
    masque = _borne(nt, _math(nt, "ADD", _math(nt, "ADD", bras_h, bras_v), coeur))
    mix = nt.nodes.new("ShaderNodeMixShader")
    nt.links.new(masque, mix.inputs[0])
    nt.links.new(nt.nodes.new("ShaderNodeBsdfTransparent").outputs[0], mix.inputs[1])
    nt.links.new(_emission(nt, (0.85, 0.96, 1.0), 3.0), mix.inputs[2])
    s = nt.nodes.new("ShaderNodeOutputMaterial")
    nt.links.new(mix.outputs[0], s.inputs[0])
    return m


def _glace(coll):
    """Un éclat de glace qui sort du sol : des pics de cristal jaillissent en éventail (avec un sursaut), brillent un instant,
    puis volent en éclats — des morceaux qui partent en tournant, des paillettes, un souffle de givre."""
    mg = _matiere_glace()
    mp = _matiere_paillette()
    rnd = random.Random(11)
    O = Vector((0.0, 0.0, -0.95))  # le point d'impact (au sol)
    UB = 0.5  # le moment où tout casse
    pics = []
    for k in range(13):
        ang = math.radians(-64 + 128 * (k + rnd.uniform(-0.35, 0.35)) / 12)
        d = Vector((math.sin(ang), rnd.uniform(-0.5, 0.5), math.cos(ang))).normalized()
        lon = rnd.uniform(0.85, 1.4) * (1.0 - 0.32 * abs(ang) / 1.1)
        ray = rnd.uniform(0.075, 0.12) * (0.75 + 0.25 * lon)
        bm = bmesh.new()
        _cristal(bm, ray, lon, cotes=rnd.choice((5, 6, 6, 7)), pointe=rnd.uniform(0.22, 0.34), aplati=rnd.uniform(0.75, 1.0))
        o = _objet_bm(coll, f"br_att_glace_pic_{k}", bm, mg, O.copy())
        o.rotation_mode = "QUATERNION"
        o.rotation_quaternion = d.to_track_quat("Z", "Y") @ Matrix.Rotation(rnd.uniform(0, PI), 4, "Z").to_quaternion()
        pics.append((o, d, lon, ray, abs(ang) / 1.12 * 0.07 + rnd.uniform(0.0, 0.025)))
    for k in range(9):  # les petits, au pied
        ang = rnd.uniform(-1.35, 1.35)
        d = Vector((math.sin(ang), rnd.uniform(-0.6, 0.6), math.cos(ang) * 0.8 + 0.2)).normalized()
        lon = rnd.uniform(0.28, 0.5)
        ray = rnd.uniform(0.045, 0.07)
        bm = bmesh.new()
        _cristal(bm, ray, lon, cotes=6, pointe=0.3)
        p0 = O + Vector((rnd.uniform(-0.32, 0.32), rnd.uniform(-0.2, 0.2), 0.0))
        o = _objet_bm(coll, f"br_att_glace_petit_{k}", bm, mg, p0)
        o.rotation_mode = "QUATERNION"
        o.rotation_quaternion = d.to_track_quat("Z", "Y")
        pics.append((o, d, lon, ray, 0.03 + rnd.uniform(0.0, 0.06)))
    # les morceaux (cachés jusqu'à la casse) : le long de chaque pic
    morceaux = []
    for (o, d, lon, ray, _r) in pics:
        n = max(2, int(round(lon / 0.24)))
        for j in range(n):
            s = (j + 0.5) / n * lon
            bm = bmesh.new()
            taille = ray * rnd.uniform(0.85, 1.45)
            for _ in range(9):
                bm.verts.new((rnd.gauss(0, 1) * taille, rnd.gauss(0, 1) * taille, rnd.gauss(0, 1.6) * taille))
            bmesh.ops.convex_hull(bm, input=list(bm.verts))
            mo = _objet_bm(coll, f"br_att_glace_morceau_{len(morceaux)}", bm, mg, o.location + d * s)
            mo.rotation_euler = (rnd.uniform(0, 6.3), rnd.uniform(0, 6.3), rnd.uniform(0, 6.3))
            v = d * rnd.uniform(0.9, 1.7) * (0.6 + 0.6 * s / lon) + Vector((rnd.gauss(0, 0.45), rnd.gauss(0, 0.3), rnd.gauss(0, 0.4) + 0.5))
            morceaux.append((mo, o.location + d * s, v, Vector((rnd.uniform(-12, 12), rnd.uniform(-12, 12), rnd.uniform(-12, 12))), mo.rotation_euler.copy()))
    # les paillettes
    paillettes = []
    for k in range(26):
        p = _plan(coll, f"br_att_glace_paillette_{k}", 1.0, (0, -0.6, 0), mp)
        p.rotation_euler = (0, rnd.choice((0.0, 0.0, PI / 4)), 0)
        (o, d, lon, ray, _r) = pics[k % 13]
        s = rnd.uniform(0.25, 1.0) * lon
        base = o.location + d * s + Vector((rnd.uniform(-0.12, 0.12), -0.6, rnd.uniform(-0.12, 0.12)))
        paillettes.append((p, base, d * rnd.uniform(0.6, 1.4) + Vector((rnd.gauss(0, 0.4), 0, rnd.gauss(0, 0.4) + 0.4)), rnd.uniform(0.2, 0.42),
                           rnd.uniform(0.25, 0.45), rnd.uniform(0, 6.3), rnd.uniform(0.7, 1.25)))
    # le givre : un volume blanc-bleu au ras du sol, deux bouffées (la pousse, la casse)
    mv, nv = _mat("br_att_m_givre")
    t = _anim(nv)
    g_r, g_d = _valeur(nv, "givre_r", 0.3), _valeur(nv, "givre_d", 0.0)
    co = _coord(nv)
    ecrase = nv.nodes.new("ShaderNodeVectorMath")
    ecrase.operation = "MULTIPLY"
    ecrase.inputs[1].default_value = (1.0, 1.0, 1.55)
    nv.links.new(co, ecrase.inputs[0])
    lg = nv.nodes.new("ShaderNodeVectorMath")
    lg.operation = "LENGTH"
    nv.links.new(ecrase.outputs[0], lg.inputs[0])
    bn = _bruit(nv, co, 2.6, 5.0, w=_math(nv, "MULTIPLY", t, 1.4), rugosite=0.6)
    bn2 = _bruit(nv, co, 7.0, 3.0, w=_math(nv, "ADD", _math(nv, "MULTIPLY", t, 2.0), 4.0))
    forme = _lisse(nv, 1.0, 0.55, _math(nv, "ADD", _math(nv, "DIVIDE", lg.outputs[1], g_r), _math(nv, "MULTIPLY", _math(nv, "SUBTRACT", bn, 0.5), 0.9)))
    dens = _math(nv, "MULTIPLY", _math(nv, "MULTIPLY", forme, g_d), _lisse(nv, 0.3, 0.6, bn2))
    _volume(nv, dens, (0.55, 0.82, 1.0), _math(nv, "MULTIPLY", dens, 0.08), couleur=(0.84, 0.94, 1.0))
    _sphere(coll, "br_att_givre", 1.9, O.copy(), mv, sub=3)
    _soleil(coll, "br_att_soleil_glace", 3.2, (48, 28, 0), (1.0, 0.98, 0.95))
    _soleil(coll, "br_att_contre_glace", 2.2, (-70, -40, 0), (0.6, 0.85, 1.0))

    def anim(coll, u, i):
        for (o, d, lon, ray, retard) in pics:
            p = max(0.0, min(1.0, (u - retard) / 0.15))
            k = 1 + 2.4 * (p - 1) ** 3 + 1.4 * (p - 1) ** 2 if p > 0 else 0.0  # (sort vite, dépasse un peu, se pose)
            k *= 1.0 + 0.04 * max(0.0, min(1.0, (u - 0.2) / 0.3))
            o.hide_render = u >= UB or p <= 0.0
            o.scale = (0.55 + 0.45 * min(1.0, p * 1.4), 0.55 + 0.45 * min(1.0, p * 1.4), max(0.001, k))
        e = 0.0
        if 0.22 <= u < UB:
            e = math.sin((u - 0.22) / (UB - 0.22) * PI) * 0.8
        if UB <= u < UB + 0.08:
            e = 1.6 * (1 - (u - UB) / 0.08)
        _regler(mg, eclat=e)
        tau = max(0.0, u - UB) * 2.0
        for (mo, p0, v, spin, rot0) in morceaux:
            mo.hide_render = u < UB
            mo.location = p0 + v * tau + Vector((0.0, 0.0, -1.3 * tau * tau))
            mo.rotation_euler = (rot0.x + spin.x * tau, rot0.y + spin.y * tau, rot0.z + spin.z * tau)
            f = max(0.0, 1.0 - max(0.0, (u - UB) / (1 - UB)) ** 1.6)
            mo.scale = (f, f, f)
        for (p, base, v, debut, vie, phase, taille) in paillettes:
            a = (u - debut) / vie
            vis = 0.0 < a < 1.0
            p.hide_render = not vis
            if vis:
                tw = (0.55 + 0.45 * math.sin(phase + u * 40.0)) * math.sin(a * PI)
                s = max(0.0005, 0.075 * tw * taille)
                p.scale = (s, s, s)
                p.location = base + v * (max(0.0, u - UB) * 1.4) + Vector((0.0, 0.0, 0.06 * (u - debut)))
        if u < UB:
            gr = 0.25 + 0.75 * (1 - (1 - min(1.0, u / 0.3)) ** 2)
            gd = 6.0 * min(1.0, u / 0.08) * (1 - 0.55 * min(1.0, u / UB))
        else:
            w = (u - UB) / (1 - UB)
            gr = 1.0 + 0.55 * (1 - (1 - w) ** 2)
            gd = (2.7 + 3.0 * max(0.0, 1 - w / 0.15)) * (1 - w) ** 1.4
        _regler(mv, givre_r=gr, givre_d=gd)
    return anim


def _lave(coll):
    """Une gerbe de lave : un jet épais jaillit du sol, se casse en grosses gouttes étirées qui retombent en arc et s'étalent
    en flaques ; en refroidissant, une croûte noire se fend de lave. Des braises s'envolent."""
    m, nt = _mat("br_att_m_lave")
    t = _anim(nt)
    froid = _valeur(nt, "froid", 0.0)
    co = _coord(nt)
    # la croûte : des plaques (voronoï, distance au bord) déformées par un bruit
    db = nt.nodes.new("ShaderNodeTexNoise")
    db.inputs["Scale"].default_value = 1.6
    db.inputs["Detail"].default_value = 2.0
    nt.links.new(co, db.inputs["Vector"])
    dv = nt.nodes.new("ShaderNodeVectorMath")
    dv.operation = "MULTIPLY_ADD"
    dv.inputs[1].default_value = (0.45, 0.45, 0.45)
    nt.links.new(db.outputs["Color"], dv.inputs[0])
    nt.links.new(co, dv.inputs[2])
    vor = nt.nodes.new("ShaderNodeTexVoronoi")
    vor.feature = "DISTANCE_TO_EDGE"
    vor.inputs["Scale"].default_value = 3.4
    nt.links.new(dv.outputs[0], vor.inputs["Vector"])
    dist = vor.outputs["Distance"]
    largeur = _math(nt, "ADD", 0.03, _math(nt, "MULTIPLY", _math(nt, "SUBTRACT", 1.0, froid), 0.17))
    fente = _math(nt, "SUBTRACT", 1.0, _lisse(nt, 0.0, 1.0, _math(nt, "DIVIDE", _math(nt, "SUBTRACT", dist, _math(nt, "MULTIPLY", largeur, 0.35)), _math(nt, "MULTIPLY", largeur, 0.65))))
    tache = _bruit(nt, co, 1.8, 3.0, w=_math(nt, "MULTIPLY", t, 2.0))
    tache2 = _bruit(nt, co, 5.5, 4.0, w=_math(nt, "ADD", _math(nt, "MULTIPLY", t, 3.0), 2.0))
    croute = _math(nt, "MULTIPLY", _math(nt, "SUBTRACT", 1.0, fente), _lisse(nt, 0.08, 0.5, _math(nt, "ADD", froid, _math(nt, "MULTIPLY", _math(nt, "SUBTRACT", tache, 0.5), 0.7))))
    veine = _lisse(nt, 0.56, 0.64, _bruit(nt, co, 3.2, 4.0, w=_math(nt, "ADD", _math(nt, "MULTIPLY", t, 2.5), 7.0), rugosite=0.6))  # (veines sombres qui coulent)
    chaleur = _borne(nt, _math(nt, "MULTIPLY", _math(nt, "MULTIPLY", _math(nt, "SUBTRACT", 1.0, croute), _math(nt, "SUBTRACT", 1.0, _math(nt, "MULTIPLY", froid, 0.55))),
                               _math(nt, "SUBTRACT", _math(nt, "ADD", 0.62, _math(nt, "MULTIPLY", _math(nt, "SUBTRACT", tache2, 0.5), 2.6)), _math(nt, "MULTIPLY", veine, 0.45))))
    teinte = _rampe(nt, chaleur, [(0.0, (0.0, 0.0, 0.0)), (0.2, (0.3, 0.012, 0.0)), (0.45, (0.85, 0.09, 0.0)), (0.7, (1.0, 0.3, 0.015)),
                                  (0.88, (1.0, 0.55, 0.09)), (1.0, (1.0, 0.8, 0.36))])
    b = nt.nodes.new("ShaderNodeBsdfPrincipled")
    b.inputs["Base Color"].default_value = (0.032, 0.024, 0.021, 1)
    nt.links.new(_math(nt, "ADD", 0.3, _math(nt, "MULTIPLY", croute, 0.3)), b.inputs["Roughness"])
    try:
        b.inputs["Specular IOR Level"].default_value = 0.7
    except Exception:
        pass
    nt.links.new(teinte, b.inputs["Emission Color"])
    b.inputs["Emission Strength"].default_value = 1.0
    s = nt.nodes.new("ShaderNodeOutputMaterial")
    nt.links.new(b.outputs[0], s.inputs[0])
    mb = bpy.data.metaballs.new("br_att_lave")
    mb.resolution = 0.03
    mb.render_resolution = 0.018
    mb.threshold = 0.6
    mb.materials.append(m)
    o = bpy.data.objects.new("br_att_lave", mb)
    coll.objects.link(o)
    rnd = random.Random(9)
    SOL, G, T = -1.25, 7.0, 1.5
    gouttes = []
    for k in range(24):  # le jet : un flot continu de grosses gouttes étirées
        el = mb.elements.new()
        el.type = "ELLIPSOID"
        gouttes.append((el, Vector((rnd.gauss(0, 0.04), rnd.gauss(0, 0.03), SOL)), Vector((rnd.gauss(0, 0.22), rnd.gauss(0, 0.1), rnd.uniform(4.5, 5.5) - 0.02 * k)),
                        rnd.uniform(0.16, 0.25), k * 0.0085))
    for k in range(34):  # les gouttes qui partent en arc
        el = mb.elements.new()
        el.type = "ELLIPSOID"
        a = math.radians(rnd.uniform(12, 48)) * rnd.choice((-1, 1))
        s = rnd.uniform(2.4, 3.6)
        gouttes.append((el, Vector((rnd.gauss(0, 0.08), rnd.gauss(0, 0.05), SOL + 0.05)), Vector((math.sin(a) * s, rnd.gauss(0, 0.35), math.cos(a) * s)),
                        rnd.uniform(0.08, 0.16), rnd.uniform(0.04, 0.2)))
    # les braises
    mbr = _lueur("br_att_m_braise_lave", (1.0, 0.3, 0.03), 1.35)
    braises = []
    for k in range(26):
        sp = _sphere(coll, f"br_att_lave_braise_{k}", rnd.uniform(0.026, 0.05), (0, 0, SOL), mbr, sub=1)
        braises.append((sp, Vector((rnd.gauss(0, 0.1), rnd.gauss(0, 0.05), SOL + 0.1)), Vector((rnd.gauss(0, 0.9), rnd.gauss(0, 0.3), rnd.uniform(2.0, 4.0))),
                        rnd.uniform(0.04, 0.4), rnd.uniform(0.35, 0.6)))
    _soleil(coll, "br_att_soleil_lave", 2.4, (35, 0, 35), (1.0, 0.95, 0.9))
    _soleil(coll, "br_att_contre_lave", 1.4, (-60, 0, -150), (1.0, 0.5, 0.25))

    def anim(coll, u, i):
        _regler(m, froid=_ss(0.22, 0.95, u))
        for el, p0, v, r, depart in gouttes:
            tau = (u - depart) * T
            if tau <= 0:
                el.co = p0
                el.radius = 0.0005
                el.size_x = el.size_y = el.size_z = 1.0
                continue
            p = p0 + v * tau + Vector((0.0, 0.0, -0.5 * G * tau * tau))
            vz = v.z - G * tau
            ri = r * (1.0 - 0.22 * min(1.0, tau / 1.2)) * min(1.0, tau / 0.05)
            if p.z <= SOL:  # posée : une flaque
                tsol = (v.z + math.sqrt(max(0.0, v.z * v.z + 2 * G * (p0.z - SOL)))) / G
                ps = p0 + v * tsol + Vector((0.0, 0.0, -0.5 * G * tsol * tsol))
                etale = min(1.0, (tau - tsol) / 0.18)
                el.co = (ps.x + v.x * 0.04 * etale, ps.y, SOL + ri * 0.25)
                el.radius = ri
                el.size_x = el.size_y = 1.0 + 0.9 * etale
                el.size_z = 1.0 - 0.62 * etale
                el.rotation = (1.0, 0.0, 0.0, 0.0)
                continue
            vit = Vector((v.x, v.y, vz))
            etire = 1.0 + min(0.7, 0.11 * vit.length)
            el.co = p
            el.radius = ri
            el.size_x = etire
            el.size_y = el.size_z = 1.0 / math.sqrt(etire)
            el.rotation = vit.normalized().to_track_quat("X", "Z") if vit.length > 1e-6 else (1.0, 0.0, 0.0, 0.0)
        for sp, p0, v, depart, vie in braises:
            a = (u - depart) / vie
            sp.hide_render = not (0.0 < a < 1.0)
            if 0.0 < a < 1.0:
                tau = (u - depart) * T
                tr = 1.0 - math.exp(-1.6 * tau)
                sp.location = p0 + v * (tr / 1.6) + Vector((0.0, 0.0, -0.6 * tau * tau))
                k = math.sin(min(1.0, a * 4.0) * PI / 2) * (1 - a ** 2)
                sp.scale = (k, k, k)
    return anim


def _lumiere(coll):
    """Un éclat de lumière : un flash qui naît d'un point, des rayons d'or qui jaillissent puis tournent lentement, un
    anneau qui s'élargit, un trait de lumière horizontal ; tout s'éteint en douceur. De la lumière qui s'ajoute."""
    # le plan du fond : halo, anneau et trait, tout calculé dans un seul carré face à la caméra
    m, nt = _mat("br_att_m_lumiere_plan")
    x, y, z = _sep(nt, _coord(nt))
    r = _math(nt, "SQRT", _math(nt, "ADD", _math(nt, "MULTIPLY", x, x), _math(nt, "MULTIPLY", z, z)))
    k, ar, af, tf, tl = (_valeur(nt, n) for n in ("k", "anneau_r", "anneau_f", "trait_f", "trait_l"))
    bordure = _lisse(nt, 1.24, 0.9, r)
    halo = _math(nt, "MULTIPLY", _math(nt, "MULTIPLY", k, bordure),
                 _math(nt, "ADD", _math(nt, "MULTIPLY", _exp(nt, _math(nt, "MULTIPLY", r, r), -1 / 0.15 ** 2), 2.4), _math(nt, "MULTIPLY", _exp(nt, r, -1 / 0.28), 0.8)))
    dr = _math(nt, "SUBTRACT", r, ar)
    anneau = _math(nt, "MULTIPLY", _math(nt, "MULTIPLY", af, bordure), _exp(nt, _math(nt, "MULTIPLY", dr, dr), -1 / 0.032 ** 2))
    trait = _math(nt, "MULTIPLY", _math(nt, "MULTIPLY", tf, _lisse(nt, 1.24, 0.95, _math(nt, "ABSOLUTE", x))),
                  _math(nt, "MULTIPLY", _exp(nt, _math(nt, "MULTIPLY", z, z), -1 / 0.011 ** 2), _math(nt, "EXPONENT", _math(nt, "DIVIDE", _math(nt, "ABSOLUTE", x), _math(nt, "MULTIPLY", tl, -1.0)))))
    _additif(nt, ((1.0, 0.8, 0.45), halo), ((1.0, 0.93, 0.76), anneau), ((1.0, 0.88, 0.62), trait))
    _plan(coll, "br_att_lumiere_plan", 1.25, (0, 0.4, 0), m)
    # le cœur
    mc, nc = _mat("br_att_m_lumiere_coeur")
    _additif(nc, ((1.0, 0.98, 0.92), 10.0))
    coeur = _sphere(coll, "br_att_lumiere_coeur", 0.085, (0, -0.2, 0), mc, sub=3)
    # les rayons : x le long du rayon (0 → 1), z en travers ; plus forts au pied, doux sur les bords
    mats = []
    for nom, demi, couleur in (("long", 0.03, (1.0, 0.86, 0.55)), ("court", 0.055, (1.0, 0.82, 0.48))):
        mr, nr = _mat(f"br_att_m_lumiere_rayon_{nom}")
        rx, ry, rz = _sep(nr, _coord(nr))
        kr = _valeur(nr, "kr")
        w = _math(nr, "ADD", _math(nr, "MULTIPLY", _math(nr, "SUBTRACT", 1.0, rx), demi), 0.0005)
        travers = _borne(nr, _math(nr, "DIVIDE", _math(nr, "ABSOLUTE", rz), w))
        f = _math(nr, "MULTIPLY", _math(nr, "MULTIPLY", kr, _math(nr, "POWER", _math(nr, "MAXIMUM", _math(nr, "SUBTRACT", 1.0, rx), 0.0), 1.3)),
                  _math(nr, "SUBTRACT", 1.0, _math(nr, "MULTIPLY", travers, travers)))
        _additif(nr, (couleur, f))
        mats.append((mr, demi))
    rnd = random.Random(3)
    rayons = []
    for k in range(28):
        mr, demi = mats[k % 2]
        bm = bmesh.new()
        a_, b_, c_ = bm.verts.new((0, 0, -demi)), bm.verts.new((1, 0, 0)), bm.verts.new((0, 0, demi))
        bm.faces.new((a_, b_, c_))
        o = _objet_bm(coll, f"br_att_lumiere_rayon_{k}", bm, mr, (0, -0.1 - 0.004 * k, 0))
        lon = rnd.uniform(0.85, 1.15) if k % 2 == 0 else rnd.uniform(0.35, 0.6)
        rayons.append((o, 2 * PI * k / 28 + rnd.uniform(-0.09, 0.09), lon, rnd.choice((-1, 1)) * rnd.uniform(0.25, 0.5)))

    def anim(coll, u, i):
        montee = 1 - (1 - min(1.0, u / 0.08)) ** 3
        desc = 1 - _ss(0.28, 1.0, u)
        k = (0.12 + 0.88 * montee) * desc ** 1.25
        pousse = 1 - (1 - min(1.0, u / 0.18)) ** 2
        _regler(m, k=k, anneau_r=0.06 + 1.05 * (1 - (1 - u) ** 2.3), anneau_f=1.5 * (1 - u) ** 1.7 * min(1.0, u / 0.05), trait_f=1.6 * k, trait_l=0.18 + 0.55 * pousse)
        pop = 1 + 0.35 * math.exp(-((u - 0.06) / 0.04) ** 2)
        s = (0.4 + 1.05 * k) * pop
        coeur.scale = (s, s, s)
        _regler(mats[0][0], kr=1.6 * k)
        _regler(mats[1][0], kr=1.1 * k)
        for o, a, lon, sens in rayons:
            o.rotation_euler = (0, -(a + u * sens), 0)
            o.scale = (max(0.001, lon * (0.1 + 0.9 * pousse) * (0.75 + 0.25 * k)), 1, 0.5 + 0.9 * k)
    return anim


PLANCHES = {
    "flamme": {"images": 64, "taille": 192, "fond": "noir", "cadre": 2.6, "centre": (0, 0, 1.1), "fabrique": _flamme, "boucle": True, "echantillons": 48},
    "explosion": {"images": 64, "taille": 192, "fond": "transparent", "cadre": 3.4, "centre": (0, 0, 0.2), "fabrique": _explosion, "echantillons": 64},
    "fumee": {"images": 48, "taille": 160, "fond": "transparent", "cadre": 3.6, "centre": (0, 0, 0.1), "fabrique": _fumee, "echantillons": 48,
              "ambiance": (0.42, 0.46, 0.55, 0.55)},
    "eclair": {"images": 16, "taille": 256, "fond": "noir", "cadre": 2.6, "centre": (0, 0, 0.05), "fabrique": _eclair, "echantillons": 32, "rebonds": 64},
    "glace": {"images": 48, "taille": 192, "fond": "transparent", "cadre": 3.0, "centre": (0, 0, 0), "fabrique": _glace, "echantillons": 48,
              "ambiance": (0.3, 0.5, 0.9, 0.32), "rebonds": 24},
    "lave": {"images": 48, "taille": 192, "fond": "transparent", "cadre": 3.4, "centre": (0, 0, 0.1), "fabrique": _lave, "echantillons": 48,
             "ambiance": (0.4, 0.2, 0.12, 0.35)},
    "lumiere": {"images": 32, "taille": 192, "fond": "noir", "cadre": 2.4, "centre": (0, 0, 0), "fabrique": _lumiere, "echantillons": 48, "rebonds": 64},
}


class _Scene:
    """Ce qu'un rendu change dans la scène, remis comme avant à la sortie (même en cas d'erreur)."""
    def __init__(self, coll):
        self.coll = coll

    def __enter__(self):
        sc = bpy.context.scene
        im = sc.render.image_settings
        self.avant = {
            "cols": {c.name: (c.hide_render, c.hide_viewport) for c in sc.collection.children}, "objs": {o.name: o.hide_render for o in sc.collection.objects},
            "monde": sc.world, "cam": sc.camera, "res": (sc.render.resolution_x, sc.render.resolution_y, sc.render.resolution_percentage), "moteur": sc.render.engine,
            "vue": (sc.view_settings.view_transform, sc.view_settings.look, sc.view_settings.exposure), "format": (im.file_format, im.color_mode, im.color_depth),
            "fichier": sc.render.filepath, "transp": sc.render.film_transparent, "ech": sc.cycles.samples, "debruit": sc.cycles.use_denoising,
            "vol": (sc.cycles.volume_bounces, sc.cycles.volume_step_rate, sc.cycles.volume_max_steps), "appareil": sc.cycles.device,
            "transp_rebonds": sc.cycles.transparent_max_bounces,
        }
        for c in sc.collection.children:
            c.hide_render = c.name != self.coll.name
        self.coll.hide_render = False
        self.coll.hide_viewport = False
        for o in sc.collection.objects:
            o.hide_render = True
        return self

    def __exit__(self, *_):
        sc = bpy.context.scene
        im = sc.render.image_settings
        a = self.avant
        for c in sc.collection.children:
            if c.name in a["cols"]:
                c.hide_render, c.hide_viewport = a["cols"][c.name]
        self.coll.hide_render = True
        for o in sc.collection.objects:
            if o.name in a["objs"]:
                o.hide_render = a["objs"][o.name]
        sc.world, sc.camera = a["monde"], a["cam"]
        sc.render.resolution_x, sc.render.resolution_y, sc.render.resolution_percentage = a["res"]
        sc.render.engine = a["moteur"]
        try:
            sc.view_settings.view_transform, sc.view_settings.look, sc.view_settings.exposure = a["vue"]
            im.file_format, im.color_mode, im.color_depth = a["format"]
            sc.cycles.samples, sc.cycles.use_denoising = a["ech"], a["debruit"]
            sc.cycles.volume_bounces, sc.cycles.volume_step_rate, sc.cycles.volume_max_steps = a["vol"]
            sc.cycles.device = a["appareil"]
            sc.cycles.transparent_max_bounces = a["transp_rebonds"]
        except Exception:
            pass
        sc.render.filepath, sc.render.film_transparent = a["fichier"], a["transp"]
        return False


def _gpu(erreurs):
    sc = bpy.context.scene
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
                    return
            except Exception:
                continue
    except Exception as e:
        erreurs.append("gpu : " + str(e)[:120])


def planche(nom, images=None, taille=None, echantillons=None, archive=True):
    """Rend la planche « nom » image par image (fond noir ou transparent) dans rendus\\attaques\\<nom>\\000.png…,
    puis la range dans rendus\\attaques\\<nom>.zip. images : seulement ces numéros (pour un essai)."""
    t0 = time.time()
    P = PLANCHES[nom]
    n = P["images"]
    taille = taille or P["taille"]
    ech = echantillons or P["echantillons"]
    dossier = os.path.join(RENDUS, nom)
    os.makedirs(dossier, exist_ok=True)
    suivi = os.path.join(RENDUS, nom + ".json")
    coll = collection("br_att_" + nom)
    anim = P["fabrique"](coll)
    erreurs, faites = [], 0
    liste = list(range(n)) if images is None else list(images)
    sc = bpy.context.scene
    with _Scene(coll):
        try:
            cam = bpy.data.cameras.new("br_att_cam")
            cam.type = "ORTHO"
            cam.ortho_scale = P["cadre"]
            co = bpy.data.objects.new("br_att_cam", cam)
            centre = Vector(P["centre"])
            co.location = centre + Vector((0, -8.0, 0))
            co.rotation_euler = (centre - co.location).to_track_quat("-Z", "Y").to_euler()
            coll.objects.link(co)
            sc.camera = co
            w = bpy.data.worlds.get("br_att_monde") or bpy.data.worlds.new("br_att_monde")
            w.use_nodes = True
            f = w.node_tree.nodes.get("Background")
            if f:
                # (fond noir : aucune lumière du monde ; fond transparent : une « ambiance » qui éclaire sans se voir)
                amb = P.get("ambiance") if P["fond"] == "transparent" else None
                f.inputs[0].default_value = (*amb[:3], 1) if amb else (0, 0, 0, 1)
                f.inputs[1].default_value = amb[3] if amb else 0.0
            sc.world = w
            sc.render.engine = "CYCLES"
            _gpu(erreurs)
            sc.cycles.samples = ech
            sc.cycles.use_denoising = True
            try:
                sc.cycles.transparent_max_bounces = P.get("rebonds", 8)
            except Exception:
                pass
            try:
                sc.cycles.volume_bounces = 0
                sc.cycles.volume_step_rate = 0.5
                sc.cycles.volume_max_steps = 512
            except Exception:
                pass
            try:
                sc.view_settings.view_transform = "Standard"
                sc.view_settings.look = "None"
            except Exception:
                pass
            sc.view_settings.exposure = 0.0
            sc.render.resolution_x = sc.render.resolution_y = taille
            sc.render.resolution_percentage = 100
            sc.render.film_transparent = P["fond"] == "transparent"
            im = sc.render.image_settings
            im.file_format = "PNG"
            im.color_mode = "RGBA" if P["fond"] == "transparent" else "RGB"
            try:
                im.color_depth = "8"
                im.compression = 40
            except Exception:
                pass
            for i in liste:
                u = i / n if P.get("boucle") else i / max(1, n - 1)
                _regler_temps(coll, u)
                anim(coll, u, i)
                sc.render.filepath = os.path.join(dossier, f"{i:03d}.png")
                bpy.ops.render.render(write_still=True)
                faites += 1
                with open(suivi, "w", encoding="utf-8") as fch:
                    json.dump({"planche": nom, "version": VERSION, "etape": "rendu", "fait": faites, "sur": len(liste), "temps": round(time.time() - t0, 1)}, fch)
        except Exception as e:
            erreurs.append(repr(e)[:400])
        finally:
            for o in list(coll.objects):
                if o.name == "br_att_cam":
                    d = o.data
                    bpy.data.objects.remove(o, do_unlink=True)
                    bpy.data.cameras.remove(d)
    bilan = {"planche": nom, "version": VERSION, "etape": "fini", "fait": faites, "sur": len(liste), "temps": round(time.time() - t0, 1), "erreurs": erreurs[:5], "dossier": dossier,
             "images": n, "taille": taille, "fond": P["fond"], "boucle": bool(P.get("boucle"))}
    if archive and images is None and not erreurs:
        z = os.path.join(RENDUS, nom + ".zip")
        with zipfile.ZipFile(z, "w", zipfile.ZIP_STORED) as a:
            for i in range(n):
                a.write(os.path.join(dossier, f"{i:03d}.png"), f"{i:03d}.png")
        bilan["archive"] = z
        bilan["octets"] = os.path.getsize(z)
    with open(suivi, "w", encoding="utf-8") as fch:
        json.dump(bilan, fch)
    return bilan


def toutes_les_planches(**reglages):
    return {nom: planche(nom, **reglages) for nom in PLANCHES}


# ---------------------------------------------------------------- les modèles des ultimes (GLB)
def _couleurs(me, f):
    """Les couleurs des sommets : f(position, normale) → (r, g, b) ; rangées dans « Col » (exportées en COLOR_0)."""
    try:
        a = me.color_attributes.new(name="Col", type="BYTE_COLOR", domain="POINT")
    except Exception:
        a = me.vertex_colors.new(name="Col")
    for k, v in enumerate(me.vertices):
        c = f(v.co, v.normal)
        a.data[k].color = (*c, 1.0)
    try:
        me.color_attributes.active_color = a
        me.color_attributes.render_color_index = 0
    except Exception:
        pass


def _braise(p, nrm, sombre=(0.07, 0.035, 0.03), chaud=(1.0, 0.32, 0.04), echelle=3.0, largeur=0.12):
    """Écailles de charbon fendues de braise : la braise suit les creux d'un bruit (les fentes)."""
    n = noise.noise(p * echelle)
    fente = max(0.0, 1.0 - abs(n) / largeur)
    k = fente ** 1.5
    return tuple(sombre[j] * (1 - k) + chaud[j] * k for j in range(3))


def _depuis_bmesh(coll, nom, bm, couleur=None, lisse=True):
    me = bpy.data.meshes.new(nom)
    bm.normal_update()
    bm.to_mesh(me)
    bm.free()
    for p in me.polygons:
        p.use_smooth = lisse
    if couleur:
        _couleurs(me, couleur)
    o = bpy.data.objects.new(nom, me)
    coll.objects.link(o)
    return o


def _tube(bm, chemin, rayons, cotes=12, aplati=1.0):
    """Un tube le long d'une suite de points (rayon par point) ; renvoie les anneaux de sommets."""
    anneaux = []
    for k, (p, r) in enumerate(zip(chemin, rayons)):
        q = chemin[min(k + 1, len(chemin) - 1)] - chemin[max(k - 1, 0)]
        q.normalize()
        haut = Vector((0, 0, 1)) if abs(q.z) < 0.9 else Vector((0, 1, 0))
        x = q.cross(haut).normalized()
        y = x.cross(q).normalized()
        anneaux.append([bm.verts.new(p + (x * math.cos(a) * r + y * math.sin(a) * r * aplati)) for a in [2 * PI * j / cotes for j in range(cotes)]])
    for a, b in zip(anneaux, anneaux[1:]):
        for j in range(cotes):
            bm.faces.new((a[j], a[(j + 1) % cotes], b[(j + 1) % cotes], b[j]))
    return anneaux


def _bouchon(bm, anneau, pointe):
    v = bm.verts.new(pointe)
    n = len(anneau)
    for j in range(n):
        bm.faces.new((anneau[(j + 1) % n], anneau[j], v))


def _dragon(coll):
    """Le dragon de braise (inventé) : une tête longue aux cornes couchées et à la crinière de flammes, un anneau du corps
    avec sa crête, une queue en pointe de flamme. L'avant regarde vers +Y ; une unité = un mètre (le site met l'échelle)."""
    # la tête
    bm = bmesh.new()
    chemin = [Vector((0, y, 0.05 * math.sin(y * 2))) for y in [-0.55 + 1.45 * k / 14 for k in range(15)]]
    rayons = [0.3 * math.sin(min(1.0, (k + 1) / 5) * PI / 2) * (1 - 0.55 * max(0.0, (k - 5) / 9)) for k in range(15)]
    anneaux = _tube(bm, chemin, rayons, cotes=14, aplati=0.72)
    _bouchon(bm, anneaux[-1], chemin[-1] + Vector((0, 0.12, -0.02)))
    _bouchon(bm, list(reversed(anneaux[0])), chemin[0] + Vector((0, -0.06, 0)))
    # la mâchoire, un peu ouverte
    ch2 = [Vector((0, y, -0.2 - 0.12 * (y + 0.1))) for y in [-0.1 + 0.95 * k / 8 for k in range(9)]]
    a2 = _tube(bm, ch2, [0.15 * (1 - 0.6 * k / 8) for k in range(9)], cotes=10, aplati=0.45)
    _bouchon(bm, a2[-1], ch2[-1] + Vector((0, 0.06, -0.02)))
    _bouchon(bm, list(reversed(a2[0])), ch2[0] + Vector((0, -0.05, 0)))
    # deux cornes couchées vers l'arrière, recourbées
    for cote in (-1, 1):
        ch = [Vector((cote * (0.16 + 0.1 * t), -0.25 - 0.75 * t, 0.2 + 0.32 * t - 0.25 * t * t)) for t in [k / 7 for k in range(8)]]
        an = _tube(bm, ch, [0.075 * (1 - k / 7) + 0.008 for k in range(8)], cotes=8)
        _bouchon(bm, an[-1], ch[-1] + Vector((cote * 0.02, -0.08, -0.04)))
    # la crinière : des lames de flamme le long de la nuque
    rnd = random.Random(21)
    for k in range(7):
        y0 = -0.5 + 0.12 * k
        h = 0.32 + rnd.uniform(-0.06, 0.1)
        base = [bm.verts.new((s * 0.04, y0 + d, 0.22)) for s, d in ((-1, 0.0), (1, 0.0), (1, 0.12), (-1, 0.12))]
        haut = bm.verts.new((0, y0 - 0.22, 0.22 + h))
        for j in range(4):
            bm.faces.new((base[j], base[(j + 1) % 4], haut))
    # des barbillons de feu sous le menton
    for cote in (-1, 1):
        ch = [Vector((cote * (0.1 + 0.18 * t), 0.35 - 0.35 * t, -0.28 - 0.25 * t)) for t in [k / 5 for k in range(6)]]
        an = _tube(bm, ch, [0.03 * (1 - k / 5) + 0.006 for k in range(6)], cotes=6)
        _bouchon(bm, an[-1], ch[-1] + Vector((cote * 0.04, -0.04, -0.06)))
    tete = _depuis_bmesh(coll, "br_att_dragon_tete", bm, lambda p, n: _braise(p, n, echelle=4.0))
    # les yeux de braise (blancs-jaunes : ils brilleront)
    for cote in (-1, 1):
        be = bmesh.new()
        bmesh.ops.create_icosphere(be, subdivisions=2, radius=0.055)
        bmesh.ops.translate(be, vec=Vector((cote * 0.19, 0.25, 0.12)), verts=be.verts)
        _depuis_bmesh(coll, f"br_att_dragon_oeil_{'g' if cote < 0 else 'd'}", be, lambda p, n: (1.0, 0.9, 0.45))
    # un anneau du corps : un tronçon renflé, avec sa crête (le site en enfile une trentaine)
    bm = bmesh.new()
    ch = [Vector((0, y, 0)) for y in [-0.32 + 0.64 * k / 6 for k in range(7)]]
    an = _tube(bm, ch, [0.26 * (0.92 + 0.08 * math.sin(PI * k / 6)) for k in range(7)], cotes=14, aplati=0.85)
    for j in range(2):
        y0 = -0.24 + 0.26 * j
        base = [bm.verts.new((s * 0.03, y0 + d, 0.2)) for s, d in ((-1, 0.0), (1, 0.0), (1, 0.18), (-1, 0.18))]
        haut = bm.verts.new((0, y0 - 0.14, 0.52))
        for k in range(4):
            bm.faces.new((base[k], base[(k + 1) % 4], haut))
    _depuis_bmesh(coll, "br_att_dragon_anneau", bm, lambda p, n: _braise(p, n, echelle=5.0, largeur=0.16))
    # la queue : une pointe qui finit en flamme
    bm = bmesh.new()
    ch = [Vector((0.06 * math.sin(t * 5), -1.2 * t, 0.08 * math.sin(t * 3))) for t in [k / 10 for k in range(11)]]
    an = _tube(bm, ch, [0.24 * (1 - k / 10) ** 1.3 + 0.01 for k in range(11)], cotes=12)
    _bouchon(bm, an[-1], ch[-1] + Vector((0, -0.12, 0)))
    for k in range(3):
        base = [bm.verts.new((s * 0.025, -0.8 - 0.12 * k + d, 0.04)) for s, d in ((-1, 0.0), (1, 0.0), (1, 0.1), (-1, 0.1))]
        haut = bm.verts.new((0, -1.05 - 0.12 * k, 0.32 - 0.06 * k))
        for j in range(4):
            bm.faces.new((base[j], base[(j + 1) % 4], haut))
    _depuis_bmesh(coll, "br_att_dragon_queue", bm, lambda p, n: _braise(p, n, echelle=5.0, largeur=0.2, chaud=(1.0, 0.45, 0.08)))
    return tete


def _poing(coll):
    """Le poing de lave (inventé) : un poing fermé de roche noire, fendu de lave, le poignet qui coule."""
    bm = bmesh.new()
    # la paume (un pavé arrondi)
    bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.scale(bm, vec=Vector((0.8, 0.55, 0.7)), verts=bm.verts)
    # les quatre doigts repliés (des boudins), le pouce par-dessus
    for k in range(4):
        x = -0.3 + 0.2 * k
        ch = [Vector((x, 0.28 + 0.12 * math.sin(t * PI), 0.33 - 0.5 * t)) for t in [j / 6 for j in range(7)]]
        an = _tube(bm, ch, [0.1] * 7, cotes=10)
        _bouchon(bm, an[-1], ch[-1] + Vector((0, -0.02, -0.06)))
        _bouchon(bm, list(reversed(an[0])), ch[0] + Vector((0, 0, 0.06)))
    ch = [Vector((-0.42 + 0.35 * t, 0.2 + 0.18 * t, -0.05 - 0.05 * t)) for t in [j / 5 for j in range(6)]]
    an = _tube(bm, ch, [0.11] * 6, cotes=10)
    _bouchon(bm, an[-1], ch[-1] + Vector((0.06, 0.03, 0)))
    _bouchon(bm, list(reversed(an[0])), ch[0] + Vector((-0.06, 0, 0)))
    # le poignet qui coule (vers -Y)
    ch = [Vector((0.05 * math.sin(t * 4), -0.25 - 0.8 * t, -0.05 * t)) for t in [j / 8 for j in range(9)]]
    an = _tube(bm, ch, [0.3 * (1 - 0.55 * j / 8) for j in range(9)], cotes=12)
    _bouchon(bm, an[-1], ch[-1] + Vector((0, -0.15, 0)))
    o = _depuis_bmesh(coll, "br_att_poing_brut", bm, None)
    # tout fondu en une seule roche (remaillage en voxels), bosselée
    rm = o.modifiers.new("fondre", "REMESH")
    rm.mode = "VOXEL"
    rm.voxel_size = 0.04
    tx = bpy.data.textures.get("br_att_tx_roche") or bpy.data.textures.new("br_att_tx_roche", "CLOUDS")
    tx.noise_scale = 0.18
    dp = o.modifiers.new("bosses", "DISPLACE")
    dp.texture = tx
    dp.strength = 0.05
    dc = o.modifiers.new("alleger", "DECIMATE")
    dc.ratio = 0.15
    eva = o.evaluated_get(bpy.context.evaluated_depsgraph_get())
    me = bpy.data.meshes.new_from_object(eva)
    me.name = "br_att_poing"
    _couleurs(me, lambda p, n: _braise(p, n, echelle=3.5, largeur=0.14, chaud=(1.0, 0.38, 0.05)))
    fin = bpy.data.objects.new("br_att_poing", me)
    coll.objects.link(fin)
    vieux = o.data
    bpy.data.objects.remove(o, do_unlink=True)
    bpy.data.meshes.remove(vieux)
    return fin


def _statue(coll):
    """La statue de glace (inventée) : une coque d'aiguilles de cristal qui enferme une affiche (1 m × 1,4 m), posée sur
    un socle de givre ; chaque aiguille est un objet à part (le site les fait voler en éclats)."""
    rnd = random.Random(14)
    pale, blanc = (0.62, 0.86, 1.0), (0.95, 0.99, 1.0)
    def couleur(p, n):
        k = max(0.0, min(1.0, (p.z + 0.2) / 1.9))
        return tuple(pale[j] * (1 - k) + blanc[j] * k for j in range(3))
    for k in range(26):
        a = 2 * PI * k / 26 + rnd.uniform(-0.12, 0.12)
        h = rnd.uniform(0.0, 1.35)
        r = 0.62 + rnd.uniform(-0.05, 0.08)
        base = Vector((math.cos(a) * r * 0.9, math.sin(a) * r * 0.55, h))
        dirv = Vector((math.cos(a) * 0.6, math.sin(a) * 0.4, rnd.uniform(0.5, 1.2))).normalized()
        long_ = rnd.uniform(0.35, 0.75)
        bm = bmesh.new()
        n = 6
        x = dirv.cross(Vector((0, 0, 1)) if abs(dirv.z) < 0.95 else Vector((1, 0, 0))).normalized()
        y = dirv.cross(x).normalized()
        larg = rnd.uniform(0.07, 0.13)
        bas = [bm.verts.new(base - dirv * 0.15 + (x * math.cos(t) + y * math.sin(t)) * larg) for t in [2 * PI * j / n for j in range(n)]]
        haut = [bm.verts.new(base + dirv * long_ * 0.7 + (x * math.cos(t) + y * math.sin(t)) * larg) for t in [2 * PI * j / n for j in range(n)]]
        pointe = bm.verts.new(base + dirv * long_)
        dessous = bm.verts.new(base - dirv * 0.22)
        for j in range(n):
            bm.faces.new((bas[j], bas[(j + 1) % n], haut[(j + 1) % n], haut[j]))
            bm.faces.new((haut[j], haut[(j + 1) % n], pointe))
            bm.faces.new((bas[(j + 1) % n], bas[j], dessous))
        _depuis_bmesh(coll, f"br_att_glace_{k:02d}", bm, couleur, lisse=False)
    # le socle de givre
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, segments=20, radius1=0.95, radius2=0.7, depth=0.22)
    bmesh.ops.translate(bm, vec=Vector((0, 0, -0.08)), verts=bm.verts)
    for v in bm.verts:
        v.co += Vector((0, 0, noise.noise(v.co * 4.0) * 0.04))
    _depuis_bmesh(coll, "br_att_glace_socle", bm, lambda p, n: (0.8, 0.93, 1.0), lisse=False)


MODELES = {"dragon": _dragon, "poing": _poing, "statue": _statue}


def modele(nom):
    """Fabrique le modèle « nom » dans sa collection et l'exporte en GLB (export\\attaques\\<nom>.glb), sans toucher au
    reste : la sélection et l'objet actif sont remis comme avant."""
    t0 = time.time()
    os.makedirs(EXPORT, exist_ok=True)
    coll = collection("br_att_mod_" + nom)
    erreurs = []
    chemin = os.path.join(EXPORT, nom + ".glb")
    vl = bpy.context.view_layer
    avant_sel = [o.name for o in bpy.context.selected_objects]
    avant_actif = vl.objects.active.name if vl.objects.active else None
    try:
        MODELES[nom](coll)
        coll.hide_viewport = False
        for o in bpy.context.selected_objects:
            o.select_set(False)
        objs = [o for o in coll.objects if o.type == "MESH"]
        for o in objs:
            o.select_set(True)
        vl.objects.active = objs[0] if objs else None
        reglages = dict(filepath=chemin, export_format="GLB", use_selection=True, export_apply=True, export_materials="NONE", export_yup=True)
        fait = False
        for couleurs in ({"export_vertex_color": "ACTIVE"}, {"export_colors": True}, {}):
            try:
                bpy.ops.export_scene.gltf(**reglages, **couleurs)
                fait = True
                break
            except TypeError:
                continue
        if not fait:
            erreurs.append("export : aucune option de couleurs acceptée")
    except Exception as e:
        erreurs.append(repr(e)[:400])
    finally:
        for o in bpy.context.selected_objects:
            o.select_set(False)
        for n in avant_sel:
            if bpy.data.objects.get(n):
                try:
                    bpy.data.objects[n].select_set(True)
                except Exception:
                    pass
        vl.objects.active = bpy.data.objects.get(avant_actif) if avant_actif else None
        coll.hide_render = True
    bilan = {"modele": nom, "version": VERSION, "fichier": chemin, "octets": os.path.getsize(chemin) if os.path.exists(chemin) else 0,
             "objets": [o.name for o in coll.objects], "triangles": sum(sum(len(p.vertices) - 2 for p in o.data.polygons) for o in coll.objects if o.type == "MESH"),
             "temps": round(time.time() - t0, 1), "erreurs": erreurs[:5]}
    with open(os.path.join(EXPORT, nom + ".json"), "w", encoding="utf-8") as f:
        json.dump(bilan, f)
    return bilan


def tous_les_modeles():
    return {nom: modele(nom) for nom in MODELES}


def apercu(nom, taille=512, echantillons=64):
    """Une image d'un modèle (pour le montrer à Liliano), sur fond sombre : rendus\\attaques\\apercu-<nom>.png."""
    coll = bpy.data.collections.get("br_att_mod_" + nom)
    if coll is None:
        return {"erreur": "modèle pas encore fait"}
    sc = bpy.context.scene
    erreurs = []
    chemin = os.path.join(RENDUS, f"apercu-{nom}.png")
    os.makedirs(RENDUS, exist_ok=True)
    m = _lueur_couleurs("br_att_m_couleurs")
    with _Scene(coll):
        try:
            for o in coll.objects:
                if o.type == "MESH" and not o.material_slots:
                    o.data.materials.append(m)
            boite = [o.matrix_world @ Vector(c) for o in coll.objects if o.type == "MESH" for c in o.bound_box]
            mini = Vector((min(p.x for p in boite), min(p.y for p in boite), min(p.z for p in boite)))
            maxi = Vector((max(p.x for p in boite), max(p.y for p in boite), max(p.z for p in boite)))
            centre, rayon = (mini + maxi) / 2, (maxi - mini).length / 2
            cam = bpy.data.cameras.new("br_att_cam")
            cam.lens = 50
            co = bpy.data.objects.new("br_att_cam", cam)
            co.location = centre + Vector((1.6, -2.4, 1.1)).normalized() * rayon * 3.2
            co.rotation_euler = (centre - co.location).to_track_quat("-Z", "Y").to_euler()
            coll.objects.link(co)
            sc.camera = co
            w = bpy.data.worlds.get("br_att_monde_apercu") or bpy.data.worlds.new("br_att_monde_apercu")
            w.use_nodes = True
            f = w.node_tree.nodes.get("Background")
            if f:
                f.inputs[0].default_value = (0.02, 0.015, 0.03, 1)
                f.inputs[1].default_value = 1.0
            sc.world = w
            sc.render.engine = "CYCLES"
            _gpu(erreurs)
            sc.cycles.samples = echantillons
            sc.render.resolution_x = sc.render.resolution_y = taille
            sc.render.resolution_percentage = 100
            sc.render.film_transparent = False
            sc.render.image_settings.file_format = "PNG"
            sc.render.image_settings.color_mode = "RGB"
            try:
                sc.view_settings.view_transform = "Standard"
            except Exception:
                pass
            sc.render.filepath = chemin
            bpy.ops.render.render(write_still=True)
        except Exception as e:
            erreurs.append(repr(e)[:400])
        finally:
            for o in list(coll.objects):
                if o.name == "br_att_cam":
                    d = o.data
                    bpy.data.objects.remove(o, do_unlink=True)
                    bpy.data.cameras.remove(d)
            for o in coll.objects:
                if o.type == "MESH" and len(o.data.materials) and o.data.materials[-1] == m:
                    o.data.materials.pop()
    return {"apercu": chemin, "erreurs": erreurs}


def _lueur_couleurs(nom):
    """Une matière qui montre les couleurs des sommets en lumière (la braise brille, le charbon reste sombre)."""
    m, nt = _mat(nom)
    a = nt.nodes.new("ShaderNodeVertexColor")
    a.layer_name = "Col"
    e = nt.nodes.new("ShaderNodeEmission")
    nt.links.new(a.outputs[0], e.inputs[0])
    e.inputs[1].default_value = 2.0
    s = nt.nodes.new("ShaderNodeOutputMaterial")
    nt.links.new(e.outputs[0], s.inputs[0])
    return m
