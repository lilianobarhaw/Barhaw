# Bottes, chapeau, ceinture, sabre
import numpy as np, corps, outils3d as o3
from outils3d import n_, Morceau, prolonger, bords, ruban, tube, tour, bouton, grille, lisser_chemin
R = np.radians
def anneau(c, x, y, rx, ry, n=28, expo=2.0):
    a = np.linspace(0, 2 * np.pi, n, endpoint=False); f = lambda t: np.sign(t) * np.abs(t) ** (2 / expo); return c + np.outer(f(np.cos(a)) * rx, x) + np.outer(f(np.sin(a)) * ry, y)
def botte(A, cote, haut=.455, revers=.075):
    """la botte haute : le pied du gabarit bien lissé, la tige qui s'évase, le revers rabattu, la semelle, le talon et la boucle"""
    X, J = A.X, A.J; s = 1 if cote == "l" else -1; pied = corps.poids_de(["foot_" + cote, "ball_" + cote]); mol = corps.poids_de(["calf_" + cote])
    I, V, F = corps.extraire(A.T, X, lambda f: (pied[f].mean() + mol[f].mean()) > .9 and X[f][:, 1].mean() < haut); n = corps.normales(V, F); y = V[:, 1]
    V = V + n * (.013 + .012 * np.clip((y - .20) / .2, 0, 1) + .006 * (y < .1))[:, None]
    # lissé, pour effacer les orteils
    nb = [set() for _ in V]
    for f in F:
        for a, b in zip(f, f[1:] + f[:1]): nb[a].add(b); nb[b].add(a)
    bord = {i for b in bords(F) for i in b}
    for k in range(10):
        W = V.copy()
        for i in range(len(V)):
            if i in bord: continue
            w = .55 * np.clip((.17 - y[i]) / .06, .12, 1); W[i] = V[i] * (1 - w) + V[list(nb[i])].mean(0) * w
        V = W
    V[:, 1] = np.maximum(V[:, 1], .004); a = J["foot_" + cote][0]; b = J["ball_" + cote][1]; av = n_((b - a) * [1, 0, 1])
    # les plis de la cheville
    h = V[:, 1]; d = (V - a) @ av; plis = np.sin(h * 210 + d * 26) * np.exp(-((h - .155) / .055) ** 2) * .0035; V = V + corps.normales(V, F) * plis[:, None]
    m = Morceau(V, F); L = max(bords(F), key=lambda b: V[b][:, 1].mean()); c = V[L].mean(0)
    tige = m.copie(); H = haut + .03; lignes = prolonger(tige, L, 2, lambda v, q: np.c_[c[0] + (q[:, 0] - c[0]) * (1 + .10 * v), H - .012 + 0 * v + (q[:, 1] - q[:, 1].mean()) * (1 - v) * .5 + .012 * v, c[2] + (q[:, 2] - c[2]) * (1 + .10 * v)])
    lt = lignes[-1]; Q = tige.V[lt]; e = n_((Q - [c[0], 0, c[2]]) * [1, 0, 1])
    # le revers : il monte, se retourne et redescend en s'évasant
    P = []
    for u, o, dy in ((0, 0, 0), (.1, .006, .008), (.25, .017, .007), (.4, .024, -.008), (.7, .031, -revers * .55), (1, .038, -revers)): P.append(Q + e * o + np.array([0, dy, 0]) + np.array([0, .008, 0]) * (np.cos(np.arctan2(e[:, 0], e[:, 2]) * 2)[:, None]) * u)
    rev = grille(P, ferme_v=True); bordr = ruban(np.concatenate([P[-1], P[-1][:1]]) + [0, .004, 0], np.concatenate([e, e[:1]]), .008, .003)
    # la semelle et le talon : le contour du pied vu de dessus
    B = V[V[:, 1] < .05]; loc = np.c_[(B - a) @ np.cross([0, 1, 0], av), (B - a) @ av]; an = np.arctan2(loc[:, 0], loc[:, 1] - .07); N = 40; cont = []
    for k in range(N):
        t = 2 * np.pi * k / N; q = np.cos(an - t) > .97; r = (np.hypot(loc[:, 0], loc[:, 1] - .07)[q]).max() if q.any() else 0; cont.append(r)
    cont = np.array(cont); cont = np.where(cont > 0, cont, cont.mean()); 
    for _ in range(3): cont = (np.roll(cont, 1) + 2 * cont + np.roll(cont, -1)) / 4
    t = 2 * np.pi * np.arange(N) / N; lx, lz = np.sin(t) * (cont - .004), .07 + np.cos(t) * (cont - .002); lat = np.cross([0, 1, 0], av)
    def sem(k, yy): return a * [1, 0, 1] + np.outer(lx * k, lat) + np.outer(.07 + (lz - .07) * k, av) + [0, yy, 0]
    semelle = grille([sem(.90, .010), sem(1.0, .010), sem(1.02, .004), sem(1.02, -.012), sem(1.0, -.016)], ferme_v=True); semelle.F.append([4 * N + j for j in range(N)][::-1])
    za = lz.min(); tl = np.clip(lz, za, za + .075); hx = np.interp(np.arange(N), np.arange(N), lx) * np.where(lz > za + .075, .92, 1)
    def tal(k, yy, dz=0): zc = za + .038; return a * [1, 0, 1] + np.outer(np.clip(hx, -abs(lx).max() * .8, abs(lx).max() * .8) * k, lat) + np.outer(zc + (tl - zc) * k + dz, av) + [0, yy, 0]
    talon = grille([tal(1.0, -.012), tal(.97, -.022), tal(.93, -.040, .003)], ferme_v=True); talon.F.append([2 * N + j for j in range(N)][::-1])
    # la bride et sa boucle, sur le cou-de-pied
    S = o3.Surface(tige.V, [f if len(f) == 4 else f for f in tige.F]); cc = a + av * .028 + [0, -.015, 0]; br = []; nr = []
    for t_ in np.linspace(0, 2 * np.pi, 33):
        d = np.cos(t_) * lat + np.sin(t_) * n_(np.array([0, 1.0, 0]) * .75 + av * .66); r = S.rayon(cc + d * .3, -d)
        if r: br.append(r[0]); nr.append(r[1])
    bride = ruban(np.array(br), np.array(nr), .022, .0045); k = int(np.argmax([p[1] + s * (p - cc) @ lat * .55 for p in br])); bo = boucle(br[k], nr[k], n_(np.array(br[(k + 1) % len(br)]) - br[k - 1]), .032, .030)
    return dict(tige=tige, revers=rev, bord=bordr, semelle=semelle.plus(talon), bride=bride, boucle=bo)
