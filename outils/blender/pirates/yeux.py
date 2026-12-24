# l'œil : une boule nette, l'iris et la pupille peints par anneaux (la version finale aura sa texture)
import numpy as np, mh
def centre(V, cote):
    b = mh.base(); fs = b["G"][f"helper-{cote}-eye"]; I = np.unique(np.concatenate([b["F"][i] for i in fs])); X = V[I]
    # la meilleure sphère
    A = np.c_[2 * X, np.ones(len(X))]; s = np.linalg.lstsq(A, (X ** 2).sum(1), rcond=None)[0]; c = s[:3]; return c, float(np.sqrt(s[3] + c @ c)), I
def boule(c, r, avant, nu=48, nv=40, cornee=0.06, ouv=0.62):
    """la boule regarde vers « avant » ; renvoie sommets, faces, angle au centre du regard (0 = pupille)"""
    y = np.array([0, 1.0, 0]); z = avant / np.linalg.norm(avant); x = np.cross(y, z); x /= np.linalg.norm(x); y = np.cross(z, x)
    V, F, A = [], [], []
    for j in range(nv + 1):
        a = np.pi * (j / nv) ** 1.25; bosse = cornee * np.exp(-(a / (ouv * 0.72)) ** 4)
        for i in range(nu):
            u = 2 * np.pi * i / nu; d = np.sin(a) * (np.cos(u) * x + np.sin(u) * y) + np.cos(a) * z
            V.append(c + r * (1 + bosse) * d); A.append(a)
    for j in range(nv):
        for i in range(nu): k = (i + 1) % nu; F.append([j * nu + i, (j + 1) * nu + i, (j + 1) * nu + k, j * nu + k])
    return np.array(V), F, np.array(A)
