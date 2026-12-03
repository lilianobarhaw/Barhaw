# Les en-têtes H.264 (SPS et PPS) d'un fichier, pour vérifier que deux morceaux peuvent se recoller sans réencodage.
import subprocess, sys, hashlib
def entetes(f):
    d = subprocess.run(["ffmpeg", "-v", "error", "-i", f, "-map", "0:v:0", "-c", "copy", "-bsf:v", "h264_mp4toannexb", "-frames:v", "1", "-f", "h264", "-"], capture_output=True).stdout
    morceaux = d.split(b"\x00\x00\x01")
    sps = [m.rstrip(b"\x00") for m in morceaux if m and (m[0] & 0x1F) == 7]
    pps = [m.rstrip(b"\x00") for m in morceaux if m and (m[0] & 0x1F) == 8]
    return sps[0] if sps else b"", pps[0] if pps else b""
if __name__ == "__main__":
    ref = entetes(sys.argv[1])
    for f in sys.argv[2:]:
        e = entetes(f)
        print(f"{f} : SPS {'identique' if e[0] == ref[0] else 'DIFFÉRENT'} ({e[0].hex()[:60]}…), PPS {'identique' if e[1] == ref[1] else 'DIFFÉRENT'} ({e[1].hex()})")
    print(f"référence {sys.argv[1]} : SPS {ref[0].hex()[:60]}… PPS {ref[1].hex()}")
