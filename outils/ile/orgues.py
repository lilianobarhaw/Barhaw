# LES ORGUES DE BASALTE : quand une coulée refroidit lentement, elle se fend en colonnes à six pans. Trois ensembles pour la couronne du
# volcan : un mur en croissant, une chaussée qui descend la pente, une flèche avec ses colonnes tombées. Chaque colonne est une pile de
# tambours (un joint tous les mètres), les plus hautes au milieu : on grimpe de l'une à l'autre. Ajoutées à modeles/ile/geants.binz.
#   python3 orgues.py        (après geants.py)
import numpy as np, json, gzip, struct, os, sys
ICI = os.path.dirname(os.path.abspath(__file__)); MOD = os.path.join(ICI, "..", "..", "modeles", "ile"); PAS = 1.02; R = PAS / 3 ** .5
n_ = lambda v: v / (np.linalg.norm(v, axis=-1, keepdims=True) + 1e-9)
lisse = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
def reseau(garder):  # les colonnes serrées comme un nid d'abeilles : (i, j) → (x, z)
    return {(i, j): (PAS * (i + j / 2), PAS * j * 3 ** .5 / 2) for i in range(-16, 17) for j in range(-14, 15) if garder(PAS * (i + j / 2), PAS * j * 3 ** .5 / 2)}
VOISINS = [(1, 0), (0, 1), (-1, 1), (-1, 0), (0, -1), (1, -1)]  # le pan k regarde à k × 60 degrés
class Tas:
    def __init__(s): s.V, s.N, s.A, s.F = [], [], [], []
    def nappe(s, P, N, A):  # P[rang][2] : une bande entre deux arêtes debout
        b = len(s.V); r = len(P)
        for p, n, a in zip(P, N, A): s.V += [p[0], p[1]]; s.N += [n[0], n[1]]; s.A += [a, a]
        for i in range(r - 1): a = b + 2 * i; s.F += [[a, a + 2, a + 1], [a + 1, a + 2, a + 3]]
    def tri(s, p, n, a): b = len(s.V); s.V += list(p); s.N += list(n); s.A += list(a); s.F.append([b, b + 1, b + 2])
def prisme(t, c, y0, y1, r, rng, voisins=None, fin=True, dessus=True, M=None):  # un tambour, ses arêtes cassées, son dessus un peu creux ou bombé
    te = rng.uniform(-.03, .03) if fin else 0; o = rng.uniform(-.008, .008, 2) if fin else np.zeros(2); s = r * (1 + (rng.uniform(.004, .034) if fin else .01)); coin = lambda k, q, y: np.array([c[0] + o[0] + np.cos(te + (k - .5) * np.pi / 3) * q, y, c[1] + o[1] + np.sin(te + (k - .5) * np.pi / 3) * q]); e = .028; b0 = len(t.V)
    Y = [(y0, s - e, .30), (y0 + e, s, .62), (y1 - e, s, .66), (y1, s - e, .55 if not dessus else .85)] if fin else [(y0, s, .5), (y1, s, .6)]
    for k in range(6):
        if voisins is not None and voisins[k] >= y1 - .02: continue
        f = np.array([np.cos(te + k * np.pi / 3), 0, np.sin(te + k * np.pi / 3)]); g = [n_(f * .80 + np.array([np.cos(te + (k + d) * np.pi / 3), 0, np.sin(te + (k + d) * np.pi / 3)]) * .30) for d in (-.5, .5)]; bi = [-.75, 0, 0, .75] if fin else [0, 0]
        t.nappe([[coin(k, q, y), coin(k + 1, q, y)] for y, q, _ in Y], [[n_(g[0] + [0, b, 0]), n_(g[1] + [0, b, 0])] for b in bi], [a for *_, a in Y])
    if dessus:
        q = s - (e if fin else 0); m = np.array([c[0] + o[0], y1 + (rng.uniform(-.07, .05) if fin else 0), c[1] + o[1]]); P = [coin(k, q, y1) for k in range(6)]
        if fin and rng.random() < .55: k = rng.integers(6); P[k] = P[k] * .72 + m * .28 + [0, -rng.uniform(.05, .16), 0]  # un coin éclaté
        for k in range(6): a, b = P[k], P[(k + 1) % 6]; n = np.cross(b - m, a - m); n = n_(n * np.sign(n[1])); t.tri([m, b, a], [n, n_(n + [0, .3, 0]), n_(n + [0, .3, 0])], [.52, .74, .74])
    if M is not None:  # une colonne tombée : on couche tout ce qu'on vient de faire
        for i in range(b0, len(t.V)): t.V[i] = M[0] @ t.V[i] + M[1]; t.N[i] = M[0] @ t.N[i]