def boucle(p, nor, long, L=.05, H=.045, r=.0042, dent=True):
    nor = n_(np.asarray(nor, float)); x = n_(np.asarray(long, float) - (np.asarray(long) @ nor) * nor); y = np.cross(nor, x); p = np.asarray(p, float) + nor * .008; pts = [p + x * (np.sign(np.cos(a)) * abs(np.cos(a)) ** .45) * L / 2 + y * (np.sign(np.sin(a)) * abs(np.sin(a)) ** .45) * H / 2 for a in np.linspace(0, 2 * np.pi, 25)]
    m = tube(pts, r, 7, bouts=False)
    if dent: m.plus(tube([p - x * L * .02, p - x * L * .25 + nor * .003, p - x * L * .52 + nor * .002], [r * .8, r * .8, r * .5], 6))
    return m
def tricorne(C, coul=None, incline=R(-7), h0=None, plume=True):
    """le tricorne : la coiffe, le bord roulé sur trois côtés, le galon doré, la cocarde et la plume"""
    yb = C.yo + C.r * 2.35 if h0 is None else h0; o = np.array([0, yb, C.o[2] - .004]); up = np.array([0, np.cos(incline), np.sin(incline)]); fw = np.cross([1.0, 0, 0], up); rt = np.array([1.0, 0, 0]); na = 96
    a = np.linspace(0, 2 * np.pi, na, endpoint=False); r0 = []
    for t in a:
        d = rt * np.sin(t) + fw * np.cos(t); q = C.peau.rayon(o, d)[0]; r0.append((q - o) @ d)
    r0 = np.array(r0)
    for _ in range(12): r0 = (np.roll(r0, 1) + 2 * r0 + np.roll(r0, -1)) / 4
    r0 = np.maximum(r0, .150) + .012
    D = np.outer(np.sin(a), rt) + np.outer(np.cos(a), fw)
    # la coiffe
    P = []
    for t in np.linspace(0, 1, 13): ang = t * np.pi / 2; k = np.cos(ang) ** .62; P.append(o + D * (r0 * (.03 + .97 * k) * (1 - .10 * t))[:, None] + up * (.150 * np.sin(ang) ** .9))
    coiffe = grille(P, ferme_v=True)
    # le bord : trois côtés relevés (les coins : devant, et deux derrière)
    coins = np.radians([0, 128, 232]); ec = np.min([np.abs((a - c + np.pi) % (2 * np.pi) - np.pi) for c in coins], 0); mi = np.where((a > coins[1]) & (a < coins[2]), R(52), R(64)); f = np.clip(ec / mi, 0, 1); f = f * f * (3 - 2 * f); L = .178 - .012 * f + .020 * (1 - f); ns = 13; B = [o + D * r0[:, None]]; rr, yy = r0.copy(), np.zeros(na)
    for i in range(1, ns):
        s = i / (ns - 1); th = R(6) * (1 - f) + f * R(104) * np.clip((s - .10) / .42, 0, 1) ** 1.1 + R(10) * (1 - f) * s; rr = rr + np.cos(th) * L / (ns - 1); yy = yy + np.sin(th) * L / (ns - 1); B.append(o + D * rr[:, None] + np.outer(yy, up))
    B = np.array(B); bord = grille(B, ferme_v=True); E = np.concatenate([B[-1], B[-1][:1]]); N = np.concatenate([o3.n_(np.cross(np.gradient(B[-1], axis=0), B[-1] - B[-2]))]); N = np.concatenate([N, N[:1]])
    T = n_(E - np.concatenate([B[-2], B[-2][:1]])); g = ruban(E - T * .008, N, .021, .0065, ferme=True); g2 = ruban(E - T * .008, -N, .021, .0065, ferme=True); g.plus(g2)
    ruban_ = ruban(np.concatenate([o + D * (r0 + .004)[:, None] + up * .016, (o + D * (r0 + .004)[:, None] + up * .016)[:1]]), np.concatenate([D, D[:1]]), .024, .004, ferme=True)
    # la cocarde, sur le côté gauche relevé
    k = int(np.argmin(np.abs(a - R(58)))); p = B[8, k]; nn = n_(np.cross(B[8, k + 1] - B[8, k - 1], B[9, k] - B[7, k])); nn = nn if nn @ D[k] > 0 else -nn; ro = Morceau()
    for i in range(20): t = 2 * np.pi * i / 20; x = n_(np.cross(nn, up)); y = np.cross(nn, x); d = x * np.cos(t) + y * np.sin(t); q = np.cross(nn, d); pl = [p + nn * .010 + d * .006 - q * .004, p + nn * .016 + d * .022, p + nn * .010 + d * .034 + q * .004]; m = ruban(np.array(pl), nn + q * .5, .013, .002, n=6); ro = m if i == 0 else ro.plus(m)
    bt = bouton(p + nn * .017, nn, .011); return dict(coiffe=coiffe, bord=bord, galon=g, tour=ruban_, cocarde=ro, bouton=bt, _p=p, _n=nn, _up=up, _fw=fw, _o=o, _c=(o, up, .004, .128))
