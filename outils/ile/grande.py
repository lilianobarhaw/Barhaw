# LA GRANDE ÎLE, celle du jeu. L'île d'origine (relief.py puis riviere.py) reste telle quelle, au sud, point pour point : le village, la
# rivière, le phare. Tout autour et au nord, une terre deux fois plus vaste : un volcan et son lac de lave, un fort sur sa falaise, un temple
# dans la jungle, une mangrove, un moulin et ses champs, une baie aux bancs de sable, une plage aux épaves.
#   python3 grande.py  →  hauteur-g.bin (Uint16, 1536 × 1536), sol-g.png, lieux-g.json, apercu-grande.png, et modeles/ile/grande.binz
import numpy as np, numba as nb, json, heapq, sys, os, gzip, struct
from PIL import Image
from scipy import ndimage as nd
N, px = 1536, 480.0 / 1024; L = N * px; BAS, HAUT = -40.0, 60.0; K0 = (N - 1024) // 2
ICI = os.path.dirname(os.path.abspath(__file__)); S = os.environ.get("ILE_SORTIES", os.path.join(ICI, "..", "sorties")); MOD = os.path.join(ICI, "..", "..", "modeles", "ile")
c = (np.arange(N) + 0.5) * px - L / 2; X, Z = np.meshgrid(c, c); BLOC = (slice(K0, K0 + 1024), slice(K0, K0 + 1024))
def bruit(x, z, g):
    P = np.random.default_rng(g).permutation(512); P = np.concatenate([P, P]); i = np.floor(x).astype(int); j = np.floor(z).astype(int); u, v = x - i, z - j
    a = np.random.default_rng(g + 1).uniform(0, 2 * np.pi, 1024); ca, sa = np.cos(a), np.sin(a)
    def gr(ii, jj, uu, vv): h = P[(P[ii & 511] + jj) & 511]; return ca[h] * uu + sa[h] * vv
    f = lambda t: t * t * t * (t * (t * 6 - 15) + 10); U, V = f(u), f(v)
    return ((gr(i, j, u, v) * (1 - U) + gr(i + 1, j, u - 1, v) * U) * (1 - V) + (gr(i, j + 1, u, v - 1) * (1 - U) + gr(i + 1, j + 1, u - 1, v - 1) * U) * V) * 1.5
def fbm(x, z, g, o=6, k=0.5):
    s = 0; a = 1; n = 0
    for q in range(o): s = s + a * bruit(x * 2 ** q + 17.3 * q, z * 2 ** q - 9.1 * q, g + 7 * q); n += a; a *= k
    return s / n
def crete(x, z, g, o=6):
    s = 0; a = 1; n = 0; p = 1
    for q in range(o): b = (1 - np.abs(bruit(x * 2 ** q + 5.7 * q, z * 2 ** q + 3.3 * q, g + 11 * q))) ** 2; s = s + a * b * p; p = np.clip(b * 1.6, 0, 1); n += a; a *= 0.5
    return s / n
