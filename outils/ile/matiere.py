# LES MATIÈRES : sable, herbe, terre, roche, galets, sous-bois… fabriquées ici, brin par brin et caillou par caillou, et qui se
# répètent sans couture. Chaque matière donne une couleur et un relief (normale + hauteur).
import numpy as np, numba as nb, sys, os
from PIL import Image
from scipy import ndimage as nd
S = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "sorties", "mat"); os.makedirs(S, exist_ok=True); D = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "modeles", "ile", "mat"); os.makedirs(D, exist_ok=True)
N = 2048; u = (np.arange(N) + 0.5) / N; U, V = np.meshgrid(u, u)
lin = lambda *c: np.array([(v / 255) ** 2.2 for v in c]); mix = lambda a, b, t: a * (1 - t) + b * t; lisse = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
def bruit(P, g, x=None, y=None):  # bruit de gradient qui se répète tous les P carreaux
    x = (U if x is None else x) * P; y = (V if y is None else y) * P; rg = np.random.default_rng(g); a = rg.uniform(0, 2 * np.pi, (P, P)); ca, sa = np.cos(a), np.sin(a); i = np.floor(x).astype(int); j = np.floor(y).astype(int); f, h = x - i, y - j; q = lambda t: t * t * t * (t * (t * 6 - 15) + 10); A, B = q(f), q(h)
    G = lambda ii, jj, p, r: ca[jj % P, ii % P] * p + sa[jj % P, ii % P] * r
    return ((G(i, j, f, h) * (1 - A) + G(i + 1, j, f - 1, h) * A) * (1 - B) + (G(i, j + 1, f, h - 1) * (1 - A) + G(i + 1, j + 1, f - 1, h - 1) * A) * B) * 1.5
def fbm(P, g, o=6, k=0.5, x=None, y=None):
    s = 0; a = 1; n = 0
    for i in range(o): s = s + a * bruit(P * 2 ** i, g + i, x, y); n += a; a *= k
    return s / n
@nb.njit(parallel=True, fastmath=True, cache=True)
def _cel(x, y, P, px, py, n):  # les deux points les plus proches, leur numéro
    H, W = x.shape; d1 = np.empty((H, W)); d2 = np.empty((H, W)); q = np.empty((H, W), np.int32); ex = np.empty((H, W)); ey = np.empty((H, W))
    for j in nb.prange(H):
        for i in range(W):
            a = x[j, i] * P; b = y[j, i] * P; ia = int(np.floor(a)); ib = int(np.floor(b)); m1 = m2 = 1e9; k = 0; vx = vy = 0.0
            for dj in range(-2, 3):
                for di in range(-2, 3):
                    ci, cj = (ia + di) % P, (ib + dj) % P; r = cj * P + ci; dx = ia + di + px[r] - a; dy = ib + dj + py[r] - b; d = dx * dx + dy * dy
                    if d < m1: m2 = m1; m1 = d; k = r; vx = dx; vy = dy
                    elif d < m2: m2 = d
            d1[j, i] = m1 ** 0.5; d2[j, i] = m2 ** 0.5; q[j, i] = k; ex[j, i] = vx; ey[j, i] = vy
    return d1, d2, q, ex, ey