def plume(p, d0, d1, L=.34, large=.052, n=26, cote=None):
    """une plume d'autruche : le rachis courbe et des barbes en mèches"""
    from meches2 import meche; from meches2 import joindre
    d0, d1 = n_(np.asarray(d0, float)), n_(np.asarray(d1, float)); P = np.array([p + d0 * L * (u - .28 * u * u) + d1 * L * .55 * u ** 2.1 for u in np.linspace(0, 1, 9)]); C = lisser_chemin(P, n); T = n_(np.gradient(C, axis=0)); S = n_(np.cross(T, n_(np.cross(d0, d1)))); l = []; rnd = np.random.default_rng(4)
    for i in range(1, n):
        u = i / (n - 1); w = large * np.sin(np.pi * min(1, .12 + u * .92)) ** .6 * (1 - .15 * u)
        for s in (1, -1):
            for q in range(2):
                b = n_(np.cross(T[i], S[i])) * s; f = w * rnd.uniform(.85, 1.15); pp = [C[i], C[i] + b * f * .55 + T[i] * f * .35 + S[i] * rnd.uniform(-.004, .004), C[i] + b * f + T[i] * f * .95 - S[i] * f * .18]; l.append(meche(pp, .0075, .0022, S[i], n=6, m=5, pointe=.1, racine=.7))
    V, F, U = joindre(l); m = Morceau(V, F, U); r = tube(P, np.linspace(.0036, .0012, 9), 6, n=20); return m, r
