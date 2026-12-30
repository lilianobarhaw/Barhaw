# Les neuf coiffures, mèche par mèche. Le crâne est vu depuis son centre : t = angle depuis le sommet, a = angle autour (0 = devant, + vers x)
import numpy as np, meches
from meches2 import meche, joindre, lisser_chemin
R = np.radians; HAUT = np.array([0, 1.0, 0])
def u_(v): return v / max(1e-9, np.linalg.norm(v))
class Crane:
    def __init__(s, X, corps, yeux):
        I, V, F = corps.extraire(corps.groupe("body"), X); s.corps = meches.Peau(V, F); w = corps.poids_de(["head", "neck_01"]); _, VT, FT = corps.extraire(corps.groupe("body"), X, lambda f: w[f].mean() > .55); s.peau = meches.Peau(VT, FT); q, r, _ = yeux.centre(X, "l"); s.yo = q[1]; s.r = r; s.zo = q[2]
        H = V[(V[:, 1] > q[1] + r * 1.2)]; A = np.c_[2 * H, np.ones(len(H))]; c = np.linalg.lstsq(A, (H ** 2).sum(1), rcond=None)[0]; s.o = np.array([0, c[1], c[2]]); s.R = float(np.sqrt(c[3] + c[:3] @ c[:3])); s.haut = V[:, 1].max()
    def d(s, t, a): return np.array([np.sin(t) * np.sin(a), np.cos(t), np.sin(t) * np.cos(a)])
    def ta(s, d): return np.arccos(np.clip(d[1], -1, 1)), np.arctan2(d[0], d[2])
    def p(s, t, a, h=0.0): d = s.d(t, a); p, n = s.peau.rayon(s.o, d); return p + d * h, n
def ligne(a):
    """la limite des cheveux (angle depuis le sommet) selon l'angle autour de la tête"""
    a = abs(a) % (2 * np.pi); a = min(a, 2 * np.pi - a); return float(np.interp(np.degrees(a), [0, 25, 42, 56, 70, 82, 95, 108, 122, 150, 180], [R(61), R(60), R(63), R(73), R(93), R(98), R(97), R(104), R(118), R(128), R(131)]))
def calotte(c, h=.007, nt=16, na=48, lim=None, creux=.9):
    V, F, U = [], [], []
    for i in range(nt + 1):
        for j in range(na):
            a = 2 * np.pi * j / na; t = (lim or ligne)(a) * (.985 * i / nt); V.append(c.p(max(t, 1e-3), a, h * (1 - creux * (i / nt) ** 6))[0]); U.append((j / na, i / nt))
    for i in range(nt):
        for j in range(na): k = (j + 1) % na; F.append([i * na + j, (i + 1) * na + j, (i + 1) * na + k, i * na + k])
    return np.array(V), F, np.array(U)
def racines(rnd, n, lim=ligne, bord=.97, mini=0.0):
    """des points bien répartis sur le cuir chevelu (spirale de Fibonacci), en directions (t, a)"""
    l, g = [], np.pi * (3 - np.sqrt(5))
    for i in range(int(n * 2.2)):
        t = np.arccos(1 - (i + .5) / (n * 2.2) * 1.75); a = (i * g) % (2 * np.pi); a = a if a < np.pi else a - 2 * np.pi; t *= 1 + rnd.uniform(-.03, .03); a += rnd.uniform(-.05, .05)
        if mini <= t < lim(a) * bord: l.append((t, a))
    return l
def couler(c, t, a, champ, L, n=9, h=lambda u: .014, sortie=None, chute=.5, marge=.014, vent=None):
    """une mèche suit le champ sur le crâne ; passé la limite, elle tombe en contournant le cou et les épaules"""
    d = c.d(t, a); p, nn = c.peau.rayon(c.o, d); P = [p + d * -.004]; H = [d]; v = None; libre = False; pas = L / (n - 1)
    for i in range(1, n):
        u = i / (n - 1)
        if not libre:
            f = champ(d, u); f = f - (f @ d) * d
            if np.linalg.norm(f) < 1e-6: f = np.array([1e-3, 0, 0])
            nd = u_(d + u_(f) * pas / c.R); tt, aa = c.ta(nd); lim = ligne(aa) + .06
            if tt > lim and sortie is not False and nd[1] < d[1]: libre = True; v = u_(P[-1] - P[-2]) if len(P) > 1 else u_(f)
            else: d = nd; q, nn = c.peau.rayon(c.o, d); P.append(q + d * h(u)); H.append(d); continue
        cible = np.array([0, -1.0, 0]) if vent is None else u_(np.array([0, -1.0, 0]) + vent(P[-1]))
        v = u_(v * (1 - chute) + cible * chute); q = P[-1] + v * pas; s_, ns, dist = c.corps.pres(q); sens = q - s_
        if dist < marge or (sens @ ns) < 0: q = s_ + ns * marge; v = u_(q - P[-1])
        P.append(q); H.append(u_(ns + HAUT * .1))
    return np.array(P), np.array(H).mean(0) if not libre else np.array(H)
