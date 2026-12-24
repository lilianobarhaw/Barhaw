# Les finitions du manteau : col rabattu, revers, grands parements aux manches, galons, boutons
import numpy as np, corps, outils3d as o3
from outils3d import n_, Morceau, bords, ruban, tube, bouton, grille, Surface
def manteau(A, m, galons=True, revers=True, y_rev=1.10, manches=True, y_bas=None):
    V, F, N = m.V, m.F, m.normales(); t = A.taille; S = Surface(V, F); L = max(bords(F), key=len); L = L[:-1] if L[0] == L[-1] else L; P = V[L]; n = len(L); r = {}
    k0 = int(np.argmin(np.where((P[:, 1] > 1.40), np.abs(P[:, 0]) + (P[:, 2] > .03) * 9, 99)))
    def marche(s):
        q = [(k0 + s * i) % n for i in range(n)]; p = P[q]; T = n_(np.gradient(p, axis=0)); i = 3
        while i < n - 1 and not (p[i][2] > .135 and abs(p[i][0]) < .085 and p[i][1] < 1.50): i += 1
        coin = i - 1; j = coin + 4
        while j < n - 1 and not (p[j][1] < (t - .2 if y_bas is None else y_bas) and T[j][1] > -.45): j += 1
        k = j + 4
        while k < n - 1 and not (T[k][1] > .6): k += 1
        return q, coin, j, k
    bandes, bts = Morceau(), Morceau(); cols = []; devants = {}
    for s in (1, -1):
        q, a, b, c = marche(s); I = [L[i] for i in q]; cote = 1 if V[I[a]][0] > 0 else -1; cols.append(I[:a + 1]); dv = I[a:b + 1]; devants[cote] = dv; ourlet = I[b:c]
        ext = np.array([cote, 0, 0.0])
        if galons:
            for seg, ins in ((dv, n_(np.stack([np.full(len(dv), cote * 1.0), np.zeros(len(dv)), np.zeros(len(dv))], 1))), (ourlet, np.tile([0, 1.0, 0], (len(ourlet), 1)))):
                p = V[seg] + ins * .010; nn = N[seg]; p = np.array([S.pres(x)[0] for x in p]); g = ruban(p + nn * .001, nn, .017, .0042, n=max(12, len(seg))); bandes = g if not len(bandes.V) else bandes.plus(g)
        # les boutons, le long du devant
        d = V[dv]; lon = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(d, axis=0), axis=1))])
        for z in np.linspace(.06, lon[-1] * .50, 6):
            i = int(np.argmin(np.abs(lon - z))); x = d[i] + ext * (.034 if d[i][1] < y_rev or not revers else .030); pp, nn, _, _ = S.pres(x); nn = nn if nn @ N[dv[i]] > 0 else -nn; bt = bouton(pp + nn * .003, nn, .0105); bts = bt if not len(bts.V) else bts.plus(bt)
    r["boutons"] = bts
    # le col : la ligne du cou, qui monte et se rabat
    li = cols[1][::-1] + cols[0][1:]; Q = V[li]; Q = Q[Q[:, 2] < .100]; Q = o3.lisser_chemin(Q[::max(1, len(Q) // 18)], 40); c = np.array([0, 0, Q[:, 2].mean()]); e = n_((Q - c) * [1, 0, 1]); u = np.linspace(-1, 1, len(Q)); bout = np.abs(u) ** 5; rg = []
    for dy, o in ((-.004, .000), (.010, .004), (.018, .012), (.018, .026), (.006, .044), (-.012, .060), (-.028, .070)): rg.append(Q + e * (o * (1 + .35 * bout))[:, None] + np.c_[0 * u, dy * (1 - .35 * bout) - .034 * bout * (o > .02), -.004 * bout * (o > .02)])
    col = grille(rg); r["col"] = col; bandes.plus(ruban(rg[-1] + [0, .005, 0] + e * .001, e + [0, .35, 0], .013, .0036))
    if revers:
        rv = Morceau()
        for cote, dv in devants.items():
            d = V[dv]; k = [i for i in range(len(dv)) if d[i][1] > y_rev]; d = o3.lisser_chemin(d[k][::max(1, len(k) // 9)], 22); w = np.interp(np.linspace(0, 1, 22), [0, .14, .22, .45, 1], [.050, .072, .085, .066, .006]); rang = []
            for z, h in ((0, .004), (.03, .013), (.3, .016), (.62, .014), (.95, .010), (1, .006)):
                l = []
                for i in range(22): x = d[i] + np.array([cote * w[i] * z, .010 * z * (i < 5), 0]); pp, nn, _, _ = S.pres(x); nn = nn if nn[2] > 0 else -nn; l.append(pp + nn * h)
                rang.append(l)
            g = grille(rang); rv = g if not len(rv.V) else rv.plus(g); nb = np.array([[0, .15, 1.0]] * 22); bandes.plus(ruban(np.array(rang[4]) + [0, 0, .003], nb, .012, .0032))
        r["revers"] = rv
    # les parements
    pa = Morceau()
    if not manches:
        for b in bords(m.F):
            q = V[b[:-1]]
            if len(b) > 12 and abs(q[:, 0].mean()) > .12 and q[:, 1].mean() > 1.15: bandes.plus(ruban(np.concatenate([q, q[:1]]), np.concatenate([N[b[:-1]], N[b[:1]]]), .013, .0038, n=60, ferme=True))
    for c in ("lr" if manches else ""):
        a, b = getattr(A, "avant" + c); d = b - a; Lg = np.linalg.norm(d); d = d / Lg; x = n_(np.cross(d, [0, 0, 1.0])); y = np.cross(d, x); an = np.linspace(0, 2 * np.pi, 36, endpoint=False); D = np.outer(np.cos(an), x) + np.outer(np.sin(an), y); ry = []
        for uu in (.44, .50, .60, .68):
            o = a + d * Lg * uu; ry.append([max([((h[0] - o) @ e) for h in [S.rayon(o + e * .25, -e)] if h] or [.06]) for e in D])
        R0 = np.clip(np.max(ry, 0), .045, .094); 
        for _ in range(8): R0 = (np.roll(R0, 1) + 2 * R0 + np.roll(R0, -1)) / 4
        rg = [a + d * Lg * uu + D * (R0 + o)[:, None] for uu, o in ((.70, -.004), (.90, -.010), (.93, -.004), (.91, .007), (.78, .016), (.60, .026), (.47, .034), (.455, .030), (.48, .016), (.56, .002))]
        g = grille(rg, ferme_v=True); pa = g if not len(pa.V) else pa.plus(g); E = np.concatenate([rg[6], rg[6][:1]]); bandes.plus(ruban(E + d * .010, np.concatenate([D, D[:1]]), .016, .0040, ferme=True)); E = np.concatenate([rg[3], rg[3][:1]]); bandes.plus(ruban(E - d * .004 + np.concatenate([D, D[:1]]) * .001, np.concatenate([D, D[:1]]), .010, .0032, ferme=True))
        k = int(np.argmax(D @ np.array([1.0 if c == "l" else -1.0, .55, .1])))
        for i in (-4, 0, 4): bts.plus(bouton(a + d * Lg * .69 + D[(k + i) % 36] * (R0[(k + i) % 36] + .0215), D[(k + i) % 36], .0095))
    r["parements"] = pa; r["galons"] = bandes; return r
def chemise(A, m):
    """le petit col mou, le jabot ouvert et les manchettes froncées"""
    V, F = m.V, m.F; r = Morceau(); B = [b for b in bords(F)]; c = max(B, key=lambda b: V[b][:, 1].mean()); P = V[c[:-1] if c[0] == c[-1] else c]; return r

def passer_dessus(m, V2, y, h=.11, jeu=.010, c=(0, .02)):
    """le tissu passe par-dessus la ceinture : près de la taille, rien ne reste plus près du corps qu'elle"""
    c = np.array([c[0], 0, c[1]]); d2 = (V2 - c) * [1, 0, 1]; a2 = np.arctan2(d2[:, 0], d2[:, 2]); r2 = np.hypot(d2[:, 0], d2[:, 2]); bins = np.linspace(-np.pi, np.pi, 49); R = np.array([r2[(a2 >= u) & (a2 < v)].max() if ((a2 >= u) & (a2 < v)).any() else 0 for u, v in zip(bins, bins[1:])]); R = np.maximum(R, np.maximum(np.roll(R, 1), np.roll(R, -1)))
    d = (m.V - c) * [1, 0, 1]; r = np.hypot(d[:, 0], d[:, 2]); a = np.arctan2(d[:, 0], d[:, 2]); i = np.clip(((a + np.pi) / (2 * np.pi) * 48).astype(int), 0, 47); w = np.clip(1 - np.abs(m.V[:, 1] - y) / h, 0, 1); w = w * w * (3 - 2 * w); manque = np.maximum(0, R[i] + jeu - r) * w * (r < .34); m.V = m.V + d / np.maximum(1e-6, r)[:, None] * manque[:, None]; return m

def au_dessus(m, dessous, jeu=.007, ou=None, tours=2):
    """ce vêtement passe par-dessus un autre : aucun de ses points ne reste dessous"""
    S = Surface(dessous.V, dessous.F); N = dessous.normales(); sg = 1 if np.median(((dessous.V - [0, 0, .03]) * [1, 0, 1] * N).sum(1)) > 0 else -1
    for _ in range(tours):
        for i, v in enumerate(m.V):
            if ou is not None and not ou(v): continue
            q, nn, _, d = S.pres(v)
            if d > .06: continue
            h = (v - q) @ nn * sg
            if h < jeu: m.V[i] = q + nn * sg * jeu
    return m
def basque(m, corps_, y0, y1, marge=.012, evase=.02, ondes=.006, arrondi=.35, rangs=9, pointe=0.0, c=(0, .02)):
    """le bas d'une veste, refait net : coupé au-dessus de la ceinture, puis une basque qui passe par-dessus et s'évase"""
    m = o3.trancher(m, [((0, y0, 0), (0, 1, 0))], lambda q: q[1] > y0); B = max(bords(m.F), key=len); L = B[:-1] if B[0] == B[-1] else B; n = len(L); bas = [m.V[i][1] < y0 + 1e-3 for i in L]
    k = next(i for i in range(n) if bas[i] and not bas[i - 1]); ch = []; i = k
    while bas[i % n] and len(ch) < n: ch.append(L[i % n]); i += 1
    # d'un devant à l'autre en passant par le dos ; l'angle 0 est devant
    Q = m.V[ch]; ce = np.array([c[0], 0, c[1]]); fi = np.unwrap(np.arctan2(Q[:, 0] - c[0], Q[:, 2] - c[1])); r0 = np.hypot(Q[:, 0] - c[0], Q[:, 2] - c[1]); sens = np.sign(fi[-1] - fi[0]); fi = np.maximum.accumulate(fi * sens) * sens
    for _ in range(6): r0[1:-1] = (r0[:-2] + 2 * r0[1:-1] + r0[2:]) / 4; fi[1:-1] = (fi[:-2] + 2 * fi[1:-1] + fi[2:]) / 4
    m.V[ch] = np.c_[c[0] + np.sin(fi) * r0, np.full(len(fi), y0), c[1] + np.cos(fi) * r0]; w = (fi - fi[0]) / (fi[-1] - fi[0]); S = Surface(corps_[0], [g for g in corps_[1] if np.abs(corps_[0][g][:, 0]).max() < .235])
    def rayon(f, y):
        d = np.array([np.sin(f), 0, np.cos(f)]); l = [S.rayon(np.array([c[0], y + dy, c[1]]) + d * .34, -d) for dy in (-.012, 0, .012)]; return max([((h[0] - [c[0], 0, c[1]]) * [1, 0, 1]) @ d for h in l if h] or [.12])
    def f(u, _):
        s0 = fi[0] + sens * arrondi * u ** 2.2; s1 = fi[-1] - sens * arrondi * u ** 2.2; a = s0 + (s1 - s0) * w; bout = np.minimum(w, 1 - w); y = y0 + (y1 - y0) * u - pointe * u * np.exp(-(bout / .07) ** 2); R = np.array([rayon(x, q) for x, q in zip(a, y)])
        for _ in range(5): R[1:-1] = np.maximum(R[1:-1], (R[:-2] + 2 * R[1:-1] + R[2:]) / 4); 
        for _ in range(4): R[1:-1] = (R[:-2] + 2 * R[1:-1] + R[2:]) / 4
        b = min(1, u / .30); b = b * b * (3 - 2 * b); r = r0 * (1 - b) + (R + marge) * b; r = np.maximum(r, R + marge * .8) + evase * u ** 1.4 + ondes * u ** 1.3 * np.cos(a * 9 + 1) ; return np.c_[c[0] + np.sin(a) * r, y, c[1] + np.cos(a) * r]
    o3.prolonger(m, ch, rangs, f, ferme=False); return m

def lisser_bord(m, poids, tours=20, k=.5):
    """lisse la ligne des bords (chaque point vers le milieu de ses voisins le long du bord), selon un poids"""
    for b in bords(m.F):
        f = b[0] == b[-1]; L = np.array(b[:-1] if f else b); w = np.clip(poids(m.V[L]), 0, 1)[:, None] * k
        for _ in range(tours):
            q = m.V[L]; s = (np.roll(q, 1, 0) + np.roll(q, -1, 0)) / 2
            if not f: s[0], s[-1] = q[0], q[-1]
            m.V[L] = q * (1 - w) + s * w
    return m
