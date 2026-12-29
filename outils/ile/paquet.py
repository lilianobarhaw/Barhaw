# Range le relief dans un seul fichier léger : hauteurs en différences (elles se compressent bien), puis le sol, puis ce que la rivière
# a changé (l'île d'avant sert encore à semer les plantes : elles ne bougent pas d'une version à l'autre).
import numpy as np, gzip, json, struct, os, sys
from PIL import Image
ICI = os.path.dirname(os.path.abspath(__file__)); S = os.environ.get("ILE_SORTIES", os.path.join(ICI, "..", "sorties")); D = os.path.join(ICI, "..", "..", "modeles", "ile"); os.makedirs(D, exist_ok=True)
info = json.load(open(f"{S}/lieux-r.json")); n = info["n"]; lire = lambda f: np.fromfile(f"{S}/{f}", "<u2").reshape(n, n).astype(np.int32); img = lambda f: np.asarray(Image.open(f"{S}/{f}")).copy() >> 2 << 2
h, h0, s, s0 = lire("hauteur-r.bin"), lire("hauteur.bin"), img("sol-r.png"), img("sol.png"); info["avant"] = 1
h = np.where(np.abs(h - h0) < 14, h0, h); d = h.copy(); d[:, 1:] = h[:, 1:] - h[:, :-1]; d[1:, 0] = h[1:, 0] - h[:-1, 0]; d = (d & 0xffff).astype(np.uint16); e = s.copy(); e[:, 1:] = s[:, 1:] - s[:, :-1]; dh = ((h0 - h) & 0xffff).astype(np.uint16); ds = (s0.astype(int) - s.astype(int)).astype(np.uint8)
tete = json.dumps(info, separators=(",", ":")).encode(); tete += b" " * (-len(tete) % 4); octets = lambda a: (a & 255).astype(np.uint8).tobytes() + (a >> 8).astype(np.uint8).tobytes()
brut = struct.pack("<I", len(tete)) + tete + octets(d) + np.moveaxis(e, 2, 0).tobytes() + octets(dh) + np.moveaxis(ds, 2, 0).tobytes()
z = gzip.compress(brut, 9, mtime=0); open(f"{D}/ile.binz", "wb").write(z); print("ile.binz", len(z) // 1024, "Ko")