def cellules(P, g, x=None, y=None, jeu=1.0): r = np.random.default_rng(g); return _cel(U if x is None else x, V if y is None else y, P, 0.5 + jeu * (r.random(P * P) - 0.5), 0.5 + jeu * (r.random(P * P) - 0.5), P * P)
# poser des milliers d'objets les uns sur les autres (le plus haut se voit) : 0 galet, 1 brin, 2 feuille, 3 brindille
@nb.njit(fastmath=True, cache=True)
def poser(H, I, A, B, T, g):
    N = H.shape[0]
    for k in range(T.shape[0]):
        x, y, a, L, l, z, h, forme, cour, gr = T[k]; ca, sa = np.cos(a), np.sin(a); R = int(L * N * (1 + abs(cour)) + l * N) + 2; X, Y = int(x * N), int(y * N)
        for dj in range(-R, R + 1):
            for di in range(-R, R + 1):
                p = (di * ca + dj * sa) / N; q = (-di * sa + dj * ca) / N; zz = -1e9; s = t = 0.0
                if forme == 0:
                    s = p / L; t = q / l; an = np.arctan2(t, s); rr = (abs(s) ** 2.3 + abs(t) ** 2.3) ** (1 / 2.3) * (1 + 0.09 * np.sin(an * 2 + gr) + 0.06 * np.sin(an * 3 + gr * 2.7) + 0.035 * np.sin(an * 5 + gr * 1.3))
                    if rr < 1: zz = z + h * (1 - rr ** 2.6) ** 0.62
                    s = rr
                elif forme == 1:
                    s = p / L
                    if 0 <= s <= 1:
                        q -= cour * L * s * s; w = l * (1 - s) ** 0.7 * min(1.0, 0.55 + 4 * s); t = q / max(w, 1e-9)
                        if abs(t) < 1: zz = z + h * (0.15 + 0.95 * s - 0.5 * s * s) - 0.10 * h * abs(t)
                elif forme == 2:
                    s = p / L * 0.5 + 0.5
                    if 0 <= s <= 1:
                        q -= cour * L * (s - 0.5) ** 2; w = l * (np.sin(np.pi * s ** 0.8) ** 0.85) * (1 + 0.10 * np.sin(s * 34 + gr)); t = q / max(w, 1e-9)
                        if abs(t) < 1: zz = z + h * (abs(t) * 0.55 + 0.22 * np.sin(s * 5 + gr) + 0.05 * np.sin(s * 40 + abs(t) * 9))
                else:
                    s = p / L * 0.5 + 0.5
                    if 0 <= s <= 1:
                        q -= cour * L * np.sin(s * 5 + gr) * 0.12; t = q / l
                        if abs(t) < 1: zz = z + h * (1 - t * t) ** 0.5
                if zz > -1e8:
                    J, Q = (Y + dj) % N, (X + di) % N
                    if zz > H[J, Q]: H[J, Q] = zz; I[J, Q] = k; A[J, Q] = s; B[J, Q] = t
def objets(H, n, g, L, l, z, h, forme, cour=0.0, angle=None):
    r = np.random.default_rng(g); I = np.full((N, N), -1, np.int32); A = np.zeros((N, N)); B = np.zeros((N, N)); f = lambda v: r.uniform(v[0], v[1], n) if isinstance(v, tuple) else np.full(n, float(v)); lo = f(L); T = np.c_[r.random(n), r.random(n), r.uniform(0, 2 * np.pi, n) if angle is None else r.normal(angle[0], angle[1], n), lo, f(l) * (lo / np.mean(lo)) ** 0.6 if forme == 0 else f(l), f(z), f(h), np.full(n, forme), r.normal(0, 1, n) * cour, r.uniform(0, 6.28, n)]
    if forme == 0: T[:, 6] *= lo / np.mean(lo)
    poser(H, I, A, B, T, g); return I, A, B, r
