# LE RELIEF DE L'ÎLE : une forme dessinée, puis usée par la pluie (érosion par gouttes), des sentiers qui cherchent la pente
# la plus douce, et des endroits aplanis pour le village, le port, le phare, les ruines et le sommet.
#   python3 relief.py  →  hauteur.bin (Uint16, 1024 × 1024), sol.png (R sentier, V ruissellement, B creux, A verdure), lieux.json
import numpy as np, numba as nb, json, heapq, sys, os
from PIL import Image
from scipy import ndimage as nd
N, L = 1024, 480.0; px = L / N; BAS, HAUT = -40.0, 60.0
S = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "sorties"); os.makedirs(S, exist_ok=True)
c = (np.arange(N) + 0.5) * px - L / 2; X, Z = np.meshgrid(c, c); rng = np.random.default_rng(29)
def bruit(x, z, g):  # bruit de gradient
    P = np.random.default_rng(g).permutation(512); P = np.concatenate([P, P]); i = np.floor(x).astype(int); j = np.floor(z).astype(int); u, v = x - i, z - j
    a = np.random.default_rng(g + 1).uniform(0, 2 * np.pi, 1024); ca, sa = np.cos(a), np.sin(a)
    def gr(ii, jj, uu, vv): h = P[(P[ii & 511] + jj) & 511]; return ca[h] * uu + sa[h] * vv
    f = lambda t: t * t * t * (t * (t * 6 - 15) + 10); U, V = f(u), f(v)
    return ((gr(i, j, u, v) * (1 - U) + gr(i + 1, j, u - 1, v) * U) * (1 - V) + (gr(i, j + 1, u, v - 1) * (1 - U) + gr(i + 1, j + 1, u - 1, v - 1) * U) * V) * 1.5
def fbm(x, z, g, o=6, k=0.5):
    s = 0; a = 1; n = 0
    for q in range(o): s = s + a * bruit(x * 2 ** q + 17.3 * q, z * 2 ** q - 9.1 * q, g + 7 * q); n += a; a *= k
    return s / n
def crete(x, z, g, o=6):  # des arêtes
    s = 0; a = 1; n = 0; p = 1
    for q in range(o): b = (1 - np.abs(bruit(x * 2 ** q + 5.7 * q, z * 2 ** q + 3.3 * q, g + 11 * q))) ** 2; s = s + a * b * p; p = np.clip(b * 1.6, 0, 1); n += a; a *= 0.5
    return s / n
