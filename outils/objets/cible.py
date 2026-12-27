#!/usr/bin/env python3
"""La cible du titre « Le Spike des potes » et de son lien dans le menu : img/objets/cible.webp.

Le même genre de petit objet que ceux de outils/blender/barhaw_objets.py (mêmes couleurs, même caméra, même soleil, même
trait d'encre), mais sans Blender : la scène est faite avec le three.js du site, dans un navigateur, puis le trait est posé ici.
Tout est inventé : une cible de tir de fête foraine sur ses pieds en bois, et un viseur qui flotte devant.

  python3 outils/objets/cible.py            (il faut playwright, numpy, opencv et Pillow)
"""
import asyncio, base64, functools, http.server, io, os, threading
import cv2
import numpy as np
from PIL import Image
from playwright.async_api import async_playwright

DEPOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
T = 1280  # la taille du dessin, avant de le réduire
TRAIT = (0x71, 0x53, 0x3D)
PAGE = """<!doctype html><meta charset=utf-8><script type=module>
import * as T from "/js/three-r170.module.min.js";
const P = { bois: 0x7a3b2e, bois_fonce: 0x4a2219, bois_clair: 0xd2a676, rose: 0xff4f9a, violet: 0x9b4dff, or: 0xffd36b, creme: 0xfbf1df, turquoise: 0x3fd0c9, noir: 0x1f1a22 };
// comme dans Blender : z vers le haut, les formes posées sur z = 0
const boite = (x, y, z) => new T.BoxGeometry(x, y, z).translate(0, 0, z / 2);
const cyl = (r1, r2, h, n = 12) => new T.CylinderGeometry(r2, r1, h, n).rotateX(Math.PI / 2).translate(0, 0, h / 2);
const tore = (R, r, n = 48, m = 10) => new T.TorusGeometry(R, r, m, n);
function etoile(r1, r2, ep, bombe) {
  const p = [], v = []; for (let k = 0; k < 10; k++) { const a = Math.PI / 2 + k * Math.PI / 5, r = k % 2 ? r2 : r1; p.push([Math.cos(a) * r, Math.sin(a) * r]); }
  const tri = (...s) => s.forEach((x) => v.push(...x));
  for (let k = 0; k < 10; k++) { const a = p[k], b = p[(k + 1) % 10]; tri([...a, ep / 2], [...b, ep / 2], [0, 0, ep / 2 + bombe * r2]); tri([...b, ep / 2], [...a, ep / 2], [...a, -ep / 2]); tri([...b, ep / 2], [...a, -ep / 2], [...b, -ep / 2]); }
  const g = new T.BufferGeometry(); g.setAttribute("position", new T.Float32BufferAttribute(v, 3)); g.computeVertexNormals(); return g;
}
const scene = new T.Scene(), objet = new T.Group(); objet.rotation.x = -Math.PI / 2; scene.add(objet);
const pieces = [];
function poser(g, mat, loc = [0, 0, 0], rot = [0, 0, 0]) {
  const m = new T.Mesh(g, new T.MeshStandardMaterial({ color: P[mat], roughness: 0.42, metalness: 0 }));
  m.position.set(...loc); m.rotation.set(...rot, "ZYX"); m.castShadow = m.receiveShadow = true; objet.add(m); pieces.push(m);
}
const face = [Math.PI / 2, 0, 0], Z = 2.02;
// les pieds : deux devant, écartés, un derrière, une traverse
for (const s of [-1, 1]) poser(boite(0.17, 0.17, 1.75), "bois", [s * 0.86, 0.16, 0], [0, s * -0.2, 0]);
poser(boite(0.15, 0.15, 1.9), "bois_fonce", [0, 1.0, 0], [0.42, 0, 0]);
poser(boite(1.62, 0.12, 0.14), "bois_clair", [0, 0.1, 0.42]);
// la cible : ses anneaux, chacun un peu devant l'autre, et son cercle d'or
poser(cyl(1.3, 1.3, 0.22, 56), "bois_fonce", [0, 0.16, Z], face);
[[1.24, "violet"], [1.0, "creme"], [0.52, "rose"]].forEach(([r, c], k) => poser(cyl(r, r, 0.07, 56), c, [0, -0.05 - k * 0.045, Z], face));
poser(tore(1.29, 0.075, 56), "or", [0, -0.06, Z], face);
poser(etoile(0.42, 0.19, 0.08, 0.6), "or", [0, -0.25, Z], face);
// trois impacts, bien groupés
for (const [x, z] of [[-0.42, 0.42], [0.55, 0.3], [0.36, -0.6]]) poser(cyl(0.085, 0.07, 0.03, 14), "noir", [x, -0.165, Z + z], face);
// la caméra : la même que pour les autres objets (trois quarts, un peu au-dessus)
scene.updateMatrixWorld(true);
const boiteT = new T.Box3().setFromObject(objet), c = boiteT.getCenter(new T.Vector3()), R = boiteT.getSize(new T.Vector3()).length() / 2;
const enTrois = (x, y, z) => new T.Vector3(x, z, -y);
const cam = new T.PerspectiveCamera(2 * Math.atan(18 / 42) * 180 / Math.PI, 1, 0.1, 100); cam.position.copy(c).addScaledVector(enTrois(0.55, -0.85, 0.35).normalize(), R * 3); cam.lookAt(c);
// le viseur : sur la ligne entre la caméra et l'étoile, pour qu'il soit pile dessus
const S = enTrois(0, -0.3, Z), W = S.clone().addScaledVector(cam.position.clone().sub(S).normalize(), 0.95), V = [W.x, -W.z, W.y];
poser(tore(0.72, 0.062, 56), "turquoise", V, face);
for (const [x, z, l, h] of [[0.76, 0, 0.5, 0.13], [-0.76, 0, 0.5, 0.13], [0, 0.76, 0.13, 0.5], [0, -0.76, 0.13, 0.5]]) poser(new T.BoxGeometry(l, 0.1, h), "turquoise", [V[0] + x, V[1], V[2] + z]);
const e = new T.Euler(42 * Math.PI / 180, -18 * Math.PI / 180, -35 * Math.PI / 180, "ZYX"), rayon = new T.Vector3(0, 0, -1).applyEuler(e);
const soleil = new T.DirectionalLight(0xffffff, 3.2); soleil.position.copy(c).addScaledVector(enTrois(rayon.x, rayon.y, rayon.z), -9); soleil.target.position.copy(c); scene.add(soleil, soleil.target);
soleil.castShadow = true; soleil.shadow.mapSize.set(2048, 2048); soleil.shadow.radius = 6; soleil.shadow.bias = -0.0006; Object.assign(soleil.shadow.camera, { left: -3, right: 3, top: 3, bottom: -3, near: 1, far: 20 });
scene.add(new T.HemisphereLight(0xfff0d6, 0xc9b2b4, 3.1));
const r = new T.WebGLRenderer({ alpha: true, antialias: false, preserveDrawingBuffer: true }); r.setSize(TAILLE, TAILLE); r.shadowMap.enabled = true; r.shadowMap.type = T.PCFSoftShadowMap; r.toneMapping = T.NoToneMapping;
const image = () => { r.render(scene, cam); return r.domElement.toDataURL("image/png"); };
const sortie = { couleur: image() };
// pour le trait : quelle pièce, tournée comment, à quelle distance
r.outputColorSpace = T.LinearSRGBColorSpace;
const N = new T.ShaderMaterial({ vertexShader: "varying vec3 n; void main(){ n = normalMatrix * normal; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }", fragmentShader: "varying vec3 n; void main(){ gl_FragColor = vec4(normalize(n) * .5 + .5, 1.); }" });
for (const m of pieces) m.material = N; sortie.normale = image();
pieces.forEach((m, k) => { m.material = new T.MeshBasicMaterial({ color: new T.Color().setRGB((k + 1) / 255, 0, 0, T.LinearSRGBColorSpace) }); }); sortie.piece = image();
window.sortie = sortie;
</script>"""


