# Les dix armes. Repère : la main serre l'axe y à l'origine ; l'avant de la main est +z
import numpy as np, bpy, bmesh, outils3d as o3
from outils3d import n_, Morceau, ruban, tube, tour, bouton, grille, lisser_chemin
from accessoires import sabre, boucle
R = np.radians
def boite(c, t, biseau=.12, axes=np.eye(3), seg=2):
    """une boîte aux arêtes adoucies"""
    b = bmesh.new(); bmesh.ops.create_cube(b, size=1); [setattr(v, "co", [v.co[i] * t[i] for i in range(3)]) for v in b.verts]; bmesh.ops.bevel(b, geom=b.edges[:] + b.verts[:], offset=min(t) * biseau * 2, segments=seg, affect="EDGES", profile=.6); b.verts.index_update(); m = Morceau(np.array([v.co[:] for v in b.verts]) @ np.asarray(axes).T + c, [[v.index for v in f.verts] for f in b.faces]); b.free(); return m
def plaque(pts, ep, biseau=.25, tranchant=None):
    """une plaque découpée (dans le plan y, z), épaisse de ep en x ; le bord s'affine"""
    p = np.asarray(pts, float); n = len(p); c = p.mean(0); T = np.roll(p, -1, 0) - np.roll(p, 1, 0); N = n_(np.c_[T[:, 1], -T[:, 0]]); N = N if ((p - c) * N).sum() > 0 else -N; e = np.full(n, .5) if tranchant is None else np.asarray(tranchant, float); r = []
    for x, k in ((-1, 1), (-.2, 0), (.2, 0), (1, 1)): q = p - N * (ep * biseau * k * (1 + 5 * e))[:, None]; r.append(np.c_[np.full(n, x * ep / 2), q])
    m = grille(r, ferme_v=True); m.F += [list(range(n))[::-1], [3 * n + j for j in range(n)]]; return m
def rond(prof, n=20, **k): return tour(prof, n, **k)
def corde(y0, y1, r, brin=.0032, tours=None):
    t = tours or max(3, int((y1 - y0) / (brin * 2.0))); a = np.linspace(0, 2 * np.pi * t, t * 14); return tube(np.c_[np.cos(a) * (r + brin * .6), y0 + (y1 - y0) * a / a[-1], np.sin(a) * (r + brin * .6)], brin, 5)
def add(d, k, m): d[k] = d[k].plus(m) if k in d else m
def A_sabre(): s = sabre(); return dict(acier=s["lame"], laiton=s["laiton"], cuir=s["poignee"])
def A_dague():
    d = {}; n = 22; P = []
    for i in range(n): u = i / (n - 1); w = .0165 * (1 - .15 * u) * np.sqrt(max(0, 1 - max(0, (u - .55) / .45) ** 1.8)) + .0004; e = .0040 * (1 - .6 * u); P.append([[x, .034 + .245 * u, z] for x, z in ((0, w), (e * .5, w * .5), (e, 0), (e * .5, -w * .5), (0, -w), (-e * .5, -w * .5), (-e, 0), (-e * .5, w * .5))])
    l = grille(P, ferme_v=True); add(d, "acier", l); add(d, "laiton", tube([[0, .040, .052], [0, .031, .030], [0, .030, 0], [0, .031, -.030], [0, .040, -.052]], [.0040, .0055, .0070, .0055, .0040], 9, n=18))
    for z in (.053, -.053): add(d, "laiton", rond([(.0002, -.008), (.0062, -.004), (.0075, 0), (.0062, .004), (.0002, .008)], 12, centre=(0, .041, z)))
    add(d, "cuir", rond([(.0115 + .0016 * (k % 2) + .0020 * np.sin(np.pi * k / 18), -.058 + .086 * k / 18) for k in range(19)], 14)); add(d, "laiton", rond([(.0002, -.084), (.009, -.081), (.0135, -.072), (.011, -.062), (.0105, -.057)], 16)); return d