def _haut(H, n):
    H = np.asarray(H); 
    if H.ndim == 1: return H
    x = np.linspace(0, len(H) - 1, n); i = np.minimum(len(H) - 2, x.astype(int)); t = (x - i)[:, None]; return H[i] * (1 - t) + H[i + 1] * t
def peigner(c, rnd, roots, champ, L, larg, ep, h, ordre, n=11, npts=8, **k):
    l = []
    for t, a in sorted(roots, key=ordre):
        LL = L(t, a) * rnd.uniform(.82, 1.18); w = larg(t, a) * rnd.uniform(.8, 1.2); g = rnd.uniform(.8, 1.3)
        P, H = couler(c, t, a, champ, LL, n=npts, h=lambda u: h(t, a, u) * g, **k); l.append(meche(P, w, ep * rnd.uniform(.85, 1.15), _haut(H, n), n=n, vrille=rnd.uniform(-.5, .5)))
    return l
# ---------- les coiffures
RAIE = R(13)
def _bouquet(c, base, d0, bas, L, rnd, n=12, larg=.020, ep=.010, onde=.012, evase=.030, marge=.018, pts=9, chute=.35):
    """une queue de cheveux : des mèches serrées au lien, qui tombent ensemble"""
    l = []
    for k in range(n):
        a = 2 * np.pi * k / n; e = np.array([np.cos(a), 0, np.sin(a)]); r = .008 + .007 * (k % 2); P = [base + e * r * .6 - u_(d0) * .010]; v = u_(d0 + e * .25); LL = L * rnd.uniform(.82, 1.1); ph = rnd.uniform(0, .8)
        for i in range(1, pts):
            u = i / (pts - 1); v = u_(v * (1 - chute) + np.array([0, -1.0, bas]) * chute); q = P[-1] + v * LL / (pts - 1) + e * evase * np.sin(np.pi * min(1, u * 1.1)) / (pts - 1) * 2.2 + np.array([onde * np.sin(u * 7 + ph) / 3, 0, 0]); sp, ns, dist = c.corps.pres(q)
            if (q - sp) @ ns < marge: q = sp + ns * marge
            P.append(q)
        l.append(meche(P, larg * rnd.uniform(.85, 1.2), ep, e + np.array([0, .2, -.6]), n=12, vrille=rnd.uniform(-.7, .7), racine=.45))
    return l
def noeud(p, d, coul=None, r=.020, rub=.012):
    """un lien, et son petit nœud"""
    d = u_(d); x = u_(np.cross(d, [0, 1.0, .2])); y = np.cross(x, d); from_ = [p + r * (np.cos(t) * x + np.sin(t) * y) for t in np.linspace(0, 2 * np.pi, 17)]; return from_
def court(c, rnd):
    def champ(d, u):
        t, a = c.ta(d); s = np.sign(d[0]) or 1
        if t > R(72) and d[2] > -.55: return np.array([s * .05, -.55, -1.0])          # tempes : couchées vers l'arrière
        if d[2] < -.30 and t > R(58): return np.array([-d[0] * .25, -1.0, -.1])        # nuque : vers le bas
        return u_(c.d(R(66), np.pi) - d) + np.array([.42, 0, 0]) * max(0, d[2] + .2)   # dessus : vers l'arrière, un peu de côté
    r = racines(rnd, 120, bord=.985)
    def h(t, a, u): dv = max(0, np.cos(a)) ** 1.5 * np.clip((t - R(20)) / R(38), 0, 1); return .010 + .012 * (t < R(60)) + .030 * dv * np.sin(np.pi * min(1, u * .95 + .05)) + .007 * u
    L = lambda t, a: np.interp(np.degrees(t), [0, 50, 72, 90, 131], [.17, .185, .115, .085, .085]); W = lambda t, a: np.interp(np.degrees(t), [0, 60, 90, 131], [.034, .032, .023, .024])
    return joindre([calotte(c, .008)] + peigner(c, rnd, r, champ, L, W, .015, h, lambda q: -q[0] + 2.2 * max(0, np.cos(q[1])) * (q[0] < R(66)) * q[0], sortie=False))
