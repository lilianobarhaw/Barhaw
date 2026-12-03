# L'image n du fichier recollé correspond-elle bien à l'image n de la source (ni doublon ni image perdue au raccord) ?
import subprocess, sys, numpy as np, cv2
from chemins import TRAVAIL
f, K, depart = sys.argv[1], int(sys.argv[2]), int(sys.argv[3])
NOUVEAU = sys.argv[4] if len(sys.argv) > 4 else "mars"
FF = "/usr/bin/ffmpeg"
info = subprocess.run(["ffprobe", "-v", "error", "-select_streams", "v:0", "-show_entries", "stream=width,height", "-of", "csv=p=0", f], capture_output=True, text=True).stdout.strip().split(",")
w, h = int(info[0]), int(info[1])
T = 1920 * 1080 * 3 // 2
src = np.memmap(f"{TRAVAIL}/queue-{NOUVEAU}.yuv", dtype=np.uint8, mode="r")
def source(n):
    y = np.array(src[(n - depart) * T:(n - depart) * T + 1920 * 1080]).reshape(1080, 1920)
    return cv2.resize(y, (w, h), interpolation=cv2.INTER_LANCZOS4).astype(np.float32) if (w, h) != (1920, 1080) else y.astype(np.float32)
# on décode tout le fichier en gris, et on garde quelques images par leur rang
voulues = [K - 1, K, K + 1, K + 80, K + 200, 3200]
p = subprocess.Popen([FF, "-v", "error", "-i", f, "-map", "0:v:0", "-pix_fmt", "yuv420p", "-f", "rawvideo", "-"], stdout=subprocess.PIPE)
n = 0; garde = {}; taille = w * h + 2 * ((w + 1) // 2) * ((h + 1) // 2)
while True:
    b = p.stdout.read(taille)
    if len(b) < taille: break
    if n in voulues: garde[n] = np.frombuffer(b[:w * h], np.uint8).reshape(h, w).astype(np.float32)
    n += 1
print("images décodées :", n)
def psnr(a, b): return 10 * np.log10(255 ** 2 / max(1e-9, float(((a - b) ** 2).mean())))
for k in voulues:
    s = "  ".join(f"{d:+d}: {psnr(garde[k], source(k + d)):.2f}" for d in (-2, -1, 0, 1, 2) if depart <= k + d < depart + 450)
    print(f"image {k} du fichier contre la source décalée de :  {s}")
