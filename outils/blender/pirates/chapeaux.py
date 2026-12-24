# Les huit chapeaux. Chacun dit aussi où il coupe les cheveux : (o, haut, seuil, rayon)
import numpy as np, outils3d as o3
from outils3d import n_, Morceau, ruban, tube, tour, bouton, grille, lisser_chemin
from accessoires import tricorne, plume, boucle
R = np.radians
class Tete:
    """le tour de tête à une hauteur donnée"""
    def __init__(s, C, h=2.35, incline=-7, na=96, serre=.012, mini=.150):
        s.C = C; i = R(incline); s.o = np.array([0, C.yo + C.r * h, C.o[2] - .004]); s.up = np.array([0, np.cos(i), np.sin(i)]); s.fw = np.cross([1.0, 0, 0], s.up); s.rt = np.array([1.0, 0, 0]); s.na = na; s.a = np.linspace(0, 2 * np.pi, na, endpoint=False); s.D = np.outer(np.sin(s.a), s.rt) + np.outer(np.cos(s.a), s.fw)
        r = np.array([(C.peau.rayon(s.o, d)[0] - s.o) @ d for d in s.D])
        for _ in range(12): r = (np.roll(r, 1) + 2 * r + np.roll(r, -1)) / 4
        s.r = np.maximum(r, mini) + serre
    def p(s, k, h, r=None, dr=0.0): return s.o + s.D * ((s.r if r is None else r) * k + dr)[:, None] + s.up * h if np.ndim(h) == 0 else s.o + s.D * ((s.r if r is None else r) * k + dr)[:, None] + np.outer(h, s.up)
def _bord(T, L, angle, ns=13, r0=None):
    """un bord : longueur et courbure selon l'angle ; angle(f, s) : la pente à la distance s"""
    r = (T.r if r0 is None else r0).copy(); y = np.zeros(T.na); B = [T.o + T.D * r[:, None]]
    for i in range(1, ns): s = i / (ns - 1); th = angle(s); r = r + np.cos(th) * L / (ns - 1); y = y + np.sin(th) * L / (ns - 1); B.append(T.o + T.D * r[:, None] + np.outer(y, T.up))
    return np.array(B)
def _galon(B, large=.021, ep=.0065, retrait=.008, deux=True):
    E = np.concatenate([B[-1], B[-1][:1]]); N = n_(np.cross(np.gradient(B[-1], axis=0), B[-1] - B[-2])); N = np.concatenate([N, N[:1]]); T = n_(E - np.concatenate([B[-2], B[-2][:1]])); g = ruban(E - T * retrait, N, large, ep, ferme=True)
    return g.plus(ruban(E - T * retrait, -N, large, ep, ferme=True)) if deux else g
def _tour(T, h, large, ep=.004, dr=.004, k=1.0):
    P = T.p(k, h, dr=dr); return ruban(np.concatenate([P, P[:1]]), np.concatenate([T.D, T.D[:1]]), large, ep, ferme=True)
def _ferme(P): return np.concatenate([P, P[:1]])
def bicorne(C):
    T = Tete(C, 2.45, -5); a = T.a; av = np.cos(a); f = np.abs(av) ** .75; L = .205 * f + .165 * (1 - f) + .020 * (av > 0) * f; P = []
    for t in np.linspace(0, 1, 13): g = t * np.pi / 2; k = np.cos(g) ** .62; P.append(T.p((.03 + .97 * k) * (1 - .10 * t), .135 * np.sin(g) ** .9))
    B = _bord(T, L, lambda s: R(-4) * (1 - f) + f * R(106) * np.clip((s - .04) / .34, 0, 1) ** 1.05 + R(16) * (1 - f) * s); k = int(np.argmin(np.abs(a - R(24)))); p = B[9, k]; nn = n_(np.cross(B[9, k + 1] - B[9, k - 1], B[10, k] - B[8, k])); nn = nn if nn @ T.D[k] > 0 else -nn; ro = _cocarde(p, nn, T.up)
    pend = Morceau()
    for s in (R(90), R(270)): # les deux glands, aux pointes
        i = int(np.argmin(np.abs(a - s))); q = B[-1, i]; g = tour([(.001, .012), (.008, .006), (.011, -.004), (.008, -.012), (.010, -.014), (.013, -.046), (.001, -.048)], 12, T.up, q - T.up * .012); pend = g if not len(pend.V) else pend.plus(g)
    return dict(feutre=grille(P, ferme_v=True), bord=grille(B, ferme_v=True), galon=_galon(B).plus(pend), tour=_tour(T, .016, .024), cocarde=ro, bouton=bouton(p + nn * .017, nn, .011), _c=(T.o, T.up, .004, .128), _p=p, _n=nn, _up=T.up, _fw=T.fw)
