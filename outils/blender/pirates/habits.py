# Les vêtements, taillés dans le gabarit de la base puis drapés
import numpy as np, corps, tissu, outils3d as o3
from outils3d import n_, Morceau, prolonger, bords, ruban, tube, tour, bouton, grille
R = np.radians
class Atelier:
    lot = None
    def __init__(s, X, J):
        s.X, s.J = X, J; s.T = corps.groupe("helper-tights"); s.bras = corps.poids_de(["upperarm", "lowerarm", "hand", "thumb", "index", "middle", "ring", "pinky"]); s.jambe = corps.poids_de(["thigh", "calf", "foot", "ball"]); s.pied = corps.poids_de(["foot", "ball"]); s.taille = J["spine_01"][0][1]
        s.CI, s.CV, s.CF = corps.extraire(corps.groupe("body"), X); s.surf = o3.Surface(s.CV, s.CF)
        for c in "lr": setattr(s, "avant" + c, (J["lowerarm_" + c][0], J["hand_" + c][0]))
    def couper(s, garder, decal):
        I, V, F = corps.extraire(s.T, s.X, garder); n = corps.normales(V, F); d = decal(I, V) if callable(decal) else decal; return I, V + n * (d[:, None] if np.ndim(d) else d), F
    def u_bras(s, V, c):
        """0 au coude, 1 au poignet"""
        a, b = getattr(s, "avant" + c); d = b - a; return ((V - a) @ d) / (d @ d)
def ajuster_col(V, F, seuil, ligne_):
    """le bord d'une ouverture devant, ramené sur une ligne nette"""
    return V
def chemise(A, ouvert=True):
    X, J, t = A.X, A.J, A.taille
    def g(f):
        p = X[f].mean(0); w = max(0, (p[1] - 1.335) * .42) if ouvert else 0
        return p[1] > t - .10 and not A.jambe[f].mean() > .5 and not (p[2] > .02 and abs(p[0]) < w and A.bras[f].mean() < .3)
    I, V, F = A.couper(g, .012); pin = np.zeros(len(V)); y = V[:, 1]
    pin[(A.bras[I] < .3) & (y < t - .02)] = 1; pin[(A.bras[I] < .5) & (y > J["neck_01"][0][1] - .03)] = 1
    for b in bords(F):
        if V[b][:, 1].mean() > 1.2 and abs(V[b][:, 0].mean()) < .1: pin[b] = 1
    for c in "lr": u = A.u_bras(V, c); pin[(u > .93) & (np.sign(V[:, 0]) == (1 if c == "l" else -1)) & (A.bras[I] > .5)] = 1
    if A.lot is not None: A.lot["chemise"] = dict(m=Morceau(V, F), pin=pin, sous=None, ample=.13, collision=.004, images=40); return Morceau(V, F)
    S, SF = tissu.draper("chemise", V, F, A.CV, A.CF, pin, images=26, ample=.13); return Morceau(S, SF)
def pantalon(A, bas=.10, ample=.13, nom="pantalon", gonfle=0.0):
    X, J, t = A.X, A.J, A.taille; I, V, F = A.couper(lambda f: X[f][:, 1].mean() < t + .02 and A.pied[f].mean() < .6 and A.bras[f].mean() < .1 and X[f][:, 1].mean() > bas, lambda I, V: .011 + gonfle * np.sin(np.clip((V[:, 1] - bas) / (t - .06 - bas), 0, 1) * np.pi) ** .7); pin = np.zeros(len(V)); pin[V[:, 1] > t - .03] = 1
    for b in bords(F):
        if V[b][:, 1].mean() < .5: pin[b] = 1
    if A.lot is not None: A.lot[nom] = dict(m=Morceau(V, F), pin=pin, sous=None, ample=ample, collision=.004, images=40); return Morceau(V, F)
    S, SF = tissu.draper("pantalon", V, F, A.CV, A.CF, pin, images=26, ample=ample); return Morceau(S, SF)
