# Range le relief dans un seul fichier léger : hauteurs en différences (elles se compressent bien), puis le sol.
import numpy as np, gzip, json, struct, os
from PIL import Image
S = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "sorties"); D = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "modeles", "ile"); os.makedirs(D, exist_ok=True)
info = json.load(open(f"{S}/lieux.json")); n = info["n"]; h = np.fromfile(f"{S}/hauteur.bin", "<u2").reshape(n, n).astype(np.int32)
d = h.copy(); d[:, 1:] = h[:, 1:] - h[:, :-1]; d[1:, 0] = h[1:, 0] - h[:-1, 0]; d = (d & 0xffff).astype(np.uint16)
sol = np.asarray(Image.open(f"{S}/sol.png")).copy(); s = sol >> 2 << 2; e = s.copy(); e[:, 1:] = s[:, 1:] - s[:, :-1]
tete = json.dumps(info, separators=(",", ":")).encode(); tete += b" " * (-len(tete) % 4)
brut = struct.pack("<I", len(tete)) + tete + (d & 255).astype(np.uint8).tobytes() + (d >> 8).astype(np.uint8).tobytes() + np.moveaxis(e, 2, 0).tobytes()
z = gzip.compress(brut, 9, mtime=0); open(f"{D}/ile.binz", "wb").write(z); print("ile.binz", len(z) // 1024, "Ko")