def _cocarde(p, nn, up, n=20, r=.034):
    ro = Morceau(); x = n_(np.cross(nn, up)); y = np.cross(nn, x)
    for i in range(n): t = 2 * np.pi * i / n; d = x * np.cos(t) + y * np.sin(t); q = np.cross(nn, d); m = ruban(np.array([p + nn * .010 + d * .006 - q * .004, p + nn * .016 + d * r * .65, p + nn * .010 + d * r + q * .004]), nn + q * .5, .013 * r / .034, .002, n=6); ro = m if i == 0 else ro.plus(m)
    return ro
def largebord(C):
    T = Tete(C, 2.55, -8); a = T.a; P = []
    for t in np.linspace(0, 1, 15): g = t * np.pi / 2; k = np.cos(g) ** .55; P.append(T.p((.03 + .97 * k) * (1 - .06 * t), .175 * np.sin(g) ** .95 - .020 * np.exp(-((a - 0) % (2 * np.pi) - 0) ** 2 / .3) * t * 0))
    w = .5 + .5 * np.cos(2 * a + .5); L = .225 + .02 * np.cos(a) - .018 * np.abs(np.sin(a)); B = _bord(T, L, lambda s: R(-6) + R(34) * s * w - R(10) * (1 - w) * s + R(5) * np.sin(3 * a + 1) * s, 12); i = int(np.argmin(np.abs(a - R(70)))); p = T.p(1.0, .03, dr=.008)[i]
    return dict(feutre=grille(P, ferme_v=True), bord=grille(B, ferme_v=True), galon=_galon(B, .010, .004, .004), tour=_tour(T, .026, .044, .0045), boucle=boucle(p + T.D[i] * .002, T.D[i], np.cross(T.up, T.D[i]), .044, .052, .0042, False), _c=(T.o, T.up, .004, .128), _p=p, _n=T.D[i], _up=T.up, _fw=T.fw)
def hautdeforme(C):
    T = Tete(C, 2.75, -9); a = T.a; H = .270; P = [T.p(1, 0)]
    for h, k in ((.05, .985), (.11, .965), (.17, .975), (.22, 1.01), (.255, 1.05), (.268, 1.045), (.274, 1.02), (.272, .90), (.268, .5), (.268, .02)): P.append(T.p(k, h))
    f = np.abs(np.sin(a)); B = _bord(T, .086 + 0 * a, lambda s: R(-14) * np.cos(a) ** 2 + f * R(95) * np.clip((s - .25) / .75, 0, 1) ** 1.3 + R(12) * s, 10)
    return dict(feutre=grille(P, ferme_v=True), bord=grille(B, ferme_v=True), galon=_galon(B, .008, .0035, .003), tour=_tour(T, .030, .046, .004, k=.99), _c=(T.o, T.up, .004, .125))
def bandana(C):
    T = Tete(C, 2.30, -13, serre=.006, mini=.140); a = T.a; rnd = np.random.default_rng(3); P = []; der = .5 - .5 * np.cos(a)
    for t in np.linspace(0, 1, 18):
        l = []
        for j, d in enumerate(T.D):
            g = t * R(88); dd = d * np.cos(g) + T.up * np.sin(g); q, nn = C.peau.rayon(T.o, dd); pli = .0030 * np.sin(a[j] * 9 + 3 * t + 2 * np.sin(a[j] * 2)) * (1 - t) ** .6 + .006 * der[j] ** 4 * np.sin(a[j] * 17) * (1 - t) ** 2; l.append(q + dd * (.0135 + pli + .010 * np.sin(np.pi * t) * der[j]))
        P.append(l)
    P = np.array(P); b = _ferme(P[0] - T.up * .002); band = tube(np.concatenate([P[0], P[0][:2]]) + T.D[np.r_[0:T.na, 0, 1]] * .002, .0095, 8, bouts=False); i = T.na // 2; k = P[0, i + 5] + T.D[i + 5] * .012; ky = T.up; kd = T.D[i + 5]; kx = np.cross(ky, kd)
    # le nœud : deux boucles serrées et deux pans
    nd = tour([(.001, -.020), (.013, -.017), (.019, -.006), (.019, .006), (.013, .017), (.001, .020)], 14, kx + ky * .3, k + kd * .004); pans = Morceau()
    for s, L, ec in ((1, .175, .030), (-1, .145, -.028)):
        c = lisser_chemin([k + kd * .010, k + kd * .034 + kx * ec * .4 - ky * .018, k + kd * .040 + kx * ec - ky * L * .5, k + kd * .030 + kx * ec * 1.35 - ky * L], 14); w = np.interp(np.linspace(0, 1, 14), [0, .25, .8, 1], [.012, .026, .031, .020]); G = []
        for x in np.linspace(-1, 1, 7): G.append(c + kx * (w * x)[:, None] + kd * (.006 * np.sin(x * 4 + np.linspace(0, 4, 14)))[:, None])
        m = grille(np.array(G)); pans = m if s == 1 else pans.plus(m)
    return dict(tissu=grille(P, ferme_v=True), bande=band.plus(nd), pans=pans, _c=(T.o, T.up, -.004, .120))
