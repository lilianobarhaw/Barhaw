# Les visages : des mélanges de formes de la base libre, poussés vers un style de jeu (grands yeux, traits francs)
import numpy as np, mh, corps, yeux
def deux(nom, w): return {f"{nom.replace('*', 'l')}": w, f"{nom.replace('*', 'r')}": w}
def mix(*ds):
    r = {}
    for d in ds:
        for k, v in d.items(): r[k] = r.get(k, 0) + v
    return r
E = "expression/units/caucasian/"
GENRE = {
 "homme": mix(deux("eyes/*-eye-scale-incr", .75), {"head/head-square": .25, "chin/chin-prominent-incr": .55, "chin/chin-width-incr": .45, "chin/chin-bones-incr": .45, "chin/chin-height-incr": .25}, deux("cheek/*-cheek-bones-incr", .7),
        {"nose/nose-scale-horiz-incr": .45, "nose/nose-scale-depth-incr": .55, "nose/nose-point-width-incr": .5, "mouth/mouth-scale-horiz-incr": .55, "mouth/mouth-lowerlip-volume-incr": .35, "eyebrows/eyebrows-trans-forward": .7, "forehead/forehead-temple-incr": .3}, deux("ears/*-ear-scale-incr", .35), deux("eyes/*-eye-bag-decr", .8)),
 "femme": mix(deux("eyes/*-eye-scale-incr", 1.0), {"head/head-oval": .45, "chin/chin-width-decr": .35, "chin/chin-triangle": .35, "chin/chin-prominent-incr": .25}, deux("cheek/*-cheek-bones-incr", .6), deux("cheek/*-cheek-volume-incr", .35),
        {"nose/nose-scale-vert-decr": .35, "nose/nose-point-up": .45, "nose/nose-width2-decr": .4, "nose/nose-nostrils-width-decr": .3, "mouth/mouth-upperlip-volume-incr": .9, "mouth/mouth-lowerlip-volume-incr": .9, "mouth/mouth-cupidsbow-incr": .4}, deux("eyes/*-eye-corner2-up", .35), deux("eyes/*-eye-bag-decr", 1)),
}
VISAGE = {
 "ovale": {"head/head-oval": .35},
 "carre": {"head/head-square": .75, "chin/chin-width-incr": .7, "chin/chin-bones-incr": .6},
 "long": {"head/head-rectangular": .5, "head/head-scale-vert-incr": .35, "chin/chin-height-incr": .55},
 "anguleux": mix({"head/head-diamond": .6, "chin/chin-triangle": .6, "chin/chin-prominent-incr": .4}, deux("cheek/*-cheek-bones-incr", .8), deux("cheek/*-cheek-volume-decr", .7)),
}
NEZ = {
 "droit": {"nose/nose-greek-incr": .25},
 "crochu": {"nose/nose-hump-incr": 1.0, "nose/nose-point-down": .9, "nose/nose-scale-depth-incr": .7, "nose/nose-curve-convex": .6, "nose/nose-width1-decr": .3},
 "gros": {"nose/nose-volume-incr": 1.0, "nose/nose-point-width-incr": 1.0, "nose/nose-scale-horiz-incr": .6, "nose/nose-flaring-incr": .6},
 "retrousse": {"nose/nose-point-up": 1.0, "nose/nose-curve-concave": .8, "nose/nose-base-up": .5, "nose/nose-scale-vert-decr": .3},
 "casse": {"nose/nose-hump-incr": .8, "nose/nose-width2-incr": .8, "nose/nose-compression-compress": .3},
}
YEUX = {
 "amande": deux("eyes/*-eye-corner2-up", .2),
 "ronds": mix(deux("eyes/*-eye-height2-incr", .8), deux("eyes/*-eye-scale-incr", .3)),
 "plisses": mix(deux("eyes/*-eye-height2-decr", .7), deux("eyes/*-eye-height1-decr", .4), deux("eyes/*-eye-eyefold-down", .5)),
}
def ex(n, w): return {E + n: w}
OUVRE = mix(ex("eye-left-opened-up", .35), ex("eye-right-opened-up", .35))
EXPRESSION = {
 "sourire": mix(ex("mouth-corner-puller", .75), ex("eyebrows-left-up", .15), ex("eyebrows-right-up", .3)),
 "serieux": mix(ex("mouth-compression", .3), ex("eyebrows-left-down", .35), ex("eyebrows-right-down", .35)),
 "feroce": mix(ex("mouth-upward-retraction", .7), ex("mouth-open", .35), ex("eyebrows-left-down", 1), ex("eyebrows-right-down", 1), ex("nose-compression", .6), ex("eye-left-slit", .3), ex("eye-right-slit", .3)),
 "rieur": mix(ex("mouth-corner-puller", 1), ex("mouth-open", .55), ex("mouth-parling", .4), ex("eye-left-slit", .45), ex("eye-right-slit", .45), ex("eyebrows-left-up", .5), ex("eyebrows-right-up", .5)),
}
def gonfler_yeux(V, a=.42, R=.33):
    for c in "lr":
        q, r, I = yeux.centre(V, c); d = V - q; k = 1 + a * np.exp(-((d * [1, 1.05, .8]) ** 2).sum(1) / R ** 2)[:, None]; V = q + d * k
    return V
def formes(genre="homme", visage="ovale", nez="droit", yeux_="amande", expression="sourire"):
    return mix(GENRE[genre], VISAGE[visage], NEZ[nez], YEUX[yeux_], EXPRESSION[expression], OUVRE)
def corps_de(genre="homme", visage="ovale", nez="droit", yeux_="amande", expression="sourire", muscle=.62, gras=.5, age="young", gonfle=(.42, .33)):
    import style
    V = mh.appliquer(corps.b["V"], {**mh.macro(genre=1.0 if genre == "homme" else 0.0, muscle=muscle, poids=gras, age=age)})
    V = mh.appliquer(V, formes(genre, visage, nez, yeux_, expression)); V = gonfler_yeux(V, *gonfle)
    X, S, N = style.proportionner(V, corps.PROP); y = X[corps.BI][:, 1]; e = 1.9 / (y.max() - y.min()); X = (X - [0, y.min(), 0]) * e
    J = {n: ((N[n]["t"] - [0, y.min(), 0]) * e, ((S[n]["bout"] - S[n]["tete"]) @ N[n]["A"].T + N[n]["t"] - [0, y.min(), 0]) * e) for n in S}
    return X, J, e