def longs(c, rnd):
    def champ(d, u): s = 1 if d[0] > np.sin(RAIE) * .7 else -1; k = 1.0 if d[2] > -.15 else .30; return np.array([s * (1.5 - .75 * abs(d[0])) * k, -.62 if k == 1 else -1.0, -.95 if d[2] > .1 else -.30])
    r = [q for q in racines(rnd, 118, bord=.97) if not (abs(q[1]) < R(48) and q[0] > R(50))]
    def h(t, a, u): return .012 + .018 * np.sin(np.pi * min(1, u * 1.7)) + .014 * (1 - t / R(131))
    L = lambda t, a: .33 + .16 * (1 - t / R(131)) + .05 * (np.cos(a) < 0)
    return joindre([calotte(c, .009)] + peigner(c, rnd, r, champ, L, lambda t, a: .031, .013, h, lambda q: -q[0], n=14, npts=12, chute=.40, marge=.018))
def _tires(c, rnd, vers_, n=170, larg=.026, haut=.009, fin=.97, garde=None):
    """tous les cheveux tirés vers un point (ou deux), à plat sur le crâne"""
    l = [calotte(c, .008)]
    for t, a in sorted(racines(rnd, n, bord=.985), key=lambda q: -q[0]):
        k = vers_(t, a); d0, d1 = c.d(t, a), c.d(*k); ang = np.arccos(np.clip(d0 @ d1, -1, 1))
        if ang < .10: continue
        P, H = [], []
        for u in np.linspace(0, 1, 9):
            v = u * fin; d = u_((np.sin((1 - v) * ang) * d0 + np.sin(v * ang) * d1) / np.sin(ang)); q, nn = c.peau.rayon(c.o, d); P.append(q + d * (haut * (.4 + .9 * np.sin(np.pi * min(1, u + .12))) + .006 * u)); H.append(d)
        l.append(meche(P, larg * rnd.uniform(.85, 1.15) * (.8 + .3 * min(1, ang)), .010, _haut(np.array(H), 11), n=11, pointe=.45, racine=.10, ventre=.55, vrille=rnd.uniform(-.25, .25)))
    return l
def queue(c, rnd):
    k = (R(112), np.pi); p = c.p(*k, .020)[0]; l = _tires(c, rnd, lambda t, a: k); l += _bouquet(c, p, np.array([0, -.35, -1.0]), -.05, .30, rnd, n=14)
    for s in (1, -1): # deux mèches folles devant les oreilles
        P, H = couler(c, R(70), s * R(52), lambda d, u: np.array([s * .5, -1, .1]), .20, n=8, h=lambda u: .010 + .012 * u, chute=.6, marge=.012); l.append(meche(P, .013, .007, _haut(H, 11), n=11, vrille=s * .8))
    return joindre(l)
def tresse(c, P, larg, n=60, tours=7, ep=.75):
    """une vraie tresse à trois brins autour d'un chemin"""
    C = lisser_chemin(P, n); T = np.gradient(C, axis=0); T /= np.linalg.norm(T, axis=1)[:, None]; l = []; ref = np.array([0, 0, 1.0]); X = np.cross(T, ref); X /= np.linalg.norm(X, axis=1)[:, None]; Y = np.cross(X, T); u = np.linspace(0, 1, n); g = larg * (1 - .42 * u)
    for k in range(3):
        f = 2 * np.pi * (u * tours + k / 3); l.append(meche(C + X * (np.sin(f) * g * .62)[:, None] + Y * (np.sin(2 * f) * g * .34 * ep)[:, None], larg * .55, larg * .42, Y, n=n, m=7, pointe=.55, racine=.9, ventre=.05, plat=.9))
    return l, C, T