def manteau(A, ourlet=.40, evase=.42, gap=(.052, .060, .055), sous=None, manches=True, nom='manteau', rangs=9, fente=3, decal=0.0, devant=.075):
    """le grand manteau : le haut dans le gabarit, les pans prolongés depuis la taille, ouvert devant, fendu derrière"""
    X, J, t = A.X, A.J, A.taille; yc = 1.46
    def ouverture(y): return np.interp(y, [ourlet, t, 1.25, yc, 1.6], [.17, gap[2], gap[1], gap[0], .075])
    def g(f):
        p = X[f].mean(0); c = "l" if p[0] > 0 else "r"
        if p[1] < t - .005 and A.bras[f].mean() < .5: return False
        if A.bras[f].mean() > .5 and A.u_bras(p[None], c)[0] > .72: return False
        if not manches and A.bras[f].mean() > .30: return False
        return not (p[2] > .03 and abs(p[0]) < ouverture(p[1]) - .006 and A.bras[f].mean() < .3)
    def d(I, V): return .024 + decal + .010 * A.bras[I] + .004 * np.clip((1.2 - V[:, 1]) / .2, 0, 1)
    I, V, F = A.couper(g, d); m = Morceau(V, F); B = bords(F); L = max(B, key=len)
    # le bord devant, ramené sur la ligne d'ouverture
    for i in L:
        p = m.V[i]
        if p[2] > .03 and abs(p[0]) < .13 and p[1] > t + .004: q = ouverture(p[1]) * np.sign(p[0]); m.V[i] = [q, p[1], p[2]]
    # le bas : la partie du bord à la taille, d'un devant à l'autre en passant par derrière
    P = m.V[L[:-1] if L[0] == L[-1] else L]; LL = L[:-1] if L[0] == L[-1] else L; bas = np.array([m.V[i][1] < t + .03 for i in LL]); k = 0
    while bas[k]: k += 1
    LL = LL[k:] + LL[:k]; bas = [i for i in LL if m.V[i][1] < t + .03]; a = np.arctan2(m.V[bas][:, 0], m.V[bas][:, 2] - .02); bas = [bas[i] for i in np.argsort(np.where(a < 0, a + 2 * np.pi, a))]
    m.V[bas, 1] = t; H = t - ourlet; dos = np.argmin(np.abs(np.abs(np.arctan2(m.V[bas][:, 0], m.V[bas][:, 2] - .02)) - np.pi)); nb = len(bas)
    c0 = np.array([0, 0, .015])
    def pans(v, q):
        d = q - c0; d[:, 1] = 0; r = np.linalg.norm(d, axis=1, keepdims=True); e = d / r; an = np.arctan2(e[:, 0], e[:, 2]); s = np.linspace(0, 1, nb)
        plis = .5 + .5 * np.cos(s * 2 * np.pi * 7); g_ = evase * v ** .85 * (.62 + .55 * np.abs(np.sin(an)) + .35 * (np.cos(an) < 0)); w = c0 + e * (r + H * g_ * .55 + .018 * plis[:, None][:, 0:1] * v * 1.6 if False else r + (H * g_ * .55 + .020 * plis * v)[:, None]); w[:, 1] = t - H * v
        dv = np.clip(1 - np.minimum(s, 1 - s) / .10, 0, 1); w[:, 0] += np.sign(e[:, 0]) * dv * devant * v ** 1.2; w[:, 2] -= dv * .03 * v; return w
    lignes = prolonger(m, bas, rangs, pans, ferme=False)
    # la fente derrière : on dédouble la colonne du milieu à partir du 3e rang
    col = dos; 
    for r in range(fente, len(lignes)):
        i = lignes[r][col]; k = len(m.V); m.V = np.concatenate([m.V, m.V[i:i + 1]]); e = .012 * (r - fente + 1) / 7 + .004
        for f in m.F:
            if i in f and any(q in f for rr in (r - 1, r, r + 1) if rr < len(lignes) for q in lignes[rr][col + 1:col + 2]): f[f.index(i)] = k
        m.V[i][0] -= 0; s_ = np.sign(m.V[lignes[r][col + 1]][0] - m.V[i][0]) or 1; m.V[k][0] += s_ * e; m.V[i][0] -= s_ * e
    pin = np.zeros(len(m.V)); y = m.V[:, 1]; w = np.zeros(len(m.V)); w[:len(I)] = 1
    pin[:len(I)] = np.where(A.bras[I] > .5, .0, np.clip((V[:, 1] - 1.12) / .22, 0, 1)); pin[bas] = 0
    for b in bords(m.F):
        q = m.V[b]
        for i in b:
            p = m.V[i]
            if p[1] > t and p[2] > .03 and abs(p[0]) < .14: pin[i] = 1
            c = "l" if p[0] > 0 else "r"
            if A.u_bras(p[None], c)[0] > .6 and abs(p[0]) > .3: pin[i] = 1
    if A.lot is not None: A.lot[nom] = dict(m=m, pin=pin, sous=sous, ample=.045, collision=.008, raideur=18, flexion=5, masse=.45, lisser=3, images=45, friction=4); return m
    S, SF = tissu.draper("manteau", m.V, m.F, sous[0] if sous else A.CV, sous[1] if sous else A.CF, pin, images=34, ample=.05, collision=.008, raideur=22, flexion=6, masse=.5, lisser=4)
    return Morceau(S, SF)