lisse = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
W1, W2 = fbm(X / 90, Z / 90, 3, 4), fbm(X / 90 + 40, Z / 90 - 20, 4, 4); Xw, Zw = X + 16 * W1, Z + 16 * W2
r, t = np.hypot(Xw, Zw), np.arctan2(Zw, Xw)
ang = lambda a: (t - np.radians(a) + np.pi) % (2 * np.pi) - np.pi
R = 134 + 15 * np.cos(2 * t + 0.4) + 9 * np.cos(3 * t - 1.3) + 5 * np.cos(5 * t + 2.1) - 40 * np.exp(-(ang(92) / 0.36) ** 2) + 14 * np.exp(-(ang(62) / 0.2) ** 2) + 12 * np.exp(-(ang(122) / 0.2) ** 2) + 18 * np.exp(-(ang(10) / 0.24) ** 2) - 20 * np.exp(-(ang(158) / 0.22) ** 2)
d = R - r + 9 * fbm(X / 34, Z / 34, 9, 5)  # au-dessus de 0 : la terre
# sous l'eau : un lagon, un récif cassé, puis le grand bleu
recif = np.exp(-((d + 58 + 7 * W1) / 7.5) ** 2) * lisse(-0.35, 0.25, fbm(X / 26, Z / 26, 21, 4) + 0.12)
fond = -0.35 - 5.2 * lisse(0, 44, -d) - 32 * lisse(60, 118, -d) + 4.6 * recif + 1.1 * fbm(X / 17, Z / 17, 23, 5) * lisse(8, 30, -d)
terre = 0.35 + 3.1 * lisse(0, 26, d) + 3.2 * lisse(18, 60, d)
V = (16.0, -38.0); p = np.hypot(Xw - V[0], (Zw - V[1]) * 1.04); volcan = 43 * np.clip(1 - p / 104, 0, 1) ** 1.5
aretes = crete(X / 58 + 3, Z / 58, 31); volcan = volcan * (0.80 + 0.36 * aretes) + 9 * (aretes - 0.45) * lisse(100, 46, p) * lisse(8, 34, p)
def bosse(ax, az, bx, bz, l, h): vx, vz = bx - ax, bz - az; k = np.clip(((Xw - ax) * vx + (Zw - az) * vz) / (vx * vx + vz * vz), 0, 1); q = np.hypot(Xw - ax - k * vx, Zw - az - k * vz); return h * np.exp(-(q / l) ** 2)
ouest = bosse(-52, -52, -108, -26, 25, 23) * (0.72 + 0.5 * crete(X / 40, Z / 40, 41, 5)); cap = bosse(98, 8, 122, 20, 21, 17.5); est = bosse(66, -74, 84, -40, 24, 11)
colline = 4.2 * fbm(X / 48, Z / 48, 51, 5) * lisse(20, 60, d)
h = np.where(d > 0, terre, fond); h = fond * lisse(6, -6, d) + terre * lisse(-6, 6, d)
plage = lisse(10, 34, d); falaise = np.clip(np.maximum(ouest, cap) / 14, 0, 1); m = np.maximum(plage, falaise * lisse(-1, 9, d))
h = h + (volcan + ouest + cap + est + colline) * m
@nb.njit(cache=True)
def erosion(h, n, g, W, rayon=3):
    np.random.seed(g); N = h.shape[0]; poids = np.zeros((2 * rayon + 1, 2 * rayon + 1)); som = 0.0
    for a in range(-rayon, rayon + 1):
        for b in range(-rayon, rayon + 1):
            q = max(0.0, rayon - (a * a + b * b) ** 0.5); poids[a + rayon, b + rayon] = q; som += q
    poids /= som; depot = np.zeros_like(h)
    for _ in range(n):
        x = np.random.random() * (N - 12) + 6; y = np.random.random() * (N - 12) + 6
        if h[int(y), int(x)] < W: continue
        dx = dy = 0.0; v = 1.0; eau = 1.0; sed = 0.0
        for k in range(110):
            i, j = int(x), int(y); u, w = x - i, y - j; a, b, c2, d2 = h[j, i], h[j, i + 1], h[j + 1, i], h[j + 1, i + 1]
            gx = (b - a) * (1 - w) + (d2 - c2) * w; gy = (c2 - a) * (1 - u) + (d2 - b) * u; z0 = a * (1 - u) * (1 - w) + b * u * (1 - w) + c2 * (1 - u) * w + d2 * u * w
            dx = dx * 0.08 - gx * 0.92; dy = dy * 0.08 - gy * 0.92; l = (dx * dx + dy * dy) ** 0.5
            if l < 1e-9: break
            dx /= l; dy /= l; x2, y2 = x + dx, y + dy
            if x2 < 5 or y2 < 5 or x2 > N - 7 or y2 > N - 7: break
            i2, j2 = int(x2), int(y2); u2, w2 = x2 - i2, y2 - j2; z1 = h[j2, i2] * (1 - u2) * (1 - w2) + h[j2, i2 + 1] * u2 * (1 - w2) + h[j2 + 1, i2] * (1 - u2) * w2 + h[j2 + 1, i2 + 1] * u2 * w2
            dz = z1 - z0; cap = max(-dz, 0.006) * v * eau * 5.5
            if sed > cap or dz > 0:
                q = min(dz, sed) if dz > 0 else (sed - cap) * 0.28; sed -= q
                h[j, i] += q * (1 - u) * (1 - w); h[j, i + 1] += q * u * (1 - w); h[j + 1, i] += q * (1 - u) * w; h[j + 1, i + 1] += q * u * w; depot[j, i] += q
            else:
                q = min((cap - sed) * 0.26, -dz)
                for a2 in range(-rayon, rayon + 1):
                    for b2 in range(-rayon, rayon + 1): h[j + a2, i + b2] -= q * poids[a2 + rayon, b2 + rayon]
                sed += q
            v = max(0.05, v * v - dz * 3.2) ** 0.5; eau *= 0.985; x, y = x2, y2
            if z1 < W - 0.4: break
    return depot
h0 = nd.gaussian_filter(h, 3.0); h = h.astype(np.float64); depot = erosion(h, int(sys.argv[1]) if len(sys.argv) > 1 else 420000, 5, 0.2)
h = np.where(h > 0.6, nd.gaussian_filter(h, 0.7), nd.gaussian_filter(h, 1.6))
bord = lisse(3.6, 1.6, h0) * lisse(-6, -1, h0) * (1 - np.clip(falaise * 1.4, 0, 1)); h = h * (1 - bord) + h0 * bord  # la plage reste lisse
# ---------- les endroits aplanis
LIEUX = {"village": (-6, 62, 33, 5.2), "sommet": (16, -38, 15, None), "phare": (112, 15, 9, None), "ruines": (-70, 4, 17, None), "pierres": (72, -62, 15, None), "camp": (58, 50, 12, None), "crique": (-96, 52, 9, None)}
brut = h.copy(); places = {}
for nom, (x, z, ra, y) in LIEUX.items():
    q = np.hypot(X - x, Z - z)
    if y is None: y = float(np.percentile(brut[q < ra], 62 if nom != "sommet" else 45))
    k = lisse(ra * 1.75, ra * 0.86, q + 2.2 * fbm(X / 9, Z / 9, 77, 3)); h = h * (1 - k) + (y + 0.22 * fbm(X / 7, Z / 7, 78, 4)) * k; places[nom] = {"x": x, "z": z, "r": ra, "y": round(y, 2)}
