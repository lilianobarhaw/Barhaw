// LE MONDE : l'accueil de la VF 1.0. On n'arrive plus sur une page, on arrive en mer. BARHAW est écrit en lettres géantes
// plantées dans l'eau ; autour, les îles de GRAND LINE sont les parties du site : le Phare (le Live), la flotte (l'Aventure),
// l'île aux Champignons (les Jeux), le Port (la Commu). Le ciel suit celui de Paris. Chaque visiteur est une barque à lanterne.
// Ce fichier : la scène, la caméra et la boucle. js/monde-ciel.js, monde-mer.js, monde-matieres.js, monde-modeles.js et
// monde-rendu.js font le reste. La page (js/lieux.js) décide où l'on va et ce qu'on lit.
import * as THREE from "./three-r170.module.min.js";
import { lireModele, lireImage } from "./monde-modeles.js";
import { astres, cielDe, creerCiel } from "./monde-ciel.js";
import { creerMer, eau, MAX_ILES, MAX_SILLAGES } from "./monde-mer.js";
import { creerRendu } from "./monde-rendu.js";
import { creerCommuns, avecCommuns, COMMUNS, matiereCuite, matiereUnie, matiereVitres, matiereLumiere, matiereRivage, matiereLettre, matiereNeon, matiereAmpoules, matierePortrait, creerHalos, preparerModele, numeroter, animer } from "./monde-matieres.js";
import { creerFumees, creerFaisceau, creerFeux, creerBarques, MAX_BARQUES, TEINTES_FEU } from "./monde-vie.js";

THREE.ColorManagement.enabled = false;

const DOSSIER = "/modeles/grandline/";
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const borne = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const doux = (t) => t * t * t * (t * (t * 6 - 15) + 10);
const hasard = (g) => () => { g = (g * 16807) % 2147483647; return (g - 1) / 2147483646; };

// ---------- où sont les choses (x, z, échelle, orientation) ; r : le rayon de l'île, pour l'eau claire autour ----------
export const ILES = {
  port: { modele: "ile-port-v5", x: 66, z: -92, e: 2.6, a: -0.5, r: 26 },
  phare: { modele: "ile-phare-v5", x: -98, z: -58, e: 2.7, a: 0.7, r: 23 },
  tresor: { modele: "ile-tresor-v5", x: -150, z: -250, e: 2.6, a: -0.5, r: 22 },
  cristal: { modele: "ile-cristal-v5", x: -58, z: -268, e: 2.6, a: 0.2, r: 22, lueur: 0.42, chaud: [0.42, 0.24, 1], halo: 0.7 },
  arbre: { modele: "ile-arbre-v5", x: 26, z: -238, e: 2.7, a: 0.4, r: 21 },
  champignons: { modele: "ile-champignons-v5", x: 168, z: -166, e: 2.8, a: -0.75, r: 23 },
};
// ---------- le voyage : une étape par partie du site, et un point de passage entre deux. « l » : écran large, « p » : téléphone
// (la place du texte change). Chaque point : [la caméra, ce qu'elle regarde, l'ouverture] ----------
export const ETAPES = ["accueil", "live", "aventure", "jeux", "commu"];
const TRAJET = {
  l: [
    [V(-20, 4.6, 80), V(10.2, 10.4, 0), 45], [V(-58, 9, 52), V(-88, 13, -40), 44],
    [V(-66, 6.5, -14), V(-108.5, 14, -56.5), 46], [V(-74, 24, -92), V(-60, 8, -190), 50],
    [V(-52, 6.4, -146), V(-66, 9.5, -212), 46], [V(46, 32, -168), V(140, 8, -170), 50],
    [V(124, 6.2, -122), V(161, 11, -172), 46], [V(122, 22, -58), V(90, 9, -80), 48],
    [V(38, 7.2, -46), V(61.5, 11.6, -101), 46],
  ],
  p: [
    [V(-3, 9.5, 97), V(0.4, 8.6, 0), 56], [V(-56, 10, 48), V(-88, 14, -40), 58],
    [V(-70, 7, -8), V(-97, 11.5, -58), 58], [V(-74, 26, -92), V(-60, 8, -190), 60],
    [V(-54, 7, -138), V(-60, 8.5, -200), 60], [V(46, 34, -166), V(140, 8, -170), 60],
    [V(126, 7, -112), V(168, 10, -166), 60], [V(120, 24, -52), V(90, 9, -80), 60],
    [V(42, 8, -36), V(68, 10.5, -94), 60],
  ],
};
// le galion de Barhaw : sa route (un point tous les 0,5 étape, à partir du large) et son cap une fois mouillé
const GUIDE = {
  // sur téléphone, le galion mouille au pied de l'enseigne
  arrivee: [[30, 40], [2.6, 53], [-24, 44]], capArrivee: 2.72,
  route: [[66, 24], [17.5, 45.5], [-18, 42], [-124, -26], [-66, -110], [-70, -200], [36, -196], [128, -178], [122, -104], [90, -56]],
  caps: [2.98, 0.35, -0.35, 0.15, -2.75],
};
// les points de contrôle se suivent tous les 0,5 : une courbe de Catmull-Rom passe par tous, sans à-coup
function surTrajet(liste, u, pos, but) {
  const n = liste.length - 1, x = borne(u * 2, 0, n), i = Math.min(n - 1, Math.floor(x)), t = x - i;
  const P = (k) => liste[borne(k, 0, n)], a = P(i - 1), b = P(i), c = P(i + 1), d = P(i + 2), t2 = t * t, t3 = t2 * t;
  const k0 = -0.5 * t3 + t2 - 0.5 * t, k1 = 1.5 * t3 - 2.5 * t2 + 1, k2 = -1.5 * t3 + 2 * t2 + 0.5 * t, k3 = 0.5 * t3 - 0.5 * t2;
  for (const [j, v] of [[0, pos], [1, but]]) v.set(0, 0, 0).addScaledVector(a[j], k0).addScaledVector(b[j], k1).addScaledVector(c[j], k2).addScaledVector(d[j], k3);
  return b[2] + (c[2] - b[2]) * t;
}

