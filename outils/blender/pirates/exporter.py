# Des pièces aux fichiers du site : deux finesses (l'éditeur, l'île), les poids, les ancres (morphologies et visages), le tout tassé
import sys, json, zlib, struct, time, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np, bpy, corps, visage, yeux, outils3d as o3, pieces, mh, style
from outils3d import Morceau, n_, Surface
S_ = lambda x: (lambda t: t * t * (3 - 2 * t))(np.clip(x, 0, 1))
# les os en plus de ceux de la base : les demi-articulations (elles gardent le volume du coude, du genou, de l'épaule et de la hanche),
# les torsions du bras et de l'avant-bras, la mâchoire et les yeux, et de petites chaînes pour les pans, la cape, la barbe et les cheveux
PARENT2 = {}
for c_ in "lr": PARENT2.update({f"epaule_{c_}": f"clavicle_{c_}", f"bras_{c_}": f"upperarm_{c_}", f"coude_{c_}": f"upperarm_{c_}", f"avbras_{c_}": f"lowerarm_{c_}", f"hanche_{c_}": "pelvis", f"genou_{c_}": f"thigh_{c_}", f"oeil_{c_}": "head"})
PARENT2["machoire"] = "head"
for c_ in "lr": PARENT2.update({f"pan_{c_}": "pelvis", f"pan2_{c_}": f"pan_{c_}", f"dos_{c_}": "pelvis", f"dos2_{c_}": f"dos_{c_}"})
PARENT2.update({"cape": "spine_03", "cape2": "cape", "cape3": "cape2", "barbe": "machoire", "barbe2": "barbe", "cheveux": "head", "cheveux2": "cheveux"})
OS2 = o3.OS + list(PARENT2); IX = {n: i for i, n in enumerate(OS2)}; NB = len(o3.OS)
# ---------- les corps : la référence et les écarts
E0 = None
def corps_brut(genre="homme", muscle=.62, gras=.5, age="young", echelle=1.0, extra=None, **k):
    global E0
    V = mh.appliquer(corps.b["V"], {**mh.macro(genre=1.0 if genre == "homme" else 0.0, muscle=muscle, poids=gras, age=age)}); f = visage.formes(genre, k.get("visage", "ovale"), k.get("nez", "droit"), k.get("yeux_", "amande"), k.get("expression", "sourire"))
    if extra: f = visage.mix(f, extra)
    V = visage.gonfler_yeux(mh.appliquer(V, f)); X, S, N = style.proportionner(V, corps.PROP); y0 = X[corps.BI][:, 1].min()
    if E0 is None: E0 = 1.9 / (X[corps.BI][:, 1].max() - y0)
    e = E0 * echelle; J = {n: (N[n]["t"] - [0, y0, 0]) * e for n in S}; return (X - [0, y0, 0]) * e, J
def ensembles():
    R_, JR = corps_brut(); wt = corps.poids_de(["head", "neck_01"]); tete = np.clip(wt * 1.5 - .25, 0, 1); tete[13380:15328] = 1; D, DJ, Y = {}, {}, {}
    ym = lambda X: np.array([[*yeux.centre(X, c)[0], yeux.centre(X, c)[1]] for c in "lr"]); y0 = ym(R_)
    for n, k in (("femme", dict(genre="femme", muscle=.5, gras=.46, echelle=1.045)), ("mince", dict(muscle=.40, gras=.20)), ("costaud", dict(muscle=1.0, gras=.60)), ("ventru", dict(muscle=.50, gras=1.0))):
        X, J = corps_brut(**k); d = X - R_
        if n != "femme":  # la tête garde sa forme : seulement un peu de joues ; elle suit le cou
            dj = J["head"] - JR["head"]; d = np.where(tete[:, None] > 0, d * (1 - tete[:, None]) + tete[:, None] * (dj + (d - dj) * {"mince": .55, "costaud": .45, "ventru": .75}[n]), d)
        D[n] = d; DJ[n] = {q: J[q] - JR[q] for q in J}; Y[n] = ym(R_ + d) - y0
    F = {"carre": dict(visage="carre"), "long": dict(visage="long"), "anguleux": dict(visage="anguleux"), "crochu": dict(nez="crochu"), "gros": dict(nez="gros"), "retrousse": dict(nez="retrousse"), "casse": dict(nez="casse"), "ronds": dict(yeux_="ronds"), "plisses": dict(yeux_="plisses"), "serieux": dict(expression="serieux"), "feroce": dict(expression="feroce"), "rieur": dict(expression="rieur"), "paupieres": dict(extra=visage.mix(visage.ex("eye-left-closure", 1.0), visage.ex("eye-right-closure", 1.0), {k: -v for k, v in visage.OUVRE.items()})), "cri": dict(extra=visage.mix(visage.ex("mouth-open", 1.0), visage.ex("mouth-upward-retraction", .5))), "jeune": dict(extra={"head/head-age-decr": 1.0, "head/head-fat-incr": .25}), "vieux": dict(age={"young": .25, "old": .75}, extra={"head/head-age-incr": .8})}
    for n, k in F.items():
        X, J = corps_brut(**k); d = X - R_; cr = np.where((wt > .95) & (R_[:, 1] > R_[:, 1].max() - .10) & (np.arange(len(R_)) < 13380))[0]
        if n in ("vieux", "jeune"): d = d - d[cr].mean(0)
        if n == "casse": tx = np.exp(-((R_ - [0, y0[0][1] - .035, R_[:13380, 2].max() - .02]) ** 2 / [.02 ** 2, .03 ** 2, .06 ** 2]).sum(1) / 2); d[:, 0] += .0075 * tx
        d = d * tete[:, None]; D[n] = d; Y[n] = ym(R_ + d) - y0
    return R_, JR, D, DJ, Y, y0
