# Rend un texte avec les polices du site (Chrome sans écran) : un masque net, grand, blanc sur transparent.
import asyncio, pathlib, sys, json
from playwright.async_api import async_playwright
import chemins
DEPOT = pathlib.Path(chemins.DEPOT)

PAGE = """<!doctype html><html><head><meta charset="utf-8"><link rel="stylesheet" href="/polices/polices.css">
<style>html,body{margin:0;background:transparent}#t{display:inline-block;white-space:pre;color:#fff;line-height:1.6;padding:40px 60px;font-family:"M PLUS Rounded 1c";}</style></head>
<body><span id="t"></span></body></html>"""

async def rendre(travaux):
    """travaux : [(fichier, texte, taille_px, graisse, espacement_em)]"""
    async with async_playwright() as p:
        nav = await p.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox"])
        page = await nav.new_page(viewport={"width": 5200, "height": 900})
        async def servir(route):
            ch = route.request.url.split("//", 1)[1].split("/", 1)[1].split("?")[0]
            if ch == "": return await route.fulfill(status=200, content_type="text/html; charset=utf-8", body=PAGE)
            f = DEPOT / ch
            if not ch.startswith("polices/") or not f.is_file(): return await route.fulfill(status=404, body="")
            await route.fulfill(status=200, content_type="text/css" if f.suffix == ".css" else "font/woff2", body=f.read_bytes())
        await page.route("**/*", servir)
        await page.goto("http://texte.essai/")
        for fichier, texte, taille, graisse, esp in travaux:
            await page.evaluate("""async ([texte, taille, graisse, esp]) => {
              const t = document.getElementById('t');
              t.textContent = texte; t.style.fontSize = taille + 'px'; t.style.fontWeight = graisse; t.style.letterSpacing = esp + 'em';
              await document.fonts.load(`${graisse} ${taille}px "M PLUS Rounded 1c"`, texte); await document.fonts.ready;
            }""", [texte, taille, graisse, esp])
            await page.locator("#t").screenshot(path=fichier, omit_background=True)
        await nav.close()

if __name__ == "__main__":
    asyncio.run(rendre(json.loads(sys.argv[1])))
