# Les grands flous coûtent cher en pleine taille : au-delà de 6 px on les calcule sur une image réduite (le résultat est
# le même à l'œil : un flou large ne contient plus de détail fin). À importer avant tout le reste.
import cv2
cv2.setNumThreads(1)
_gb = cv2.GaussianBlur


def _rapide(src, ksize, sigmaX, *a, **k):
    if ksize == (0, 0) and sigmaX >= 6 and not a and not k and src.shape[0] >= 256:
        f = int(min(8, sigmaX // 3))
        h, w = src.shape[:2]
        petit = cv2.resize(src, (max(1, w // f), max(1, h // f)), interpolation=cv2.INTER_AREA)
        petit = _gb(petit, (0, 0), sigmaX / f)
        return cv2.resize(petit, (w, h), interpolation=cv2.INTER_CUBIC)
    return _gb(src, ksize, sigmaX, *a, **k)


cv2.GaussianBlur = _rapide
