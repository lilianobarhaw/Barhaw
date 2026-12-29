# LES ROCHERS : des pans de falaise et des blocs, taillés dans une vraie matière (des strates, des cassures à trois échelles, des
# fissures), puis allégés en trois finesses. Chaque point garde sa normale d'origine, son creux et son arête.
#   python3 rochers.py  →  modeles/ile/rochers.binz et un aperçu
import numpy as np, numba as nb, json, gzip, struct, os, sys, time
from skimage.measure import marching_cubes
import fast_simplification as fs
S = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "sorties"); os.makedirs(S, exist_ok=True)
@nb.njit(inline="always")
def ha(i, j, k, g):
    n = (i * 374761393 + j * 668265263 + k * 2147483647 + g * 1274126177) & 0x7fffffff; n = ((n ^ (n >> 13)) * 1274126177) & 0x7fffffff; return ((n ^ (n >> 16)) & 0xffff) / 65535.0
@nb.njit
def bruit(x, y, z, g):
    i, j, k = int(np.floor(x)), int(np.floor(y)), int(np.floor(z)); u, v, w = x - i, y - j, z - k; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); w = w * w * (3 - 2 * w); s = 0.0
    for c in range(2):
        for b in range(2):
            for a in range(2): s += ha(i + a, j + b, k + c, g) * (u if a else 1 - u) * (v if b else 1 - v) * (w if c else 1 - w)
    return s * 2 - 1
@nb.njit
def facette(x, y, z, g, pente):  # chaque cassure est un plan : plus ou moins en avant, plus ou moins penché
    i, j, k = int(np.floor(x)), int(np.floor(y)), int(np.floor(z)); d1 = d2 = 9.0; v = 0.0
    for c in range(-1, 2):
        for b in range(-1, 2):
            for a in range(-1, 2):
                I, J, K = i + a, j + b, k + c; px, py, pz = I + 0.12 + 0.76 * ha(I, J, K, g), J + 0.12 + 0.76 * ha(I, J, K, g + 1), K + 0.12 + 0.76 * ha(I, J, K, g + 2); dx, dy, dz = x - px, y - py, z - pz; d = (dx * dx + dy * dy + dz * dz) ** 0.5
                if d < d1: d2 = d1; d1 = d; v = ha(I, J, K, g + 3) - 0.5 + pente * (dx * (ha(I, J, K, g + 4) - 0.5) + dy * (ha(I, J, K, g + 5) - 0.5) + dz * (ha(I, J, K, g + 6) - 0.5)) * 2
                elif d < d2: d2 = d
    return v, d2 - d1
@nb.njit(parallel=True)
def champ(X, Y, Z, P, g):  # la distance à la surface (négative dedans)
    a, b, c, forme, k1, k2, k3, strate, penche = P; D = np.empty((len(X), len(Y), len(Z)), np.float32)
    for i in nb.prange(len(X)):
        for j in range(len(Y)):
            for k in range(len(Z)):
                x, y, z = X[i], Y[j], Z[k]; n1 = bruit(x * 0.42, y * 0.42, z * 0.42, g); n2 = bruit(x * 0.42 + 9.1, y * 0.42, z * 0.42 + 4.0, g + 20); n3 = bruit(x * 0.42, y * 0.42 + 6.0, z * 0.42 - 3.0, g + 40); qx, qy, qz = x + 0.42 * n1, y + 0.26 * n2, z + 0.42 * n3
                zz = z + penche * y; r = (abs(x / a) ** forme + abs(y / b) ** forme + abs(zz / c) ** forme) ** (1 / forme); base = (r - 1) * min(a, b, c) * 0.92
                f1, e1 = facette(qx * 0.40, qy * 0.27, qz * 0.34, g + 100, 0.50); f2, e2 = facette(qx * 0.98, qy * 0.66, qz * 0.80, g + 200, 0.55); f3, e3 = facette(qx * 2.6, qy * 2.0, qz * 2.4, g + 300, 0.6); m2 = 0.25 + 0.75 * min(1.0, max(0.0, 0.5 + 1.3 * bruit(x * 0.55, y * 0.55, z * 0.55, g + 80))); m3 = min(1.0, max(0.0, 0.35 + 1.5 * bruit(x * 0.8, y * 0.8, z * 0.8, g + 90)))
                s = qy * 1.05 + 0.5 * n1; s = s - np.floor(s); st = (s if s < 0.86 else (1 - s) / 0.14 * 0.86) - 0.43
                o = k1 * f1 + k2 * m2 * f2 + k3 * m3 * f3 + strate * st * m2 - 0.12 * k1 * np.exp(-(e1 / 0.035) ** 2) - 0.22 * k2 * m2 * np.exp(-(e2 / 0.04) ** 2) + 0.018 * bruit(x * 7, y * 7, z * 7, g + 60) + 0.04 * bruit(x * 2.3, y * 2.3, z * 2.3, g + 61)
                D[i, j, k] = base - o
    return D