def ceinture(A, sur, y=None, large=.052, boucle_=True):
    """autour de la taille : elle épouse ce qu'il y a dessous"""
    y = A.taille + .004 if y is None else y; S = o3.Surface(*sur); o = np.array([0, y, .02]); P, N = [], []
    for t in np.linspace(0, 2 * np.pi, 65):
        d = np.array([np.sin(t), 0, np.cos(t)]); r = [S.rayon(o + [0, dy, 0] + d * .27, -d) for dy in (-.018, 0, .018)]; r = [q for q in r if q]; k = max((q[0] - o) @ d for q in r); P.append(o + d * (k + .002)); N.append(d)
    P, N = np.array(P), np.array(N); P[-1] = P[0]
    for _ in range(4): P[1:-1] = (P[:-2] + 2 * P[1:-1] + P[2:]) / 4
    c = ruban(P, N, large, .0065, ferme=True, bombe=.1); b = boucle(P[0] + N[0] * .004, N[0], [1, 0, 0], .082, .076, .0062); return dict(cuir=c, boucle=b)
def sabre(L=.64):
    """le sabre d'abordage : lame courbe à gouttière, garde en coquille, branche, poignée filée. Repère : la poignée le long de y, la lame vers +y, le tranchant vers +z"""
    n = 40; P = []
    for i in range(n):
        u = i / (n - 1); y = .055 + L * u; c = -.075 * (u ** 2) + .020 * u; w = .024 * (1 - .10 * u) * (1 + .16 * np.exp(-((u - .76) / .13) ** 2)) * (1 if u < .86 else np.sqrt(max(0, 1 - ((u - .86) / .14) ** 2)) * .96 + .04); e = .0044 * (1 - .45 * u); z0 = c + (.010 * ((u - .86) / .14) ** 2 if u > .86 else 0)
        S = [(0, w), (e * .55, w * .45), (e, 0), (e * .55, -w * .28), (e, -w * .55), (e * .8, -w), (-e * .8, -w), (-e, -w * .55), (-e * .55, -w * .28), (-e, 0), (-e * .55, w * .45)]; P.append([[x, y, z0 + z] for x, z in S])
    lame = grille(P, ferme_v=True); lame.F.append([(n - 1) * 11 + j for j in range(11)])
    garde = tour([(.004, .050), (.030, .049), (.046, .042), (.053, .030), (.055, .029), (.0555, .032), (.048, .046), (.031, .054), (.012, .056), (.004, .056)], 28, (0, 1, 0), (0, 0, .004)); garde.V[:, 2] *= 1.18
    br = tube([[0, .040, .058], [0, .010, .070], [0, -.035, .064], [0, -.078, .036], [0, -.090, .010]], [.0062, .0070, .0070, .0062, .0056], 8, n=22); pom = tour([(1e-4, -.112), (.010, -.110), (.0155, -.102), (.0165, -.094), (.0125, -.086), (.0125, -.080)], 18)
    q = tour([(.0125 + .0012 * (k % 2) + .0022 * np.sin(np.pi * k / 26), -.080 + .130 * k / 26) for k in range(27)], 16); q.V[:, 2] *= 1.18; fil = tube([[np.cos(t) * .0148, -.074 + .118 * t / (2 * np.pi * 9), np.sin(t) * .0175] for t in np.linspace(0, 2 * np.pi * 9, 170)], .0011, 5); quill = tube([[0, .048, -.036], [0, .050, -.058], [0, .062, -.072]], [.006, .0062, .0072], 8, n=10)
    return dict(lame=lame, laiton=garde.plus(br).plus(pom).plus(quill).plus(fil), poignee=q)