def occulter(V, N, cols, rng, n=56, portee=5.0):  # ce que chaque point voit du ciel, entre les colonnes et le sol
    d = rng.normal(size=(n, 3)); d = n_(d); C = np.array([[x, z, h] for x, z, h in cols]); ao = np.zeros(len(V)); w = np.zeros(len(V))
    for u in d:
        k = np.clip(N @ u, 0, None); P = V + N * .05; D = np.hypot(u[0], u[2]) + 1e-6; e = np.array([u[0], u[2]]) / D; rx = C[None, :, 0] - P[:, None, 0]; rz = C[None, :, 1] - P[:, None, 2]; l = rx * e[0] + rz * e[1]; q = np.abs(rx * e[1] - rz * e[0]); av = l - np.sqrt(np.clip(.49 ** 2 - q ** 2, 0, None)); ou = (q < .49) & (l > 0) & (av < portee) & (np.hypot(rx, rz) > .50) & (P[:, None, 1] + u[1] / D * np.maximum(av, 0) < C[None, :, 2]); ao += k * (1 - ou.any(1) * 1.0) * np.where(u[1] < 0, lisse(-.2, 1.6, V[:, 1]) * .8, 1); w += k
    return np.clip(ao / np.maximum(w, 1e-6), 0, 1)
def ensemble(nom, H, bas, seme, tombees=()):  # H : {(i, j): (x, z, sommet)}
    lods = []; blocs = []
    for fin in (True, False, False):
        rng = np.random.default_rng(seme); t = Tas()
        for (i, j), (x, z, h) in H.items():
            vo = [H[(i + a, j + b)][2] if (i + a, j + b) in H else -99 for a, b in VOISINS]
            if fin:
                y = h
                while y > bas + .01: d = rng.uniform(.50, 1.25); y0 = max(bas, y - d) if y - d > bas + .3 else bas; prisme(t, (x, z), y0, y, R, rng, vo, True, y == h); y = y0
            else: prisme(t, (x, z), bas, h, R, rng, vo, False, True)
        cols = [(x, z, h) for x, z, h in H.values()]
        for x, y, z, l, ry, rr in tombees:
            c, s = np.cos(ry), np.sin(ry); M = np.array([[0, c, s], [0, 0, 0], [0, 0, 0]], float); a = np.array([c, 0., -s]); up = np.array([s * np.sin(rr), np.cos(rr), c * np.sin(rr)]); M = np.stack([up, a, np.cross(up, a)], 1); u = -l / 2
            while u < l / 2 - .01: d = min(rng.uniform(.6, 1.2) if fin else 99, l / 2 - u); prisme(t, (0, 0), u, u + d, R, rng, None, fin, True, (M, np.array([x, y, z]))); u += d
        V, N, A, F = np.array(t.V), n_(np.array(t.N)), np.array(t.A), np.array(t.F); T = V[F]; g = np.cross(T[:, 1] - T[:, 0], T[:, 2] - T[:, 0]); inv = np.einsum("ij,ij->i", g, N[F].mean(1)) < 0; F[inv] = F[inv][:, ::-1]; ao = occulter(V, N, cols, np.random.default_rng(3)) ** .85 * (.55 + .45 * lisse(-.1, .9, V[:, 1])); lods.append((V, N, ao, A, F))
    for x, z, h in H.values(): blocs.append([round(float(v), 3) for v in (x, (h + bas) / 2, z, PAS * .5, (h - bas) / 2, PAS * .455, 0)])
    for x, y, z, l, ry, rr in tombees: blocs.append([round(float(v), 3) for v in (x, y, z, l / 2, R * .86, R * .86, ry)])
    print(nom, len(H), "colonnes", [len(l[4]) for l in lods], "points", len(lods[0][0])); return {"nom": nom, "haut": round(max(h for *_, h in H.values()), 2), "bloque": blocs}, lods
def tailler():
    L = []; r = np.random.default_rng(12)
    # 1. le mur en croissant : bas devant (on y grimpe), haut derrière
    P = reseau(lambda x, z: abs(x) < 5.9 and abs(z + .028 * x * x - .3) < 2.35); H = {}
    for k, (x, z) in P.items(): u = z + .028 * x * x - .3; h = 6.9 * (1 - (abs(x + .7) / 7.0) ** 1.7) * (.26 + .74 * lisse(-2.3, .9, u)) * (1 - .30 * lisse(1.2, 2.4, u)) + r.uniform(-.55, .65); H[k] = (x, z, max(.30, h))
    L.append(ensemble("orgue", H, -6.0, 5, [(-6.9, .34, -2.9, 2.6, .5, .3), (5.6, .36, -4.0, 1.9, -.7, .1)]))
    # 2. la chaussée : elle descend la pente (vers +z), comme un escalier de géant
    P = reseau(lambda x, z: abs(x + .25 * np.sin(z * .9)) < 2.9 - .06 * z and -5.2 < z < 6.4); H = {}
    for k, (x, z) in P.items(): H[k] = (x, z, -.56 * z + .62 - .16 * abs(x) + r.uniform(-.26, .42) + .25 * np.sin(x * 1.3 + z * .6))
    L.append(ensemble("orgue", H, -7.0, 8))
    # 3. la flèche : une gerbe serrée, et des colonnes tombées autour
    P = reseau(lambda x, z: np.hypot(x, z) < 2.75); H = {}
    for k, (x, z) in P.items(): d = np.hypot(x - .3, z + .2); H[k] = (x, z, max(.4, 9.6 * np.exp(-(d / 2.0) ** 2) + r.uniform(-.7, .7)))
    L.append(ensemble("orgue", H, -5.0, 21, [(3.6, .38, 1.6, 3.4, .9, .2), (-3.3, .36, 2.5, 2.4, -1.1, .5), (-2.4, .40, -3.6, 3.0, .25, .0), (-2.1, 1.12, -3.0, 2.0, 1.5, .4)])); return L
