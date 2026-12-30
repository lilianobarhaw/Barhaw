# LES GÉANTS DE L'ÎLE : les aiguilles de roche plantées dans la mer, la grande arche, et le vieux banian (son tronc, ses racines, ses
# branches). Taillés dans une vraie matière comme les rochers (rochers.py), puis allégés en trois finesses. Le fichier dit aussi où l'on
# se cogne (des cylindres, étage par étage) et, pour l'arbre, où finissent les branches : c'est là que le site accroche le feuillage.
#   python3 geants.py  →  modeles/ile/geants.binz et un aperçu
import numpy as np, numba as nb, json, gzip, struct, os, sys, time
from skimage.measure import marching_cubes
from scipy.ndimage import gaussian_filter, map_coordinates
import fast_simplification as fs
ICI = os.path.dirname(os.path.abspath(__file__)); S = os.environ.get("ILE_SORTIES", os.path.join(ICI, "..", "sorties")); os.makedirs(S, exist_ok=True); MOD = os.path.join(ICI, "..", "..", "modeles", "ile")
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
def facette(x, y, z, g, pente):
    i, j, k = int(np.floor(x)), int(np.floor(y)), int(np.floor(z)); d1 = d2 = 9.0; v = 0.0
    for c in range(-1, 2):
        for b in range(-1, 2):
            for a in range(-1, 2):
                I, J, K = i + a, j + b, k + c; px, py, pz = I + 0.12 + 0.76 * ha(I, J, K, g), J + 0.12 + 0.76 * ha(I, J, K, g + 1), K + 0.12 + 0.76 * ha(I, J, K, g + 2); dx, dy, dz = x - px, y - py, z - pz; d = (dx * dx + dy * dy + dz * dz) ** 0.5
                if d < d1: d2 = d1; d1 = d; v = ha(I, J, K, g + 3) - 0.5 + pente * (dx * (ha(I, J, K, g + 4) - 0.5) + dy * (ha(I, J, K, g + 5) - 0.5) + dz * (ha(I, J, K, g + 6) - 0.5)) * 2
                elif d < d2: d2 = d
    return v, d2 - d1
@nb.njit
def lisse(a, b, x):
    t = min(1.0, max(0.0, (x - a) / (b - a))); return t * t * (3 - 2 * t)
# la peau de la roche : de grandes cassures debout, des strates, des cannelures creusées par la pluie, de petites fissures
@nb.njit
def roche(x, y, z, g, bas):
    n1 = bruit(x * 0.21, y * 0.16, z * 0.21, g); n2 = bruit(x * 0.21 + 9.1, y * 0.16, z * 0.21 + 4.0, g + 20); n3 = bruit(x * 0.21, y * 0.16 + 6.0, z * 0.21 - 3.0, g + 40); qx, qy, qz = x + 0.9 * n1, y + 0.5 * n2, z + 0.9 * n3
    f1, e1 = facette(qx * 0.20, qy * 0.085, qz * 0.20, g + 100, 0.45); f2, e2 = facette(qx * 0.46, qy * 0.23, qz * 0.46, g + 200, 0.5); f3, e3 = facette(qx * 1.15, qy * 0.80, qz * 1.15, g + 300, 0.55)
    m2 = 0.35 + 0.65 * min(1.0, max(0.0, 0.5 + 1.3 * bruit(x * 0.28, y * 0.28, z * 0.28, g + 80))); m3 = min(1.0, max(0.0, 0.4 + 1.4 * bruit(x * 0.4, y * 0.4, z * 0.4, g + 90)))
    s = qy * 0.30 + 0.6 * n1; s = s - np.floor(s); st = (s if s < 0.88 else (1 - s) / 0.12 * 0.88) - 0.44
    can = abs(bruit(qx * 0.95, qy * 0.07, qz * 0.95, g + 400)); can = (1 - min(1.0, can / 0.33)) ** 2 * lisse(3.0, 9.0, y)
    return 2.3 * f1 + 0.95 * m2 * f2 + 0.26 * m3 * f3 + 0.75 * st * m2 - 0.42 * can - 0.35 * np.exp(-(e1 / 0.04) ** 2) - 0.20 * m2 * np.exp(-(e2 / 0.045) ** 2) + 0.05 * bruit(x * 3.1, y * 3.1, z * 3.1, g + 60) + 0.13 * bruit(x * 1.1, y * 1.1, z * 1.1, g + 61)