# demi-tailles, forme (4 : une boîte ronde), force des cassures (grandes, moyennes, petites), strates, inclinaison
MOULES = [("pan", (3.4, 4.0, 1.7, 5.0, 0.72, 0.30, 0.07, 0.10, 0.14), 3), ("pan", (2.5, 4.6, 1.6, 4.0, 0.70, 0.30, 0.07, 0.07, 0.10), 12), ("pan", (4.2, 2.7, 1.6, 5.0, 0.66, 0.30, 0.07, 0.15, 0.18), 27), ("pan", (3.0, 3.4, 1.8, 3.6, 0.80, 0.32, 0.07, 0.09, 0.12), 44), ("bloc", (1.55, 1.10, 1.35, 2.6, 0.40, 0.17, 0.05, 0.05, 0.0), 55), ("bloc", (1.25, 1.45, 1.2, 2.4, 0.38, 0.17, 0.05, 0.03, 0.0), 69), ("bloc", (1.9, 0.80, 1.5, 2.9, 0.34, 0.16, 0.05, 0.08, 0.0), 84)]
FINESSES = {"pan": (13000, 4200, 1100), "bloc": (6000, 1900, 520)}
def lire(D, o, pas, p):
    from scipy.ndimage import map_coordinates as mc
    return mc(D, ((p - o) / pas).T, order=1, mode="nearest")
def garder(V, F):  # le plus gros morceau seulement
    from scipy.sparse import coo_matrix; from scipy.sparse.csgraph import connected_components
    n, lab = connected_components(coo_matrix((np.ones(len(F) * 2), (np.r_[F[:, 0], F[:, 1]], np.r_[F[:, 1], F[:, 2]])), shape=(len(V),) * 2)); gros = np.bincount(lab).argmax(); F = F[lab[F[:, 0]] == gros]; u, inv = np.unique(F, return_inverse=True); return V[u], inv.reshape(-1, 3)
