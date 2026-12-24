# Des pièces aux fichiers du site : deux finesses (l'éditeur, l'île), les poids, les ancres (morphologies et visages), le tout tassé
import sys, json, zlib, struct, time, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np, bpy, corps, visage, yeux, outils3d as o3, pieces, mh, style
from outils3d import Morceau, n_, Surface
S_ = lambda x: (lambda t: t * t * (3 - 2 * t))(np.clip(x, 0, 1))
OS2 = o3.OS + ["pan_l", "pan_r", "cape", "cape2", "barbe", "cheveux"]; IX = {n: i for i, n in enumerate(OS2)}
PARENT2 = {"pan_l": "pelvis", "pan_r": "pelvis", "cape": "spine_03", "cape2": "cape", "barbe": "head", "cheveux": "head"}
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
def main(sortie=os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "..", "modeles", "pirates") + os.sep):
    t0 = time.time(); r = pieces.fabriquer(); R_, JR, D, DJ, Y, y0 = ensembles(); X = r["X"]; print("écart avec la référence", np.abs(R_ - X).max()); A = r["A"]
    # ---------- le support : ce qui porte les morphologies et les visages
    b = corps.b; Tt = corps.groupe("helper-tights"); Tj = corps.groupe("helper-skirt"); peaux = {n: l[0]["base"] for n, l in r["P"].items() if n.startswith("peau-") or n in ("dents", "langue", "dentor")}
    SU = np.unique(np.concatenate([np.unique(np.concatenate(Tt)), np.unique(np.concatenate(Tj))] + list(peaux.values()))); inv = np.full(19158, -1); inv[SU] = np.arange(len(SU)); print("support", len(SU))
    wt = corps.poids_de(["head", "neck_01"]); Fb = corps.groupe("body"); sup = set(SU.tolist()); an = {"corps": Ancre(X, Tt), "jupe": Ancre(X, Tt + Tj), "tete": Ancre(X, [f for f in Fb if wt[f].mean() > .6 and all(i in sup for i in f)]), "main": Ancre(X, [f for f in Fb if all(i in sup for i in f) and abs(X[f][:, 0].mean()) > .45])}
    JO = {n: JR[n].copy() for n in o3.OS}; m = r["Ma"].m; JO.update(pan_l=np.array([.15, .905, .0]), pan_r=np.array([-.15, .905, .0]), cape=np.array([0, 1.36, -.12]), cape2=np.array([0, .98, -.22]), barbe=np.array([0, m[1] - .085, m[2] + .01]), cheveux=np.array([0, 1.60, .0]))
    parent = {n: style.squelette(corps.b["V"])[n]["parent"] for n in o3.OS}; parent = {n: (p if p in IX else None) for n, p in parent.items()}; parent.update(PARENT2)
    pos0 = {n: r["P"][n] for n in r["P"]}; tetev = lambda V: np.zeros(len(V)); JSN = {"os": OS2, "parents": [IX.get(parent.get(n), -1) if parent.get(n) else -1 for n in OS2], "joints": [[round(float(x), 5) for x in JO[n]] for n in OS2], "ensembles": [], "pieces": {}, "yeux": [[round(float(x), 5) for x in q] for q in y0]}
    base = {}; # support : poids + écarts
    for n, d in D.items():
        dd = d[SU]; act = np.where(np.abs(dd).max(1) > 5e-5)[0]; k = float(np.abs(dd).max()) or 1; base["d_" + n] = np.round(dd[act] / k * 32767).astype(np.int16); base["i_" + n] = act.astype(np.uint16); dj = {}
        if n in DJ:
            for q in o3.OS:
                if np.abs(DJ[n][q]).max() > 1e-5: dj[q] = DJ[n][q]
            for q in PARENT2: a = an["corps"](JO[q][None]); g = "head" if q in ("barbe", "cheveux") else PARENT2[q] if q != "cape2" else "spine_03"; dj[q] = DJ[n].get(g, np.zeros(3)) * (1 if g != "pelvis" else 1)
        JSN["ensembles"].append(dict(nom=n, k=k, n=int(len(act)), yeux=[[round(float(x), 5) for x in q] for q in Y[n]], joints={str(IX[q]): [round(float(x), 5) for x in v] for q, v in dj.items()}))
    PEINT = peintures(r, R_, D)
    lots = [dict(pos=[], nor=[], uv=[], ij=[], iw=[], ai=[], ab=[], pe=[], ca=[], idx=[]) for _ in range(2)]
    for n, l in r["P"].items():
        JSN["pieces"][n] = []
        for q, bt in enumerate(l):
            m = bt["m"]; acc = bt["accroche"]; tris = sum(len(f) - 2 for f in m.F); uv = m.UV; mat = bt["mat"]
            if mat == "rayures": d = np.zeros((len(m.V), 2)); bras_ = np.abs(m.V[:, 0]) > .245; d[:, 0] = m.V[:, 1]; ax = [(A.J["upperarm_" + c][0], A.J["lowerarm_" + c][0], A.J["hand_" + c][0]) for c in "lr"]; av = np.array([(lambda a, b, c_: min(((p - a) @ n_(b - a)), np.linalg.norm(b - a)) + max(0, (p - b) @ n_(c_ - b)))(*ax[0 if p[0] > 0 else 1]) for p in m.V]); k = S_((np.abs(m.V[:, 0]) - .20) / .08); d[:, 0] = m.V[:, 1] * (1 - k) + (1.385 - av) * k; uv = d
            elif mat == "bois" and acc != "socle": uv = np.c_[np.arctan2(m.V[:, 0], m.V[:, 2]) / (2 * np.pi) * 3, m.V[:, 1]]
            elif mat == "tricot": c = m.V.mean(0); uv = np.c_[np.arctan2(m.V[:, 0] - c[0], m.V[:, 2] - c[2]) / (2 * np.pi), m.V[:, 1]]
            elif not (acc == "socle" and mat == "bois") and mat not in ("cheveux", "plume", "galon", "corde", "oeil", "tatouage") and bt["uv"] != "long": uv = None
            c0 = CIBLE.get(n) if q == 0 and n in CIBLE else {"cheveux": 16500 if n == "cheveux-boucles" else 11500 if n.startswith("cheveux") else 5200 if n.startswith("barbe") else 700, "plume": 3400, "fourrure": 3800, "galon": min(tris, 3600)}.get(mat, min(tris, 2600))
            if n.startswith("peau-main"): c0 = 2500
            if acc == "socle": c0 = tris
            if n in ("peau-tete",) or n.startswith("peau-pied") or n.startswith("peau-av") or n in ("dents", "langue", "dentor"): c0 = tris
            c1 = {"peau-tete": 2300, "dents": 400, "langue": 60, "dentor": 60}.get(n, {"cheveux": 3000 if n == "cheveux-boucles" else 2300 if n.startswith("cheveux") else 900 if n.startswith("barbe") else 110, "plume": 420, "fourrure": 620, "galon": 420, "oeil": 110, "metal": 170, "corde": 160, "cuir": 230, "mat": 60, "bois": 170}.get(mat, 260)) if q or n not in CIBLE else int(CIBLE[n] * .20)
            if n.startswith("peau-main"): c1 = 420
            if n.startswith("peau-pied"): c1 = 420
            if n.startswith("peau-av"): c1 = 110
            if n.startswith("arme-") or n == "crochet": c1 = max(c1, 150)
            if acc == "socle": c1 = 60
            if n.startswith("chapeau") and mat in ("feutre", "lin", "tricot", "laine"): c1 = 420
            fiche = dict(mat=mat, teinte=bt["teinte"], accroche=acc, lod=[])
            if bt["doublure"]: fiche["envers"] = bt["doublure"]
            if "coupe" in bt: c = bt["coupe"]; fiche["coupe"] = [[round(float(x), 5) for x in c[0]], [round(float(x), 5) for x in c[1]], c[2], c[3]] if not isinstance(c[0], str) else ["capuche", [round(float(x), 5) for x in c[1]]]
            if "cote" in bt: fiche["cote"] = bt["cote"]
            for k, cible in enumerate((c0, c1)):
                direct = "base" in bt and cible >= tris
                if direct: V, T, U = m.V, np.array([t for f in m.F for t in ((f[0], f[1], f[2]), (f[0], f[2], f[3]))]), None; N = corps.normales(m.V, m.F)
                else: V, T, U = reduire(m, cible, uv); N = normales_fines(m, V); V, T, U, N = nettoyer(V, T, U, N)
                L = lots[k]; nv = len(V); lo, hi = V.min(0), V.max(0); ech = np.maximum(hi - lo, 1e-5); f = dict(v=sum(len(a) for a in L["pos"]), nv=nv, i=sum(len(a) for a in L["idx"]), ni=int(T.size), lo=[round(float(x), 5) for x in lo], ech=[round(float(x), 6) for x in ech]); L["pos"].append(np.round((V - lo) / ech * 65535).astype(np.uint16)); L["nor"].append(np.round(N * 127).astype(np.int8)); L["idx"].append(T.astype(np.uint32).ravel())
                if U is not None: ul, uh = U.min(0), U.max(0); ue = np.maximum(uh - ul, 1e-6); f["uv"] = [sum(len(a) for a in L["uv"]), *[round(float(x), 5) for x in (*ul, *ue)]]; L["uv"].append(np.round((U - ul) / ue * 65535).astype(np.uint16))
                if acc in ("corps", "peau", "tete", "visage") and mat != "oeil":
                    if direct: AI = np.repeat(bt["base"][:, None], 3, 1); AB = np.tile([1.0, 0, 0], (nv, 1))
                    elif acc == "peau": AI, AB = Ancre(X, [[int(i) for i in bt["base"][ff]] for ff in m.F])(V)
                    elif acc in ("tete", "visage"): AI, AB = an["tete"](V)
                    elif n.startswith("bagues"): AI, AB = an["main"](V)
                    else: AI, AB = an["jupe" if n.startswith(("manteau", "cape")) else "corps"](V)
                    f["ancre"] = sum(len(a) for a in L["ai"]); L["ai"].append(inv[AI].astype(np.uint16)); L["ab"].append(np.round(AB[:, :2] * 255).astype(np.uint8)); assert inv[AI].min() >= 0, n
                    if acc in ("corps", "peau") or bt["poids"]:
                        W = np.zeros((nv, len(OS2)))
                        if acc in ("corps", "peau"): W[:, :len(o3.OS)] = (o3._MP[AI] * AB[..., None]).sum(1)
                        else: W[:, IX["head"]] = 1
                        if acc == "corps" and not n.startswith("bagues"): W = lisser_poids(W, T, 14 if nv > 900 else 4)
                        y = V[:, 1]; x = V[:, 0]; po = bt["poids"]
                        if po == "pan": kk = S_((.955 - y) / .19) * (np.abs(x) < .60); s = S_((x + .11) / .22); haut = np.zeros_like(W); haut[:, IX["pelvis"]] = .55; haut[:, IX["spine_01"]] = .45; kb = S_((1.02 - y) / .10)[:, None]; W = W * (1 - kb) + haut * kb; W = W * (1 - kk)[:, None]; W[:, IX["pan_l"]] += kk * s * .72; W[:, IX["pan_r"]] += kk * (1 - s) * .72; W[:, IX["thigh_l"]] += kk * s * .28; W[:, IX["thigh_r"]] += kk * (1 - s) * .28
                        if po == "cape": k1 = S_((1.42 - y) / .26); k2 = S_((1.08 - y) / .36); W = W * (1 - k1)[:, None]; W[:, IX["cape"]] += k1 * (1 - k2); W[:, IX["cape2"]] += k1 * k2
                        if po == "barbe": k1 = S_((JO["barbe"][1] - y) / .15) * (V[:, 2] > .08); W *= (1 - k1 * .9)[:, None]; W[:, IX["barbe"]] += k1 * .9
                        if po == "cheveux": k1 = S_((1.60 - y) / .20); W *= (1 - k1 * .85)[:, None]; W[:, IX["cheveux"]] += k1 * .85
                        o = np.argsort(-W, axis=1)[:, :4]; w4 = np.take_along_axis(W, o, 1); w4 = w4 / w4.sum(1, keepdims=True); q8 = np.round(w4 * 255).astype(int); q8[:, 0] += 255 - q8.sum(1); f["poids"] = sum(len(a) for a in L["ij"]); L["ij"].append(o.astype(np.uint8)); L["iw"].append(q8.astype(np.uint8))
                    if n == "peau-tete": pe = np.clip((np.stack([PEINT[c][AI] for c in ("levres", "joues", "crane", "barbe")], -1) * AB[..., None]).sum(1), 0, 1); f["peint"] = sum(len(a) for a in L["pe"]); L["pe"].append(np.round(pe * 255).astype(np.uint8))
                if n.startswith("haut-") and q == 0 or n == "ceinture": f["cache"] = sum(len(a) for a in L["ca"]); L["ca"].append(caches(r, V, N, T))
                fiche["lod"].append(f)
            JSN["pieces"][n].append(fiche)
    os.makedirs(sortie, exist_ok=True); ecrire(sortie + "pirates-base.bin", base, {k: v for k, v in JSN.items()}); 
    for k, nom in enumerate(("hd", "ile")): L = lots[k]; ecrire(sortie + f"pirates-{nom}.bin", {a: np.concatenate(v) for a, v in L.items() if v}, dict(sommets=int(sum(len(a) for a in L["pos"])), triangles=int(sum(len(a) for a in L["idx"]) // 3)))
    print("fini", round(time.time() - t0, 1), "s")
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
