# Les vraies proportions. Les pièces sont taillées et drapées sur un corps trapu (corps.PROP) ; ici, chaque os est remis à sa vraie
# longueur et à sa vraie largeur, et tout suit par les poids de peau : le corps, les vêtements, les chapeaux, les cheveux.
import numpy as np, corps, style, outils3d as o3
PROP = {
    "pelvis": (.98, 1.0, 1.0), "spine_01": (.97, 1.01, 1.02), "spine_02": (.97, 1.02, 1.03), "spine_03": (.98, 1.04, 1.03),
    "neck_01": (.92, 1.10, 1.10), "head": (1.17, 1.17, 1.17),
    "clavicle": (1.06, 1.05, 1.05), "upperarm": (.97, 1.07, 1.07), "lowerarm": (.97, 1.08, 1.08), "hand": (1.06, 1.08, 1.10),
    "thigh": (.98, 1.04, 1.04), "calf": (.98, 1.07, 1.07), "foot": (1.05, 1.07, 1.04), "ball": (1.05, 1.07, 1.04),
}
class Corps:
    """d'une silhouette à l'autre : A[os] (3x3), et la place des os"""
    def __init__(s, J, os_, parents, avant=corps.PROP, apres=PROP, taille=1.9):
        S = style.squelette(corps.b["V"]); s.os = os_; s.par = parents; s.A = {}
        for n in os_:
            r = n
            while r not in S: r = parents[r]
            a, b = style.facteur(r, avant), style.facteur(r, apres); R = style.repere(S, r); f = np.array(b) / np.array(a); s.A[n] = R @ np.diag([f[1], f[0], f[2]]) @ R.T
        s.e = 1.0; s.y0 = 0.0; s.J = J
    def joints(s, J):
        N = {}
        def va(n):
            if n in N: return N[n]
            p = s.par.get(n); N[n] = J[n].copy() if not p else va(p) + s.A[p] @ (J[n] - J[p]); return N[n]
        for n in s.os: va(n)
        return N
    def brut(s, X, J, W):
        """X : des points, W : leurs poids (points x os), J : les os de CE corps-là"""
        N = s.joints(J); R = np.zeros_like(X)
        for k, n in enumerate(s.os):
            w = W[:, k]; i = np.where(w > 1e-5)[0]
            if len(i): R[i] += w[i, None] * ((X[i] - J[n]) @ s.A[n].T + N[n])
        return R
    def points(s, X, J, W): return (s.brut(X, J, W) - [0, s.y0, 0]) * s.e
    def os_places(s, J): N = s.joints(J); return {n: (N[n] - [0, s.y0, 0]) * s.e for n in N}
    def regler(s, X, W, taille=1.9): R = s.brut(X, s.J, W); s.y0 = R[:, 1].min(); s.e = taille / (R[:, 1].max() - s.y0)
    def normales(s, N, W):
        M = np.einsum("ij,jkl->ikl", W, np.stack([np.linalg.inv(s.A[n]).T for n in s.os])); return o3.n_(np.einsum("ikl,il->ik", M, N))