sortie, tampons = [], []; pos_ = 0; vues = []
for nom, P, g in MOULES:
    t = time.time(); pas = 0.055 if nom == "pan" else 0.030; m = 1.3 if nom == "pan" else 0.7; X, Y, Z = [np.arange(-q - m, q + m + pas, pas) for q in (P[0], P[1], P[2] + P[8] * P[1])]; D = champ(X, Y, Z, np.array(P), g); o = np.array([X[0], Y[0], Z[0]]); from scipy.ndimage import gaussian_filter
    D = gaussian_filter(D, 0.9); boite = np.maximum(np.maximum(np.abs(X)[:, None, None] - X.max() + 0.22, np.abs(Y)[None, :, None] - Y.max() + 0.22), np.abs(Z)[None, None, :] - Z.max() + 0.22); D = np.maximum(D, boite)
    def tailler(D, pas_):
        V, F, _, _ = marching_cubes(D, 0.0, spacing=(pas,) * 3, step_size=pas_); V = V + o; V, F = garder(V, F); T = V[F]; return (V, F) if np.einsum('ij,ij->i', T[:, 0], np.cross(T[:, 1], T[:, 2])).sum() > 0 else (V, F[:, ::-1])  # les faces regardent dehors
    Dl = gaussian_filter(D, 2.0); Dg = gaussian_filter(D, 5.0); lods = []
    for q, but in enumerate(FINESSES[nom]):
        V, F = tailler([D, Dl, Dg][q], [1, 2, 3][q]); v, f = fs.simplify(V.astype(np.float32), F.astype(np.int32), target_count=but, agg=6); v = v.astype(float); d = [D, Dl, Dg][q] if q else gaussian_filter(D, 0.8); e = pas * (1.2 + q); N = np.stack([lire(d, o, pas, v + np.eye(3)[k] * e) - lire(d, o, pas, v - np.eye(3)[k] * e) for k in range(3)], 1); N /= np.linalg.norm(N, axis=1, keepdims=True) + 1e-9
        ao = np.ones(len(v)); 
        for s, w in ((0.10, 0.30), (0.25, 0.30), (0.55, 0.28), (1.1, 0.22)): ao -= w * np.clip(1 - lire(D, o, pas, v + N * s) / s, 0, 1.4)
        ar = np.clip(0.5 + 3.2 * (lire(gaussian_filter(D, 4.0), o, pas, v) - lire(gaussian_filter(D, 0.8), o, pas, v)), 0, 1)  # les arêtes (clair) et les creux
        lo, hi = v.min(0), v.max(0); pq = np.round((v - lo) / (hi - lo) * 65535).astype("<u2"); nq = np.round(N * 127).astype(np.int8); cq = np.stack([np.clip(ao, 0, 1) * 255, ar * 255], 1).round().astype(np.uint8)
        bl = [pq.tobytes(), nq.tobytes(), cq.tobytes(), f.astype("<u2").tobytes()]; bl = [b + b"\0" * (-len(b) % 4) for b in bl]; dep = []; 
        for b in bl: dep.append(pos_); pos_ += len(b); tampons.append(b)
        lods.append({"nv": len(v), "nf": len(f), "lo": lo.round(4).tolist(), "hi": hi.round(4).tolist(), "o": dep})
        if q == 0: vues.append((v, f, N, ao, ar))
    sortie.append({"nom": nom, "lods": lods}); print(nom, g, len(F), "->", [l["nf"] for l in lods], f"{time.time() - t:.1f} s", flush=True)
tete = json.dumps({"moules": sortie}, separators=(",", ":")).encode(); tete += b" " * (-len(tete) % 4); brut = struct.pack("<I", len(tete)) + tete + b"".join(tampons); z = gzip.compress(brut, 9, mtime=0); dest = sys.argv[1] if len(sys.argv) > 1 else f"{S}/rochers.binz"; open(dest, "wb").write(z); print(dest, len(z) // 1024, "Ko")
# ---------- pour voir : un petit rendu par points
from PIL import Image
W = 460; im = np.zeros((W * 2, W * 4, 3), np.uint8) + 40
for i, (v, f, N, ao, ar) in enumerate(vues):
    A = np.zeros((W, W)) - 1e9; I = np.zeros((W, W, 3)) + 0.16; ang = 0.5; R = np.array([[np.cos(ang), 0, -np.sin(ang)], [0, 1, 0], [np.sin(ang), 0, np.cos(ang)]]); T = v[f]; b = np.random.default_rng(1).dirichlet((1, 1, 1), (len(f), 60)); aire = np.linalg.norm(np.cross(T[:, 1] - T[:, 0], T[:, 2] - T[:, 0]), axis=1); p = np.einsum("nsk,nkc->nsc", b, T).reshape(-1, 3) @ R.T; n = np.einsum("nsk,nkc->nsc", b, N[f]).reshape(-1, 3) @ R.T; c = np.einsum("nsk,nk->ns", b, ao[f]).ravel(); a2 = np.einsum("nsk,nk->ns", b, ar[f]).ravel(); sc = W / (max(np.ptp(v[:, 0]), np.ptp(v[:, 1])) * 1.15)
    x = (p[:, 0] * sc + W / 2).astype(int); y = (W / 2 - p[:, 1] * sc).astype(int); ok = (x >= 0) & (x < W) & (y >= 0) & (y < W); o = np.argsort(p[:, 2]); o = o[ok[o]]; l = np.clip(n @ np.array([0.5, 0.65, 0.57]), 0, 1) * 0.85 + 0.2; col = (l * np.clip(c, 0, 1) * (0.7 + 0.6 * a2))[:, None] * np.array([0.82, 0.76, 0.68]); I[y[o], x[o]] = col[o]; im[(i // 4) * W:(i // 4 + 1) * W, (i % 4) * W:(i % 4 + 1) * W] = np.uint8(np.clip(I, 0, 1) * 255)
Image.fromarray(im).save(f"{S}/apercu-rochers.png")