# ---------- les sentiers : le chemin le moins raide d'un lieu à l'autre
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
    P = np.array([((i + 0.5) * pm - L / 2, (j + 0.5) * pm - L / 2) for j, i in P[::-1]], float)
    P = nd.gaussian_filter1d(P, 1.6, axis=0, mode="nearest"); P[0], P[-1] = a, b; s = np.r_[0, np.cumsum(np.hypot(*np.diff(P, axis=0).T))]; q = np.arange(0, s[-1], 0.7); return np.c_[np.interp(q, s, P[:, 0]), np.interp(q, s, P[:, 1])]
pt = lambda nom: places[nom]["x"] and (places[nom]["x"], places[nom]["z"])
ROUTES = [((2, 92), pt("village")), (pt("village"), pt("camp")), (pt("camp"), pt("phare")), (pt("village"), pt("ruines")), (pt("ruines"), pt("crique")), (pt("camp"), pt("sommet")), (pt("ruines"), pt("sommet")), (pt("pierres"), pt("sommet")), (pt("phare"), pt("pierres"))]
chemin = np.zeros((N, N)); tr = []
lire = lambda A, P: nd.map_coordinates(A, [(P[:, 1] + L / 2) / px - 0.5, (P[:, 0] + L / 2) / px - 0.5], order=1)
for a, b in ROUTES:
    P = route(a, b); y = nd.gaussian_filter1d(lire(h, P), 7, mode="nearest"); tr.append(P); num = np.zeros((N, N)); den = np.zeros((N, N)) + 1e-9; pres = np.full((N, N), 1e9)
    for (x, z), yy in zip(P, y):
        i, j = int((x + L / 2) / px), int((z + L / 2) / px); K = 12; sl = (slice(max(0, j - K), j + K + 1), slice(max(0, i - K), i + K + 1)); q = np.hypot(X[sl] - x, Z[sl] - z); w = np.exp(-(q / 0.9) ** 2) + 1e-6 * (q < 5); num[sl] += w * yy; den[sl] += w; pres[sl] = np.minimum(pres[sl], q)
    ondule = 0.5 * fbm(X / 6, Z / 6, 91, 3); k = lisse(4.6, 1.5, pres + ondule); h = h * (1 - k) + (num / den) * k; chemin = np.maximum(chemin, lisse(2.3, 0.9, pres + ondule))
h = np.clip(h, BAS + 0.01, HAUT - 0.01)
# ---------- le ruissellement, les creux, la verdure
def coule(h):
    ordre = np.argsort(-h, axis=None); A = np.ones(N * N); H = nd.gaussian_filter(h, 1.0).ravel()
    @nb.njit
    def f(o, H, A, N):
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
    return f(ordre, H, A, N).reshape(N, N)
A = coule(h); flux = nd.gaussian_filter(np.clip(np.log(A) / 9 - 0.25, 0, 1), 0.8) * (h > 0.2)
gz, gx = np.gradient(h, px); pente = np.hypot(gx, gz); creux = np.clip((nd.gaussian_filter(h, 7) - h) * 0.22 + (nd.gaussian_filter(h, 2.5) - h) * 0.5 + 0.5, 0, 1)
vert = lisse(1.7, 3.6, h + 0.9 * fbm(X / 11, Z / 11, 61, 4)) * lisse(1.0, 0.62, pente) * (1 - chemin); vert *= 1 - 0.75 * lisse(37, 43, h) * lisse(0.2, 0.5, fbm(X / 9, Z / 9, 66, 4) + 0.35)
for nom, k in (("village", 0.5), ("sommet", 0.55), ("pierres", 0.25), ("ruines", 0.35), ("camp", 0.5), ("phare", 0.5)): q = places[nom]; vert *= 1 - k * lisse(q["r"] * 1.05, q["r"] * 0.7, np.hypot(X - q["x"], Z - q["z"]))
np.round((h - BAS) / (HAUT - BAS) * 65535).astype("<u2").tofile(f"{S}/hauteur.bin")
Image.fromarray(np.uint8(np.clip(np.dstack([chemin, flux, creux, vert]), 0, 1) * 255), "RGBA").save(f"{S}/sol.png")
json.dump({"cote": L, "n": N, "bas": BAS, "haut": HAUT, "lieux": places, "routes": [[[round(float(a), 2) for a in q] for q in P[::6]] for P in tr]}, open(f"{S}/lieux.json", "w"))
# ---------- pour voir
nx, nz = -gx, -gz; l = np.sqrt(nx * nx + nz * nz + 1); omb = np.clip((nx * -0.55 + 0.62 + nz * 0.55) / l, 0, 1); col = np.zeros((N, N, 3))
for a, b, c1 in ((-40, -8, (8, 40, 92)), (-8, -2.5, (20, 120, 160)), (-2.5, 0, (80, 200, 195)), (0, 2.6, (232, 214, 170)), (2.6, 99, (92, 128, 58))): col[(h >= a) & (h < b)] = c1
col = np.where((pente > 0.85)[..., None] & (h > 0)[..., None], (128, 116, 104), col); col = np.where(chemin[..., None] > 0.5, (190, 150, 105), col)
Image.fromarray(np.uint8(np.clip(col * (0.35 + 0.95 * omb[..., None]), 0, 255))).save(f"{S}/apercu-relief.png")
print("haut", round(h.max(), 1), "terre", round((h > 0).mean() * L * L), "m²", places)