@nb.njit(parallel=True)
def aiguille(X, Y, Z, H, R, g, pen):  # une aiguille : creusée au ras de l'eau, ventrue, une tête un peu plate où la terre tient
    D = np.empty((len(X), len(Y), len(Z)), np.float32)
    for i in nb.prange(len(X)):
        for j in range(len(Y)):
            y = Y[j]; u = y / H
            for k in range(len(Z)):
                x, z = X[i] - pen * y * 0.10 - 1.1 * bruit(y * 0.10, 3.0, 0.0, g + 7), Z[k] - 1.1 * bruit(y * 0.10, 0.0, 5.0, g + 8); a = np.arctan2(z, x); ova = 1 + 0.16 * np.cos(2 * a + 0.06 * y + g) + 0.08 * np.cos(3 * a - 0.05 * y)
                r = R * ova * (0.80 + 0.17 * np.sin(3.1 * u + 0.6) + 0.13 * bruit(y * 0.13, 7.0, 0.0, g + 9) - 0.21 * np.exp(-((y - 1.1) / 1.7) ** 2) + 0.55 * lisse(-2.0, -8.0, y)); d = (x * x + z * z) ** 0.5
                cote = d - r; haut = y - H + 0.05 * d * d / R - 0.9 * bruit(x * 0.35, 0.0, z * 0.35, g + 11); base = max(cote, haut) if cote * haut < 0 or cote < -2.2 or haut < -2.2 else (max(cote + 1.6, 0.0) ** 2 + max(haut + 1.6, 0.0) ** 2) ** 0.5 - 1.6
                q = roche(X[i], y, Z[k], g, 0.0) if base < 4.0 and base > -4.0 else 0.0; D[i, j, k] = base - q * (0.35 + 0.65 * lisse(H + 0.5, H - 3.5, y))
    return D
@nb.njit(parallel=True)
def arche(X, Y, Z, W, H, g):  # une arche : deux piles inégales, un pont épais entre elles, une fenêtre haute
    D = np.empty((len(X), len(Y), len(Z)), np.float32)
    for i in nb.prange(len(X)):
        for j in range(len(Y)):
            for k in range(len(Z)):
                x, y, z = X[i], Y[j], Z[k] - 1.2 * np.sin(X[i] * 0.09); u = x / (W * 0.5); dessus = H * (1 - 0.30 * abs(u) ** 2.2) + 1.4 * bruit(x * 0.10, 1.0, 0.0, g + 5) + 2.2 * lisse(0.45, 0.8, u) * 1.0
                ep = 5.4 + 2.2 * lisse(H * 0.75, 0.0, y) + 1.2 * bruit(x * 0.12, y * 0.12, 0.0, g + 6) - 1.3 * np.exp(-((y - 1.1) / 1.7) ** 2) + 2.4 * lisse(-2.0, -8.0, y); lar = W * 0.5 * (1.0 - 0.10 * lisse(H, H * 0.3, y) + 0.12 * lisse(-1.0, -8.0, y)) + 1.0 * bruit(0.0, y * 0.14, 9.0, g + 12)
                plein = max(max(abs(z) - ep, abs(x) - lar), y - dessus); a, b = W * 0.285, H * 0.72; tx, ty = (x + W * 0.035) / a, (y + 2.0) / b; vide = ((abs(tx) ** 2.3 + (max(ty, 0.0)) ** 2.3) ** (1 / 2.3) - 1) * min(a, b) * 0.9
                base = max(plein, -vide); q = roche(x, y, Z[k], g, 0.0) if base < 4.0 and base > -4.0 else 0.0; D[i, j, k] = base - 0.86 * q
    return D