def _platine(d, x, y, z, s=1.0):
    """la platine à silex : la plaque, le chien, la batterie, la vis"""
    add(d, "fer", boite((x, y, z), (.008 * s, .036 * s, .082 * s), .2)); ch = tube([[x + .008 * s, y + .004 * s, z - .018 * s], [x + .010 * s, y + .026 * s, z - .030 * s], [x + .010 * s, y + .046 * s, z - .016 * s], [x + .009 * s, y + .044 * s, z + .002 * s]], [.0062 * s, .0052 * s, .0056 * s, .0050 * s], 7, n=14); add(d, "fer", ch); add(d, "fer", boite((x + .008 * s, y + .030 * s, z + .022 * s), (.012 * s, .030 * s, .006 * s), .2)); add(d, "pierre", boite((x + .009 * s, y + .043 * s, z + .008 * s), (.009 * s, .007 * s, .012 * s), .25)); add(d, "fer", bouton((x + .004 * s, y, z - .018 * s), (1, 0, 0), .007 * s)); add(d, "fer", bouton((x + .004 * s, y - .002, z + .028 * s), (1, 0, 0), .005 * s))
def A_pistolet():
    d = {}; y = .072; can = rond([(.0125, 0), (.0200, 0), (.0205, .012), (.0180, .018), (.0168, .10), (.0155, .20), (.0150, .262), (.0195, .270), (.0215, .283), (.0195, .292), (.0118, .294), (.0112, .24)], 20, axe=(0, 0, 1), centre=(0, y, .030)); add(d, "fer", can)
    # la crosse : de la main vers le canon, d'un seul bois
    C = lisser_chemin([[0, -.080, -.050], [0, -.040, -.034], [0, .005, -.014], [0, .045, .012], [0, .058, .060], [0, .057, .14], [0, .057, .215]], 30); T = n_(np.gradient(C, axis=0)); w = np.interp(np.linspace(0, 1, 30), [0, .2, .45, .6, .8, 1], [.0185, .0170, .0180, .0205, .0180, .0140]); h = np.interp(np.linspace(0, 1, 30), [0, .2, .45, .6, .8, 1], [.0250, .0215, .0240, .0250, .0165, .0110]); P = []
    for i in range(30): X = np.array([1.0, 0, 0]); Y = np.cross(T[i], X); a = np.linspace(0, 2 * np.pi, 16, endpoint=False); P.append(C[i] + np.outer(np.sign(np.cos(a)) * np.abs(np.cos(a)) ** .85 * w[i], X) + np.outer(np.sign(np.sin(a)) * np.abs(np.sin(a)) ** .85 * h[i], Y))
    g = grille(P, ferme_v=True); g.F += [list(range(16))[::-1], [29 * 16 + j for j in range(16)]]; add(d, "bois", g); add(d, "laiton", rond([(.0002, -.016), (.016, -.012), (.0245, -.002), (.0255, .008), (.022, .016)], 18, axe=n_(C[2] - C[0]), centre=C[0]))
    for z in (.105, .205): add(d, "laiton", rond([(.0188, -.007), (.0215, -.005), (.0215, .005), (.0188, .007)], 20, axe=(0, 0, 1), centre=(0, y - .004, z + .02)))
    _platine(d, .0205, .062, .030); add(d, "laiton", tube([[0, .030, .048], [0, .006, .058], [0, -.010, .040], [0, -.008, .012], [0, .010, -.006]], .0036, 7, n=18)); add(d, "fer", tube([[0, .034, .026], [0, .014, .034], [0, .004, .026]], [.004, .0034, .0026], 6, n=8)); add(d, "bois", tube([[0, y - .024, .235], [0, y - .024, .30]], .0042, 6)); return d
def A_hache():
    d = {}; C = lisser_chemin([[0, -.120, .004], [0, 0, 0], [0, .20, -.004], [0, .40, .004]], 24); P = []
    for i, c in enumerate(C): u = i / 23; w = .0125 + .003 * (u < .08) + .0015 * u; h = .0175 + .006 * np.exp(-(u / .08) ** 2) + .002 * u; a = np.linspace(0, 2 * np.pi, 14, endpoint=False); P.append(c + np.c_[np.cos(a) * w, 0 * a, np.sin(a) * h])
    g = grille(P, ferme_v=True); g.F += [list(range(14))[::-1], [23 * 14 + j for j in range(14)]]; add(d, "bois", g)
    y0 = .345; pr = [(y0 - .030, -.020), (y0 - .036, .020), (y0 - .062, .060), (y0 - .108, .108), (y0 - .098, .128), (y0 - .050, .146), (y0, .152), (y0 + .046, .146), (y0 + .076, .130), (y0 + .070, .112), (y0 + .042, .066), (y0 + .034, .022), (y0 + .032, -.020), (y0 + .020, -.052), (y0, -.060), (y0 - .020, -.052)]; q = np.array(pr); q = lisser_chemin(np.r_[q, q[:1]], 65)[:-1]; tr = np.clip((q[:, 1] - .09) / .05, 0, 1); add(d, "acier", plaque(q, .021, .10, tr * 1.8)); add(d, "acier", rond([(.0205, -.040), (.0245, -.036), (.0250, 0), (.0245, .036), (.0205, .040)], 18, centre=(0, y0, 0))); d["acier"].V[-90:, 2] *= 1.05
    add(d, "cuir", corde(-.075, .060, .0165, .0036)); add(d, "laiton", rond([(.0002, -.132), (.012, -.129), (.0155, -.122), (.0150, -.112)], 16)); add(d, "cuir", tube([[0, -.115, .010], [.014, -.150, .016], [.020, -.190, .006], [.008, -.225, .004]], [.0030, .0030, .0030, .0040], 6, n=16)); return d