export async function creerMonde(canvas, options = {}) {
  const o = { qualite: "auto", heure: null, lettres: true, ...options };
  const rendu = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, depth: false, stencil: false, powerPreference: "high-performance" });
  rendu.outputColorSpace = THREE.LinearSRGBColorSpace;
  rendu.toneMapping = THREE.NoToneMapping;
  rendu.autoClear = false;
  rendu.info.autoReset = false;
  rendu.setClearColor(0x000000, 1);
  const petit = (() => { try { return matchMedia("(max-width: 760px), (pointer: coarse)").matches || (navigator.deviceMemory || 8) <= 4; } catch { return false; } })();
  // une carte graphique intégrée (un petit PC portable) part du même réglage que les téléphones ; ensuite, il s'ajuste tout seul
  const integree = (() => { try { const g = rendu.getContext(), d = g.getExtension("WEBGL_debug_renderer_info"), n = d ? String(g.getParameter(d.UNMASKED_RENDERER_WEBGL)) : ""; return /Intel|UHD|Iris|Radeon\(TM\) (R\d|Graphics|Vega)|Mali|Adreno|PowerVR|SwiftShader|llvmpipe/i.test(n) && !/Arc\b/i.test(n); } catch { return false; } })();
  const niveau = o.qualite === "auto" ? (petit || integree ? 1 : 2) : o.qualite;
  const Q = [
    { ratio: 1, reflet: 0, lissage: 0, prises: 1, ciel: [512, 256, 5], anneaux: 90, secteurs: 120, etages: 5, atlas: 1024, leger: true },
    { ratio: 1.5, reflet: 0.4, lissage: 2, prises: 3, ciel: [512, 256, 6], anneaux: 110, secteurs: 150, etages: 5, atlas: 1536, leger: true },
    { ratio: 1.75, reflet: 0.55, lissage: 4, prises: 6, ciel: [1024, 512, 10], anneaux: 160, secteurs: 240, etages: 6, atlas: 3072, leger: false },
  ][niveau];

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(42, 1, 0.3, 1200);
  const C = creerCommuns();
  const [surface, bruit] = await Promise.all([lireImage("/img/monde/eau.webp", { srgb: false, anisotropie: 8 }), lireImage("/img/monde/bruit.png", { srgb: false })]);
  for (const t of [surface, bruit]) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.needsUpdate = true; }
  const ciel = creerCiel({ bruit, largeur: Q.ciel[0], hauteur: Q.ciel[1], pas: Q.ciel[2] });
  scene.add(ciel.dome);
  const mer = creerMer({ surface, bruit, ciel: ciel.texture, communs: C, anneaux: Q.anneaux, secteurs: Q.secteurs, prises: Q.prises });
  scene.add(mer.maille);
  const post = creerRendu(rendu, { lissage: Q.lissage, etages: Q.etages });
  const vies = [], lettres = [], fumees = []; // ce qui bouge : des fonctions (secondes) ; les lettres ; les cheminées qui fument

  const feux = creerFeux(C); scene.add(feux.maille); feux.maille.visible = false;

  // ---------- à Noël : la neige, et le cadeau du père Barhaw (js/monde-neige.js, chargé seulement ces jours-là) ----------
  const hiver = o.neige ? await import("./monde-neige.js").catch(() => null) : null;
  const neige = hiver ? hiver.creerNeige(C, { nombre: niveau > 1 ? 4200 : niveau ? 1900 : 900, uPx: feux.uPx }) : null;
  if (neige) { scene.add(neige.maille); C.uNeige.value = 1; C.uBrumeForce.value = 0.0042; if (o.calme) neige.net(); }
  let cadeau = null;
  const placeCadeau = () => (camera.aspect < 0.85 ? [5.3, 63.5, 1.5] : [-0.6, 57, 1.45]); // devant l'enseigne, sans cacher ni les lettres ni le texte

  // ---------- l'heure, le ciel, la lune ----------
  const P = {};
  const LUNE = V(-0.1, 0.37, -0.93).normalize(), SOLEIL = V(0, 0, 0);
  let astre = null, feteCiel = 0;
  function heure(ms = Date.now()) {
    astre = o.astre || astres(ms);
    cielDe(astre.soleil, P);
    const deJour = astre.soleil > -2.5;
    const h = Math.max(0.02, Math.sin(Math.max(astre.soleil, 1) * Math.PI / 180));
    SOLEIL.set(astre.monte ? 0.75 : -0.75, h * 1.5, -0.62).normalize();
    C.uAstreDir.value.copy(deJour ? SOLEIL : LUNE); ciel.uniforms.uAstreDir.value.copy(C.uAstreDir.value);
    C.uAstre.value.copy(P.astre); C.uAmbHaut.value.copy(P.ambHaut); C.uAmbBas.value.copy(P.ambBas); C.uBrume.value.copy(P.brume); C.uNuit.value = P.nuit;
    mer.uniforms.uMer.value.copy(P.mer); mer.uniforms.uMerClaire.value.copy(P.merClaire);
    ciel.uDome.uLune.value = deJour ? 0 : 1; ciel.uDome.uPhase.value = astre.phase;
    ciel.regler(P, { fete: feteCiel });
    post.uniforms.uExpo.value = P.expo;
  }

  // ---------- habiller un modèle ----------
  const couleurs = { fanion_rose: 0xff4f9a, fanion_or: 0xffc23d, fanion_violet: 0x9b4dff, fanion_turquoise: 0x2fd3c4, fanion_creme: 0xfff1d6, or: 0xffd36b };
  const mats = new Map();
  const garder = (cle, f) => { if (!mats.has(cle)) mats.set(cle, f()); return mats.get(cle); };
  const halos = [];
  function habiller({ racine, atlas }, { x = 0, z = 0, e = 1, a = 0, teinte = null, portee = 1.15, halo = 1, toiles = null, lueur = 1, chaud = undefined } = {}) {
    const lampes = preparerModele(racine, { portee });
    const simple = atlas && matiereCuite(C, atlas, { lueur, chaud }), vent = atlas && matiereCuite(C, atlas, { vent: true, lueur, chaud }), peint = atlas && teinte && matiereCuite(C, atlas, { teinte, lueur, chaud });
    racine.traverse((m) => {
      if (!m.isMesh) return;
      const nom = m.userData.matiere;
      if (nom.startsWith("atlas")) m.material = m.geometry.attributes.couleur ? (teinte ? peint : vent) : simple;
      else if (nom === "vitre") m.material = garder("vitre", () => matiereVitres(C));
      else if (nom === "lumiere" || nom === "feu") m.material = garder(nom, () => matiereLumiere(C, nom === "feu" ? 0xff8a2a : 0xffb65c, nom === "feu" ? 9 : 8, { jour: 0.9 }));
      else if (nom === "luciole") m.material = garder(nom, () => matiereLumiere(C, 0xd8ff7a, 6, { jour: 0.8, bat: 0.35 }));
      else if (nom === "astre") m.material = garder(nom, () => matiereLumiere(C, 0x8a4dff, 0.8, { jour: 0.9, bat: 0.12 }));
      else if (nom === "ecume" || nom === "ombre_eau") { m.material = garder(nom, () => matiereRivage(C, nom === "ecume")); m.renderOrder = 2; }
      else if (toiles && ["voile", "voile_b", "drapeau", "flamme"].includes(nom)) m.material = toiles(nom);
      else m.material = garder(nom, () => { const g = matiereUnie(C, couleurs[nom] || 0xc9a66b, { deux: true, flotte: nom.startsWith("fanion"), lueur: 0.05 }); return g; });
      if (!m.geometry.attributes.normal) m.geometry.computeVertexNormals();
      if (nom.startsWith("atlas") && !m.geometry.attributes.lueur) m.geometry.setAttribute("lueur", new THREE.BufferAttribute(new Float32Array(m.geometry.attributes.position.count), 1));
    });
    const g = new THREE.Group();
    g.add(racine); g.position.set(x, 0, z); g.scale.setScalar(e); g.rotation.y = a;
    vies.push(animer(racine));
    if (halo) {
      const pris = lampes.filter((l) => l.genre !== "vitre" && l.r < 0.6);
      const max = 90, un = Math.max(1, Math.floor(pris.length / max));
      const liste = pris.filter((_, k) => k % un === 0).map((l) => ({ x: l.x, y: l.y, z: l.z, r: (0.2 + l.r * 2.6) * halo, c: l.genre === "luciole" ? [0.7, 1, 0.35] : l.genre === "astre" ? [0.6, 0.35, 1] : [1, 0.55, 0.22] }));
      if (liste.length) { const h = creerHalos(C, liste); racine.add(h); halos.push(h); }
    }
    g.userData.lampes = lampes;
    return g;
  }
  let nuage = null;
  function faireFumer() { if (nuage) { scene.remove(nuage); nuage.geometry.dispose(); nuage.material.dispose(); } if (fumees.length) { nuage = creerFumees(C, bruit, fumees); scene.add(nuage); } }
  const chemin = (nom) => `${DOSSIER}${nom}${Q.leger ? "-leger" : ""}.glb`;
  const iles = {};
  async function poserIle(id) {
    const i = ILES[id];
    const g = habiller(await lireModele(chemin(i.modele), { anisotropie: 4 }), { ...i });
    iles[id] = g; scene.add(g); g.updateMatrixWorld(true);
    g.traverse((r) => {
      const d = r.userData;
      if (d.role !== "repere") return;
      if (d.anim === "fumees" && Array.isArray(d.points)) for (let k = 0; k + 2 < d.points.length; k += 3) { const p = r.localToWorld(V(d.points[k], d.points[k + 2], -d.points[k + 1])); fumees.push({ x: p.x, y: p.y, z: p.z, g: (d.grosseur || 0.5) * i.e, cap: d.cap, force: d.force }); }
      if (d.anim === "phare") { const p = r.getWorldPosition(V(0, 0, 0)); C.uPhare.value.set(p.x, p.z, 0, C.uPhare.value.w); scene.add(creerFaisceau(C, bruit, p)); }
    });
    faireFumer();
    const k = Object.keys(ILES).indexOf(id);
    if (k < MAX_ILES) mer.uniforms.uIles.value[k].set(i.x, i.z, i.r, 1);
    return g;
  }

  // ---------- les voiles : la même toile cousue que dans GRAND LINE, aux couleurs de l'équipage, avec son drapeau pirate (son
  // image, telle quelle) sur le mât et peint sur la grand-voile ; la nuit, les lanternes du pont l'éclairent par en dessous ----------
  function toilesDe(c1, c2, fonce, drapeau) {
    const peintes = new Map();
    const dessin = drapeau ? new Promise((ok) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ok(null); i.src = drapeau; }) : Promise.resolve(null);
    const peindre = (nom) => {
      const drap = nom === "drapeau", flamme = nom === "flamme", l = flamme ? 256 : 512, h = flamme ? 32 : drap ? 320 : 384;
      const cv = document.createElement("canvas"); cv.width = l; cv.height = h;
      const x = cv.getContext("2d"), R = hasard(nom.length * 131 + 7);
      const coutures = () => {
        for (let k = 1; k < 8; k++) { const cx = Math.round((k * l) / 8); x.fillStyle = "rgba(96,74,50,.34)"; x.fillRect(cx - 1, 0, 1.5, h); x.fillStyle = "rgba(255,252,240,.3)"; x.fillRect(cx + 1.5, 0, 1.5, h); }
        for (const part of [0.3, 0.5]) { const y = Math.round(h * part); x.fillStyle = "rgba(120,96,66,.2)"; x.fillRect(0, y - 5, l, 10); x.fillStyle = "rgba(90,68,46,.4)"; x.fillRect(0, y - 5, l, 1); x.fillRect(0, y + 4, l, 1); for (let i = 12; i < l; i += 26) x.fillRect(i, y - 15, 1.6, 14); }
        x.strokeStyle = "rgba(92,68,44,.62)"; x.lineWidth = 9; x.strokeRect(1, 1, l - 2, h - 2);
      };
      const plis = () => { const g = x.createLinearGradient(0, 0, l, 0); for (let k = 0; k <= 6; k++) g.addColorStop(k / 6, k % 2 ? "rgba(255,255,255,.1)" : "rgba(0,0,0,.2)"); x.fillStyle = g; x.fillRect(0, 0, l, h); };
      if (drap || flamme) { const d = x.createLinearGradient(0, 0, l, 0); d.addColorStop(0, drap ? "#0b0b0b" : c1); d.addColorStop(1, drap ? "#0b0b0b" : c2); x.fillStyle = d; x.fillRect(0, 0, l, h); }
      else {
        x.fillStyle = "#ece2cc"; x.fillRect(0, 0, l, h);
        for (let k = 0; k < 8; k++) { const d = x.createLinearGradient((k * l) / 8, 0, ((k + 1) * l) / 8, 0); d.addColorStop(0, "rgba(120,96,66,.2)"); d.addColorStop(0.14, "rgba(255,252,240,.16)"); d.addColorStop(0.9, "rgba(255,252,240,0)"); d.addColorStop(1, "rgba(120,96,66,.18)"); x.fillStyle = d; x.fillRect((k * l) / 8, 0, l / 8, h); }
        for (let k = 0; k < 34; k++) { x.fillStyle = `rgba(128,104,72,${0.02 + R() * 0.045})`; x.beginPath(); x.ellipse(R() * l, R() * h, 14 + R() * 60, 10 + R() * 26, R() * 3, 0, 7); x.fill(); }
        for (let k = 0; k < 12; k++) { const cx = R() * l, g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, "rgba(110,88,60,.18)"); g.addColorStop(0.5 + R() * 0.4, "rgba(110,88,60,0)"); x.fillStyle = g; x.fillRect(cx, 0, 2 + R() * 5, h); }
        x.globalAlpha = 0.9; x.fillStyle = c1; x.fillRect(0, h - 62, l, 30); x.fillStyle = c2; x.fillRect(0, h - 26, l, 9); x.globalAlpha = 1;
        coutures();
      }
      const t = new THREE.CanvasTexture(cv); t.flipY = false; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
      if (drap || nom === "voile_b") dessin.then((img) => {
        if (!img) return;
        if (drap) { const e = Math.max(l / img.width, h / img.height); x.drawImage(img, (l - img.width * e) / 2, (h - img.height * e) / 2, img.width * e, img.height * e); plis(); }
        else {
          const r = 128, cy = h / 2 - 24;
          x.save(); x.beginPath(); x.arc(l / 2, cy, r, 0, 7); x.closePath(); x.fillStyle = "#0b0b0b"; x.fill(); x.clip(); x.globalAlpha = 0.95; x.drawImage(img, l / 2 - r * 1.08, cy - r * 1.08, r * 2.16, r * 2.16); x.restore();
          x.lineWidth = 10; x.strokeStyle = fonce; x.beginPath(); x.arc(l / 2, cy, r, 0, 7); x.stroke(); coutures();
        }
        t.needsUpdate = true;
      });
      return new THREE.ShaderMaterial({
        side: THREE.DoubleSide,
        uniforms: avecCommuns(C, { uT: { value: t }, uOnde: { value: drap ? 1 : flamme ? 0.6 : 0 } }),
        vertexShader: `uniform float uTemps, uOnde; varying vec2 vUv; varying vec3 vP, vN; void main() { vUv = uv; vec3 p = position;
          p += normal * (uOnde > 0.0 ? (sin(uTemps * 6.5 - uv.x * 8.0) * 0.045 + sin(uTemps * 9.1 - uv.x * 13.0 + uv.y * 3.0) * 0.018) * uv.x * uOnde : sin(uTemps * 1.3 + uv.y * 2.4) * 0.03 * sin(3.1416 * uv.x) * sin(3.1416 * uv.y));
          vec4 w = modelMatrix * vec4(p, 1.0); vP = w.xyz; vN = normalize(mat3(modelMatrix) * normal); gl_Position = projectionMatrix * viewMatrix * w; }`,
        fragmentShader: `${COMMUNS} uniform sampler2D uT; uniform float uOnde; varying vec2 vUv; varying vec3 vP, vN;
          void main() { // le dessin se lit toujours à l'endroit, des deux côtés du drapeau
            vec3 b = texture2D(uT, vec2(uOnde > 0.5 && dFdx(vUv.x) < 0.0 ? 1.0 - vUv.x : vUv.x, vUv.y)).rgb; vec3 N = normalize(vN) * (gl_FrontFacing ? 1.0 : -1.0); float d = dot(N, uAstreDir);
            vec3 jour = b * (0.72 + 0.5 * smoothstep(-0.8, 0.9, d));
            vec3 nuit = b * (mix(uAmbBas, uAmbHaut, 0.65) * 1.3 + uAstre * (max(d, 0.0) * 0.6 + max(-d, 0.0) * 0.42) + vec3(1.0, 0.52, 0.22) * (exp(-max(0.0, vP.y - 1.6) * 0.42) * 1.15 + 0.16) + uFeux * 0.7 + enseigne(vP, N) * 1.25);
            gl_FragColor = vec4(brume(mix(jour, nuit, uNuit), vP), 1.0); }`,
      });
    };
    return (nom) => { if (!peintes.has(nom)) peintes.set(nom, peindre(nom)); return peintes.get(nom); };
  }
  const toilesBarhaw = toilesDe("#ff4f9a", "#9b4dff", "#7a2f86", "/img/flotte/barhaw.webp");

  // ---------- les navires : leur route, leur roulis, leur sillage. Le galion de Barhaw nous emmène : il attend à côté des lettres,
  // puis part vers l'île que l'on va voir et y mouille ; les autres navires de la flotte croisent entre les îles ----------
  const navires = [];
  const dansSens = (a, b, t) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * t; // d'un cap à l'autre, par le plus court
  async function poserNavire(type, { c1, c2, fonce, drapeau, toiles, route = null, guide = null, vitesse = 1.5, e = 1.35, phase = 0, long = 9.5, large = 3.4, pavillon = 1.4 }) {
    const g = habiller(await lireModele(chemin(`navire-${type}`)), { e, teinte: [c1, c2], portee: 0.9, halo: 1.3, toiles: toiles || toilesDe(c1, c2, fonce, drapeau), lueur: 1.25 });
    g.traverse((m) => { if (m.userData.anim === "drapeau") m.scale.multiplyScalar(pavillon); }); // le drapeau pirate se voit de loin
    const porteur = new THREE.Group();
    porteur.add(g); g.position.set(0, 0, 0);
    scene.add(porteur);
    const courbe = route && new THREE.CatmullRomCurve3(route.map(([x, z]) => V(x, 0, z)), true, "centripetal");
    const deja = guide && u > 0.5 ? Math.round(u) : null; // on arrive directement devant une île : le galion y est déjà mouillé
    const n = { porteur, g, courbe, longueur: courbe ? courbe.getLength() : 0, vitesse, phase, p: V(0, 0, 0), t: V(1, 0, 0), cap: 0, k: navires.length, long, large, guide, u: deja ?? (guide ? -0.5 : 0), v: 0, allure: 1 };
    if (guide) { surRoute(guide, n.u, n.p, n.t); n.cap = deja === null ? Math.atan2(-n.t.z, n.t.x) : capDe(guide, deja); }
    navires.push(n);
    return n;
  }
  const capDe = (g, k) => (camera.aspect < 0.85 && k === 0 ? g.capArrivee : g.caps[borne(k, 0, g.caps.length - 1)]);
  // la route du guide : un point tous les 0,5, à partir de -0,5 (il arrive du large)
  function surRoute(g, u, p, t) {
    const debout = camera.aspect < 0.85, n = g.route.length - 1, x = borne((u + 0.5) * 2, 0, n), i = Math.min(n - 1, Math.floor(x)), f = x - i, P = (k) => (k = borne(k, 0, n), debout && k < 3 ? g.arrivee[k] : g.route[k]), a = P(i - 1), b = P(i), c = P(i + 1), d = P(i + 2);
    const f2 = f * f, f3 = f2 * f, k = [-0.5 * f3 + f2 - 0.5 * f, 1.5 * f3 - 2.5 * f2 + 1, -1.5 * f3 + 2 * f2 + 0.5 * f, 0.5 * f3 - 0.5 * f2], q = [-1.5 * f2 + 2 * f - 0.5, 4.5 * f2 - 5 * f, -4.5 * f2 + 4 * f + 0.5, 1.5 * f2 - f];
    p.set(a[0] * k[0] + b[0] * k[1] + c[0] * k[2] + d[0] * k[3], 0, a[1] * k[0] + b[1] * k[1] + c[1] * k[2] + d[1] * k[3]);
    t.set(a[0] * q[0] + b[0] * q[1] + c[0] * q[2] + d[0] * q[3], 0, a[1] * q[0] + b[1] * q[1] + c[1] * q[2] + d[1] * q[3]);
    const l = t.length() || 1; t.divideScalar(l);
    return l * 2; // combien d'unités de mer pour une étape
  }
  const E = { y: 0, px: 0, pz: 0 }, E2 = { y: 0, px: 0, pz: 0 };
  function bougerNavires(s, dt) {
    for (const n of navires) {
      if (n.guide) {
        const g = n.guide, but = Math.round(voulu), reste = but - n.u, large_ = surRoute(g, n.u, n.p, n.t), vmax = 21 / large_;
        n.v += (borne(reste * 0.95, -vmax, vmax) - n.v) * (1 - Math.exp(-dt * 1.5)); n.u += n.v * dt;
        const vite = borne(Math.abs(n.v) * large_ / 5), sens = n.v >= 0 ? 1 : -1, mouille = capDe(g, but) + Math.sin(s * 0.11) * 0.05;
        const route = Math.atan2(-n.t.z * sens, n.t.x * sens), pres = borne(1 - Math.abs(reste) * 7);
        n.cap = dansSens(n.cap, dansSens(route, mouille, Math.max(pres, 1 - vite)), 1 - Math.exp(-dt * (0.7 + vite * 1.4)));
        n.allure = 0.25 + 0.75 * vite; n.t.set(Math.cos(n.cap), 0, -Math.sin(n.cap));
      } else {
        const u = ((s * n.vitesse) / n.longueur + n.phase) % 1;
        n.courbe.getPointAt(u, n.p); n.courbe.getTangentAt(u, n.t);
        n.cap = Math.atan2(-n.t.z, n.t.x);
      }
      if (n.guide) n.porteur.scale.setScalar(camera.aspect < 0.85 ? 0.68 : 1);
      const L = n.long * 0.38;
      eau(n.p.x + n.t.x * L, n.p.z + n.t.z * L, s, E); eau(n.p.x - n.t.x * L, n.p.z - n.t.z * L, s, E2);
      n.porteur.position.set(n.p.x, (E.y + E2.y) * 0.5 - 0.1, n.p.z);
      eau(n.p.x, n.p.z, s, E2);
      const roulis = (E2.px * -n.t.z + E2.pz * n.t.x) * 0.9 + Math.sin(s * 0.62 + n.k) * 0.028;
      n.porteur.rotation.set(0, 0, 0);
      n.porteur.rotateY(n.cap); n.porteur.rotateZ(Math.atan2(E.y - n.porteur.position.y, L) * 0.55 + Math.sin(s * 0.8 + n.k * 2) * 0.014); n.porteur.rotateX(roulis + 0.045);
      if (n.k < MAX_SILLAGES) { mer.uniforms.uSillages.value[n.k].set(n.p.x, n.p.z, -n.cap, n.allure); mer.uniforms.uSillLong.value[n.k].set(n.long, n.large); }
    }
  }

  // ---------- les barques à lanterne : la tienne et celles des autres visiteurs. Chacune a sa place devant l'île que son
  // visiteur regarde ; quand il vogue, elle suit la route des navires ----------
  const PLACES = [[-6, 41, 19, 13], [-75, -33, 12, 8], [-55, -178, 14, 13], [143, -143, 13, 9], [51, -62, 11, 7]], PLACE_TEL = [-3, 61, 8, 15]; // le centre, les demi-largeurs
  const TEINTES = [[1, 0.5, 0.14], [1, 0.16, 0.42], [0.5, 0.2, 1], [0.08, 0.8, 0.62], [1, 0.7, 0.24], [0.28, 0.55, 1]];
  let flottille = null, haloBarques = null, barques = [];
  async function poserBarques() {
    const m = await lireModele(`${DOSSIER}monde-barque.glb`, { anisotropie: 2 });
    flottille = creerBarques(C, m, { eau });
    haloBarques = creerHalos(C, Array.from({ length: MAX_BARQUES }, () => ({ x: 0, y: -50, z: 0, r: 1 }))); haloBarques.geometry.instanceCount = 0;
    scene.add(flottille.groupe, haloBarques);
  }
  const placeDe = (b) => {
    const [cx, cz, rx, rz] = camera.aspect < 0.85 && b.etape === 0 ? PLACE_TEL : PLACES[b.etape] || PLACES[0];
    if (b.moi) return [cx + rx * 0.25, cz + rz * (b.etape === 0 ? 0.35 : 0.1)];
    return [cx + rx * (((b.place * 7.31) % 1) * 2 - 1), cz + rz * (((b.place * 23.7) % 1) * 2 - 1)];
  };
  const pB = V(0, 0, 0), tB = V(0, 0, 0);
  function bougerBarques(s, dt) {
    if (!flottille) return;
    for (const b of barques) {
      const but = borne(b.etape, 0, ETAPES.length - 1), [px, pz] = placeDe(b);
      if (b.u === undefined) { b.u = but; b.x = px; b.z = pz; b.ph = (b.place * 100) % 6.28; b.cap = b.ph; b.teinte = TEINTES[(b.couleur || 0) % TEINTES.length]; b.e = b.moi ? 1.15 : 0.9 + ((b.place * 41) % 1) * 0.2; }
      const long = surRoute(GUIDE, b.u, pB, tB), reste = but - b.u;
      b.u += borne(reste, (-26 / long) * dt, (26 / long) * dt);
      const w = doux(borne(1 - Math.abs(reste) * 2.6)), ecart = (b.place - 0.5) * 22, ax = pB.x - tB.z * ecart, az = pB.z + tB.x * ecart;
      let nx = ax + (px - ax) * w + Math.sin(s * 0.13 + b.ph) * 1.3, nz = az + (pz - az) * w + Math.cos(s * 0.11 + b.ph * 1.7) * 1.1;
      for (const n of navires) { const ex = nx - n.p.x, ez = nz - n.p.z, d = Math.hypot(ex, ez) || 0.01, libre = n.long * 0.62 * n.porteur.scale.x + 2; if (d < libre) { nx += (ex / d) * (libre - d); nz += (ez / d) * (libre - d); } } // le galion a toujours de l'eau libre autour de lui
      const dx = nx - b.x, dz = nz - b.z, v = Math.hypot(dx, dz) / Math.max(dt, 0.001);
      if (v > 0.35 && v < 400) { const c = Math.atan2(-dz, dx); b.cap += Math.atan2(Math.sin(c - b.cap), Math.cos(c - b.cap)) * (1 - Math.exp(-dt * Math.min(2.5, v * 0.4))); }
      b.x = nx; b.z = nz;
    }
    flottille.poser(barques, s, haloBarques);
  }

  // ---------- BARHAW : les lettres sculptées dans Blender (outils/blender/barhaw_lettres_v1.py), leurs néons, leurs ampoules,
  // les deux chats assis là-haut ----------
  const LETTRES_E = 2.6, NEONS = [0xff6fae, 0xff4f94, 0xff2f6e, 0xf52fae, 0xa63dff, 0x6a4dff];
  const allume = Array.from({ length: 7 }, () => ({ value: 1 })); // six lettres, puis ce qui les relie
  const chats = [], groupes = [], coupes = allume.map(() => ({ value: -99 }));
  let echafaudage = null, liens = [], places = [], debout = null; // debout : la disposition téléphone (BAR au-dessus de HAW)
  let depuis = null; // l'heure où elles se sont allumées
  const frappes = [-9, -9, -9, -9, -9, -9];
  async function poserLettres() {
    const url = chemin("monde-lettres");
    const [{ racine, atlas }, nuit] = await Promise.all([lireModele(url, { anisotropie: niveau > 1 ? 8 : 4 }), lireImage(url.replace(/\.glb$/, "-nuit.webp"), { srgb: false, anisotropie: 4 })]);
    const corps = allume.map((a) => matiereLettre(C, atlas, nuit, a, { coupe: coupes[allume.indexOf(a)] })), ampoules = allume.map((a) => matiereAmpoules(C, a)), neons = NEONS.map((c, k) => matiereNeon(C, c, allume[k]));
    const reperes = [];
    racine.traverse((m) => {
      if (m.userData.role === "repere") { reperes.push(m); return; }
      if (!m.isMesh) return;
      const e = m.parent.userData, k = e.lettre ?? 6, nom = m.userData.matiere, geo = m.geometry;
      if (nom.startsWith("atlas")) m.material = corps[k];
      else if (nom.startsWith("neon_")) m.material = neons[Number(nom[5])];
      else if (nom === "lumiere") { numeroter(geo, k * 100); m.material = ampoules[k]; }
      else if (nom === "vitre") { numeroter(geo, k * 50); m.material = garder("vitre", () => matiereVitres(C)); }
      else if (nom === "ecume" || nom === "ombre_eau") { m.material = garder(nom, () => matiereRivage(C, nom === "ecume")); m.renderOrder = 2; }
      else if (nom === "rose" || nom === "drapeau") m.material = toilesBarhaw("drapeau");
      else m.material = garder(nom, () => matiereUnie(C, couleurs[nom] || 0xc9a66b, { deux: true, flotte: nom.startsWith("fanion"), lueur: 0.05 }));
      if (!geo.attributes.normal) geo.computeVertexNormals();
    });
    // chaque lettre est un îlot à elle : ses morceaux vont dans son groupe, que l'on peut déplacer (l'écran d'un téléphone)
    for (let k = 0; k < 6; k++) { groupes.push(new THREE.Group()); groupes[k].matrixAutoUpdate = false; }
    for (const n of [...racine.children]) { if (n.userData.lettre !== undefined) groupes[n.userData.lettre].add(n); else liens.push(n); }
    racine.add(...groupes);
    if (hiver) hiver.creerCorniches(C, { teintes: NEONS, allume }).forEach((m, k) => groupes[k].add(m)); // la neige sur les lettres
    const g = new THREE.Group(); g.add(racine); g.scale.setScalar(LETTRES_E); scene.add(g);
    vies.push(animer(racine));
    lettres.push(g);
    for (const r of reperes) places.push({ r, u: r.userData, p: V(0, 0, 0), f: null });
    disposerLettres(camera.aspect < 0.85);
    for (const l of places) if (l.u.anim === "chat") poserChat(l.u.chat, l.p).catch((e) => console.warn(e));
    return g;
  }
  // Le mot tient en une ligne sur un écran large. Sur un téléphone, il s'empile : BAR sur un grand échafaudage, au-dessus de HAW.
  const X_LETTRES = [-13.009, -8.539, -3.748, 0.878, 5.761, 11.69];
  const PILE = [[-5.72, 6.35, -2.3, 1.2], [-0.02, 6.35, -2.5, 1.2], [5.86, 6.35, -2.3, 1.2], [-6.2, 0, 1.5, 1], [-1.35, 0, 1.3, 1], [4.75, 0, 1.5, 1]]; // x, y, z, échelle
  function disposerLettres(oui) {
    if (!groupes.length || oui === debout) return;
    debout = oui;
    const ancienne = new THREE.Matrix4(), neuve = new THREE.Matrix4(), q = new THREE.Quaternion(), Y = V(0, 1, 0);
    groupes.forEach((g, k) => {
      const x = X_LETTRES[k];
      if (!oui) g.matrix.identity();
      else {
        const [nx, ny, nz, e] = PILE[k];
        ancienne.compose(V(x, 0, 0.00867 * x * x), q.setFromAxisAngle(Y, -0.01733 * x), V(1, 1, 1)).invert();
        neuve.compose(V(nx, ny, nz), q.setFromAxisAngle(Y, -nx * 0.012), V(e, e, e));
        g.matrix.multiplyMatrices(neuve, ancienne);
      }
      const haute = oui && k < 3;
      coupes[k].value = haute ? (6.35 + 0.78 * 1.2) * LETTRES_E : -99;
      for (const n of g.children) if (n.name.endsWith("_rivage")) n.visible = !haute;
    });
    for (const n of liens) n.visible = !oui;
    if (oui && !echafaudage) { echafaudage = faireEchafaudage(); lettres[0].children[0].add(echafaudage); }
    if (echafaudage) echafaudage.visible = oui;
    lettres[0].updateMatrixWorld(true);
    for (const l of places) {
      l.r.getWorldPosition(l.p);
      if (l.u.anim !== "fumees") continue;
      if (!l.f) { l.f = { g: (l.u.grosseur || 0.5) * LETTRES_E * 0.8 }; fumees.push(l.f); }
      l.f.x = l.p.x; l.f.y = l.p.y; l.f.z = l.p.z;
    }
    faireFumer();
  }
  // toutes les pièces d'une même matière ne font plus qu'une maille : la carte graphique les dessine d'un coup
  function souder(g) {
    const par = new Map(), n = new THREE.Matrix3(), v = V(0, 0, 0);
    for (const m of g.children) { m.updateMatrix(); if (!par.has(m.material)) par.set(m.material, { p: [], n: [] }); const t = par.get(m.material), geo = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry, a = geo.attributes; n.getNormalMatrix(m.matrix); for (let i = 0; i < a.position.count; i++) { v.fromBufferAttribute(a.position, i).applyMatrix4(m.matrix); t.p.push(v.x, v.y, v.z); v.fromBufferAttribute(a.normal, i).applyMatrix3(n).normalize(); t.n.push(v.x, v.y, v.z); } m.geometry.dispose(); }
    const r = new THREE.Group();
    for (const [mat, t] of par) { const geo = new THREE.BufferGeometry(); geo.setAttribute("position", new THREE.Float32BufferAttribute(t.p, 3)); geo.setAttribute("normal", new THREE.Float32BufferAttribute(t.n, 3)); r.add(new THREE.Mesh(geo, mat)); }
    return r;
  }
  // l'échafaudage : des pieux plantés dans la mer, des croix, un plancher ; quelques lanternes dessus
  function faireEchafaudage() {
    const g = new THREE.Group(), R = hasard(733), bois = matiereUnie(C, 0x6b4a30, { lueur: 0.02 }), clair = matiereUnie(C, 0x8a6647, { lueur: 0.02 });
    const poutre = (a, b, e, m) => { const l = a.distanceTo(b), p = new THREE.Mesh(new THREE.BoxGeometry(e, l, e), m); p.position.copy(a).add(b).multiplyScalar(0.5); p.quaternion.setFromUnitVectors(V(0, 1, 0), b.clone().sub(a).normalize()); g.add(p); };
    const xs = [-8.2, -5.1, -1.9, 1.4, 4.6, 8.1], y0 = -0.8, y1 = 7.2;
    for (const z of [-1.0, -3.7]) {
      xs.forEach((x, i) => {
        const h = V(x + (R() - 0.5) * 0.16, y0, z), t = V(x + (R() - 0.5) * 0.16, y1, z); poutre(h, t, 0.3 + R() * 0.08, bois);
        if (i) { const x0 = xs[i - 1]; poutre(V(x0, 0.6 + R() * 0.5, z + 0.14), V(x, 3.4 + R() * 0.4, z + 0.14), 0.15, clair); poutre(V(x0, 6.7, z + 0.14), V(x, 3.7 + R() * 0.4, z + 0.14), 0.15, clair); }
      });
      for (const y of [3.55, 6.95]) poutre(V(-8.7, y, z + 0.06), V(8.6, y + (R() - 0.5) * 0.14, z + 0.06), 0.24, bois);
    }
    for (let x = -9; x < 9; x += 0.62) { const p = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.12, 3.9 + R() * 0.5), R() > 0.5 ? clair : bois); p.position.set(x + 0.3, 7.22 + R() * 0.03, -2.35 + (R() - 0.5) * 0.2); p.rotation.y = (R() - 0.5) * 0.03; g.add(p); }
    const feu = matiereLumiere(C, 0xffb65c, 7, { jour: 0.9 });
    for (const x of [-8.5, -2.9, 2.6, 8.4]) { const l = new THREE.Mesh(new THREE.SphereGeometry(0.13, 8, 6), feu); l.position.set(x, 6.62, -0.72); g.add(l); }
    return souder(g);
  }
  // Nala et Simba : leurs images (img/chats), toujours tournées vers nous ; elles suivent le doigt ou la souris des yeux
  async function poserChat(nom, p) {
    const images = {};
    for (const pose of ["face", "gauche", "droite", "content"]) images[pose] = await lireImage(`/img/chats/${nom}-${pose}.webp`, { anisotropie: 2 });
    const mat = matierePortrait(C, images.face, { lumiere: nom === "nala" ? 0xff7ab4 : 0x9a7bff });
    const h = 2.7, geo = new THREE.PlaneGeometry(1, 1); geo.translate(0, 0.5, 0);
    { const uv = geo.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setY(i, 1 - uv.getY(i)); }
    const m = new THREE.Mesh(geo, mat); m.position.set(p.x, p.y - h * 0.1, p.z); m.renderOrder = 4; m.frustumCulled = false;
    mat.uniforms.uAllume = allume[nom === "nala" ? 0 : 5];
    scene.add(m);
    const chat = { nom, m, mat, images, h, pose: "", joie: -9 };
    chats.push(chat);
    vies.push((s) => {
      const pose = s - chat.joie < 2.4 ? "content" : regard.x < -0.28 ? "gauche" : regard.x > 0.28 ? "droite" : "face";
      if (pose !== chat.pose) { chat.pose = pose; const t = images[pose]; mat.uniforms.uT.value = t; m.scale.set((h * t.image.width) / t.image.height, h, 1); }
      m.rotation.y = Math.atan2(camera.position.x - m.position.x, camera.position.z - m.position.z);
      const saut = s - chat.joie; m.position.y = p.y - h * 0.1 + (saut < 1.2 ? Math.abs(Math.sin(saut * 7.8)) * 0.7 * (1 - saut / 1.2) : 0); m.scale.y = h * (1 + Math.sin(s * 1.7 + (nom === "nala" ? 0 : 2)) * 0.008);
    });
  }
  // l'enseigne s'allume lettre par lettre, en grésillant ; ensuite, la vieille lettre H faiblit de temps en temps (jamais plus de
  // deux battements par seconde : pas de flash)
  function eclairerLettres(s) {
    if (depuis === null) { for (const a of allume) a.value = 0; C.uEnseigne.value = 0; return; }
    let somme = 0;
    for (let k = 0; k < 7; k++) {
      const t = s - depuis - (k < 6 ? 0.25 + k * 0.42 : 2.9);
      let f = t < 0 ? 0 : t < 0.12 ? 0.75 : t < 0.42 ? 0.12 : t < 1.1 ? 0.12 + 0.88 * doux((t - 0.42) / 0.68) : 1;
      if (o.calme && t >= 0) f = borne(t / 0.8);
      if (k === 3 && f === 1) { const c = (s * 0.071) % 1; if (c > 0.955) f = 0.55 + 0.45 * Math.abs(Math.cos((c - 0.955) * 140)); }
      if (k < 6) { const c = s - frappes[k]; if (c >= 0 && c < 1.4) f *= c < 0.45 ? 0.06 : doux(borne((c - 0.45) / 0.5)); }
      allume[k].value = f; if (k < 6) somme += f / 6;
    }
    C.uEnseigne.value = somme * 0.85;
  }

  // ---------- la caméra ----------
  const pos = V(0, 0, 0), but = V(0, 0, 0), regard = { x: 0, y: 0, vx: 0, vy: 0 };
  let direct = false, enDirect = 0, cadre = null, dernierCadre = null, entree = 0;
  let u = 0, voulu = 0, large = 1, haute = 1, secousse = 0, marges = [0, 0, 0, 0, 0], marge = null;
  function placerCamera(s, dt) {
    u += (voulu - u) * (1 - Math.exp(-dt * 3.2));
    if (Math.abs(voulu - u) < 1e-5) u = voulu;
    const i = Math.min(ETAPES.length - 2, Math.floor(u)), f = u - i, pasDoux = i + doux(borne(f));
    let fov = surTrajet(camera.aspect < 0.85 ? TRAJET.p : TRAJET.l, pasDoux, pos, but);
    entree += ((cadre ? 1 : 0) - entree) * (1 - Math.exp(-dt * 3.4));
    if (cadre) dernierCadre = cadre;
    if (entree > 0.0005 && dernierCadre) { const e = doux(borne(entree)); pos.lerp(dernierCadre[0], e); but.lerp(dernierCadre[1], e); fov += (dernierCadre[2] - fov) * e; }
    regard.x += (regard.vx - regard.x) * (1 - Math.exp(-dt * 2.4)); regard.y += (regard.vy - regard.y) * (1 - Math.exp(-dt * 2.4));
    camera.position.copy(pos);
    camera.position.y += Math.sin(s * 0.42) * 0.22 + Math.sin(s * 0.27 + 1) * 0.14;
    camera.position.y = Math.max(1.2, camera.position.y);
    camera.up.set(Math.sin(s * 0.31) * 0.006, 1, 0);
    camera.lookAt(but);
    camera.rotateY(-regard.x * 0.05); camera.rotateX(-regard.y * 0.028);
    if (secousse > 0.001) { camera.position.x += Math.sin(s * 61) * secousse; camera.position.y += Math.sin(s * 53) * secousse; secousse *= Math.exp(-dt * 5); }
    // un écran plus étroit que prévu ouvre un peu plus la vue, pour garder toute la scène (à l'arrivée : BARHAW en entier)
    const large0 = camera.aspect < 0.85 ? 0.5 : 1.6 + 0.26 * borne(1 - u), k = camera.aspect < large0 ? large0 / camera.aspect : 1;
    camera.fov = 2 * Math.atan(Math.tan((fov * Math.PI) / 360) * Math.min(1.9, k)) * 180 / Math.PI;
    camera.updateProjectionMatrix();
    // sur téléphone, le texte est en bas : toute la vue remonte de ce qu'il faut pour que l'île tienne au-dessus de lui
    const m0 = marges[i], m1 = marges[i + 1] ?? m0, vise = camera.aspect < 0.85 ? (m0 + (m1 - m0) * doux(borne(f))) * (1 - doux(borne(entree))) : 0;
    marge = marge === null || dt < 0.002 ? vise : marge + (vise - marge) * (1 - Math.exp(-dt * 5));
    if (Math.abs(marge) > 0.0005) { camera.projectionMatrix.elements[9] = -2 * marge; camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert(); }
  }

  // ---------- la boucle ----------
  let ratio = Math.min(o.ratio || window.devicePixelRatio || 1, Q.ratio), marche = false, dernier = 0, temps = 0, tours = 0, minuteHeure = 0;
  let ratioPose = 0;
  function taille(l = canvas.clientWidth, h = canvas.clientHeight) {
    if (Math.max(2, l) === large && Math.max(2, h) === haute && ratio === ratioPose) return;
    large = Math.max(2, l); haute = Math.max(2, h); ratioPose = ratio;
    rendu.setPixelRatio(1); rendu.setSize(Math.round(large * ratio), Math.round(haute * ratio), false);
    post.taille(Math.round(large * ratio), Math.round(haute * ratio)); feux.uPx.value = haute * ratio * 0.5;
    if (Q.reflet) mer.taille(large * ratio * Q.reflet, haute * ratio * Q.reflet); else mer.uniforms.uAvecReflet.value = 0;
    camera.aspect = large / haute; camera.updateProjectionMatrix();
    disposerLettres(camera.aspect < 0.85);
    if (cadeau) cadeau.placer(...placeCadeau());
  }
  function dessiner(s, dt) {
    C.uTemps.value = s; temps = s;
    placerCamera(s, dt);
    bougerNavires(s, dt); bougerBarques(s, dt);
    if (neige) neige.suivre(camera, dt);
    if (cadeau) cadeau.bouger(s, dt);
    for (const v of vies) v(s);
    eclairerLettres(s); feux.lumiere(s);
    // le phare : une veilleuse ; quand Liliano est en live, il s'allume pour de bon et tourne plus vite
    enDirect += ((direct ? 1 : 0) - enDirect) * (1 - Math.exp(-dt * 0.8)); C.uPhare.value.z += dt * (0.3 + 0.24 * enDirect); C.uPhare.value.w = 0.7 + 1.3 * enDirect;
    C.uPhareCoul.value.setRGB(1, 0.75 - 0.4 * enDirect, 0.5 + 0.1 * enDirect);
    ciel.dessiner(rendu, s, niveau > 1 ? 2 : 3, tours === 0);
    mer.centrer(camera);
    if (Q.reflet) { if (neige) neige.maille.visible = false; mer.refleter(rendu, scene, camera); if (neige) neige.maille.visible = true; } // (les flocons ne se voient pas dans l'eau)
    rendu.setRenderTarget(post.cible);
    rendu.clear();
    rendu.render(scene, camera);
    post.finir(s);
    tours++;
    rendu.info.reset();
  }
  // la qualité se règle toute seule : si la carte graphique peine, l'image est dessinée un peu moins fine (et l'inverse)
  let moyenne = 16, comptees = 0, repos = 0, avantBaisse = 0, sansGain = 0, allegee = false, ecartMini = 10.4;
  const RATIO0 = ratio;
  function alleger() { // le dernier recours : ni lissage, ni reflets de la scène dans l'eau (le ciel s'y reflète toujours)
    allegee = true; Q.reflet = 0; mer.uniforms.uAvecReflet.value = 0; post.lisser(0);
  }
  // quand le navigateur sait dire combien de temps la carte graphique a vraiment travaillé (Chrome, Edge), on s'y fie : une page
  // ralentie par autre chose (un onglet mis de côté, un PC occupé) ne perd pas sa finesse
  const gl = rendu.getContext(), chrono = gl.getExtension("EXT_disjoint_timer_query_webgl2");
  let requete = null, travail = null, images = 0;
  function chronometrer(f) {
    if (!chrono) { f(); return; }
    if (requete) {
      f();
      if (gl.getQueryParameter(requete, gl.QUERY_RESULT_AVAILABLE)) { if (!gl.getParameter(chrono.GPU_DISJOINT_EXT)) travail = gl.getQueryParameter(requete, gl.QUERY_RESULT) / 1e6; gl.deleteQuery(requete); requete = null; }
    } else if (images++ % 24 === 0) { requete = gl.createQuery(); gl.beginQuery(chrono.TIME_ELAPSED_EXT, requete); f(); gl.endQuery(chrono.TIME_ELAPSED_EXT); } else f();
  }
  function mesurer(ms, d) {
    if (d > 160 || ms < repos) return;
    moyenne += (d - moyenne) * 0.06;
    if (++comptees < 70) return;
    comptees = 0;
    if (travail !== null && travail < 9) { if (ratio < RATIO0 && travail < 5) { ratio = Math.min(RATIO0, ratio * 1.15); repos = ms + 3000; taille(); } return; }
    if (avantBaisse) { sansGain = moyenne > avantBaisse * 0.93 ? sansGain + 1 : 0; avantBaisse = 0; }
    // deux baisses pour rien : ce n'est pas la carte graphique, c'est l'appareil qui se limite (un iPhone en économie d'énergie
    // reste à 30 images par seconde) : on rend sa finesse à l'image et on n'y touche plus
    if (sansGain >= 2 && moyenne < 36) { sansGain = -1e9; ratio = RATIO0 * 0.85; ecartMini = 24; repos = ms + 6000; taille(); return; }
    if (sansGain < 0) return;
    if (moyenne > 22 && ratio > RATIO0 * 0.5) { avantBaisse = moyenne; ratio = Math.max(RATIO0 * 0.5, ratio * (moyenne > 34 ? 0.72 : 0.85)); repos = ms + 1500; taille(); }
    else if (moyenne > 30 && !allegee) { alleger(); ecartMini = 24; repos = ms + 2500; }
    else if (moyenne < 12.5 && ratio < RATIO0) { ratio = Math.min(RATIO0, ratio * 1.1); repos = ms + 6000; taille(); }
  }
  function image(ms) {
    if (!marche) return;
    requestAnimationFrame(image);
    if (ms - dernier < ecartMini) return; // 90 images par seconde suffisent, même sur un écran à 144 Hz
    const d = ms - dernier, dt = Math.min(0.1, d / 1000 || 0.016); dernier = ms; temps += dt;
    if (ms - minuteHeure > 20000) { minuteHeure = ms; heure(); }
    mesurer(ms, d);
    chronometrer(() => dessiner(temps, dt));
  }
  canvas.addEventListener("webglcontextlost", (e) => { e.preventDefault(); marche = false; monde.surPerte?.(); });
  const rayon = V(0, 0, 0);
  const versRayon = (x, y) => rayon.set(x, y, 0.5).unproject(camera).sub(camera.position).normalize();
  const auCiel = (r, d = 78) => { const p = camera.position.clone().addScaledVector(r, d); p.y = borne(p.y, 17, 62); return { x: p.x, y: p.y, z: p.z }; };

  heure(o.heure ?? Date.now());
  C.uPhare.value.set(ILES.phare.x, ILES.phare.z, 0, 0.7);
  taille();

  const monde = {
    scene, camera, rendu, communs: C, mer, ciel, post, iles, navires, lettres, qualite: niveau,
    taille, heure, dessiner,
    get etape() { return voulu; }, get position() { return u; }, get enMarche() { return marche; }, get travail() { return { gpu: travail, ratio, allegee }; },
    aller(x, { net = false } = {}) { voulu = borne(x, 0, ETAPES.length - 1); if (net) { u = voulu; for (const n of navires) if (n.guide) { n.u = Math.round(u); n.v = 0; n.cap = capDe(n.guide, n.u); } } },
    cadrer(c, { net = false } = {}) { cadre = c ? [V(...c[0]), V(...c[1]), c[2]] : null; if (net) { entree = cadre ? 1 : 0; dernierCadre = cadre; } },
    marges(liste) { marges = liste; }, // par étape : de combien la vue remonte (une part de la hauteur)
    regarder(x, y) { regard.vx = x; regard.vy = y; },
    poserIle, poserNavire,
    // l'arrivée : ce qu'il faut pour la première image ; le reste des îles vient ensuite
    async charger(noms = ["port", "phare"]) { await Promise.all(noms.map((n) => poserIle(n).catch((e) => console.warn(e)))); },
    // le galion d'abord (il est à l'image dès l'arrivée), puis les deux autres navires de la flotte
    async flotte() {
      await poserNavire("galion", { c1: "#ff4f9a", c2: "#9b4dff", toiles: toilesBarhaw, guide: GUIDE, e: 1.7, long: 12.5, large: 4.4, pavillon: 1.9 });
    },
    async alliance() {
      await poserNavire("chebec", { c1: "#ffc23d", c2: "#c8150f", fonce: "#7f6020", drapeau: "/img/flotte/veyzo.webp", route: [[-104, -196], [-74, -214], [-22, -206], [-6, -176], [-40, -160], [-92, -168]], vitesse: 1.5, phase: 0.1, e: 1.45, long: 10, large: 3.6 });
      await poserNavire("jonque", { c1: "#f4f4f8", c2: "#6a2fa8", fonce: "#4b2a70", drapeau: "/img/flotte/kikso.webp", route: [[-122, -214], [-96, -238], [-104, -262], [-20, -232], [4, -204], [-52, -186]], vitesse: 1.3, phase: 0.62, e: 1.45, long: 10, large: 3.8 });
    },
    poserLettres, feux,
    direct(oui) { direct = !!oui; },
    fenetres(x) { C.uFenetres.value = x; }, // la part des fenêtres allumées : celle des membres en ligne
    fusee(x, y, z, { forme = "boule", couleur = 0 } = {}) { feux.lancer(temps, { x, y, z, forme, teinte: TEINTES_FEU[couleur % TEINTES_FEU.length], seconde: forme === "boule" ? TEINTES_FEU[(couleur + 2) % TEINTES_FEU.length] : null }); },
    auHasard: () => auCiel(versRayon(Math.random() * 1.2 - 0.6, 0.3 + Math.random() * 0.5)),
    // le cadeau de Noël flotte devant l'enseigne ; l'ouvrir : le couvercle saute, et une fusée en cœur part
    poserCadeau() { if (hiver && !cadeau) { const [x, z, e] = placeCadeau(); cadeau = hiver.creerCadeau(C, { eau, x, z, e }); scene.add(cadeau.groupe); } return Boolean(cadeau); },
    ouvrirCadeau() { if (!cadeau || cadeau.ouvert) return false; cadeau.ouvrir(temps); const { x, z } = cadeau.lieu; feux.lancer(temps + 0.3, { x: x - 1, y: 21, z: z - 14, forme: "coeur", teinte: TEINTES_FEU[2], seconde: TEINTES_FEU[0], force: 0.8 }); return true; },
    cacherCadeau() { cadeau?.cacher(); },
    poserBarques,
    barques(liste) { barques = liste.slice(0, MAX_BARQUES); },
    // ce que l'on touche (x, y de -1 à 1) : un chat, une lettre, une île, la mer ou le ciel
    toucher(x, y) {
      const r = versRayon(x, y).clone(), o0 = camera.position, q = V(0, 0, 0);
      const pres = (cx, cy, cz, R) => { q.set(cx, cy, cz).sub(o0); const t = q.dot(r); return t > 0 && q.addScaledVector(r, -t).length() < R ? t : Infinity; };
      if (cadeau && !cadeau.ouvert && cadeau.groupe.visible && u < 0.6 && pres(cadeau.lieu.x, 1.3 * cadeau.lieu.e, cadeau.lieu.z, 2 * cadeau.lieu.e) < 1e9) return { cadeau: true };
      for (const c of chats) if (pres(c.m.position.x, c.m.position.y + c.h * 0.5, c.m.position.z, 2) < 1e9) { c.joie = temps; return { chat: c.nom }; }
      if (lettres.length && u < 0.6) {
        const e = LETTRES_E;
        for (let k = 0; k < 6; k++) { const [px, py, pz, pe] = debout ? PILE[k] : [X_LETTRES[k], 0, 0.00867 * X_LETTRES[k] ** 2, 1]; if (pres(px * e, (py + 3.7 * pe) * e, pz * e, 6.4 * pe) < 1e9) { frappes[k] = temps; feux.lancer(temps + 0.1, { x: px * e, y: (py + 7 * pe) * e + 9, z: pz * e - 4, teinte: k < 2 ? [1, 0.3, 0.6] : k < 4 ? [1, 0.12, 0.5] : [0.45, 0.2, 1], force: 0.8 }); return { lettre: k }; } }
      }
      let proche = Infinity, id = null;
      for (const [nom, lieu] of [["port", "commu"], ["phare", "live"], ["champignons", "jeux"], ["cristal", "aventure"], ["tresor", "aventure"]]) { const i = ILES[nom], t = iles[nom] ? pres(i.x, 7, i.z, i.r * 0.72) : Infinity; if (t < proche && t < 210) { proche = t; id = lieu; } }
      for (const n of navires) { const t = pres(n.porteur.position.x, 6, n.porteur.position.z, 7); if (t < proche && u > 1.4 && u < 2.6) { proche = t; id = "aventure"; } }
      if (id) return { ile: id };
      if (r.y < -0.012) { const t = -o0.y / r.y; if (t < 300) mer.onde(o0.x + r.x * t, o0.z + r.z * t, temps, 1); return { mer: true }; }
      return { ciel: auCiel(r) };
    },
    dessinerUneFois() { dessiner(temps, 0.016); },
    // certains vieux téléphones acceptent tout et rendent une image noire : on regarde quelques lignes de pixels, une fois ;
    // au besoin on redessine plus simplement (sans lissage ni reflets), et si c'est toujours vide, la page passe aux images
    visible() {
      const g = rendu.getContext(), l = g.drawingBufferWidth, h = g.drawingBufferHeight, x = new Uint8Array(l * 4);
      let haut = 0, bas = 255;
      rendu.setRenderTarget(null);
      for (let k = 1; k < 12; k++) { g.readPixels(0, Math.floor((h * k) / 12), l, 1, g.RGBA, g.UNSIGNED_BYTE, x); for (let i = 0; i < x.length; i += 28) { const v = Math.max(x[i], x[i + 1], x[i + 2]); if (v > haut) haut = v; if (v < bas) bas = v; } }
      return haut - bas > 24;
    },
    simplifier() { alleger(); dessiner(temps, 0.016); return this.visible(); },
    // « réduire les animations » : une image fixe, redessinée seulement quand on change de lieu
    figer() { if (u !== voulu) u = voulu; entree = cadre ? 1 : 0; for (const n of navires) if (n.guide) { n.u = Math.round(u); n.v = 0; n.cap = capDe(n.guide, n.u); } tours = 0; dessiner(temps, 0.001); },
    surPerte: null,
    allumer(s = temps) { if (depuis === null) depuis = s; },
    demarrer() { if (marche) return; marche = true; dernier = performance.now(); repos = dernier + 4000; requestAnimationFrame(image); },
    arreter() { marche = false; },
    detruire() {
      marche = false; mer.detruire(); ciel.detruire(); post.detruire();
      scene.traverse((m) => { m.geometry?.dispose(); for (const x of [].concat(m.material || [])) { for (const v of Object.values(x.uniforms || {})) if (v?.value?.isTexture) v.value.dispose(); x.dispose(); } });
      rendu.dispose();
    },
  };
  return monde;
}