lisse = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
smax = lambda a, b, k: np.maximum(a, b) + np.where(np.abs(a - b) < k, (k - np.abs(a - b)) ** 2 / (4 * k), 0)
# ---------- l'île d'origine, posée au milieu de la grande carte
info = json.load(open(f"{S}/lieux-r.json")); H0 = np.full((N, N), -39.0); H0[BLOC] = np.fromfile(f"{S}/hauteur-r.bin", "<u2").reshape(1024, 1024) / 65535 * (HAUT - BAS) + BAS
S0 = np.zeros((N, N, 4)); S0[BLOC] = np.asarray(Image.open(f"{S}/sol-r.png")) / 255.0
q = np.hypot(X, Z); H0 = np.where(q > 236, np.minimum(H0, -37 - lisse(236, 262, q) * 2), H0); dedans = nd.distance_transform_edt(H0 > 0.4) * px; coeur = lisse(7, 24, dedans) * lisse(-78, -46, Z)  # le coeur qu'on ne touche pas
# ---------- la terre nouvelle
W1, W2 = fbm(X / 88, Z / 88, 203, 4), fbm(X / 88 + 40, Z / 88 - 20, 204, 4); Xw, Zw = X + 17 * W1, Z + 17 * W2; CX, CZ = -2.0, -118.0
r, t = np.hypot(Xw - CX, Zw - CZ), np.arctan2(Zw - CZ, Xw - CX); ang = lambda a: (t - np.radians(a) + np.pi) % (2 * np.pi) - np.pi; bump = lambda a, l: np.exp(-(ang(a) / l) ** 2)
R = 166 + 8 * np.cos(2 * t + 1.1) + 6 * np.cos(3 * t + 0.4) + 4 * np.cos(5 * t - 0.7) + 24 * bump(-34, 0.24) - 44 * bump(6, 0.19) + 20 * bump(144, 0.20) + 14 * bump(178, 0.25) - 16 * bump(-92, 0.22) + 10 * bump(-128, 0.22) + 8 * bump(34, 0.14)
d = R - r + 9 * fbm(X / 34, Z / 34, 209, 5)
recif = np.exp(-((d + 52 + 7 * W1) / 7.5) ** 2) * lisse(-0.35, 0.25, fbm(X / 26, Z / 26, 221, 4) + 0.12)
fond = -0.35 - 5.0 * lisse(0, 40, -d) - 32 * lisse(54, 104, -d) + 4.4 * recif + 1.1 * fbm(X / 17, Z / 17, 223, 5) * lisse(8, 30, -d)
terre = 0.35 + 3.1 * lisse(0, 26, d) + 3.2 * lisse(18, 60, d) + 3.4 * lisse(50, 112, d)
def bosse(ax, az, bx, bz, l, h): vx, vz = bx - ax, bz - az; k = np.clip(((Xw - ax) * vx + (Zw - az) * vz) / (vx * vx + vz * vz + 1e-9), 0, 1); q = np.hypot(Xw - ax - k * vx, Zw - az - k * vz); return h * np.exp(-(q / l) ** 2)
V = (8.0, -158.0); p = np.hypot(X + 5 * W1 - V[0], Z + 5 * W2 - V[1]); aretes = crete(X / 54 + 3, Z / 54, 231); cone = 46.5 * np.clip(1 - np.maximum(p - 25, 0) / 112, 0, 1) ** 1.55  # un vrai cône : on monte jusqu'à la couronne sans falaise
cone = cone * (1 - lisse(36, 74, p) * (0.16 - 0.34 * (aretes - 0.4))) + 7 * (aretes - 0.45) * lisse(108, 60, p) * lisse(30, 56, p)
fort = bosse(134, -208, 152, -200, 29, 13.5) * (0.86 + 0.3 * crete(X / 36, Z / 36, 241, 5)); temple = bosse(-104, -212, -98, -206, 27, 5.5); moulin = bosse(-142, -22, -138, -16, 24, 6.5); dos = bosse(-62, -118, -30, -92, 24, 12) * (0.8 + 0.4 * aretes) + bosse(70, -110, 88, -150, 22, 11) * (0.8 + 0.4 * aretes)
colline = 4.4 * fbm(X / 48, Z / 48, 251, 5) * lisse(20, 60, d)
m = np.maximum(lisse(10, 34, d), np.clip(fort / 11, 0, 1) * lisse(-1, 8, d)); h = fond * lisse(6, -6, d) + terre * lisse(-6, 6, d) + (cone + fort + temple + moulin + dos + colline) * m
# la mangrove : une terre basse, trouée d'eau
mq = np.hypot((X + 158) / 1.0, (Z + 100) / 1.12); mg = lisse(52, 34, mq + 5 * fbm(X / 14, Z / 14, 261, 3)); trous = fbm(X / 11, Z / 11, 262, 4); h = np.where(h > -3, h * (1 - mg) + mg * (0.55 + 3.4 * trous - 0.9 * np.exp(-(fbm(X / 30, Z / 30, 263, 3) / 0.07) ** 2)), h)
# la baie : des bancs de sable, et des îlots tout autour
for (ax, az, ra, y) in ((186, -112, 11, 1.5), (205, -86, 8, 1.2), (178, -66, 7, 1.0), (228, -132, 10, 2.6), (-214, -44, 11, 2.8), (-70, -308, 10, 2.4), (92, -306, 8, 1.8), (-206, -190, 12, 3.0), (196, 6, 9, 2.2)): h = smax(h, (y + 1.2) * np.exp(-(np.hypot(X - ax + 3 * W1, Z - az + 3 * W2) / ra) ** 2 * 0.9) * 1.0 - 1.2 - 4.2 * lisse(ra * 0.9, ra * 2.6, np.hypot(X - ax, Z - az)) - 34 * lisse(ra * 2.6, ra * 6, np.hypot(X - ax, Z - az)), 1.2)
@nb.njit(cache=True)
def erosion(h, n, g, W, rayon=3):
    np.random.seed(g); N = h.shape[0]; poids = np.zeros((2 * rayon + 1, 2 * rayon + 1)); som = 0.0
    for a in range(-rayon, rayon + 1):
        for b in range(-rayon, rayon + 1): q = max(0.0, rayon - (a * a + b * b) ** 0.5); poids[a + rayon, b + rayon] = q; som += q
    poids /= som
    for _ in range(n):
        x = np.random.random() * (N - 12) + 6; y = np.random.random() * (N - 12) + 6
        if h[int(y), int(x)] < W: continue
        dx = dy = 0.0; v = 1.0; eau = 1.0; sed = 0.0
        for k in range(120):
            i, j = int(x), int(y); u, w = x - i, y - j; a, b, c2, d2 = h[j, i], h[j, i + 1], h[j + 1, i], h[j + 1, i + 1]
            gx = (b - a) * (1 - w) + (d2 - c2) * w; gy = (c2 - a) * (1 - u) + (d2 - b) * u; z0 = a * (1 - u) * (1 - w) + b * u * (1 - w) + c2 * (1 - u) * w + d2 * u * w
            dx = dx * 0.08 - gx * 0.92; dy = dy * 0.08 - gy * 0.92; l = (dx * dx + dy * dy) ** 0.5
            if l < 1e-9: break
            dx /= l; dy /= l; x2, y2 = x + dx, y + dy
            if x2 < 5 or y2 < 5 or x2 > N - 7 or y2 > N - 7: break
            i2, j2 = int(x2), int(y2); u2, w2 = x2 - i2, y2 - j2; z1 = h[j2, i2] * (1 - u2) * (1 - w2) + h[j2, i2 + 1] * u2 * (1 - w2) + h[j2 + 1, i2] * (1 - u2) * w2 + h[j2 + 1, i2 + 1] * u2 * w2
            dz = z1 - z0; cap = max(-dz, 0.006) * v * eau * 5.5
            if sed > cap or dz > 0:
                q = min(dz, sed) if dz > 0 else (sed - cap) * 0.28; sed -= q; h[j, i] += q * (1 - u) * (1 - w); h[j, i + 1] += q * u * (1 - w); h[j + 1, i] += q * (1 - u) * w; h[j + 1, i + 1] += q * u * w
            else:
                q = min((cap - sed) * 0.26, -dz)
                for a2 in range(-rayon, rayon + 1):
                    for b2 in range(-rayon, rayon + 1): h[j + a2, i + b2] -= q * poids[a2 + rayon, b2 + rayon]
                sed += q
            v = max(0.05, v * v - dz * 3.2) ** 0.5; eau *= 0.985; x, y = x2, y2
            if z1 < W - 0.4: break