def ecrire(chemin, L):
    T = gzip.decompress(open(chemin, "rb").read()); n = struct.unpack("<I", T[:4])[0]; info = json.loads(T[4:4 + n]); D = T[4 + n:]; M = [m for m in info["moules"] if m["nom"] != "orgue"]; fin = max(o + len_ for m in M for l in m["lods"] for o, len_ in zip(l["o"], (l["nv"] * 6, l["nv"] * 3, l["nv"] * 2, l["nf"] * 6))); D = bytearray(D[:fin + (-fin % 4)])
    for tete, lods in L:
        S = []
        for V, N, ao, A, F in lods:
            assert len(V) < 65535; lo, hi = V.min(0), V.max(0); dep = []
            for b in (np.round((V - lo) / (hi - lo) * 65535).astype("<u2").tobytes(), np.round(N * 127).astype(np.int8).tobytes(), np.stack([np.clip(ao, 0, 1) * 255, np.clip(A, 0, 1) * 255], 1).round().astype(np.uint8).tobytes(), F.astype("<u2").tobytes()): dep.append(len(D)); D += b + b"\0" * (-len(b) % 4)
            S.append({"nv": len(V), "nf": len(F), "lo": lo.round(4).tolist(), "hi": hi.round(4).tolist(), "o": dep})
        M.append({**tete, "lods": S})
    t = json.dumps({"moules": M}, separators=(",", ":")).encode(); t += b" " * (-len(t) % 4); z = gzip.compress(struct.pack("<I", len(t)) + t + bytes(D), 9, mtime=0); open(chemin, "wb").write(z); print(chemin, len(z) // 1024, "Ko")
def apercu(L, chemin):  # un petit rendu par points
    from PIL import Image
    S = 640; im = np.zeros((S, S * len(L), 3), np.uint8) + 60
    for i, (_, lods) in enumerate(L):
        V, N, ao, A, F = lods[0]; a, b = .6, -.42; M = np.array([[np.cos(a), 0, -np.sin(a)], [0, 1, 0], [np.sin(a), 0, np.cos(a)]]); M = np.array([[1, 0, 0], [0, np.cos(b), np.sin(b)], [0, -np.sin(b), np.cos(b)]]) @ M; T = V[F]; ai = np.linalg.norm(np.cross(T[:, 1] - T[:, 0], T[:, 2] - T[:, 0]), axis=1); k = np.random.default_rng(1).choice(len(F), 900000, p=ai / ai.sum()); w = np.random.default_rng(2).dirichlet((1, 1, 1), len(k)); p = np.einsum("nk,nkc->nc", w, T[k]) ; ok = p[:, 1] > -.05; p = p[ok] @ M.T; n = np.einsum("nk,nkc->nc", w, N[F[k]])[ok] @ M.T; c = np.einsum("nk,nk->n", w, ao[F[k]])[ok]; ar = np.einsum("nk,nk->n", w, A[F[k]])[ok]; lo, hi = p.min(0), p.max(0); sc = S * .92 / max(hi[0] - lo[0], hi[1] - lo[1]); x = ((p[:, 0] - (lo[0] + hi[0]) / 2) * sc + S / 2).astype(int); y = (S / 2 - (p[:, 1] - (lo[1] + hi[1]) / 2) * sc).astype(int); g = (x >= 0) & (x < S) & (y >= 0) & (y < S); o = np.argsort(p[:, 2]); o = o[g[o]]; l = np.clip(n @ n_(np.array([-.5, .7, .5])), 0, 1) * .9 + .22; col = (l * c * (.6 + .7 * ar))[:, None] * np.array([.74, .72, .70]); I = np.zeros((S, S, 3)) + .22; I[y[o], x[o]] = col[o]; im[:, i * S:(i + 1) * S] = np.uint8(np.clip(I, 0, 1) ** (1 / 2.2) * 255)
    Image.fromarray(im).save(chemin)
if __name__ == "__main__":
    L = tailler(); ecrire(sys.argv[1] if len(sys.argv) > 1 else f"{MOD}/geants.binz", L)
    if os.environ.get("ILE_SORTIES"): apercu(L, os.environ["ILE_SORTIES"] + "/apercu-orgues.png")
