# La tête complète pour les essais : peau, yeux, cils, sourcils, cheveux courts
import numpy as np, corps, visage, yeux, meches, scene
def front(p, q, c=None): return p
def sourcil(peau, q, r, cote, genre="epais", colere=0.0, haut=0.0, n=9):
    """des petites mèches couchées le long de l'arcade ; cote : +1 (gauche, x > 0) ou -1"""
    l, E = [], {"fins": .55, "epais": 1.0, "broussailleux": 1.35}[genre]; rnd = np.random.default_rng(7 if cote > 0 else 8)
    def arc(u):  # u : 0 près du nez, 1 vers la tempe
        x = q[0] + cote * r * (-1.02 + 2.35 * u); y = q[1] + r * (1.12 + .30 * np.sin(u * np.pi * .8) - .42 * u ** 2 + colere * (.42 * u - .34 * (1 - u)) + haut); p, nn = peau.rayon((x, y, q[2]), (0, 0.05, 1)); return p, nn
    for k in range(n):
        u = k / (n - 1); a = u * .84; P, N = [], None
        for t in np.linspace(0, 1, 5):
            p, nn = arc(min(1.05, a + t * (.36 - .08 * u))); N = nn if N is None else N; P.append(p + nn * (.0035 + .006 * np.sin(t * np.pi) * E) + np.array([0, (.5 - u) * .010 * t * E + rnd.uniform(-.0012, .0012), 0]))
        l.append(meches.meche(P, .0088 * E * (1.06 - .5 * u), .0062 * E, N, n=9, m=6, pointe=.12, racine=.55))
    return meches.joindre(l)
def tete(X, coul_peau="#e0a982", coul_yeux="#4f7a4a", coul_chev="#3b2416", genre="homme", sourcils="epais", dx=0, mats={}, colere=0, haut=0):
    b = corps.b; w = corps.poids_de(["head", "neck_01", "clavicle"]); I, V, F = corps.extraire(corps.groupe("body"), X, lambda f: w[f].mean() > .4 and X[f][:, 1].mean() > 1.42); d = np.array([dx, 0, 0]); peau = meches.Peau(V, F)
    M = lambda n, *a, **k: mats.setdefault(n, None) or mats.__setitem__(n, scene.matiere(n, *a, **k)) or mats[n]
    scene.maille("peau", V + d, F, M("peau" + coul_peau, coul_peau, .46, sss=.22), sub=1); chev = M("chev" + coul_chev, coul_chev, .42, cc=.15); noir = M("cil", "#120b0d", .5)
    for c, s in (("l", 1), ("r", -1)):
        q, r, _ = yeux.centre(X, c); W, FF, A = yeux.boule(q, r * .99, np.array([s * .02, -.01, 1.0]))
        o = scene.maille("oeil", W + d, FF, M("blanc", "#f4efe9", .07, cc=1)); [o.data.materials.append(m) for m in (M("bord" + coul_yeux, "#1c2418", .15, cc=1), M("iris" + coul_yeux, coul_yeux, .15, cc=1), M("pupille", "#060409", .04, cc=1))]
        for p in o.data.polygons: aa = max(A[i] for i in p.vertices); p.material_index = 3 if aa < .3 else 2 if aa < .66 else 1 if aa < .74 else 0
        for g in (f"helper-{c}-eyelashes-2",):
            J, CV, CF = corps.extraire(corps.groupe(g), X); e = scene.maille("cils", CV + d, CF, noir); m = e.modifiers.new("s", "SOLIDIFY"); m.thickness = .003; m.offset = 0
        SV, SF, _ = sourcil(peau, q, r, s, sourcils, colere, haut); scene.maille("sourcil", SV + d, SF, chev)
    return peau, d, chev
