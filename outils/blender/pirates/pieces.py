# TOUTES LES PIÈCES DU PIRATE, posées sur le corps de référence. Chaque pièce = des morceaux (matière, teinte, maillage, accroche)
#   accroche : « corps » (suit les os et la morphologie) · « tete » (os de la tête, suit la forme du crâne) · « visage » (suit aussi le nez,
#   la mâchoire, l'expression) · « os:nom » (dur, tenu par un os)
import numpy as np, bpy, corps, visage, cheveux, yeux, habits, finitions, chapeaux, armes, tetes, meches, outils3d as o3, accessoires as ac, mh
from outils3d import n_, Morceau, ruban, tube, tour, bouton, grille, lisser_chemin, trancher, lissage, bords
from meches2 import CARNET
R = np.radians; DR = __import__("os").path.join(__import__("os").path.dirname(__import__("os").path.abspath(__file__)), "drapes") + "/"
L = lambda a: [[int(i) for i in f if i >= 0] for f in a]
def charge(n): z = np.load(DR + n); return Morceau(z["V"], L(z["F"]))
class Bout(dict):
    def __init__(s, mat, teinte, m, accroche="corps", doublure=None, ep=.006, uv=None, lisse=True, poids=None, garde=1.0): super().__init__(mat=mat, teinte=teinte, m=m, accroche=accroche, doublure=doublure, ep=ep, uv=uv, poids=poids, garde=garde)
def cils(X, genre):
    """les cils un par un : du bord de la paupière vers la pointe, d'après les petites nappes de la base"""
    l, rnd = [], np.random.default_rng(4)
    for c in "lr":
        q, r, _ = yeux.centre(X, c)
        for k, (n, long_) in ((2, (58, .74 if genre == "homme" else 1.0)), (1, (34, .55 if genre == "homme" else .75))):
            I, V, F = corps.extraire(corps.groupe(f"helper-{c}-eyelashes-{k}"), X); d = np.linalg.norm(V - q, axis=1); vois = {}
            for f in F:
                for a, b in zip(f, f[1:] + f[:1]): vois.setdefault(a, set()).add(b); vois.setdefault(b, set()).add(a)
            col = 13 if k == 2 else 12; rang = [int(i) for i in np.argsort(d)[:col]]; cols = [[i] for i in sorted(rang, key=lambda i: V[i, 0])]; pris = set(rang)
            for _ in range(4):
                for ch in cols:
                    s_ = [j for j in vois[ch[-1]] if j not in pris]
                    if s_: j = max(s_, key=lambda j: (V[j] - V[ch[-1]]) @ (V[ch[-1]] - q)); ch.append(j); pris.add(j)
            G = np.array([V[ch + [ch[-1]] * (5 - len(ch))] for ch in cols])
            for u in np.linspace(.02, .98, n): x = u * (col - 1) + rnd.uniform(-.15, .15); x = min(max(0, x), col - 1.001); i = int(x); t = x - i; P = G[i] * (1 - t) + G[i + 1] * t; lg = long_ * rnd.uniform(.75, 1.1); P = np.array([P[0] + (p - P[0]) * lg for p in P]) + np.linspace(0, 1, 5)[:, None] * rnd.uniform(-.0012, .0012, 3); l.append((P, np.tile(o3.n_(P[0] - q), (5, 1)), np.zeros(5), np.zeros(5)))
    return l
DENTS_HAUT = [0, -.0118, -.0015] # (la bouche s'ouvre : on voit les dents du haut)
def dentition(X):
    """de vraies dents, une par une, le long de l'arcade, et leurs gencives ; à part, la canine en or"""
    haut, bas, or_ = Morceau(), Morceau(), None; G = []
    plus = lambda a, b: b if not len(a.V) else a.plus(b)
    for g, sg, dec, rang in (("helper-upper-teeth", 1, np.array(DENTS_HAUT), [(.0142, .0255), (.0116, .0230), (.0128, .0262), (.0118, .0205), (.0116, .0190), (.0150, .0175), (.0150, .0165)]), ("helper-lower-teeth", -1, np.zeros(3), [(.0092, .0205), (.0100, .0205), (.0116, .0235), (.0112, .0200), (.0114, .0185), (.0150, .0170), (.0150, .0160)])):
        V = X[np.unique(np.concatenate(corps.groupe(g)))] + dec; a = np.abs(np.arctan2(V[:, 0], V[:, 2] - .19)); r = np.hypot(V[:, 0], V[:, 2] - .19); an = np.linspace(0, np.radians(100), 14); rr = np.array([r[np.abs(a - x) < .16].max() for x in an]); yy = np.array([(V[np.abs(a - x) < .16][:, 1].min() if sg > 0 else V[np.abs(a - x) < .16][:, 1].max()) for x in an])
        for _ in range(2): rr[1:-1] = (rr[:-2] + 2 * rr[1:-1] + rr[2:]) / 4; yy[1:-1] = (yy[:-2] + 2 * yy[1:-1] + yy[2:]) / 4
        fin = np.linspace(0, np.radians(100), 200); C = np.stack([np.sin(fin) * np.interp(fin, an, rr), np.interp(fin, an, yy), .19 + np.cos(fin) * np.interp(fin, an, rr)], 1); ab = np.r_[0, np.cumsum(np.linalg.norm(np.diff(C, axis=0), axis=1))]; at = lambda s: np.array([np.interp(s, ab, C[:, k]) for k in range(3)])
        for cote in (1, -1):
            s0 = .0002
            for k, (w, h) in enumerate(rang):
                if s0 + w > ab[-1]: break
                m = s0 + w / 2; p, q = at(m), at(m + .002); t = n_((q - p) * [1, 0, 1]); o = np.array([t[2], 0, -t[0]]); o = o if o @ (p - [0, 0, .19]) > 0 else -o; gr = []; ca = k == 2; mol = k > 2
                for v in np.r_[np.linspace(0, 1, 9), 1.02]:
                    l = []
                    for u in np.linspace(-1, 1, 9):
                        lar = (.80 + .20 * np.sin(np.pi * min(1, v * 1.15) * .5)) * (1 - .10 * max(0, v - .75) / .25); coin = (abs(u) ** (1.4 if ca else 3.2)) * (.24 if ca else .10 if not mol else .16) * v ** 3; ep = .0078 * (1 - .62 * u ** 4 - .30 * u * u) * (1 - .55 * v ** 3) * (.75 + .5 * np.sin(np.pi * min(1, .15 + v * .8))); ep = ep - .0060 * (v > 1); l.append(p + t * (u * w * .494 * lar) + np.array([0, sg, 0]) * (h * (1 - min(1, v)) + coin * h) + o * (ep - .0052))
                    gr.append(l)
                gr = np.array(gr) * [cote, 1, 1]; md = grille(gr if (cote * sg) > 0 else gr[:, ::-1])
                if sg > 0: haut = plus(haut, md)
                else: bas = plus(bas, md)
                if sg > 0 and cote < 0 and k == 2: c0 = md.V.mean(0) - np.array([0, 0, .006]); or_ = Morceau(c0 + (md.V - c0) * 1.07 + [0, -.0004, .0006], [list(f) for f in md.F])
                s0 += w
        # la gencive : un bourrelet qui monte entre les dents
        S = np.linspace(0, ab[-1] * .97, 60); gg = []
        for y, e in ((.006, -.006), (.002, .0002), (.000, .0024), (-.0020, .0026), (-.0045, .0012)):
            l = []
            for cote in (-1, 1):
                q = [at(s) for s in (S[::-1] if cote < 0 else S[1:])]
                for s, p in zip(S[::-1] if cote < 0 else S[1:], q): t = n_((at(s + .002) - at(max(0, s - .001))) * [1, 0, 1]); o = np.array([t[2], 0, -t[0]]); o = o if o @ (p - [0, 0, .19]) > 0 else -o; k = min(len(rang) - 1, int(np.searchsorted(np.cumsum([x[0] for x in rang]), s))); h = rang[k][1]; c_0 = sum(x[0] for x in rang[:k]); f = min(1, abs((s - c_0) / rang[k][0] * 2 - 1)); l.append((p + np.array([0, sg, 0]) * (h * (.90 - .16 * f ** 2.5 * (y < .001)) + y) + o * e) * [cote, 1, 1])
            gg.append(l)
        g_ = grille(np.array(gg) if sg < 0 else np.array(gg)[:, ::-1]); G.append(g_)
    B = lambda te, m, a: (lambda b: (b.__setitem__("ancres", a), b)[1])(Bout("email", te, m, "visage")); return [B("dents", haut, "dents_h"), B("dents", bas, "dents_b"), B("#a4525a", G[0], "dents_h"), B("#a4525a", G[1], "dents_b")], [B("or", or_, "dents_h")]
