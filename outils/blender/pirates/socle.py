# Le socle de l'éditeur : un bout de pont rond, cloué, cerclé de laiton, deux tours de cordage autour
import numpy as np, outils3d as o3
from outils3d import Morceau, grille, tour, tube, bouton
def socle(R=.90, lames=7):
    rng = np.random.default_rng(5); bois, sombre, clous = Morceau(), Morceau(), Morceau(); w = 2 * R / lames; B = []
    add = lambda M, m: M.plus(m) if len(M.V) else m
    for i in range(lames):
        z0 = -R + i * w; jeu = .0045; a, b = z0 + jeu, z0 + w - jeu; h = rng.uniform(-.0035, .0015); X = lambda z: np.sqrt(max(1e-4, R * R - z * z)); rg = []
        for z, dy in ((a, -.034), (a, -.007), (a + .0035, -.0015), (a + .010, 0), (a + (b - a) * .35, 0), (a + (b - a) * .65, 0), (b - .010, 0), (b - .0035, -.0015), (b, -.007), (b, -.034)):
            x = X(z if abs(z) < R * .995 else np.sign(z) * R * .97); u = np.linspace(-1, 1, 30); u = np.sign(u) * np.abs(u) ** .92; ond = .0014 * np.sin(u * 9 + i * 2.1) + .0010 * np.sin(u * 23 + i); rg.append(np.c_[u * x, np.where(np.abs(u) > .995, dy - .004, dy) + h + ond * (dy > -.01), np.full(30, z)])
        g = grille(np.array(rg)); P = g.V; g.UV = np.c_[P[:, 2] / .30 + i * .37 + P[:, 1] * 3, P[:, 0] * .55 + i * 1.7]; g.F = [f[::-1] for f in g.F]
        n = g.normales(); g.F = g.F if n[len(n) // 2][1] > 0 else [f[::-1] for f in g.F]; B.append(g)
        for s in (-1, 1):
            for zz in (a + .028, b - .028):
                xx = s * (X(max(abs(a), abs(b)) if abs(z0 + w / 2) > .05 else 0) - .055)
                if abs(xx) > .05 and np.hypot(xx, zz) < R - .02: clous = add(clous, bouton(np.array([xx, h + .0004, zz]), [0, 1, 0], .0080))
    for g in B:
        if not len(bois.V): bois = g
        else: bois = bois.plus(g)
    fut = tour([(R * .985, -.030), (R * .985, -.160), (R * .93, -.172), (.001, -.172)], 72); fut.UV = np.c_[np.arctan2(fut.V[:, 0], fut.V[:, 2]) / (2 * np.pi) * 18, fut.V[:, 1] * .55]
    cercle = tour([(R * .990, -.034), (R * 1.002, .002), (R * 1.010, .0055), (R * 1.030, .0050), (R * 1.036, -.002), (R * 1.036, -.036), (R * 1.028, -.044), (R * .990, -.046)], 96); bas = tour([(R * .985, -.150), (R * 1.020, -.148), (R * 1.026, -.156), (R * 1.026, -.176), (R * 1.016, -.182), (R * .95, -.182)], 96)
    for k in range(12): a = 2 * np.pi * (k + .5) / 12; d = np.array([np.sin(a), 0, np.cos(a)]); clous = add(clous, bouton(d * R * 1.036 + [0, -.020, 0], d, .0095))
    # le cordage : un tour, à trois torons tressés
    n, m = 420, 12; t = np.linspace(0, 2 * np.pi, n, endpoint=False); f = np.linspace(0, 2 * np.pi, m, endpoint=False); T, F = np.meshgrid(t, f, indexing="ij"); r = .0385 * (1 - .27 * np.abs(np.cos(1.5 * F + 1.5 * 2 * np.pi * T / (2 * np.pi) * 26)) ** 1.6); RR = R * 1.022 + r * np.cos(F); co = grille(np.stack([np.sin(T) * RR, -.098 + r * np.sin(F), np.cos(T) * RR], -1), ferme_u=True, ferme_v=True); co.UV = np.stack([(T * R / .06).ravel(), (F / (2 * np.pi)).ravel()], 1)
    nn = co.normales(); 
    if (nn * (co.V - np.c_[np.sin(T.ravel()) * R * 1.022, np.full(n * m, -.098), np.cos(T.ravel()) * R * 1.022])).sum() < 0: co.F = [q[::-1] for q in co.F]
    return [("bois", "bois", bois), ("bois", "boisFonce", fut), ("metal", "laiton", cercle.plus(bas)), ("metal", "fer", clous), ("corde", "corde", co)]
if __name__ == "__main__":
    for x in socle(): print(x[0], x[1], len(x[2].V), len(x[2].F))