def tresses(c, rnd):
    raie = 0; l = _tires(c, rnd, lambda t, a: (R(113), R(122) if c.d(t, a)[0] >= 0 else -R(122)), n=104)
    for s in (1, -1):
        p = c.p(R(113), s * R(122), .014)[0]; P = [p, p + [s * .020, -.040, .010], p + [s * .030, -.10, .055], p + [s * .020, -.17, .100], p + [s * .004, -.25, .118], p + [-s * .006, -.33, .118]]; Q = []
        for q in P:
            sp, ns, d = c.corps.pres(q); Q.append(sp + ns * .026 if (q - sp) @ ns < .026 else q)
        t, C, T = tresse(c, Q, .021); l += t; b = Q[-1]
        for k in range(6): a = 2 * np.pi * k / 6; e = np.array([np.cos(a), 0, np.sin(a)]); l.append(meche([b + [0, .012, 0], b + e * .009 - [0, .018, 0], b + e * .007 - [0, .050 + .006 * (k % 2), 0]], .009, .006, e, n=6, m=5))
    return joindre(l)
def crete(c, rnd):
    l = []; n = 26
    for k in range(n):
        s = k / (n - 1); t = R(60) - R(60 + 118) * s; d = np.array([0, np.cos(t), np.sin(t)]); q, nn = c.peau.rayon(c.o, d); H = .115 + .055 * np.sin(np.pi * min(1, s * 1.25)) - .055 * max(0, s - .7) / .3
        for x, f in ((-.020, .78), (.020, .78), (0, 1.0)):
            p, _ = c.peau.rayon(c.o, u_(d + np.array([x * 4.2, 0, 0]))); arr = np.array([0, .30, -.95]) if s < .55 else np.array([0, -.35, -.9]); hh = H * f * rnd.uniform(.88, 1.12); l.append(meche([p - d * .006, p + d * hh * .42 + [x * .15, 0, 0], p + d * hh * .82 + arr * hh * .16, p + d * hh * 1.05 + arr * hh * .48], .021, .013, [0, 0, 1.0] if s < .3 else [0, 1.0, .2], n=9, vrille=rnd.uniform(-.3, .3), racine=.8, ventre=.3))
    return joindre(l)
def chignon(c, rnd):
    k = (R(48), np.pi); p, nn = c.p(*k, .058); l = _tires(c, rnd, lambda t, a: k); d = u_(c.d(*k)); x = np.array([1.0, 0, 0]); y = np.cross(d, x)
    from outils3d import tour
    g = tour([(.001, -.044), (.030, -.036), (.046, -.012), (.046, .014), (.030, .036), (.001, .042)], 16, d, p); l.append((g.V, g.F, g.UV))
    for i in range(16): # l'enroulement
        a = 2 * np.pi * i / 16; P = []; H = []
        for u in np.linspace(0, 1, 9): b = a + u * 2.3; el = -1.0 + 2.25 * u; q = p + .056 * (np.cos(el) * (np.cos(b) * x + np.sin(b) * y) + np.sin(el) * d * .86); P.append(q); H.append(q - p)
        l.append(meche(P, .024, .012, _haut(np.array(H), 11), n=11, racine=.6, pointe=.3))
    for s, L in ((1, .22), (-1, .17)):
        P, H = couler(c, R(66), s * R(48), lambda d_, u: np.array([s * .55, -1, .15]), L, n=8, h=lambda u: .010 + .014 * u, chute=.6, marge=.012); l.append(meche(P, .012, .007, _haut(H, 11), n=11, vrille=s))
    return joindre(l)
def rase(c, rnd): return None
def dreads(c, rnd):
    import meches2 # (la calotte seule ; les cordes sont tressées par le site autour de leurs chemins)
    V, F, U = calotte(c, .008); L = [(V, F, U)]
    for t, a in racines(rnd, 88, bord=.95):
        s = np.sign(np.sin(a)) or 1
        if t > R(48) and abs(a) < R(42): continue
        def champ(d, u): k = 1 if d[2] > -.15 else .06; return np.array([(1 if d[0] >= 0 else -1) * .8 * k, -.75 if k == 1 else -1.0, -.9 if d[2] > -.1 else -.3])
        P, H = couler(c, t, a, champ, .27 + .12 * (1 - t / R(131)) + rnd.uniform(-.03, .03), n=10, h=lambda u: .016 + .012 * np.sin(np.pi * min(1, 1.5 * u)), chute=.42, marge=.020); C = lisser_chemin(P, 20); r = (.0112 + .0016 * np.sin(np.arange(20) * 1.9 + rnd.uniform(0, 6))) * np.interp(np.linspace(0, 1, 20), [0, .1, .85, 1], [.8, 1, .95, .55]); HH = np.broadcast_to(_haut(np.asarray(H), 20), C.shape); meches2.CARNET.append((np.asarray(C).copy(), HH.copy(), r, r))
    return joindre(L)