# ---------- réduire un maillage, en gardant ses normales fines et son dépliage
def reduire(m, cible, uv=None):
    tris = sum(len(f) - 2 for f in m.F); me = bpy.data.meshes.new("r"); me.from_pydata(m.V.tolist(), [], m.F); me.update()
    if uv is not None:
        l = me.uv_layers.new(name="uv"); vi = np.zeros(len(me.loops), int); me.loops.foreach_get("vertex_index", vi); l.data.foreach_set("uv", uv[vi].astype(np.float32).ravel())
    o = bpy.data.objects.new("r", me); bpy.context.scene.collection.objects.link(o); t = o.modifiers.new("t", "TRIANGULATE"); t.quad_method = "SHORTEST_DIAGONAL"
    if cible < tris: d = o.modifiers.new("d", "DECIMATE"); d.ratio = max(.01, cible / tris); d.use_collapse_triangulate = True
    e = o.evaluated_get(bpy.context.evaluated_depsgraph_get()); q = e.to_mesh(); V = np.zeros(len(q.vertices) * 3); q.vertices.foreach_get("co", V); V = V.reshape(-1, 3); T = np.array([list(p.vertices) for p in q.polygons if len(p.vertices) == 3]); U = None
    if uv is not None and len(q.uv_layers): u = np.zeros(len(q.loops) * 2); q.uv_layers[0].data.foreach_get("uv", u); u = u.reshape(-1, 2); vi = np.zeros(len(q.loops), int); q.loops.foreach_get("vertex_index", vi); U = np.zeros((len(V), 2)); U[vi] = u
    e.to_mesh_clear(); bpy.data.objects.remove(o); bpy.data.meshes.remove(me); return V, T, U
def normales_fines(m, V):
    F = [f[:4] for f in m.F]; N = corps.normales(m.V, F); s = Surface(m.V, m.F); R = np.zeros_like(V)
    for i, p in enumerate(V):
        q, nn, k, d = s.pres(p); f = m.F[k]; w = 1 / np.maximum(1e-7, np.linalg.norm(m.V[f] - q, axis=1)) ** 1.5; n = (N[f] * w[:, None]).sum(0); R[i] = n
    return n_(R)
def nettoyer(V, T, U, N):
    """les sommets inutiles en moins"""
    u = np.unique(T); r = np.full(len(V), -1); r[u] = np.arange(len(u)); return V[u], r[T], None if U is None else U[u], N[u]
def _bary(p, a, b, c):
    v0, v1, v2 = b - a, c - a, p - a; d00, d01, d11, d20, d21 = v0 @ v0, v0 @ v1, v1 @ v1, v2 @ v0, v2 @ v1; k = d00 * d11 - d01 * d01
    if abs(k) < 1e-14: return np.array([1.0, 0, 0])
    v = (d11 * d20 - d01 * d21) / k; w = (d00 * d21 - d01 * d20) / k; r = np.clip([1 - v - w, v, w], 0, 1); return r / r.sum()
class Ancre:
    def __init__(s, X, faces): s.X = X; s.T = [t for f in faces for t in ((f[0], f[1], f[2]), (f[0], f[2], f[3]))]; s.s = Surface(X, [list(t) for t in s.T])
    def __call__(s, V):
        I = np.zeros((len(V), 3), int); B = np.zeros((len(V), 3))
        for i, p in enumerate(V): q, _, k, _ = s.s.pres(p); t = s.T[k]; I[i] = t; B[i] = _bary(q, *(s.X[j] for j in t))
        return I, B
def lisser_poids(W, T, tours, k=.6):
    a = np.concatenate([T[:, [0, 1]], T[:, [1, 2]], T[:, [2, 0]]]); a = np.concatenate([a, a[:, ::-1]]); n = len(W); d = np.maximum(1, np.bincount(a[:, 0], minlength=n))[:, None]
    for _ in range(tours):
        s = np.zeros_like(W); np.add.at(s, a[:, 0], W[a[:, 1]]); W = W * (1 - k) + s / d * k
    return W