def _hampe(d, y0, y1, r=.0145): add(d, "bois", rond([(r * .6, y0), (r * .98, y0 + .006), (r, y0 + .05)] + [(r * (1 + .05 * np.sin(k * 1.7)), y0 + .05 + (y1 - y0 - .05) * k / 10) for k in range(1, 11)], 14)); add(d, "laiton", rond([(.0002, y0 - .010), (r * .8, y0 - .006), (r * 1.18, y0 + .004), (r * 1.18, y0 + .030), (r, y0 + .034)], 16))
def A_harpon():
    d = {}; _hampe(d, -.85, .74); add(d, "corde", corde(-.060, .070, .0145, .0034)); add(d, "corde", corde(.655, .715, .0145, .0032)); add(d, "fer", rond([(.015, .700), (.0185, .706), (.0185, .752), (.0120, .775), (.0085, .800), (.0080, .860)], 16)); y = .850
    q = np.array([(y, 0), (y - .004, .010), (y - .052, .044), (y - .046, .028), (y - .012, .016), (y + .050, .021), (y + .120, .0005), (y + .050, -.021), (y - .012, -.016), (y - .046, -.028), (y - .052, -.044), (y - .004, -.010)]); q = lisser_chemin(np.r_[q, q[:1]], 73)[:-1]; add(d, "acier", plaque(q, .013, .10, np.ones(72) * .9)); add(d, "corde", tube([[0, .69, .020], [.02, .62, .040], [.010, .50, .034], [-.018, .40, .032], [0, .30, .020]], .0040, 6, n=30)); return d
def A_trident():
    d = {}; _hampe(d, -.85, .66, .0135); add(d, "corde", corde(-.060, .070, .0135, .0034)); add(d, "laiton", rond([(.014, .640), (.019, .646), (.021, .660), (.017, .676), (.019, .690), (.013, .702)], 18)); add(d, "acier", tube([[0, .730, -.078], [0, .702, -.055], [0, .694, 0], [0, .702, .055], [0, .730, .078]], [.0085, .0105, .0120, .0105, .0085], 9, n=26))
    for z, h in ((0, .215), (.078, .160), (-.078, .160)):
        b = .700 if z == 0 else .726; add(d, "acier", rond([(.0095, b), (.0085, b + h * .55), (.0070, b + h * .72)], 10, centre=(0, 0, z))); y = b + h * .70; q = np.array([(y, .0005), (y - .010, .020), (y + .020, .013), (y + .072, .0004), (y + .020, -.013), (y - .010, -.020)]); m = plaque(q, .011, .08, np.ones(6)); m.V[:, 2] += z; add(d, "acier", m)
    return d
def A_longuevue():
    d = {}; add(d, "cuir", rond([(.0300, -.060), (.0312, -.056), (.0312, .060), (.0300, .064)], 24, axe=(0, 0, 1)))
    for z, r in ((-.066, .0335), (.062, .0335)): add(d, "laiton", rond([(r * .8, -.007), (r, -.006), (r * 1.04, 0), (r, .006), (r * .8, .007)], 26, axe=(0, 0, 1), centre=(0, 0, z)))
    add(d, "laiton", rond([(.0262, .060), (.0262, .165), (.0290, .167), (.0290, .180), (.0225, .182), (.0225, .285), (.0262, .287), (.0275, .300), (.0262, .312), (.0205, .313), (.0200, .300)], 26, axe=(0, 0, 1))); add(d, "laiton", rond([(.0260, -.070), (.0230, -.084), (.0170, -.092), (.0150, -.104), (.0190, -.110), (.0190, -.116), (.0100, -.117)], 22, axe=(0, 0, 1))); add(d, "verre", rond([(.0205, .303), (.0120, .3075), (.0002, .309)], 22, axe=(0, 0, 1)))
    for z in (-.045, -.040, .040, .045): add(d, "fil", rond([(.0314, -.0012), (.0322, 0), (.0314, .0012)], 24, axe=(0, 0, 1), centre=(0, 0, z)))
    return d