def boucles(c, rnd):
    l = [calotte(c, .012)]
    for t, a in racines(rnd, 178, bord=.97):
        s = np.sign(np.sin(a)) or 1; dv = np.cos(a)
        def champ(d, u): return np.array([(1 if d[0] >= 0 else -1) * .9, -.85, -.45 if d[2] > .1 else -.1]) if d[2] > -.22 else np.array([d[0] * .35 + .25 * np.sin(a * 7 + t * 9), -1.0, -.18])
        LL = (.13 if dv > .5 and t > R(40) else .19) + .06 * (dv < 0); P, H = couler(c, t, a, champ, LL * rnd.uniform(.85, 1.15), n=8, h=lambda u: .026 + .030 * np.sin(np.pi * min(1, u * 1.2)), chute=.45, marge=.024); n = 22; C = lisser_chemin(P, n); T = np.gradient(C, axis=0); T /= np.maximum(1e-9, np.linalg.norm(T, axis=1))[:, None]; HH = _haut(np.asarray(H), n); HH = np.broadcast_to(HH, C.shape); N = HH - (HH * T).sum(1)[:, None] * T; N /= np.maximum(1e-9, np.linalg.norm(N, axis=1))[:, None]; B = np.cross(T, N); u = np.linspace(0, 1, n); f = 2 * np.pi * (rnd.uniform(0, 1) + u * LL / .058) * s; r = .0125 * np.interp(u, [0, .2, .85, 1], [.2, 1, 1, .6]); Q = C + N * (np.cos(f) * r)[:, None] + B * (np.sin(f) * r)[:, None]; l.append(meche(Q, .0150, .0075, Q - C, n=n, m=6, pointe=.4, racine=.6, ventre=.12, plat=.6))
    return joindre(l)
STYLES = {"court": court, "longs": longs, "queue": queue, "tresses": tresses, "crete": crete, "chignon": chignon, "rase": rase, "dreads": dreads, "boucles": boucles}
def coiffer(c, nom, graine=3): return STYLES[nom](c, np.random.default_rng(graine))
# ---------- les barbes : tout part de la bouche
class Machoire:
    def __init__(s, c, X, corps):
        I = np.unique(np.concatenate(corps.groupe("helper-upper-teeth") + corps.groupe("helper-lower-teeth"))); s.m = X[I].mean(0); s.c = c; s.o = np.array([0, s.m[1] + .01, c.o[2] - .02])
    def d(s, e, a): return np.array([np.cos(e) * np.sin(a), np.sin(e), np.cos(e) * np.cos(a)])
    def p(s, e, a, h=0.0): d = s.d(e, a); q, n = s.c.peau.rayon(s.o, d); return q + d * h, n
    def haut(s, a): return np.interp(abs(np.degrees(a)), [0, 16, 26, 40, 60, 80, 100], [R(-21), R(-20), R(-9), R(1), R(12), R(26), R(34)])   # la limite du haut : sous la lèvre, puis la joue
    def bas(s, a): return np.interp(abs(np.degrees(a)), [0, 30, 60, 85, 100], [R(-70), R(-66), R(-46), R(-22), R(-6)])
def _poils(m, rnd, na, ne, long, larg, ep, borne=100, garde=None, centre=.35, sous=0.0, h=.006, chute=(0, -1.0, .12), pts=8, lisse_=.35, amin=0):
    l = []
    for i in range(ne):
        f = i / max(1, ne - 1)
        for j in range(na):
            a = R(borne) * (2 * (j + .5 * (i % 2)) / (na - .5) - 1) + rnd.uniform(-.03, .03)
            if abs(a) < R(amin): continue
            e = m.bas(a) + (m.haut(a) - m.bas(a)) * (f * .98 + .01)
            if garde and not garde(a, e): continue
            p, n = m.p(e, a); LL = long(a, f) * rnd.uniform(.85, 1.15); P = [p - n * .003]; v = u_(np.array([-np.sin(a) * .55, -1.0, .10]) + n * .45); H = [n]
            for k in range(1, pts):
                u = k / (pts - 1); v = u_(v * (1 - lisse_) + (np.array(chute) + [-P[-1][0] * centre * 6, 0, 0]) * lisse_); q = P[-1] + v * LL / (pts - 1); sp, ns, _ = m.c.corps.pres(q); hh = h + (.012 * f + .004) * np.sin(np.pi * min(1, u + .1))
                if (q - sp) @ ns < hh: q = sp + ns * hh
                P.append(q); H.append(u_(ns + np.array([0, 0, .6])))
            l.append(meche(P, larg * rnd.uniform(.85, 1.2), ep, _haut(np.array(H), 10), n=10, m=7, vrille=rnd.uniform(-.35, .35), racine=.6))
    return l