class Site(http.server.SimpleHTTPRequestHandler):
    def do_GET(self):
        if self.path == "/cible-essai":
            c = PAGE.replace("TAILLE", str(T)).encode()
            self.send_response(200); self.send_header("content-type", "text/html; charset=utf-8"); self.end_headers(); self.wfile.write(c)
        else:
            super().do_GET()

    def log_message(self, *a):
        pass


async def dessiner():
    s = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(Site, directory=DEPOT))
    threading.Thread(target=s.serve_forever, daemon=True).start()
    async with async_playwright() as p:
        b = await p.chromium.launch(args=["--use-gl=swiftshader", "--enable-webgl", "--ignore-gpu-blocklist"])
        page = await b.new_page()
        page.on("pageerror", lambda e: print("erreur :", e))
        await page.goto(f"http://127.0.0.1:{s.server_port}/cible-essai")
        await page.wait_for_function("window.sortie", timeout=60000)
        x = await page.evaluate("window.sortie")
        await b.close()
    s.shutdown()
    return {k: np.array(Image.open(io.BytesIO(base64.b64decode(v.split(",")[1]))).convert("RGBA")) for k, v in x.items()}


def encrer(x, epais=5):
    """Le trait : là où la pièce change, ou là où la surface tourne d'un coup (comme Freestyle dans Blender)."""
    piece = x["piece"][..., 0].astype(np.int16) * (x["piece"][..., 3] > 0)
    n = x["normale"][..., :3].astype(np.float32) / 127.5 - 1
    bord = np.zeros(piece.shape, np.uint8)
    for dy, dx in ((0, 1), (1, 0)):
        a, b = piece[: T - dy, : T - dx], piece[dy:, dx:]
        plie = (n[: T - dy, : T - dx] * n[dy:, dx:]).sum(-1) < 0.5
        bord[: T - dy, : T - dx] |= ((a != b) | (plie & (a > 0) & (b > 0))).astype(np.uint8)
    trait = cv2.dilate(bord, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (2 * epais + 1, 2 * epais + 1)))
    a = np.maximum((piece > 0).astype(np.uint8), trait)
    im = x["couleur"].copy()
    im[trait > 0, :3] = TRAIT
    im[..., 3] = a * 255
    return im


def reduire(im, h=160, marge=2):
    ys, xs = np.nonzero(im[..., 3])
    im = im[ys.min():ys.max() + 1, xs.min():xs.max() + 1]
    f = im.astype(np.float32); f[..., :3] *= f[..., 3:] / 255
    l = round(im.shape[1] * (h - 2 * marge) / im.shape[0])
    p = cv2.resize(f, (l, h - 2 * marge), interpolation=cv2.INTER_AREA)
    p = cv2.copyMakeBorder(p, marge, marge, marge, marge, cv2.BORDER_CONSTANT, value=(0, 0, 0, 0))
    a = np.maximum(p[..., 3:], 1e-3); p[..., :3] = p[..., :3] / a * 255
    return Image.fromarray(np.clip(p, 0, 255).round().astype(np.uint8), "RGBA")


if __name__ == "__main__":
    im = reduire(encrer(asyncio.run(dessiner())))
    sortie = os.path.join(DEPOT, "img", "objets", "cible.webp")
    im.save(sortie, quality=88, method=6)
    print(sortie, im.size, os.path.getsize(sortie), "octets")