h0 = nd.gaussian_filter(h, 3.0); h = h.astype(np.float64); erosion(h, 900000, 11, 0.2); h = np.where(h > 0.6, nd.gaussian_filter(h, 0.7), nd.gaussian_filter(h, 1.6))
bord = lisse(3.4, 1.5, h0) * lisse(-6, -1, h0) * (1 - np.clip(fort / 8, 0, 1)) * (1 - mg); h = h * (1 - bord) + h0 * bord
# ---------- les deux terres n'en font qu'une
ext = h - 48 * coeur; u = smax(H0, ext, 3.0); joint = np.exp(-((H0 - ext) / 2.4) ** 2) * (H0 > -4) * (1 - coeur); h = u * (1 - joint) + nd.gaussian_filter(u, 2.6) * joint; vieux = nd.gaussian_filter(np.clip((H0 - ext) / 1.6 + 0.3, 0, 1) * (np.hypot(X, Z) < 236), 1.2); vieux = np.maximum(vieux, coeur); h = np.where(coeur > 0.999, H0, h)
# le volcan : une couronne où l'on tient debout, un lac de lave au milieu
p = np.hypot(X - V[0] + 2.2 * W1, Z - V[1] + 2.2 * W2); an = np.arctan2(Z - V[1], X - V[0]); COUR = 54.6 + 0.9 * np.sin(2 * an + 0.6) + 0.5 * np.sin(5 * an); LAVE = 47.2
k = lisse(31, 24.5, p); h = h * (1 - k) + (COUR + 0.25 * fbm(X / 5, Z / 5, 271, 4)) * k; k = lisse(16.6, 12.2, p); h = h * (1 - k) + (LAVE - 1.6) * k
# ---------- les endroits aplanis
LIEUX = {"fort": (142, -205, 23, 20.5), "temple": (-102, -210, 21, 12.6), "epave": (34, -258, 17, 1.7), "moulin": (-140, -20, 13, None), "belvedere": (-50, -108, 10, None), "pecheurs": (152, -92, 9, 2.3), "clairiere": (86, -132, 13, None)}
brut = h.copy(); places = dict(info["lieux"])
for nom, (x, z, ra, y) in LIEUX.items():
    q = np.hypot(X - x, Z - z)
    if y is None: y = float(np.percentile(brut[q < ra], 55))
    k = lisse(ra * 1.7, ra * 0.88, q + 2.0 * fbm(X / 9, Z / 9, 277, 3)); h = h * (1 - k) + (y + 0.20 * fbm(X / 7, Z / 7, 278, 4)) * k; places[nom] = {"x": x, "z": z, "r": ra, "y": round(y, 2)}