def _fond(m, borne=98, h=.006, na=30, ne=7, amin=0):
    V, F, U = [], [], []
    for i in range(ne + 1):
        for j in range(na + 1):
            a = R(borne) * (2 * j / na - 1); f = i / ne; e = m.bas(a) + (m.haut(a) - m.bas(a)) * f; b = min(1, 6 * min(f, 1 - f) + .0, 6 * min(j / na, 1 - j / na)); V.append(m.p(e, a, -.004 + (h + .004) * b)[0]); U.append((j / na, f))
    for i in range(ne):
        for j in range(na): k = i * (na + 1) + j; F.append([k, k + 1, k + na + 2, k + na + 1])
    return np.array(V), F, np.array(U)
def _moustache(m, rnd, guidon=False, larg=.011):
    l = []; y0 = m.m[1] + .034
    for s in (1, -1):
        for k in range(7 if guidon else 6):
            u0 = k / 6; x0 = .006 + .030 * u0; pts = []
            fin = (.092, .030) if guidon else (.060, -.030); n = 7
            for u in np.linspace(0, 1, n):
                x = x0 + (fin[0] - .006 * k * .5 - x0) * u; y = y0 - .004 * k * .6 - (.026 * np.sin(np.pi * min(1, u * .9)) if guidon else .012 * u) + (fin[1] + .012) * u ** (2.6 if guidon else 1.4) * (1 if guidon else .9); q, nn = m.c.peau.rayon([x * s, y, m.o[2]], [0, 0, 1.0]) if x < .062 else (pts[-1] + np.array([s * .012, y - pts[-1][1], -.004]), np.array([0, 0, 1.0])); q = q + np.array([0, 0, 1.0]) * (.006 + .009 * np.sin(np.pi * min(1, u + .15)) - .0008 * k); q[1] = y; pts.append(q)
            l.append(meche(pts, larg * (1.1 - .3 * u0), .008, [0, .25, 1.0], n=11, m=7, pointe=.1, racine=.55, vrille=0))
    return l
def barbe(c, m, nom, graine=5):
    rnd = np.random.default_rng(graine)
    if nom == "moustache": return joindre(_moustache(m, rnd, True))
    if nom == "bouc": return joindre(_poils(m, rnd, 9, 5, lambda a, f: .085 + .035 * (1 - abs(a) / R(34)), .016, .010, borne=34, centre=.5) + _moustache(m, rnd))
    if nom == "collier": return joindre([_fond(m)] + _poils(m, rnd, 27, 4, lambda a, f: .034 + .012 * (abs(a) < R(40)), .015, .008, centre=.12, h=.004))
    if nom == "longue": return joindre([_fond(m)] + _poils(m, rnd, 21, 7, lambda a, f: .10 + .19 * np.cos(np.clip(a * 1.05, -np.pi / 2, np.pi / 2)) ** 1.3 + .02 * f, .021, .012, centre=.34, h=.008) + _moustache(m, rnd, larg=.014))
    if nom == "tressee":
        l = [_fond(m)] + _poils(m, rnd, 21, 6, lambda a, f: .055 + .075 * np.cos(np.clip(a * 1.05, -np.pi / 2, np.pi / 2)) ** 1.3, .019, .011, centre=.75, h=.007) + _moustache(m, rnd, larg=.014); b = m.p(R(-52), 0, .020)[0] + np.array([0, -.035, .012]); P = [b + [0, .02, -.01], b + [0, -.03, .008], b + [0, -.09, .006], b + [0, -.15, -.004]]; t, C, T = tresse(c, P, .024, n=44, tours=4.5); l += t; q = P[-1]
        for k in range(6): a = 2 * np.pi * k / 6; e = np.array([np.cos(a), 0, np.sin(a)]); l.append(meche([q + [0, .010, 0], q + e * .009 - [0, .016, 0], q + e * .006 - [0, .042 + .006 * (k % 2), 0]], .009, .006, e, n=6, m=5))
        return joindre(l)
    return None