def A_mousquet():
    d = {}; add(d, "fer", rond([(.0095, .02), (.0165, .02), (.0168, .06), (.0138, .12), (.0120, .50), (.0112, .815), (.0140, .822), (.0140, .835), (.0085, .836), (.0080, .78)], 16, centre=(0, 0, .014))); C = lisser_chemin([[0, -.375, -.058], [0, -.300, -.044], [0, -.170, -.016], [0, -.060, -.002], [0, .040, .004], [0, .200, .003], [0, .640, .003]], 40); T = n_(np.gradient(C, axis=0)); u = np.linspace(0, 1, 40); L = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(C, axis=0), axis=1))]); L /= L[-1]; w = np.interp(L, [0, .18, .29, .40, .60, 1], [.0200, .0180, .0145, .0170, .0145, .0120]); h = np.interp(L, [0, .10, .20, .30, .42, .60, 1], [.0560, .0470, .0300, .0185, .0215, .0150, .0120]); P = []
    for i in range(40): X = np.array([1.0, 0, 0]); Y = np.cross(T[i], X); a = np.linspace(0, 2 * np.pi, 16, endpoint=False); P.append(C[i] + np.outer(np.sign(np.cos(a)) * np.abs(np.cos(a)) ** .8 * w[i], X) + np.outer(np.sign(np.sin(a)) * np.abs(np.sin(a)) ** .8 * h[i], Y))
    g = grille(P, ferme_v=True); g.F += [list(range(16))[::-1], [39 * 16 + j for j in range(16)]]; add(d, "bois", g); add(d, "laiton", boite(C[0] + [0, -.004, 0], (.043, .012, .116), .25))
    for y in (.20, .40, .615): m = rond([(.0170, -.008), (.0192, -.006), (.0192, .006), (.0170, .008)], 18, centre=(0, y, .008)); m.V[:, 2] = .008 + (m.V[:, 2] - .008) * 1.15; add(d, "laiton", m)
    e = {}; _platine(e, .0180, 0, 0, 1.0)
    for k, m in e.items(): V = m.V.copy(); m.V = np.c_[V[:, 0], V[:, 2] + .085, V[:, 1] * 1.0 + .012]; add(d, k, m)
    add(d, "laiton", tube([[0, .070, -.016], [0, .060, -.042], [0, .022, -.044], [0, -.012, -.036], [0, -.030, -.016]], .0036, 7, n=18)); add(d, "fer", tube([[0, .040, -.012], [0, .032, -.030], [0, .022, -.036]], [.004, .0034, .0026], 6, n=8)); add(d, "cuir", tube([[0, .395, -.014], [-.020, .20, -.060], [-.022, 0, -.090], [-.012, -.18, -.080], [0, -.285, -.070]], .0052, 6, n=40)); add(d, "bois", tube([[0, .62, -.008], [0, .80, -.006]], .0042, 6)); return d
def crochet():
    """la main de fer : le manchon de cuir, la coupe de laiton, le crochet"""
    d = {}; add(d, "cuir", rond([(.044, -.075), (.0475, -.070), (.050, -.030), (.050, .010), (.047, .016)], 26)); add(d, "laiton", rond([(.0465, .010), (.0525, .012), (.0540, .024), (.0500, .044), (.0360, .060), (.0200, .067), (.0150, .076), (.0130, .078)], 28)); add(d, "laiton", rond([(.0480, -.080), (.0515, -.076), (.0515, -.066), (.0480, -.062)], 26))
    C = [[0, .070, 0], [0, .110, 0], [0, .150, .012], [0, .176, .044], [0, .166, .082], [0, .128, .098], [0, .100, .084]]; add(d, "acier", tube(C, [.0125, .0118, .0112, .0106, .0094, .0066, .0012], 12, n=44))
    for k in range(6): a = 2 * np.pi * k / 6; add(d, "laiton", bouton((np.cos(a) * .0505, -.010, np.sin(a) * .0505), (np.cos(a), 0, np.sin(a)), .0065))
    return d
TOUTES = {"sabre": A_sabre, "pistolet": A_pistolet, "harpon": A_harpon, "longuevue": A_longuevue, "hache": A_hache, "mousquet": A_mousquet, "trident": A_trident, "dague": A_dague}
