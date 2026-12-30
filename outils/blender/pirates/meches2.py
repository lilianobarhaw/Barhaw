# Une mèche plus vraie : une lame large et bombée, une arête douce au milieu, des stries (deux petites vallées), une pointe fine
import numpy as np
from meches import lisser_chemin, joindre, Peau
CARNET = []  # chaque mèche posée : (le chemin, son dessus, sa demi-largeur, son épaisseur) ; cheveux.py et pieces.py le relèvent
def meche(pts, large, epais, haut, n=11, m=9, pointe=.04, racine=.55, ventre=.42, vrille=0.0, plat=.25):
    c = lisser_chemin(pts, n); T = np.gradient(c, axis=0); T /= np.maximum(1e-9, np.linalg.norm(T, axis=1))[:, None]
    H = np.asarray(haut, float); H = np.broadcast_to(H, c.shape).copy(); H -= (H * T).sum(1)[:, None] * T; H /= np.maximum(1e-9, np.linalg.norm(H, axis=1))[:, None]; B = np.cross(T, H); u = np.linspace(0, 1, n)
    k = np.where(u < ventre, racine + (1 - racine) * np.sin(np.clip(u / ventre, 0, 1) * np.pi / 2), pointe + (1 - pointe) * np.cos(np.clip((u - ventre) / (1 - ventre), 0, 1) * np.pi / 2) ** .85)
    e = np.where(u < ventre, .75 + .25 * u / ventre, pointe + (1 - pointe) * np.cos(np.clip((u - ventre) / (1 - ventre), 0, 1) * np.pi / 2) ** .7); w = vrille * (u - .3)
    BB = B * np.cos(w)[:, None] + H * np.sin(w)[:, None]; HH = H * np.cos(w)[:, None] - B * np.sin(w)[:, None]
    CARNET.append((c.copy(), HH.copy(), large * k, epais * e))
    # la section : m points, dessus bombé avec deux sillons, dessous presque plat
    md = m // 2 + 1; X = np.linspace(-1, 1, md); Yd = (1 - np.abs(X) ** 2.2) * (1 - .22 * np.cos(X * 3 * np.pi) ** 2 * (np.abs(X) < .9)) + .02; Xb = np.linspace(1, -1, m - md + 2)[1:-1]; Yb = -plat * (1 - Xb ** 2)
    S = np.concatenate([np.stack([X, Yd], 1), np.stack([Xb, Yb], 1)]); ms = len(S); V, F, UV = [], [], []
    for i in range(n):
        for j, (x, y) in enumerate(S): V.append(c[i] + BB[i] * x * large * k[i] + HH[i] * y * epais * e[i]); UV.append(((x + 1) / 2 if j < md else (x + 1) / 2, u[i]))
    for i in range(n - 1):
        for j in range(ms): q = (j + 1) % ms; F.append([i * ms + j, i * ms + q, (i + 1) * ms + q, (i + 1) * ms + j])
    return np.array(V), F, np.array(UV)