def ecrire_lot(lot, X, A, dossier="lot/"):
    import os, json
    os.makedirs(dossier, exist_ok=True); r = []
    def carre(F): q = np.full((len(F), 4), -1); [q.__setitem__((i, slice(0, len(f))), f) for i, f in enumerate(F)]; return q
    for n, d in lot.items():
        cV, cF = d["sous"] if d.get("sous") else (A.CV, A.CF); p = {k: v for k, v in d.items() if k not in ("m", "pin", "sous")}; np.savez_compressed(dossier + n + ".npz", V=d["m"].V.astype(np.float32), F=carre(d["m"].F), pin=np.asarray(d["pin"], np.float32), cV=np.asarray(cV, np.float32), cF=carre(cF), params=json.dumps(p)); r.append(dossier + n + ".npz")
    return r

def cape(A, sous, longueur=.50, na=34, nr=24):
    """la cape : elle part d'une clavicule, passe derrière la nuque, et tombe jusqu'aux genoux"""
    S = o3.Surface(*sous); y0 = 1.50; P = []; an = np.radians(np.linspace(62, 298, na)); o = np.array([0, 0, .015])
    for i in range(nr):
        v = i / (nr - 1); l = []
        for a in an:
            d = np.array([np.sin(a), 0, np.cos(a)]); lat = abs(np.sin(a))
            if v < .16:
                k = v / .16; r = .085 + (.235 * lat ** 1.2 + .055) * k; y = y0 + .03 * (np.cos(a) < 0) * (1 - k) - .10 * k * lat - .05 * k; p = o + d * r + [0, y, 0]; q, nn, _, dist = S.pres(p); 
                p = q + nn * .022 if (p - q) @ nn < .022 else p
            else:
                k = (v - .16) / .84; r0 = .085 + .235 * lat ** 1.2 + .055; y = y0 - .10 * lat - .05 - (y0 - .15 - longueur) * k; r = r0 + (.10 + .05 * lat) * k + .018 * np.cos(a * 11) * k; p = o + d * r + [0, y, 0]; q, nn, _, dist = S.pres(p)
                if (p - q) @ nn < .02: p = q + nn * .02
            l.append(p)
        P.append(l)
    m = grille(P); pin = np.zeros(len(m.V)); pin[:na * 3] = [1] * na + [.8] * na + [.3] * na; m.F = [f[::-1] for f in m.F]
    A.lot["cape"] = dict(m=m, pin=pin, sous=sous, ample=.02, collision=.010, raideur=14, flexion=3, masse=.4, lisser=3, images=70, friction=5); return m
