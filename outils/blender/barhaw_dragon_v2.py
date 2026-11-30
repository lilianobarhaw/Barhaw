# Le vrai dragon de feu (inventé) pour l'ultime « DRAGON DE FEU » : un dragon serpent aux écailles de charbon fendues de
# braise. Pièces exportées à part (le site les assemble et les anime) : la tête, la mâchoire (pivot à la charnière),
# un anneau du corps (le site en enfile une trentaine, du cou à la queue), une patte (droite ; le site la retourne pour
# la gauche) et la queue à nageoire de flamme. L'avant regarde vers +Y, le haut vers +Z ; un anneau fait 1 de long.
# Couleurs dans les sommets : charbon sombre, braise dans les fentes, os des cornes et des crocs, et ce qui brûle
# (yeux, naseaux, barbillons, langue, crinière, nageoire) en orange vif : le site fait briller ce qui est chaud.
# Dans Blender : import barhaw_attaques_v1 as A ; exec(open("barhaw_dragon_v2.py", encoding="utf-8").read(), A.__dict__) ;
# A.modele("dragon") (export\attaques\dragon.glb) ; A.apercu_dragon() (rendus\attaques\apercu-dragon.png).


def _anneau_pts(y, w, h, zc=0.0, n=16, p=2.4, ventre=1.0, x0=0.0, bosse=None):
    """Un anneau de points (section arrondie, un peu carrée) dans le plan XZ, à la hauteur y."""
    pts = []
    for j in range(n):
        a = 2 * PI * j / n
        c, s = math.cos(a), math.sin(a)
        x = w * math.copysign(abs(c) ** (2 / p), c)
        z = h * math.copysign(abs(s) ** (2 / p), s)
        if z < 0:
            z *= ventre
        k = bosse(a) if bosse else 1.0
        pts.append(Vector((x0 + x * k, y, zc + z * k)))
    return pts


def _loft(bm, sections, pointe_debut=None, pointe_fin=None):
    """Une forme faite d'anneaux reliés ; fermée par des pointes (ou à plat)."""
    anneaux = [[bm.verts.new(p) for p in s] for s in sections]
    n = len(sections[0])
    for a, b in zip(anneaux, anneaux[1:]):
        for j in range(n):
            bm.faces.new((a[j], a[(j + 1) % n], b[(j + 1) % n], b[j]))
    if pointe_debut is not None:
        _bouchon(bm, list(reversed(anneaux[0])), pointe_debut)
    else:
        bm.faces.new(list(reversed(anneaux[0])))
    if pointe_fin is not None:
        _bouchon(bm, anneaux[-1], pointe_fin)
    else:
        bm.faces.new(anneaux[-1])
    return anneaux