places["cratere"] = {"x": V[0], "z": V[1], "r": 25, "y": 54.6}; places["mangrove"] = {"x": -158, "z": -100, "r": 34, "y": 1.0}
# ---------- les sentiers
M = 4; hp = nd.zoom(nd.gaussian_filter(h, 2), 1 / M, order=1); n = hp.shape[0]; pm = L / n
def route(a, b):
    ia, ja = [int((v + L / 2) / pm) for v in a]; ib, jb = [int((v + L / 2) / pm) for v in b]; D = np.full((n, n), 1e18); D[ja, ia] = 0; av = {}; T = [(0.0, ja, ia)]
    while T:
        q, j, i = heapq.heappop(T)
        if (j, i) == (jb, ib): break
        if q > D[j, i]: continue
        for dj, di in ((0, 1), (1, 0), (0, -1), (-1, 0), (1, 1), (1, -1), (-1, 1), (-1, -1), (1, 2), (2, 1), (-1, 2), (2, -1), (1, -2), (-2, 1), (-1, -2), (-2, -1)):
            jj, ii = j + dj, i + di
            if not (2 < jj < n - 3 and 2 < ii < n - 3) or hp[jj, ii] < 0.9: continue
            l = np.hypot(di, dj) * pm; pente = abs(hp[jj, ii] - hp[j, i]) / l; k = q + l * (1 + (pente / 0.16) ** 2 + (60 * (pente - 0.34) if pente > 0.34 else 0))
            if k < D[jj, ii]: D[jj, ii] = k; av[(jj, ii)] = (j, i); heapq.heappush(T, (k, jj, ii))
    P = [(jb, ib)]
    while P[-1] in av: P.append(av[P[-1]])
    P = np.array([((i + 0.5) * pm - L / 2, (j + 0.5) * pm - L / 2) for j, i in P[::-1]], float); P = nd.gaussian_filter1d(P, 1.6, axis=0, mode="nearest"); P[0], P[-1] = a, b; s = np.r_[0, np.cumsum(np.hypot(*np.diff(P, axis=0).T))]; q = np.arange(0, s[-1], 0.7); return np.c_[np.interp(q, s, P[:, 0]), np.interp(q, s, P[:, 1])]
