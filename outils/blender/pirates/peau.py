# LA CARTE DU VISAGE : les plis fins et les rides (deux pentes chacun), puis les lèvres, le sang sous la peau, les creux et les endroits
# minces. Une moitié de tête suffit (l'autre est la même). Le dépliage est celui de exporter.uv_visage. → modeles/pirates/visage-*.webp
import sys, os, time; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np, bpy, corps, visage, yeux, mh, cheveux, exporter, outils3d as o3
from mathutils.bvhtree import BVHTree
from mathutils import Vector
L, H = 512, 1024; ECH = .583; S_ = exporter.S_; R = np.radians
def bruit(P, f, g=0, oct=3):
    """un bruit doux dans l'espace"""
    r, k, t = np.zeros(len(P)), 1.0, 0.0
    for o in range(oct):
        q = P * f + 17.3 * (o + g); i = np.floor(q).astype(np.int64); a = q - i; a = a * a * (3 - 2 * a); v = 0
        for c in range(8):
            d = np.array([c & 1, (c >> 1) & 1, c >> 2]); n = i + d; h = np.sin(n[:, 0] * 127.1 + n[:, 1] * 311.7 + n[:, 2] * 74.7) * 43758.5453; w = np.prod(np.where(d, a, 1 - a), 1); v = v + (h - np.floor(h)) * w
        r += k * v; t += k; k *= .5; f *= 2
    return r / t - .5