# ---------- le banian : des tubes qui se fondent les uns dans les autres
@nb.njit(parallel=True)
def arbre(X, Y, Z, T, g):
    D = np.empty((len(X), len(Y), len(Z)), np.float32); n = len(T)
    for i in nb.prange(len(X)):
        vus = np.empty(n, np.int64)
        for j in range(len(Y)):
            x, y = X[i], Y[j]; m = 0
            for t in range(n):
                R = max(T[t, 6], T[t, 7]) * 1.6 + 3.2
                if min(T[t, 0], T[t, 3]) - R < x < max(T[t, 0], T[t, 3]) + R and min(T[t, 1], T[t, 4]) - R < y < max(T[t, 1], T[t, 4]) + R: vus[m] = t; m += 1
            for k in range(len(Z)):
                z = Z[k]; tw = 0.0; d = 3.0
                for q in range(m):
                    t = vus[q]; ax, ay, az = T[t, 0], T[t, 1], T[t, 2]; bx, by, bz = T[t, 3] - ax, T[t, 4] - ay, T[t, 5] - az; l2 = bx * bx + by * by + bz * bz + 1e-9; s = min(1.0, max(0.0, ((x - ax) * bx + (y - ay) * by + (z - az) * bz) / l2)); ex, ey, ez = x - ax - bx * s, y - ay - by * s, z - az - bz * s; ra = T[t, 6] + (T[t, 7] - T[t, 6]) * s; pl = T[t, 8]
                    if pl > 0: # une racine en planche : haute et mince
                        e = ((ex * ex + ez * ez) / (1.0) + (ey / pl) ** 2) ** 0.5 - ra
                    else: e = (ex * ex + ey * ey + ez * ez) ** 0.5 - ra
                    f = 0.55 * min(1.0, ra * 1.2); h = max(f - abs(d - e), 0.0) / f; d = min(d, e) - h * h * f * 0.25
                if d < 2.0: # l'écorce : de longues côtes torses, des noeuds
                    a = np.arctan2(z, x); c1 = 1 - abs(bruit(x * 0.9 + 0.12 * y, y * 0.11, z * 0.9 - 0.10 * y, g)); c2 = 1 - abs(bruit(x * 2.3, y * 0.30, z * 2.3, g + 3)); d -= 0.26 * (c1 ** 3 - 0.35) + 0.085 * (c2 ** 3 - 0.35) + 0.22 * bruit(x * 0.45, y * 0.22, z * 0.45, g + 5) * lisse(16.0, 4.0, y)
                D[i, j, k] = d
    return D