pt = lambda nom: (places[nom]["x"], places[nom]["z"]); bordC = lambda a: (V[0] + 20.5 * np.cos(np.radians(a)), V[1] + 20.5 * np.sin(np.radians(a)))
ROUTES = [(pt("sommet"), bordC(80)), (pt("belvedere"), bordC(150)), (pt("clairiere"), bordC(20)), (pt("temple"), bordC(215)), (pt("epave"), bordC(-80)), (pt("fort"), pt("clairiere")), (pt("clairiere"), pt("pierres")), (pt("fort"), pt("epave")), (pt("epave"), pt("temple")), (pt("temple"), (-128, -140)), ((-128, -140), pt("belvedere")), (pt("belvedere"), pt("moulin")), (pt("moulin"), pt("ruines")), (pt("belvedere"), pt("sommet")), (pt("pecheurs"), pt("clairiere")), (pt("pecheurs"), pt("pierres"))]
chemin = np.zeros((N, N)); tr = []; lire = lambda A, P: nd.map_coordinates(A, [(P[:, 1] + L / 2) / px - 0.5, (P[:, 0] + L / 2) / px - 0.5], order=1)
for a, b in ROUTES:
    P = route(a, b); y = nd.gaussian_filter1d(lire(h, P), 7, mode="nearest"); tr.append(P); num = np.zeros((N, N)); den = np.zeros((N, N)) + 1e-9; pres = np.full((N, N), 1e9)
    for (x, z), yy in zip(P, y):
        i, j = int((x + L / 2) / px), int((z + L / 2) / px); K = 12; sl = (slice(max(0, j - K), j + K + 1), slice(max(0, i - K), i + K + 1)); q = np.hypot(X[sl] - x, Z[sl] - z); w = np.exp(-(q / 0.9) ** 2) + 1e-6 * (q < 5); num[sl] += w * yy; den[sl] += w; pres[sl] = np.minimum(pres[sl], q)
    ondule = 0.5 * fbm(X / 6, Z / 6, 291, 3); k = lisse(4.6, 1.5, pres + ondule) * (1 - coeur) * np.where((pres < 6) & (np.hypot(X - V[0], Z - V[1]) < 26), 0, 1); h = h * (1 - k) + (num / den) * k; chemin = np.maximum(chemin, lisse(2.3, 0.9, pres + ondule) * (1 - coeur))
h = np.clip(h, BAS + 0.01, HAUT - 0.01)
# ---------- le ruissellement, les creux, la verdure
@nb.njit
def couler(o, H, A, N):
    for k in o:
        j, i = k // N, k % N
        if i < 1 or j < 1 or i > N - 2 or j > N - 2: continue
        m, b = 0.0, -1
        for dj in (-1, 0, 1):
            for di in (-1, 0, 1):
                if di or dj:
                    q = (H[k] - H[(j + dj) * N + i + di]) / (di * di + dj * dj) ** 0.5
                    if q > m: m, b = q, (j + dj) * N + i + di
        if b >= 0: A[b] += A[k]
    return A
