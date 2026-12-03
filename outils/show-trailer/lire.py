# La queue du trailer (les images 2790 à 3239 du maître, en yuv420p brut) : lecture image par image.
import numpy as np
from chemins import TRAVAIL
L, H = 1920, 1080
PREMIERE = 2790
TAILLE = L * H * 3 // 2
_q = np.memmap(f"{TRAVAIL}/queue.yuv", dtype=np.uint8, mode="r")
NB = _q.size // TAILLE

def plans(i):
    """Y (1080×1920), U et V (540×960) de l'image i de la queue (i = 0 : l'image 2790 du film)."""
    b = _q[i * TAILLE:(i + 1) * TAILLE]
    y = b[:L * H].reshape(H, L)
    u = b[L * H:L * H + L * H // 4].reshape(H // 2, L // 2)
    v = b[L * H + L * H // 4:].reshape(H // 2, L // 2)
    return y, u, v

def temps(i):
    return (PREMIERE + i) / 30