def banian(g=5):
    r = np.random.default_rng(g); T, bouts, piliers, nids = [], [], [], []; v = np.array
    def tube(P, R, pl=0.0):
        for a, b, ra, rb in zip(P[:-1], P[1:], R[:-1], R[1:]): T.append([*a, *b, ra, rb, pl])
    # le tronc : plusieurs troncs soudés, qui tournent un peu
    for c in range(6):
        a0 = c / 6 * 2 * np.pi + r.uniform(-.2, .2); H = np.linspace(-1.5, 17.5, 12); P = [v([np.cos(a0 + h * .05) * (2.35 - .055 * h), h, np.sin(a0 + h * .05) * (2.35 - .055 * h)]) for h in H]; tube(P, [1.80 - .040 * max(h, 0) for h in H])
    tube([v([0, h, 0]) for h in (-1.5, 6, 12, 18)], [2.9, 2.5, 2.0, 1.6])
    # les racines : des planches qui descendent, puis des serpents qui courent sur le sol
    for c in range(11):
        a = c / 11 * 2 * np.pi + r.uniform(-.15, .15); L = r.uniform(7.5, 12.5); n = 8; P, R, w = [], [], r.uniform(-.35, .35); h0 = r.uniform(3.0, 5.6)
        for k in range(n + 1): u = k / n; rr = 2.9 + L * u; b = a + w * u + .10 * np.sin(u * 7 + c); P.append(v([np.cos(b) * rr, h0 * (1 - u) ** 2.9 - .10 - .75 * u, np.sin(b) * rr])); R.append(.66 * (1 - u) ** .6 + .18)
        tube(P, R, 1.9)
        if r.random() < .8: b = a + w + r.uniform(.2, .5) * r.choice([-1, 1]); Q = P[4]; tube([Q, Q + v([np.cos(b) * 2, -.5, np.sin(b) * 2]), Q + v([np.cos(b) * 4.6, -1.1, np.sin(b) * 4.6])], [.36, .26, .12])
    # les grandes branches : elles montent, s'écartent, puis se partagent
    for c in range(9):
        a = c / 9 * 2 * np.pi + r.uniform(-.2, .2); y0 = 11.0 + 6.5 * ((c * 4) % 9) / 9; L = r.uniform(12.5, 18.5); mont = r.uniform(7.0, 14.5); n = 9; P, R, w = [], [], r.uniform(-.5, .5)
        for k in range(n + 1): u = k / n; rr = 1.2 + L * u; b = a + w * u * u + .12 * np.sin(u * 6 + c * 2); P.append(v([np.cos(b) * rr, y0 + mont * (u ** 1.25) + .7 * np.sin(u * 5 + c), np.sin(b) * rr])); R.append(1.28 * (1 - u) ** .8 + .34)
        tube(P, R); bouts.append([*P[-1], 1.25, a])
        for f in range(3): # des branches plus petites
            k = int(r.integers(3, 8)); q = P[k]; b = a + r.uniform(.5, 1.25) * r.choice([-1, 1]); l = r.uniform(5.0, 9.0); m = r.uniform(1.5, 5.5); Q = [q + v([np.cos(b) * l * u, m * u + .5 * np.sin(u * 4), np.sin(b) * l * u]) for u in np.linspace(0, 1, 5)]; tube(Q, np.linspace(R[k] * .55, .20, 5)); bouts.append([*Q[-1], r.uniform(.85, 1.1), b])
        if c % 9 != 4: # ses racines d'en haut touchent le sol et deviennent des piliers
            k = int(r.integers(5, 8)); q = P[k]; x, z = q[0] + r.uniform(-.6, .6), q[2] + r.uniform(-.6, .6); ra = r.uniform(.34, .58); H = np.linspace(q[1], -1.6, 9); tube([v([x + .22 * np.sin(h * .5 + c), h, z + .22 * np.cos(h * .4 + c)]) if i else q for i, h in enumerate(H)], [ra * .7] + [ra * (1 + .5 * np.exp(-max(h, 0) / 1.6)) for h in H[1:]]); piliers.append([x, z, ra * 1.15, float(q[1])])
            for e in range(2): x2, z2 = x + r.uniform(-.9, .9), z + r.uniform(-.9, .9); tube([q, v([x2, q[1] * .5, z2]), v([x2 + r.uniform(-.4, .4), -1.2, z2])], [.16, .13, .20])
    H = np.linspace(17.5, 27, 6); P = [v([.9 * np.sin(h * .3), h, .9 * np.cos(h * .27)]) for h in H]; tube(P, np.linspace(1.5, .55, 6)); bouts.append([*P[-1], 1.45, 0.0])
    for f in range(4): b = f * 1.57 + .4; q = P[3 + f % 2]; Q = [q + v([np.cos(b) * 7 * u, 5.5 * u, np.sin(b) * 7 * u]) for u in np.linspace(0, 1, 5)]; tube(Q, np.linspace(.62, .22, 5)); bouts.append([*Q[-1], 1.15, b])
    return np.array(T, float), bouts, piliers
def lire(D, o, pas, p): return map_coordinates(D, ((p - o) / pas).T, order=1, mode="nearest")
def garder(V, F):
    from scipy.sparse import coo_matrix; from scipy.sparse.csgraph import connected_components
    n, lab = connected_components(coo_matrix((np.ones(len(F) * 2), (np.r_[F[:, 0], F[:, 1]], np.r_[F[:, 1], F[:, 2]])), shape=(len(V),) * 2)); gros = np.bincount(lab).argmax(); F = F[lab[F[:, 0]] == gros]; u, inv = np.unique(F, return_inverse=True); return V[u], inv.reshape(-1, 3)
def etages(D, X, Y, Z, y0, y1, h):  # où l'on se cogne : un cylindre par étage
    l = []
    for y in np.arange(y0, y1, h):
        j = (Y >= y) & (Y < y + h); m = (D[:, j, :] < 0).mean(1) > .5; ix, iz = np.nonzero(m)
        if len(ix) > 3: x, z = X[ix], Z[iz]; cx, cz = x.mean(), z.mean(); l.append([round(float(v), 2) for v in (cx, y, cz, (len(ix) * (X[1] - X[0]) ** 2 / np.pi) ** .5, h)])
    return l
