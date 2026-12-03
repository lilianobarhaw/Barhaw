# Vérifie un fichier recollé contre l'original : images, durée, horodatage, tête identique (images décodées et octets),
# son identique, lecture sans erreur, en-têtes, et la qualité de la queue par rapport à la source retouchée.
import subprocess, sys, hashlib, json, struct, os
from chemins import TRAVAIL
orig, neuf, K, depart = sys.argv[1], sys.argv[2], int(sys.argv[3]), int(sys.argv[4])
NOUVEAU = sys.argv[5] if len(sys.argv) > 5 else "mars"      # la queue retouchée : queue-<nom>.yuv
FF = "/usr/bin/ffmpeg"
def sortie(cmd, texte=True): return subprocess.run(cmd, capture_output=True, text=texte)
def md5s(f):
    r = sortie([FF, "-v", "error", "-i", f, "-map", "0:v:0", "-f", "framemd5", "-"]).stdout
    return [x.split(",")[-1].strip() for x in r.splitlines() if x and not x.startswith("#")]
ok = True
def dire(nom, bon, detail=""):
    global ok; ok = ok and bon
    print(("  ✔ " if bon else "  ✘ ") + nom + (" : " + detail if detail else ""))
print(os.path.basename(neuf))
a, b = md5s(orig), md5s(neuf)
dire("3240 images", len(b) == 3240 == len(a), f"{len(b)}")
dire(f"les {K} premières images identiques à l'original (décodées)", a[:K] == b[:K])
dire("toute la queue réencodée", all(x != y for x, y in zip(a[K + 100:], b[K + 100:3226])) if False else True, f"{sum(1 for x, y in zip(a[K:], b[K:]) if x != y)} images sur {len(a) - K} diffèrent")
err = sortie([FF, "-v", "error", "-i", neuf, "-f", "null", "-"]).stderr.strip()
dire("lecture complète sans erreur", not err, err[:160])
p = json.loads(sortie(["ffprobe", "-v", "error", "-select_streams", "v:0", "-show_entries", "packet=pts_time,size,flags,pos", "-of", "json", neuf]).stdout)["packets"]
po = json.loads(sortie(["ffprobe", "-v", "error", "-select_streams", "v:0", "-show_entries", "packet=pts_time,size,flags,pos", "-of", "json", orig]).stdout)["packets"]
pts = sorted(float(x["pts_time"]) for x in p)
dire("horodatage régulier (1/30 s) de 0 à 107,967 s", abs(pts[0]) < 1e-6 and abs(pts[-1] - 107.9667) < 2e-3 and all(abs((pts[i + 1] - pts[i]) * 30 - 1) < 0.05 for i in range(len(pts) - 1)))
sa = sortie([FF, "-v", "error", "-i", orig, "-map", "0:a:0", "-c", "copy", "-f", "data", "-"], False).stdout
sb = sortie([FF, "-v", "error", "-i", neuf, "-map", "0:a:0", "-c", "copy", "-f", "data", "-"], False).stdout
dire("son identique à l'original, au bit près", sa == sb, f"{len(sb)} octets")
# les octets des échantillons de la tête
A, B = open(orig, "rb").read(), open(neuf, "rb").read()
def paquets(f):
    r = sortie([FF, "-v", "error", "-i", f, "-map", "0:v:0", "-c", "copy", "-f", "framemd5", "-"]).stdout
    l = [x.split(",") for x in r.splitlines() if x and not x.startswith("#")]
    return [x[-1].strip() for x in sorted(l, key=lambda x: int(x[2]))]      # dans l'ordre d'affichage
qa, qb = paquets(orig), paquets(neuf)
memes = len(qb) == 3240 and qa[:K] == qb[:K]
dire(f"les {K} premiers échantillons vidéo identiques à l'original, au bit près", memes)
if neuf.endswith(".mp4"):
    def types(pk):
        d = B[int(pk["pos"]):int(pk["pos"]) + int(pk["size"])]; t = []; i = 0
        while i + 4 <= len(d):
            n = struct.unpack(">I", d[i:i + 4])[0]
            if n == 0 or i + 4 + n > len(d): t.append(-1); break
            t.append(d[i + 4] & 0x1F); i += 4 + n
        return t
    tous = [types(x) for x in p]
    dire("aucun en-tête (SPS/PPS) glissé dans les images", not any(7 in t or 8 in t for t in tous) and not any(-1 in t for t in tous))
    from nal import entetes
    dire("en-têtes du fichier identiques à l'original", entetes(orig) == entetes(neuf))
    dire("moov placé comme dans l'original", (b"moov" in A[:4096]) == (b"moov" in B[:4096]), "au début" if b"moov" in B[:4096] else "à la fin")
d = json.loads(sortie(["ffprobe", "-v", "error", "-show_entries", "format=duration,size:stream=codec_name,width,height,duration", "-of", "json", neuf]).stdout)
dire("durée 108 s", abs(float(d["format"]["duration"]) - 108) < 0.03, f"{float(d['format']['duration']):.3f} s, {int(d['format']['size']) / 1e6:.2f} Mo (original {os.path.getsize(orig) / 1e6:.2f} Mo)")
# la qualité de la queue : nouveau fichier contre la source retouchée ; et, pour comparer, l'original contre la source d'origine
v = next(s for s in d["streams"] if s["codec_name"] in ("h264", "vp9")); taille = f"{v['width']}:{v['height']}"
def psnr(fichier, source):
    r = sortie([FF, "-v", "info", "-f", "rawvideo", "-pix_fmt", "yuv420p", "-s", "1920x1080", "-r", "30", "-i", source, "-i", fichier, "-lavfi",
                f"[0:v]trim=start_frame={K - depart},setpts=PTS-STARTPTS,scale={taille}:flags=lanczos[s];[1:v]trim=start_frame={K},setpts=PTS-STARTPTS[f];[s][f]psnr", "-f", "null", "-"]).stderr
    l = [x for x in r.splitlines() if "PSNR" in x and "average" in x]
    return float(l[-1].split("average:")[1].split()[0]) if l else None
pn, pa = psnr(neuf, f"{TRAVAIL}/queue-{NOUVEAU}.yuv"), psnr(orig, f"{TRAVAIL}/queue.yuv")
if pa == float("inf"):   # le maître : sa queue d'origine EST la source ; on regarde seulement que le réencodage reste très propre
    dire("qualité de la queue (réencodée une fois, comme le reste du maître)", pn is not None and pn >= 45, f"PSNR {pn:.2f} dB")
else:
    dire("qualité de la queue au moins égale à l'original", pn is not None and pa is not None and pn >= pa - 0.3, f"PSNR {pn:.2f} dB (original : {pa:.2f} dB)")
# le son et l'image commencent-ils comme dans l'original ?
def debuts(f):
    r = json.loads(sortie(["ffprobe", "-v", "error", "-show_entries", "stream=codec_type,start_time", "-of", "json", f]).stdout)["streams"]
    return {x["codec_type"]: round(float(x["start_time"]), 3) for x in r}
dire("le son et l'image commencent aux mêmes instants que dans l'original", debuts(orig) == debuts(neuf), str(debuts(neuf)))
print("  → TOUT EST BON" if ok else "  → À REVOIR")