CIBLE = {"haut-chemise": 7000, "haut-chemise-r": 6000, "haut-mariniere": 7000, "haut-mariniere-r": 6000, "pantalon-droit": 5600, "pantalon-droit-h": 4200, "pantalon-large": 5600, "pantalon-large-h": 4200, "pantalon-court": 3800, "pantalon-court-h": 4200, "manteau-long": 11000, "manteau-court": 9000, "manteau-gilet": 6000, "cape": 6000}
# ---------- les poids : ceux de la base, partagés avec les os en plus
def tete_machoire():
    """la part de la mâchoire, d'après le squelette complet de la base (tout ce qui pend à « jaw »)"""
    d = mh.D + "rigs/standard/"; r = json.load(open(d + "rig.default.json")); r = r.get("bones", r); w = json.load(open(d + "weights.default.json"))["weights"]; S = np.zeros(19158); T = np.zeros(19158)
    def sous(n):
        while n:
            if n == "jaw": return True
            n = r[n]["parent"]
        return False
    for n, a in w.items():
        a = np.array(a)
        if not a.size or n not in r: continue
        i = a[:, 0].astype(int); np.add.at(T, i, a[:, 1])
        if sous(n): np.add.at(S, i, a[:, 1])
    return np.clip(S / np.maximum(1e-9, T), 0, 1)
def peser(X, J):
    M = np.zeros((19158, len(OS2))); M[:, :NB] = o3._MP; M[M.sum(1) < 1e-6, IX["head"]] = 1; I = lambda *n: [IX[x] for x in n]
    def partage(nom, os_, k): w = M[:, IX[os_]].copy(); M[:, IX[nom]] = w * k; M[:, IX[os_]] = w * (1 - k)
    def le_long(a, b): d = J[b] - J[a]; return ((X - J[a]) @ d) / (d @ d)
    def demi(nom, A, B, f):
        wa, wb = M[:, A].sum(1), M[:, B].sum(1); h = f * 2 * np.minimum(wa, wb); M[:, A] *= (1 - h / 2 / np.maximum(1e-9, wa))[:, None]; M[:, B] *= (1 - h / 2 / np.maximum(1e-9, wb))[:, None]; M[:, IX[nom]] += h
    for c in "lr":
        q = lambda n: f"{n}_{c}"
        partage(q("bras"), q("upperarm"), 1 - S_((le_long(q("upperarm"), q("lowerarm")) - .10) / .62)); partage(q("avbras"), q("lowerarm"), S_((le_long(q("lowerarm"), q("hand")) - .20) / .66))
        demi(q("coude"), I(q("upperarm"), q("bras")), I(q("lowerarm"), q("avbras")), .82); demi(q("genou"), I(q("thigh")), I(q("calf")), .82); demi(q("epaule"), I(q("clavicle"), "spine_03", "spine_02"), I(q("upperarm"), q("bras")), .60); demi(q("hanche"), I("pelvis", "spine_01"), I(q("thigh")), .55)
    k = tete_machoire(); w = M[:, IX["head"]].copy(); M[:, IX["machoire"]] = w * k; M[:, IX["head"]] = w * (1 - k); return M / np.maximum(1e-9, M.sum(1, keepdims=True))
def uv_visage(V, C):
    """le dépliage du visage : l'angle autour de la tête (plus de place devant), la hauteur ; les deux moitiés sont les mêmes"""
    t = np.arctan2(np.abs(V[:, 0]), V[:, 2] - C.o[2]) / np.pi; return np.c_[3 * t / (1 + 2 * t), (V[:, 1] - 1.36) / .60]