def fabriquer():
    X, J, e = visage.corps_de(); A = habits.Atelier(X, J); C = cheveux.Crane(X, corps, yeux); Ma = cheveux.Machoire(C, X, corps); P = {}; z = np.load(DR + "hab.npz"); t = A.taille
    ch = Morceau(z["chV"], L(z["chF"])); pa = Morceau(z["paV"], L(z["paF"])); pl = charge("pantalon-large-drape.npz"); ma = charge("manteau-drape.npz"); ve = charge("veste-drape.npz"); gi = charge("gilet-drape.npz"); ca = charge("cape-drape.npz")
    # ---------- la peau
    w = {k: corps.poids_de(v) for k, v in dict(tete=["head", "neck_01"], main_l=["hand_l", "thumb_01_l", "thumb_02_l", "thumb_03_l", "index_01_l", "index_02_l", "index_03_l", "middle_01_l", "middle_02_l", "middle_03_l", "ring_01_l", "ring_02_l", "ring_03_l", "pinky_01_l", "pinky_02_l", "pinky_03_l"], av_l=["lowerarm_l"], av_r=["lowerarm_r"], ha_l=["upperarm_l"], ha_r=["upperarm_r"], pied_l=["foot_l", "ball_l"], pied_r=["foot_r", "ball_r"], mol_l=["calf_l"], mol_r=["calf_r"]).items()}; w["main_r"] = corps.poids_de([n.replace("_l", "_r") if n.endswith("_l") else n for n in ["hand_l", "thumb_01_l", "thumb_02_l", "thumb_03_l", "index_01_l", "index_02_l", "index_03_l", "middle_01_l", "middle_02_l", "middle_03_l", "ring_01_l", "ring_02_l", "ring_03_l", "pinky_01_l", "pinky_02_l", "pinky_03_l"]])
    B = corps.groupe("body"); c_ = lambda f: X[f].mean(0)
    def peau(g): I, V, F = corps.extraire(B, X, g); b = Bout("peau", "peau", Morceau(V, F), "peau"); b["base"] = I; return [b]
    P["peau-tete"] = peau(lambda f: w["tete"][f].mean() > .22 or (c_(f)[2] > .04 and abs(c_(f)[0]) < .12 and c_(f)[1] > 1.24))
    for c in "lr":
        P["peau-main-" + c] = peau(lambda f: w["main_" + c][f].mean() > .015 and w["ha_" + c][f].mean() < .1)
        P["peau-avantbras-" + c] = peau(lambda f: w["main_" + c][f].mean() <= .015 and w["av_" + c][f].mean() > .02 and A.u_bras(c_(f)[None], c)[0] > .05)
        P["peau-pied-" + c] = peau(lambda f: (w["pied_" + c][f].mean() + w["mol_" + c][f].mean()) > .10 and c_(f)[1] < .60)
    for n, g, te in (("dents", ("helper-upper-teeth", "helper-lower-teeth"), "dents"), ("langue", ("helper-tongue",), "langue")):
        fs = [f for q in g for f in corps.groupe(q)]; I, V, F = corps.extraire(fs, X)
        if n == "dents": P["dents"], P["dentor"] = dentition(X); continue
        V -= [0, .024, .014]; b = Bout("peau", te, Morceau(V, F), "visage"); b["base"] = I; P[n] = [b]
    # ---------- les yeux, les cils, les sourcils
    ye = []; cil = {"homme": Morceau(), "femme": Morceau()}
    for c, s in (("l", 1), ("r", -1)):
        q, r, _ = yeux.centre(X, c); W, FF, An = yeux.boule(q, r * .99, np.array([s * .02, -.01, 1.0]), 24, 18); az = np.tile(2 * np.pi * np.arange(24) / 24, 19); m = Morceau(W, FF, np.c_[An * np.cos(az), An * np.sin(az)]); b = Bout("oeil", "oeil", m, "visage"); b["centre"] = q; b["cote"] = c; ye.append(b)
        _, CV, CF = corps.extraire(corps.groupe(f"helper-{c}-eyelashes-2"), X)
        for g, k, ep in (("homme", .75, .0022), ("femme", 1.12, .0024)): V = q + (CV - q) * (1 + (k - 1) * np.clip((np.linalg.norm(CV - q, axis=1) / r - 1.02) / .35, 0, 1))[:, None]; nn = corps.normales(V, CF); m = Morceau(np.concatenate([V + nn * ep / 2, V - nn * ep / 2]), CF + [[i + len(V) for i in f[::-1]] for f in CF]); cil[g].V = np.concatenate([cil[g].V, m.V]); k0 = len(cil[g].V) - len(m.V); cil[g].F += [[i + k0 for i in f] for f in m.F]
    P["yeux"] = ye
    for g in cil: P["cils-" + g] = [Bout("mat", "noir", cil[g], "visage")]; P["cils-" + g][0]["guides"] = cils(X, g)
    for g in ("fins", "epais", "broussailleux"):
        CARNET.clear(); l = [tetes.sourcil(C.peau, *yeux.centre(X, c)[:2], s, g) for c, s in (("l", 1), ("r", -1))]; V, F, U = meches.joindre(l); P["sourcils-" + g] = [Bout("cheveux", "cheveux", Morceau(V, F, U), "visage")]; P["sourcils-" + g][0]["guides"] = list(CARNET)
    # ---------- les cheveux et les barbes
    for n in ("court", "longs", "queue", "tresses", "crete", "chignon", "dreads", "boucles"): CARNET.clear(); V, F, U = cheveux.coiffer(C, n); P["cheveux-" + n] = [Bout("cheveux", "cheveux", Morceau(V, F, U), "tete", poids="cheveux" if n in ("longs", "queue", "tresses", "dreads", "boucles") else None)]; P["cheveux-" + n][0]["guides"] = list(CARNET)
    pq = C.p(R(112), np.pi, .020)[0]; li = tube([pq + .0165 * np.array([np.cos(a), 0, np.sin(a)]) - [0, .006, .010] for a in np.linspace(0, 2 * np.pi, 21)], .0052, 7, bouts=False); nd = Morceau()
    for s in (1, -1):
        for k, (dx, dy) in enumerate(((.040, .016), (.024, -.070))): b0 = pq + np.array([0, -.006, -.030]); cc = lisser_chemin([b0, b0 + [s * dx * .6, dy * .7 + .006, -.012], b0 + [s * dx, dy, -.004]] + ([b0 + [s * dx * .5, dy * .1 - .004, .002], b0] if k == 0 else []), 14); m = ruban(cc, [0, .2, -1.0], .016, .002); nd = m if not len(nd.V) else nd.plus(m)
    P["cheveux-queue"].append(Bout("laine", "#7a1f2b", li.plus(nd), "tete"))
    li = Morceau()
    for s in (1, -1):
        q = np.array([s * .0, 0, 0]); I = np.argsort(P["cheveux-tresses"][0]["m"].V[:, 1] + 9 * (np.sign(P["cheveux-tresses"][0]["m"].V[:, 0]) != s))[:200]; b0 = P["cheveux-tresses"][0]["m"].V[I].mean(0) + [0, .034, 0]; m = tour([(.009, -.006), (.0125, -.004), (.0125, .004), (.009, .006)], 14, centre=b0); li = m if s == 1 else li.plus(m)
    P["cheveux-tresses"].append(Bout("laine", "#7a1f2b", li, "tete", poids="cheveux"))
    b0 = C.p(R(48), np.pi, .058)[0]; d = C.d(R(48), np.pi); P["cheveux-chignon"].append(Bout("bois", "#7b4f2f", tube([b0 + np.array([-.098, .040, 0]) - d * .010, b0 + np.array([.098, -.028, 0]) - d * .010], [.0050, .0042, .0030], 8, n=8), "tete"))
    for n in ("bouc", "collier", "longue", "tressee", "moustache"): CARNET.clear(); V, F, U = cheveux.barbe(C, Ma, n); P["barbe-" + n] = [Bout("cheveux", "cheveux", Morceau(V, F, U), "visage", poids="barbe" if n in ("longue", "tressee") else None)]; P["barbe-" + n][0]["guides"] = list(CARNET)
    I = P["barbe-tressee"][0]["m"].V; b0 = I[np.argsort(I[:, 1])[:160]].mean(0) + [0, .030, 0]; P["barbe-tressee"].append(Bout("metal", "laiton", tour([(.010, -.008), (.0145, -.006), (.0150, 0), (.0145, .006), (.010, .008)], 16, centre=b0), "visage", poids="barbe"))
    # ---------- les chapeaux
    T = chapeaux.tous(C, (np.concatenate([A.CV, ma.V]), A.CF + [[i + len(A.CV) for i in f] for f in ma.F])); F_ = lambda q: dict(coiffe=("feutre", "chapeau"), feutre=("feutre", "chapeau"), bord=("feutre", "chapeau"), tissu=("lin", "chapeau"), bande=("lin", "chapeauFonce"), pans=("lin", "chapeau"), tricot=("tricot", "chapeau"), revers=("tricot", "chapeauFonce"), laine=("laine", "chapeau"), fourrure=("fourrure", "#f4f1ea"), drap=("laine", "chapeau"), pelerine=("laine", "chapeau"), galon=("galon", "or"), lisere=("galon", "or"), ourlet=("galon", "or"), tour=("laine", "ruban"), cocarde=("laine", "cocarde"), bouton=("metal", "laiton"), boucle=("metal", "laiton"), agrafe=("metal", "laiton"))[q]
    for n, tt in T.items():
        l = []
        for q, m in tt.items():
            if q[0] == "_": continue
            mat, te = F_(q); fin = q in ("bord", "drap", "pelerine", "pans"); l.append(Bout(mat, te, m, "corps" if q in ("pelerine", "agrafe", "ourlet") else "tete", doublure="chapeauFonce" if q in ("drap", "pelerine") else te if fin else None, ep=.007 if fin else 0))
        P["chapeau-" + n] = l; P["chapeau-" + n][0]["coupe"] = tt["_c"]
    for n in ("tricorne", "largebord"): tt = T[n]; m, r = ac.plume(tt["_p"] + tt["_n"] * .012, tt["_up"] * .75 - tt["_fw"] * .8 + tt["_n"] * .22, -tt["_fw"] * .7 - tt["_up"] * .75 + tt["_n"] * .3, .40); P["plume-" + n] = [Bout("plume", "plume", m, "tete"), Bout("mat", "plumeFonce", r, "tete")]
    # ---------- la chemise et la marinière
    ub = lambda q: A.u_bras(q[None], "l" if q[0] > 0 else "r")[0]; yv, pe = 1.33, .42; k = np.array([1, -pe, 0]) / np.hypot(1, pe)
    chv = trancher(ch, [((0, yv, 0), k), ((0, yv, 0), k * [-1, 1, 1])], lambda q: not (q[1] > yv and abs(q[0]) < (q[1] - yv) * pe and q[2] > .03))
    def manches(m, longues):
        l = []; pls = [];
        for c in "lr": a, b = getattr(A, "avant" + c); d = n_(b - a); pls.append((a + (b - a) * (1.0 if longues else .20), d))
        return trancher(m, pls, lambda q: abs(q[0]) < .28 or ub(q) < (1.0 if longues else .20))
    def anneau_bras(c, uu, dr, n=40, sur=ch):
        a, b = getattr(A, "avant" + c); d = b - a; Lg = np.linalg.norm(d); d = d / Lg; x = n_(np.cross(d, [0, 0, 1.0])); y = np.cross(d, x); an = np.linspace(0, 2 * np.pi, n, endpoint=False); D = np.outer(np.cos(an), x) + np.outer(np.sin(an), y); S = o3.Surface(sur.V, sur.F); o = a + d * Lg * uu; r = np.array([(lambda h: (h[0] - o) @ e if h else np.nan)(S.rayon(o + e * .20, -e)) for e in D]); r = np.where(np.isnan(r), np.nanmedian(r), r)
        for _ in range(6): r = (np.roll(r, 1) + 2 * r + np.roll(r, -1)) / 4
        return o, d, D, r, an
    man_l, man_r = [], []
    for c in "lr":
        o, d, D, r, an = anneau_bras(c, .97, 0, 48); rg = []
        for s, dr in ((-.034, .003), (-.030, .009), (-.012, .010), (-.006, .0055), (0, .0055), (.012, .013), (.030, .021), (.046, .024)): rg.append(o + d * s + D * (np.minimum(r, .046) + dr + (.0055 * np.cos(an * 12) if s > .005 else 0) * min(1, (s + .001) / .03))[:, None])
        man_l.append((c, grille(rg, ferme_v=True))); o, d, D, r, an = anneau_bras(c, .19, 0, 40); rg = []
        for s, dr in ((.004, -.012), (.012, -.004), (.014, .006), (.006, .014), (-.010, .016), (-.020, .013), (-.024, .017), (-.040, .018), (-.052, .014), (-.056, .004), (-.050, -.008)): rg.append(o + d * s + D * (r + dr + .0018 * np.sin(an * 5 + s * 160))[:, None])
        man_r.append((c, grille(rg, ferme_v=True)))
    # le col mou et le laçage
    nk = o3.Surface(chv.V, chv.F); an = np.linspace(R(26), R(334), 46); base = []
    for a in an: d = np.array([np.sin(a), 0, np.cos(a)]); y = 1.500 - .040 * max(0, np.cos(a)) ** 2; h = [nk.rayon(np.array([0, y - dy, .03]) + d * .22, -d) for dy in (0, .012)]; r = max([(q[0] - [0, y, .03]) @ d for q in h if q] or [.085]); base.append(np.array([0, y, .03]) + d * min(r, .125))
    base = np.array(base)
    for _ in range(6): base[1:-1] = (base[:-2] + 2 * base[1:-1] + base[2:]) / 4
    D = n_((base - [0, 0, .03]) * [1, 0, 1]); bt = np.abs(np.linspace(-1, 1, 46)) ** 6; rg = [base + D * (o + .012 * bt * (o > .02))[:, None] + np.c_[0 * bt, y - .030 * bt * (o > .02), .016 * bt * (o > .015)] for y, o in ((-.008, .001), (.008, .004), (.016, .010), (.014, .020), (.000, .032), (-.018, .042))]; colc = grille(rg)
    lac = Morceau(); 
    for i in range(4):
        y = 1.350 + .026 * i; x = (y - yv) * pe + .010
        for s in (1, -1): a, b = np.array([s * x, y, .3]), np.array([-s * (x + .0105), y + .024, .3]); pts = []; [pts.append((lambda h: h[0] + h[1] * .0045 if h else None)(nk.rayon(a + (b - a) * u, [0, 0, -1.0]) or o3.Surface(A.CV, A.CF).rayon(a + (b - a) * u, [0, 0, -1.0]))) for u in np.linspace(0, 1, 7)]; q = np.array(pts); q[1:-1, 2] = np.maximum(q[1:-1, 2], np.linspace(q[0, 2], q[-1, 2], 7)[1:-1] - .001); m = tube(q, .0026, 5, n=12); lac = m if not len(lac.V) else lac.plus(m)
    for s in (1, -1): b0 = np.array([s * .012, 1.352, nk.rayon([s * .012, 1.345, .5], [0, 0, -1.0])[0][2] + .005]); m = tube([b0, b0 + [s * .010, -.030, .006], b0 + [s * .016, -.075, .004]], .0026, 5, n=10); lac.plus(m)
    P["haut-chemise"] = [Bout("lin", "chemise", manches(chv, True), garde=.30), Bout("lin", "chemise", colc, doublure="chemise", ep=.003), Bout("cuir", "#6b4529", lac)]; P["haut-chemise-r"] = [Bout("lin", "chemise", manches(chv, False), garde=.30), P["haut-chemise"][1], P["haut-chemise"][2]]
    # la marinière : on referme l'échancrure de la chemise, on coupe une encolure ronde, bien nette, et on y coud une bande de tricot
    def fermer(m):
        l = next(l for l in o3.bords(m.F) if m.V[l][:, 1].mean() > 1.40 and np.abs(m.V[l][:, 0]).max() < .25); n = len(l) - 1; Q = m.V[l[:-1]]; i0 = int(np.argmin(np.abs(Q[:, 0]) + 1e3 * (Q[:, 2] < 0) + 10 * np.abs(Q[:, 1] - 1.4))); ch_ = [l[(i0 + k) % n] for k in range(-14, 15)]
        if m.V[ch_[0]][0] > 0: ch_ = ch_[::-1]
        G_, B_, D_ = ch_[:11], ch_[10:19], ch_[18:][::-1]; u = np.linspace(0, 1, 9)[:, None]; v = np.linspace(0, 1, 11)[:, None]; g, d, b = m.V[G_], m.V[D_], m.V[B_]; h = g[0] * (1 - u) + d[0] * u + np.sin(np.pi * u) * [0, -.003, .006]; idx = np.zeros((11, 9), int); N = [];
        for i in range(11):
            for j in range(9):
                if j == 0: idx[i, j] = G_[i]; continue
                if j == 8: idx[i, j] = D_[i]; continue
                if i == 10: idx[i, j] = B_[j]; continue
                p, q = v[i], u[j]; N.append((1 - p) * h[j] + p * b[j] + (1 - q) * g[i] + q * d[i] - ((1 - p) * (1 - q) * g[0] + (1 - p) * q * d[0] + p * (1 - q) * g[10] + p * q * d[10])); idx[i, j] = len(m.V) + len(N) - 1
        V = np.concatenate([m.V, N]); F = [[int(idx[i, j]), int(idx[i + 1, j]), int(idx[i + 1, j + 1]), int(idx[i, j + 1])] for i in range(10) for j in range(8)]; f = F[4]; s = 1 if np.cross(V[f[1]] - V[f[0]], V[f[3]] - V[f[0]])[2] > 0 else -1
        r = Morceau(V, m.F + (F if s > 0 else [x[::-1] for x in F])); w = np.zeros(len(V)); w[len(m.V):] = 1; w[ch_] = .8; return o3.lissage(r, w, 8)
    pk = .622; hk = 1.5413; mar = trancher(fermer(ch), [((0, hk - pk * .150, .150), n_(np.array([0, 1, pk])))], lambda q: q[1] + pk * q[2] < hk or abs(q[0]) > .25)
    bs = mar.V[next(l for l in o3.bords(mar.F) if mar.V[l][:, 1].mean() > 1.40 and np.abs(mar.V[l][:, 0]).max() < .25)]; lo = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(bs, axis=0), axis=1))]); x = np.linspace(0, lo[-1], 65); bs = np.stack([np.interp(x, lo, bs[:, c]) for c in range(3)], 1)[:-1]
    for _ in range(4): bs = (np.roll(bs, 1, 0) + 2 * bs + np.roll(bs, -1, 0)) / 4
    nm = o3.Surface(mar.V, mar.F); nr = np.array([(lambda q: q[1] if q[1] @ (p - [0, 1.32, .02]) > 0 else -q[1])(nm.pres(p)) for p in bs])
    for _ in range(6): nr = n_((np.roll(nr, 1, 0) + 2 * nr + np.roll(nr, -1, 0)) / 4)
    bs = bs + nr * .0012; bs, nr = np.concatenate([bs, bs[:1]]), np.concatenate([nr, nr[:1]]); enc = ruban(bs, nr, .021, .0052, ferme=True, bombe=.3)
    P["haut-mariniere"] = [Bout("rayures", "chemise", manches(mar, True), garde=.30), Bout("tricot", "rayure", enc)]; P["haut-mariniere-r"] = [Bout("rayures", "chemise", manches(mar, False), garde=.30), P["haut-mariniere"][1]]
    for c, m in man_l: P["manchette-" + c] = [Bout("lin", "chemise", m, doublure="chemise", ep=.003)]
    for c, m in man_r: P["retrousse-" + c] = [Bout("lin", "chemise", m)]
    # ---------- la ceinture et l'écharpe (par-dessus chemise et pantalon)
    bv, bf = np.concatenate([ch.V, pa.V]), ch.F + [[i + len(ch.V) for i in f] for f in pa.F]; ech = ac.ceinture(A, (bv, bf), t + .012, .098, False); m = ech["cuir"]; v = m.UV; m.V[:, 1] += .0055 * np.sin(v[:, 0] * 2 * np.pi * 5) * (1 - v[:, 1]); m.V += n_((m.V - [0, 0, .02]) * [1, 0, 1]) * (.0030 * np.sin(m.V[:, 1] * 260 + 3 * np.sin(v[:, 0] * 40)))[:, None]
    ce = ac.ceinture(A, (np.concatenate([bv, m.V]), bf + [[i + len(bv) for i in f] for f in m.F]), t + .004, .046); S = o3.Surface(m.V, m.F); q, nn, _, _ = S.pres([.165, t + .01, .20]); nn = n_(nn * [1, 0, 1]); lat = np.cross([0, 1.0, 0], nn); nd = tour([(.001, -.024), (.016, -.020), (.024, -.007), (.024, .007), (.016, .020), (.001, .024)], 16, lat * .8 + [0, .5, 0], q + nn * .016); pn = Morceau()
    for dx, Lg, w0 in ((.012, .235, .034), (-.016, .180, .030)):
        c = lisser_chemin([q + nn * .018, q + nn * .034 + lat * dx - [0, .05, 0], q + nn * .034 + lat * dx * 1.6 - [0, Lg * .55, 0], q + nn * .026 + lat * dx * 2.1 - [0, Lg, 0]], 16); wd = np.interp(np.linspace(0, 1, 16), [0, .2, .8, 1], [.014, .8 * w0, w0, w0 * .92]); g = [c + lat * (wd * x)[:, None] + nn * (.006 * np.sin(x * 5 + np.linspace(0, 5, 16)) * np.linspace(.3, 1, 16))[:, None] for x in np.linspace(-1, 1, 9)]; mm = grille(np.array(g)); pn = mm if not len(pn.V) else pn.plus(mm)
    P["ceinture"] = [Bout("soie", "echarpe", m), Bout("soie", "echarpe", nd), Bout("soie", "echarpe", pn, doublure="echarpe", ep=.003, poids="pan"), Bout("cuir", "ceinture", ce["cuir"], uv="long"), Bout("metal", "laiton", ce["boucle"])]
    # ---------- les pantalons
    def serre(m, y0, y1, r1):
        for c in "lr":
            a, b = J["calf_" + c][0], J["foot_" + c][0]; s = 1 if c == "l" else -1; k = np.sign(m.V[:, 0]) == s; u = np.clip((m.V[:, 1] - b[1]) / (a[1] - b[1]), -.2, 1.3); ax = b + (a - b) * u[:, None]; d = (m.V - ax) * [1, 0, 1]; r = np.linalg.norm(d, axis=1); f = np.clip((y1 - m.V[:, 1]) / (y1 - y0), 0, 1); f = f * f * (3 - 2 * f); cible = np.minimum(r, r1); nv = ax + d / np.maximum(1e-6, r)[:, None] * (r * (1 - f) + cible * f)[:, None]; nv[:, 1] = m.V[:, 1]; m.V = np.where((k & (f > 0))[:, None], nv, m.V)
        return m
    coupe = lambda m, y: trancher(m, [((0, y, 0), (0, 1, 0))], lambda q: q[1] > y)
    P["pantalon-droit"] = [Bout("laine", "pantalon", pa, garde=.30)]; P["pantalon-droit-h"] = [Bout("laine", "pantalon", serre(coupe(pa.copie(), .425), .43, .50, .080), garde=.34)]; P["pantalon-large"] = [Bout("laine", "pantalon", pl, garde=.28)]; P["pantalon-large-h"] = [Bout("laine", "pantalon", serre(coupe(pl.copie(), .425), .435, .535, .078), garde=.32)]
    pc = coupe(pl.copie(), .485); our = Morceau()
    for b in bords(pc.F):
        q = pc.V[b[:-1] if b[0] == b[-1] else b]
        if q[:, 1].mean() < .6: c0 = q.mean(0); m2 = ruban(np.concatenate([q, q[:1]])[::1] + [0, .008, 0], n_((np.concatenate([q, q[:1]]) - c0) * [1, 0, 1]), .022, .004, ferme=True, n=44); our = m2 if not len(our.V) else our.plus(m2)
    P["pantalon-court"] = [Bout("laine", "pantalon", pc, doublure="pantalon", ep=.004, garde=.32), Bout("laine", "pantalon", our)]; P["pantalon-court-h"] = P["pantalon-large-h"]
    # ---------- les bottes
    for c in "lr":
        b = ac.botte(A, c); P["bottes-hautes-" + c] = [Bout("cuir", "bottes", b["tige"]), Bout("cuir", "bottesRevers", b["revers"], doublure="bottesRevers", ep=.004), Bout("galon", "or", b["bord"]), Bout("cuir", "semelle", b["semelle"]), Bout("cuir", "ceinture", b["bride"], uv="long"), Bout("metal", "laiton", b["boucle"])]
        b = ac.botte(A, c, .175, .022); P["bottes-courtes-" + c] = [Bout("cuir", "bottes", b["tige"]), Bout("cuir", "bottesRevers", b["revers"], doublure="bottesRevers", ep=.003), Bout("cuir", "semelle", b["semelle"]), Bout("cuir", "ceinture", b["bride"], uv="long"), Bout("metal", "laiton", b["boucle"])]
        # la jambe de bois
        k, f = J["calf_" + c][0], J["foot_" + c][0]; ax = n_(k - f); o = f + ax * 0; H = np.linalg.norm(k - f); prof = lambda l: [(r, y) for r, y in l]
        P["jambebois-" + c] = [Bout("cuir", "ceinture", tour(prof([(.070, H - .115), (.078, H - .108), (.0815, H - .06), (.0835, H - .012), (.0800, H - .004), (.070, H - .008)]), 28, ax, o)), Bout("bois", "bois", tour(prof([(.0665, H - .085), (.0690, H - .110), (.0600, H - .150), (.0400, H - .195), (.0330, H - .225), (.0300, H - .28), (.0270, .06), (.0262, -.010), (.0290, -.022), (.0290, -.040)]), 22, ax, o)), Bout("metal", "laiton", tour(prof([(.0355, H - .232), (.0385, H - .228), (.0385, H - .210), (.0400, H - .204)]), 22, ax, o).plus(tour(prof([(.0275, .012), (.0310, .010), (.0310, -.012), (.0290, -.016)]), 22, ax, o))), Bout("cuir", "semelle", tour(prof([(.0305, -.028), (.0330, -.034), (.0330, -.062), (.0300, -.070), (.001, -.071)]), 22, ax, o))]
        for bb in P["jambebois-" + c]: bb["accroche"] = "os:calf_" + c
    # ---------- les manteaux
    ais = lambda m: lissage(m, np.clip(1.4 - np.min([np.linalg.norm(m.V - q, axis=1) for q in ([.205, 1.27, .03], [-.205, 1.27, .03])], 0) / .10, 0, 1), 26); cut = np.concatenate([ce["cuir"].V, ce["boucle"].V, m.V])
    dessous = (np.concatenate([bv, m.V, ce["cuir"].V, ce["boucle"].V]), bf + [[i + len(bv) for i in f] for f in m.F] + [[i + len(bv) + len(m.V) for i in f] for f in ce["cuir"].F] + [[i + len(bv) + len(m.V) + len(ce["cuir"].V) for i in f] for f in ce["boucle"].F])
    def finir(m, nom, **k):
        if nom == "long":
            m = lissage(m, np.clip(1 - np.abs(m.V[:, 1] - t) / .035, 0, 1), 14); m = finitions.passer_dessus(ais(m), cut, t)
            for jeu in (.012, .010): dos = np.clip((.10 - m.V[:, 2]) / .08, .35, 1); m = lissage(m, np.clip(1.5 - np.abs(m.V[:, 1] - t) / .060, 0, 1) * dos, 30); m = finitions.passer_dessus(m, cut, t, jeu=jeu)
            pb = lambda q: 1.5 - np.abs(q[:, 1] - t) / .085
            for _ in range(3): m = finitions.lisser_bord(m, pb, 26); m = lissage(m, np.clip(1.4 - np.abs(m.V[:, 1] - t) / .09, 0, 1) * .6, 6); m = finitions.passer_dessus(m, cut, t, jeu=.008)
            m = finitions.lisser_bord(m, pb, 10); m = lissage(m, np.clip(1.4 - np.abs(m.V[:, 1] - t) / .09, 0, 1) * .6, 4); return m, finitions.manteau(A, m, **k)
        m = ais(m) if nom != "gilet" else m
        if nom == "gilet": bd = np.zeros(len(m.V), bool); m = finitions.au_dessus(m, ch, .0075, lambda v: v[1] > 1.18 and abs(v[0]) > .085); m = finitions.lisser_bord(m, lambda q: (q[:, 1] > 1.10) * (np.abs(q[:, 0]) > .13) * .8, 12); m = lissage(m, np.clip((m.V[:, 1] - 1.16) / .05, 0, 1) * (np.abs(m.V[:, 0]) > .08) * .7, 4); m = finitions.au_dessus(m, ch, .0060, lambda v: v[1] > 1.18 and abs(v[0]) > .085, 1)
        m = lissage(m, np.clip((1.20 - m.V[:, 1]) / .10, 0, 1), 10)
        m = finitions.basque(m, dessous, t + .070, t - .115, marge=.013, evase=.030, ondes=.007, arrondi=.30) if nom == "court" else finitions.basque(m, dessous, t + .070, t - .040, marge=.011, evase=.008, ondes=.0015, arrondi=.16, rangs=7, pointe=.028)
        return m, finitions.manteau(A, m, y_bas=t - .075 if nom == "court" else t - .025, **k)
    for n, m0, k in (("long", ma, {}), ("court", ve, {}), ("gilet", gi, dict(manches=False))):
        m1, f = finir(m0, n, **k); l = [Bout("laine", "manteau", m1, doublure="doublure", ep=.007, poids="pan" if n == "long" else None, garde=.40)]
        for q, mat, te, dbl in (("col", "laine", "manteau", "doublure"), ("revers", "laine", "doublure", None), ("parements", "laine", "doublure", None), ("galons", "galon", "or", None), ("boutons", "metal", "laiton", None)):
            if q in f and len(f[q].V): l.append(Bout(mat, te, f[q], doublure=dbl, ep=.005 if dbl else 0, poids="pan" if n == "long" and q == "galons" else None))
        P["manteau-" + n] = l
    # ---------- la cape
    q = ca.V; S = o3.Surface(ca.V, ca.F); bd = max(bords(ca.F), key=len); bd = bd[:-1]; ye_ = q[bd][:, 1]; bas = [i for i in bd]; gal = ruban(np.concatenate([q[bd], q[bd][:1]]), np.concatenate([ca.normales()[bd], ca.normales()[bd][:1]]), .014, .0045, n=170, ferme=True); hautl = q[(q[:, 1] > 1.40) & (q[:, 2] > .05)]; pts = [hautl[np.argmax(hautl[:, 0])], hautl[np.argmin(hautl[:, 0])]]; att = Morceau()
    pts = []
    for s in (1, -1): kk = (np.sign(q[:, 0]) == s) & (q[:, 2] > .02); i = np.argmax(np.where(kk, q[:, 1] * .4 + q[:, 2], -9)); pts.append(q[i])
    for p in pts: m2 = bouton(p + [0, 0, .006], [0, .1, 1.0], .019); att = m2 if not len(att.V) else att.plus(m2)
    for dy in (-.030, -.052): att.plus(tube([pts[0] + [0, 0, .012], (pts[0] + pts[1]) / 2 + [0, dy, .045], pts[1] + [0, 0, .012]], .0034, 6, n=26))
    P["cape"] = [Bout("laine", "cape", ca, doublure="capeDedans", ep=.006, poids="cape", garde=.40), Bout("galon", "or", gal, poids="cape"), Bout("metal", "laiton", att)]
    # ---------- la bandoulière : sur la chemise, ou par-dessus le manteau
    wb = lambda V: o3.poids_par(X, V, ("helper-tights",))
    for n, m0 in (("0", [ch]), ("long", [ch, P["manteau-long"][0]["m"]]), ("court", [ch, P["manteau-court"][0]["m"]]), ("gilet", [ch, P["manteau-gilet"][0]["m"]])):
        V = np.concatenate([q.V for q in m0]); F = []; kk = 0
        for q in m0: F += [[i + kk for i in f] for f in q.F if abs(q.V[f][:, 0].mean()) < .245 + .02 * (q.V[f][:, 1].mean() < 1.3)]; kk += len(q.V)
        S = o3.Surface(V, F); c0 = np.array([.012, 1.225, .035]); e1 = np.array([0, 0, 1.0]); e2 = n_(np.array([-.62, 1.0, 0])); pts, nr = [], []
        for a in np.linspace(0, 2 * np.pi, 61):
            d = np.cos(a) * e1 + np.sin(a) * e2; h = [S.rayon(c0 + np.cross(e1, e2) * s + d * .55, -d) for s in (-.018, 0, .018)]; h = [x for x in h if x]; r = max([(x[0] - c0) @ d for x in h] or [.2]); pts.append(r); nr.append(d)
        r = np.array(pts); r[-1] = r[0]
        for _ in range(5): r[1:-1] = np.maximum(r[1:-1], (r[:-2] + r[2:]) / 2); r[0] = r[-1] = max(r[0], (r[1] + r[-2]) / 2)
        for _ in range(3): r[1:-1] = (r[:-2] + 2 * r[1:-1] + r[2:]) / 4
        nr = np.array(nr); Q = c0 + nr * (r + .003)[:, None]; st = ruban(Q, nr, .046, .005, ferme=True, bombe=.1); i = 6; bo = ac.boucle(Q[i] + nr[i] * .003, nr[i], Q[i + 1] - Q[i - 1], .060, .066, .0050); i = 47; g = armes.boite(Q[i] + nr[i] * .030 - [0, .030, 0], (.100, .078, .040), .22, np.stack([n_(np.cross([0, 1.0, 0], nr[i])), [0, 1.0, 0], n_(nr[i] * [1, 0, 1])], 1), 3); rb = armes.boite(Q[i] + nr[i] * .034 - [0, .014, 0], (.106, .050, .047), .22, np.stack([n_(np.cross([0, 1.0, 0], nr[i])), [0, 1.0, 0], n_(nr[i] * [1, 0, 1])], 1), 3); bu = bouton(Q[i] + nr[i] * .058 - [0, .028, 0], n_(nr[i] * [1, 0, 1]), .009); P["bandouliere-" + n] = [Bout("cuir", "ceinture", st, uv="long"), Bout("cuir", "#4a2d1c", g.plus(rb)), Bout("metal", "laiton", bo.plus(bu))]
    # ---------- les bijoux et les marques
    V = X[np.unique(np.concatenate([f for f in B if w["tete"][f].mean() > .8]))]; o_ = V[(V[:, 0] < V[:, 0].min() + .016)]; lob = V[(V[:, 0] < V[:, 0].min() + .030) & (V[:, 1] < o_[:, 1].min() + .014)]; lob = lob[np.argmin(lob[:, 1])]; P["boucle"] = [Bout("metal", "laiton", tube([lob + [-.004, .006 - .019 + .019 * np.cos(a), .019 * np.sin(a)] for a in np.linspace(0, 2 * np.pi, 29)], .0036, 8, bouts=False), "visage")]
    S = o3.Surface(np.concatenate([A.CV, chv.V]), A.CF + [[i + len(A.CV) for i in f] for f in chv.F]); pts = []
    for a in np.linspace(0, 2 * np.pi, 49): d = np.array([np.sin(a), 0, np.cos(a)]); y = 1.496 - .205 * max(0, np.cos(a)) ** 2.6; h = S.rayon(np.array([0, y, .03]) + d * .3, -d); pts.append(h[0] + d * .007 if h else np.array([0, y, .03]) + d * .1)
    pts = np.array(pts); pts[-1] = pts[0]
    for _ in range(3): pts[1:-1] = (pts[:-2] + 2 * pts[1:-1] + pts[2:]) / 4
    b0 = pts[0] + [0, -.004, .010]; md = tour([(.001, -.0016), (.0150, -.0016), (.0168, 0), (.0168, .0022), (.0150, .0030), (.0138, .0018), (.001, .0018)], 26, [0, .12, 1.0], b0 + [0, -.022, .004]); md = md.plus(tour([(.0062, .0018), (.0078, .0032), (.0062, .0038), (.001, .0038)], 14, [0, .12, 1.0], b0 + [0, -.022, .004])).plus(tour([(.0030, -.004), (.0052, 0), (.0030, .004)], 10, centre=b0 + [0, -.002, .002])); P["collier"] = [Bout("cuir", "#2a1d14", tube(pts, .0030, 6, n=90, bouts=False)), Bout("metal", "or", md)]
    for c in "lr":
        ba = Morceau()
        for d, u in (("index", .5), ("ring", .45)): a, b = J[f"{d}_01_{c}"]; q = a + (b - a) * u; dd = n_(b - a); S = o3.Surface(A.CV, A.CF); x = n_(np.cross(dd, [0, 0, 1.0])); y = np.cross(dd, x); h = np.median([(lambda k: np.linalg.norm(k[0] - q) if k else .011)(S.rayon(q + (np.cos(z_) * x + np.sin(z_) * y) * .03, -(np.cos(z_) * x + np.sin(z_) * y))) for z_ in np.linspace(0, 2 * np.pi, 12, endpoint=False)]); m = tour([(h + .0002, -.0035), (h + .0028, -.0028), (h + .0028, .0028), (h + .0002, .0035)], 18, dd, q); ba = m if not len(ba.V) else ba.plus(m)
        P["bagues-" + c] = [Bout("metal", "laiton", ba)]
    face = lambda x, y, h=0.0: (lambda k: k[0] + k[1] * h)(C.peau.rayon([x, y, C.o[2]], [0, 0, 1.0])); nf = lambda x, y: C.peau.rayon([x, y, C.o[2]], [0, 0, 1.0])[1]; q, r, _ = yeux.centre(X, "l"); tr = [(q[0] - r * .35, q[1] + r * 2.0), (q[0] - r * .10, q[1] + r * 1.35), (q[0] + r * .30, q[1] - r * 1.25), (q[0] + r * .52, q[1] - r * 2.2), (q[0] + r * .70, q[1] - r * 3.0)]; ci = Morceau()
    for a, b in ((0, 2), (2, 5)): p = lisser_chemin([[*u, 0] for u in tr], 40)[(0 if a == 0 else 21):(13 if a == 0 else 40)]; pts = np.array([face(u[0], u[1], .0004) for u in p]); m = ruban(pts, np.array([nf(u[0], u[1]) for u in p]), .0085, .0022, bombe=.8); ci = m if not len(ci.V) else ci.plus(m)
    for u in (2, 7, 24, 29, 34): p = lisser_chemin([[*k, 0] for k in tr], 40)[u]; ci.plus(tube([face(p[0] + s * .012, p[1] + s * .003, .0012) for s in (-1, 0, 1)], [.0014, .0020, .0014], 5, n=7))
    P["cicatrice"] = [Bout("peau", "cicatrice", ci, "visage")]
    q, r, _ = yeux.centre(X, "r"); G = []
    for v in np.linspace(-1, 1, 11):
        l = []
        for u in np.linspace(-1, 1, 11): a = u * (1 - .28 * max(0, -v) ** 2.0) * np.sqrt(1 - .42 * v * v); p = face(q[0] + a * r * 1.42, q[1] + v * r * 1.32 + r * .05); l.append([p[0], p[1], max(p[2], q[2] + r * (1.12 - .35 * (u * u + v * v)))]); 
        G.append(l)
    G = np.array(G); G[:, :, 2] += .005; pat = grille(G); pts = []; cc = np.array([0, 0, 0]); yy = lambda a: np.interp(a, np.radians([-180, -110, -60, -24, 0, 40, 90, 140, 180]), [q[1] + r * 1.0, q[1] + r * .9, q[1] + r * .75, q[1] + r * .95, q[1] + r * 1.7, q[1] + r * 2.35, q[1] + r * 1.9, q[1] + r * 1.4, q[1] + r * 1.0])
    for a in np.linspace(-np.pi, np.pi, 61): d = np.array([np.sin(a), 0, np.cos(a)]); o = np.array([0, yy(a), C.o[2] - .01]); h, nn = C.peau.rayon(o, d); pts.append(h + nn * .0040)
    pts = np.array(pts)
    for _ in range(4): pts[1:-1] = (pts[:-2] + 2 * pts[1:-1] + pts[2:]) / 4
    P["cacheoeil"] = [Bout("cuir", "#1a1418", pat, "visage", doublure="#1a1418", ep=.005), Bout("cuir", "#1a1418", ruban(pts, n_((pts - [0, 0, C.o[2]]) * [1, .2, 1]), .0095, .0030, ferme=True), "visage", uv="long")]
    a, b = A.avantr; dd = n_(b - a); S = o3.Surface(*corps.extraire(B, X, lambda f: w["av_r"][f].mean() > .3)[1:]); xx = n_(np.cross(dd, [0, 0, 1.0])); xx = xx if xx[0] < 0 else -xx; yy_ = np.cross(dd, xx); G = []
    for v in np.linspace(0, 1, 13):
        l = []
        for u in np.linspace(-1, 1, 11): o = a + (b - a) * (.34 + .46 * v); d = np.cos(u * 1.15) * xx + np.sin(u * 1.15) * yy_; h = S.rayon(o + d * .2, -d); l.append(h[0] + h[1] * .0012 if h else o + d * .045)
        G.append(l)
    P["tatouage"] = [Bout("tatouage", "tatouage", grille(np.array(G)))]
    G = []
    for v in np.linspace(-1, 1, 8):
        l = []
        for u in np.linspace(-1, 1, 8): dr = R(118) + u * .24; d = np.array([-np.sin(dr) * 1.0, 0, np.cos(dr)]); d = np.array([-np.sin(R(62) + u * .30), 0, np.cos(R(62) + u * .30)]); o = np.array([0, 1.505 + .028 * v, .045]); h = C.corps.rayon(o, d); 
        G.append(l)
    # ---------- les armes et le crochet
    for n, f in armes.TOUTES.items():
        d = f(); P["arme-" + n] = [Bout({"acier": "metal", "laiton": "metal", "fer": "metal", "bois": "bois", "cuir": "cuir", "corde": "corde", "fil": "lin", "pierre": "mat", "verre": "verre"}[k], {"corde": "#c8b48a", "fil": "#d8c6a6", "pierre": "#5a5a60", "verre": "#9fd3ff", "cuir": "#3a2418"}.get(k, k), m, "arme") for k, m in d.items()]
    d = armes.crochet(); P["crochet"] = [Bout({"acier": "metal", "laiton": "metal", "cuir": "cuir"}[k], {"cuir": "ceinture"}.get(k, k), m, "crochet") for k, m in d.items()]
    import socle; P["socle"] = [Bout(mat, te, m, "socle") for mat, te, m in socle.socle()]
    return dict(P=P, X=X, J=J, A=A, C=C, Ma=Ma, T=T)
if __name__ == "__main__":
    import time; t0 = time.time(); r = fabriquer(); n = 0
    for k, l in r["P"].items(): v = [(b["mat"], len(b["m"].V), len(b["m"].F)) for b in l]; n += sum(x[2] for x in v); print(k, v)
    print("faces", n, "en", round(time.time() - t0, 1), "s")