A = couler(np.argsort(-h, axis=None), nd.gaussian_filter(h, 1.0).ravel(), np.ones(N * N), N).reshape(N, N); flux = nd.gaussian_filter(np.clip(np.log(A) / 9 - 0.25, 0, 1), 0.8) * (h > 0.2)
gz, gx = np.gradient(h, px); pente = np.hypot(gx, gz); creux = np.clip((nd.gaussian_filter(h, 7) - h) * 0.22 + (nd.gaussian_filter(h, 2.5) - h) * 0.5 + 0.5, 0, 1)
vert = lisse(1.7, 3.6, h + 0.9 * fbm(X / 11, Z / 11, 61, 4)) * lisse(1.0, 0.62, pente) * (1 - chemin); vert *= 1 - lisse(40, 47, h + 3 * fbm(X / 12, Z / 12, 281, 4)); vert = np.maximum(vert, mg * 0.8 * lisse(0.25, 0.9, h)); pv = np.hypot(X - V[0], Z - V[1]); vert *= 1 - lisse(56, 34, pv + 10 * fbm(X / 14, Z / 14, 282, 4)) * 0.92
for nom, k in (("fort", 0.6), ("temple", 0.55), ("moulin", 0.35), ("belvedere", 0.3), ("clairiere", 0.2), ("pecheurs", 0.4)): q = places[nom]; vert *= 1 - k * lisse(q["r"] * 1.05, q["r"] * 0.7, np.hypot(X - q["x"], Z - q["z"]))
sol = np.dstack([chemin, flux, creux, vert]); w = vieux[..., None]; anciens = S0.copy(); anciens[..., 0] = np.maximum(anciens[..., 0], chemin); sol = sol * (1 - w) + anciens * w
np.round((h - BAS) / (HAUT - BAS) * 65535).astype("<u2").tofile(f"{S}/hauteur-g.bin"); Image.fromarray(np.uint8(np.clip(sol, 0, 1) * 255), "RGBA").save(f"{S}/sol-g.png")
out = {k: v for k, v in info.items() if k not in ("avant",)}; ys, xs = np.where(h > 0.2)
out.update({"cote": L, "n": N, "grande": 1, "lieux": places, "routes": info["routes"] + [[[round(float(a), 2) for a in q] for q in P[::6]] for P in tr], "terre": [round(float(c[xs.min()]), 1), round(float(c[xs.max()]), 1), round(float(c[ys.min()]), 1), round(float(c[ys.max()]), 1)], "centre": [0, -86], "refuge": {"x": V[0], "z": V[1], "r0": 17.5, "r1": 24.0, "y": 54.6}, "lave": {"x": V[0], "z": V[1], "r": 15.5, "y": LAVE}, "volcan": [V[0], V[1], 34]})
json.dump(out, open(f"{S}/lieux-g.json", "w"))
# ---------- un seul fichier léger, comme paquet.py
hu = np.fromfile(f"{S}/hauteur-g.bin", "<u2").reshape(N, N).astype(np.int32); s8 = np.asarray(Image.open(f"{S}/sol-g.png")).copy() >> 2 << 2; dd = hu.copy(); dd[:, 1:] = hu[:, 1:] - hu[:, :-1]; dd[1:, 0] = hu[1:, 0] - hu[:-1, 0]; dd = (dd & 0xffff).astype(np.uint16); e = s8.copy(); e[:, 1:] = s8[:, 1:] - s8[:, :-1]
tete = json.dumps(out, separators=(",", ":")).encode(); tete += b" " * (-len(tete) % 4); octets = lambda a: (a & 255).astype(np.uint8).tobytes() + (a >> 8).astype(np.uint8).tobytes(); z = gzip.compress(struct.pack("<I", len(tete)) + tete + octets(dd) + np.moveaxis(e, 2, 0).tobytes(), 9, mtime=0); open(f"{MOD}/grande.binz", "wb").write(z)
# ---------- pour voir
nx, nz = -gx, -gz; l = np.sqrt(nx * nx + nz * nz + 1); omb = np.clip((nx * -0.55 + 0.62 + nz * 0.55) / l, 0, 1); col = np.zeros((N, N, 3))
for a, b, c1 in ((-40, -8, (8, 40, 92)), (-8, -2.5, (20, 120, 160)), (-2.5, 0, (80, 200, 195)), (0, 2.6, (232, 214, 170)), (2.6, 99, (150, 140, 108))): col[(h >= a) & (h < b)] = c1
ve = sol[..., 3:]; col = np.where((h > 0)[..., None], col * (1 - ve) + np.array((86, 122, 52)) * ve, col); col = np.where((pente > 0.85)[..., None] & (h > 0)[..., None], (122, 112, 102), col); col = np.where(sol[..., :1] > 0.5, (196, 156, 108), col); col = np.where(((pv < 15) & (h < LAVE))[..., None], (240, 90, 20), col)
Image.fromarray(np.uint8(np.clip(col * (0.35 + 0.95 * omb[..., None]), 0, 255))).resize((1152, 1152), Image.LANCZOS).save(f"{S}/apercu-grande.png")
print("grande.binz", len(z) // 1024, "Ko | haut", round(h.max(), 1), "| terre", round((h > 0).sum() * px * px), "m² (avant :", round((H0 > 0).sum() * px * px), ") | bornes", out["terre"], "\n", {k: v for k, v in places.items() if k in LIEUX}, "\n intact au coeur :", float(np.abs(h - H0)[coeur > 0.999].max()))