SORTIE, TAMPONS, VUES = [], [], []; POS = 0
def mouler(nom, D, X, Y, Z, buts, plus={}, coupe=None):
    global POS
    t = time.time(); pas = X[1] - X[0]; o = np.array([X[0], Y[0], Z[0]]); D = gaussian_filter(D, .8); B = np.ones_like(D) * -9
    for a, ax in ((X, (slice(None), None, None)), (Y, (None, slice(None), None)), (Z, (None, None, slice(None)))): B = np.maximum(B, (np.maximum(a[0] - a, a - a[-1]) + pas * 2)[ax])
    D = np.maximum(D, B); flous = [D, gaussian_filter(D, 1.6), gaussian_filter(D, 3.2)]; lods = []
    for q, but in enumerate(buts):
        d = flous[q]; V, F, _, _ = marching_cubes(d, 0.0, spacing=(pas,) * 3, step_size=[1, 1, 2][q]); V = V + o; V, F = garder(V, F); T = V[F]
        if np.einsum('ij,ij->i', T[:, 0], np.cross(T[:, 1], T[:, 2])).sum() < 0: F = F[:, ::-1]
        v, f = fs.simplify(V.astype(np.float32), F.astype(np.int32), target_count=but, agg=5); v = v.astype(float); e = pas * (1.1 + q); N = np.stack([lire(d, o, pas, v + np.eye(3)[k] * e) - lire(d, o, pas, v - np.eye(3)[k] * e) for k in range(3)], 1); N /= np.linalg.norm(N, axis=1, keepdims=True) + 1e-9
        ao = np.ones(len(v))
        for s, w in ((.35, .26), (.9, .28), (2.0, .26), (3.6, .20)): ao -= w * np.clip(1 - lire(D, o, pas, v + N * s) / s, 0, 1.4)
        ar = np.clip(.5 + 1.15 * (lire(gaussian_filter(D, 5.0), o, pas, v) - lire(flous[0], o, pas, v)), 0, 1); lo, hi = v.min(0), v.max(0); assert len(v) < 65535, (nom, len(v))
        bl = [np.round((v - lo) / (hi - lo) * 65535).astype("<u2").tobytes(), np.round(N * 127).astype(np.int8).tobytes(), np.stack([np.clip(ao, 0, 1) * 255, ar * 255], 1).round().astype(np.uint8).tobytes(), f.astype("<u2").tobytes()]; bl = [b + b"\0" * (-len(b) % 4) for b in bl]; dep = []
        for b in bl: dep.append(POS); POS += len(b); TAMPONS.append(b)
        lods.append({"nv": len(v), "nf": len(f), "lo": lo.round(4).tolist(), "hi": hi.round(4).tolist(), "o": dep})
        if q == 0: VUES.append((nom, v, f, N, ao, ar))
    SORTIE.append({"nom": nom, "lods": lods, **plus}); print(nom, D.shape, "→", [l["nf"] for l in lods], round(time.time() - t, 1), "s", flush=True)