def _lame(bm, base, tip, largeur, epaisseur=0.03):
    """Une lame (crinière, crête, flamme) : une pyramide fine de la base vers la pointe."""
    d = (tip - base).normalized()
    cote = d.cross(Vector((0, 0, 1)))
    if cote.length < 1e-3:
        cote = Vector((1, 0, 0))
    cote.normalize()
    av = cote.cross(d).normalized()
    b = [bm.verts.new(base + cote * sx * epaisseur + av * sy * largeur) for sx, sy in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
    t = bm.verts.new(tip)
    for j in range(4):
        bm.faces.new((b[j], b[(j + 1) % 4], t))
    bm.faces.new(list(reversed(b)))


def _croc(bm, base, direction, longueur, rayon):
    """Un croc ou une griffe : un cône."""
    d = direction.normalized()
    ch = [base + d * longueur * t for t in (0.0, 0.5, 1.0)]
    an = _tube(bm, ch, [rayon, rayon * 0.6, rayon * 0.15], cotes=6)
    _bouchon(bm, an[-1], base + d * longueur * 1.12)
    _bouchon(bm, list(reversed(an[0])), base - d * rayon * 0.3)


def _boule(bm, centre, rayons, sub=2):
    r = bmesh.ops.create_icosphere(bm, subdivisions=sub, radius=1.0)
    for v in r["verts"]:
        v.co = Vector((v.co.x * rayons[0], v.co.y * rayons[1], v.co.z * rayons[2])) + centre


def _courbe(points, n):
    """n points sur une courbe lisse (Catmull-Rom) qui passe par les points donnés."""
    P = [Vector(p) for p in points]
    res = []
    for k in range(n):
        t = k / (n - 1) * (len(P) - 1)
        i = min(int(t), len(P) - 2)
        u = t - i
        p0, p1, p2, p3 = P[max(i - 1, 0)], P[i], P[i + 1], P[min(i + 2, len(P) - 1)]
        res.append(0.5 * ((2 * p1) + (-p0 + p2) * u + (2 * p0 - 5 * p1 + 4 * p2 - p3) * u * u + (-p0 + 3 * p1 - 3 * p2 + p3) * u * u * u))
    return res


def _tube_courbe(bm, points, r0, r1, n=10, cotes=8, pointe=True):
    ch = _courbe(points, n)
    an = _tube(bm, ch, [r0 + (r1 - r0) * (k / (n - 1)) ** 0.9 for k in range(n)], cotes=cotes)
    fin = ch[-1] + (ch[-1] - ch[-2]).normalized() * r1 * 3
    if pointe:
        _bouchon(bm, an[-1], fin)
    else:
        bm.faces.new(an[-1])
    _bouchon(bm, list(reversed(an[0])), ch[0] - (ch[1] - ch[0]).normalized() * r0 * 0.5)


def _visible(coll):
    """La collection doit être évaluée (pas exclue, pas cachée) pour que le lissage se calcule."""
    def chercher(lc):
        if lc.collection == coll:
            return lc
        for e in lc.children:
            r = chercher(e)
            if r:
                return r
        return None
    lc = chercher(bpy.context.view_layer.layer_collection)
    if lc:
        lc.exclude = False
        lc.hide_viewport = False
    coll.hide_viewport = False


def _subdiviser(o, niveaux=2):
    """Lisse la cage (Catmull-Clark) pour de vrai : le maillage lissé remplace la cage."""
    for c in o.users_collection:
        _visible(c)
    o.hide_set(False)
    m = o.modifiers.new("br_sub", "SUBSURF")
    m.levels = niveaux
    m.render_levels = niveaux
    bpy.context.view_layer.update()
    oe = o.evaluated_get(bpy.context.evaluated_depsgraph_get())
    me = bpy.data.meshes.new_from_object(oe)
    vieux = o.data
    o.modifiers.remove(m)
    o.data = me
    bpy.data.meshes.remove(vieux)
    for p in me.polygons:
        p.use_smooth = True
    return me


CHARBON, BRAISE = (0.06, 0.03, 0.028), (1.0, 0.32, 0.04)
OS_BASE, OS_POINTE = (0.22, 0.16, 0.13), (0.72, 0.64, 0.55)
FEU, FEU_VIF = (1.0, 0.42, 0.05), (1.0, 0.78, 0.3)


def _melange(a, b, k):
    return tuple(a[j] * (1 - k) + b[j] * k for j in range(3))


def _ecailles(p, echelle=3.2, largeur=0.11):
    # (du charbon uni, à peine varié : les fentes de braise se dessinent au pixel, sur le site comme dans l'aperçu)
    k = 0.5 + 0.5 * noise.noise(p * 1.7)
    return _melange(CHARBON, (0.1, 0.045, 0.035), k)


def _objet_lisse(coll, nom, bm, couleur, niveaux=2, origine=None):
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    o = _depuis_bmesh(coll, nom, bm, None, lisse=True)
    if niveaux:
        _subdiviser(o, niveaux)
    if origine is not None:
        o.data.transform(Matrix.Translation(-Vector(origine)))
        o.location = Vector(origine)
    _couleurs(o.data, lambda p, n: couleur(p + (Vector(origine) if origine is not None else Vector()), n))
    return o


# --- la tête : le crâne et la mâchoire du haut, les cornes, les yeux, les naseaux, les barbillons, la crinière ---
TETE = [  # (y, demi-largeur, demi-hauteur, centre en z, ventre aplati)
    (0.00, 0.40, 0.40, 0.00, 1.0), (0.28, 0.50, 0.50, 0.05, 0.9), (0.60, 0.55, 0.50, 0.08, 0.8), (0.92, 0.50, 0.42, 0.10, 0.7),
    (1.22, 0.42, 0.33, 0.06, 0.62), (1.55, 0.37, 0.28, 0.02, 0.58), (1.85, 0.35, 0.25, 0.00, 0.58), (2.10, 0.30, 0.21, -0.01, 0.58),
    (2.28, 0.18, 0.13, -0.02, 0.6),
]
MACHOIRE = [(0.38, 0.40, 0.16, -0.24, 1.0), (0.80, 0.39, 0.15, -0.30, 1.0), (1.30, 0.33, 0.13, -0.31, 1.0), (1.75, 0.28, 0.11, -0.29, 1.0), (2.08, 0.20, 0.09, -0.27, 1.0)]
CHARNIERE = (0.0, 0.40, -0.20)


def _profil(table, y):
    for (y0, *a), (y1, *b) in zip(table, table[1:]):
        if y0 <= y <= y1:
            k = (y - y0) / (y1 - y0)
            return [a[j] * (1 - k) + b[j] * k for j in range(len(a))]
    return list(table[-1][1:]) if y > table[-1][0] else list(table[0][1:])


def _tete(coll):
    bm = bmesh.new()
    _loft(bm, [_anneau_pts(y, w, h, zc, n=16, p=2.6, ventre=v) for y, w, h, zc, v in TETE], pointe_debut=Vector((0, -0.08, 0.0)), pointe_fin=Vector((0, 2.42, -0.03)))
    rnd = random.Random(7)
    for cote in (-1, 1):
        # les cornes, couchées vers l'arrière puis relevées
        _tube_courbe(bm, [(cote * 0.22, 0.62, 0.40), (cote * 0.34, 0.25, 0.64), (cote * 0.43, -0.25, 0.80), (cote * 0.49, -0.80, 0.88), (cote * 0.50, -1.30, 0.80)], 0.12, 0.014, n=12, cotes=10)
        # les petites cornes des joues
        _tube_courbe(bm, [(cote * 0.45, 0.62, -0.02), (cote * 0.68, 0.30, -0.05), (cote * 0.82, 0.02, 0.02)], 0.07, 0.01, n=7, cotes=7)
        # l'arcade au-dessus de l'œil
        _tube_courbe(bm, [(cote * 0.20, 1.22, 0.30), (cote * 0.40, 0.86, 0.42), (cote * 0.50, 0.55, 0.38)], 0.075, 0.03, n=7, cotes=8)
        # les crocs du haut (les plus longs devant)
        for y in (0.95, 1.2, 1.45, 1.7, 1.92, 2.12):
            w, h, zc, v = _profil(TETE, y)
            long = 0.24 if abs(y - 1.92) < 0.01 else 0.13 + 0.03 * rnd.random()
            _croc(bm, Vector((cote * w * 0.82, y, zc - h * v * 0.85)), Vector((0, 0.15, -1)), long, 0.045)
    t = _objet_lisse(coll, "br_att_dragon_tete", bm, lambda p, n: _couleur_tete(p), niveaux=1)
    # ce qui brûle (à part : pas lissé) : les yeux, les naseaux, les barbillons, la crinière
    bm = bmesh.new()
    for cote in (-1, 1):
        _boule(bm, Vector((cote * 0.39, 0.98, 0.21)), (0.07, 0.11, 0.055))
        _boule(bm, Vector((cote * 0.12, 2.24, 0.07)), (0.05, 0.04, 0.035), sub=1)
        _tube_courbe(bm, [(cote * 0.30, 2.02, -0.04), (cote * 0.64, 1.68, -0.20), (cote * 0.98, 1.02, -0.24), (cote * 1.16, 0.28, -0.12), (cote * 1.22, -0.48, 0.08), (cote * 1.16, -1.15, 0.30)], 0.045, 0.008, n=16, cotes=6)
    for k in range(11):
        y = 0.62 - k * 0.13
        w, h, zc, v = _profil(TETE, max(0.0, y))
        haut = zc + h * 0.92 if y >= 0 else 0.36
        for cote in ((0,) if k % 2 == 0 else (-1, 1)):
            base = Vector((cote * 0.16, y, haut - 0.03))
            tip = base + Vector((cote * (0.25 + 0.1 * rnd.random()), -0.55 - 0.25 * rnd.random(), 0.42 + 0.25 * rnd.random()))
            _lame(bm, base, tip, 0.09)
    _objet_lisse(coll, "br_att_dragon_feu_tete", bm, lambda p, n: _couleur_feu(p), niveaux=0)
    return t


def _couleur_tete(p):
    # les crocs (sous la mâchoire du haut) et les cornes (au-dessus et derrière) en os ; le reste en écailles
    w, h, zc, v = _profil(TETE, min(max(p.y, 0.0), 2.4))
    if p.y > 0.8 and p.z < zc - h * v * 0.9:
        return _melange(OS_POINTE, (0.9, 0.86, 0.78), 0.5)
    if p.z > zc + h * 0.95 or p.y < -0.05 or abs(p.x) > w * 1.08:
        k = max(0.0, min(1.0, (abs(p.x) + max(0.0, p.z - 0.4) + max(0.0, -p.y)) / 1.4))
        return _melange(OS_BASE, OS_POINTE, k)
    return _ecailles(p, echelle=3.6)


def _couleur_feu(p):
    # du rouge braise près de la tête vers l'orange vif au bout (les pointes brillent le plus)
    k = max(0.0, min(1.0, (abs(p.x) * 0.6 + max(0.0, p.z - 0.3) * 0.9 + max(0.0, -p.y) * 0.5)))
    return _melange(FEU, FEU_VIF, k)


def _machoire(coll):
    bm = bmesh.new()
    _loft(bm, [_anneau_pts(y, w, h, zc, n=14, p=2.4) for y, w, h, zc, v in MACHOIRE], pointe_fin=Vector((0, 2.22, -0.26)))
    for cote in (-1, 1):
        for y in (0.9, 1.15, 1.4, 1.65, 1.88):
            w, h, zc, v = _profil(MACHOIRE, y)
            long = 0.2 if abs(y - 1.65) < 0.01 else 0.11
            _croc(bm, Vector((cote * w * 0.8, y, zc + h * 0.8)), Vector((0, 0.12, 1)), long, 0.04)
    o = _objet_lisse(coll, "br_att_dragon_machoire", bm, lambda p, n: _couleur_machoire(p), niveaux=1, origine=CHARNIERE)
    # la langue de feu (elle brille quand la gueule s'ouvre)
    bm = bmesh.new()
    _boule(bm, Vector((0, 1.2, -0.17)), (0.2, 0.75, 0.05))
    _objet_lisse(coll, "br_att_dragon_feu_gueule", bm, lambda p, n: FEU_VIF, niveaux=0, origine=CHARNIERE)
    return o


def _couleur_machoire(p):
    w, h, zc, v = _profil(MACHOIRE, min(max(p.y, 0.38), 2.2))
    if p.z > zc + h * 0.9:
        return (0.85, 0.8, 0.7)
    if p.z < zc - h * 0.4:
        return (0.34, 0.11, 0.04)  # (le dessous chauffe un peu)
    return _ecailles(p, echelle=3.6)


# --- un anneau du corps : écailles en tuiles, ventre de braise, une crête de flamme sur le dos ---
def _anneau(coll):
    bm = bmesh.new()
    S = [(-0.55, 0.44, 0.42, 0.0), (-0.26, 0.455, 0.435, 0.01), (0.0, 0.465, 0.445, 0.015), (0.2, 0.475, 0.455, 0.015), (0.32, 0.455, 0.435, 0.01), (0.55, 0.44, 0.42, 0.0)]
    _loft(bm, [_anneau_pts(y, w, h, zc, n=14, p=2.3, ventre=0.86) for y, w, h, zc in S])
    o = _objet_lisse(coll, "br_att_dragon_anneau", bm, lambda p, n: _couleur_corps(p), niveaux=1)
    bm = bmesh.new()
    _lame(bm, Vector((0, 0.12, 0.40)), Vector((0, -0.42, 1.02)), 0.16, 0.035)
    for cote in (-1, 1):
        _lame(bm, Vector((cote * 0.30, 0.05, 0.30)), Vector((cote * 0.62, -0.35, 0.55)), 0.08, 0.025)
    _objet_lisse(coll, "br_att_dragon_feu_crete", bm, lambda p, n: _couleur_feu(p), niveaux=0)
    return o


def _couleur_corps(p):
    if p.z < -0.24:
        return _melange((0.34, 0.11, 0.04), _ecailles(p, echelle=4.5), 0.25)  # (le ventre : des plaques chaudes)
    return _ecailles(p, echelle=3.2)


# --- une patte (la droite) : épaule à l'origine, coude, poignet, quatre griffes ---
def _patte(coll):
    bm = bmesh.new()
    _tube_courbe(bm, [(0, 0, 0), (0.24, 0.08, -0.2), (0.38, 0.24, -0.5), (0.43, 0.52, -0.74), (0.45, 0.66, -0.8)], 0.17, 0.08, n=12, cotes=10, pointe=False)
    _boule(bm, Vector((0.45, 0.68, -0.8)), (0.12, 0.13, 0.07))
    _croc(bm, Vector((0.38, 0.22, -0.5)), Vector((0.2, -1, 0.3)), 0.25, 0.06)  # (l'ergot du coude)
    o = _objet_lisse(coll, "br_att_dragon_patte", bm, lambda p, n: _ecailles(p, echelle=4.0), niveaux=1)
    bm = bmesh.new()
    for dx, dy in ((-0.08, 1.0), (0.0, 1.0), (0.08, 1.0), (0.13, 0.2)):
        base = Vector((0.45 + dx, 0.72 + 0.04 * dy, -0.8))
        _tube_courbe(bm, [base, base + Vector((dx * 0.6, 0.16 * dy + 0.03, -0.05)), base + Vector((dx * 0.9, 0.24 * dy + 0.05, -0.2))], 0.04, 0.006, n=6, cotes=6)
    _objet_lisse(coll, "br_att_dragon_griffes", bm, lambda p, n: (0.85, 0.8, 0.7), niveaux=0)
    return o


# --- la queue : elle s'affine et finit en nageoire de flamme ---
def _queue(coll):
    bm = bmesh.new()
    ch = [Vector((0.08 * math.sin(t * 4), -2.3 * t, 0.12 * math.sin(t * 3))) for t in [k / 14 for k in range(15)]]
    an = _tube(bm, ch, [0.43 * (1 - t) ** 1.25 + 0.02 for t in [k / 14 for k in range(15)]], cotes=14, aplati=0.92)
    _bouchon(bm, an[-1], ch[-1] + Vector((0, -0.15, 0)))
    bm.faces.new(list(reversed(an[0])))
    o = _objet_lisse(coll, "br_att_dragon_queue", bm, lambda p, n: _couleur_corps(p), niveaux=1)
    bm = bmesh.new()
    rnd = random.Random(3)
    for k in range(7):
        t = 0.62 + 0.055 * k
        base = Vector((0, -2.3 * t, 0.05))
        a = (k - 3) * 0.32
        tip = base + Vector((math.sin(a) * 0.55, -0.55 - 0.2 * rnd.random(), math.cos(a) * 0.65 + 0.1))
        _lame(bm, base, tip, 0.1, 0.03)
    _objet_lisse(coll, "br_att_dragon_feu_queue", bm, lambda p, n: _melange(FEU, FEU_VIF, min(1.0, abs(p.y + 1.4) / 1.3)), niveaux=0)
    return o


def _dragon(coll):
    """Le vrai dragon de feu (voir en tête de dragon_v2)."""
    coll.hide_viewport = False
    t = _tete(coll)
    _machoire(coll)
    _anneau(coll)
    _patte(coll)
    _queue(coll)
    return t


MODELES["dragon"] = _dragon


def _matiere_dragon():
    """Pour l'aperçu : les couleurs des sommets, et ce qui est chaud (rouge bien plus que bleu) qui brille."""
    m, nt = _mat("br_att_m_dragon")
    a = nt.nodes.new("ShaderNodeVertexColor")
    a.layer_name = "Col"
    sep = nt.nodes.new("ShaderNodeSeparateColor")
    nt.links.new(a.outputs[0], sep.inputs[0])
    chaud = _math(nt, "SUBTRACT", sep.outputs[0], sep.outputs[2])
    k = nt.nodes.new("ShaderNodeMapRange")
    nt.links.new(chaud, k.inputs[0])
    k.inputs[1].default_value, k.inputs[2].default_value = 0.18, 0.6
    b = nt.nodes.new("ShaderNodeBsdfPrincipled")
    nt.links.new(a.outputs[0], b.inputs["Base Color"])
    b.inputs["Roughness"].default_value = 0.5
    # les fentes : là où un bruit (dans l'espace de l'objet) passe par zéro, sur le charbon seulement
    tc = nt.nodes.new("ShaderNodeTexCoord")
    bruit = nt.nodes.new("ShaderNodeTexNoise")
    bruit.inputs["Scale"].default_value = 3.2
    bruit.inputs["Detail"].default_value = 3.0
    nt.links.new(tc.outputs["Object"], bruit.inputs["Vector"])
    ecart = _math(nt, "ABSOLUTE", _math(nt, "SUBTRACT", bruit.outputs[0], 0.5))
    fente = nt.nodes.new("ShaderNodeMapRange")
    nt.links.new(ecart, fente.inputs[0])
    fente.inputs[1].default_value, fente.inputs[2].default_value = 0.035, 0.0
    lum = _math(nt, "MAXIMUM", sep.outputs[0], sep.outputs[1])
    charbon = nt.nodes.new("ShaderNodeMapRange")
    nt.links.new(lum, charbon.inputs[0])
    charbon.inputs[1].default_value, charbon.inputs[2].default_value = 0.16, 0.1
    fentes = _math(nt, "MULTIPLY", fente.outputs[0], charbon.outputs[0])
    mix = nt.nodes.new("ShaderNodeMix")
    mix.data_type = "RGBA"
    nt.links.new(fentes, mix.inputs[0])
    nt.links.new(a.outputs[0], mix.inputs[6])
    mix.inputs[7].default_value = (1.0, 0.35, 0.05, 1)
    force = _math(nt, "ADD", _math(nt, "MULTIPLY", k.outputs[0], 9.0), _math(nt, "MULTIPLY", fentes, 14.0))
    try:
        b.inputs["Metallic"].default_value = 0.2
        nt.links.new(mix.outputs[2], b.inputs["Emission Color"])
        nt.links.new(force, b.inputs["Emission Strength"])
    except Exception:
        pass
    s = nt.nodes.new("ShaderNodeOutputMaterial")
    nt.links.new(b.outputs[0], s.inputs[0])
    return m


def apercu_dragon(taille=(1280, 720), echantillons=64, angle=0.0):
    """Le dragon assemblé comme sur le site (la tête, une douzaine d'anneaux en S, les pattes, la queue), rendu dans
    Cycles : rendus\\attaques\\apercu-dragon.png. Rien n'est gardé ensuite (la pose est défaite)."""
    src = bpy.data.collections.get("br_att_mod_dragon")
    if src is None:
        return {"erreur": "modèle pas encore fait"}
    P = {o.name.replace("br_att_dragon_", ""): o for o in src.objects}
    sc = bpy.context.scene
    erreurs = []
    chemin = os.path.join(RENDUS, "apercu-dragon.png")
    os.makedirs(RENDUS, exist_ok=True)
    pose = collection("br_att_dragon_pose")
    m = _matiere_dragon()
    avant_mats = {}
    with _Scene(pose):
        try:
            for o in src.objects:
                if o.type == "MESH":
                    avant_mats[o.name] = list(o.data.materials)
                    o.data.materials.clear()
                    o.data.materials.append(m)

            def poser(nom, loc, quat, ech):
                o = bpy.data.objects.new("br_att_pose_" + nom, P[nom].data)
                o.location, o.rotation_mode, o.rotation_quaternion, o.scale = loc, "QUATERNION", quat, ech
                pose.objects.link(o)
                return o
            # la colonne : une courbe en S qui monte, la tête devant (vers +Y)
            col = lambda s: Vector((1.3 * math.sin(s * 0.32), -s, 0.55 * math.sin(s * 0.45 + 0.6)))
            def orient(s):
                d = (col(s - 0.05) - col(s + 0.05)).normalized()  # (vers l'avant = vers la tête)
                return d.to_track_quat("Y", "Z")
            s0 = 0.0
            poser("tete", col(s0), orient(s0), (1, 1, 1))
            q = orient(s0)
            poser("feu_tete", col(s0), q, (1, 1, 1))
            ch = Vector(CHARNIERE)
            poser("machoire", col(s0) + q @ ch, q @ Matrix.Rotation(-0.45, 4, "X").to_quaternion(), (1, 1, 1))
            poser("feu_gueule", col(s0) + q @ ch, q @ Matrix.Rotation(-0.45, 4, "X").to_quaternion(), (1, 1, 1))
            N = 14
            for k in range(N):
                s = 0.55 + k * 0.66 * (1 - 0.3 * k / N)
                e = 1.0 - 0.55 * k / N
                poser("anneau", col(s), orient(s), (e, e, e))
                poser("feu_crete", col(s), orient(s), (e, e, e))
                if k in (2, 9):
                    for cote in (-1, 1):
                        qq = orient(s)
                        poser("patte", col(s) + qq @ Vector((cote * 0.38 * e, 0, -0.22 * e)), qq, (cote * e, e, e))
                        poser("griffes", col(s) + qq @ Vector((cote * 0.38 * e, 0, -0.22 * e)), qq, (cote * e, e, e))
            s = 0.55 + N * 0.66 * 0.7
            e = 1.0 - 0.55
            poser("queue", col(s - 0.3), orient(s - 0.3), (e, e, e))
            poser("feu_queue", col(s - 0.3), orient(s - 0.3), (e, e, e))
            # la lumière et la caméra
            boite = [o.matrix_world @ Vector(c) for o in pose.objects if o.type == "MESH" for c in o.bound_box]
            mini = Vector((min(p.x for p in boite), min(p.y for p in boite), min(p.z for p in boite)))
            maxi = Vector((max(p.x for p in boite), max(p.y for p in boite), max(p.z for p in boite)))
            centre, rayon = (mini + maxi) / 2, (maxi - mini).length / 2
            cam = bpy.data.cameras.new("br_att_cam")
            cam.lens = 40
            co = bpy.data.objects.new("br_att_cam", cam)
            a = angle
            co.location = centre + Vector((0.62 * math.cos(a) - 0.7 * math.sin(a), 0.7 * math.cos(a) + 0.62 * math.sin(a), 0.38)).normalized() * rayon * 2.25
            co.rotation_euler = (centre - co.location).to_track_quat("-Z", "Y").to_euler()
            pose.objects.link(co)
            sc.camera = co
            for nom, force, rot, coul in (("cle", 3.5, (50, 10, 45), (1.0, 0.82, 0.7)), ("dos", 4.0, (-35, -10, -140), (0.55, 0.65, 1.0)), ("bas", 0.8, (150, 0, 0), (1.0, 0.5, 0.3))):
                _soleil(pose, "br_att_lum_" + nom, force, rot, coul)
            w = bpy.data.worlds.get("br_att_monde_apercu") or bpy.data.worlds.new("br_att_monde_apercu")
            w.use_nodes = True
            f = w.node_tree.nodes.get("Background")
            if f:
                f.inputs[0].default_value = (0.03, 0.02, 0.05, 1)
                f.inputs[1].default_value = 1.0
            sc.world = w
            sc.render.engine = "CYCLES"
            _gpu(erreurs)
            sc.cycles.samples = echantillons
            sc.cycles.use_denoising = True
            sc.render.resolution_x, sc.render.resolution_y = taille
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
            for o in list(pose.objects):
                d = o.data
                bpy.data.objects.remove(o, do_unlink=True)
                if isinstance(d, bpy.types.Camera):
                    bpy.data.cameras.remove(d)
                elif isinstance(d, bpy.types.Light):
                    bpy.data.lights.remove(d)
            for o in src.objects:
                if o.name in avant_mats:
                    o.data.materials.clear()
                    for x in avant_mats[o.name]:
                        o.data.materials.append(x)
    bpy.data.collections.remove(pose)  # (après _Scene, qui la remet en place en sortant)
    return {"apercu": chemin, "erreurs": erreurs}