def bonnet(C):
    T = Tete(C, 2.25, -12, na=120, serre=.006, mini=.140); a = T.a; P = []; cote = .0022 * np.abs(np.sin(a * 30)); der = .5 - .5 * np.cos(a)
    for t in np.linspace(.08, 1, 18):
        g = t * R(90); l = []
        for j, d in enumerate(T.D): dd = d * np.cos(g) + T.up * np.sin(g); q, nn = C.peau.rayon(T.o, dd); l.append(q + dd * (.018 + cote[j] * (1 - t * .7) + .026 * np.sin(np.pi * min(1, t * .62)) * (.5 + der[j]) + .004 * t) - T.fw * .016 * np.sin(np.pi * t * .5) ** 2)
        P.append(l)
    rv = []
    for h, o in ((.004, .012), (-.004, .020), (.000, .030), (.014, .035), (.036, .036), (.052, .032), (.060, .024), (.058, .016)): rv.append(T.p(1, h - .004, dr=o + cote * 1.7))
    return dict(tricot=grille(P, ferme_v=True), revers=grille(rv, ferme_v=True), _c=(T.o, T.up, .002, .126))
def _toison(P, D, ferme=True, amp=.006, f=(46, 9), graine=1):
    """de la fourrure bouclée : la surface gonfle en petites touffes"""
    n, m = P.shape[:2]; rnd = np.random.default_rng(graine); pts = rnd.random((int(f[0] * f[1] * 1.6), 2)); u, v = np.meshgrid(np.linspace(0, 1, n, endpoint=False) if ferme else np.linspace(0, 1, n), np.linspace(0, 1, m, endpoint=False), indexing="ij"); Q = np.stack([u, v], -1).reshape(-1, 1, 2); d = np.abs(Q - pts[None]); d = np.minimum(d, 1 - d) * [f[0], f[1]]; e = np.sqrt((d ** 2).sum(-1)).min(1); return P + D * (amp * (1 - np.clip(e / .62, 0, 1) ** 2)).reshape(n, m)[..., None]
def noel(C):
    T = Tete(C, 2.40, -10, na=84, serre=.008); a = T.a; P = []
    ax = lisser_chemin([T.o, T.o + T.up * .10, T.o + T.up * .20 + T.rt * .012 - T.fw * .02, T.o + T.up * .275 + T.rt * .065 - T.fw * .035, T.o + T.up * .285 + T.rt * .150 - T.fw * .045, T.o + T.up * .215 + T.rt * .222 - T.fw * .045, T.o + T.up * .120 + T.rt * .246 - T.fw * .035], 24); k = np.interp(np.linspace(0, 1, 24), [0, .15, .35, .55, .75, 1], [1.0, .93, .70, .44, .27, .12]); Ta = n_(np.gradient(ax, axis=0)); X = None
    for i in range(24):
        X = T.rt if X is None else X; X = n_(X - (X @ Ta[i]) * Ta[i]); Y = np.cross(X, Ta[i]); r = T.r if i == 0 else (T.r * (1 - i / 23) + T.r.mean() * i / 23); pl = 1 + .035 * np.sin(5 * a + i * .6) * np.sin(np.pi * i / 23); P.append(ax[i] + (np.outer(np.sin(a), X) + np.outer(np.cos(a), -Y if Y @ T.fw < 0 else Y)) * (r * k[i] * pl)[:, None])
    nb = 14; an = np.linspace(0, 2 * np.pi, nb, endpoint=False); n2 = 132; a2 = np.linspace(0, 2 * np.pi, n2, endpoint=False); r2 = np.interp(a2, np.r_[a, 2 * np.pi], np.r_[T.r, T.r[0]]); D2 = np.outer(np.sin(a2), T.rt) + np.outer(np.cos(a2), T.fw); F = np.zeros((n2, nb, 3)); N = np.zeros((n2, nb, 3))
    for j, t in enumerate(an): e = D2 * np.cos(t) + T.up * np.sin(t); F[:, j] = T.o + D2 * (r2 + .006)[:, None] + e * [.026] + T.up * (.014 * np.sin(t) + .004); N[:, j] = e
    four = grille(_toison(F, N, amp=.011, f=(30, 5)), True, True); b = ax[-1]; n3, m3 = 26, 26; S = np.zeros((n3, m3, 3)); M = np.zeros((n3, m3, 3))
    for i, t in enumerate(np.linspace(0, 2 * np.pi, n3, endpoint=False)):
        for j, f in enumerate(np.linspace(.02, np.pi - .02, m3)): e = np.array([np.sin(f) * np.cos(t), np.cos(f), np.sin(f) * np.sin(t)]); M[i, j] = e; S[i, j] = b - T.up * .030 + e * .043
    pom = grille(_toison(S, M, amp=.012, f=(9, 8), graine=4), True, False); return dict(laine=grille(P, ferme_v=True), fourrure=four.plus(pom), _c=(T.o, T.up, .002, .126))