def main(sortie=os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "..", "modeles", "pirates") + os.sep):
    import proportions
    t0 = time.time(); r = pieces.fabriquer(); R_, JR, D, DJ, Y, y0 = ensembles(); X = r["X"]; print("écart avec la référence", np.abs(R_ - X).max()); A = r["A"]; C, Ma = r["C"], r["Ma"]
    # ---------- le support : ce qui porte les morphologies et les visages
    b = corps.b; Tt = corps.groupe("helper-tights"); Tj = corps.groupe("helper-skirt"); peaux = {n: l[0]["base"] for n, l in r["P"].items() if n.startswith("peau-") or n == "langue"}; Fd = {k: corps.groupe(g) for k, g in (("dents_h", "helper-upper-teeth"), ("dents_b", "helper-lower-teeth"))}; peaux["_dents"] = np.unique(np.concatenate([np.unique(np.concatenate(f)) for f in Fd.values()]))
    SU = np.unique(np.concatenate([np.unique(np.concatenate(Tt)), np.unique(np.concatenate(Tj))] + list(peaux.values()))); inv = np.full(19158, -1); inv[SU] = np.arange(len(SU)); print("support", len(SU))
    wt = corps.poids_de(["head", "neck_01"]); Fb = corps.groupe("body"); sup = set(SU.tolist()); an = {"corps": Ancre(X, Tt), "jupe": Ancre(X, Tt + Tj), "tete": Ancre(X, [f for f in Fb if wt[f].mean() > .6 and all(i in sup for i in f)]), "main": Ancre(X, [f for f in Fb if all(i in sup for i in f) and abs(X[f][:, 0].mean()) > .45]), "dents_h": Ancre(X + pieces.DENTS_HAUT, Fd["dents_h"]), "dents_b": Ancre(X, Fd["dents_b"])}
    # ---------- les os (dans le corps trapu où tout a été taillé), puis les vraies proportions
    J = {n: JR[n].copy() for n in o3.OS}; m = Ma.m; at = lambda a, b_, k: J[a] + (J[b_] - J[a]) * k
    for c, s in (("l", 1), ("r", -1)):
        J.update({f"epaule_{c}": J["upperarm_" + c].copy(), f"bras_{c}": at("upperarm_" + c, "lowerarm_" + c, .30), f"coude_{c}": J["lowerarm_" + c].copy(), f"avbras_{c}": at("lowerarm_" + c, "hand_" + c, .60), f"hanche_{c}": J["thigh_" + c].copy(), f"genou_{c}": J["calf_" + c].copy(), f"oeil_{c}": yeux.centre(X, c)[0]})
        J.update({f"pan_{c}": np.array([s * .13, .93, .10]), f"pan2_{c}": np.array([s * .15, .72, .13]), f"dos_{c}": np.array([s * .12, .93, -.10]), f"dos2_{c}": np.array([s * .14, .72, -.13])})
    J.update(machoire=np.array([0, m[1] + .062, C.o[2] + .018]), cape=np.array([0, 1.36, -.12]), cape2=np.array([0, 1.04, -.20]), cape3=np.array([0, .76, -.23]), barbe=np.array([0, m[1] - .085, m[2] + .01]), barbe2=np.array([0, m[1] - .175, m[2] + .02]), cheveux=np.array([0, 1.60, -.05]), cheveux2=np.array([0, 1.45, -.09]))
    pb = {n: style.squelette(corps.b["V"])[n]["parent"] for n in o3.OS}; parent = {n: (p if p in IX else None) for n, p in pb.items()}; parent.update(PARENT2)
    Pr = proportions.Corps(J, OS2, parent); MP = peser(X, J); Wb = np.zeros((19158, len(OS2))); Wb[:, :NB] = o3._MP; Wb[Wb.sum(1) < 1e-6, IX["head"]] = 1; Wb /= Wb.sum(1, keepdims=True); Pr.regler(X[corps.BI], Wb[corps.BI]); JN = Pr.os_places(J); Xn = Pr.points(X, J, Wb)
    tete_ = lambda n: np.eye(len(OS2))[np.full(n, IX["head"])]; ech_t = float(np.cbrt(np.linalg.det(Pr.A["head"])) * Pr.e); print("échelle", round(Pr.e, 3), "tête x", round(ech_t, 3), "haut", Xn[corps.BI][:, 1].max().round(3), "yeux", yeux.centre(Xn, "l")[0].round(3))
    ym = lambda Z: np.array([[*yeux.centre(Z, c)[0], yeux.centre(Z, c)[1]] for c in "lr"]); yn = ym(Xn); q5 = lambda v: [round(float(x), 5) for x in v]
    # les repères : une hauteur du corps trapu → la même sur le vrai corps (le code du site s'en sert pour ses poses et ses découpes)
    hy = [(0.0, 0.0)] + sorted((float(J[a][1]), float(JN[a][1])) for a in ("foot_l", "calf_l", "thigh_l", "spine_02", "spine_03", "upperarm_l", "head")) + [(float(X[corps.BI][:, 1].max()), 1.9)]
    JSN = {"os": OS2, "parents": [IX.get(parent.get(n), -1) if parent.get(n) else -1 for n in OS2], "joints": [q5(JN[n]) for n in OS2], "ensembles": [], "pieces": {}, "yeux": [q5(q) for q in yn], "reperes": dict(hauteurs=[[round(a, 4), round(c, 4)] for a, c in hy], tete=round(ech_t, 4), large=round(float(JN["upperarm_l"][0] / J["upperarm_l"][0]), 4), main=round(float(np.cbrt(np.linalg.det(Pr.A["hand_l"])) * Pr.e), 4), crane=q5((lambda p: Pr.points(p[None], J, tete_(1))[0])(C.o)), anciens=[q5(J[n]) for n in OS2])}
    base = {} # support : les écarts de chaque morphologie, de chaque visage
    for n, d in D.items():
        Jm = dict(J)
        if n in DJ:
            for q in o3.OS: Jm[q] = J[q] + DJ[n][q]
            for q in PARENT2:
                g = q
                while g not in o3.OS: g = PARENT2[g]
                g = {"coude": "lowerarm", "genou": "calf", "epaule": "upperarm", "hanche": "thigh"}.get(q[:-2], g[:-2] if g.endswith(("_l", "_r")) else g) + (q[-2:] if q[:-2] in ("coude", "genou", "epaule", "hanche") or g.endswith(("_l", "_r")) else ""); Jm[q] = J[q] + DJ[n][g]
        Z = Pr.points(R_ + d, Jm, Wb); JZ = Pr.os_places(Jm)
        if n in DJ: dy = Z[corps.BI][:, 1].min(); Z = Z - [0, dy, 0]; JZ = {q: v - [0, dy, 0] for q, v in JZ.items()}
        dd = (Z - Xn)[SU]; act = np.where(np.abs(dd).max(1) > 5e-5)[0]; k = float(np.abs(dd).max()) or 1; base["d_" + n] = np.round(dd[act] / k * 32767).astype(np.int16); base["i_" + n] = act.astype(np.uint16)
        JSN["ensembles"].append(dict(nom=n, k=k, n=int(len(act)), yeux=[q5(q) for q in ym(Z) - yn], joints={str(IX[q]): q5(JZ[q] - JN[q]) for q in OS2 if np.abs(JZ[q] - JN[q]).max() > 1e-5}))
    PEINT = peintures(r, R_, D)
    lots = [dict(pos=[], nor=[], uv=[], ij=[], iw=[], ai=[], ab=[], pe=[], ca=[], idx=[]) for _ in range(2)]; G = dict(gpos=[], gnor=[], guv=[], gai=[], gab=[], gij=[], giw=[])
    def poids_fins(n, V, AI, AB, po, acc, T=None):
        """les poids des os pour ces points (V : leur place sur le corps trapu)"""
        W = (MP[AI] * AB[..., None]).sum(1) if acc != "tete" else tete_(len(V)).copy()
        if acc == "visage": k = W[:, IX["machoire"]].copy(); W[:] = 0; W[:, IX["machoire"]] = k; W[:, IX["head"]] = 1 - k
        if acc == "corps" and not n.startswith("bagues") and T is not None: W = lisser_poids(W, T, 12 if len(V) > 900 else 4)
        x, y, z = V.T; pose = lambda q, w: W.__setitem__((slice(None), IX[q]), W[:, IX[q]] + w)
        if po == "pan":
            kk = S_((.955 - y) / .17) * (np.abs(x) < .60); s = S_((x + .11) / .22); av = S_((z + .075) / .15); k2 = S_((.80 - y) / .20); haut = np.zeros_like(W); haut[:, IX["pelvis"]] = .55; haut[:, IX["spine_01"]] = .45; kb = S_((1.02 - y) / .10)[:, None]; W[:] = W * (1 - kb) + haut * kb; W *= (1 - kk)[:, None]
            for c, sc in (("l", s), ("r", 1 - s)):
                for a, sa in (("pan", av), ("dos", 1 - av)): f = kk * sc * sa; pose(f"{a}_{c}", f * (1 - k2) * .82); pose(f"{a}2_{c}", f * k2 * .90); pose(f"thigh_{c}", f * ((1 - k2) * .18 + k2 * .10))
        if po == "cape": k1 = S_((1.42 - y) / .24); k2 = S_((1.16 - y) / .26); k3 = S_((.90 - y) / .28); W *= (1 - k1)[:, None]; pose("cape", k1 * (1 - k2)); pose("cape2", k1 * k2 * (1 - k3)); pose("cape3", k1 * k2 * k3)
        if po == "barbe": k1 = S_((J["barbe"][1] - y) / .12) * (z > .08) * .92; k2 = S_((J["barbe2"][1] + .035 - y) / .09); W *= (1 - k1)[:, None]; pose("barbe", k1 * (1 - k2)); pose("barbe2", k1 * k2)
        if po == "cheveux": k1 = S_((1.60 - y) / .17) * .9; k2 = S_((1.48 - y) / .13); W *= (1 - k1)[:, None]; pose("cheveux", k1 * (1 - k2)); pose("cheveux2", k1 * k2)
        o = np.argsort(-W, axis=1)[:, :4]; w4 = np.take_along_axis(W, o, 1); w4 = w4 / w4.sum(1, keepdims=True); q8 = np.round(w4 * 255).astype(int); q8[:, 0] += 255 - q8.sum(1); return o.astype(np.uint8), q8.astype(np.uint8)
    longs_ = lambda n: n in ("cheveux-longs", "cheveux-queue", "cheveux-dreads", "cheveux-tresses", "barbe-longue", "barbe-tressee")
    def allonger(n, V):
        """les cheveux longs et la grande barbe ne rapetissent pas avec la tête : ce qui pend garde sa longueur"""
        if not longs_(n): return V
        Z = V.copy(); p = J["head"] if n.startswith("cheveux") else J["barbe"] + [0, .03, 0]; d = np.maximum(0, p[1] - V[:, 1]); Z[:, 1] -= d * S_(d / .10) * (.38 if n.startswith("cheveux") else .30); return Z
    for n, l in r["P"].items():
        JSN["pieces"][n] = []
        for q, bt in enumerate(l):
            m = bt["m"]; acc = bt["accroche"]; tris = sum(len(f) - 2 for f in m.F); uv = m.UV; mat = bt["mat"]
            if mat == "rayures": d = np.zeros((len(m.V), 2)); ax = [(A.J["upperarm_" + c][0], A.J["lowerarm_" + c][0], A.J["hand_" + c][0]) for c in "lr"]; av = np.array([(lambda a, b, c_: min(((p - a) @ n_(b - a)), np.linalg.norm(b - a)) + max(0, (p - b) @ n_(c_ - b)))(*ax[0 if p[0] > 0 else 1]) for p in m.V]); k = S_((np.abs(m.V[:, 0]) - .20) / .08); d[:, 0] = o3.adoucir(m, m.V[:, 1] * (1 - k) + (1.385 - av) * k, 70); uv = d
            elif mat == "bois" and acc != "socle": uv = np.c_[np.arctan2(m.V[:, 0], m.V[:, 2]) / (2 * np.pi) * 3, m.V[:, 1]]
            elif mat == "tricot": c = m.V.mean(0); uv = np.c_[np.arctan2(m.V[:, 0] - c[0], m.V[:, 2] - c[2]) / (2 * np.pi), m.V[:, 1]]
            elif not (acc == "socle" and mat == "bois") and mat not in ("cheveux", "plume", "galon", "corde", "oeil", "tatouage") and bt["uv"] != "long": uv = None
            c0 = CIBLE.get(n) if q == 0 and n in CIBLE else {"cheveux": 5200 if n == "cheveux-boucles" else 2600 if n == "cheveux-dreads" else 4200 if n.startswith("cheveux") else 2000 if n.startswith("barbe") else 260, "plume": 3400, "fourrure": 3800, "galon": min(tris, 3600)}.get(mat, min(tris, 2600))
            if n.startswith("peau-main"): c0 = tris
            if acc == "socle": c0 = tris
            if n in ("peau-tete",) or n.startswith("peau-pied") or n.startswith("peau-av") or n in ("dents", "langue", "dentor"): c0 = tris
            c1 = {"peau-tete": 2300, "dents": 400, "langue": 60, "dentor": 60}.get(n, {"cheveux": 2200 if n == "cheveux-boucles" else 420 if n == "cheveux-dreads" else 1500 if n.startswith("cheveux") else 700 if n.startswith("barbe") else 110, "plume": 420, "fourrure": 620, "galon": 420, "oeil": 110, "metal": 170, "corde": 160, "cuir": 230, "mat": 60, "bois": 170}.get(mat, 260)) if q or n not in CIBLE else int(CIBLE[n] * .20)
            if n.startswith("peau-main"): c1 = 700
            if n.startswith("peau-pied"): c1 = 420
            if n.startswith("peau-av"): c1 = 110
            if n.startswith("arme-") or n == "crochet": c1 = max(c1, 150)
            if acc == "socle": c1 = 60
            if n.startswith("chapeau") and mat in ("feutre", "lin", "tricot", "laine"): c1 = 420
            fiche = dict(mat=mat, teinte=bt["teinte"], accroche=acc, lod=[]); dur = acc in ("arme", "crochet", "socle")
            if bt["doublure"]: fiche["envers"] = bt["doublure"]
            if "coupe" in bt:
                c = bt["coupe"]; pt = lambda p: Pr.points(np.asarray(p, float)[None], J, tete_(1))[0]
                fiche["coupe"] = [q5(pt(c[0])), q5(c[1]), c[2] * ech_t, c[3] * ech_t] if not isinstance(c[0], str) else ["capuche", q5(pt(c[1]))]
            if "cote" in bt: fiche["cote"] = bt["cote"]
            for k, cible in enumerate((c0, c1)):
                direct = "base" in bt and cible >= tris
                if direct: V, T, U = m.V, np.array([t for f in m.F for t in ((f[0], f[1], f[2]), (f[0], f[2], f[3]))]), None; N = corps.normales(m.V, m.F)
                else: V, T, U = reduire(m, cible, uv); N = normales_fines(m, V); V, T, U, N = nettoyer(V, T, U, N)
                if n == "peau-tete": U = uv_visage(V, C)
                nv = len(V); L = lots[k]; AI = AB = None
                if acc in ("corps", "peau", "tete", "visage") and mat != "oeil":
                    if direct: AI = np.repeat(bt["base"][:, None], 3, 1); AB = np.tile([1.0, 0, 0], (nv, 1))
                    elif acc == "peau": AI, AB = Ancre(X, [[int(i) for i in bt["base"][ff]] for ff in m.F])(V)
                    elif acc in ("tete", "visage"): AI, AB = an[bt.get("ancres") or "tete"](V)
                    elif n.startswith("bagues"): AI, AB = an["main"](V)
                    else: AI, AB = an["jupe" if n.startswith(("manteau", "cape")) else "corps"](V)
                # vers les vraies proportions
                if dur: Vn, Nn = V, N
                else:
                    Wr = np.eye(len(OS2))[np.full(nv, IX[acc[3:]])] if acc.startswith("os:") else tete_(nv) if acc in ("tete", "visage") else (Wb[AI] * AB[..., None]).sum(1)
                    if acc == "corps" and not n.startswith("bagues"): Wr = lisser_poids(Wr, T, 24 if nv > 900 else 8)
                    if acc == "corps" and not n.startswith("bagues"): # les manches et les épaules, moins bouffantes : l'étoffe se rapproche du bras (toutes les couches ensemble)
                        wb = sum(Wr[:, IX[f"{a}_{c}"]] * k_ for c in "lr" for a, k_ in (("upperarm", .60), ("lowerarm", .34), ("clavicle", .55))); Vs = (X[AI] * AB[..., None]).sum(1); Vs = Vs + (V - Vs) * (1 - wb)[:, None]
                    else: Vs = V
                    Vn = Pr.points(allonger(n, Vs), J, Wr); Nn = corps.normales(Vn, m.F) if direct else Pr.normales(N, Wr)
                lo, hi = Vn.min(0), Vn.max(0); ech = np.maximum(hi - lo, 1e-5); f = dict(v=sum(len(a) for a in L["pos"]), nv=nv, i=sum(len(a) for a in L["idx"]), ni=int(T.size), lo=q5(lo), ech=[round(float(x), 6) for x in ech]); L["pos"].append(np.round((Vn - lo) / ech * 65535).astype(np.uint16)); L["nor"].append(np.round(Nn * 127).astype(np.int8)); L["idx"].append(T.astype(np.uint32).ravel())
                if U is not None: ul, uh = U.min(0), U.max(0); ue = np.maximum(uh - ul, 1e-6); f["uv"] = [sum(len(a) for a in L["uv"]), *q5((*ul, *ue))]; L["uv"].append(np.round((U - ul) / ue * 65535).astype(np.uint16))
                if AI is not None:
                    f["ancre"] = sum(len(a) for a in L["ai"]); L["ai"].append(inv[AI].astype(np.uint16)); L["ab"].append(np.round(AB[:, :2] * 255).astype(np.uint8)); assert inv[AI].min() >= 0, n
                    if acc in ("corps", "peau") or bt["poids"] or n in ("dents", "langue", "dentor") or n.startswith("barbe"): o_, w_ = poids_fins(n, V, AI, AB, bt["poids"], acc, T); f["poids"] = sum(len(a) for a in L["ij"]); L["ij"].append(o_); L["iw"].append(w_)
                    if n == "peau-tete": pe = np.clip((np.stack([PEINT[c][AI] for c in ("levres", "joues", "crane", "barbe")], -1) * AB[..., None]).sum(1), 0, 1); f["peint"] = sum(len(a) for a in L["pe"]); L["pe"].append(np.round(pe * 255).astype(np.uint8))
                if n.startswith("haut-") and q == 0 or n == "ceinture": f["cache"] = sum(len(a) for a in L["ca"]); L["ca"].append(caches(r, V, N, T))
                fiche["lod"].append(f)
            # les mèches : leur chemin, leur dessus, leur largeur et leur épaisseur ; le site y fait pousser les cheveux
            if bt.get("guides"):
                gr = {}
                for c, H, w, e in bt["guides"]:
                    np_ = 8 if len(c) <= 12 else 11 if len(c) <= 15 else 20 if len(c) <= 24 else 40; x = np.linspace(0, len(c) - 1, np_); i = np.minimum(len(c) - 2, x.astype(int)); t = x - i; mel = lambda a: a[i] * (1 - t).reshape(-1, *[1] * (np.ndim(a) - 1)) + a[i + 1] * t.reshape(-1, *[1] * (np.ndim(a) - 1)); gr.setdefault(np_, []).append((mel(np.asarray(c)), n_(mel(np.asarray(H))), mel(np.asarray(w)), mel(np.asarray(e))))
                Vg = np.concatenate([g[0] for np_ in gr for g in gr[np_]]); Hg = np.concatenate([g[1] for np_ in gr for g in gr[np_]]); wg = np.concatenate([np.c_[g[2], g[3]] for np_ in gr for g in gr[np_]]) * ech_t; AI, AB = an["tete"](Vg); Vn = Pr.points(allonger(n, Vg), J, tete_(len(Vg))); lo, hi = Vn.min(0), Vn.max(0); ech = np.maximum(hi - lo, 1e-5)
                f = dict(v=sum(len(a) for a in G["gpos"]), nv=len(Vg), groupes=[[len(gr[np_]), np_] for np_ in gr], lo=q5(lo), ech=[round(float(x), 6) for x in ech]); G["gpos"].append(np.round((Vn - lo) / ech * 65535).astype(np.uint16)); G["gnor"].append(np.round(Hg * 127).astype(np.int8)); G["guv"].append(np.round(np.clip(wg / .08, 0, 1) * 65535).astype(np.uint16)); G["gai"].append(inv[AI].astype(np.uint16)); G["gab"].append(np.round(AB[:, :2] * 255).astype(np.uint8))
                if bt["poids"] or n.startswith("barbe"): o_, w_ = poids_fins(n, Vg, AI, AB, bt["poids"], acc); f["poids"] = sum(len(a) for a in G["gij"]); G["gij"].append(o_); G["giw"].append(w_)
                fiche["meches"] = f
            JSN["pieces"][n].append(fiche)
    os.makedirs(sortie, exist_ok=True); base.update({k: np.concatenate(v) for k, v in G.items() if v}); print("mèches", len(base["gpos"])); ecrire(sortie + "pirates-base.bin", base, {k: v for k, v in JSN.items()})
    for k, nom in enumerate(("hd", "ile")): L = lots[k]; ecrire(sortie + f"pirates-{nom}.bin", {a: np.concatenate(v) for a, v in L.items() if v}, dict(sommets=int(sum(len(a) for a in L["pos"])), triangles=int(sum(len(a) for a in L["idx"]) // 3)))
    print("fini", round(time.time() - t0, 1), "s"); return r
_SM = {}
def caches(r, V, N, T):
    """les faces qu'un manteau recouvre tout à fait (1 : gilet, 2 : veste, 4 : long manteau) : on ne les dessinera pas dessous"""
    F = np.zeros(len(T), np.uint8); C = V[T].mean(1)
    for bit, nom in ((1, "gilet"), (2, "court"), (4, "long")):
        if nom not in _SM: m = r["P"]["manteau-" + nom][0]["m"]; b = np.unique(np.concatenate([np.array(x) for x in o3.bords(m.F)])); _SM[nom] = (Surface(m.V, m.F), m.V[b])
        S, B = _SM[nom]; ok = np.zeros(len(V), bool)
        for i, p in enumerate(V):
            for d in (N[i], n_((p - [0, p[1], .02]) * [1, 0, 1] + [0, .25 if p[1] > 1.40 else 0, 0])):
                h = S.rayon(p - d * .012, d)
                if h and h[3] < .085 and np.linalg.norm(B - h[0], axis=1).min() > .022: ok[i] = True; break
        F |= (ok[T].all(1) * bit).astype(np.uint8)
    return F
def peintures(r, X, D):
    """les zones à peindre sur la tête : lèvres, joues, cuir chevelu, barbe de trois jours"""
    n = 19158; P = {k: np.zeros(n) for k in ("levres", "joues", "crane", "barbe")}; C, Ma = r["C"], r["Ma"]; import cheveux
    d = np.zeros(n)
    for f in ("mouth/mouth-upperlip-volume-incr", "mouth/mouth-lowerlip-volume-incr"): i, v = mh.forme(f); d[i] = np.maximum(d[i], np.linalg.norm(v, axis=1) / np.linalg.norm(v, axis=1).max())
    P["levres"] = S_((d - .22) / .30); q = [yeux.centre(X, c) for c in "lr"]
    for c, rr, _ in q: P["joues"] += np.exp(-(((X - [c[0] * 1.32, c[1] - rr * 2.0, 0]) * [1, 1, 0]) ** 2).sum(1) / (2 * (rr * 1.05) ** 2)) * (X[:, 2] > C.o[2]) * .85
    P["joues"] += np.exp(-(((X - [0, q[0][0][1] - q[0][1] * 2.1, 0]) * [1, 1, 0]) ** 2).sum(1) / (2 * (q[0][1] * .55) ** 2)) * (X[:, 2] > .20) * .75
    v = X - C.o; rr = np.linalg.norm(v, axis=1); t = np.arccos(np.clip(v[:, 1] / np.maximum(1e-6, rr), -1, 1)); a = np.arctan2(v[:, 0], v[:, 2]); lim = np.array([cheveux.ligne(x) for x in a]); P["crane"] = S_((lim - t) / .10 + .4) * (rr < .30)
    v = X - Ma.o; rr = np.linalg.norm(v, axis=1); e = np.arcsin(np.clip(v[:, 1] / np.maximum(1e-6, rr), -1, 1)); a = np.arctan2(v[:, 0], v[:, 2]); h = np.array([Ma.haut(x) for x in a]); b = np.array([Ma.bas(x) for x in a]); z = S_((h - e) / .10 + .45) * S_((e - b) / .16 + .8) * (np.abs(np.degrees(a)) < 104) * (rr < .32); mo = np.exp(-(((X - [0, Ma.m[1] + .036, 0]) * [1, 1, 0]) ** 2 / [.034 ** 2, .0125 ** 2, 1]).sum(1) / 1.6) * (X[:, 2] > .16); P["barbe"] = np.clip(np.maximum(z, mo * 1.2), 0, 1) * (1 - P["levres"]); return P
def plans(a):
    """écarts d'un sommet au suivant, puis octets rangés par plans : ça se compresse deux fois mieux"""
    a = np.asarray(a); s = a.reshape(len(a), -1); u = {1: np.uint8, 2: np.uint16, 4: np.uint32}[a.dtype.itemsize]; s = s.astype(a.dtype).view(u).astype(np.int64); d = np.diff(s, axis=0, prepend=0) & ((1 << (8 * a.dtype.itemsize)) - 1); d = d.astype(u); return np.concatenate([((d[:, c] >> (8 * o)) & 255).astype(np.uint8) for c in range(d.shape[1]) for o in range(a.dtype.itemsize)]).tobytes()
def ecrire(chemin, T, J):
    tab, o, corps_ = {}, 0, b""
    for k, a in T.items(): a = np.asarray(a); a = a.reshape(len(a), -1); q = plans(a); tab[k] = [str(a.dtype), len(a), a.shape[1], o]; o += len(q); corps_ += q
    J = dict(J, tableaux=tab); j = json.dumps(J, separators=(",", ":"), ensure_ascii=False).encode(); j += b" " * (-len(j) % 4); brut = struct.pack("<II", 0x32524950, len(j)) + j + corps_; import gzip; c = gzip.compress(brut, 9, mtime=0); open(chemin + "z", "wb").write(c); print(os.path.basename(chemin), len(brut) // 1024, "Ko →", len(c) // 1024, "Ko", {k: v[1] for k, v in tab.items()} if len(tab) < 14 else len(tab))
if __name__ == "__main__": main()
