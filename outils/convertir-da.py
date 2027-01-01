# Passe une ancienne feuille de style dans la DA de janvier 2027 : noir, violet, rose ; des angles droits ; plus d'ombres franches, d'inclinaisons,
# de dégradés dans les lettres ni de petites capitales espacées. La mise en page ne change pas.     python3 outils/convertir-da.py site.css duel.css …
import re, sys, colorsys
def rampe(L, P):
    for (a, x), (b, y) in zip(P, P[1:]):
        if L <= b: t = (L - a) / (b - a or 1); return tuple(round(p + (q - p) * t) for p, q in zip(x, y))
    return P[-1][1]
h = lambda s: tuple(int(s[i:i + 2], 16) for i in (1, 3, 5))
VIOLET = [(0, h("#000000")), (.10, h("#0e041f")), (.20, h("#1d0a42")), (.34, h("#3a1290")), (.48, h("#5b21e6")), (.64, h("#8b4dff")), (.80, h("#c9adff")), (.93, h("#f0e7ff")), (1, h("#ffffff"))]
ROSE = [(0, h("#000000")), (.10, h("#1c0313")), (.20, h("#43082c")), (.34, h("#8d1152")), (.50, h("#e01f74")), (.60, h("#ff2f86")), (.76, h("#ff7db6")), (.88, h("#ffb7d6")), (.95, h("#ffe4f0")), (1, h("#ffffff"))]
def teindre(r, g, b):
    H, L, S = colorsys.rgb_to_hls(r / 255, g / 255, b / 255); H *= 360
    if S < .10 or L > .965 or L < .02: return rampe(L, VIOLET) if .02 < L < .9 else ((255, 255, 255) if L >= .9 else (0, 0, 0))
    if L < .17: return rampe(L, VIOLET)                      # les fonds sombres : du noir au violet
    chaud = H < 75 or H >= 300                               # le chaud (or, orange, rouge, rose) devient rose ; le froid (vert, bleu, violet) devient violet
    return rampe(L, ROSE if chaud else VIOLET)
def couleur(m):
    t = m.group(0)
    if t[0] == "#":
        x = t[1:]; a = ""
        if len(x) in (3, 4): x = "".join(c * 2 for c in x)
        if len(x) == 8: x, a = x[:6], x[6:]
        if len(x) != 6: return t
        return "#%02x%02x%02x" % teindre(*(int(x[i:i + 2], 16) for i in (0, 2, 4))) + a
    q = re.match(r"rgba?\(\s*(\d+)[ ,]+(\d+)[ ,]+(\d+)\s*(.*)\)$", t)
    return t if not q else t[:t.index("(")] + "(" + (", " if "," in t else " ").join(map(str, teindre(*map(int, q.groups()[:3])))) + q.group(4) + ")"
def decouper(v):                                             # couper aux virgules qui ne sont pas dans des parenthèses
    o = [""]; d = 0
    for c in v:
        d += (c == "(") - (c == ")")
        if c == "," and d == 0: o.append("")
        else: o[-1] += c
    return o
COUL = re.compile(r"#[0-9a-fA-F]{3,8}\b(?![\w-])|rgba?\([^()]*\)")
JETONS = {"--rayon": "0px", "--ombre": "transparent", "--titre": '"Archivo Gros", "Archivo", system-ui, sans-serif', "--fort": 'var(--lettres)', "--texte": 'var(--lettres)', "--mono": "var(--lettres)", "--sfx": '"Archivo Gros", "Archivo", sans-serif', "--degrade": "linear-gradient(#ff2f86, #ff2f86)", "--degrade-doux": "linear-gradient(#1d0a42, #1d0a42)",
    "--vide": "#000", "--abysse": "#0e041f", "--nuit": "#1d0a42", "--panneau": "linear-gradient(#1d0a42, #1d0a42)", "--verre": "#1d0a42", "--verre-fort": "#2a1259", "--violet": "#8b4dff", "--violet-clair": "#c9adff", "--rose": "#ff2f86", "--rose-fonce": "#c4155f", "--blanc": "#fff", "--brume": "#e6dcf8", "--terne": "#b3a1d4", "--ligne": "#3f1a80", "--ligne-douce": "#341468", "--papier": "#ff2f86", "--encre": "#000", "--rebond": "cubic-bezier(.16, 1, .3, 1)", "--entete": "60px"}
