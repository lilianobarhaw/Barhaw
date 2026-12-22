# LE MONDE (l'accueil de la VF 1.0) : la barque à lanterne. Chaque visiteur du site en a une, sur la même mer que les autres.
# Très légère (elle est dessinée jusqu'à 150 fois) : une coque, deux bancs, deux rames, un petit marin, une lanterne au bout
# d'une perche. La lanterne (« lumiere ») et la bande de couleur (« rose ») sont reteintées par le site, visiteur par visiteur.
import math, os, random
import barhaw_niveau5 as N
import barhaw_port_v5 as P

T, Rz, Ry, Rx = P.T, P.Rz, N.Ry if hasattr(N, "Ry") else P.Ry, N.Rx if hasattr(N, "Rx") else P.Rx


def mailles():
    rng = random.Random(77)
    L, U, C = N.Maille("barque_corps"), N.Maille("barque_lumieres"), N.Maille("barque_bande")
    M = T(0, 0, 0)
    sec = P.coque(L, M, 1.5, 0.62, 0.2, "planches", 7, franc=0.12, dedans="planches_claires")
    # la lisse : une bande peinte, à la couleur du visiteur
    for i in range(len(sec) - 1):
        for k in (0, 4):
            a, b = sec[i][k], sec[i + 1][k]
            C.ajouter(*N.poutre((a[0], a[1], a[2] + 0.018), (b[0], b[1], b[2] + 0.018), 0.05, 0.036), "rose", M)
    L.ajouter(*N.boite(1.15, 0.42, 0.012), "planches_sombres", M @ T(0, 0, -0.07))
    for xb in (-0.36, 0.05, 0.4):
        L.ajouter(*N.boite(0.12, 0.5, 0.022, bas=True), "planches_claires", M @ T(xb, 0, 0.06))
    # deux rames, posées en travers
    for s in (-1, 1):
        L.ajouter(*N.poutre((-0.02, s * 0.16, 0.13), (-0.3, s * 0.92, -0.02), 0.026), "planches_claires", M)
        L.ajouter(*N.poutre((-0.28, s * 0.86, 0.0), (-0.34, s * 1.02, -0.05), 0.075, 0.016), "planches_claires", M)
    # le marin, assis au milieu, le nez vers la proue ; un coffre et un cordage à ses pieds
    P.personnage(L, rng, 0.03, 0.0, 0.0, 0.0) if False else None
    L.ajouter(*N.tube([(-0.02, 0, 0.09), (-0.01, 0, 0.2), (0.0, 0, 0.31)], [0.075, 0.07, 0.045], 6), "tissu_bleu", M)
    L.ajouter(*N.sphere(0.062, 8, 6), "peau", M @ T(0.012, 0, 0.385))
    L.ajouter(*N.cylindre(0.12, 0.112, 0.014, 9), "sable", M @ T(0.004, 0, 0.415))
    L.ajouter(*N.cylindre(0.062, 0.05, 0.05, 8), "sable", M @ T(0.004, 0, 0.425))
    for s in (-1, 1):
        L.ajouter(*N.tube([(0.0, s * 0.065, 0.28), (0.07, s * 0.1, 0.2), (0.03, s * 0.17, 0.14)], [0.026, 0.022, 0.018], 5), "tissu_bleu", M)
        L.ajouter(*N.tube([(0.0, s * 0.045, 0.1), (0.16, s * 0.05, 0.1), (0.19, s * 0.05, 0.0)], [0.036, 0.03, 0.026], 5), "tissu_sombre", M)
    L.ajouter(*N.boite(0.2, 0.16, 0.12), "poutre", M @ T(-0.52, 0, -0.03))
    # la perche et la lanterne, à la proue
    L.ajouter(*N.tube([(0.58, 0, 0.05), (0.62, 0, 0.45), (0.68, 0, 0.72), (0.82, 0, 0.8)], [0.022, 0.018, 0.015, 0.012], 5), "planches_sombres", M)
    L.ajouter(*N.poutre((0.82, 0, 0.8), (0.82, 0, 0.72), 0.01), "fer", M)
    L.ajouter(*N.cylindre(0.06, 0.02, 0.05, 6), "fer", M @ T(0.82, 0, 0.69))
    U.ajouter(*N.sphere(0.075, 8, 6, 1.1), "lumiere", M @ T(0.82, 0, 0.615))
    L.ajouter(*N.cylindre(0.045, 0.055, 0.03, 6), "fer", M @ T(0.82, 0, 0.515))
    return L, U, C


def construire(taille=512, echantillons=96):
    import bpy
    L, U, C = mailles()
    coll = N.collection("monde_barque")
    infos = {"finesse": [round(x, 2) for x in N.emballer([L], taille)], "triangles": [m.triangles() for m in (L, U, C)]}
    N.soleil_et_ciel()
    corps = N.objet(L, coll, "barque_corps", extras={"role": "decor"})
    lum = N.objet(U, coll, "barque_lumieres", extras={"role": "decor"})
    bande = N.objet(C, coll, "barque_bande", extras={"role": "decor"})
    infos["rendu"] = N.rendre("monde-barque", (2.6, -2.8, 1.7), (0.05, 0, 0.25), 50, (900, 700), 48, collections=["monde_barque"])
    glb = os.path.join(N.dossier(), "glb")
    lum.hide_render = True
    infos["jour"] = N.cuire_ensemble([corps], os.path.join(glb, "monde-barque.png"), taille, echantillons, nom="barque")
    lum.hide_render = False
    infos["glb"] = N.exporter("monde_barque", "monde-barque.glb", couleurs=False)
    return infos
