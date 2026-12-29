"""Les cinq films (fumée, explosion, boum, poussière, feu) : des images Blender aux planches lues par le jeu.
usage : python3 films.py dossier_npz dossier_sortie [nom …]"""
import sys, os, numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter
try: import pillow_avif  # noqa
except Exception: pass
# la fenêtre gardée dans chaque film (x, y, côté, en pixels de 256) : la fumée remplit la case, le sol tombe pile sur le bas
CADRE = {"explosion": (124, 86, 176), "boum": (126, 151, 172), "fumee": (129, 106, 178), "poussiere": (132, 141, 118), "feu": (128, 157, 172)}; SOL = {"boum": 227, "poussiere": 191}  # le feu : la case s'arrête juste au-dessus du brûleur
ent, sor, *noms = sys.argv[1:]; os.makedirs(sor, exist_ok=True); noms = noms or ["fumee", "explosion", "boum", "poussiere"]
C = 192
for nom in noms:
    a = np.load(os.path.join(ent, nom + ".npz"))["a"]; n = a.shape[0]; P = np.zeros((C * 8, C * 8, 8), np.float32)
    for i in range(n):
        f = a[i].astype(np.float32) / 65535 * 8
        cx, cy, co = CADRE[nom]; b0 = (cx - co / 2, cy - co / 2, cx + co / 2, cy + co / 2); pad = 128; f = np.pad(f, ((pad, pad), (pad, pad), (0, 0)))
        g = np.stack([np.asarray(Image.fromarray(f[..., k]).resize((C, C), Image.LANCZOS, box=tuple(v + pad for v in b0))) for k in range(8)], -1); g = np.maximum(g, 0)
        for k in range(6): g[..., k] = gaussian_filter(g[..., k], 0.55)
        # le bord de chaque image s'efface : pas de carré visible
        y, x = np.mgrid[0:C, 0:C]; u = np.abs((np.stack([x, y], -1) + 0.5) / C * 2 - 1).max(-1); b = np.clip((1 - u) / 0.09, 0, 1); b = b * b * (3 - 2 * b)
        if nom in SOL: # au sol : la fine couche qui rampe s'efface sur les côtés, le bas reste net
            ys = (np.arange(C) + 0.5) / C * co + b0[1]; xs = np.abs((np.arange(C) + 0.5) / C * 2 - 1); b = np.minimum(b, 1) if False else np.clip((1 - np.abs((np.arange(C) + 0.5) / C * 2 - 1)) / 0.22, 0, 1)[None, :] * np.clip((np.arange(C) + 0.5) / (C * 0.07), 0, 1)[:, None] * np.clip((SOL[nom] + 1.5 - ys) / 5, 0, 1)[:, None]
        g *= b[..., None]
        P[(i // 8) * C:(i // 8 + 1) * C, (i % 8) * C:(i % 8 + 1) * C] = g
    L = P[..., :6]; m = np.percentile(L[L > 0.02], 99.7) if (L > 0.02).any() else 1; fl = P[..., 6]; mf = np.percentile(fl[fl > 0.02], 99) if (fl > 0.02).any() else 1
    print(nom, "lumière 99,7 %", round(float(m), 3), "flamme 99 %", round(float(mf), 3), "opacité moyenne", [round(float(P[(i // 8) * C:(i // 8 + 1) * C, (i % 8) * C:(i % 8 + 1) * C, 7].mean()), 3) for i in range(0, 64, 9)], "flamme", [round(float(P[(i // 8) * C:(i // 8 + 1) * C, (i % 8) * C:(i % 8 + 1) * C, 6].mean()), 3) for i in range(0, 64, 9)])
    k = 1 / 0.75; e = lambda v: np.uint8(np.clip(v, 0, 1) * 255 + 0.5)
    A = np.stack([e(P[..., 0] * k), e(P[..., 1] * k), e(P[..., 2] * k)], -1); B = np.stack([e(P[..., 3] * k), e(P[..., 4] * k), e(P[..., 5] * k)], -1); D = np.stack([e(P[..., 7]), e(np.sqrt(np.clip(fl / 3.0, 0, 1))), np.zeros(fl.shape, np.uint8)], -1)
    for q, I, qu in (("a", A, 62), ("b", B, 62), ("c", D, 68)): p = os.path.join(sor, f"{nom}-{q}.avif"); Image.fromarray(I).save(p, quality=qu, speed=4, subsampling="4:4:4"); print("  ", p, os.path.getsize(p) // 1024, "Ko")