TRAME = re.compile(r"radial-gradient\(\s*(?:#[0-9a-fA-F]+|rgba?\([^()]*\)|var\([^()]*\))\s+[\d.]{1,4}px\s*,\s*(?:transparent|rgba?\([^()]*\))\s+[\d.]{1,4}px\s*\)")
def declaration(p, v, cles, sel):
    v = TRAME.sub("linear-gradient(transparent, transparent)", v)   # les points de trame s'en vont
    b = p.strip().lower(); w = v
    if b in JETONS and ":root" in sel: return p, " " + JETONS[b]
    if b.startswith("border") and b.endswith("radius"): return p, v if re.fullmatch(r"\s*(50%|inherit)\s*(!important)?\s*", v) else " 0"
    if b == "box-shadow" and not cles:                       # l'ombre franche (sans flou) et le flou gris disparaissent ; un vrai halo ou un filet restent
        bouts = [x for x in decouper(v) if re.search(r"inset|(^|\s)0 0 (?!0)", x)]
        w = ",".join(bouts) if bouts else " none"
    if b == "text-shadow" and not cles and not re.search(r"(^|[\s,])0 0 \d", v): return p, " none"
    if b == "text-transform" and "uppercase" in v: return p, " none"
    if b == "letter-spacing" and re.match(r"\s*0?\.\d+em", v): return p, " 0"
    if b == "transform" and not cles and re.fullmatch(r"\s*(rotate\(-?\d*\.?\d+deg\)|skew[XY]?\([^)]*\))\s*", v) and not re.search(r"(45|90|180|135|225|270)deg", v): return p, " none"
    if b == "rotate" and not cles and re.fullmatch(r"\s*-?\d?(\.\d+)?deg\s*", v): return p, " none"
    if b.startswith(("border", "outline")) and "dashed" in v: v = w = v.replace("dashed", "solid")
    if b in ("background", "background-color") and re.fullmatch(r"\s*(#fff|#ffffff|white)\s*", v, re.I): return p, " #0e041f"
    if b == "font-size" and re.fullmatch(r"\s*1[0-4](\.\d+)?px\s*", v): return p, " 15px" if float(v.strip()[:-2]) >= 12.5 else " 13.5px"   # les petites lettres se lisent
    if b == "font-weight" and v.strip() in ("900", "800"): w = " 750"
    return p, COUL.sub(couleur, w)
def convertir(css):
    out = []; pile = []; i = 0; n = len(css); tampon = ""; cles = lambda: any("@keyframes" in s or "@-webkit-keyframes" in s for s in pile)
    def vider():
        nonlocal tampon
        t = tampon; tampon = ""; m = re.match(r"(\s*)([-\w]+)(\s*):(.*)$", t, re.S)
        if not m or not pile or pile[-1].lstrip().startswith(("@media", "@supports")): return t
        p, v = declaration(m.group(2), m.group(4), cles(), pile[-1]); return m.group(1) + p + m.group(3) + ":" + v
    while i < n:
        c = css[i]
        if css.startswith("/*", i): j = css.index("*/", i) + 2; (out.append(css[i:j]) if not tampon.strip() else None); i = j; continue
        if c in "\"'": 
            j = i + 1
            while css[j] != c: j += 2 if css[j] == "\\" else 1
            tampon += css[i:j + 1]; i = j + 1; continue
        if c == "(":                                          # les adresses de données (url) et les fonctions passent d'un bloc
            d = 0; j = i
            while True:
                if css[j] == "(": d += 1
                elif css[j] == ")": d -= 1
                elif css[j] in "\"'": q = css[j]; j = css.index(q, j + 1)
                j += 1
                if d == 0: break
            tampon += css[i:j]; i = j; continue
        if c == "{": pile.append(tampon); out.append(tampon + "{"); tampon = ""; i += 1; continue
        if c == "}": out.append(vider() + "}"); pile.pop() if pile else None; i += 1; continue
        if c == ";": out.append((vider() if pile else tampon) + ";"); tampon = ""; i += 1; continue
        tampon += c; i += 1
    return "".join(out) + tampon
if __name__ == "__main__":
    for f in sys.argv[1:]:
        s = open(f, encoding="utf-8").read(); r = convertir(s); open(f, "w", encoding="utf-8").write(r); print(f, len(s), "→", len(r), "accolades", r.count("{") - r.count("}"))
