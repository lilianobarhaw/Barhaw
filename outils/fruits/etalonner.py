# rattrape un fruit sorti trop clair du rendu : assombrit ce qui est clair ET sans couleur (la pierre), sans toucher
# aux lueurs colorées. Les images d'origine sont gardées dans images/<fruit>-brut/.
#   python3 etalonner.py <fruit> [force 0-1 : ce qu'il reste de lumière sur la pierre, 0.55 par défaut]
import sys, os, shutil
import numpy as np
from PIL import Image

fruit = sys.argv[1]
k = float(sys.argv[2]) if len(sys.argv) > 2 else 0.55
src, dst = f"images/{fruit}-brut", f"images/{fruit}"
if not os.path.isdir(src):
    shutil.copytree(dst, src)
lisse = lambda a, b, x: np.clip((x - a) / (b - a), 0, 1) ** 2 * (3 - 2 * np.clip((x - a) / (b - a), 0, 1))
rng = np.random.default_rng(7)
for i in range(96):
    a = np.asarray(Image.open(f"{src}/{i:03d}.png").convert("RGBA"), np.float32) / 255.0
    rgb = a[..., :3]
    mx, mn = rgb.max(-1), rgb.min(-1)
    sat = (mx - mn) / (mx + 1e-4)
    lum = rgb @ np.array([0.2126, 0.7152, 0.0722], np.float32)
    w = (1 - lisse(0.10, 0.30, sat)) * lisse(0.18, 0.55, lum)  # 1 sur la pierre claire, 0 sur les lueurs
    # la pierre : moins de lumière, un peu de contraste (pour retrouver du relief), un grain très fin
    pierre = np.clip((rgb - 0.5) * 1.18 + 0.5, 0, 1) * k * (1 + rng.normal(0, 0.012, lum.shape)[..., None])
    a[..., :3] = rgb * (1 - w[..., None]) + pierre * w[..., None]
    Image.fromarray(np.round(np.clip(a, 0, 1) * 255).astype(np.uint8), "RGBA").save(f"{dst}/{i:03d}.png")
print("ok", fruit, k)