def main(sortie):
    global POS
    a = lambda x0, x1, p: np.arange(x0, x1 + p, p)
    for n, (H, R, g, pen) in enumerate(((40.0, 6.2, 11, .35), (29.0, 7.4, 23, -.5), (22.0, 4.6, 37, .8))):
        p = .20 if n < 2 else .17; m = R * 1.45 + 3.6 + abs(pen) * 2; X, Y, Z = a(-m, m, p), a(-8.5, H + 2.4, p), a(-m, m, p); D = aiguille(X, Y, Z, H, R, g, pen); mouler("aiguille", D, X, Y, Z, (34000, 9000, 2200), {"haut": H, "corps": etages(D, X, Y, Z, -4, H + 1, 2.0)})
    W, H = 50.0, 27.0; p = .22; X, Y, Z = a(-W * .5 - 5, W * .5 + 5, p), a(-8.5, H + 4.5, p), a(-12, 12, p); D = arche(X, Y, Z, W, H, 71); c = []
    for s in (-1, 1): m = X * s > 0; c += [q for q in etages(D[m], X[m], Y, Z, -4, H * .62, 2.0)]
    pont = [];  # le dessus du pont, par tranches : on peut y marcher
    for x0 in np.arange(-W * .5, W * .5, 2.0):
        i = (X >= x0) & (X < x0 + 2); m = (D[i] < 0).mean(0) > .5; jy, kz = np.nonzero(m)
        if len(jy) > 20: top = Y[jy.max()]; k = m[max(0, jy.max() - 8)]; kz = np.nonzero(k)[0]; col = m[:, kz].any(1); j0 = jy.max(); 
        if len(jy) > 20 and len(kz) > 2:
            bas = top
            while j0 > 0 and m[j0 - 1, (kz.min() + kz.max()) // 2]: j0 -= 1
            bas = Y[j0]; pont.append([round(float(v), 2) for v in (x0 + 1, (top + bas) / 2 - .3, (Z[kz.min()] + Z[kz.max()]) / 2, 1.02, max(.4, (top - bas) / 2 - .3), (Z[kz.max()] - Z[kz.min()]) / 2)])
    mouler("arche", D, X, Y, Z, (52000, 13000, 3200), {"corps": c, "pont": pont})
    T, bouts, piliers = banian(); lim = 24.5; p = .21; X, Y, Z = a(-lim, lim, p), a(-2.0, 38, p), a(-lim, lim, p); D = arbre(X, Y, Z, T, 91); proche = ((X[:, None] ** 2 + Z[None, :] ** 2) < 4.6 ** 2)[:, None, :]; mouler("arbre", D, X, Y, Z, (62000, 15000, 3600), {"corps": etages(np.where(proche, D, 9), X, Y, Z, -1, 17, 2.0), "bouts": [[round(float(v), 2) for v in b] for b in bouts], "piliers": [[round(float(v), 2) for v in q] for q in piliers]})
    tete = json.dumps({"moules": SORTIE}, separators=(",", ":")).encode(); tete += b" " * (-len(tete) % 4); z = gzip.compress(struct.pack("<I", len(tete)) + tete + b"".join(TAMPONS), 9, mtime=0); open(sortie, "wb").write(z); print(sortie, len(z) // 1024, "Ko")
    # ---------- pour voir : un petit rendu par points
    from PIL import Image
    L = 620; im = np.zeros((L, L * len(VUES), 3), np.uint8) + 40
    for i, (nom, v, f, N, ao, ar) in enumerate(VUES):
        A = .5; M = np.array([[np.cos(A), 0, -np.sin(A)], [0, 1, 0], [np.sin(A), 0, np.cos(A)]]); T = v[f]; b = np.random.default_rng(1).dirichlet((1, 1, 1), (len(f), 40)); p = np.einsum("nsk,nkc->nsc", b, T).reshape(-1, 3) @ M.T; n = np.einsum("nsk,nkc->nsc", b, N[f]).reshape(-1, 3) @ M.T; c = np.einsum("nsk,nk->ns", b, ao[f]).ravel(); a2 = np.einsum("nsk,nk->ns", b, ar[f]).ravel(); lo, hi = p.min(0), p.max(0); sc = L / (max(hi[0] - lo[0], hi[1] - lo[1]) * 1.06); mx, my = (lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2
        x = ((p[:, 0] - mx) * sc + L / 2).astype(int); y = (L / 2 - (p[:, 1] - my) * sc).astype(int); ok = (x >= 0) & (x < L) & (y >= 0) & (y < L); o = np.argsort(p[:, 2]); o = o[ok[o]]; l = np.clip(n @ np.array([.5, .65, .57]), 0, 1) * .85 + .2; col = (l * np.clip(c, 0, 1) * (.7 + .6 * a2))[:, None] * np.array([.82, .76, .68]); I = np.zeros((L, L, 3)) + .16; I[y[o], x[o]] = col[o]; im[:, i * L:(i + 1) * L] = np.uint8(np.clip(I, 0, 1) * 255)
    Image.fromarray(im).save(f"{S}/apercu-geants.png")
if __name__ == "__main__": main(sys.argv[1] if len(sys.argv) > 1 else f"{MOD}/geants.binz")