def finir(nom, col, H, larg, rug, force=1.0, sat=1.0, ao=1.0):  # col : couleur linéaire ; H : hauteur en mètres ; larg : taille en mètres
    m = 1024; red = lambda a: a.reshape(m, 2, m, 2, *a.shape[2:]).mean((1, 3)); px = larg / N; f = lambda s: nd.gaussian_filter(H, s, mode="wrap"); creux = np.clip(1 - ao * (np.clip((f(5) - H) / (px * 9), 0, 1) * 0.34 + np.clip((f(18) - H) / (px * 26), 0, 1) * 0.36 + np.clip((f(50) - H) / (px * 60), 0, 1) * 0.26), 0.12, 1)
    gx = (np.roll(H, -1, 1) - np.roll(H, 1, 1)) / (2 * px) * force; gy = (np.roll(H, -1, 0) - np.roll(H, 1, 0)) / (2 * px) * force; l = np.sqrt(gx * gx + gy * gy + 1); n = np.dstack([-gx / l, -gy / l]); n = red(n)
    col = red(np.clip(col * (0.55 + 0.45 * creux[..., None]), 0, 1)); h = red(H); a, b = np.percentile(h, 0.5), np.percentile(h, 99.5); h = np.clip((h - a) / (b - a), 0, 1); g = col.mean(2, keepdims=True); col = np.clip(g + (col - g) * sat, 0, 1); ro = red(np.broadcast_to(rug, (N, N)).astype(float)); cr = red(creux)
    C = Image.fromarray(np.uint8(np.round(col ** (1 / 2.2) * 255))); M = Image.fromarray(np.uint8(np.round(np.dstack([n[..., 0] * 0.5 + 0.5, n[..., 1] * 0.5 + 0.5, h]) * 255))); K = Image.fromarray(np.uint8(np.round(np.dstack([cr, ro, h]) * 255)))
    C.save(f"{D}/{nom}-c.avif", quality=70, subsampling="4:2:0", speed=4); M.save(f"{D}/{nom}-n.avif", quality=62 if nom in ("herbe", "sousbois", "sable", "chaume") else 74, subsampling="4:4:4", speed=4); K.save(f"{D}/{nom}-r.avif", quality=62, subsampling="4:2:0", speed=4)
    # un aperçu éclairé de côté
    L = np.array([-0.55, -0.5, 0.67]); L /= np.linalg.norm(L); nz = np.sqrt(np.clip(1 - (n ** 2).sum(2), 0, 1)); e = np.clip(n[..., 0] * L[0] + n[..., 1] * L[1] + nz * L[2], 0, 1); ap = np.clip(col * (e * 1.5 + 0.28 * cr)[..., None], 0, 1) ** (1 / 2.2); Image.fromarray(np.uint8(ap * 255)).save(f"{S}/{nom}.jpg", quality=88)
    print(nom, [os.path.getsize(f"{D}/{nom}-{k}.avif") // 1024 for k in "cnr"], "Ko", "relief", round(float(b - a), 4), "m", flush=True)
MAT = {}
def matiere(f): MAT[f.__name__] = f; return f
@matiere
def sable():
    w = 0.035 * fbm(3, 1, 3) + 0.012 * fbm(9, 5, 3); p = (V + w + 0.10 * np.sin(2 * np.pi * U) * 0) * 21 + 1.1 * fbm(2, 8, 3); s = 0.5 + 0.5 * np.sin(2 * np.pi * p + 0.55 * np.sin(2 * np.pi * p)); am = lisse(-0.35, 0.5, fbm(2, 12, 3)); H = 0.0065 * s * (0.25 + 0.75 * am) + 0.012 * fbm(3, 20, 5) + 0.0009 * np.random.default_rng(1).normal(0, 1, (N, N))
    H0 = H.copy(); I, A, B, r = objets(H, 520, 3, (0.002, 0.0075), (0.0018, 0.005), (-0.004, 0.004), (0.004, 0.011), 0); col = np.broadcast_to(lin(219, 196, 158), (N, N, 3)) * (1 + 0.10 * fbm(4, 30, 5) + 0.05 * (s - 0.5))[..., None]; g = np.random.default_rng(2).normal(0, 1, (N, N)); col = col * (1 + 0.085 * nd.gaussian_filter(g, 0.6) / 0.45)[..., None]; col = mix(col, lin(150, 118, 86) * np.ones(3), (np.random.default_rng(4).random((N, N)) > 0.988)[..., None] * 0.6); k = I >= 0; pal = np.array([lin(236, 226, 210), lin(170, 150, 130), lin(120, 108, 98), lin(214, 170, 140), lin(245, 240, 232)])[r.integers(0, 5, 520)]; col[k] = pal[I[k]] * (0.86 + 0.14 * (1 - A[k]))[:, None]
    finir("sable", col, H, 2.0, np.where(k, 0.5, 0.9), 1.0)
@matiere
def herbe():
    H = 0.012 * fbm(5, 40, 5); b = lisse(-0.4, 0.5, fbm(4, 41, 4)); I, A, B, r = objets(H, 30000, 7, (0.016, 0.050), (0.0008, 0.0017), (-0.006, 0.012), (0.010, 0.040), 1, 0.35); n = 30000; t = r.random(n); base = np.array([lin(74, 104, 38), lin(94, 122, 44), lin(60, 92, 40), lin(128, 138, 62), lin(168, 156, 92)])[np.searchsorted([0.34, 0.66, 0.86, 0.95], t)] * r.uniform(0.75, 1.25, n)[:, None]
    col = np.broadcast_to(lin(66, 52, 34), (N, N, 3)) * (1 + 0.4 * fbm(16, 44, 4))[..., None]; k = I >= 0; s = A[k]; col[k] = base[I[k]] * (0.30 + 0.95 * s - 0.12 * np.abs(B[k]))[:, None]; col *= (0.86 + 0.24 * b)[..., None]
    finir("herbe", col, H, 1.6, 0.82, 0.8)
@matiere
def terre():
    H = 0.020 * fbm(3, 50, 6, 0.52) + 0.0035 * fbm(40, 57, 3); d1, d2, q, _, _ = cellules(9, 58, U + 0.02 * fbm(6, 59, 3), V + 0.02 * fbm(6, 60, 3)); fis = lisse(0.05, 0.0, d2 - d1) * lisse(0.0, 0.4, fbm(3, 61, 3)); H -= 0.005 * fis; col = np.broadcast_to(lin(126, 104, 80), (N, N, 3)) * (1 + 0.38 * fbm(4, 62, 6))[..., None]; col = mix(col, np.ones(3) * lin(152, 134, 110), lisse(0.05, 0.5, fbm(3, 66, 4))[..., None] * 0.6); col *= (1 - 0.45 * fis)[..., None]; col *= (1 + 0.10 * np.random.default_rng(9).normal(0, 1, (N, N)))[..., None]
    for n, g, L, z, h in ((1600, 11, (0.0015, 0.004), (-0.002, 0.012), (0.004, 0.008)), (420, 12, (0.004, 0.012), (-0.006, 0.008), (0.010, 0.020)), (46, 13, (0.014, 0.024), (-0.014, 0.0), (0.026, 0.044))):
        I, A, B, r = objets(H, n, g, L, (L[0] * 0.75, L[1] * 0.72), z, h, 0); k = I >= 0; pal = np.array([lin(150, 134, 116), lin(118, 104, 90), lin(172, 156, 134), lin(134, 112, 90), lin(98, 92, 88)])[r.integers(0, 5, n)] * r.uniform(0.8, 1.2, n)[:, None]; col[k] = pal[I[k]] * (0.80 + 0.20 * (1 - A[k] ** 3))[:, None] * (1 + 0.18 * fbm(32, 70, 4))[k][:, None]
    finir("terre", col, H, 2.0, 0.93, 1.0)
@matiere
def roche():
    x, y = U + 0.045 * fbm(3, 80, 6), V + 0.030 * fbm(4, 85, 6); H = 0.16 * fbm(2, 88, 8, 0.56)
    for P, a, g in ((3, 0.150, 90), (6, 0.080, 91), (13, 0.038, 92), (29, 0.016, 93), (61, 0.007, 94)):  # des éclats : chacun a sa pente, le plus haut l'emporte
        d1, d2, q, ex, ey = cellules(P, g, x, y); r = np.random.default_rng(g + 50); h1 = r.uniform(-0.5, 0.5, P * P)[q] + r.normal(0, 0.8, P * P)[q] * ex + r.normal(0, 0.8, P * P)[q] * ey; H = H + a * h1 * lisse(0.0, 0.16, d2 - d1)
    st = fbm(2, 95, 5); w = V * 6 + 1.6 * st; ma = np.abs((w % 1) - 0.5) * 2; H = nd.gaussian_filter(H, 1.2, mode="wrap") + 0.030 * lisse(0.15, 0.6, ma) * lisse(-0.15, 0.35, fbm(2, 97, 4)) + 0.010 * fbm(20, 96, 6, 0.62) + 0.004 * fbm(70, 98, 4, 0.6)
    cr = np.clip((nd.gaussian_filter(H, 14, mode="wrap") - H) * 26, -1, 1); c = fbm(3, 100, 7, 0.6); col = mix(lin(146, 136, 124) * np.ones((N, N, 3)), lin(104, 95, 86) * np.ones(3), lisse(-0.35, 0.45, c)[..., None]); col = mix(col, lin(166, 138, 104) * np.ones(3), (lisse(0.05, 0.6, fbm(4, 104, 6)) * 0.45)[..., None]); col *= (1 + 0.24 * fbm(24, 108, 6, 0.65) - 0.34 * np.clip(cr, 0, 1) + 0.16 * np.clip(-cr, 0, 1))[..., None]
    li = lisse(0.26, 0.40, fbm(12, 112, 5, 0.6)) * lisse(-0.1, 0.3, fbm(3, 114, 3)); col = mix(col, lin(176, 178, 152) * np.ones(3), (li * 0.5)[..., None]); lo = lisse(0.42, 0.52, fbm(15, 116, 5, 0.6)); col = mix(col, lin(178, 142, 84) * np.ones(3), (lo * 0.35)[..., None]); finir("roche", col, H, 3.4, 0.86 - 0.05 * li, 0.85, ao=0.8)
@matiere
def galets():
    H = 0.008 * fbm(8, 120, 4) - 0.03; col = np.broadcast_to(lin(120, 104, 84), (N, N, 3)) * (1 + 0.25 * fbm(30, 121, 4))[..., None]
    for n, g, L, z, h in ((5200, 21, (0.004, 0.010), (-0.026, -0.008), (0.010, 0.018)), (1700, 22, (0.010, 0.024), (-0.028, -0.004), (0.022, 0.036)), (240, 23, (0.026, 0.048), (-0.034, -0.012), (0.048, 0.07))):
        I, A, B, r = objets(H, n, g, L, (L[0] * 0.7, L[1] * 0.75), z, h, 0); k = I >= 0; pal = np.array([lin(142, 136, 128), lin(112, 108, 104), lin(176, 164, 146), lin(148, 128, 110), lin(90, 88, 88), lin(196, 188, 174), lin(136, 138, 132)])[r.integers(0, 7, n)] * r.uniform(0.75, 1.2, n)[:, None]; v = lisse(0.06, 0.0, np.abs(fbm(7, 130 + g, 5) - 0.1)); col[k] = pal[I[k]] * (1 + 0.20 * fbm(40, 140, 4))[k][:, None]; col = np.where((k & (v > 0.4) & (np.random.default_rng(g).random(n)[I] > 0.72))[..., None], mix(col, lin(214, 208, 198) * np.ones(3), 0.6), col)
    finir("galets", col, H, 1.6, 0.62, 0.95)
@matiere
def sousbois():
    H = 0.016 * fbm(5, 150, 6); col = np.broadcast_to(lin(62, 46, 30), (N, N, 3)) * (1 + 0.45 * fbm(8, 151, 6))[..., None]; m = lisse(0.10, 0.34, fbm(4, 160, 5)); g = np.random.default_rng(5).normal(0, 1, (N, N)); H += 0.006 * m * (1 + 0.5 * nd.gaussian_filter(g, 1.5) * 3); col = mix(col, lin(86, 104, 40) * np.ones(3) * (1 + 0.5 * nd.gaussian_filter(g, 1.2)[..., None] * 2.2), m[..., None] * 0.9)
    I, A, B, r = objets(H, 900, 31, (0.012, 0.05), (0.0009, 0.0024), (-0.002, 0.012), (0.004, 0.007), 3, 1.0); k = I >= 0; col[k] = (lin(104, 82, 60) * r.uniform(0.6, 1.3, 900)[:, None])[I[k]] * (0.75 + 0.25 * (1 - B[k] ** 2))[:, None]
    for n, gg, z in ((1500, 32, (-0.006, 0.006)), (1200, 33, (0.0, 0.016))):
        I, A, B, r = objets(H, n, gg, (0.010, 0.026), (0.0045, 0.0105), z, (0.005, 0.014), 2, 0.5); k = I >= 0; pal = np.array([lin(138, 96, 54), lin(112, 74, 44), lin(166, 124, 70), lin(92, 66, 44), lin(120, 112, 58), lin(150, 84, 48)])[r.integers(0, 6, n)] * r.uniform(0.6, 1.2, n)[:, None]; ner = np.clip(1 - np.abs(B[k]) * 14, 0, 1) * 0.35 + 0.12 * (np.abs(np.sin(A[k] * 34 + np.abs(B[k]) * 7)) > 0.93); col[k] = pal[I[k]] * (0.78 + 0.22 * np.abs(B[k]) + ner)[:, None]
    finir("sousbois", col, H, 1.8, 0.85, 0.9, sat=0.68)
@matiere
def ecorce():
    x, y = U + 0.018 * fbm(5, 200, 5), V + 0.05 * fbm(4, 205, 4); d1, d2, q, ex, ey = _etire(x, y, 15, 5, 210); r = np.random.default_rng(3); H = 0.012 * lisse(0.0, 0.42, d2 - d1) ** 0.6 + 0.006 * fbm(6, 211, 6, 0.6) + 0.0022 * bruit(96, 214, x, y * 0.25) + 0.0018 * fbm(48, 215, 4, 0.6); c = fbm(5, 220, 6); col = mix(lin(134, 116, 98) * np.ones((N, N, 3)), lin(92, 78, 66) * np.ones(3), lisse(-0.3, 0.4, c)[..., None]) * (0.75 + 0.5 * r.random(15 * 5)[q])[..., None]; col *= (0.42 + 0.58 * lisse(0.0, 0.3, d2 - d1))[..., None]; m = lisse(0.18, 0.42, fbm(6, 225, 6, 0.6)); col = mix(col, lin(126, 134, 96) * np.ones(3), (m * 0.35)[..., None]); finir("ecorce", col, H, 1.0, 0.92, 0.95, ao=0.8)
def _etire(x, y, A, B, g):  # cellules allongées (A colonnes, B rangées)
    r = np.random.default_rng(g); px, py = 0.5 + 0.9 * (r.random(A * B) - 0.5), 0.5 + 0.9 * (r.random(A * B) - 0.5); m1 = np.full((N, N), 1e9); m2 = m1.copy(); k = np.zeros((N, N), np.int32); vx = np.zeros((N, N)); vy = vx.copy(); a, b = x * A, y * B; ia, ib = np.floor(a).astype(int), np.floor(b).astype(int)
    for dj in range(-2, 3):
        for di in range(-2, 3):
            c = ((ib + dj) % B) * A + (ia + di) % A; dx, dy = ia + di + px[c] - a, ib + dj + py[c] - b; d = np.hypot(dx, dy); t = d < m1; m2 = np.where(t, m1, np.minimum(m2, d)); k = np.where(t, c, k); vx = np.where(t, dx, vx); vy = np.where(t, dy, vy); m1 = np.minimum(m1, d)
    return m1, m2, k, vx, vy
@matiere
def planches():
    n = 8; r = np.random.default_rng(8); k = np.floor(V * n).astype(int) % n; f = V * n - np.floor(V * n); dec = r.random(n); u2 = (U + dec[k]) % 1.0; bout = np.minimum(u2, 1 - u2); x, y = u2, (V + r.integers(0, 40, n)[k] * 0.137) % 1.0
    v = 0; wn = V * 34 + 1.5 * bruit(3, 231, (U + dec[k]) % 1, V) + 0.9 * bruit(7, 232, (U + dec[k]) % 1, V); no = np.zeros((N, N)); nd_ = 0
    for i in range(11): px, py = r.random(), (r.integers(0, n) + r.uniform(0.25, 0.75)) / n; dx, dy = (U - px + 0.5) % 1 - 0.5, (V - py + 0.5) % 1 - 0.5; d = np.sqrt((dx * 0.55) ** 2 + dy ** 2); no = np.maximum(no, np.exp(-(d / 0.0075) ** 2)); wn = wn + 2.6 * np.exp(-(d / 0.022) ** 2)
    gr = 0.5 + 0.5 * np.sin(2 * np.pi * wn); fin = nd.gaussian_filter(np.random.default_rng(1).normal(0, 1, (N, N)), (0.7, 26), mode="wrap") * 6.0; H = 0.0012 * gr + 0.0010 * fin - 0.0045 * no * 0.3 + r.uniform(-0.003, 0.003, n)[k] + 0.0035 * (0.5 - f) * r.uniform(-1, 1, n)[k]; j = np.minimum(f, 1 - f); fen = lisse(0.045, 0.012, j + 0.012 * bruit(24, 240)); H -= 0.016 * fen + 0.012 * lisse(0.0035, 0.0012, bout); H -= 0.004 * lisse(0.4, 0.7, bruit(5, 244, (U + dec[k]) % 1, V * 0 + dec[k]) * 0 + fbm(12, 246, 4, 0.5, U * 0.25, V) + 0.1) * lisse(0.0, 0.5, fin)
    t = r.uniform(0.72, 1.22, n)[k]; c = mix(lin(138, 104, 72) * np.ones((N, N, 3)), lin(104, 76, 52) * np.ones(3), (gr * 0.55)[..., None]) * t[..., None] * (1 + 0.10 * np.clip(fin, -2, 2))[..., None]; g = lisse(-0.2, 0.5, fbm(3, 250, 6)); c = mix(c, lin(142, 134, 122) * np.ones(3) * t[..., None], (g * 0.45)[..., None]); c = mix(c, lin(62, 42, 28) * np.ones(3), (no * 0.8)[..., None]); c *= (1 - 0.86 * fen)[..., None] * (1 - 0.7 * lisse(0.004, 0.001, bout))[..., None]
    for i in range(n):
        for dx in (0.018, -0.018):
            for dy in (0.24, 0.76): px, py = (1 - dec[i] + dx) % 1, (i + dy) / n; d = np.hypot((U - px + 0.5) % 1 - 0.5, (V - py + 0.5) % 1 - 0.5); H += 0.002 * lisse(0.0040, 0.0030, d); c = mix(c, lin(74, 62, 56) * np.ones(3), lisse(0.0045, 0.0032, d)[..., None])
    finir("planches", c, H, 1.6, 0.78, 1.0)
@matiere
def pierre():
    A, B = 6, 9; r = np.random.default_rng(12); x, y = U + 0.012 * fbm(8, 260, 4), V + 0.012 * fbm(8, 264, 4); ib = np.floor(y * B).astype(int) % B; x2 = x + r.random(B)[ib]; larg = r.uniform(0.72, 1.28, (B, A)); bd = np.cumsum(np.c_[np.zeros(B), larg / larg.sum(1, keepdims=True)], 1); fx = x2 % 1.0; k = np.zeros((N, N), int); a0 = np.zeros((N, N)); a1 = np.ones((N, N))
    for i in range(A): t = (fx >= bd[ib, i]) & (fx < bd[ib, i + 1]); k = np.where(t, i, k); a0 = np.where(t, bd[ib, i], a0); a1 = np.where(t, bd[ib, i + 1], a1)
    q = ib * A + k; fy = y * B - np.floor(y * B); jx = np.minimum(fx - a0, a1 - fx) * 1.0; jy = np.minimum(fy, 1 - fy) / B; e = 0.018; dd = np.minimum(jx, jy); coin = np.where((jx < e) & (jy < e), e - np.hypot(e - jx, e - jy), dd); bord = lisse(0.0022, 0.0125, coin + 0.0035 * fbm(20, 270, 4)); n = A * B; px, py = r.normal(0, 1, n), r.normal(0, 1, n); cx = (fx - (a0 + a1) / 2); H = 0.020 * bord + bord * (0.010 * (px[q] * cx * 4 + py[q] * (fy - 0.5) * 0.4) + r.uniform(-0.005, 0.005, n)[q]) + 0.007 * fbm(12, 274, 6, 0.6) * bord + 0.0028 * fbm(44, 280, 4, 0.6)
    pal = np.array([lin(168, 156, 138), lin(142, 132, 120), lin(182, 166, 140), lin(126, 120, 112), lin(158, 136, 112)])[r.integers(0, 5, n)] * r.uniform(0.82, 1.18, n)[:, None]; c = pal[q] * (1 + 0.28 * fbm(18, 284, 6, 0.6))[..., None]; c = mix(lin(150, 140, 122) * np.ones((N, N, 3)) * (0.75 + 0.3 * fbm(30, 290, 4))[..., None], c, bord[..., None]); m = lisse(0.16, 0.4, fbm(5, 294, 6, 0.6)); c = mix(c, lin(104, 112, 76) * np.ones(3), (m * 0.45)[..., None]); finir("pierre", c, H, 1.8, 0.9, 0.9)
@matiere
def enduit():
    H = 0.004 * fbm(4, 300, 6, 0.55) + 0.0016 * fbm(40, 306, 4, 0.6); tr = nd.gaussian_filter(np.random.default_rng(2).normal(0, 1, (N, N)), (3, 40), mode="wrap") * 11; H += 0.0007 * tr * lisse(-0.2, 0.3, fbm(3, 310, 3)); d1, d2, q, _, _ = cellules(4, 312, U + 0.03 * fbm(6, 313, 4), V + 0.03 * fbm(6, 317, 4)); f = lisse(0.018, 0.0, d2 - d1) * lisse(0.05, 0.3, fbm(3, 320, 3)); H -= 0.004 * f; ec = lisse(0.40, 0.46, fbm(4, 322, 6, 0.55)); H -= 0.006 * ec; c = lin(226, 214, 190) * np.ones((N, N, 3)) * (1 + 0.12 * fbm(5, 330, 6))[..., None]; c = mix(c, lin(190, 160, 118) * np.ones(3), (lisse(0.0, 0.6, fbm(3, 336, 6)) * 0.35)[..., None]); c = mix(c, lin(156, 130, 100) * np.ones(3) * (1 + 0.3 * fbm(24, 340, 4))[..., None], ec[..., None]); c *= (1 - 0.5 * f)[..., None]; finir("enduit", c, H, 2.2, 0.92, 0.9)
@matiere
def tuiles():
    A, B = 6, 4; r = np.random.default_rng(15); ib = np.floor(V * B).astype(int) % B; fy = V * B - np.floor(V * B); x = U * A + 0.5 * (ib % 2) * 0; ia = np.floor(x).astype(int) % A; fx = x - np.floor(x); q = ib * A + ia; n = A * B; jeu = r.uniform(-0.035, 0.035, n); s = (fx + jeu[q] - 0.5) * 2; dos = np.sqrt(np.clip(1 - (s / 0.86) ** 2, 0, 1)); cr = -0.35 * np.sqrt(np.clip(1 - ((np.abs(s) - 1.0) / 0.34) ** 2, 0, 1)); prof = np.where(dos > 0.02, dos, cr); fyq = np.clip(fy + r.uniform(-0.03, 0.03, n)[q], 0, 1); H = 0.055 * prof + 0.030 * fyq + 0.0016 * fbm(40, 350, 5, 0.6) - 0.010 * lisse(0.03, 0.0, fy) + r.uniform(-0.003, 0.003, n)[q]
    pal = np.array([lin(184, 106, 70), lin(168, 92, 62), lin(196, 124, 84), lin(150, 84, 60), lin(206, 144, 104)])[r.integers(0, 5, n)] * r.uniform(0.82, 1.15, n)[:, None]; c = pal[q] * (1 + 0.30 * fbm(14, 354, 6, 0.6))[..., None]; c *= (0.34 + 0.66 * lisse(-0.25, 0.35, prof))[..., None] * (0.55 + 0.45 * lisse(0.0, 0.10, fy))[..., None]; m = lisse(0.12, 0.42, fbm(6, 360, 6, 0.6)) * lisse(0.6, 0.0, prof); c = mix(c, lin(96, 104, 62) * np.ones(3), (m * 0.6)[..., None]); l = lisse(0.34, 0.46, fbm(16, 366, 4, 0.6)); c = mix(c, lin(196, 190, 166) * np.ones(3), (l * 0.4)[..., None]); finir("tuiles", c, H, 1.5, 0.82, 0.95, sat=0.80)
@matiere
def chaume():
    H = 0.010 * fbm(4, 370, 5); et = (V * 3) % 1.0; n = 34000; I, A, B, r = objets(H, n, 41, (0.05, 0.15), (0.0009, 0.0021), (-0.008, 0.026), (0.004, 0.010), 1, 0.10, (-np.pi / 2, 0.12)); H = H + 0.016 * et; k = I >= 0; pal = np.array([lin(196, 164, 104), lin(168, 138, 88), lin(214, 186, 128), lin(138, 114, 76), lin(120, 104, 80)])[r.integers(0, 5, n)] * r.uniform(0.7, 1.2, n)[:, None]; c = lin(92, 74, 48) * np.ones((N, N, 3)); c[k] = pal[I[k]] * (0.72 + 0.28 * (1 - np.abs(B[k])))[:, None]; c *= (0.62 + 0.38 * lisse(0.0, 0.25, et))[..., None] * (1 + 0.22 * fbm(4, 376, 5))[..., None]; g = lisse(0.05, 0.5, fbm(3, 380, 5)); c = mix(c, c.mean(2, keepdims=True) * np.ones(3), (g * 0.4)[..., None]); finir("chaume", c, H, 1.4, 0.95, 0.9)
@matiere
def paves():
    x, y = U + 0.008 * fbm(10, 390, 3), V + 0.008 * fbm(10, 393, 3); d1, d2, q, ex, ey = _etire(x, y, 11, 13, 395); r = np.random.default_rng(6); n = 143; b = lisse(0.03, 0.30, d2 - d1); H = 0.034 * b ** 0.55 + b * 0.010 * (r.normal(0, 1, n)[q] * ex + r.normal(0, 1, n)[q] * ey) + r.uniform(-0.005, 0.005, n)[q] * b + 0.0030 * fbm(26, 400, 5, 0.6); pal = np.array([lin(140, 132, 122), lin(118, 112, 106), lin(160, 148, 130), lin(134, 118, 104)])[r.integers(0, 4, n)] * r.uniform(0.82, 1.15, n)[:, None]; c = pal[q] * (1 + 0.22 * fbm(22, 406, 5, 0.6))[..., None]; te = lin(112, 92, 68) * np.ones((N, N, 3)) * (1 + 0.4 * fbm(20, 410, 4))[..., None]; m = lisse(0.0, 0.3, fbm(4, 414, 4)); te = mix(te, lin(86, 104, 48) * np.ones(3), (m * 0.8)[..., None]); c = mix(te, c, lisse(0.02, 0.10, d2 - d1)[..., None]); finir("paves", c, H, 1.8, 0.8, 0.9)
if __name__ == "__main__":
    for n in (sys.argv[1:] or list(MAT)): MAT[n]()