def main(sortie):
    t0 = time.time(); X, J, _ = visage.corps_de(); C = cheveux.Crane(X, corps, yeux); Ma = cheveux.Machoire(C, X, corps); q, r, _ = yeux.centre(X, "l"); m = Ma.m
    # la surface, affinée une fois
    w = corps.poids_de(["head", "neck_01"]); I, V, F = corps.extraire(corps.groupe("body"), X, lambda f: w[f].mean() > .25 or X[f][:, 1].mean() > 1.32 and abs(X[f][:, 0].mean()) < .2)
    me = bpy.data.meshes.new("t"); me.from_pydata(V.tolist(), [], F); at = me.attributes.new("n", "INT", "POINT"); at.data.foreach_set("value", np.arange(len(V))); ob = bpy.data.objects.new("t", me); bpy.context.scene.collection.objects.link(ob); s = ob.modifiers.new("s", "SUBSURF"); s.levels = 1; e = ob.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh(); W = np.zeros(len(e.vertices) * 3); e.vertices.foreach_get("co", W); W = W.reshape(-1, 3); G = [list(p.vertices) for p in e.polygons]; N = corps.normales(W, G); T = BVHTree.FromPolygons([Vector(v) for v in W.tolist()], G); print("surface", len(W))
    # une place par point de l'image : le rayon vient de dehors, vers l'axe de la tête
    uu, vv = np.meshgrid((np.arange(L) + .5) / L, (np.arange(H) + .5) / H); t = uu / (3 - 2 * uu) * np.pi; y = 1.36 + .60 * vv; P = np.zeros((H, L, 3)); K = np.full((H, L), -1); ax = np.array([0, 0, C.o[2]])
    for j in range(H):
        for i in range(L):
            d = Vector((np.sin(t[j, i]), 0, np.cos(t[j, i]))); o = Vector((0, y[j, i], ax[2])); h = T.ray_cast(o + d * .6, -d)
            if h[0] is None: P[j, i] = (o + d * .12)[:]
            else: P[j, i] = h[0][:]; K[j, i] = h[2]
    p = P.reshape(-1, 3); k = K.reshape(-1); print("places", round(time.time() - t0, 1))
    Gq = np.array([g if len(g) == 4 else [*g, g[-1]] for g in G]); kk = np.maximum(k, 0)
    def porter(v):
        """une valeur des sommets affinés, portée sur l'image"""
        c = Gq[kk]; dd = 1 / np.maximum(1e-6, np.linalg.norm(W[c] - p[:, None], axis=2)) ** 2; return (v[c] * (dd if v.ndim == 1 else dd[..., None])).sum(1) / (dd.sum(1) if v.ndim == 1 else dd.sum(1)[:, None]) * (1 if v.ndim > 1 else (k >= 0))
    # les creux : combien de ciel voit chaque sommet
    rnd = np.random.default_rng(2); D = rnd.normal(size=(72, 3)); D /= np.linalg.norm(D, axis=1)[:, None]; ao = np.zeros(len(W))
    for i in range(len(W)):
        n = N[i]; a = b = 0; o = Vector((W[i] + n * .0012).tolist())
        for d in D:
            c = d @ n; d = d if c > 0 else -d; c = abs(c); a += c; h = T.ray_cast(o, Vector(d.tolist()), .16)
            if h[0] is None: b += c
            else: b += c * min(1, h[3] / .16) ** 1.4 * .8
        ao[i] = b / a
    AO = np.clip(porter(ao), 0, 1); print("creux", round(time.time() - t0, 1))
    # les lèvres, les oreilles : d'après la base
    lv = np.zeros(19158)
    for f in ("mouth/mouth-upperlip-volume-incr", "mouth/mouth-lowerlip-volume-incr"): i, d = mh.forme(f); lv[i] = np.maximum(lv[i], np.linalg.norm(d, axis=1) / np.linalg.norm(d, axis=1).max())
    from PIL import Image
    b = corps.b; uvb = np.zeros((19158, 2)); [uvb.__setitem__(np.array(b["F"][i]), b["VT"][b["FT"][i]]) for i in b["G"]["body"]]
    masque = lambda n: (lambda a: a[np.clip(((1 - uvb[:, 1]) * 2047).astype(int), 0, 2047), np.clip((uvb[:, 0] * 2047).astype(int), 0, 2047)] / 255.0)(np.asarray(Image.open(mh.D + "textures/" + n).convert("L"), float))
    def fin(v): # de la base aux sommets affinés, par le plus proche
        from scipy.spatial import cKDTree; tr = cKDTree(V); dd, ii = tr.query(W, k=4); ww = 1 / np.maximum(1e-5, dd) ** 2; return (v[I][ii] * ww).sum(1) / ww.sum(1)
    LV = S_((porter(fin(lv)) - .30) / .20); OR = S_((porter(fin(masque("mpfb_ears.jpg"))) - .2) / .5); PA = S_((porter(fin(masque("mpfb_eyelids.jpg"))) - .2) / .5)
    ax_, ay, az = np.abs(p[:, 0]), p[:, 1], p[:, 2]; Q = np.stack([ax_, ay, az], 1)
    nz = W[(np.abs(W[:, 0]) < .012) & (W[:, 1] < q[1] - r) & (W[:, 1] > m[1] + .02)]; nez = nz[np.argmax(nz[:, 2])]; li = LV.reshape(H, L) > .5; coin = P[li][np.argmax(np.abs(P[li][:, 0]))]; coin = np.abs(coin) * [1, 1, 1]; print("nez", nez.round(3), "coin", coin.round(3), "oeil", q.round(3), round(r, 4), "bouche", m.round(3))
    bosse = lambda c, s_: np.exp(-(((Q - np.asarray(c)) / np.asarray(s_)) ** 2).sum(1))
    aile = np.array([.030, nez[1] - .004, nez[2] - .034]); joue = np.array([q[0] * 1.35, nez[1] + .006, q[2] - .010]); menton = np.array([0, m[1] - .075, m[2]])
    SANG = .85 * bosse([0, nez[1] + .004, nez[2]], [.030, .030, .040]) + .75 * bosse(aile, [.018, .020, .030]) + .62 * bosse(joue, [.052, .044, .070]) + .85 * OR + .32 * bosse(menton, [.040, .030, .05]) + .42 * PA + .38 * bosse([q[0], q[1] - r * 1.25, q[2]], [r * 1.5, r * .7, r * 2]); SANG = np.clip(SANG * (1 + 1.1 * bruit(Q, 60, 1)), 0, 1)
    MINCE = np.clip(OR + .75 * bosse(aile, [.016, .016, .026]), 0, 1)
    # ---------- le relief, en mètres (sur la vraie tête)
    def ligne(pts, prof, large, bords_=.35, effile=True, vague=0.0, g=0):
        """un pli le long de points posés sur la peau"""
        c = o3.lisser_chemin(np.asarray(pts, float), 36); c = np.stack([np.abs(c[:, 0]), c[:, 1], c[:, 2]], 1); bas, haut = c.min(0) - large * 6, c.max(0) + large * 6; ii = np.where(((Q > bas) & (Q < haut)).all(1))[0]; h = np.zeros(len(Q))
        if not len(ii): return h
        z = Q[ii] + (np.array([0, 1.0, 0]) * (vague * bruit(Q[ii], 40, g))[:, None] if vague else 0); a, b_ = c[:-1], c[1:]; d = b_ - a; dd = (d ** 2).sum(1); mieux = np.full(len(ii), 9.0); u = np.zeros(len(ii))
        for s in range(len(a)): tt = np.clip(((z - a[s]) @ d[s]) / dd[s], 0, 1); e_ = np.linalg.norm(z - a[s] - tt[:, None] * d[s], axis=1); o = e_ < mieux; mieux = np.where(o, e_, mieux); u = np.where(o, (s + tt) / len(a), u)
        f = np.sin(np.pi * np.clip(u, 0, 1)) ** .55 if effile else 1.0; x = mieux / large; h[ii] = f * prof * (-np.exp(-x * x) + bords_ * np.exp(-((x - 1.9) / 1.1) ** 2)); return h
    peau = lambda x, yy: (lambda h_: np.array(h_[0][:]) if h_[0] is not None else np.array([x, yy, q[2]]))(T.ray_cast(Vector((x, yy, 1.0)), Vector((0, 0, -1.0))))
    fr = q[1] + r * 1.9; haut = lambda x, dy: peau(x, fr + dy)
    A = np.zeros(len(Q)); B = np.zeros(len(Q))
    # adulte : le pli du nez à la bouche, la paupière, le dessous de l'œil, trois lignes au front, les stries des lèvres, le grain
    sillon = [peau(aile[0] + .006, aile[1] + .014), peau(aile[0] + .016, aile[1] - .008), peau(coin[0] + .010, coin[1] + .020), peau(coin[0] + .012, coin[1] - .004)]
    A += ligne(sillon, .00055, .0065, .25); paup = lambda dy, ouv, x0=-1.15, x1=1.25: [peau(q[0] + r * x * ouv, q[1] + r * (dy - .42 * abs(x) ** 2.2 * np.sign(dy) * .8)) for x in np.linspace(x0, x1, 7)]
    A += ligne(paup(.98, 1.0), .00050, .0036, .2) + ligne(paup(-1.05, .92), .00028, .0040, .2) + ligne(paup(-1.42, .85, -.6, 1.2), .00016, .0040, .2)
    for i, dy in enumerate((.020, .046, .072)): A += ligne([haut(x, dy + .006 * np.cos(x * 28)) for x in np.linspace(0, .085 - .008 * i, 7)], .00016, .0030, .3, vague=.006, g=i)
    A += ligne([peau(.012, q[1] + r * .9), peau(.014, q[1] + r * 1.6), peau(.017, q[1] + r * 2.2)], .00016, .0032, .3)
    A += ligne([peau(0.0, coin[1] - .034), peau(.018, coin[1] - .035), peau(.034, coin[1] - .030)], .00045, .0070, .1) # sous la lèvre
    stries = np.sin(ax_ * 2 * np.pi / .0030 + 5 * bruit(Q, 90, 3) + (ay - m[1]) * 40) * .5 + .5; A += LV * -.00016 * stries ** 2; A += .00016 * bruit(Q, 220, 5, 2) * (1 - LV) + .00022 * bruit(Q, 85, 6, 2) * (1 - LV) + .00030 * bosse(menton, [.035, .026, .05]) * bruit(Q, 170, 7, 2)
    for yy in (1.470, 1.515): A += ligne([[.0, yy, .30], [.06, yy + .004, .28], [.11, yy + .012, .20], [.14, yy + .03, .1]], .0, .004)
    # vieux : tout se creuse
    for i, dy in enumerate((.008, .026, .046, .067, .088)): B += ligne([haut(x, dy + .009 * np.cos(x * 30 + i)) for x in np.linspace(0, .100 - .010 * i, 8)], .00078 - .00008 * i, .0044, .40, vague=.012, g=10 + i)
    for x0, k_ in ((.012, 1.0), (.024, .55)): B += ligne([peau(x0, q[1] + r * .7), peau(x0 + .002, q[1] + r * 1.5), peau(x0 + .008, q[1] + r * 2.4)], .00085 * k_, .0040, .35)
    ext = np.array([q[0] + r * 1.32, q[1] - r * .10])
    for a_, lg, k_ in ((52, 1.5, .5), (28, 1.9, .85), (4, 2.0, 1.0), (-20, 1.8, .85), (-44, 1.5, .55)): d = np.array([np.cos(R(a_)), np.sin(R(a_))]); B += ligne([peau(*(ext + d * r * u)) for u in np.linspace(.22, lg, 5)], .00055 * k_, .0030, .4, vague=.004, g=int(a_))
    B += ligne(paup(-1.28, 1.0, -.9, 1.3), .00070, .0048, .5) + ligne(paup(-1.75, .95, -.5, 1.2), .00050, .0050, .4) + ligne(paup(-2.2, .9, -.1, 1.1), .00030, .0050, .3) + ligne(paup(1.12, 1.02), .00060, .0040, .3)
    B += ligne([sillon[0] + [0, .010, -.002], *sillon[1:], peau(coin[0] + .018, coin[1] - .026)], .00140, .0080, .45) + ligne([peau(coin[0] + .006, coin[1] - .006), peau(coin[0] + .012, coin[1] - .028), peau(coin[0] + .010, coin[1] - .050)], .00090, .0060, .35) + ligne([peau(coin[0] + .040, coin[1] + .040), peau(coin[0] + .046, coin[1] + .008), peau(coin[0] + .040, coin[1] - .030)], .00050, .0065, .3)
    for i in range(9): x = .004 + i * .0062; B += ligne([peau(x, coin[1] + .020 + .006 * (i % 2)), peau(x * 1.01, coin[1] + .009)], .00030, .0020, .3)
    B += .00055 * bruit(Q * [1, 2.2, 1], 95, 20, 2) * S_((ax_ - .03) / .04) * (1 - LV) + .00030 * bruit(Q, 260, 21, 2) + LV * -.00022 * stries
    for yy, k_ in ((1.455, 1.0), (1.490, .8), (1.525, .7)): B += ligne([Q[np.argmin(np.linalg.norm(Q - [x, yy + .10 * x, .35], axis=1) + 50 * np.abs(ay - yy - .10 * x))] for x in np.linspace(0, .13, 6)], .0008 * k_, .0050, .3, vague=.010, g=30)
    plat = lambda h: h.reshape(H, L)
    def pentes(h):
        h = plat(h); du = np.gradient(np.concatenate([h[:, :1], h, h[:, -1:]], 1), axis=1)[:, 1:-1] * L; dv = np.gradient(h, axis=0) * H; return np.clip(du / .30 + .5, 0, 1), np.clip(dv / .30 + .5, 0, 1)
    pl = np.dstack([*pentes(A), *pentes(B)]); te = np.dstack([plat(LV), plat(SANG), plat(np.clip((AO - .30) / .68, 0, 1) ** 1.5), plat(MINCE)])
    import io
    os.makedirs(sortie, exist_ok=True)
    for n, a in (("plis", pl), ("teint", te)):
        im = Image.fromarray(np.round(a[::-1] * 255).astype(np.uint8), "RGBA"); im.save(sortie + f"visage-{n}.webp", lossless=n == "plis", quality=92, exact=True, method=6); print(n, os.path.getsize(sortie + f"visage-{n}.webp") // 1024, "Ko")
    np.savez_compressed("/tmp/pir3/peau.npz", A=plat(A), B=plat(B), te=te); print("fini", round(time.time() - t0, 1), "s")
if __name__ == "__main__": main(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "..", "modeles", "pirates") + os.sep)
