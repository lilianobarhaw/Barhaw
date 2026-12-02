# les titres d'un fruit, en trois calques transparents (1080 × 1080), dessinés par le navigateur avec les polices du site :
#   python3 titres.py  → titres/<fruit>-1.png (la ligne du haut), -2 (le nom), -3 (le pouvoir et la rareté)
import json, sys, os
from playwright.sync_api import sync_playwright
from catalogue import FRUITS, RARETES
os.makedirs("titres", exist_ok=True)
PAGE = """<!DOCTYPE html><html><head><meta charset="utf-8"><link rel="stylesheet" href="/polices/polices.css">
<style>
html,body{margin:0;background:transparent}
body{width:1080px;height:1080px;position:relative;overflow:hidden;font-family:"M PLUS Rounded 1c",sans-serif;color:#fff}
.c{position:absolute;left:0;right:0;text-align:center}
#l1{top:806px;font-weight:700;font-size:25px;letter-spacing:.42em;text-indent:.42em;color:VAR_CLAIR;text-shadow:0 2px 14px rgba(0,0,0,.9)}
#l2{top:838px;font-family:"Dela Gothic One",sans-serif;font-size:VAR_TAILLEpx;line-height:1.18;letter-spacing:.02em;
  background:linear-gradient(180deg,#ffffff 30%,VAR_CLAIR 78%,VAR_COULEUR 100%);-webkit-background-clip:text;background-clip:text;color:transparent;
  filter:drop-shadow(0 4px 0 rgba(0,0,0,.55)) drop-shadow(0 0 22px VAR_LUEUR)}
#l3{top:948px;font-weight:700;font-size:30px;display:flex;justify-content:center;align-items:center;gap:22px;text-shadow:0 2px 12px rgba(0,0,0,.9)}
.type{opacity:.92}
.pt{width:7px;height:7px;border-radius:50%;background:VAR_CLAIR;display:inline-block}
.rarete{font-size:23px;letter-spacing:.2em;padding:7px 20px 8px 24px;border-radius:999px;color:#1a0f06;font-weight:700;text-shadow:none;
  background:linear-gradient(180deg,VAR_CLAIR,VAR_COULEUR);box-shadow:0 0 0 2px rgba(255,255,255,.35) inset,0 0 26px VAR_LUEUR}
.et{letter-spacing:.06em;margin-right:8px}
#l0{top:44px;left:54px;right:54px;display:flex;justify-content:space-between;font-weight:700;font-size:21px;letter-spacing:.34em;color:rgba(255,255,255,.62);text-align:left}
</style></head><body>
<div class="c" id="l0"><span>VAR_ENTETE</span><span>VAR_NUM</span></div>
<div class="c" id="l1">VAR_GENRE · VAR_TYPE</div>
<div class="c" id="l2">VAR_NOM</div>
<div class="c" id="l3"><span class="type">VAR_POUVOIR</span><span class="pt"></span><span class="rarete"><span class="et">VAR_ETOILES</span>VAR_RARETE</span></div>
</body></html>"""
with sync_playwright() as p:
    nav = p.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox"])
    page = nav.new_page(viewport={"width": 1080, "height": 1080})
    for cle in (sys.argv[1:] or list(FRUITS)):
        F = FRUITS[cle]; R = RARETES[F["rarete"]]
        h = PAGE
        nom = F["nom"].upper()
        tech = F.get("genre") == "technique"
        for a, b in (("VAR_CLAIR", R["clair"]), ("VAR_COULEUR", R["couleur"]), ("VAR_LUEUR", R["lueur"]),
                     ("VAR_TAILLE", str(84 if len(nom) <= 12 else 70 if len(nom) <= 16 else 60 if len(nom) <= 20 else 50 if len(nom) <= 23 else 42 if len(nom) <= 27 else 36 if len(nom) <= 33 else 31)),
                     ("VAR_NOM", nom), ("VAR_TYPE", F["type"].upper()), ("VAR_POUVOIR", F["pouvoir"]), ("VAR_ETOILES", ("✦" if R["rang"] >= 5 else "") if tech else "★" * R["rang"]), ("VAR_RARETE", R["nom"].upper()),
                     ("VAR_ENTETE", "BARHAW · TECHNIQUES" if tech else "BARHAW · FRUITS DU DÉMON"), ("VAR_GENRE", "TECHNIQUE" if tech else "FRUIT DU DÉMON"),
                     ("VAR_NUM", f"RELIQUE {F['numero']:02d} / 13" if tech else f"N° {F['numero']:03d}")):
            h = h.replace(a, b)
        # (servie comme une page du faux site : les polices ne se chargent que depuis la même adresse)
        page.unroute("http://127.0.0.1:8124/__titre.html")
        page.route("http://127.0.0.1:8124/__titre.html", lambda route, demande, corps=h: route.fulfill(body=corps, content_type="text/html; charset=utf-8"))
        page.goto("http://127.0.0.1:8124/__titre.html", wait_until="load", timeout=20000)
        page.evaluate("async () => { await Promise.all([document.fonts.load('400 80px \"Dela Gothic One\"', 'MERA'), document.fonts.load('700 30px \"M PLUS Rounded 1c\"', 'Le fruit')]); await document.fonts.ready; }")
        page.wait_for_timeout(300)
        polices = page.evaluate("() => [...document.fonts].filter((f) => f.status === 'loaded').length")
        for k in range(4):
            page.evaluate("(k) => { for (let i = 0; i < 4; i++) document.getElementById('l' + i).style.visibility = i === k ? 'visible' : 'hidden'; }", k)
            page.screenshot(path=f"titres/{cle}-{k}.png", omit_background=True)
        print(cle, "ok,", polices, "polices chargées")
    nav.close()