def capuche(C, sur):
    """la capuche : un tunnel de drap autour de la tête, fermé derrière, et sa pèlerine sur les épaules"""
    c = np.array([0, C.o[1] - .015, C.o[2]]); zf, zb = c[2] + .150, c[2] - .262; nr, na = 26, 41; an = np.linspace(R(-132), R(132), na); P = []
    for i in range(nr):
        s = i / (nr - 1); z = zf + (zb - zf) * (1 - (1 - s) ** 1.0); k = np.sqrt(max(0, 1 - max(0, (s - .42) / .58) ** 2.4)); l = []
        for f in an:
            haut = max(0, np.cos(f)); rx = .228 + .010 * np.sin(np.pi * min(1, s * 2)); ry = .238 + .030 * haut + .016 * np.exp(-(s / .10) ** 2); bas = np.clip((abs(f) - R(92)) / R(40), 0, 1); r = np.array([rx * np.sin(f) * (1 - .30 * bas), ry * np.cos(f) - .055 * bas]); pli = .006 * np.sin(f * 7 + s * 9) * s + .008 * np.sin(s * 22) * bas; e = np.array([np.sin(f), np.cos(f), 0]); l.append(c + np.array([r[0] * k, r[1] * k - .050 * s ** 3 * (1 - bas), 0]) + e * pli + np.array([0, 0, z - c[2] - .035 * (1 - haut) * (1 - s) + .02 * bas * s]))
        P.append(l)
    P = np.array(P); S = o3.Surface(*sur); n = 64; pel = []; b0 = np.array([0, 1.500, .030])
    for v in np.linspace(0, 1, 13):
        l = []
        for t in np.linspace(0, 2 * np.pi, n, endpoint=False):
            d = np.array([np.sin(t), 0, np.cos(t)]); lat = abs(np.sin(t)); r = .112 + .02 * lat + (.150 + .100 * lat ** 1.4) * v; q = b0 + d * r + [0, .010 - (.150 + .06 * (1 - lat)) * v ** 1.15 - .028 * lat * v, 0]; sp, nn, _, _ = S.pres(q); h = .020 + .006 * np.cos(8 * t) * v; q = sp + nn * h if (q - sp) @ nn < h else q; l.append(q)
        pel.append(l)
    pel = np.array(pel); lis = tube(P[0], .0085, 7, n=70); agr = bouton(pel[5, 0] + [0, .02, .010], [0, .1, 1.0], .020); return dict(drap=grille(P), pelerine=grille(pel, ferme_v=True), lisere=lis, ourlet=ruban(_ferme(pel[-1]) + [0, .008, 0], _ferme(n_((pel[-1] - b0) * [1, .4, 1])), .014, .004, ferme=True), agrafe=agr, _c=("capuche", c))
def tous(C, sur): return {"tricorne": tricorne(C), "bicorne": bicorne(C), "bandana": bandana(C), "hautdeforme": hautdeforme(C), "capuche": capuche(C, sur), "bonnet": bonnet(C), "largebord": largebord(C), "noel": noel(C)}
