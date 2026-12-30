// La Battle Royale de GRAND LINE sur le site : « L'Île sans retour » en 3D, en direct.
//   • l'île (inventée) : un volcan qui fume et crache des braises, la lave, la jungle, les palmiers, les épaves, la mer
//     qui monte à chaque marée (elle rétrécit l'île), le ciel d'orage au coucher du soleil
//   • les pirates : chacun est sa figurine 3D (« Crée ton pirate », js/pirate-3d.js ; un pirate au hasard, toujours le même,
//     pour qui n'a pas encore fait le sien), avec au-dessus une petite affiche WANTED (sa photo, sa prime), là où le bot
//     l'a placé (les mêmes places que sur l'image du Discord) ; la tête de liste a une couronne et un cadre doré. En
//     attendant que sa figurine soit prête (elles se font une par une, au calme), c'est l'affiche sur son piquet
//   • la vie autour : des mouettes, des navires à l'ancre (une lanterne à la poupe), des torches que la marée éteint,
//     des lucioles dans la jungle, des îles au loin dans la brume
//   • le duel du round : pendant le suspense, les deux pirates viennent se faire face dans un cercle de lumière (bleu
//     contre rouge), la caméra va vers eux, les étincelles montent ; au résultat ils chargent : le choc, l'onde, le
//     perdant vole en arrière et tombe (ou tient bon), le gagnant saute, « +425 000 ฿ » s'envole
//   • chaque événement du round a son animation, l'une après l'autre : le tonneau de rhum descend en parachute, le
//     coffre sort du sol et s'ouvre, un lien de lumière relie les alliés, les tentacules de la créature, le sol qui
//     s'ouvre (le piège), la vague de la marée, la charge d'un duel. Les tombés restent en petites tombes ; la marée
//     emporte celles du bord
//   • les fruits du démon : le fruit de chacun flotte à côté de son affiche (/img/fruits/<id>.webp) ; chaque pouvoir a son
//     spectacle : la foudre qui tombe du ciel (JUGEMENT), la boule de feu de l'explosion (BOUM), l'affiche qui s'étire et
//     renvoie le coup (REBOND), le trou noir qui aspire la lumière (TROU NOIR), le pirate qui devient lumière (ESQUIVE),
//     la mer qui gèle (ÈRE GLACIAIRE) ; et un coup de duel au fruit : les flammes, la lave, l'onde du séisme et l'air
//     qui se brise, les étincelles bleues… (avec leurs bruitages : fr-<fruit>)
//   • la fin : les feux d'artifice, un faisceau de lumière sur l'affiche du survivant, la caméra tourne autour de lui
//   • avant la battle : l'île tourne doucement, avec les affiches des têtes d'affiche et celle du dernier survivant
// creerBattle3D(toile, { couche, petit, reduit, photo, surPirate, son, ile }) → { etat(d), focus(k), pause(oui), vitesse(v), redimensionner(), arreter() }
//   ile : l'île faite dans Blender (ce que renvoie chargerIle()) ; sans elle, le site dessine l'île lui-même
//   d : { mode: "attente" | "direct", maree, round, pirates: [{ k, nom, avatar, portrait, prime, x, y, vivant, top, vies, mort, fruit, fig }],
//         suspense: { a, b } | null, dernier: { round, fil, duel } | null, fete: k du survivant | null,
//         rythme: le temps (s) pour jouer les événements d'un round (7 par défaut) }
//   son(nom) : la page joue le bruitage si elle veut (suspense, choc, tombe, plouf, envol, bete, piege, epee, coffre,
//   rhum, alliance, maree, feu, victoire, et fr-<fruit> pour les pouvoirs des fruits)
//   couche : un calque (div) au-dessus de la toile, pour les étiquettes (noms, gains qui s'envolent)
import * as THREE from "./three-r170.module.min.js";
import { creerCadence, preparer3D } from "./regulateur-3d.js";

// les figurines (« Crée ton pirate ») : leurs modules arrivent après l'île ; les créatures seulement s'il y a un compagnon
let modFig = null, chargeFig = null, modCr = null, chargeCr = null;
const chargerFigurines = () => (chargeFig ||= Promise.all([import("./pirate-3d.js"), import("./pirate-code.js")]).then(async ([a, b]) => { await a.chargerPirates("ile"); modFig = { ...a, ...b }; }).catch(() => { chargeFig = null; }));
const chargerCompagnons = () => (chargeCr ||= import("./creatures-3d.js").then((m) => (modCr = m)).catch(() => null));
const FIG_K = 3.0; // la figurine (haute d'environ 2) à l'échelle de l'île : à peu près la hauteur de l'ancienne affiche

// Les couleurs : d'autres modules du site coupent la gestion des couleurs de three.js pour toute la page (ColorManagement,
// partagé par tous). Selon l'ordre de chargement, les mêmes couleurs sortaient alors délavées. Ici, chaque couleur écrite
// en sRGB (0xrrggbb, "#rrggbb") est donc convertie à la main : le rendu est le même dans les deux cas.
const C = (v) => (v && v.isColor ? v : (typeof v === "string" ? new THREE.Color().setStyle(v, THREE.LinearSRGBColorSpace) : new THREE.Color().setHex(v, THREE.LinearSRGBColorSpace)).convertSRGBToLinear());
// (au moment de dessiner, three.js convertit encore la couleur de la brume et du fond : on lui rend sa gestion des couleurs
// le temps d'une image, puis on la remet comme on l'a trouvée)
function rendreJuste(rendu, scene, camera) {
  const avant = THREE.ColorManagement.enabled;
  THREE.ColorManagement.enabled = true;
  try { rendu.render(scene, camera); } finally { THREE.ColorManagement.enabled = avant; }
}

// ---------- l'île faite dans Blender (outils/blender/barhaw_battle_v5.py) ----------
// Le terrain, les épaves et les camps, avec leur lumière du soir cuite dans une image (l'atlas) ; la végétation par
// « types » (un cocotier, un buisson…) que le site sème lui-même aux places écrites dans le modèle, d'un seul dessin par
// type. Les fichiers sont compactés comme ceux de GRAND LINE (outils/blender/compacter_glb.py puis compresser_glb.py) :
// ce petit lecteur sait les relire. Si le modèle ne vient pas (réseau, vieux navigateur), le site dessine l'île lui-même.
const ECHELLE_ILE = 6; // une unité du modèle = 6 unités d'ici
const TYPES_GLB = { 5120: Int8Array, 5121: Uint8Array, 5122: Int16Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array };
const MAX_GLB = { 5120: 127, 5121: 255, 5122: 32767, 5123: 65535 };
const COMPOSANTS = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 };
async function telechargerGLB(url) {
  // la version compressée (.glbz, 4 fois plus légère) si le navigateur sait la décompresser ; sinon le .glb
  if (typeof DecompressionStream === "function") {
    try {
      const r = await fetch(`${url}z`);
      if (r.ok && r.body) return await new Response(r.body.pipeThrough(new DecompressionStream("gzip"))).arrayBuffer();
    } catch {}
  }
  const r = await fetch(url);
  if (!r.ok) throw new Error(`${url} : ${r.status}`);
  return r.arrayBuffer();
}
// le chemin inverse de compresser_glb.py : les octets rangés par plans reviennent à leur place, puis chaque valeur
// redevient la somme des écarts
function defiltrerGLB(g, bin) {
  for (const a of g.accessors || []) {
    const v = g.bufferViews[a.bufferView];
    const T = TYPES_GLB[a.componentType];
    if (!T || T === Float32Array) continue;
    const taille = T.BYTES_PER_ELEMENT;
    const pas = v.byteStride || taille * COMPOSANTS[a.type];
    const cols = pas / taille;
    const n = a.count;
    const debut = (v.byteOffset || 0) + (a.byteOffset || 0);
    const plans = new Uint8Array(bin, debut, n * pas).slice();
    const octets = new Uint8Array(bin, debut, n * pas);
    for (let o = 0; o < taille; o++) for (let c = 0; c < cols; c++) {
      const base = (o * cols + c) * n;
      for (let i = 0; i < n; i++) octets[i * pas + c * taille + o] = plans[base + i];
    }
    const x = new T(bin, debut, n * cols);
    for (let i = cols; i < x.length; i++) x[i] += x[i - cols];
  }
}
function accesseurGLB(g, bin, i, brut = false) {
  // (déjà préparé par l'ouvrier, glb-ouvrier.js : on le prend tel quel)
  const pret = g.__pre?.get(i);
  if (pret) return brut ? pret.x : pret;
  const a = g.accessors[i];
  const v = g.bufferViews[a.bufferView];
  const T = TYPES_GLB[a.componentType];
  const k = COMPOSANTS[a.type];
  const debut = (v.byteOffset || 0) + (a.byteOffset || 0);
  if (brut) return new T(bin, debut, a.count * k);
  const pas = (v.byteStride || T.BYTES_PER_ELEMENT * k) / T.BYTES_PER_ELEMENT;
  const src = new T(bin, debut, pas * (a.count - 1) + k);
  const max = a.normalized ? MAX_GLB[a.componentType] : 1;
  const x = new Float32Array(a.count * k);
  const e = a.extras || {};
  for (let n = 0; n < a.count; n++) {
    for (let c = 0; c < k; c++) {
      let val = Math.max(-1, src[n * pas + c] / max);
      if (e.centre) val = e.centre[c] + val * e.demi[c];
      else if (e.min) val = e.min[c] + val * e.ecart[c];
      x[n * k + c] = val;
    }
  }
  return { x, k, srgb: Boolean(e.srgb) };
}
// une pièce du modèle : ses points, ses UV (dans l'atlas, ou le long de la lave), et « aVent » : ce que le vent fait bouger
// (dans le modèle, c'est le vert de la couleur de sommet : 1 = immobile)
function geometrieIle(g, bin, p) {
  const geo = new THREE.BufferGeometry();
  const at = p.attributes;
  geo.setAttribute("position", new THREE.BufferAttribute(accesseurGLB(g, bin, at.POSITION).x, 3));
  if (at.TEXCOORD_0 !== undefined) geo.setAttribute("uv", new THREE.BufferAttribute(accesseurGLB(g, bin, at.TEXCOORD_0).x, 2));
  const n = geo.attributes.position.count;
  const vent = new Float32Array(n);
  if (at.COLOR_0 !== undefined) {
    const { x, k, srgb } = accesseurGLB(g, bin, at.COLOR_0);
    for (let i = 0; i < n; i++) { const v = x[i * k + 1]; vent[i] = Math.max(0, 1 - (srgb ? v : v <= 0.0031308 ? v * 12.92 : 1.055 * Math.pow(v, 1 / 2.4) - 0.055)); }
  }
  geo.setAttribute("aVent", new THREE.BufferAttribute(vent, 1));
  if (p.indices !== undefined) geo.setIndex(new THREE.BufferAttribute(accesseurGLB(g, bin, p.indices, true), 1));
  geo.computeBoundingSphere();
  return geo;
}
async function lireImage(url) {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`${url} : ${r.status}`);
  const blob = new Blob([await r.arrayBuffer()], { type: "image/webp" });
  if (typeof createImageBitmap === "function") return createImageBitmap(blob, { premultiplyAlpha: "none", colorSpaceConversion: "none" });
  // un vieux navigateur : l'image passe par une adresse « data: » (la page n'accepte pas les adresses « blob: »)
  const adresse = await new Promise((ok, non) => { const l = new FileReader(); l.onload = () => ok(l.result); l.onerror = () => non(new Error(`${url} : illisible`)); l.readAsDataURL(blob); });
  return new Promise((ok, non) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => non(new Error(`${url} : image refusée`)); i.src = adresse; });
}
// Le décodage de l'île se fait dans un ouvrier (glb-ouvrier.js), loin du fil principal : avant, la page se figeait
// une demi-seconde pendant ce travail, pile quand on descendait vers la Battle Royale. Sans ouvrier (vieux navigateur,
// erreur), battle-3d.js le fait lui-même, comme avant.
let ouvrierGLB = null, numeroGLB = 0;
const attentesGLB = new Map();
function lireGLBAPart(url) {
  try {
    if (typeof Worker !== "function") throw new Error("pas d'ouvrier");
    if (!ouvrierGLB) {
      ouvrierGLB = new Worker(new URL("./glb-ouvrier.js", import.meta.url));
      ouvrierGLB.onmessage = (e) => {
        const a = attentesGLB.get(e.data?.id);
        if (!a) return;
        attentesGLB.delete(e.data.id);
        if (e.data.erreur) a.non(new Error(e.data.erreur)); else a.ok(e.data);
      };
      ouvrierGLB.onerror = () => {
        for (const a of attentesGLB.values()) a.non(new Error("ouvrier en panne"));
        attentesGLB.clear();
        ouvrierGLB?.terminate();
        ouvrierGLB = null;
      };
    }
    const id = ++numeroGLB;
    return new Promise((ok, non) => { attentesGLB.set(id, { ok, non }); ouvrierGLB.postMessage({ id, url }); });
  } catch (e) {
    return Promise.reject(e);
  }
}

// Va chercher l'île (la version légère sur un petit écran). Renvoie de quoi la poser (à passer à creerBattle3D : { ile }),
// ou null si elle ne vient pas à temps : le site dessinera alors l'île lui-même.
export async function chargerIle({ petit = false, modeles = "/modeles/battle/", attente = 15000 } = {}) {
  const nom = `ile-battle-v5${petit ? "-leger" : ""}`;
  try {
    const lecture = (async () => {
      const photo = lireImage(`${modeles}${nom}.webp`);
      photo.catch(() => {});
      try {
        const { g, pre } = await lireGLBAPart(`${modeles}${nom}.glb`);
        g.__pre = new Map(pre);
        return { g, bin: null, image: await photo };
      } catch { /* sans ouvrier : le travail se fait ici */ }
      const [buf, image] = await Promise.all([telechargerGLB(`${modeles}${nom}.glb`), photo]);
      const dv = new DataView(buf);
      if (dv.getUint32(0, true) !== 0x46546c67) throw new Error("pas un .glb");
      const lj = dv.getUint32(12, true);
      const g = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 20, lj)));
      const lb = dv.getUint32(20 + lj, true);
      const bin = buf.slice(28 + lj, 28 + lj + lb);
      if (g.asset?.extras?.filtre === "delta-octets") defiltrerGLB(g, bin);
      return { g, bin, image };
    })();
    lecture.catch(() => {});
    return await Promise.race([lecture, new Promise((_, non) => setTimeout(() => non(new Error("trop long")), attente))]);
  } catch {
    return null;
  }
}

// ---------- l'île (la même que sur les images du Discord) ----------
const R = 44;
const VOLCAN = { x: 7, z: -9, r: 19, h: 31 };
const NIVEAUX = [0, 1.6, 3.6, 6.2, 9.5]; // la hauteur de la mer à chaque marée
const TAILLE = 2.8 * R;
function hash(x, y) { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); }
function bruit(x, y) {
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const a = hash(xi, yi), b = hash(xi + 1, yi), c = hash(xi, yi + 1), d = hash(xi + 1, yi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
function fbm(x, y, o = 5) { let s = 0, a = 0.5, f = 1; for (let i = 0; i < o; i++) { s += a * bruit(x * f, y * f); f *= 2.03; a *= 0.5; } return s; }
const lisse01 = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
export function hauteur(x, z) {
  const ang = Math.atan2(z, x);
  const bord = 1 + 0.42 * (fbm(Math.cos(ang) * 1.6 + 5, Math.sin(ang) * 1.6 + 5, 4) - 0.5);
  const dd = Math.hypot(x, z) / R / bord;
  let h = (1 - dd * dd) * 8 - 1.4;
  h += (fbm(x * 0.07 + 3, z * 0.07 + 7, 5) - 0.42) * 8 * Math.max(0, 1 - dd);
  const dv = Math.hypot(x - VOLCAN.x, z - VOLCAN.z) / VOLCAN.r;
  if (dv < 1) {
    // le cône, creusé d'un vrai cratère (une cuvette dont le bord est à dv = 0,2 : le lac de lave est au fond)
    h += Math.min(Math.pow(1 - dv, 1.7) * VOLCAN.h, 16 + 130 * dv * dv) * (0.85 + 0.3 * fbm(x * 0.2, z * 0.2, 3));
    // les ravines qui descendent du bord du cratère (la lave les suit), et le grain de la roche
    const av = Math.atan2(z - VOLCAN.z, x - VOLCAN.x);
    const flanc = lisse01(0.2, 0.32, dv) * lisse01(1.0, 0.55, dv);
    h += flanc * (Math.cos(av * 11 + 4 * fbm(x * 0.06 + 9, z * 0.06 + 4, 2)) * 1.5 + (fbm(x * 0.55 + 2, z * 0.55 + 8, 3) - 0.5) * 2);
  }
  if (dd > 1) h = Math.min(h, -1.5 - (dd - 1) * 26);
  return h;
}
// une place de la carte du bot (image de 720 × 720, vue de dessus) → l'île
export const versMonde = (px, py) => ({ x: (px / 360 - 1) * 58, z: (py / 360 - 1) * 58 });

const court = (n) => {
  const v = Number(n) || 0;
  const f = (x) => (x >= 100 ? String(Math.round(x)) : x.toFixed(1).replace(".", ",").replace(/,0$/, ""));
  if (v >= 999_500_000) return `${f(v / 1e9)} Md`;
  if (v >= 999_500) return `${f(v / 1e6)} M`;
  if (v >= 1_000) return `${Math.round(v / 1e3)} k`;
  return String(Math.round(v));
};
function toile(l, h) { const c = document.createElement("canvas"); c.width = l; c.height = h; return c; }
function texture(c) { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; }
const lueur = (couleur, taille = 128) => texture((() => {
  const c = toile(taille, taille);
  const g = c.getContext("2d");
  const d = g.createRadialGradient(taille / 2, taille / 2, 0, taille / 2, taille / 2, taille / 2);
  d.addColorStop(0, couleur); d.addColorStop(0.4, couleur.replace(/[\d.]+\)$/, "0.35)")); d.addColorStop(1, "rgba(0,0,0,0)");
  g.fillStyle = d; g.fillRect(0, 0, taille, taille);
  return c;
})());
function chargerImage(url) {
  return new Promise((ok, ko) => {
    if (!url) return ko(new Error("pas d'image"));
    const i = new Image();
    i.crossOrigin = "anonymous";
    i.referrerPolicy = "no-referrer";
    i.onload = () => ok(i);
    i.onerror = () => ko(new Error("image"));
    i.src = url;
    setTimeout(() => ko(new Error("trop long")), 10_000);
  });
}
const TITRE = (t) => `400 ${t}px "Dela Gothic One", "M PLUS Rounded 1c", sans-serif`;
// la petite affiche d'un pirate (sa photo, sa prime) ; grise et barrée quand il est tombé
function dessinerAffichette(c, { nom, prime, image, top, mort, vies = 0 }) {
  const g = c.getContext("2d");
  const L = c.width, H = c.height;
  g.clearRect(0, 0, L, H);
  const fond = g.createRadialGradient(L / 2, H * 0.45, 4, L / 2, H / 2, H * 0.7);
  fond.addColorStop(0, top ? "#fff0b8" : "#f4e0ae"); fond.addColorStop(1, top ? "#d9a23a" : "#c99a58");
  g.fillStyle = fond;
  g.beginPath(); g.roundRect(2, 2, L - 4, H - 4, 6); g.fill();
  g.strokeStyle = top ? "#8a5a00" : "#3b2410"; g.lineWidth = top ? 6 : 4;
  g.beginPath(); g.roundRect(5, 5, L - 10, H - 10, 5); g.stroke();
  g.fillStyle = "#3b2410"; g.textAlign = "center"; g.textBaseline = "middle";
  g.font = TITRE(L * 0.17);
  g.fillText("WANTED", L / 2, H * 0.1);
  const f = { x: L * 0.13, y: H * 0.18, l: L * 0.74 };
  g.fillStyle = "#2a170b";
  g.fillRect(f.x - 3, f.y - 3, f.l + 6, f.l + 6);
  if (image) {
    const w = image.naturalWidth || image.width, h = image.naturalHeight || image.height, s = Math.min(w, h);
    g.drawImage(image, (w - s) / 2, (h - s) / 2, s, s, f.x, f.y, f.l, f.l);
  } else {
    g.fillStyle = "#d7b97f"; g.fillRect(f.x, f.y, f.l, f.l);
    g.fillStyle = "#2a1a10";
    g.beginPath(); g.arc(L / 2, f.y + f.l * 0.4, f.l * 0.2, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.ellipse(L / 2, f.y + f.l * 1.02, f.l * 0.36, f.l * 0.36, 0, Math.PI, 0); g.fill();
  }
  g.fillStyle = "#1e120a";
  let t = L * 0.13;
  g.font = TITRE(t);
  const n = String(nom || "?").toUpperCase();
  while (t > L * 0.07 && g.measureText(n).width > L * 0.86) { t -= 1; g.font = TITRE(t); }
  g.fillText(n.length > 16 ? `${n.slice(0, 15)}…` : n, L / 2, H * 0.83);
  g.font = TITRE(L * 0.13);
  g.fillText(`${court(prime)} ฿`, L / 2, H * 0.93);
  // les vies en plus (les tonneaux de rhum reçus) : des petits cœurs dans le coin de la photo
  for (let k = 0; k < Math.min(3, vies) && vies >= 2; k++) {
    const x = f.x + L * 0.085 + k * L * 0.125, y = f.y + L * 0.085, r = L * 0.048;
    g.beginPath();
    g.moveTo(x, y + r * 0.9);
    g.bezierCurveTo(x - r * 1.7, y - r * 0.2, x - r * 0.7, y - r * 1.35, x, y - r * 0.45);
    g.bezierCurveTo(x + r * 0.7, y - r * 1.35, x + r * 1.7, y - r * 0.2, x, y + r * 0.9);
    g.lineWidth = L * 0.022; g.strokeStyle = "#fff7ef"; g.stroke();
    g.fillStyle = "#e0314b"; g.fill();
  }
  if (mort) {
    g.globalCompositeOperation = "saturation";
    g.fillStyle = "#000"; g.fillRect(0, 0, L, H);
    g.globalCompositeOperation = "source-over";
    g.strokeStyle = "rgba(196,30,34,0.9)"; g.lineWidth = L * 0.07; g.lineCap = "round";
    g.beginPath(); g.moveTo(L * 0.15, H * 0.2); g.lineTo(L * 0.85, H * 0.78); g.moveTo(L * 0.85, H * 0.2); g.lineTo(L * 0.15, H * 0.78); g.stroke();
  }
}

export function creerBattle3D(canvas, { couche = null, petit = false, reduit = false, photo = (u) => u, surPirate = () => {}, son = () => {}, ile = null, cinema: surCinema = () => {}, evenement: surEvenement = () => {} } = {}) {
  chargerFigurines(); // (les figurines se chargent pendant que l'île se prépare)
  let programmesPrets = false; // (les programmes de la carte graphique, préparés en tâche de fond : voir plus bas)
  let graine = 987654;
  const alea = () => (graine = (graine * 16807) % 2147483647) / 2147483647;
  const rendu = new THREE.WebGLRenderer({ canvas, antialias: !petit, alpha: false, powerPreference: "high-performance" });
  rendu.setPixelRatio(Math.min(window.devicePixelRatio || 1, petit ? 1.25 : 1.75));
  rendu.outputColorSpace = THREE.SRGBColorSpace;
  rendu.toneMapping = THREE.ACESFilmicToneMapping;
  rendu.toneMappingExposure = 1.0;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(34, 16 / 9, 0.5, 3000);

  // ---------- le ciel d'orage au coucher du soleil (et la mer qui le reflète) ----------
  const SOLEIL = new THREE.Vector3(-0.62, 0.07, -0.78).normalize();
  const GLSL_BRUIT = `
float h21(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5453); }
float vnoise(vec2 p){ vec2 i=floor(p), f=fract(p); vec2 u=f*f*(3.-2.*f);
  return mix(mix(h21(i),h21(i+vec2(1.,0.)),u.x), mix(h21(i+vec2(0.,1.)),h21(i+vec2(1.,1.)),u.x), u.y); }
float fbm(vec2 p){ float s=0., a=.5; for(int i=0;i<5;i++){ s+=a*vnoise(p); p=p*2.03+vec2(1.7,9.2); a*=.5; } return s; }`;
  const GLSL_CIEL = `
uniform vec3 uSoleil, uZenith, uMilieu, uHorizon, uSoleilC, uNuageSombre, uNuageBord;
uniform float uT, uEclair;
vec3 ciel(vec3 d){
  float e = clamp(d.y, -0.25, 1.0);
  vec3 c = mix(uHorizon, uMilieu, smoothstep(0.0, 0.065, e));
  c = mix(c, uZenith, smoothstep(0.05, 0.38, e));
  float s = max(dot(d, uSoleil), 0.0);
  c += uSoleilC * (pow(s, 30.0) * 0.35 + pow(s, 160.0) * 1.1);
  c = mix(c, uSoleilC * 5.0, smoothstep(0.99935, 0.9996, s));
  if (d.y > -0.03) {
    vec2 uv = d.xz / (d.y + 0.11) * 0.8 + vec2(uT * 0.004, uT * 0.002);
    float n = fbm(uv * 0.5 + vec2(3.1, 1.7));
    float n2 = fbm(uv * 1.9 + 4.0);
    float dens = smoothstep(0.42, 0.8, n * 0.72 + n2 * 0.28) * smoothstep(-0.02, 0.07, d.y);
    float bord = (pow(s, 70.0) * 1.2 + pow(s, 18.0) * 0.18) * (1.0 - smoothstep(0.45, 0.85, n)) + 0.22 * smoothstep(0.05, 0.0, d.y);
    vec3 nc = mix(uNuageSombre, uNuageBord, clamp(bord * 1.6, 0.0, 1.0));
    nc = mix(nc, uNuageSombre * 0.55, 0.4 * smoothstep(0.55, 0.95, n));
    c = mix(c, nc, dens * 0.94);
    c += vec3(0.55, 0.6, 1.0) * uEclair * dens * smoothstep(0.45, 0.8, n);
  }
  return c;
}`;
  const uCiel = {
    uSoleil: { value: SOLEIL }, uZenith: { value: C(0x081a44) }, uMilieu: { value: C(0x2a3f86) },
    uHorizon: { value: C(0xff9a4a) }, uSoleilC: { value: C(0xffb060) },
    uNuageSombre: { value: C(0x2a2a5a) }, uNuageBord: { value: C(0xffc070) },
    uT: { value: 0 }, uEclair: { value: 0 },
  };
  const ciel = new THREE.Mesh(new THREE.SphereGeometry(1400, 48, 24), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, uniforms: uCiel,
    vertexShader: "varying vec3 vDir; void main(){ vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
    fragmentShader: `varying vec3 vDir; ${GLSL_BRUIT} ${GLSL_CIEL}
void main(){
  gl_FragColor = vec4(ciel(normalize(vDir)), 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`,
  }));
  ciel.renderOrder = -10;
  scene.add(ciel);

  // ---------- l'île faite dans Blender (si elle est arrivée) ----------
  // Le corps (terrain, épaves, camps) s'affiche avec son image, telle quelle : sa lumière est déjà dedans. Les plantes
  // sont semées ici (une InstancedMesh par type) ; le vent les fait frémir, et quand la mer couvre son pied chaque
  // plante s'enfonce dans l'eau (aPied : la hauteur de son pied).
  const uPlantes = { uT: { value: 0 }, uNiveau: { value: 0 } };
  // ---------- la lumière des attaques ----------
  // Trois lumières qui flashent là où une attaque frappe (une explosion, la foudre, la lave, le dragon qui passe). L'île
  // de Blender a sa lumière cuite dans son image : ses matières reçoivent ces trois lumières par leur propre calcul
  // (brLumieres) ; les affiches, le dragon, les modèles les reçoivent par de vraies lumières de three.js. Elles sont
  // créées une fois pour toutes (éteintes) : rien ne se recompile quand elles s'allument.
  const LUM_N = 3;
  const uLum = {
    uLumPos: { value: Array.from({ length: LUM_N }, () => new THREE.Vector3(0, -999, 0)) },
    uLumCoul: { value: Array.from({ length: LUM_N }, () => new THREE.Vector3()) },
    uLumPortee: { value: new Array(LUM_N).fill(1) },
  };
  const GLSL_LUM = `
uniform vec3 uLumPos[${LUM_N}];
uniform vec3 uLumCoul[${LUM_N}];
uniform float uLumPortee[${LUM_N}];
varying vec3 vPosMonde;
vec3 brLumieres() {
  vec3 l = vec3(0.0);
  for (int i = 0; i < ${LUM_N}; i++) {
    float d = distance(vPosMonde, uLumPos[i]) / max(uLumPortee[i], 0.001);
    l += uLumCoul[i] * (1.0 - smoothstep(0.35, 1.0, d)) / (1.0 + 5.0 * d * d);
  }
  return l;
}`;
  // (le calcul, glissé dans une matière de base : la couleur de l'image, plus ces lumières)
  function recevoirLumieres(sh, apresProjection = true) {
    Object.assign(sh.uniforms, uLum);
    sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vPosMonde;");
    if (apresProjection) sh.vertexShader = sh.vertexShader.replace("#include <project_vertex>", `#include <project_vertex>
      {
        vec4 brP = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          brP = instanceMatrix * brP;
        #endif
        vPosMonde = (modelMatrix * brP).xyz;
      }`);
    sh.fragmentShader = sh.fragmentShader.replace("#include <common>", `#include <common>\n${GLSL_LUM}`)
      .replace("#include <opaque_fragment>", "outgoingLight += diffuseColor.rgb * brLumieres();\n#include <opaque_fragment>");
  }
  const lumieresAttaque = Array.from({ length: LUM_N }, () => {
    // (sur un petit écran, seule l'île les reçoit : les vraies lumières coûtent sur chaque affiche)
    const l = petit ? null : new THREE.PointLight(0xffffff, 0, 40, 2);
    if (l) { l.position.set(0, -999, 0); scene.add(l); }
    return { l, actif: false, valeur: 0, pos: new THREE.Vector3(), coul: new THREE.Color(), force: 0, portee: 1, t0: 0, duree: 1, attaque: 0.05, tenue: 0, suivre: null };
  });
  function poserIle({ g, bin, image }) {
    const poses = [];
    try {
      const atlas = new THREE.Texture(image);
      atlas.flipY = false; // les UV d'un .glb partent du haut de l'image
      atlas.colorSpace = THREE.SRGBColorSpace;
      atlas.minFilter = THREE.LinearMipmapLinearFilter;
      atlas.anisotropy = 8;
      atlas.needsUpdate = true;
      const matCorps = new THREE.MeshBasicMaterial({ map: atlas, toneMapped: false });
      matCorps.onBeforeCompile = (sh) => recevoirLumieres(sh);
      const matPlantes = new THREE.MeshBasicMaterial({ map: atlas, toneMapped: false });
      matPlantes.onBeforeCompile = (sh) => {
        recevoirLumieres(sh, false);
        sh.uniforms.uT = uPlantes.uT;
        sh.uniforms.uNiveau = uPlantes.uNiveau;
        sh.vertexShader = sh.vertexShader
          .replace("#include <common>", "#include <common>\nattribute float aVent;\nattribute float aPied;\nuniform float uT, uNiveau;")
          .replace("#include <begin_vertex>", `#include <begin_vertex>
            #ifdef USE_INSTANCING
              float phase = instanceMatrix[3].x * 0.37 + instanceMatrix[3].z * 0.29;
              transformed.x += aVent * 0.03 * sin(uT * 1.6 + phase + position.y * 3.0);
              transformed.z += aVent * 0.024 * sin(uT * 1.25 + phase * 1.7 + position.x * 2.0);
            #endif`)
          .replace("#include <project_vertex>", `vec4 mvPosition = vec4(transformed, 1.0);
            #ifdef USE_INSTANCING
              mvPosition = instanceMatrix * mvPosition;
              float noye = smoothstep(aPied + 0.6, aPied + 2.0, uNiveau); // (pas avant que l'eau, vagues comprises, ne couvre son pied : son ombre au sol est cuite)
              mvPosition.y -= noye * noye * 15.0;
            #endif
            vPosMonde = (modelMatrix * mvPosition).xyz;
            mvPosition = modelViewMatrix * mvPosition;
            gl_Position = projectionMatrix * mvPosition;`);
      };
      const racine = new THREE.Group();
      racine.scale.setScalar(ECHELLE_ILE);
      const laves = [], lacs = [];
      const m4 = new THREE.Matrix4(), q0 = new THREE.Quaternion(), p0 = new THREE.Vector3(), s0 = new THREE.Vector3(), teinte = new THREE.Color();
      for (const n of g.nodes || []) {
        if (n.mesh === undefined) continue;
        const ex = n.extras || {};
        for (const p of g.meshes[n.mesh].primitives) {
          const matiere = String(g.materials?.[p.material]?.name || "").split(".")[0];
          if (ex.role === "type") {
            // un type de plante : (x, y, z, taille, teinte) par pied, dans le repère du modèle (z vers le haut)
            const pl = ex.places || [];
            const nb = Math.floor(pl.length / 5);
            if (!nb) continue;
            const geo = geometrieIle(g, bin, p);
            const im = new THREE.InstancedMesh(geo, matPlantes, nb);
            const pied = new Float32Array(nb);
            const fixe = ex.genre === "rocher" || ex.genre === "aiguilles"; // la pierre reste en place : la mer la recouvre
            for (let i = 0; i < nb; i++) {
              const e = pl[i * 5 + 3] * ECHELLE_ILE;
              p0.set(pl[i * 5] * ECHELLE_ILE, pl[i * 5 + 2] * ECHELLE_ILE, -pl[i * 5 + 1] * ECHELLE_ILE);
              im.setMatrixAt(i, m4.compose(p0, q0, s0.set(e, e, e)));
              im.setColorAt(i, teinte.setScalar(pl[i * 5 + 4]));
              pied[i] = fixe ? 1e6 : p0.y;
            }
            geo.setAttribute("aPied", new THREE.InstancedBufferAttribute(pied, 1));
            im.frustumCulled = false;
            scene.add(im);
            poses.push(im);
          } else if (matiere.startsWith("atlas")) racine.add(new THREE.Mesh(geometrieIle(g, bin, p), matCorps));
          else if (matiere === "lave") { const m = new THREE.Mesh(geometrieIle(g, bin, p)); (ex.role === "lac" ? lacs : laves).push(m); racine.add(m); }
          else if (matiere === "feu") racine.add(new THREE.Mesh(geometrieIle(g, bin, p), new THREE.MeshBasicMaterial({ color: new THREE.Color(2.4, 1.0, 0.25), toneMapped: false })));
        }
      }
      if (!racine.children.length) throw new Error("île vide");
      scene.add(racine);
      poses.push(racine);
      return { laves, lacs };
    } catch {
      for (const o of poses) scene.remove(o); // un modèle abîmé : on n'en garde rien, le site dessine l'île
      return null;
    }
  }
  const modele = ile ? poserIle(ile) : null;

  // ---------- le terrain (quand le site dessine l'île lui-même) ----------
  if (!modele) {
  const N = petit ? 150 : 240;
  const geoTerrain = new THREE.PlaneGeometry(TAILLE, TAILLE, N, N);
  geoTerrain.rotateX(-Math.PI / 2);
  {
    const pos = geoTerrain.attributes.position;
    for (let i = 0; i < pos.count; i++) pos.setY(i, hauteur(pos.getX(i), pos.getZ(i)));
    geoTerrain.computeVertexNormals();
    const nrm = geoTerrain.attributes.normal;
    const cols = new Float32Array(pos.count * 3);
    const c = new THREE.Color();
    const sable = C(0xd9b27a), sableMouille = C(0x8a6a48), herbe = C(0x3c7a3a), jungle = C(0x1f4a2a);
    const roche = C(0x4a4048), rocheSombre = C(0x231c22), cendre = C(0x1a1418), braise = C(0x5a1a0e);
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), z = pos.getZ(i), h = pos.getY(i), pente = 1 - nrm.getY(i);
      const n = fbm(x * 0.15 + 9, z * 0.15 + 2, 3);
      const dv = Math.hypot(x - VOLCAN.x, z - VOLCAN.z) / VOLCAN.r;
      if (h < 0.2) c.copy(sableMouille);
      else if (h < 1.6) c.copy(sable).lerp(sableMouille, Math.max(0, 0.6 - h / 2));
      else if (h < 11) c.copy(herbe).lerp(jungle, Math.min(1, n * 1.4 + (h - 1.6) / 14));
      else c.copy(roche).lerp(rocheSombre, Math.min(1, (h - 11) / 16));
      if (pente > 0.35 && h > 1.6) c.lerp(roche, Math.min(1, (pente - 0.35) * 2.2));
      if (dv < 0.42 && h > 14) c.lerp(cendre, Math.min(1, (0.42 - dv) * 4));
      if (dv < 0.26 && h > 14) c.lerp(braise, Math.min(1, (0.26 - dv) * 6));
      c.multiplyScalar(0.85 + 0.3 * n);
      cols.set([c.r, c.g, c.b], i * 3);
    }
    geoTerrain.setAttribute("color", new THREE.BufferAttribute(cols, 3));
  }
  scene.add(new THREE.Mesh(geoTerrain, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, metalness: 0 })));
  }

  // ---------- la lave, la lueur du volcan ----------
  // la lave coule : une texture de croûte et de bulles qui défile le long des coulées
  const texLave = (() => {
    const c = toile(256, 32), g = c.getContext("2d");
    g.fillStyle = "#ff5a12"; g.fillRect(0, 0, 256, 32);
    for (let k = 0; k < 120; k++) {
      const x = Math.random() * 256, y = Math.random() * 32, r = 2 + Math.random() * 8, croute = Math.random() < 0.55;
      for (const dx of [-256, 0, 256]) {
        const gr = g.createRadialGradient(x + dx, y, 0, x + dx, y, r);
        gr.addColorStop(0, croute ? "rgba(70,12,2,0.85)" : "rgba(255,214,110,0.95)");
        gr.addColorStop(1, croute ? "rgba(70,12,2,0)" : "rgba(255,214,110,0)");
        g.fillStyle = gr; g.beginPath(); g.arc(x + dx, y, r, 0, 7); g.fill();
      }
    }
    const t = texture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
  })();
  const matLave = new THREE.MeshBasicMaterial({ color: C(0xffffff), map: texLave, toneMapped: false, fog: false });
  const matLac = new THREE.MeshBasicMaterial({ color: C(0xffffff), map: texLave.clone(), toneMapped: false });
  matLac.map.repeat.set(2, 2); matLac.map.needsUpdate = true;
  const fondCratere = hauteur(VOLCAN.x, VOLCAN.z) + 1.6; // le lac de lave, au fond du cratère
  if (modele) {
    for (const m of modele.laves) m.material = matLave;
    for (const m of modele.lacs) m.material = matLac;
  } else {
    const lac = new THREE.Mesh(new THREE.CircleGeometry(VOLCAN.r * 0.17, 40), matLac);
    lac.rotation.x = -Math.PI / 2;
    lac.position.set(VOLCAN.x, fondCratere, VOLCAN.z);
    scene.add(lac);
    for (const a0 of [0.6, 1.9, 2.6, 4.4, 5.3]) {
      // (elles partent juste dehors du bord du cratère : sur la crête, elles retomberaient dedans)
      let x = VOLCAN.x + Math.cos(a0) * VOLCAN.r * 0.225, z = VOLCAN.z + Math.sin(a0) * VOLCAN.r * 0.225;
      const pts = [];
      for (let k = 0; k < 90; k++) {
        const h = hauteur(x, z);
        if (h < 3) break;
        pts.push(new THREE.Vector3(x, h + 0.15, z));
        const e = 0.3;
        const gx = hauteur(x + e, z) - hauteur(x - e, z), gz = hauteur(x, z + e) - hauteur(x, z - e);
        const gg = Math.hypot(gx, gz) || 1;
        x -= (gx / gg) * 0.55 + Math.cos(a0) * 0.12 + (alea() - 0.5) * 0.25;
        z -= (gz / gg) * 0.55 + Math.sin(a0) * 0.12 + (alea() - 0.5) * 0.25;
      }
      if (pts.length >= 4) {
        const tube = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), pts.length * 2, 0.42, 5, false);
        // la texture se répète le long de la coulée (sinon elle serait étirée)
        const uv = tube.attributes.uv;
        for (let k = 0; k < uv.count; k++) uv.setX(k, uv.getX(k) * pts.length * 0.22);
        scene.add(new THREE.Mesh(tube, matLave));
      }
    }
  }
  const lueurVolcan = new THREE.PointLight(C(0xff5a1a), 900, 120, 1.6);
  lueurVolcan.position.set(VOLCAN.x, fondCratere + 6, VOLCAN.z);
  scene.add(lueurVolcan);
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: lueur("rgba(255,120,40,1)"), transparent: true, opacity: 0.85, depthWrite: false, blending: THREE.AdditiveBlending }));
  halo.position.set(VOLCAN.x, fondCratere + 5, VOLCAN.z);
  halo.scale.set(34, 26, 1);
  scene.add(halo);

  // ---------- la végétation ----------
  const matTronc = new THREE.MeshStandardMaterial({ color: C(0x5a4030), roughness: 0.9 });
  const matPalme = new THREE.MeshStandardMaterial({ color: C(0x2f6a2e), roughness: 0.8, side: THREE.DoubleSide });
  const palmiers = [];
  function palmier(x, z, taille) {
    const y = hauteur(x, z);
    const pench = alea() * Math.PI * 2, force = 0.6 + alea() * 1.2;
    const pts = [];
    for (let k = 0; k <= 5; k++) {
      const t = k / 5;
      pts.push(new THREE.Vector3(x + Math.cos(pench) * force * t * t * taille * 0.25, y + t * taille, z + Math.sin(pench) * force * t * t * taille * 0.25));
    }
    const groupe = new THREE.Group();
    groupe.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 8, (0.22 * taille) / 7, 5), matTronc));
    const haut = pts[5];
    const palmes = new THREE.Group();
    palmes.position.copy(haut);
    for (let f = 0; f < 7; f++) {
      const geo = new THREE.PlaneGeometry(taille * 0.62, (0.9 * taille) / 7, 8, 1);
      const p = geo.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const u = p.getX(i) / (taille * 0.62) + 0.5;
        p.setY(i, p.getY(i) * (1 - u) * 1.3);
        p.setZ(i, -u * u * taille * 0.32);
        p.setX(i, p.getX(i) + taille * 0.31);
      }
      geo.computeVertexNormals();
      const m = new THREE.Mesh(geo, matPalme);
      m.rotation.order = "YXZ";
      m.rotation.y = (f / 7) * Math.PI * 2 + alea() * 0.4;
      m.rotation.x = -Math.PI / 2 + 0.35;
      palmes.add(m);
    }
    groupe.add(palmes);
    scene.add(groupe);
    palmiers.push({ groupe, palmes, y, phase: alea() * 9 });
  }
  const NB = petit ? 700 : 1400;
  const bosquets = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1), new THREE.MeshStandardMaterial({ color: C(0xffffff), roughness: 0.95, flatShading: true }), NB);
  const VERTS = [0x2a5d30, 0x347238, 0x25563a, 0x3f7f36, 0x2f6a2c, 0x1f4a2a].map((c) => C(c));
  const FLEURS = [0xd6557c, 0xe7b24a, 0xb07ae0].map((c) => C(c));
  const bosquetsInfo = [];
  if (!modele) {
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3();
    let n = 0, essais = 0, np = 0;
    const MAXP = petit ? 26 : 44;
    while ((n < NB || np < MAXP) && essais < 90000) {
      essais++;
      const x = (alea() - 0.5) * TAILLE * 0.8, z = (alea() - 0.5) * TAILLE * 0.8;
      const h = hauteur(x, z);
      const dv = Math.hypot(x - VOLCAN.x, z - VOLCAN.z) / VOLCAN.r;
      if (h > 1.2 && h < 4.5 && np < MAXP && alea() < 0.5) { palmier(x, z, 5.5 + alea() * 3.5); np++; continue; }
      if (n < NB && h > 2.2 && h < 14 && dv > 0.5 && fbm(x * 0.09, z * 0.09, 3) > 0.4) {
        const k = 0.6 + alea() * 0.9;
        p.set(x, h + k * 0.5, z);
        s.set(k, k * (0.8 + alea() * 0.5), k);
        q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), alea() * 6.28);
        bosquets.setMatrixAt(n, m.compose(p, q, s));
        bosquets.setColorAt(n, alea() < 0.035 ? FLEURS[Math.floor(alea() * FLEURS.length)] : VERTS[Math.floor(alea() * VERTS.length)]);
        bosquetsInfo.push({ h, m: m.clone() });
        n++;
      }
    }
    bosquets.count = n;
    scene.add(bosquets);
  }
  // ---------- les rochers et les épaves ----------
  const matRoche = new THREE.MeshStandardMaterial({ color: C(0x2c262c), roughness: 0.95, flatShading: true });
  for (let k = 0; k < (modele ? 0 : 14); k++) {
    const a = alea() * Math.PI * 2, d = R * (0.95 + alea() * 0.35);
    const geo = new THREE.IcosahedronGeometry(1, 2);
    const p = geo.attributes.position;
    const gr = alea() * 50;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
      const f = 0.75 + 0.5 * fbm(x * 1.7 + gr, z * 1.7 + y * 1.3 + gr, 3);
      p.setXYZ(i, x * f, y * f * 1.1, z * f);
    }
    geo.computeVertexNormals();
    const r = new THREE.Mesh(geo, matRoche);
    const t = 1.4 + alea() * 3.2;
    r.scale.set(t, t * (0.9 + alea()), t);
    r.position.set(Math.cos(a) * d, -0.3, Math.sin(a) * d);
    r.rotation.set(alea(), alea() * 6, alea());
    scene.add(r);
  }
  const matBois = new THREE.MeshStandardMaterial({ color: C(0x3a2618), roughness: 0.9 });
  const matVoile = new THREE.MeshStandardMaterial({ color: C(0x6a1a1a), roughness: 0.9, side: THREE.DoubleSide });
  function epave(x, z, rot, incl, taille = 1) {
    const g = new THREE.Group();
    const forme = new THREE.Shape();
    forme.moveTo(7, 0); forme.quadraticCurveTo(4, 2.6, -3, 2.5); forme.quadraticCurveTo(-7, 2.2, -7, 0);
    forme.quadraticCurveTo(-7, -2.2, -3, -2.5); forme.quadraticCurveTo(4, -2.6, 7, 0);
    const coque = new THREE.Mesh(new THREE.ExtrudeGeometry(forme, { depth: 3.2, bevelEnabled: true, bevelSize: 0.5, bevelThickness: 0.6, bevelSegments: 2 }), matBois);
    coque.rotation.x = Math.PI / 2;
    coque.position.y = 1.6;
    g.add(coque);
    const mat = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.3, 11, 8), matBois);
    mat.position.set(1, 6.5, 0); mat.rotation.z = 0.35;
    g.add(mat);
    const geoV = new THREE.PlaneGeometry(5.5, 5, 8, 8);
    const pv = geoV.attributes.position;
    for (let i = 0; i < pv.count; i++) { const y = pv.getY(i); pv.setZ(i, Math.sin(pv.getX(i) * 0.9 + y) * 0.35 + (y + 2.5) * 0.12); }
    geoV.computeVertexNormals();
    const voile = new THREE.Mesh(geoV, matVoile);
    voile.position.set(2.2, 6.6, 0.4); voile.rotation.z = 0.2;
    g.add(voile);
    g.scale.setScalar(taille);
    g.position.set(x, -1.6 * taille, z);
    g.rotation.set(incl * 0.5, rot, incl);
    scene.add(g);
  }
  if (!modele) {
    epave(-44, 30, 0.6, 0.38, 1.1);
    epave(40, 36, -1.1, -0.3, 0.9);
    epave(-30, -46, 2.2, 0.25, 0.8);
  }

  // ---------- la mer (elle monte avec la marée) ----------
  const texH = (() => {
    const T = 192, data = new Uint8Array(T * T * 4);
    for (let j = 0; j < T; j++) for (let i = 0; i < T; i++) {
      const x = (i / (T - 1) - 0.5) * TAILLE, z = (j / (T - 1) - 0.5) * TAILLE;
      const v = Math.max(0, Math.min(255, Math.round(((hauteur(x, z) + 20) / 60) * 255)));
      data.set([v, v, v, 255], (j * T + i) * 4);
    }
    const t = new THREE.DataTexture(data, T, T, THREE.RGBAFormat);
    t.magFilter = t.minFilter = THREE.LinearFilter;
    t.needsUpdate = true;
    return t;
  })();
  const geoMer = new THREE.PlaneGeometry(1400, 1400, petit ? 90 : 160, petit ? 90 : 160);
  geoMer.rotateX(-Math.PI / 2);
  const uMer = { ...uCiel, uCam: { value: new THREE.Vector3() }, uH: { value: texH }, uTaille: { value: TAILLE }, uNiveau: { value: 0 }, uEau: { value: C(0x14506e) }, uEauProfonde: { value: C(0x062038) } };
  const mer = new THREE.Mesh(geoMer, new THREE.ShaderMaterial({
    uniforms: uMer,
    vertexShader: `
      uniform float uT, uNiveau; varying vec3 vMonde; varying vec3 vNormale;
      void main(){
        vec4 w = modelMatrix * vec4(position, 1.0);
        vec2 p = w.xz; float y = 0.0; vec2 g = vec2(0.0);
        vec2 D0 = normalize(vec2(1.0, 0.3)), D1 = normalize(vec2(-0.4, 1.0)), D2 = normalize(vec2(0.8, -0.6));
        float a0 = dot(D0, p) * 0.06 + uT * 0.9; y += 0.45 * sin(a0); g += 0.45 * 0.06 * cos(a0) * D0;
        float a1 = dot(D1, p) * 0.11 + uT * 1.2; y += 0.25 * sin(a1); g += 0.25 * 0.11 * cos(a1) * D1;
        float a2 = dot(D2, p) * 0.23 + uT * 1.6; y += 0.12 * sin(a2); g += 0.12 * 0.23 * cos(a2) * D2;
        vMonde = vec3(p.x, uNiveau + y, p.y); vNormale = normalize(vec3(-g.x, 1.0, -g.y));
        gl_Position = projectionMatrix * viewMatrix * vec4(vMonde, 1.0);
      }`,
    fragmentShader: `
      uniform float uTaille, uNiveau; uniform vec3 uCam, uEau, uEauProfonde; uniform sampler2D uH;
      varying vec3 vMonde; varying vec3 vNormale;
      ${GLSL_BRUIT} ${GLSL_CIEL}
      void main(){
        vec3 v = normalize(uCam - vMonde);
        vec2 q = vMonde.xz;
        float b0 = vnoise(q * 0.9 + uT), bx = vnoise(q * 0.9 + vec2(0.31, 0.0) + uT), bz = vnoise(q * 0.9 + vec2(0.0, 0.31) + uT);
        float c0 = vnoise(q * 0.17 + 7.0), cx = vnoise(q * 0.17 + vec2(7.08, 7.0)), cz = vnoise(q * 0.17 + vec2(7.0, 7.08));
        vec3 n = normalize(vNormale + vec3(b0 - bx, 0.0, b0 - bz) * 0.45 + vec3(c0 - cx, 0.0, c0 - cz) * 2.6);
        float fres = 0.02 + 0.98 * pow(1.0 - max(dot(n, v), 0.0), 5.0);
        vec3 r = reflect(-v, n); r.y = abs(r.y);
        vec3 rr = normalize(vec3(r.x, r.y * 0.7 + 0.05, r.z)); // le reflet prend un peu plus de ciel bleu
        vec3 c = mix(uEauProfonde, uEau, 0.25 + 0.2 * b0);
        vec2 uvh = q / uTaille + 0.5;
        float th = (uvh.x > 0.0 && uvh.x < 1.0 && uvh.y > 0.0 && uvh.y < 1.0) ? texture2D(uH, uvh).r * 60.0 - 20.0 : -20.0;
        float hf = th - uNiveau;
        c = mix(c, uEau * 1.9 + vec3(0.02, 0.12, 0.1), smoothstep(-7.0, -0.3, hf) * 0.75);
        c = mix(c, ciel(rr) * 0.5, fres * 0.75);
        c += uSoleilC * pow(max(dot(r, uSoleil), 0.0), 700.0) * 14.0;
        float ecume = smoothstep(-1.8, -0.05, hf) * (0.45 + 0.55 * vnoise(q * 2.2 + uT * 0.6)) + smoothstep(-0.6, 0.0, hf) * 0.5;
        c = mix(c, vec3(0.92, 0.95, 1.0) * 0.55, clamp(ecume, 0.0, 1.0) * 0.8);
        float brume = 1.0 - exp(-length(uCam - vMonde) * 0.0022);
        c = mix(c, ciel(normalize(vec3(-v.x, mix(0.05, 0.004, brume), -v.z))), brume * 0.75);
        gl_FragColor = vec4(c, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
  scene.add(mer);
  let niveau = 0, niveauCible = 0;

  // ---------- la fumée et les braises du volcan ----------
  const puff = lueur("rgba(255,255,255,1)");
  const fumees = [];
  const sommet = hauteur(VOLCAN.x, VOLCAN.z) + 4;
  for (let k = 0; k < (petit ? 70 : 170); k++) {
    const t = alea();
    const lum = Math.max(0, 1 - t * 4);
    const col = C(0x2a2230).lerp(C(0x0e0a12), Math.min(1, t * 1.4)).add(new THREE.Color(0.7 * lum, 0.16 * lum, 0.03 * lum));
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: puff, color: col, transparent: true, opacity: 0.2 - t * 0.1, depthWrite: false }));
    s.userData = { t, ox: (alea() - 0.5) * (3 + t * 26), oz: (alea() - 0.5) * (3 + t * 14), v: 0.012 + alea() * 0.01, k2: 5 + t * 24 + alea() * 6 };
    scene.add(s);
    fumees.push(s);
  }
  const NBR = petit ? 220 : 480;
  const geoBraises = new THREE.BufferGeometry();
  const posBraises = new Float32Array(NBR * 3);
  const vieBraises = new Float32Array(NBR * 4);
  for (let k = 0; k < NBR; k++) { vieBraises[k * 4] = alea(); vieBraises[k * 4 + 1] = alea(); vieBraises[k * 4 + 2] = alea(); vieBraises[k * 4 + 3] = 0.5 + alea(); }
  geoBraises.setAttribute("position", new THREE.BufferAttribute(posBraises, 3));
  scene.add(new THREE.Points(geoBraises, new THREE.PointsMaterial({ color: new THREE.Color(6, 1.6, 0.3), size: 0.4, sizeAttenuation: true })));

  // ---------- un peu de vie : des mouettes, des navires à l'ancre, des torches, des lucioles, des îles au loin ----------
  const mouettes = [];
  {
    const matM = new THREE.MeshBasicMaterial({ color: C(0xffe2c8), side: THREE.DoubleSide });
    const geoAile = new THREE.BufferGeometry();
    geoAile.setAttribute("position", new THREE.BufferAttribute(new Float32Array([0, 0, -0.36, 0, 0, 0.36, 1.55, 0, 0.1]), 3));
    for (let k = 0; k < (petit ? 6 : 12); k++) {
      const g = new THREE.Group();
      const ad = new THREE.Mesh(geoAile, matM), ag = new THREE.Mesh(geoAile, matM);
      ag.scale.x = -1;
      g.add(ad, ag);
      scene.add(g);
      mouettes.push({ g, ad, ag, r: 24 + alea() * 46, h: 22 + alea() * 26, v: (0.1 + alea() * 0.14) * (alea() < 0.5 ? -1 : 1), ph: alea() * 9, cx: (alea() - 0.5) * 22, cz: (alea() - 0.5) * 22 });
    }
  }
  // les navires de ceux qui sont venus voir (à l'ancre, une lanterne à la poupe)
  const navires = [];
  {
    const matCoque = new THREE.MeshStandardMaterial({ color: C(0x4a3020), roughness: 0.85 });
    const matToile = new THREE.MeshStandardMaterial({ color: C(0xe9dcc0), roughness: 0.9, side: THREE.DoubleSide, emissive: C(0x3a2a1a), emissiveIntensity: 0.35 });
    const texLanterne = lueur("rgba(255,190,90,1)");
    const formeCoque = new THREE.Shape();
    formeCoque.moveTo(7, 0); formeCoque.quadraticCurveTo(4, 2.4, -3, 2.3); formeCoque.quadraticCurveTo(-7, 2, -7, 0);
    formeCoque.quadraticCurveTo(-7, -2, -3, -2.3); formeCoque.quadraticCurveTo(4, -2.4, 7, 0);
    const geoCoque = new THREE.ExtrudeGeometry(formeCoque, { depth: 2.6, bevelEnabled: true, bevelSize: 0.4, bevelThickness: 0.5, bevelSegments: 2 });
    const voile = (l, h) => {
      const geo = new THREE.PlaneGeometry(l, h, 6, 6);
      const pv = geo.attributes.position;
      for (let i = 0; i < pv.count; i++) pv.setZ(i, Math.cos((pv.getX(i) / l) * Math.PI) * 0.7 * (0.5 + (pv.getY(i) / h + 0.5) * 0.5));
      geo.computeVertexNormals();
      return new THREE.Mesh(geo, matToile);
    };
    const places = [[1.72, 0.5, 1], [3.1, 2.2, 0.85], [4.25, -0.6, 0.95], [5.4, 1.2, 0.8], [0.45, -1.9, 0.9]];
    for (const [a, rot, taille] of places.slice(0, petit ? 3 : 5)) {
      const g = new THREE.Group();
      const coque = new THREE.Mesh(geoCoque, matCoque);
      coque.rotation.x = Math.PI / 2;
      coque.position.y = 1.5;
      const mat1 = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.26, 12, 6), matCoque);
      mat1.position.set(0.6, 7.2, 0);
      const mat2 = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.2, 8.5, 6), matCoque);
      mat2.position.set(-3.6, 5.4, 0);
      const v1 = voile(5.4, 6.4); v1.position.set(0.6, 8.2, 0.3); v1.rotation.y = Math.PI / 2;
      const v2 = voile(3.8, 4.4); v2.position.set(-3.6, 6.2, 0.3); v2.rotation.y = Math.PI / 2;
      const lanterne = new THREE.Sprite(new THREE.SpriteMaterial({ map: texLanterne, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
      lanterne.position.set(-6.4, 3.6, 0);
      lanterne.scale.setScalar(3.4);
      g.add(coque, mat1, mat2, v1, v2, lanterne);
      g.scale.setScalar(taille);
      const d = R * 1.62 + alea() * 16;
      g.position.set(Math.cos(a) * d, 0, Math.sin(a) * d);
      g.rotation.y = rot;
      scene.add(g);
      navires.push({ g, lanterne, taille, rot, ph: alea() * 9 });
    }
  }
  // les torches plantées autour de l'île : une flamme, et sa lueur sur le sol (la marée les éteint)
  const torches = [];
  {
    const texFlamme = lueur("rgba(255,170,70,1)");
    const texSol = lueur("rgba(255,140,60,1)", 96);
    const geoPoteau = new THREE.CylinderGeometry(0.1, 0.14, 2.6, 5);
    const matPoteau = new THREE.MeshStandardMaterial({ color: C(0x3a2618), roughness: 0.9 });
    const geoSol = new THREE.CircleGeometry(1, 20);
    const haut = new THREE.Vector3(0, 0, 1), nrm = new THREE.Vector3();
    const NT = petit ? 7 : 14;
    for (let k = 0; k < NT; k++) {
      const a = (k / NT) * Math.PI * 2 + alea() * 0.3;
      // on avance depuis la mer jusqu'à une hauteur de plage ou de talus
      const vise = 1.8 + (k % 3) * 2.1;
      let x = 0, z = 0, h = -9, ok = false;
      for (let d = R * 1.25; d > 6; d -= 0.6) {
        x = Math.cos(a) * d; z = Math.sin(a) * d; h = hauteur(x, z);
        if (h >= vise) { ok = true; break; }
      }
      if (!ok || h > 13) continue;
      const poteau = new THREE.Mesh(geoPoteau, matPoteau);
      poteau.position.set(x, h + 1.2, z);
      const flamme = new THREE.Sprite(new THREE.SpriteMaterial({ map: texFlamme, color: C(0xffffff), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
      flamme.position.set(x, h + 2.9, z);
      const e = 0.4;
      nrm.set(hauteur(x - e, z) - hauteur(x + e, z), 2 * e, hauteur(x, z - e) - hauteur(x, z + e)).normalize();
      const lueurSol = new THREE.Mesh(geoSol, new THREE.MeshBasicMaterial({ map: texSol, transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
      lueurSol.quaternion.setFromUnitVectors(haut, nrm);
      lueurSol.position.set(x + nrm.x * 0.35, h + 0.35, z + nrm.z * 0.35);
      lueurSol.scale.setScalar(5.5);
      scene.add(poteau, flamme, lueurSol);
      torches.push({ poteau, flamme, lueurSol, y: h, ph: alea() * 9 });
    }
  }
  // les lucioles de la jungle
  const NL = petit ? 26 : 60;
  const baseLucioles = new Float32Array(NL * 4);
  const geoLucioles = new THREE.BufferGeometry();
  geoLucioles.setAttribute("position", new THREE.BufferAttribute(new Float32Array(NL * 3), 3));
  {
    let n = 0, essais = 0;
    while (n < NL && essais < 4000) {
      essais++;
      const x = (alea() - 0.5) * R * 1.8, z = (alea() - 0.5) * R * 1.8, h = hauteur(x, z);
      if (h < 2 || h > 12 || Math.hypot(x - VOLCAN.x, z - VOLCAN.z) < VOLCAN.r * 0.55) continue;
      baseLucioles.set([x, h, z, alea() * 9], n * 4);
      n++;
    }
  }
  const lucioles = new THREE.Points(geoLucioles, new THREE.PointsMaterial({ map: lueur("rgba(220,255,140,1)", 48), color: new THREE.Color(1.6, 2.1, 0.7), size: 0.9, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true }));
  lucioles.frustumCulled = false;
  lucioles.visible = !reduit;
  scene.add(lucioles);
  // des îles au loin, dans la brume
  {
    const matLoin = new THREE.MeshBasicMaterial({ color: C(0x4a3558), fog: false });
    for (const [a, d, r, h] of [[0.5, 760, 110, 30], [1.35, 900, 170, 42], [2.7, 820, 90, 52], [3.9, 860, 150, 28], [5.2, 780, 100, 38], [5.75, 940, 190, 46]]) {
      const geo = new THREE.ConeGeometry(r, h, 11, 3);
      const q = geo.attributes.position;
      for (let i = 0; i < q.count; i++) {
        const k = 0.72 + 0.56 * fbm(q.getX(i) * 0.02 + a * 7, q.getZ(i) * 0.02 + a * 3, 3);
        q.setXYZ(i, q.getX(i) * k, q.getY(i) * (0.8 + 0.4 * k), q.getZ(i) * k);
      }
      const m = new THREE.Mesh(geo, matLoin);
      m.position.set(Math.cos(a) * d, h / 2 - 4, Math.sin(a) * d);
      m.rotation.y = a * 3;
      scene.add(m);
    }
  }

  // ---------- les lumières ----------
  // (une lumière d'appoint suit la caméra : le premier plan n'est jamais dans le noir, quel que soit le côté de l'île)
  const appoint = new THREE.DirectionalLight(C(0xc6d4ff), 0.7);
  appoint.position.set(0, 0, 0);
  appoint.target.position.set(0, -0.25, -1);
  camera.add(appoint, appoint.target);
  scene.add(camera);
  const soleil = new THREE.DirectionalLight(C(0xffb070), 3.0);
  soleil.position.copy(SOLEIL).multiplyScalar(300).setY(120);
  scene.add(soleil);
  scene.add(new THREE.HemisphereLight(C(0x5a78c0), C(0x201814), 0.85));
  const lune = new THREE.DirectionalLight(C(0x8aa0ff), 0.5);
  lune.position.set(-120, 160, 120);
  scene.add(lune);
  scene.fog = new THREE.FogExp2(C(0xff9a4a).multiplyScalar(0.45).lerp(C(0x2a3f86), 0.5), 0.0026);

  // ---------- les pirates ----------
  const pirates = new Map(); // k → { groupe, affiche, tex, c, d, pos, ... }
  const matPiquet = new THREE.MeshStandardMaterial({ color: C(0x4a3020), roughness: 0.9 });
  const geoPiquet = new THREE.CylinderGeometry(0.16, 0.2, 3.2, 6);
  const geoAffiche = new THREE.PlaneGeometry(3.4, 4.76);
  const texCouronne = texture((() => {
    const c = toile(128, 96);
    const g = c.getContext("2d");
    g.fillStyle = "#ffd23f"; g.strokeStyle = "#8a5a00"; g.lineWidth = 6;
    g.beginPath(); g.moveTo(10, 86); g.lineTo(14, 26); g.lineTo(40, 56); g.lineTo(64, 12); g.lineTo(88, 56); g.lineTo(114, 26); g.lineTo(118, 86); g.closePath();
    g.fill(); g.stroke();
    for (const [x, y] of [[14, 26], [64, 12], [114, 26]]) { g.fillStyle = "#ff4f9a"; g.beginPath(); g.arc(x, y, 9, 0, Math.PI * 2); g.fill(); }
    return c;
  })());
  const texTombe = texture((() => {
    const c = toile(96, 96);
    const g = c.getContext("2d");
    g.fillStyle = "rgba(20,10,14,0.85)"; g.beginPath(); g.arc(48, 48, 44, 0, Math.PI * 2); g.fill();
    g.strokeStyle = "rgba(255,90,90,0.9)"; g.lineWidth = 5; g.stroke();
    g.fillStyle = "#f2e6d8"; g.beginPath(); g.arc(48, 42, 22, 0, Math.PI * 2); g.fill();
    g.fillRect(36, 56, 24, 14);
    g.fillStyle = "#140a0e"; g.beginPath(); g.arc(40, 42, 6, 0, Math.PI * 2); g.arc(56, 42, 6, 0, Math.PI * 2); g.fill();
    g.fillRect(42, 60, 3, 9); g.fillRect(51, 60, 3, 9);
    return c;
  })());
  const texHaloBleu = lueur("rgba(90,150,255,1)"), texHaloRouge = lueur("rgba(255,70,60,1)"), texHaloOr = lueur("rgba(255,200,70,1)");
  const sol = (x, z) => Math.max(hauteur(x, z), niveau + 0.3);
  const lisse = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  const adresse = (d) => (d.avatar ? photo(d.avatar) : d.portrait != null ? `/img/battle/portraits/${String(d.portrait).padStart(2, "0")}.png` : "");
  function creerPirate(d) {
    const c = toile(160, 224);
    const tex = texture(c);
    const groupe = new THREE.Group();
    const piquet = new THREE.Mesh(geoPiquet, matPiquet);
    piquet.position.y = 1.6;
    groupe.add(piquet);
    const tete = new THREE.Group(); // l'affiche (elle se tourne vers la caméra)
    tete.position.y = 3.6;
    const affiche = new THREE.Mesh(geoAffiche, new THREE.MeshStandardMaterial({ map: tex, roughness: 0.8, side: THREE.DoubleSide, emissive: C(0xffffff), emissiveMap: tex, emissiveIntensity: 0.22 }));
    affiche.position.y = 2.38;
    tete.add(affiche);
    const aura = new THREE.Sprite(new THREE.SpriteMaterial({ map: texHaloOr, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }));
    // derrière l'affiche : on ne voit que la lueur autour. (Assez loin derrière : la lueur fait toujours face à la caméra,
    // et tout près, quand l'affiche se penche ou que la caméra la frôle, elle la coupait d'un trait net.)
    aura.position.set(0, 2.38, -2.6);
    aura.scale.set(9.8, 12, 1);
    tete.add(aura);
    const couronne = new THREE.Sprite(new THREE.SpriteMaterial({ map: texCouronne, transparent: true, depthWrite: false }));
    couronne.position.y = 5.5;
    couronne.scale.set(2.4, 1.8, 1);
    couronne.visible = false;
    tete.add(couronne);
    // son fruit du démon : il flotte en haut à droite de l'affiche, dans une petite lueur de sa couleur
    const fruitLueur = new THREE.Sprite(new THREE.SpriteMaterial({ map: texEclat, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }));
    fruitLueur.position.set(2.15, 4.75, 0.08);
    fruitLueur.scale.set(3.6, 3.6, 1);
    tete.add(fruitLueur);
    const fruit = new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true, depthWrite: false }));
    fruit.position.set(2.15, 4.75, 0.12);
    fruit.scale.set(2.3, 2.3, 1);
    fruit.visible = false;
    tete.add(fruit);
    groupe.add(tete);
    const tombe = new THREE.Sprite(new THREE.SpriteMaterial({ map: texTombe, transparent: true, depthWrite: false }));
    tombe.scale.set(2.2, 2.2, 1);
    tombe.position.y = 1.2;
    tombe.visible = false;
    groupe.add(tombe);
    scene.add(groupe);
    // la figurine : à côté de l'affiche, au pied du pirate (elle suit l'affiche : elle se tourne, saute, s'écrase, tombe)
    const fig = new THREE.Group();
    groupe.add(fig);
    const p = {
      k: d.k, d, c, tex, groupe, tete, affiche, aura, couronne, tombe, fruit, fruitLueur, fruitId: "", image: null, photo: null, pos: { x: 0, z: 0 }, cible: { x: 0, z: 0 },
      piquet, fig, figure: null, figCode: "", figMats: [], hit: null, fruitY: 4.75,
      etat: "debout", anim: null, phase: Math.random() * 9, echelle: 1,
      // aTomber : il est éliminé, mais il reste debout jusqu'à ce que son événement soit joué ; fige : il ne bouge plus (tombé)
      // saut, elan, trajet : un petit saut, une charge vers quelqu'un, le bond quand il change de place ; arene : sa place de duel
      aTomber: null, fige: false, saut: null, elan: null, arene: null, trajet: 0, vite: 0,
    };
    const m = versMonde(d.x, d.y);
    p.pos = { ...m }; p.cible = { ...m };
    redessiner(p);
    chargerPhoto(p);
    poserFruit(p);
    demanderFigure(p);
    return p;
  }
  // ---------- les figurines : faites une par une, quand le navigateur est au calme ----------
  const fileFig = [];
  let figEnCours = false;
  const codeVoulu = (p) => (modFig ? (p.d.fig && modFig.decoder(p.d.fig) ? p.d.fig : modFig.coder(modFig.pirateAuHasard(`${p.d.nom || ""}#${p.d.portrait ?? ""}`))) : "");
  function demanderFigure(p) {
    if (arrete) return;
    if (!modFig) { chargerFigurines().then(() => { if (modFig && pirates.get(p.k) === p) demanderFigure(p); }); return; }
    if (codeVoulu(p) === p.figCode || fileFig.includes(p)) return;
    fileFig.push(p);
    figSuivante();
  }
  function figSuivante() {
    if (figEnCours || !fileFig.length || arrete) return;
    figEnCours = true;
    const repos = window.requestIdleCallback ? (f) => requestIdleCallback(f, { timeout: 600 }) : (f) => setTimeout(f, 30);
    repos(async () => {
      const p = fileFig.shift();
      try {
        if (p && pirates.get(p.k) === p) {
          const code = codeVoulu(p), choix = modFig.decoder(code);
          if (choix?.compagnon && !modCr) await chargerCompagnons();
          const f = modFig.creerFigurine(choix, { qualite: "ile", lueur: 0.16, creature: modCr ? (e) => modCr.creerCreature(e) : null });
          poserFigure(p, f, code);
        }
      } catch (e) { console.warn("[battle] figurine", e); }
      figEnCours = false;
      figSuivante();
    });
  }
  function poserFigure(p, f, code) {
    if (p.figure) { p.fig.remove(p.figure); p.figure.userData.liberer?.(); }
    p.figure = f;
    p.figCode = code;
    f.scale.setScalar(FIG_K);
    f.traverse((o) => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = false; } });
    p.fig.add(f);
    p.figMats = [];
    f.traverse((o) => { if (o.isMesh && o.material?.emissive) p.figMats.push(o.material); });
    // la zone où l'on clique (invisible) : toute la figurine
    const haut = (f.userData.haut || 2) * FIG_K;
    if (!p.hit) {
      p.hit = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ visible: false }));
      p.fig.add(p.hit);
    }
    p.hit.scale.set(3.4, haut, 2.4);
    p.hit.position.y = haut / 2;
    // l'affiche devient une petite pancarte au-dessus de la tête ; la lueur, la couronne et le fruit suivent
    p.piquet.visible = false;
    const yA = haut - 3.6 + 1.25; // (dans le repère de l'affiche, posée 3,6 plus haut)
    p.affiche.scale.setScalar(0.46);
    p.affiche.position.y = yA;
    p.aura.position.set(0, haut * 0.5 - 3.6, -2.6);
    p.aura.scale.set(haut * 1.45, haut * 1.75, 1);
    p.couronne.position.y = yA + 1.9;
    p.fruitY = yA + 0.55;
    p.fruit.position.set(1.35, p.fruitY, 0.12);
    p.fruitLueur.position.set(1.35, p.fruitY, 0.08);
  }
  // Les pirates vivent : ils marchent et courent là où ils vont, se font face en duel, frappent avec leur arme, encaissent,
  // lèvent le bras quand ça se passe bien, et tombent. L'affiche (la petite pancarte au-dessus) garde ses sauts et ses écrasements.
  const tourner = (de, vers, k) => de + Math.atan2(Math.sin(vers - de), Math.cos(vers - de)) * k;
  function geste(p, nom, options) {
    const u = p?.figure?.userData;
    if (u?.jouer && (!reduit || nom === "tombe")) u.jouer(nom, options);
  }
  function suivreFigures(t) {
    for (const p of pirates.values()) {
      if (!p.figure) continue;
      const u = p.figure.userData, debout = p.etat === "debout", dt = Math.max(0, Math.min(0.1, t - (p.figT ?? t)));
      p.figT = t;
      p.fig.visible = p.tete.visible || Boolean(p.anim);
      if (!p.fig.visible) { p.figPas = null; continue; }
      p.fig.scale.copy(p.tete.scale);
      p.fig.position.set(p.tete.position.x, 0, p.tete.position.z);
      // sa vitesse au sol, en mètres de pirate : il marche, puis il court
      const g = p.groupe.position, q = p.figPas || (p.figPas = { x: g.x, z: g.z, v: 0, cap: 0 }), dx = g.x - q.x, dz = g.z - q.z, d = Math.hypot(dx, dz);
      q.x = g.x; q.z = g.z;
      if (dt > 0) { const v = d / dt / (FIG_K * p.echelle); q.v += ((v > 60 ? 0 : v) - q.v) * Math.min(1, dt * 9); if (d > 1e-3) q.cap = Math.atan2(dx, dz); }
      const court = debout && !reduit && q.v > 0.3;
      u.allure(court ? Math.min(7.6, q.v * 1.7) : 0); // (en mètres par seconde)
      // où il regarde : devant lui ; en duel, l'autre (un peu de trois quarts) ; sinon la caméra
      const camera_ = Math.atan2(camera.position.x - g.x, camera.position.z - g.z), duel = combat && (combat.a === p ? combat.b : combat.b === p ? combat.a : null);
      if (debout || p.cap === undefined) {
        const cap = fete?.p === p ? camera_ : duel ? tourner(Math.atan2(duel.groupe.position.x - g.x, duel.groupe.position.z - g.z), camera_, 0.24) : p.direct ? p.regard : court && q.v > 0.5 ? q.cap : camera_ + 0.3;
        p.cap = p.cap === undefined ? cap : tourner(p.cap, cap, Math.min(1, dt * 9));
      }
      p.fig.rotation.set(0, p.cap, 0);
      // ses gestes : il charge, il échange un coup de duel, il a gagné quelque chose, c'est sa fête
      if (debout) {
        if (p.elan && p.elan !== p.elanVu && t >= p.elan.t0) { p.elanVu = p.elan; geste(p, "frappe", { vite: 1.15 }); }
        else if (duel && combat.phase === "choc" && t >= combat.t0 && p.chocVu !== combat) { p.chocVu = combat; if (!combat.film || p.k === combat.res?.gagnant) geste(p, "frappe"); }
        else if (p.saut !== null && p.saut !== p.sautVu && t >= p.saut) { p.sautVu = p.saut; if (!u.mouvements.occupe) geste(p, "bravo"); }
        else if (fete?.p === p && !u.mouvements.occupe) geste(p, "fete");
      }
      if (!reduit || p.figVue !== p.figure || u.mouvements.occupe) { p.figVue = p.figure; u.animer(t); }
    }
  }
  // le fruit du démon d'un pirate (son image arrive une fois pour toutes les affiches)
  const texFruits = new Map();
  function texFruit(id) {
    if (!texFruits.has(id)) {
      const t = new THREE.TextureLoader().load(id.startsWith("tech-") ? `/img/techniques/${id.slice(5)}.webp` : `/img/fruits/${id}.webp`, () => { for (const p of pirates.values()) if (p.fruitId === id) p.fruit.visible = true; });
      t.colorSpace = THREE.SRGBColorSpace;
      texFruits.set(id, t);
    }
    return texFruits.get(id);
  }
  // (sans fruit, c'est la relique de sa technique qui flotte là, plus petite : le fruit reste ce qu'on remarque)
  function poserFruit(p) {
    const relique = !FRUIT_COULEURS[p.d.fruit] && p.d.tech && FRUIT_COULEURS[`tech-${p.d.tech}`] ? `tech-${p.d.tech}` : "";
    const id = FRUIT_COULEURS[p.d.fruit] ? p.d.fruit : relique;
    if (id === p.fruitId) return;
    p.fruitId = id;
    p.fruitRelique = Boolean(relique);
    p.fruit.scale.setScalar(relique ? 1.75 : 2.3);
    p.fruitLueur.scale.setScalar(relique ? 2.5 : 3.6);
    if (!id) { p.fruit.visible = false; p.fruitLueur.material.opacity = 0; return; }
    const t = texFruit(id);
    p.fruit.material.map = t;
    p.fruit.material.needsUpdate = true;
    p.fruit.visible = Boolean(t.image);
    p.fruitLueur.material.color.copy(couleurFruit(id));
  }
  // la photo du pirate (rechargée si ce numéro devient quelqu'un d'autre : une autre battle, la rediff)
  function chargerPhoto(p) {
    const u = adresse(p.d);
    if (u === p.photo) return;
    p.photo = u;
    p.image = null;
    chargerImage(u).then((img) => { if (p.photo === u) { p.image = img; redessiner(p); } }).catch(() => {});
  }
  function redessiner(p) {
    dessinerAffichette(p.c, { nom: p.d.nom, prime: p.d.prime, image: p.image, top: p.d.top && p.d.vivant, mort: !p.d.vivant && !p.aTomber, vies: p.d.vivant ? p.d.vies : 0 });
    p.tex.needsUpdate = true;
  }

  // ---------- ce qui s'envole (les gains, « +1 VIE ») et les étiquettes ----------
  const flottants = [];
  function flotter(texte, monde, classe = "") {
    if (!couche) return;
    const e = document.createElement("div");
    e.className = `br3-flotte ${classe}`;
    e.textContent = texte;
    couche.append(e);
    flottants.push({ e, monde: monde.clone(), t0: horloge });
  }
  const etiquettes = new Map(); // k → div (le nom des pirates qu'on montre)
  function etiquette(k, texte, classe) {
    if (!couche) return null;
    let e = etiquettes.get(k);
    if (!e) { e = document.createElement("div"); couche.append(e); etiquettes.set(k, e); }
    e.className = `br3-nom ${classe || ""}`;
    if (e.textContent !== texte) e.textContent = texte;
    return e;
  }
  // les éclats (le sabre, la mer, la poussière, les feux d'artifice)
  const eclats = [];
  const texEclat = lueur("rgba(255,255,255,1)", 64);
  function gerbe(pos, couleur, n = 26, force = 9, gravite = 18, vie = 1, taille = 1) {
    if (reduit) n = Math.min(n, 8);
    for (let k = 0; k < n; k++) {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: texEclat, color: couleur, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
      s.position.copy(pos);
      const a = Math.random() * Math.PI * 2, b = Math.random() * 0.9 + 0.2;
      s.userData = { v: new THREE.Vector3(Math.cos(a) * Math.cos(b), Math.sin(b) * 1.4, Math.sin(a) * Math.cos(b)).multiplyScalar(force * (0.4 + Math.random() * 0.8)), vie: 0, max: (0.7 + Math.random() * 0.6) * vie, g: gravite, s: (0.5 + Math.random() * 0.7) * taille };
      s.scale.setScalar(s.userData.s);
      scene.add(s);
      eclats.push(s);
    }
  }
  // les effets : des choses qui ne vivent qu'un moment (maj(u) de 0 à 1, puis fin())
  const effets = [];
  function effet(duree, maj, fin = null) { effets.push({ t0: horloge, duree, maj, fin }); }
  // quelque chose qui arrive un peu plus tard (à l'horloge de l'île : la pause et la vitesse comptent)
  function plusTard(delai, f) { effets.push({ t0: horloge + delai, duree: 1e-4, maj: () => {}, fin: f }); }
  // une lumière d'attaque : elle monte (attaque), tient (tenue), puis s'éteint en duree ; force ~1 à 3 ; portee en mètres ;
  // suivre() → position : elle accompagne quelque chose (le dragon). Elle prend la plus faible des trois.
  function lumiere(pos, couleur, force = 2, portee = 40, duree = 0.8, o = {}) {
    if (reduit && !o.suivre) return;
    // (sa place : la moins forte ; une lumière qui monte ou qui tient compte à pleine force, et celle qui suit
    // quelque chose — le dragon — ne cède sa place qu'à une autre qui suit)
    const poids = (x) => (!x.actif ? -1 : (x.suivre ? 100 : 0) + x.force * (horloge - x.t0 < x.attaque + x.tenue ? 1 : x.valeur));
    let s = lumieresAttaque[0];
    for (const x of lumieresAttaque) if (poids(x) < poids(s)) s = x;
    if (s.suivre && !o.suivre) return;
    s.actif = true;
    s.pos.copy(pos);
    s.coul.copy(couleur);
    s.force = force; s.portee = portee; s.t0 = horloge; s.duree = Math.max(0.05, duree); s.attaque = o.attaque ?? 0.04; s.tenue = o.tenue ?? 0; s.suivre = o.suivre || null; s.valeur = 0;
  }
  function majLumieres() {
    for (let i = 0; i < LUM_N; i++) {
      const s = lumieresAttaque[i];
      if (s.actif) {
        const t = horloge - s.t0;
        s.valeur = t < s.attaque ? t / s.attaque : t < s.attaque + s.tenue ? 1 : Math.exp(-((t - s.attaque - s.tenue) * 4.2) / s.duree);
        if (t > s.attaque + s.tenue + s.duree * 1.3) { s.actif = false; s.valeur = 0; }
        if (s.suivre) s.pos.copy(s.suivre());
      }
      const v = s.actif ? s.valeur * s.force : 0;
      if (v > 0) uLum.uLumPos.value[i].copy(s.pos); else uLum.uLumPos.value[i].set(0, -999, 0);
      if (s.l) {
        s.l.intensity = v * 90;
        s.l.distance = s.portee;
        s.l.color.copy(s.coul);
        s.l.position.copy(uLum.uLumPos.value[i]);
      }
      uLum.uLumCoul.value[i].set(s.coul.r, s.coul.g, s.coul.b).multiplyScalar(v * 1.1);
      uLum.uLumPortee.value[i] = s.portee;
    }
  }
  // un événement dont la chute arrive un peu après (la charge d'un duel, un pouvoir de fruit) : tant qu'il n'a pas frappé,
  // ceux qui doivent tomber attendent (sinon ils tomberaient avant le coup)
  let enVol = 0;
  function tenir(duree) { enVol++; plusTard(duree, () => { enVol = Math.max(0, enVol - 1); }); }
  // un petit recul : p est repoussé de d (en mètres) loin de « depuis », puis revient à sa place
  function repousse(p, depuis, d = 4) {
    if (!p || !depuis || p.etat !== "debout") return;
    const dx = p.pos.x - depuis.pos.x, dz = p.pos.z - depuis.pos.z, l = Math.hypot(dx, dz) || 1;
    p.elan = { x: p.pos.x + (dx / l) * d / 0.6, z: p.pos.z + (dz / l) * d / 0.6, t0: horloge };
  }
  const geoAnneau = new THREE.RingGeometry(0.8, 1, 48);
  const hautZ = new THREE.Vector3(0, 0, 1), nrmSol = new THREE.Vector3();
  const geoArene = new THREE.CylinderGeometry(1, 1, 1, 56, 1, true).translate(0, 0.5, 0);
  const texArene = texture((() => {
    const c = toile(8, 64);
    const g = c.getContext("2d");
    const d = g.createLinearGradient(0, 0, 0, 64);
    d.addColorStop(0, "rgba(255,255,255,0)"); d.addColorStop(0.55, "rgba(255,255,255,0.22)"); d.addColorStop(1, "rgba(255,255,255,1)");
    g.fillStyle = d; g.fillRect(0, 0, 8, 64);
    return c;
  })());
  // (une chose plate posée sur le sol suit sa pente)
  function coucherAuSol(m, x, z) {
    const e = 0.5;
    nrmSol.set(sol(x - e, z) - sol(x + e, z), 2 * e, sol(x, z - e) - sol(x, z + e)).normalize();
    m.quaternion.setFromUnitVectors(hautZ, nrmSol);
  }
  // une onde qui s'élargit sur le sol (le choc d'un duel, quelqu'un qui tient bon, la marée)
  function anneau(x, z, couleur, rayon, duree = 0.8, y = null) {
    const m = new THREE.Mesh(geoAnneau, new THREE.MeshBasicMaterial({ color: couleur, transparent: true, opacity: 1, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false }));
    if (y === null) { coucherAuSol(m, x, z); m.position.set(x, sol(x, z) + 0.7, z); } else { m.rotation.x = -Math.PI / 2; m.position.set(x, y, z); }
    scene.add(m);
    effet(duree, (u) => { m.scale.setScalar(rayon * (0.12 + 0.88 * (1 - (1 - u) ** 3))); m.material.opacity = 1 - u; }, () => { scene.remove(m); m.material.dispose(); });
  }
  // un signal là où il se passe quelque chose (on le voit même de loin) : une onde au sol et un trait de lumière
  const geoTrait = new THREE.CylinderGeometry(0.5, 0.5, 1, 10, 1, true).translate(0, 0.5, 0);
  function signal(x, z, couleur) {
    anneau(x, z, couleur, 7, 0.9);
    if (reduit) return;
    const m = new THREE.Mesh(geoTrait, new THREE.MeshBasicMaterial({ map: texArene, color: couleur, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false }));
    m.position.set(x, sol(x, z), z);
    scene.add(m);
    effet(1.1, (u) => { m.scale.set(1 + u * 1.5, 38 * Math.min(1, u * 5), 1 + u * 1.5); m.material.opacity = 0.75 * Math.min(1, u * 8) * (1 - u); }, () => { scene.remove(m); m.material.dispose(); });
  }
  const BLANC = new THREE.Color(1, 0.96, 0.84), OR = new THREE.Color(1, 0.8, 0.28), BLEU = new THREE.Color(0.5, 0.75, 1), ROUGE = new THREE.Color(1, 0.3, 0.22), TERRE = new THREE.Color(0.85, 0.7, 0.5);
  // la couleur de chaque fruit du démon (celle de sa salle et de sa vidéo)
  const FRUIT_COULEURS = Object.fromEntries(Object.entries({
    feu: [1, 0.36, 0.06], foudre: [0.35, 0.7, 1], explosion: [1, 0.3, 0.05], caoutchouc: [1, 0.3, 0.16], tenebres: [0.62, 0.3, 1],
    seisme: [0.4, 0.85, 1], glace: [0.55, 0.85, 1], magma: [1, 0.33, 0.05], lumiere: [1, 0.85, 0.35],
    // lots 2 à 5 (leurs films d'attaque arrivent plus tard : en attendant, leur coup est une gerbe à leur couleur)
    operation: [0.36, 0.78, 1], sable: [0.91, 0.7, 0.35], resurrection: [0.55, 1, 0.69], fil: [1, 0.44, 0.71], eclosion: [0.72, 0.49, 1], decoupage: [1, 0.36, 0.3],
    phenix: [0.3, 0.82, 1], mochi: [1, 0.72, 0.84], fumee: [1, 0.62, 0.52], ombre: [0.58, 0.36, 1], imitation: [0.72, 0.86, 1], poids: [0.86, 0.8, 0.66],
    dragon: [0.25, 0.95, 0.85], amour: [1, 0.45, 0.68], fantome: [0.82, 0.72, 1], leopard: [1, 0.74, 0.25], bulles: [0.6, 0.9, 1], glissant: [1, 0.66, 0.78],
    chant: [1, 0.7, 0.8], repulsion: [0.62, 0.84, 1], magnetisme: [0.72, 0.55, 1], girafe: [1, 0.8, 0.42], cire: [1, 0.86, 0.6], glouton: [0.6, 0.95, 0.5],
    // lots 6 à 8
    loup: [0.7, 0.88, 1], jouet: [1, 0.62, 0.25], serpent: [0.47, 1, 0.47], lame: [0.8, 0.88, 1], axolotl: [1, 0.66, 0.8], pinceau: [1, 0.82, 0.4],
    or: [1, 0.8, 0.3], vampire: [1, 0.22, 0.38], humain: [1, 0.82, 0.48], papier: [1, 0.94, 0.78], couture: [0.85, 0.75, 1], bison: [1, 0.76, 0.53],
    assemblage: [1, 0.66, 0.3], nue: [0.66, 0.4, 1], ame: [0.45, 0.75, 1], clone: [0.45, 1, 0.8], vision: [1, 0.8, 0.42],
    // les TECHNIQUES (lib/techniques.js du bot) : la technique « sabres » est rangée ici sous « tech-sabres », avec sa couleur
    // (la même que sur la roulette), ses trois attaques plus bas, et les mêmes films simples que les fruits
    "tech-observation": [0.75, 0.89, 1], "tech-armement": [1, 0.27, 0.22], "tech-rokushiki": [0.6, 0.66, 1], "tech-sabres": [0.87, 0.91, 0.96], "tech-jambe": [1, 0.48, 0.14],
    "tech-karate": [0.25, 0.82, 1], "tech-cyborg": [1, 0.64, 0.34], "tech-rumble": [1, 0.79, 0.29], "tech-electro": [0.35, 0.63, 1], "tech-tir": [0.55, 1, 0.48],
    "tech-clima": [0.5, 0.91, 0.82], "tech-okama": [1, 0.56, 0.78], "tech-rois": [1, 0.24, 0.33],
  }).map(([k, [r, g, b]]) => [k, new THREE.Color(r, g, b)]));
  // un point au-dessus de l'affiche d'un pirate (marge : de combien au-dessus de son bord), ou devant son milieu
  const auDessus = (p, marge = 1.5) => new THREE.Vector3(p.groupe.position.x, p.groupe.position.y + 8.4 * p.echelle + marge, p.groupe.position.z);
  // (avec sa figurine : la hauteur de son visage, pas celle de l'ancienne affiche ; les films d'attaque cadrent là)
  const auMilieu = (p) => new THREE.Vector3(p.groupe.position.x, p.groupe.position.y + (p.figure ? 4.6 : 6) * p.echelle, p.groupe.position.z);

  // ---------- les événements du round : chacun son animation ----------
  // le tonneau de rhum : il descend du ciel en parachute, à côté du pirate
  const matTonneau = new THREE.MeshStandardMaterial({ color: C(0x8a5a2c), roughness: 0.8 });
  const matCercle = new THREE.MeshStandardMaterial({ color: C(0x2a2018), roughness: 0.6 });
  const matParachute = new THREE.MeshStandardMaterial({ color: C(0xf2e6d0), roughness: 0.9, side: THREE.DoubleSide, emissive: C(0x403020), emissiveIntensity: 0.5 });
  const geoTonneau = new THREE.CylinderGeometry(0.62, 0.62, 1.3, 10);
  const geoCercle = new THREE.TorusGeometry(0.64, 0.06, 5, 12).rotateX(Math.PI / 2);
  const geoParachute = new THREE.SphereGeometry(2.1, 12, 5, 0, Math.PI * 2, 0, Math.PI * 0.5);
  const geoSuspentes = new THREE.BufferGeometry().setFromPoints([[1.5, 1.5], [-1.5, 1.5], [1.5, -1.5], [-1.5, -1.5]].flatMap(([x, z]) => [new THREE.Vector3(x, 2.7, z), new THREE.Vector3(0, 0.65, 0)]));
  const matSuspentes = new THREE.LineBasicMaterial({ color: C(0xd8c8a8) });
  function evtRhum(p) {
    const g = new THREE.Group();
    const c1 = new THREE.Mesh(geoCercle, matCercle), c2 = new THREE.Mesh(geoCercle, matCercle);
    c1.position.y = 0.38; c2.position.y = -0.38;
    const para = new THREE.Mesh(geoParachute, matParachute);
    para.position.y = 2.6;
    const fils = new THREE.LineSegments(geoSuspentes, matSuspentes);
    g.add(new THREE.Mesh(geoTonneau, matTonneau), c1, c2, para, fils);
    scene.add(g);
    const ph = Math.random() * 6;
    let pose = false;
    effet(2.3, (u) => {
      const bx = p.groupe.position.x + 3.2, bz = p.groupe.position.z + 1.1;
      const ys = sol(bx, bz) + 1.25;
      const k = Math.min(1, u / 0.8), e = 1 - (1 - k) ** 2;
      g.position.set(bx + Math.sin(u * 8 + ph) * 1.5 * (1 - k), ys + 32 * (1 - e), bz);
      g.rotation.z = Math.sin(u * 8 + ph) * 0.25 * (1 - k);
      para.scale.set(1, 0.75 * (k < 1 ? 1 : Math.max(0.04, 1 - (u - 0.8) * 10)), 1); // la toile retombe
      fils.visible = k < 1;
      g.scale.setScalar(1.9 * (u > 0.9 ? Math.max(0.001, 1 - (u - 0.9) / 0.1) : 1));
      if (k >= 1 && !pose) {
        pose = true;
        gerbe(new THREE.Vector3(bx, ys, bz), new THREE.Color(1, 0.75, 0.35), 18, 6, 14);
        if (p.etat === "debout") { flotter("🍺 +1 VIE", auDessus(p, 2), "vert"); p.saut = horloge; }
        son("rhum");
      }
    }, () => scene.remove(g));
  }
  // le coffre : il sort du sol, s'ouvre, l'or jaillit
  const matCoffre = new THREE.MeshStandardMaterial({ color: C(0x6a4022), roughness: 0.8 });
  const matOr = new THREE.MeshStandardMaterial({ color: C(0xffc83d), roughness: 0.35, metalness: 0.3, emissive: C(0x6a4a00), emissiveIntensity: 0.7 });
  const geoCaisse = new THREE.BoxGeometry(1.7, 0.95, 1.15), geoFerrure = new THREE.BoxGeometry(0.22, 1.0, 1.2);
  const geoCouvercle = new THREE.BoxGeometry(1.7, 0.36, 1.15), geoFerrure2 = new THREE.BoxGeometry(0.22, 0.4, 1.2);
  function evtCoffre(p, tag) {
    const g = new THREE.Group();
    const caisse = new THREE.Mesh(geoCaisse, matCoffre), ferrure = new THREE.Mesh(geoFerrure, matOr);
    caisse.position.y = ferrure.position.y = 0.48;
    const charniere = new THREE.Group();
    charniere.position.set(0, 0.95, -0.575);
    const couvercle = new THREE.Mesh(geoCouvercle, matCoffre), ferrure2 = new THREE.Mesh(geoFerrure2, matOr);
    couvercle.position.set(0, 0.18, 0.575); ferrure2.position.set(0, 0.18, 0.575);
    charniere.add(couvercle, ferrure2);
    const eclat = new THREE.Sprite(new THREE.SpriteMaterial({ map: texHaloOr, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }));
    eclat.position.y = 1.5;
    g.add(caisse, ferrure, charniere, eclat);
    g.scale.setScalar(0.001);
    scene.add(g);
    let ouvert = false;
    effet(2.6, (u) => {
      const bx = p.groupe.position.x - 3.4, bz = p.groupe.position.z + 1.2;
      const ys = sol(bx, bz);
      g.position.set(bx, ys, bz);
      g.rotation.y = Math.atan2(camera.position.x - bx, camera.position.z - bz);
      const k = Math.min(1, u / 0.14) + Math.sin(Math.min(1, u / 0.3) * Math.PI) * 0.25;
      g.scale.setScalar(Math.max(0.001, 2.4 * k * (u > 0.88 ? Math.max(0, 1 - (u - 0.88) / 0.12) : 1)));
      const o = lisse(0.22, 0.4, u);
      charniere.rotation.x = -o * 1.9;
      eclat.material.opacity = o * (1 - lisse(0.75, 0.95, u)) * 0.95;
      eclat.scale.setScalar(2 + o * 5 + Math.sin(horloge * 9) * 0.4);
      if (o > 0.5 && !ouvert) {
        ouvert = true;
        gerbe(new THREE.Vector3(bx, ys + 1.5, bz), OR, 26, 8, 16);
        if (tag && p.etat === "debout") { flotter(`💰 ${tag}`, auDessus(p, 2), "or"); p.saut = horloge; }
        son("coffre");
      }
    }, () => { scene.remove(g); eclat.material.dispose(); });
  }
  // l'alliance : un lien de lumière entre les deux pirates, quelques secondes
  const geoLien = new THREE.CylinderGeometry(0.24, 0.24, 1, 6).rotateX(Math.PI / 2).translate(0, 0, 0.5);
  function evtAlliance(pa, pb) {
    const m = new THREE.Mesh(geoLien, new THREE.MeshBasicMaterial({ color: new THREE.Color(0.5, 1.6, 2.4), transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
    scene.add(m);
    const A = new THREE.Vector3(), B = new THREE.Vector3();
    let dit = false;
    effet(6.5, (u) => {
      A.copy(auMilieu(pa));
      B.copy(auMilieu(pb));
      m.position.copy(A);
      m.lookAt(B);
      const gros = 1 + Math.sin(horloge * 6) * 0.3;
      m.scale.set(gros, gros, Math.max(0.01, A.distanceTo(B)));
      const ensemble = pa.etat === "debout" && pb.etat === "debout";
      m.material.opacity = ensemble ? Math.min(1, u * 10) * (1 - lisse(0.82, 1, u)) * (0.55 + 0.3 * Math.sin(horloge * 5)) : 0;
      if (!dit) { dit = true; flotter("🤝 ALLIANCE", A.clone().lerp(B, 0.5).setY(Math.max(A.y, B.y) + 4), "bleu"); son("alliance"); }
    }, () => { scene.remove(m); m.material.dispose(); });
  }
  // la créature : trois tentacules sortent autour du pirate (il esquive, ou elles l'emportent)
  const geoTentacule = (() => {
    const g = new THREE.CylinderGeometry(0.1, 0.55, 8, 7, 8).translate(0, 4, 0);
    const q = g.attributes.position;
    for (let i = 0; i < q.count; i++) { const y = q.getY(i); q.setX(i, q.getX(i) + Math.sin(y * 0.55) * 0.75 * (y / 8)); }
    g.computeVertexNormals();
    return g;
  })();
  const matTentacule = new THREE.MeshStandardMaterial({ color: C(0x6a3a8a), roughness: 0.45, emissive: C(0x2a0f3a), emissiveIntensity: 0.9 });
  function evtBete(p, tag) {
    const meurt = Boolean(p.aTomber);
    const g = new THREE.Group();
    const bras = [0, 2.1, 4.2].map((a) => {
      const m = new THREE.Mesh(geoTentacule, matTentacule);
      m.position.set(Math.cos(a) * 3, 0, Math.sin(a) * 3);
      m.rotation.y = Math.PI - a; // elle se courbe vers le pirate
      m.scale.set(1.5, 0.001, 1.5);
      g.add(m);
      return m;
    });
    const bx = p.groupe.position.x, bz = p.groupe.position.z, ys = sol(bx, bz);
    g.position.set(bx, ys - 0.4, bz);
    scene.add(g);
    gerbe(new THREE.Vector3(bx, ys + 0.5, bz), new THREE.Color(0.6, 0.45, 0.9), 22, 7, 14);
    son("bete");
    let fait = false;
    effet(meurt ? 2.2 : 1.8, (u) => {
      const sort = lisse(0, 0.28, u) * (1 - lisse(0.6, 0.98, u));
      bras.forEach((m, k) => {
        m.scale.set(1.5, Math.max(0.001, 1.5 * sort * (0.9 + 0.15 * Math.sin(horloge * 5 + k * 2))), 1.5);
        m.rotation.z = Math.sin(horloge * 6 + k * 2.1) * 0.22 + (meurt ? lisse(0.3, 0.5, u) * 0.35 : 0);
      });
      if (u > 0.42 && !fait) {
        fait = true;
        if (meurt) tomber(p, "bete");
        else if (p.etat === "debout") { p.saut = horloge; flotter(tag || "ESQUIVE", auDessus(p, 2), "bleu"); }
      }
    }, () => scene.remove(g));
  }
  // le piège : le sol s'ouvre sous le pirate
  const geoTrou = new THREE.CircleGeometry(1, 22);
  function evtPiege(p) {
    const bx = p.groupe.position.x, bz = p.groupe.position.z;
    const m = new THREE.Mesh(geoTrou, new THREE.MeshBasicMaterial({ color: C(0x050304), transparent: true, opacity: 0, depthWrite: false, fog: false }));
    coucherAuSol(m, bx, bz);
    m.position.set(bx, sol(bx, bz) + 0.25, bz);
    m.scale.setScalar(3.2);
    scene.add(m);
    son("piege");
    let fait = false;
    effet(2, (u) => {
      m.material.opacity = lisse(0, 0.12, u) * (1 - lisse(0.7, 1, u)) * 0.92;
      if (u > 0.1 && !fait) { fait = true; if (p.aTomber) tomber(p, "piege"); }
    }, () => { scene.remove(m); m.material.dispose(); });
  }
  function evtMaree(p) {
    anneau(p.groupe.position.x, p.groupe.position.z, BLEU, 9, 1, niveau + 0.6);
    if (p.aTomber) tomber(p, "maree");
  }
  function evtAbsurde(p) {
    const ou = auDessus(p, 26);
    if (p.aTomber) tomber(p, "absurde");
    effet(1.5, () => {}, () => { flotter("✨", ou, "or"); gerbe(ou, BLANC, 10, 4, 2); });
  }
  // un duel (ou une trahison) qui n'est pas celui du round : le gagnant charge, les étincelles, le perdant tombe ou tient bon
  function evtDuel(pa, pb, tag, trahison = false, fruit = null) {
    pa.elan = { x: pb.groupe.position.x, z: pb.groupe.position.z, t0: horloge };
    tenir(0.35);
    let fait = false;
    effet(0.6, (u) => {
      if (u < 0.42 || fait) return;
      fait = true;
      gerbe(auMilieu(pb), trahison ? ROUGE : BLANC, 26, 10);
      if (FRUIT_COULEURS[fruit]) coupDeFruit(fruit, auMilieu(pb), pb.groupe.position.x, pb.groupe.position.z);
      else son("epee");
      if (pb.aTomber) {
        tomber(pb, trahison ? "trahison" : "duel");
        if (tag) flotter(/฿/.test(tag) ? tag : `🗡️ ${tag}`, auDessus(pa, 2), /฿/.test(tag) ? "or" : "rouge");
        if (pa.etat === "debout") pa.saut = horloge + 0.15;
      } else if (pb.etat === "debout") {
        flotter(tag || "TIENT BON", auDessus(pb, 2), "bleu");
        anneau(pb.groupe.position.x, pb.groupe.position.z, BLEU, 5, 0.6);
      }
    });
  }
  function evtEsquive(p) {
    gerbe(new THREE.Vector3(p.groupe.position.x, p.groupe.position.y + 1, p.groupe.position.z), TERRE, 10, 4, 8);
    p.saut = horloge;
    flotter("💨", auDessus(p, 1.5), "bleu");
  }
  // ---------- les pouvoirs des fruits du démon ----------
  // un ruban de lumière tourné vers la caméra le long de points (pour la foudre, l'air qui se brise)
  const vue3 = new THREE.Vector3(), cote3 = new THREE.Vector3(), tan3 = new THREE.Vector3();
  function ruban(points, largeur, couleur, opacite = 1) {
    const n = points.length;
    const pos = new Float32Array(n * 6), idx = [];
    for (let i = 0; i < n; i++) {
      const a = points[Math.max(0, i - 1)], b = points[Math.min(n - 1, i + 1)];
      tan3.subVectors(b, a).normalize();
      vue3.subVectors(camera.position, points[i]).normalize();
      cote3.crossVectors(tan3, vue3).normalize().multiplyScalar(largeur * (i === n - 1 ? 0.3 : 1) / 2);
      pos.set([points[i].x - cote3.x, points[i].y - cote3.y, points[i].z - cote3.z, points[i].x + cote3.x, points[i].y + cote3.y, points[i].z + cote3.z], i * 6);
      if (i < n - 1) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    g.setIndex(idx);
    const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: couleur, transparent: true, opacity: opacite, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false }));
    m.frustumCulled = false;
    scene.add(m);
    return m;
  }
  const jeter = (m) => { scene.remove(m); m.geometry?.dispose?.(); m.material.dispose(); };
  // un éclair en zigzag de a à b (déplacement du milieu, de plus en plus fin), et quelques branches
  function zigzag(a, b, ecart, niveaux = 6) {
    let pts = [a.clone(), b.clone()];
    let e = ecart;
    for (let n = 0; n < niveaux; n++) {
      const nv = [pts[0]];
      for (let i = 0; i < pts.length - 1; i++) {
        const m = pts[i].clone().lerp(pts[i + 1], 0.5);
        m.x += (Math.random() - 0.5) * e; m.y += (Math.random() - 0.5) * e * 0.35; m.z += (Math.random() - 0.5) * e;
        nv.push(m, pts[i + 1]);
      }
      pts = nv;
      e *= 0.55;
    }
    return pts;
  }
  // une lueur ronde qui grossit et s'éteint (un éclat, la boule de feu, un flash)
  function flash(pos, couleur, depart, fin, duree, opacite = 1, additif = true, montee = 0) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: texEclat, color: couleur, transparent: true, depthWrite: false, blending: additif ? THREE.AdditiveBlending : THREE.NormalBlending, fog: false }));
    s.position.copy(pos);
    scene.add(s);
    effet(duree, (u) => { s.scale.setScalar(depart + (fin - depart) * (1 - (1 - u) ** 2)); s.material.opacity = opacite * (1 - u) ** 1.3; s.position.y = pos.y + montee * u; }, () => jeter(s));
    // (un grand éclair de lumière éclaire aussi l'île autour)
    if (additif && fin >= 14) lumiere(pos, couleur, Math.min(2, fin / 15) * opacite, Math.min(70, fin * 1.7), duree * 1.5);
    return s;
  }
  const texFumee = lueur("rgba(40,34,32,0.9)", 64);
  function fumee(pos, n = 6, taille = 5) {
    if (reduit) n = 2;
    for (let k = 0; k < n; k++) {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: texFumee, transparent: true, opacity: 0, depthWrite: false, fog: true }));
      const o = new THREE.Vector3((Math.random() - 0.5) * 3, Math.random() * 2, (Math.random() - 0.5) * 3);
      s.position.copy(pos).add(o);
      scene.add(s);
      const t = 1.6 + Math.random() * 1.2, d = Math.random() * 0.25;
      effet(t + d, (u) => {
        const v = Math.max(0, (u * (t + d) - d) / t);
        s.scale.setScalar(taille * (0.4 + v * 1.4));
        s.position.y = pos.y + o.y + v * 6;
        s.material.opacity = 0.75 * Math.min(1, v * 6) * (1 - v);
      }, () => jeter(s));
    }
  }
  const couleurFruit = (id) => FRUIT_COULEURS[id] || BLANC;
  // le coup d'un duel gagné grâce à un fruit : à l'endroit du choc
  function coupDeFruit(id, M, x, z) {
    const c = couleurFruit(id);
    son(`fr-${id}`);
    if (id === "feu") {
      gerbe(M, c, 52, 12, -6, 1.4, 2.5); // (elles montent : des flammes)
      gerbe(M, new THREE.Color(1, 0.85, 0.3), 24, 9, -4, 1.1, 1.6);
      flash(M, c, 5, 22, 0.7, 0.95, true, 4);
      anneau(x, z, c, 15, 0.8);
    } else if (id === "magma") {
      gerbe(M, c, 48, 15, 28, 1.5, 2.7); // (lourdes : de la lave)
      gerbe(M, new THREE.Color(1, 0.7, 0.2), 20, 10, 22, 1.1, 1.6);
      flash(M, c, 5, 20, 0.8, 0.9, true, 2);
      fumee(M, 6, 8);
      anneau(x, z, c, 14, 1);
    } else if (id === "seisme") {
      for (let k = 0; k < 3; k++) plusTard(k * 0.12, () => anneau(x, z, BLANC.clone().lerp(c, 0.4), 14 + k * 9, 0.9));
      verre(M, c);
      flash(M, BLANC, 6, 22, 0.35, 0.9);
      if (!reduit) tremblement = Math.max(tremblement, 1.1);
    } else if (id === "foudre") {
      const haut = M.clone().add(new THREE.Vector3((Math.random() - 0.5) * 4, 18, (Math.random() - 0.5) * 4));
      eclair(haut, M, c, 0.8);
      gerbe(M, c, 34, 12, 16, 0.8);
    } else if (id === "explosion") {
      bouleDeFeu(M, 0.7);
    } else if (id === "tenebres") {
      flash(M, c, 3, 12, 0.6, 0.8);
      gerbe(M, c, 30, 9, 6, 1.1);
      const noir = flash(M, new THREE.Color(0, 0, 0), 4, 8, 0.6, 0.85, false);
      noir.renderOrder = 2;
    } else if (id === "lumiere") {
      flash(M, BLANC, 6, 26, 0.4, 1);
      gerbe(M, c, 36, 14, 4, 1, 1.2);
    } else if (id === "glace") {
      gerbe(M, c, 34, 10, 20, 1.2, 1.4);
      flash(M, c, 4, 14, 0.5, 0.8);
      anneau(x, z, c, 12, 1);
    } else if (id === "caoutchouc") {
      anneau(x, z, c, 10, 0.6);
      gerbe(M, c, 20, 8, 12, 0.8);
    } else {
      // (un fruit qui n'a pas encore son effet à lui : une gerbe, un éclat et un anneau à sa couleur)
      gerbe(M, c, 36, 11, 8, 1.1, 1.6);
      flash(M, c, 4, 16, 0.5, 0.85);
      anneau(x, z, c, 12, 0.8);
    }
  }
  // la foudre : un zigzag du ciel, ses branches, le ciel qui s'éclaire
  function eclair(haut, bas, couleur, duree = 0.55) {
    const pts = zigzag(haut, bas, haut.distanceTo(bas) * 0.28);
    const coeur = ruban(pts, 0.42, new THREE.Color(1, 1, 1), 1);
    const halo = ruban(pts, 2.6, couleur, 0.45);
    const branches = [];
    if (!reduit) for (let k = 0; k < 3; k++) {
      const i = 6 + Math.floor(Math.random() * (pts.length * 0.6));
      const a = pts[i], b = a.clone().add(new THREE.Vector3((Math.random() - 0.5) * 12, -6 - Math.random() * 8, (Math.random() - 0.5) * 12));
      branches.push(ruban(zigzag(a, b, 4, 4), 0.22, couleur.clone().lerp(BLANC, 0.5), 0.8));
    }
    uCiel.uEclair.value = Math.max(uCiel.uEclair.value, 1.6);
    const tout = [coeur, halo, ...branches];
    // (il clignote : allumé, presque éteint, rallumé, puis il s'efface)
    effet(duree, (u) => {
      const f = u < 0.12 ? 1 : u < 0.2 ? 0.15 : u < 0.34 ? 1 : 1 - (u - 0.34) / 0.66;
      coeur.material.opacity = f; halo.material.opacity = 0.45 * f;
      for (const b of branches) b.material.opacity = 0.8 * f * (u < 0.5 ? 1 : 0);
    }, () => tout.forEach(jeter));
  }
  // l'explosion : la boule de feu, son cœur blanc, la fumée, les éclats
  function bouleDeFeu(M, force = 1) {
    flash(M, BLANC, 3, 14 * force, 0.3, 1);
    flash(M, new THREE.Color(1, 0.62, 0.18), 4, 26 * force, 0.85, 1, true, 4);
    flash(M, new THREE.Color(1, 0.28, 0.05), 6, 34 * force, 1.2, 0.85, true, 7);
    plusTard(0.12, () => flash(M, new THREE.Color(1, 0.45, 0.1), 8, 30 * force, 0.9, 0.6, true, 9));
    gerbe(M, new THREE.Color(1, 0.55, 0.15), Math.round(64 * force), 21 * force, 14, 1.3, 2.1);
    gerbe(M, new THREE.Color(1, 0.9, 0.5), 22, 12 * force, 10, 0.9, 1.4);
    fumee(M.clone().add(new THREE.Vector3(0, 3, 0)), 8, 10 * force);
    anneau(M.x, M.z, new THREE.Color(1, 0.6, 0.25), 26 * force, 0.9);
    if (!reduit) tremblement = Math.max(tremblement, 0.9 * force);
  }
  // l'air qui se brise comme une vitre : des fêlures blanches qui partent du choc, face à la caméra
  function verre(M, couleur) {
    if (reduit) return;
    const traits = [];
    vue3.subVectors(camera.position, M).normalize();
    const droite = new THREE.Vector3().crossVectors(vue3, new THREE.Vector3(0, 1, 0)).normalize();
    const hautV = new THREE.Vector3().crossVectors(droite, vue3).normalize();
    for (let k = 0; k < 9; k++) {
      const a = (k / 9) * Math.PI * 2 + Math.random() * 0.3, l = 7 + Math.random() * 6;
      const b = M.clone().addScaledVector(droite, Math.cos(a) * l).addScaledVector(hautV, Math.sin(a) * l);
      traits.push(ruban(zigzag(M, b, 2.2, 3), 0.16, BLANC.clone().lerp(couleur, 0.3), 0.9));
    }
    effet(0.7, (u) => { for (const t of traits) t.material.opacity = 0.9 * (u < 0.15 ? u / 0.15 : 1 - (u - 0.15) / 0.85); }, () => traits.forEach(jeter));
  }
  // JUGEMENT : la foudre tombe du ciel sur un pirate (lancée par celui qui a le Goro Goro)
  function evtFoudre(pa, pb, tag) {
    const c = couleurFruit("foudre");
    if (pa && pa.etat === "debout") { gerbe(auDessus(pa, 0), c, 14, 5, -2, 0.6); flash(auMilieu(pa), c, 3, 9, 0.4, 0.7); }
    effet(0.3, () => {}, () => {
      const bas = auMilieu(pb), haut = bas.clone().add(new THREE.Vector3((Math.random() - 0.5) * 10, 55, (Math.random() - 0.5) * 10));
      eclair(haut, bas, c, 0.6);
      flash(bas, new THREE.Color(0.8, 0.9, 1), 6, 24, 0.45, 1);
      gerbe(bas, c, 46, 15, 16, 0.9);
      anneau(pb.groupe.position.x, pb.groupe.position.z, c, 14, 0.8);
      fumee(new THREE.Vector3(pb.groupe.position.x, sol(pb.pos.x, pb.pos.z) + 1, pb.groupe.position.z), 4, 4);
      son("fr-foudre");
      if (!reduit) tremblement = Math.max(tremblement, 0.7);
      if (pb.aTomber) tomber(pb, "duel");
      else if (pb.etat === "debout") flotter("TIENT BON", auDessus(pb, 2), "bleu");
      if (tag) flotter(/฿/.test(tag) ? tag : `⚡ ${tag}`, auDessus(pa || pb, 2.5), /฿/.test(tag) ? "or" : "bleu");
    });
  }
  // BOUM : celui qui perd explose ; son vainqueur prend le souffle
  function evtExplosion(pa, pb) {
    const M = pa ? auMilieu(pa) : auMilieu(pb);
    bouleDeFeu(M, 1);
    son("fr-explosion");
    flotter("💥 BOUM", M.clone().add(new THREE.Vector3(0, 4, 0)), "rouge");
    if (pb) {
      repousse(pb, pa, 4); // (le souffle le repousse)
      effet(0.35, () => {}, () => {
        if (pb.aTomber) tomber(pb, "duel");
        else if (pb.etat === "debout") { flotter("TIENT BON", auDessus(pb, 2), "bleu"); anneau(pb.groupe.position.x, pb.groupe.position.z, BLEU, 6, 0.7); }
      });
    }
  }
  // REBOND : le coup qui devait l'éliminer rebondit sur l'affiche en caoutchouc (elle s'étire, puis claque)
  function evtRebond(pa, pb) {
    const c = couleurFruit("caoutchouc");
    if (pa && pa.etat === "debout") pa.elan = { x: pb.pos.x, z: pb.pos.z, t0: horloge };
    son("fr-caoutchouc");
    effet(1.1, (u) => {
      if (pb.etat !== "debout") return;
      // (un ressort amorti : tout en hauteur, tout écrasé, puis il se calme)
      const k = Math.exp(-u * 4.2) * Math.sin(u * 22);
      pb.tete.scale.set(1 - k * 0.4, 1 + k * 0.8, 1);
    }, () => pb.tete.scale.set(1, 1, 1));
    effet(0.25, () => {}, () => {
      anneau(pb.groupe.position.x, pb.groupe.position.z, c, 9, 0.6);
      gerbe(auMilieu(pb), c, 18, 9, 14, 0.7);
      if (pa && pa.etat === "debout") { repousse(pa, pb, 5); pa.saut = horloge; }
      flotter("🎈 REBOND", auDessus(pb, 2), "rose");
    });
  }
  // TROU NOIR : entre les deux, un trou noir aspire la lumière (et le fruit d'en face s'éteint)
  const texAnneauNoir = texture((() => {
    const c = toile(128, 128), g = c.getContext("2d");
    const d = g.createRadialGradient(64, 64, 20, 64, 64, 62);
    d.addColorStop(0, "rgba(0,0,0,0)"); d.addColorStop(0.42, "rgba(150,80,255,0.0)"); d.addColorStop(0.55, "rgba(190,120,255,1)"); d.addColorStop(0.68, "rgba(120,50,230,0.5)"); d.addColorStop(1, "rgba(60,0,140,0)");
    g.fillStyle = d; g.fillRect(0, 0, 128, 128);
    return c;
  })());
  const texRond = lueur("rgba(0,0,0,1)", 64);
  function evtTrouNoir(pa, pb) {
    const c = couleurFruit("tenebres");
    const A = pa ? auMilieu(pa) : null, B = auMilieu(pb);
    const M = A ? A.clone().lerp(B, 0.5) : B.clone().add(new THREE.Vector3(0, 2, 0));
    son("fr-tenebres");
    const coeur = new THREE.Sprite(new THREE.SpriteMaterial({ map: texRond, color: 0x000000, transparent: true, opacity: 0, depthWrite: false, fog: false }));
    const bord = new THREE.Sprite(new THREE.SpriteMaterial({ map: texAnneauNoir, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
    coeur.position.copy(M); bord.position.copy(M);
    coeur.renderOrder = 3; bord.renderOrder = 4;
    scene.add(coeur, bord);
    // des grains de lumière tournent et tombent dedans
    const grains = [];
    for (let k = 0; k < (reduit ? 10 : 46); k++) {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: texEclat, color: Math.random() < 0.3 ? BLANC : c, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
      s.userData = { a: Math.random() * Math.PI * 2, r: 7 + Math.random() * 7, h: (Math.random() - 0.5) * 8, d: Math.random() * 0.45, s: 0.4 + Math.random() * 0.7 };
      scene.add(s);
      grains.push(s);
    }
    // le fruit de celui d'en face s'éteint (sa lueur file vers le trou)
    if (pb.fruitId) { const f0 = pb.fruit.position.clone(); pb.fruit.getWorldPosition(f0); gerbe(f0, couleurFruit(pb.fruitId), 12, 3, 0, 0.6); }
    effet(1.8, (u) => {
      const g = u < 0.25 ? u / 0.25 : u < 0.8 ? 1 : 1 - (u - 0.8) / 0.2;
      const r = 3.2 + 3.4 * g * (1 + 0.06 * Math.sin(u * 40));
      coeur.scale.setScalar(r * 1.25); coeur.material.opacity = 0.95 * g;
      bord.scale.setScalar(r * 2.3); bord.material.opacity = g; bord.material.rotation = u * 8;
      for (const s of grains) {
        const q = s.userData, v = Math.max(0, Math.min(1, (u - q.d) / 0.9));
        const rr = q.r * (1 - v) ** 1.4, a = q.a + v * 7;
        s.position.set(M.x + Math.cos(a) * rr, M.y + q.h * (1 - v), M.z + Math.sin(a) * rr);
        s.scale.setScalar(q.s * (1 - v * 0.6));
        s.material.opacity = v > 0 && v < 1 ? Math.min(1, v * 5) * (1 - v) : 0;
      }
    }, () => {
      jeter(coeur); jeter(bord); grains.forEach(jeter);
      flash(M, c, 3, 16, 0.4, 0.9);
      anneau(M.x, M.z, c, 10, 0.6);
    });
    flotter("🕳️ TROU NOIR", M.clone().add(new THREE.Vector3(0, 6, 0)), "violet");
  }
  // ESQUIVE (lumière) : le pirate devient un trait de lumière, disparaît et revient à côté
  function evtLumiere(pb) {
    const c = couleurFruit("lumiere");
    const x = pb.groupe.position.x, z = pb.groupe.position.z;
    son("fr-lumiere");
    const colonne = new THREE.Mesh(geoTrait, new THREE.MeshBasicMaterial({ map: texArene, color: new THREE.Color(2, 1.8, 1), transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false }));
    colonne.position.set(x, sol(x, z) - 1, z);
    scene.add(colonne);
    flash(auMilieu(pb), BLANC, 5, 20, 0.5, 1);
    gerbe(auMilieu(pb), c, 40, 12, -2, 1, 1.1);
    effet(0.9, (u) => {
      colonne.scale.set(1.2 + u * 1.5, 60, 1.2 + u * 1.5);
      colonne.material.opacity = 0.9 * Math.min(1, u * 10) * (1 - u);
      pb.groupe.visible = !(u > 0.08 && u < 0.32); // (il n'est plus là… puis il revient)
    }, () => { jeter(colonne); pb.groupe.visible = true; pb.saut = horloge; });
    flotter("✨ ESQUIVE", auDessus(pb, 2), "or");
  }
  // ÈRE GLACIAIRE : la mer gèle autour de l'île (la marée ne l'emporte pas)
  const geoDisque = new THREE.CircleGeometry(1, 64);
  function evtGlace(pa) {
    const c = couleurFruit("glace");
    son("fr-glace");
    const glace = new THREE.Mesh(geoDisque, new THREE.MeshBasicMaterial({ color: new THREE.Color(0.75, 0.92, 1), transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
    glace.rotation.x = -Math.PI / 2;
    glace.position.set(0, niveau + 0.35, 0);
    scene.add(glace);
    effet(3, (u) => {
      glace.scale.setScalar(R * (1.05 + 1.1 * (1 - (1 - Math.min(1, u * 2.5)) ** 3)));
      glace.material.opacity = 0.28 * Math.min(1, u * 4) * (1 - lisse(0.6, 1, u));
    }, () => jeter(glace));
    anneau(0, 0, c, R * 2.2, 2.2, niveau + 0.5);
    if (pa) {
      gerbe(auMilieu(pa), c, 40, 11, 14, 1.2, 1.3);
      flash(auMilieu(pa), BLANC, 4, 16, 0.5, 0.8);
      flotter("❄️ ÈRE GLACIAIRE", auDessus(pa, 2), "bleu");
    }
  }
  // ---------- LES ATTAQUES DES FRUITS DU DÉMON : chacune son petit film ----------
  // Trois attaques par fruit, chacune avec son cri (son nom claque à l'écran) et sa mise en scène : 0 la base (un duel
  // gagné), 1 la spéciale (le pouvoir qui se déclenche), 2 l'ultime (le grand duel du round, à partir du niveau Maître).
  // Pendant une attaque, la caméra quitte le tour de l'île pour ses plans à elle (gros plan, contre-plongée, travelling,
  // coup de zoom, plan penché), le temps ralentit au moment du coup, des traits de vitesse et des bandes de cinéma
  // s'affichent ; puis elle rend la main en douceur. En « mouvements réduits » : ni caméra ni ralenti, seulement le coup.
  const ATTAQUES = {
    feu: ["POING ARDENT", "MUR DE FLAMMES", "DRAGON DE FEU"],
    foudre: ["DÉCHARGE", "JUGEMENT", "COLÈRE DU CIEL"],
    explosion: ["DÉTONATION", "BOUM", "BOMBARDEMENT"],
    caoutchouc: ["CATAPULTE", "REBOND", "PLUIE DE POINGS"],
    tenebres: ["ABÎME", "TROU NOIR", "NUIT ÉTERNELLE"],
    seisme: ["FISSURE", "ONDE DE CHOC", "CATACLYSME"],
    glace: ["SOUFFLE GLACÉ", "ÈRE GLACIAIRE", "ZÉRO ABSOLU"],
    magma: ["POING DE MAGMA", "COULÉE DE LAVE", "ÉRUPTION"],
    lumiere: ["VITESSE DE LA LUMIÈRE", "MIRAGE", "SUPERNOVA"],
    // lots 2 à 5 (le grand livre)
    operation: ["SCALPEL", "ÉCHANGE", "GRANDE OPÉRATION"],
    sable: ["FAUCILLE DE SABLE", "DÉSERT", "TEMPÊTE DE SABLE"],
    resurrection: ["ARCHET GLACÉ", "RETOUR DES MORTS", "REQUIEM"],
    fil: ["FIL TRANCHANT", "MARIONNETTE", "TOILE INFINIE"],
    eclosion: ["ÉCLOSION", "ÉTREINTE", "JARDIN GÉANT"],
    decoupage: ["POING VOLANT", "ÉCLATEMENT", "GRAND SPECTACLE"],
    phenix: ["SERRES BLEUES", "RENAISSANCE", "AILES DU PHÉNIX"],
    mochi: ["BOULE DE MOCHI", "PIÈGE COLLANT", "DÉLUGE DE MOCHI"],
    fumee: ["SERPENT DE FUMÉE", "PRISON DE FUMÉE", "TEMPÊTE BLANCHE"],
    ombre: ["OMBRE VIVANTE", "VOL D'OMBRE", "ARMÉE DES OMBRES"],
    imitation: ["DOUBLE", "FAUX ALLIÉ", "MIROIR PARFAIT"],
    poids: ["10 000 KILOS", "PLUME", "100 000 KILOS"],
    dragon: ["FOUET DU DRAGON", "SOUFFLE AZUR", "OURAGAN CÉLESTE"],
    amour: ["FLÈCHE D'AMOUR", "CŒUR DE PIERRE", "CHARME ABSOLU"],
    fantome: ["FANTÔME EXPLOSIF", "FANTÔME NÉGATIF", "PARADE DES FANTÔMES"],
    leopard: ["COUP DE GRIFFE", "BOND DU LÉOPARD", "ASSAUT FÉROCE"],
    bulles: ["BULLE DE SAVON", "LAVAGE", "VAGUE DE MOUSSE"],
    glissant: ["GLISSADE", "TOUT GLISSE", "PATINOIRE"],
    chant: ["NOTE TRANCHANTE", "BERCEUSE", "LE GRAND FINAL"],
    repulsion: ["POUSSÉE", "VOYAGE", "BOMBE D'AIR"],
    magnetisme: ["BRAS DE FERRAILLE", "ATTRACTION", "TEMPÊTE DE MÉTAL"],
    girafe: ["COUP DE TÊTE", "VIGIE", "MARTEAU DU CIEL"],
    cire: ["JET DE CIRE", "ARMURE DE CIRE", "STATUE DE CIRE"],
    glouton: ["GROSSE BOUCHÉE", "GLOUTON", "BOUCHE-CANON"],
    // lots 6 à 8
    loup: ["CROCS DE GIVRE", "GARDIEN DES NEIGES", "HURLEMENT POLAIRE"],
    jouet: ["TOUCHE", "JOUET", "CONTRAT ÉTERNEL"],
    serpent: ["VENIN", "TÊTE DE RECHANGE", "HUIT TÊTES"],
    lame: ["BRAS-LAME", "CORPS D'ACIER", "TOURBILLON D'ACIER"],
    axolotl: ["LANGUE COLLANTE", "RÉGÉNÉRATION", "BRUME TOXIQUE"],
    pinceau: ["TRAIT D'ENCRE", "DESSIN VIVANT", "CHEF-D'ŒUVRE"],
    or: ["LINGOT", "RANÇON", "EMPIRE D'OR"],
    vampire: ["MORSURE NOCTURNE", "VOL DE VIE", "LUNE DE SANG"],
    humain: ["INSTINCT", "LANGAGE DES BÊTES", "APPEL DE LA MEUTE"],
    papier: ["LAME DE PAPIER", "RÉÉCRITURE", "MILLE PAGES"],
    couture: ["POINT D'AIGUILLE", "COUTURE", "PATCHWORK"],
    bison: ["COUP DE CORNES", "CHARGE", "RUÉE SAUVAGE"],
    assemblage: ["PISTON", "ASSEMBLAGE", "FORTERESSE VIVANTE"],
    nue: ["GRIFFE DE NUIT", "ENVOL", "NUÉE NOIRE"],
    ame: ["ÉTINCELLE D'ÂME", "UNION", "FUSION TOTALE"],
    clone: ["COMBINAISON", "CLONAGE", "GRANDE MARCHE"],
    vision: ["PROJECTION", "IMAGE VIVANTE", "FANTASMAGORIE"],
    // les techniques (la base, la spéciale au niveau 3, l'ultime à l'Éveil)
    "tech-observation": ["PRESSENTIMENT", "VISION DU FUTUR", "ŒIL DU DESTIN"],
    "tech-armement": ["POING NOIR", "ONDE INTÉRIEURE", "IMPACT NOIR"],
    "tech-rois": ["REGARD DU ROI", "VOLONTÉ DU ROI", "CIEL FENDU"],
    "tech-rokushiki": ["SHIGAN", "RANKYAKU", "ROKUOGAN"],
    "tech-sabres": ["TAILLADE", "LAME DU VENT", "TRANCHE-MONTAGNE"],
    "tech-jambe": ["CONCASSÉ", "JAMBE DU DIABLE", "GRAND FLAMBÉ"],
    "tech-karate": ["GOUTTES-BALLES", "PAUME DE REQUIN", "LANCE DES MERS"],
    "tech-cyborg": ["POING-FUSÉE", "COUP DE VENT", "RAYON RADICAL"],
    "tech-rumble": ["FORME CORNES", "FORME BOUCLIER", "FORME MONSTRE"],
    "tech-electro": ["GRIFFE ÉLECTRO", "PARALYSIE", "PLEINE LUNE"],
    "tech-tir": ["TIR DE FRONDE", "GRAINE-PIÈGE", "TIR IMPOSSIBLE"],
    "tech-clima": ["BOULE ORAGEUSE", "NUAGE NOIR", "LANCE DU TONNERRE"],
    "tech-okama": ["POINTE DU CYGNE", "ARABESQUE", "CLIN D'ŒIL FATAL"],
  };
  // combien de temps une attaque occupe l'écran (horloge de l'île) : de quoi espacer les événements du round
  // (le nom d'une attaque s'écrit dans les polices du site : on les fait venir tout de suite)
  try { document.fonts?.load?.('110px "Dela Gothic One"', "ABCÉÎÈÀ"); document.fonts?.load?.('700 36px "M PLUS Rounded 1c"', "Aé★·"); } catch {}

  // ---------- le cinéma : la caméra des attaques ----------
  let cine = null; // { plans: [{ d, cam(u), vise(u), fov(u), roulis(u), tempo(u), lignes(u), voile(u), nuit(u), secousse(u) }], t0, duree }
  let poidsCine = 0, tempo = 1, nuitCine = 0, lignesOp = 0, voileOp = 0, bandes = 0, bandesAff = 0;
  let cineFov = 34, cineRoulis = 0, cineSecousse = 0;
  const cineCam = new THREE.Vector3(0, 60, 100), cineVise = new THREE.Vector3(), orbite = new THREE.Vector3(), regard = new THREE.Vector3();
  const voileCouleur = new THREE.Color(1, 1, 1);
  // l'écran, devant la caméra : un voile (l'éclair blanc), les traits de vitesse, les bandes de cinéma, le nom de l'attaque
  const geoEcran = new THREE.PlaneGeometry(1, 1);
  const matEcran = (o) => new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthTest: false, depthWrite: false, toneMapped: false, fog: false, ...o });
  const voileEcran = new THREE.Mesh(geoEcran, matEcran({ color: 0xffffff }));
  const texLignes = texture((() => {
    const c = toile(1024, 1024), g = c.getContext("2d");
    g.translate(512, 512);
    for (let k = 0; k < 170; k++) {
      const a = Math.random() * Math.PI * 2, l0 = 300 + Math.random() * 170, ep = 1.5 + Math.random() * 8;
      g.rotate(a);
      g.beginPath(); g.moveTo(l0, 0); g.lineTo(760, -ep); g.lineTo(760, ep); g.closePath();
      g.fillStyle = `rgba(255,255,255,${0.3 + Math.random() * 0.7})`; g.fill();
      g.rotate(-a);
    }
    return c;
  })());
  texLignes.center.set(0.5, 0.5);
  const traitsVitesse = new THREE.Mesh(geoEcran, matEcran({ map: texLignes, blending: THREE.AdditiveBlending }));
  const matBande = matEcran({ color: 0x000000, opacity: 1 });
  const bandeHaut = new THREE.Mesh(geoEcran, matBande), bandeBas = new THREE.Mesh(geoEcran, matBande);
  const cvCarton = toile(1024, 300), texCarton = texture(cvCarton);
  const carton = new THREE.Mesh(geoEcran, matEcran({ map: texCarton }));
  voileEcran.renderOrder = 990; traitsVitesse.renderOrder = 991; bandeHaut.renderOrder = bandeBas.renderOrder = 992; carton.renderOrder = 995;
  // le négatif d'une « impact frame » quand il n'y a pas la lueur (téléphone) : un seul calque qui inverse les couleurs
  const negatif = new THREE.Mesh(geoEcran, new THREE.MeshBasicMaterial({ color: 0xffffff, depthTest: false, depthWrite: false, toneMapped: false, fog: false, transparent: true,
    blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneMinusDstColorFactor, blendDst: THREE.ZeroFactor }));
  negatif.renderOrder = 989;
  // (couche 1 : les calques de l'écran se dessinent après la lueur et les impact frames, nets)
  for (const m of [negatif, voileEcran, traitsVitesse, bandeHaut, bandeBas, carton]) { m.position.z = -1; m.visible = false; m.frustumCulled = false; m.layers.set(1); camera.add(m); }
  camera.layers.enable(1);
  let cartonVie = null; // { t0, duree }
  // le nom de l'attaque : une bande noire penchée, le nom en grand (dégradé de la couleur du fruit), qui frappe au-dessus
  function dessinerCarton(nom, couleur, qui, rang) {
    const g = cvCarton.getContext("2d"), W = 1024, H = 300;
    g.clearRect(0, 0, W, H);
    const hexa = `#${couleur.getHexString()}`, clair = `#${couleur.clone().lerp(new THREE.Color(1, 1, 1), 0.6).getHexString()}`;
    g.save(); g.translate(W / 2, H / 2 + 16); g.transform(1, 0, -0.22, 1, 0, 0);
    g.fillStyle = "rgba(14,5,12,0.86)"; g.fillRect(-475, -80, 950, 160);
    g.fillStyle = hexa; g.fillRect(-475, -80, 950, 8); g.fillRect(-475, 72, 950, 8);
    g.restore();
    const police = (x) => `${x}px "Dela Gothic One", "Arial Black", sans-serif`;
    let t = 116;
    g.font = police(t);
    while (g.measureText(nom).width > 870 && t > 40) { t -= 4; g.font = police(t); }
    g.save(); g.translate(W / 2, H / 2 + 22); g.transform(1, 0, -0.16, 1, 0, 0);
    g.textAlign = "center"; g.textBaseline = "middle"; g.lineJoin = "round";
    g.lineWidth = 17; g.strokeStyle = "#12050d"; g.strokeText(nom, 0, 0);
    const d = g.createLinearGradient(0, -t / 2, 0, t / 2);
    d.addColorStop(0, "#ffffff"); d.addColorStop(0.5, clair); d.addColorStop(1, hexa);
    g.fillStyle = d; g.fillText(nom, 0, 0);
    g.restore();
    const haut = [qui, rang === 2 ? "★ ULTIME" : rang === 1 ? "SPÉCIALE" : ""].filter(Boolean).join("   ·   ");
    if (haut) {
      g.font = `700 36px "M PLUS Rounded 1c", "Arial", sans-serif`; g.textAlign = "left"; g.textBaseline = "middle"; g.lineJoin = "round";
      g.lineWidth = 8; g.strokeStyle = "#12050d"; g.strokeText(haut, 130, 46);
      g.fillStyle = rang === 2 ? "#ffd23a" : "#ffffff"; g.fillText(haut, 130, 46);
    }
    texCarton.needsUpdate = true;
  }
  // un film : ses plans à la suite (horloge de l'île : le ralenti ralentit aussi la caméra)
  function cinema(plans, opts = {}) {
    if (reduit || !plans?.length) return;
    let t = 0;
    for (const p of plans) { p.debut = t; t += p.d; }
    cine = { plans, t0: horloge, duree: t };
    bandes = opts.bandes ?? 0;
    surCinema(true);
  }
  function animerCinema(dtVrai) {
    if (cine) {
      const tc = horloge - cine.t0;
      if (tc >= cine.duree) {
        cine = null; tempo = 1; nuitCine = 0; lignesOp = 0; voileOp = 0; bandes = 0; cineSecousse = 0;
        surCinema(false);
      } else {
        let p = cine.plans[cine.plans.length - 1];
        for (const q of cine.plans) if (tc < q.debut + q.d) { p = q; break; }
        const u = Math.max(0, Math.min(1, (tc - p.debut) / p.d));
        cineCam.copy(p.cam(u));
        cineVise.copy(p.vise(u));
        cineFov = p.fov ? p.fov(u) : 34;
        cineRoulis = p.roulis ? p.roulis(u) : 0;
        tempo = p.tempo ? Math.max(0.06, p.tempo(u)) : 1;
        cineSecousse = p.secousse ? p.secousse(u) : 0;
        lignesOp = p.lignes ? p.lignes(u) : 0;
        nuitCine = p.nuit ? p.nuit(u) : 0;
        // en portrait (téléphone), on recule un peu pour que les deux restent dans le cadre
        // (les affiches sont grandes : au début de chaque plan, on recule assez pour voir ~11 m de haut autour de la cible,
        // 14 m pour le plan du coup au ralenti ; le coup de zoom du plan reste un coup de zoom ; en portrait, on recule aussi)
        if (p.k === undefined) {
          const f0 = THREE.MathUtils.degToRad(p.fov ? p.fov(0) : 34), vu = 2 * p.cam(0).distanceTo(p.vise(0)) * Math.tan(f0 / 2);
          p.k = Math.max(1, Math.min(2.4, (p.tempo ? 14 : 11) / Math.max(0.5, vu)));
        }
        const rec = p.k * (l / h < 1.2 ? Math.min(1.6, 1.2 / Math.max(0.5, l / h)) : 1);
        if (rec > 1) cineCam.sub(cineVise).multiplyScalar(rec).add(cineVise);
        const v = p.voile ? p.voile(u) : null;
        voileOp = v ? v[1] : 0;
        if (v) voileCouleur.copy(v[0]);
      }
    }
    poidsCine += ((cine ? 1 : 0) - poidsCine) * Math.min(1, dtVrai * (cine ? 7 : 2.4));
  }
  // la caméra : celle du tour de l'île, ou celle du film (on passe de l'une à l'autre en douceur)
  function placerCamera(dtVrai) {
    if (poidsCine > 0.002 && !reduit) {
      const w = poidsCine * poidsCine * (3 - 2 * poidsCine);
      orbite.copy(camera.position);
      camera.position.lerpVectors(orbite, cineCam, w);
      camera.position.y = Math.max(camera.position.y, hauteur(camera.position.x, camera.position.z) + 2.2, niveau + 1.6);
      if (cineSecousse > 0) { camera.position.x += (Math.random() - 0.5) * cineSecousse; camera.position.y += (Math.random() - 0.5) * cineSecousse; camera.position.z += (Math.random() - 0.5) * cineSecousse; }
      regard.lerpVectors(visee, cineVise, w);
      const fov = 34 + (cineFov - 34) * w;
      if (Math.abs(camera.fov - fov) > 0.01) { camera.fov = fov; camera.updateProjectionMatrix(); }
      camera.lookAt(regard);
      if (cineRoulis) camera.rotateZ(cineRoulis * w);
    } else {
      if (camera.fov !== 34) { camera.fov = 34; camera.updateProjectionMatrix(); }
      camera.lookAt(visee);
    }
    // l'écran (il suit l'angle de la caméra)
    const hh = 2 * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2), ww = hh * camera.aspect;
    voileEcran.visible = voileOp > 0.004;
    voileEcran.scale.set(ww * 1.04, hh * 1.04, 1);
    voileEcran.material.color.copy(voileCouleur);
    voileEcran.material.opacity = Math.min(1, voileOp);
    traitsVitesse.visible = lignesOp > 0.004;
    const tl = Math.max(ww, hh) * 1.3;
    traitsVitesse.scale.set(tl, tl, 1);
    traitsVitesse.material.opacity = Math.min(1, lignesOp);
    texLignes.rotation = Math.random() * Math.PI * 2;
    bandesAff += (bandes - bandesAff) * Math.min(1, dtVrai * 6);
    const bh = hh * 0.115 * bandesAff;
    bandeHaut.visible = bandeBas.visible = bh > 0.002;
    bandeHaut.scale.set(ww * 1.05, bh, 1); bandeHaut.position.set(0, hh / 2 - bh / 2, -1);
    bandeBas.scale.set(ww * 1.05, bh, 1); bandeBas.position.set(0, -hh / 2 + bh / 2, -1);
    if (cartonVie) {
      const u = (horloge - cartonVie.t0) / cartonVie.duree;
      if (u >= 1) { cartonVie = null; carton.visible = false; }
      else if (u >= 0) {
        const entree = Math.min(1, u / 0.07), sortie = u > 0.84 ? (u - 0.84) / 0.16 : 0;
        const k = 1 + (1 - (1 - (1 - entree) ** 3)) * 0.7;
        const tr = !reduit && u < 0.22 ? (Math.random() - 0.5) * 0.02 * ww : 0;
        const cw = Math.min(ww * 0.64, hh * 1.9) * k;
        carton.visible = true;
        carton.material.opacity = entree * (1 - sortie);
        carton.scale.set(cw, cw * 300 / 1024, 1);
        carton.position.set(sortie * ww * 0.7 + tr, -hh * 0.31 + tr * 0.5, -1);
      }
    }
    // (au-delà de 1 : la nuit noire des ténèbres ; ce qui brille de soi-même reste allumé)
    rendu.toneMappingExposure = Math.max(0.1, 1 - 0.72 * Math.min(1.25, nuitCine));
    camera.updateMatrixWorld(); // (les noms et ce qui s'envole se placent avec la caméra de cette image-ci)
  }

  // ---------- les points et les plans ----------
  const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
  const lisse3 = (u) => u * u * (3 - 2 * u), sort3 = (u) => 1 - (1 - u) ** 3, entre3 = (u) => u * u * u;
  const fixe = (v) => () => v;
  const travelling = (a, b, e = lisse3) => (u) => a.clone().lerp(b, e(u));
  const piedDe = (p) => V3(p.groupe.position.x, p.groupe.position.y, p.groupe.position.z);
  const versLaMer = (M) => { const o = V3(M.x - VOLCAN.x, 0, M.z - VOLCAN.z), lo = o.length(); return lo > 1.5 ? o.multiplyScalar(1 / lo) : V3(Math.cos(azimut), 0, Math.sin(azimut)); }; // (au sommet : du côté où l'on regarde)
  // un point vu depuis la mer : à d de M, h plus haut, décalé de s sur le côté (le volcan derrière)
  function deLaMer(M, d, h, s = 0) {
    const o = versLaMer(M), c = V3(-o.z, 0, o.x);
    return V3(M.x + o.x * d + c.x * s, M.y + h, M.z + o.z * d + c.z * s);
  }
  // de côté (les deux dans le cadre), du côté de la mer ; g glisse le long de A→B
  function deCote(A, B, d, h, g = 0) {
    const M = A.clone().lerp(B, 0.5);
    const ab = V3(B.x - A.x, 0, B.z - A.z); ab.multiplyScalar(1 / (ab.length() || 1));
    const n = V3(-ab.z, 0, ab.x);
    if (n.dot(versLaMer(M)) < 0) n.multiplyScalar(-1);
    return M.addScaledVector(n, d).addScaledVector(ab, g).add(V3(0, h, 0));
  }
  // un tour autour de M : de l'angle a0 à a1 (autour de la direction de la mer), à d, h
  function autour(M, d, h, a0, a1, e = lisse3) {
    const o = versLaMer(M), base = Math.atan2(o.z, o.x);
    return (u) => { const a = base + a0 + (a1 - a0) * e(u); return V3(M.x + Math.cos(a) * d, M.y + h, M.z + Math.sin(a) * d); };
  }
  // un coup de zoom (le champ se resserre d'un coup puis se relâche)
  const zoom = (f0, f1, f2 = f1, pic = 0.18) => (u) => (u < pic ? f0 + (f1 - f0) * sort3(u / pic) : f1 + (f2 - f1) * lisse3((u - pic) / (1 - pic)));
  // le ralenti : tout ralentit au début du plan (r), puis revient
  const ralenti = (r, garde = 0.45) => (u) => (u < garde ? r : r + (1 - r) * lisse3((u - garde) / (1 - garde)));
  const eclairBlanc = (c = BLANC, o = 0.5, d = 0.12) => (u) => [c, u < d ? o * (1 - u / d) : 0];
  const decroit = (a, d = 1) => (u) => a * Math.max(0, 1 - u / d);

  // ---------- les briques des attaques ----------
  const oter = (m) => { scene.remove(m); m.material.dispose(); }; // (sa forme est partagée : on la garde)
  const spriteAdd = (couleur, taille, tex = texEclat) => {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, color: couleur, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, fog: false }));
    s.scale.setScalar(taille);
    scene.add(s);
    return s;
  };
  // un projectile : une boule lumineuse de de à a (une courbe en cloche de hauteur arc), avec sa traînée
  function projectile({ de, a, duree, couleur, taille = 3, arc = 0, coeur = BLANC, trainee = 1, gravite = -4, auBout = null }) {
    const s = spriteAdd(couleur, taille), c = spriteAdd(coeur, taille * 0.45);
    let dernier = -1;
    const pos = V3();
    effet(duree, (u) => {
      pos.copy(de).lerp(a, u); pos.y += arc * 4 * u * (1 - u);
      s.position.copy(pos); c.position.copy(pos);
      const k = 1 + 0.15 * Math.sin(u * 40);
      s.scale.setScalar(taille * k); c.scale.setScalar(taille * 0.45 * k);
      if (trainee && u - dernier > 0.04) { dernier = u; gerbe(pos.clone(), couleur, Math.round(5 * trainee), 2.5, gravite, 0.45, taille * 0.45); }
    }, () => { oter(s); oter(c); auBout?.(); });
  }
  // des colonnes de flammes (ou de lumière) en cercle autour de M : le cercle se referme de r0 à r1
  function colonnes(M, n, r0, r1, duree, couleur, haut = 12, large = 1.6) {
    const ms = [];
    for (let k = 0; k < n; k++) {
      const m = new THREE.Mesh(geoTrait, new THREE.MeshBasicMaterial({ map: texArene, color: couleur, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false, toneMapped: false }));
      m.rotation.y = Math.random() * 6;
      scene.add(m);
      ms.push({ m, a: (k / n) * Math.PI * 2, ph: Math.random() * 6 });
    }
    effet(duree, (u) => {
      const r = r0 + (r1 - r0) * lisse3(Math.min(1, u * 1.15));
      for (const c of ms) {
        const x = M.x + Math.cos(c.a + u * 1.2) * r, z = M.z + Math.sin(c.a + u * 1.2) * r;
        c.m.position.set(x, sol(x, z) - 0.5, z);
        const f = 0.8 + 0.3 * Math.sin(horloge * 20 + c.ph);
        c.m.scale.set(large * f, haut * Math.min(1, u * 6) * f, large * f);
        c.m.material.opacity = 0.95 * Math.min(1, u * 8) * (u > 0.85 ? (1 - u) / 0.15 : 1);
      }
    }, () => ms.forEach((c) => oter(c.m)));
  }
  // une chaîne de lumières qui suit un chemin (un dragon de flammes) : chemin(u) → point ; la tête devant
  // un ruban dont la largeur change le long des points (le corps d'un dragon : épais près de la tête, fin à la queue)
  function rubanVar(points, largeur, couleur, opacite, additif) {
    const m = ruban(points, 1, couleur, opacite);
    const pos = m.geometry.attributes.position.array, n = points.length;
    for (let i = 0; i < n; i++) {
      const k = largeur(i / Math.max(1, n - 1));
      for (let c = 0; c < 3; c++) {
        const milieu = points[i].getComponent(c);
        pos[i * 6 + c] = milieu + (pos[i * 6 + c] - milieu) * k * 2;
        pos[i * 6 + 3 + c] = milieu + (pos[i * 6 + 3 + c] - milieu) * k * 2;
      }
    }
    if (!additif) m.material.blending = THREE.NormalBlending;
    return m;
  }
  // un corps de flammes qui suit un chemin (le dragon) : chemin(u) → point, la tête devant ; il se voit même sur le ciel
  // du couchant (un bord sombre, un corps orange, un cœur clair)
  // (lueur : un corps qui brille, en lumière, au lieu de bandes pleines : sous les flammes, il ne fait pas « planche »)
  function chaine(chemin, n, duree, couleur, taille = 3.4, ecart = 0.022, lueur = false) {
    const tete = spriteAdd(new THREE.Color(1, 0.92, 0.6), taille * 2.4);
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: texEclat, color: couleur.clone().multiplyScalar(0.8), transparent: true, depthWrite: false, toneMapped: false, fog: false }));
    halo.scale.setScalar(taille * 3.4);
    scene.add(halo);
    let corps = [], dernier = -1;
    const ROUGE_SOMBRE = new THREE.Color(0.5, 0.06, 0.02), JAUNE = new THREE.Color(1, 0.85, 0.45);
    effet(duree, (u) => {
      for (const m of corps) jeter(m);
      corps = [];
      const pts = [];
      for (let k = 0; k < n; k++) { const v = u - k * ecart; if (v > 0) { const p = chemin(Math.min(1, v)); p.y += Math.sin(horloge * 9 + k * 0.7) * 0.5 * (k / n); pts.push(p); } }
      const fondu = u > 0.92 ? (1 - u) / 0.08 : 1;
      if (pts.length > 2 && lueur) {
        corps.push(rubanVar(pts, (f) => taille * (0.85 - f * 0.7), ROUGE_SOMBRE, 0.35 * fondu, false));
        corps.push(rubanVar(pts, (f) => taille * (0.62 - f * 0.5), couleur, 0.75 * fondu, true));
        corps.push(rubanVar(pts, (f) => taille * (0.3 - f * 0.25), JAUNE, 0.95 * fondu, true));
      } else if (pts.length > 2) {
        corps.push(rubanVar(pts, (f) => taille * (0.8 - f * 0.68), ROUGE_SOMBRE, 0.9 * fondu, false));
        corps.push(rubanVar(pts, (f) => taille * (0.6 - f * 0.5), couleur, 0.95 * fondu, false));
        corps.push(rubanVar(pts, (f) => taille * (0.26 - f * 0.22), JAUNE, 0.9 * fondu, true));
      }
      const t0 = chemin(Math.min(1, u));
      tete.position.copy(t0); halo.position.copy(t0);
      tete.material.opacity = fondu; halo.material.opacity = 0.85 * fondu;
      if (u - dernier > 0.025) { dernier = u; gerbe(t0, couleur, 8, 4, -6, 0.6, taille * 0.5); gerbe(t0, JAUNE, 3, 2, -4, 0.4, taille * 0.3); }
    }, () => { for (const m of corps) jeter(m); oter(tete); oter(halo); });
    return (u) => chemin(Math.max(0, Math.min(1, u)));
  }
  // un disque posé au sol (une ombre qui s'ouvre, une flaque de lave, la glace)
  function disque(x, z, rayon, couleur, duree, additif = true, opacite = 0.9, y = null) {
    const m = new THREE.Mesh(geoDisque, new THREE.MeshBasicMaterial({ color: couleur, transparent: true, opacity: 0, depthWrite: false, blending: additif ? THREE.AdditiveBlending : THREE.NormalBlending, fog: false, toneMapped: false }));
    if (y === null) { coucherAuSol(m, x, z); m.position.set(x, sol(x, z) + 0.35, z); } else { m.rotation.x = -Math.PI / 2; m.position.set(x, y, z); }
    m.renderOrder = 2;
    scene.add(m);
    effet(duree, (u) => { m.scale.setScalar(rayon * sort3(Math.min(1, u * 2.2))); m.material.opacity = opacite * Math.min(1, u * 6) * (u > 0.7 ? (1 - u) / 0.3 : 1); }, () => oter(m));
    return m;
  }
  // des pics de cristal (la glace) autour de M
  const geoPic = new THREE.ConeGeometry(0.55, 1, 5).translate(0, 0.5, 0);
  function pics(M, n, rayon, couleur, duree, haut = 5) {
    const ms = [];
    for (let k = 0; k < n; k++) {
      const a = Math.random() * Math.PI * 2, r = rayon * Math.sqrt(Math.random());
      const m = new THREE.Mesh(geoPic, new THREE.MeshBasicMaterial({ color: couleur, transparent: true, opacity: 0.85, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, toneMapped: false }));
      const x = M.x + Math.cos(a) * r, z = M.z + Math.sin(a) * r;
      m.position.set(x, sol(x, z) - 0.3, z);
      m.rotation.set((Math.random() - 0.5) * 0.7, Math.random() * 6, (Math.random() - 0.5) * 0.7);
      scene.add(m);
      ms.push({ m, h: haut * (0.5 + Math.random()), d: Math.random() * 0.25 });
    }
    effet(duree, (u) => { for (const c of ms) { const v = Math.max(0, Math.min(1, (u - c.d) / 0.25)); c.m.scale.set(1 + v * 0.5, c.h * sort3(v), 1 + v * 0.5); c.m.material.opacity = 0.85 * (u > 0.8 ? (1 - u) / 0.2 : 1); } }, () => ms.forEach((c) => oter(c.m)));
  }
  // des rayons qui partent de M (vers l'extérieur, à plat ou dans tous les sens)
  function rayons(M, n, longueur, couleur, duree, plat = false) {
    const rs = [];
    for (let k = 0; k < n; k++) {
      const a = (k / n) * Math.PI * 2 + Math.random() * 0.3, b = plat ? (Math.random() - 0.5) * 0.25 : (Math.random() - 0.3) * 1.4;
      const dir = V3(Math.cos(a) * Math.cos(b), Math.sin(b), Math.sin(a) * Math.cos(b));
      rs.push({ dir, l: longueur * (0.6 + Math.random() * 0.6), m: null });
    }
    effet(duree, (u) => {
      for (const r of rs) {
        if (r.m) jeter(r.m);
        const l = r.l * sort3(Math.min(1, u * 1.6));
        r.m = ruban([M.clone().addScaledVector(r.dir, l * 0.25), M.clone().addScaledVector(r.dir, l)], 0.9 * (1 - u * 0.6), couleur, 0.95 * (1 - u));
      }
    }, () => rs.forEach((r) => r.m && jeter(r.m)));
  }
  // l'affiche prend la couleur du coup (elle brûle, gèle, s'éteint), puis redevient elle-même
  function teinter(p, couleur, duree, force = 1.2) {
    if (!p) return;
    const m = p.affiche.material, c0 = m.color.clone(), e0 = m.emissive.clone(), i0 = m.emissiveIntensity;
    const figs = p.figMats.slice(), noir = new THREE.Color(0, 0, 0);
    effet(duree, (u) => {
      const k = u < 0.15 ? u / 0.15 : 1 - (u - 0.15) / 0.85;
      m.emissive.copy(e0).lerp(couleur, k); m.emissiveIntensity = i0 + (force - i0) * k;
      for (const x of figs) x.emissive.copy(noir).lerp(couleur, k * 0.55);
    }, () => { m.color.copy(c0); m.emissive.copy(e0); m.emissiveIntensity = i0; for (const x of figs) x.emissive.copy(noir); });
  }
  // l'affiche est secouée (la foudre, les coups)
  function secouer(p, duree, force = 0.5) {
    if (!p || reduit) return;
    geste(p, "touche");
    effet(duree, (u) => { p.tete.position.x = (Math.random() - 0.5) * force * (1 - u); p.tete.position.z = (Math.random() - 0.5) * force * (1 - u); }, () => { p.tete.position.x = 0; p.tete.position.z = 0; });
  }
  // le coup arrive : celui qui devait tomber tombe ; sinon il tient bon (s'il était visé) ; le butin s'envole
  function toucher(x, cause = "duel") {
    const { pa, pb, tag } = x;
    if (x.combat) return;
    if (pb && pb.aTomber) { tomber(pb, cause); if (pa && pa.etat === "debout") pa.saut = horloge + 0.2; }
    else if (pb && pb.etat === "debout" && x.vise !== false) { flotter("TIENT BON", auDessus(pb, 2), "bleu"); anneau(pb.groupe.position.x, pb.groupe.position.z, BLEU, 5, 0.6); }
    if (tag && /฿/.test(tag)) flotter(tag, auDessus(pa && pa.etat === "debout" ? pa : pb || pa, 2.5), "or");
  }

  // ---------- les effets faits dans Blender (des planches d'images animées) ----------
  // flamme (en boucle), explosion, fumée, éclair (16 formes), glace, lave, lumière : rendus image par image dans Blender
  // (outils/blender/barhaw_attaques_v1.py), rangés en atlas (img/battle/effets/, la moitié sur un téléphone). Tant qu'un
  // atlas n'est pas là, l'effet ne se joue pas (les briques ci-dessus suffisent au film).
  const PL = { info: null, tex: new Map(), geo: new Map() };
  (async () => {
    try {
      const r = await fetch("/img/battle/effets/effets.json");
      if (!r.ok) return;
      PL.info = (await r.json()).planches || null;
      // chaque atlas est décodé par le navigateur hors du fil principal (img.decode), puis envoyé à la carte graphique
      // au premier moment de calme, un par un : avant, les sept arrivaient presque ensemble, décodés et envoyés d'un
      // bloc, et la page se figeait pendant qu'on descendait vers la Battle Royale
      for (const [nom, p] of Object.entries(PL.info || {})) {
        const img = new Image();
        img.decoding = "async";
        img.src = petit ? p.petit : p.fichier;
        try { await img.decode(); } catch { continue; }
        await new Promise((ok) => (typeof requestIdleCallback === "function" ? requestIdleCallback(() => ok(), { timeout: 1000 }) : setTimeout(ok, 60)));
        if (arrete) return;
        const t = new THREE.Texture(img);
        t.colorSpace = THREE.SRGBColorSpace;
        t.generateMipmaps = false;
        t.minFilter = t.magFilter = THREE.LinearFilter;
        t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
        t.needsUpdate = true;
        try { rendu.initTexture(t); } catch {} // (envoyée à la carte graphique dès maintenant, et gardée : pas d'à-coup au premier coup)
        PL.tex.set(nom, t);
      }
    } catch {}
  })();
  // la forme d'une planche : un carré de côté 1 dont l'origine est le point d'ancrage (là où l'effet touche)
  function geoPlanche(nom) {
    if (!PL.geo.has(nom)) { const a = PL.info[nom].ancre; PL.geo.set(nom, new THREE.PlaneGeometry(1, 1).translate(0.5 - a[0], 0.5 - a[1], 0)); }
    return PL.geo.get(nom);
  }
  // une planche qui se joue en M : taille (la hauteur de l'image, en mètres), duree (sinon le temps de la planche),
  // vitesse, boucle, teinte (une couleur, au-delà de 1 : plus lumineuse), force (0 → 1 : plus ou moins visible),
  // axe : "y" (debout, elle tourne seulement autour de la verticale : ce qui part du sol) ou "ecran" (face à la caméra),
  // rot (tournée dans son plan), suivre(u) → position (elle accompagne quelque chose), entree/sortie (fondus, en
  // fraction), devant (par-dessus tout), image0 (commence plus loin dans la planche). Rend le maillage, ou null.
  function planche(nom, M, o = {}) {
    const p = PL.info?.[nom], base = PL.tex.get(nom);
    if (!p || !base) return null;
    const tex = base.clone(); // (la même image sur la carte graphique : seul le cadrage change)
    const W = base.image?.width || 1, Hh = base.image?.height || 1;
    tex.repeat.set(1 / p.colonnes - 1 / W, 1 / p.lignes - 1 / Hh); // (un demi-pixel de marge : pas de bavure de l'image voisine)
    const additif = p.fond === "noir";
    const mat = new THREE.MeshBasicMaterial({ map: tex, color: BLANC, transparent: true, depthWrite: false, depthTest: !o.devant, side: THREE.DoubleSide,
      blending: additif ? THREE.AdditiveBlending : THREE.NormalBlending, toneMapped: false, fog: false });
    const teinte = (o.teinte || new THREE.Color(1, 1, 1)).clone();
    const m = new THREE.Mesh(geoPlanche(nom), mat);
    m.scale.setScalar(o.taille || 10);
    m.renderOrder = o.ordre ?? (additif ? 6 : 5);
    m.frustumCulled = false;
    scene.add(m);
    const n = p.images, ips = p.ips * (o.vitesse || 1);
    const boucle = o.boucle ?? p.boucle;
    const duree = o.duree || (n - (o.image0 || 0)) / ips;
    const pos = V3();
    const maj = (u) => {
      let f = Math.floor((o.image0 || 0) + u * duree * ips);
      f = boucle ? f % n : Math.min(n - 1, f);
      tex.offset.set((f % p.colonnes) / p.colonnes + 0.5 / W, 1 - (Math.floor(f / p.colonnes) + 1) / p.lignes + 0.5 / Hh);
      pos.copy(o.suivre ? o.suivre(u) : M);
      m.position.copy(pos);
      if (o.axe === "ecran") m.quaternion.copy(camera.quaternion);
      else m.rotation.set(0, Math.atan2(camera.position.x - pos.x, camera.position.z - pos.z), 0);
      if (o.rot) m.rotateZ(typeof o.rot === "function" ? o.rot(u) : o.rot);
      if (o.grandit) m.scale.setScalar((o.taille || 10) * o.grandit(u));
      const fi = o.entree ?? 0.03, fo = o.sortie ?? (boucle ? 0.2 : 0);
      const k = (fi > 0 ? Math.min(1, u / fi) : 1) * (fo > 0 && u > 1 - fo ? (1 - u) / fo : 1);
      const force = (typeof o.force === "function" ? o.force(u) : o.force ?? 1) * k;
      mat.opacity = Math.min(1, force);
      mat.color.copy(teinte).multiplyScalar(Math.max(1, force));
    };
    maj(0);
    effet(duree, maj, () => { scene.remove(m); mat.dispose(); tex.dispose(); });
    return m;
  }
  // quelques planches autour de M, un peu au hasard (un brasier, des éclats, des fumées qui s'étalent)
  function planches(nom, M, n, rayon, o = {}) {
    for (let k = 0; k < n; k++) {
      const a = Math.random() * Math.PI * 2, r = rayon * Math.sqrt(Math.random());
      const P = V3(M.x + Math.cos(a) * r, M.y, M.z + Math.sin(a) * r);
      if (o.auSol) P.y = sol(P.x, P.z) + (o.dessus || 0);
      plusTard((o.etale || 0) * Math.random(), () => planche(nom, P, { ...o, taille: (o.taille || 10) * (0.75 + Math.random() * 0.5), image0: o.hasard ? Math.floor(Math.random() * 30) : o.image0, rot: o.tourne ? (Math.random() - 0.5) * o.tourne : o.rot }));
    }
  }

  // ---------- les modèles faits dans Blender pour les attaques (modeles/battle/attaques/) ----------
  // le poing (la pluie de poings) et la statue de glace (26 cristaux sur un socle de neige). Tant qu'un modèle n'est
  // pas là, le film fait sans.
  const MODELES = new Map(), MATS_MOD = {};
  (async () => {
    for (const nom of ["poing", "statue", "dragon"]) {
      try {
        // (la version .glbz, le même fichier en gzip, deux fois plus légère ; sinon le .glb)
        let buf;
        try { buf = await telechargerGLB(`/modeles/battle/attaques/${nom}.glb`); } catch { continue; }
        const dv = new DataView(buf);
        if (dv.getUint32(0, true) !== 0x46546c67) continue;
        const lj = dv.getUint32(12, true);
        const g = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 20, lj)));
        const lb = dv.getUint32(20 + lj, true);
        const bin = buf.slice(28 + lj, 28 + lj + lb);
        // (des flottants tels quels, et les indices)
        const lire = (i) => {
          const a = g.accessors[i], v = g.bufferViews[a.bufferView], T = TYPES_GLB[a.componentType], k = COMPOSANTS[a.type];
          const debut = (v.byteOffset || 0) + (a.byteOffset || 0);
          if (v.byteStride && v.byteStride !== T.BYTES_PER_ELEMENT * k) return null;
          return new T(bin.slice(debut, debut + a.count * k * T.BYTES_PER_ELEMENT));
        };
        const pieces = [];
        for (const n of g.nodes || []) {
          if (n.mesh === undefined) continue;
          const p = g.meshes[n.mesh].primitives[0], at = p.attributes;
          const pos = lire(at.POSITION);
          if (!(pos instanceof Float32Array)) continue;
          const geo = new THREE.BufferGeometry();
          geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
          const nor = at.NORMAL !== undefined ? lire(at.NORMAL) : null;
          if (nor instanceof Float32Array) geo.setAttribute("normal", new THREE.BufferAttribute(nor, 3));
          // (les couleurs des sommets : le charbon, l'os, ce qui brûle)
          if (at.COLOR_0 !== undefined) {
            const a = g.accessors[at.COLOR_0], col = lire(at.COLOR_0);
            if (col) geo.setAttribute("color", new THREE.BufferAttribute(col, COMPOSANTS[a.type], Boolean(a.normalized)));
          }
          if (p.indices !== undefined) { const idx = lire(p.indices); if (idx) geo.setIndex(new THREE.BufferAttribute(idx, 1)); }
          if (!geo.attributes.normal) geo.computeVertexNormals();
          geo.computeBoundingBox();
          // (t : là où la pièce est posée dans le modèle, par exemple la charnière de la mâchoire)
          pieces.push({ nom: n.name || "", geo, t: Array.isArray(n.translation) ? new THREE.Vector3(...n.translation) : null });
        }
        if (arrete) { pieces.forEach((q) => q.geo.dispose()); return; }
        if (pieces.length) MODELES.set(nom, pieces);
      } catch {}
    }
  })();
  // un poing de Blender qui part de « de » et frappe « a » (étiré par la vitesse, comme dans un dessin animé), puis
  // rebondit en arrière et disparaît. Rend false s'il n'est pas là (le film garde alors ses traits de couleur).
  // (le poing lui-même : la peau, et un liseré de la couleur du fruit ; null s'il n'est pas là)
  function poingMesh(c) {
    const pieces = MODELES.get("poing");
    if (!pieces) return null;
    if (!MATS_MOD.peau) {
      MATS_MOD.peau = new THREE.MeshStandardMaterial({ color: new THREE.Color(1, 0.72, 0.6), roughness: 0.5, metalness: 0, emissive: new THREE.Color(0.22, 0.05, 0.03) });
      MATS_MOD.halo = new THREE.MeshBasicMaterial({ color: c.clone().lerp(BLANC, 0.15), transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, side: THREE.BackSide, depthWrite: false, toneMapped: false, fog: false });
    }
    const g = new THREE.Group();
    for (const q of pieces) {
      g.add(new THREE.Mesh(q.geo, MATS_MOD.peau));
      const h = new THREE.Mesh(q.geo, MATS_MOD.halo); h.scale.setScalar(1.14); g.add(h);
    }
    g.renderOrder = 4;
    return g;
  }
  // (une forme adoucie : ses normales moyennées sur les sommets qui se touchent ; pour le poing géant, gonflé comme un ballon)
  const LISSES = new Map();
  function geoLisse(geo) {
    if (LISSES.has(geo)) return LISSES.get(geo);
    const g = geo.index ? geo.toNonIndexed() : geo.clone();
    g.computeVertexNormals();
    const p = g.attributes.position, nn = g.attributes.normal, somme = new Map();
    const cle = (i) => `${Math.round(p.getX(i) * 1e3)},${Math.round(p.getY(i) * 1e3)},${Math.round(p.getZ(i) * 1e3)}`;
    for (let i = 0; i < p.count; i++) { const k = cle(i); let v = somme.get(k); if (!v) somme.set(k, (v = V3())); v.x += nn.getX(i); v.y += nn.getY(i); v.z += nn.getZ(i); }
    for (const v of somme.values()) v.normalize();
    for (let i = 0; i < p.count; i++) { const v = somme.get(cle(i)); nn.setXYZ(i, v.x, v.y, v.z); }
    g.computeBoundingBox(); g.computeBoundingSphere();
    LISSES.set(geo, g);
    return g;
  }
  function poingGeantMesh(c) {
    const pieces = MODELES.get("poing");
    if (!pieces) return null;
    if (!MATS_MOD.peauGeant) {
      MATS_MOD.peauGeant = new THREE.MeshStandardMaterial({ color: new THREE.Color(1, 0.62, 0.52), roughness: 0.32, metalness: 0, emissive: new THREE.Color(0.2, 0.04, 0.03) });
      MATS_MOD.haloGeant = new THREE.MeshBasicMaterial({ color: c.clone().lerp(BLANC, 0.1), transparent: true, opacity: 0.22, blending: THREE.AdditiveBlending, side: THREE.BackSide, depthWrite: false, toneMapped: false, fog: false });
    }
    const g = new THREE.Group();
    for (const q of pieces) {
      const geo = geoLisse(q.geo);
      g.add(new THREE.Mesh(geo, MATS_MOD.peauGeant));
      const h = new THREE.Mesh(geo, MATS_MOD.haloGeant); h.scale.setScalar(1.06); g.add(h);
    }
    g.renderOrder = 4;
    return g;
  }
  function poingVolant(de, a, duree, taille, c, auBout = null) {
    const g = poingMesh(c);
    if (!g) return false;
    scene.add(g);
    const dir = a.clone().sub(de).normalize(), arriere = V3(), T = duree + 0.18;
    effet(T, (u) => {
      const t = u * T;
      let s = taille, etire = 1;
      if (t < duree) { const v = t / duree; g.position.copy(de).lerp(a, v); etire = 2.3 - 1.3 * v; }
      else { const v = Math.min(1, (t - duree) / 0.18); g.position.copy(a).addScaledVector(dir, -taille * 0.9 * v); s = taille * (1 - v) ** 1.4; }
      g.lookAt(arriere.copy(g.position).sub(dir)); // (le dos du poing en +z : les phalanges devant)
      g.scale.set(Math.max(0.001, s), Math.max(0.001, s), Math.max(0.001, s * etire));
    }, () => scene.remove(g));
    if (auBout) plusTard(duree, auBout);
    return true;
  }
  // le poing géant (PLUIE DE POINGS) : il gonfle comme un ballon au bout du bras, en arrière de A (par à-coups, comme
  // quand on souffle), part, s'écrase sur l'autre, puis se dégonfle en revenant ; le bras (un ruban de la couleur du
  // fruit) le suit. Il touche à gonfle + vol. Rend false si le modèle n'est pas là.
  function poingGeant(A, B, c, { gonfle = 0.45, vol = 0.14, taille = 12 } = {}) {
    const g = poingGeantMesh(c);
    if (!g) return false;
    scene.add(g);
    const dir = B.clone().sub(A).normalize(), arriere = V3(), p = V3(), mi = V3();
    const depart = A.clone().addScaledVector(dir, -taille * 0.45).add(V3(0, taille * 0.35, 0));
    const contre = B.clone().addScaledVector(dir, -taille * 0.42);
    const ECRASE = 0.22, RETOUR = 0.55, T = gonfle + vol + ECRASE + RETOUR;
    let bras = null;
    effet(T, (u) => {
      const t = u * T;
      let s, etire = 1;
      if (t < gonfle) {
        const v = t / gonfle, souffle = Math.floor(v * 4) / 4 + sort3((v * 4) % 1) / 4; // (quatre bouffées)
        s = taille * (0.18 + 0.82 * souffle) * (1 + 0.06 * Math.sin(v * 38));
        p.copy(A).lerp(depart, sort3(v));
      } else if (t < gonfle + vol) {
        const v = (t - gonfle) / vol;
        s = taille; etire = 1.7 - 0.7 * v;
        p.copy(depart).lerp(contre, v);
      } else if (t < gonfle + vol + ECRASE) {
        const v = (t - gonfle - vol) / ECRASE;
        s = taille * (1 + 0.18 * Math.sin(v * Math.PI)); etire = 0.55 + 0.45 * sort3(v);
        p.copy(contre);
      } else {
        const v = (t - gonfle - vol - ECRASE) / RETOUR;
        s = taille * (1 - 0.9 * lisse3(v)) * (1 + 0.1 * Math.sin(v * 25) * (1 - v)); // (il se dégonfle en tremblotant)
        p.copy(contre).lerp(A, lisse3(v));
      }
      g.position.copy(p);
      g.lookAt(arriere.copy(p).sub(dir)); // (le dos du poing en +z : les phalanges devant)
      g.scale.set(Math.max(0.001, s), Math.max(0.001, s), Math.max(0.001, s * etire));
      if (bras) jeter(bras);
      mi.copy(A).lerp(p, 0.5).y += 1.5;
      bras = ruban([A.clone(), mi.clone(), p.clone().addScaledVector(dir, s * 0.3)], Math.max(1.2, s * 0.22), c, 0.95);
    }, () => { scene.remove(g); if (bras) jeter(bras); });
    return true;
  }
  function matCristal() {
    if (!MATS_MOD.cristal) {
      MATS_MOD.cristal = new THREE.MeshStandardMaterial({ color: new THREE.Color(0.7, 0.88, 1), emissive: new THREE.Color(0.16, 0.34, 0.55), roughness: 0.1, metalness: 0.05, transparent: true, opacity: 0.84, flatShading: true });
      MATS_MOD.neige = new THREE.MeshStandardMaterial({ color: new THREE.Color(0.9, 0.96, 1), emissive: new THREE.Color(0.1, 0.16, 0.24), roughness: 0.75, metalness: 0, flatShading: true });
      MATS_MOD.lueur = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.45, 0.75, 1), transparent: true, opacity: 0.3, blending: THREE.AdditiveBlending, side: THREE.BackSide, depthWrite: false, toneMapped: false, fog: false });
    }
    return MATS_MOD.cristal;
  }
  // un pic de glace géant (ZÉRO ABSOLU) : il jaillit du sol en Q, penché de penche (radians) vers dir, avec deux plus
  // petits à son pied ; casser() : il vole en éclats de glace ; finir() : il s'en va
  const geoPicGeant = new THREE.ConeGeometry(1, 1, 6, 1).translate(0, 0.5, 0);
  function picGeant(Q, h, larg, penche, dir) {
    matCristal();
    if (!MATS_MOD.cristalGeant) MATS_MOD.cristalGeant = new THREE.MeshStandardMaterial({ color: new THREE.Color(0.48, 0.74, 1), emissive: new THREE.Color(0.1, 0.28, 0.6), roughness: 0.06, metalness: 0.1, transparent: true, opacity: 0.66, flatShading: true });
    const g = new THREE.Group();
    const axe = V3(0, 1, 0).multiplyScalar(Math.cos(penche)).addScaledVector(dir, Math.sin(penche)).normalize();
    g.quaternion.setFromUnitVectors(V3(0, 1, 0), axe);
    g.position.set(Q.x, sol(Q.x, Q.z) - larg * 0.4, Q.z);
    for (const [bx, bz, kl, kh, kp] of [[0, 0, 1, 1, 0], [0.9, 0.3, 0.45, 0.5, 0.5], [-0.8, -0.5, 0.35, 0.42, -0.45]]) {
      const b = new THREE.Group();
      b.position.set(bx * larg, 0, bz * larg);
      b.rotation.set(kp * 0.5, Math.random() * 6, -kp * 0.6);
      const m = new THREE.Mesh(geoPicGeant, MATS_MOD.cristalGeant);
      m.scale.set(larg * kl, h * kh, larg * kl);
      const l = new THREE.Mesh(geoPicGeant, MATS_MOD.lueur);
      l.scale.set(larg * kl * 1.14, h * kh * 1.03, larg * kl * 1.14);
      b.add(m, l);
      g.add(b);
    }
    g.scale.set(1, 0.001, 1);
    scene.add(g);
    effet(0.24, (u) => g.scale.set(1, Math.max(0.001, sort3(u) * (1 + 0.1 * Math.sin(u * Math.PI))), 1));
    let fini = false;
    const finir = () => { if (!fini) { fini = true; scene.remove(g); } };
    return {
      casser() {
        if (fini) return;
        rochers(g.position.clone().addScaledVector(axe, h * 0.45), 4, 16, larg * 0.7, { mat: MATS_MOD.cristalGeant, angle: 1.0, vie: 1.6 });
        effet(0.2, (u) => g.scale.set(1 - u * 0.6, Math.max(0.001, 1 - u), 1 - u * 0.6), finir);
      },
      finir,
    };
  }
  // la statue de glace : ses cristaux poussent du sol autour de P (chacun depuis son pied, l'un après l'autre),
  // puis, au moment voulu, elle vole en éclats. Rend { casser(), finir() }, ou null si le modèle n'est pas là.
  function statueDeGlace(P, taille, pousse = 0.9) {
    const pieces = MODELES.get("statue");
    if (!pieces) return null;
    matCristal();
    const racine = new THREE.Group();
    racine.position.copy(P);
    racine.scale.setScalar(taille);
    const face = versLaMer(P); // (l'ouverture de la statue du côté de la mer, d'où la caméra regarde : on le voit, figé dedans)
    racine.rotation.y = Math.atan2(face.x, face.z) + (Math.random() - 0.5) * 0.8;
    const bouts = [];
    for (const q of pieces) {
      const b = q.geo.boundingBox, socle = /socle/.test(q.nom);
      // (chaque cristal pivote sur son pied : il pousse du sol, et vole tout seul quand la statue casse)
      const pied = V3((b.min.x + b.max.x) / 2, b.min.y, (b.min.z + b.max.z) / 2);
      const pivot = new THREE.Group();
      pivot.position.copy(pied);
      const m = new THREE.Mesh(q.geo, socle ? MATS_MOD.neige : MATS_MOD.cristal);
      m.position.copy(pied).multiplyScalar(-1);
      pivot.add(m);
      if (!socle) { const l = new THREE.Mesh(q.geo, MATS_MOD.lueur); l.position.copy(m.position); l.scale.setScalar(1.06); pivot.add(l); }
      pivot.scale.setScalar(0.001);
      racine.add(pivot);
      const dehors = V3(pied.x, 0, pied.z);
      if (dehors.lengthSq() < 1e-4) dehors.set(Math.random() - 0.5, 0, Math.random() - 0.5);
      dehors.normalize();
      bouts.push({ pivot, socle, d: socle ? 0 : 0.1 + Math.random() * 0.75, v: dehors.multiplyScalar(2 + Math.random() * 2.5).add(V3(0, 2.5 + Math.random() * 3, 0)),
        tourne: V3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(14), pos0: pied.clone() });
    }
    scene.add(racine);
    let casse = false, fini = false;
    effet(pousse, (u) => {
      if (casse) return;
      for (const o of bouts) { const v = Math.max(0, Math.min(1, (u - o.d * 0.8) / 0.25)); o.pivot.scale.setScalar(Math.max(0.001, sort3(v) * (1 + 0.12 * Math.sin(v * Math.PI)))); }
    }, () => { if (!casse) for (const o of bouts) o.pivot.scale.setScalar(1); });
    const finir = () => { if (fini) return; fini = true; scene.remove(racine); };
    return {
      casser() {
        if (casse || fini) return;
        casse = true;
        effet(1.5, (u) => {
          const t = u * 1.5;
          for (const o of bouts) {
            if (o.socle) { o.pivot.scale.set(1, Math.max(0.001, 1 - u), 1); continue; }
            o.pivot.position.copy(o.pos0).addScaledVector(o.v, t).add(V3(0, -3 * t * t, 0));
            o.pivot.rotation.set(o.tourne.x * t, o.tourne.y * t, o.tourne.z * t);
            o.pivot.scale.setScalar(Math.max(0.001, 1 - u * u));
          }
        }, finir);
      },
      finir,
    };
  }

  // ---------- les 27 films ----------
  // chaque film reçoit x = { pa (celui qui frappe), pb (celui qui est visé), A, B (leurs milieux), c (la couleur),
  // combat (le grand duel du round : le choc est réglé par le duel) } et rend { impact (s), plans, bandes }.
  // Les ultimes sont de vrais petits films (8 à 11 s) : la montée, le pouvoir qui se déchaîne, le coup au ralenti, l'après.
  const TEINTES = {
    sombre: new THREE.Color(0.56, 0.51, 0.48), grise: new THREE.Color(0.78, 0.75, 0.72), poussiere: new THREE.Color(1.05, 0.88, 0.64),
    givre: new THREE.Color(0.9, 1.0, 1.2), nuit: new THREE.Color(0.2, 0.07, 0.32), braise: new THREE.Color(1, 0.62, 0.3),
    roche: new THREE.Color(0.5, 0.46, 0.42), or: new THREE.Color(1, 0.86, 0.5), violet: new THREE.Color(0.75, 0.35, 1.2),
  };
  // un brasier au sol autour de P (des flammes de Blender, chacune à un moment différent de sa boucle)
  const brasier = (P, n, rayon, duree, taille = 9, o = {}) => {
    if (n >= 4) lumiere(V3(P.x, sol(P.x, P.z) + taille * 0.4, P.z), new THREE.Color(1, 0.45, 0.12), 1.5, rayon * 3 + taille * 2, duree * 0.6, { attaque: 0.25, tenue: duree * 0.4 });
    return planches("flamme", P, n, rayon, { taille, duree, auSol: true, etale: 0.3, hasard: true, ...o });
  };
  // des fumées qui montent de M (face à la caméra)
  const nuages = (M, n, rayon, teinte, taille = 16, o = {}) => planches("fumee", M, n, rayon, { taille, teinte, axe: "ecran", etale: 0.45, force: 0.85, ...o });
  // une flamme (ou une autre planche en boucle) qui accompagne quelque chose qui bouge
  const quiSuit = (nom, suivre, duree, taille, o = {}) => planche(nom, null, { suivre, duree, taille, axe: "ecran", boucle: true, image0: Math.floor(Math.random() * 40), entree: 0.08, sortie: 0.2, ...o });
  // un éclair de Blender tombé du ciel en P (planté au sol), qui crépite le temps de duree
  const foudreEn = (P, taille = 34, duree = 0.45, o = {}) => {
    lumiere(P.clone().add(V3(0, taille * 0.15, 0)), new THREE.Color(0.6, 0.75, 1), 2.2, taille * 1.8, duree + 0.25, { attaque: 0.02 });
    return planche("eclair", P, { taille, duree, image0: Math.floor(Math.random() * 16), vitesse: 1.6, ...o });
  };
  // la lumière d'un coup (un éclat de Blender)
  const eclat = (M, taille = 14, o = {}) => planche("lumiere", M, { taille, axe: "ecran", vitesse: 1.3, ...o });
  // une boule de feu de Blender (plus la fumée qui suit)
  function explosion(M, taille = 20, o = {}) {
    planche("explosion", M, { taille, vitesse: 1.1, ...o });
    lumiere(M, o.teinte ? o.teinte.clone().lerp(new THREE.Color(1, 0.55, 0.2), 0.5) : new THREE.Color(1, 0.55, 0.2), Math.min(3.2, taille / 10), taille * 2.6, 1.3);
    if (!o.sansFumee) plusTard(0.55, () => planche("fumee", M.clone().add(V3(0, taille * 0.18, 0)), { taille: taille * 1.1, teinte: TEINTES.grise, axe: "ecran", force: 0.8 }));
  }
  // ---------- les roches (les éclats des explosions, les plaques du séisme, les météores du magma) ----------
  // une roche : un icosaèdre cabossé (chaque sommet poussé ou rentré, pareil partout où il se répète : pas de trou), à
  // facettes, chaque facette un peu plus claire ou plus sombre ; quelques formes tirées une fois pour toutes
  function geoRoche(graine, detail = 1, bosses = 0.5) {
    const g = new THREE.IcosahedronGeometry(1, detail);
    const p = g.attributes.position;
    const h = (x, y, z, k = 0) => { const v = Math.sin(x * 127.1 + y * 311.7 + z * 74.7 + graine * 19.19 + k * 7.3) * 43758.5453; return v - Math.floor(v); };
    for (let i = 0; i < p.count; i++) {
      const x = Math.round(p.getX(i) * 1e3) / 1e3, y = Math.round(p.getY(i) * 1e3) / 1e3, z = Math.round(p.getZ(i) * 1e3) / 1e3;
      const k = 1 - bosses / 2 + bosses * h(x, y, z);
      p.setXYZ(i, x * k, y * k, z * k);
    }
    g.computeVertexNormals();
    const coul = new Float32Array(p.count * 3);
    for (let f = 0; f < p.count; f += 3) { const v = 0.82 + 0.36 * h(f, f * 0.37, 1, 3); for (let j = 0; j < 9; j++) coul[f * 3 + j] = v; }
    g.setAttribute("color", new THREE.BufferAttribute(coul, 3));
    return g;
  }
  const ROCHES = [];
  const formesRoches = () => { if (!ROCHES.length) for (let k = 0; k < 6; k++) ROCHES.push(geoRoche(k * 3.7 + 1, k < 3 ? 0 : 1, 0.55)); return ROCHES; };
  // la roche (grise et brune, mate) ; la roche en fusion (une croûte noire, des fentes de lave qui brillent : calculées
  // au pixel, comme les écailles du dragon)
  function matEclat() {
    if (!MATS_MOD.roche) MATS_MOD.roche = new THREE.MeshStandardMaterial({ color: new THREE.Color(0.34, 0.29, 0.25), vertexColors: true, roughness: 0.95, metalness: 0, flatShading: true });
    return MATS_MOD.roche;
  }
  const uLave = { value: 2.6 };
  function matRocheChaude() {
    if (MATS_MOD.rocheChaude) return MATS_MOD.rocheChaude;
    const m = new THREE.MeshStandardMaterial({ color: new THREE.Color(0.2, 0.13, 0.1), vertexColors: true, roughness: 0.85, metalness: 0, flatShading: true, emissive: new THREE.Color(0.08, 0.02, 0.005) });
    m.onBeforeCompile = (sh) => {
      sh.uniforms.uLave = uLave;
      sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vPosObjet;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvPosObjet = position;");
      sh.fragmentShader = sh.fragmentShader.replace("#include <common>", `#include <common>
varying vec3 vPosObjet;
uniform float uLave;
float lvH(vec3 p) { p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
float lvBruit(vec3 p) {
  vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(lvH(i), lvH(i + vec3(1.0, 0.0, 0.0)), f.x), mix(lvH(i + vec3(0.0, 1.0, 0.0)), lvH(i + vec3(1.0, 1.0, 0.0)), f.x), f.y),
             mix(mix(lvH(i + vec3(0.0, 0.0, 1.0)), lvH(i + vec3(1.0, 0.0, 1.0)), f.x), mix(lvH(i + vec3(0.0, 1.0, 1.0)), lvH(i + vec3(1.0, 1.0, 1.0)), f.x), f.y), f.z);
}`).replace("#include <emissivemap_fragment>", `#include <emissivemap_fragment>
  {
    float n = lvBruit(vPosObjet * 2.6) * 0.6 + lvBruit(vPosObjet * 6.1 + 3.7) * 0.4;
    float fente = 1.0 - smoothstep(0.0, 0.07, abs(n - 0.5));
    totalEmissiveRadiance += mix(vec3(1.0, 0.3, 0.04), vec3(1.0, 0.75, 0.3), fente * fente) * fente * uLave;
  }`);
    };
    m.customProgramCacheKey = () => "br-roche-lave";
    MATS_MOD.rocheChaude = m;
    return m;
  }
  // des rochers lancés depuis M (des éclats, ou de gros blocs) : en cloche, ils tournent, rebondissent une fois, puis s'enfoncent dans le sol.
  // o.chaudes : la part en fusion (avec une traînée de fumée) ; o.angle : à quel point ils montent ; o.vers : un élan
  // de plus dans une direction ; o.vie : leur durée
  function rochers(M, n, force, taille, o = {}) {
    if (reduit) n = Math.ceil(n / 3);
    const formes = formesRoches();
    for (let k = 0; k < n; k++) {
      const chaude = Boolean(o.chaudes) && Math.random() < o.chaudes;
      const m = new THREE.Mesh(formes[(Math.random() * formes.length) | 0], o.mat || (chaude ? matRocheChaude() : matEclat()));
      const s = taille * (0.35 + Math.random() * 0.9);
      m.scale.set(s * (0.8 + Math.random() * 0.5), s * (0.6 + Math.random() * 0.5), s * (0.8 + Math.random() * 0.5));
      const a = Math.random() * Math.PI * 2, el = (o.angle ?? 0.9) * (0.45 + Math.random() * 0.75);
      const v = force * (0.55 + Math.random() * 0.6);
      const vit = V3(Math.cos(a) * Math.cos(el) * v, Math.sin(el) * v, Math.sin(a) * Math.cos(el) * v);
      if (o.vers) vit.addScaledVector(o.vers, force * 0.6);
      const pos = M.clone().add(V3((Math.random() - 0.5) * taille, Math.random() * taille * 0.5, (Math.random() - 0.5) * taille));
      const axe = V3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize(), q = new THREE.Quaternion();
      let tourne = 3 + Math.random() * 9;
      m.position.copy(pos);
      m.quaternion.setFromAxisAngle(axe, Math.random() * 6);
      scene.add(m);
      const vie = (o.vie ?? 2.2) * (0.8 + Math.random() * 0.4);
      let t0 = 0, rebonds = 0, pose = false;
      if (chaude) quiSuit("fumee", () => m.position, vie * 0.55, s * 3.4, { teinte: TEINTES.sombre, force: 0.5, entree: 0.05, sortie: 0.45 });
      effet(vie, (u) => {
        const t = u * vie, dt = Math.min(0.05, Math.max(0, t - t0));
        t0 = t;
        if (!pose) {
          vit.y -= 30 * dt;
          pos.addScaledVector(vit, dt);
          const y0 = sol(pos.x, pos.z) + s * 0.35;
          if (pos.y < y0) {
            pos.y = y0;
            if (++rebonds > 1 || Math.abs(vit.y) < 5) pose = true;
            else { vit.y = -vit.y * 0.3; vit.x *= 0.45; vit.z *= 0.45; tourne *= 0.5; }
          }
          m.quaternion.premultiply(q.setFromAxisAngle(axe, tourne * dt));
        }
        m.position.copy(pos);
        if (u > 0.75) m.position.y -= ((u - 0.75) / 0.25) * s * 1.3; // (il s'enfonce)
      }, () => scene.remove(m));
    }
  }
  // une plaque de roche (le séisme) : elle sort du sol en P d'un coup et se dresse, penchée (de côté par rapport à dir),
  // tremble, puis se renfonce à la fin (fin : le temps qu'elle met à rentrer)
  function plaque(P, taille, dir, duree, o = {}) {
    const m = new THREE.Mesh(formesRoches()[3 + ((Math.random() * 3) | 0)], matEclat());
    const L = taille * (0.9 + Math.random() * 0.3), H = taille * (0.2 + Math.random() * 0.1), Pr = taille * (0.55 + Math.random() * 0.3);
    m.scale.set(L, H, Pr);
    const lacet = Math.atan2(dir.x, dir.z) + (Math.random() - 0.5) * 0.5;
    const incl = (o.incl ?? 0.85) * (0.6 + Math.random() * 0.55) * (Math.random() < 0.5 ? -1 : 1);
    const y0 = sol(P.x, P.z), haut = taille * (o.haut ?? 0.28), monte = o.monte ?? 0.22, fin = o.fin ?? 0.8;
    m.position.set(P.x, y0 - H * 1.5, P.z);
    scene.add(m);
    effet(duree, (u) => {
      const t = u * duree;
      const v = sort3(Math.min(1, t / monte)), rentre = t > duree - fin ? lisse3((t - (duree - fin)) / fin) : 0;
      const trem = t < monte + 0.6 ? Math.max(0, 1 - (t - monte) / 0.6) * taille * 0.05 : 0;
      m.position.set(P.x + (Math.random() - 0.5) * trem, y0 - H * 1.5 + (H * 1.5 + haut) * v - (haut + taille * 0.5) * rentre, P.z + (Math.random() - 0.5) * trem);
      m.rotation.set(incl * v * (1 - 0.4 * rentre), lacet, (Math.random() - 0.5) * trem * 0.02, "YXZ");
    }, () => scene.remove(m));
  }
  // un météore de lave (le magma) : un rocher en fusion qui suit la cloche de de à a en tournant sur lui-même, avec sa
  // traînée de fumée noire
  function meteore(de, a, duree, arc, taille) {
    const m = new THREE.Mesh(formesRoches()[3 + ((Math.random() * 3) | 0)], matRocheChaude());
    m.scale.set(taille, taille * 0.85, taille * 0.95);
    const axe = V3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize(), q = new THREE.Quaternion();
    const chemin = (u) => { const p = de.clone().lerp(a, u); p.y += arc * 4 * u * (1 - u); return p; };
    m.position.copy(de);
    scene.add(m);
    quiSuit("fumee", (u) => chemin(Math.max(0, u - 0.07)), duree, taille * 4.2, { teinte: TEINTES.sombre, force: 0.75, entree: 0.05, sortie: 0.1 });
    let u0 = 0;
    effet(duree, (u) => { m.position.copy(chemin(u)); m.quaternion.premultiply(q.setFromAxisAngle(axe, (u - u0) * duree * 7)); u0 = u; }, () => scene.remove(m));
  }
  // ---------- la lumière : de grands rayons ----------
  // un rayon : un cône ouvert, éclairé de l'intérieur (plus clair au cœur qu'aux bords, il s'éteint vers le bout, des
  // stries qui filent dessus) ; en lumière (il passe le seuil de la lueur de l'image)
  const geoFaisceau = new THREE.CylinderGeometry(1, 0.08, 1, 20, 1, true).translate(0, 0.5, 0);
  function matFaisceau(couleur) {
    return new THREE.ShaderMaterial({
      uniforms: { uCouleur: { value: couleur.clone() }, uOpacite: { value: 0 }, uT: { value: 0 } },
      vertexShader: `varying float vL; varying vec3 vN; varying vec3 vV;
void main() { vL = uv.y; vec4 mv = modelViewMatrix * vec4(position, 1.0); vV = normalize(-mv.xyz); vN = normalize(normalMatrix * normal); gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `uniform vec3 uCouleur; uniform float uOpacite; uniform float uT; varying float vL; varying vec3 vN; varying vec3 vV;
void main() {
  float bord = pow(abs(dot(normalize(vN), normalize(vV))), 1.5);
  float le = smoothstep(0.0, 0.06, vL) * pow(1.0 - vL, 1.6);
  float stries = 0.7 + 0.3 * sin(vL * 26.0 - uT * 9.0);
  gl_FragColor = vec4(uCouleur * bord * le * stries * uOpacite, 1.0);
}`,
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, toneMapped: false, fog: false,
    });
  }
  // des rayons qui partent de H dans tous les sens : o.bas (0 à 1) les penche vers le sol, o.tourne (rad/s) les fait
  // tourner autour de H ; ils s'allongent en o.monte (s), tiennent, puis s'éteignent en o.sortie
  function faisceaux(H, n, longueur, largeur, couleur, duree, o = {}) {
    if (reduit) n = Math.ceil(n / 2);
    const mat = matFaisceau(couleur), groupe = new THREE.Group(), rs = [];
    groupe.position.copy(H);
    for (let k = 0; k < n; k++) {
      const a = (k / n) * Math.PI * 2 + Math.random() * 0.4, b = (Math.random() - 0.5) * 1.2 - (o.bas ?? 0) * 0.9;
      const dir = V3(Math.cos(a) * Math.cos(b), Math.sin(b), Math.sin(a) * Math.cos(b)).normalize();
      const m = new THREE.Mesh(geoFaisceau, mat);
      m.quaternion.setFromUnitVectors(V3(0, 1, 0), dir);
      m.frustumCulled = false;
      groupe.add(m);
      rs.push({ m, l: longueur * (0.6 + Math.random() * 0.6), w: largeur * (0.6 + Math.random() * 0.7), ph: Math.random() * 6 });
    }
    scene.add(groupe);
    const monte = o.monte ?? 0.3, sortie = o.sortie ?? 0.35;
    effet(duree, (u) => {
      const t = u * duree, v = sort3(Math.min(1, t / monte)), f = t > duree - sortie ? Math.max(0, (duree - t) / sortie) : 1;
      mat.uniforms.uT.value = horloge;
      mat.uniforms.uOpacite.value = (o.force ?? 1) * f * Math.min(1, t / Math.max(0.01, monte * 0.5));
      groupe.rotation.y = (o.tourne ?? 0) * t;
      for (const r of rs) { const p = 1 + 0.12 * Math.sin(horloge * 7 + r.ph); r.m.scale.set(Math.max(0.001, r.w * p), Math.max(0.001, r.l * v), Math.max(0.001, r.w * p)); }
    }, () => { scene.remove(groupe); mat.dispose(); });
  }
  // ---------- les ténèbres : le trou noir et son disque ----------
  // le disque de matière qui tourne autour du trou noir (en lumière : chaud au bord du trou, violet dehors, des bandes
  // qui tournent plus vite près du centre), penché vers la mer (d'où regardent les caméras) ; une boule noire au centre
  // cache la moitié du disque qui passe derrière. Rend { maj(r, opacite), finir() } ; r : le rayon du trou.
  const geoDisqueTrou = new THREE.RingGeometry(0.62, 2.7, 128, 8);
  function disqueTrouNoir(H, c) {
    const mat = new THREE.ShaderMaterial({
      uniforms: { uT: { value: 0 }, uOpacite: { value: 0 }, uChaud: { value: new THREE.Color(1.5, 1.15, 1.6) }, uFroid: { value: c.clone().multiplyScalar(1.1) } },
      vertexShader: `varying vec2 vP; void main() { vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: `uniform float uT; uniform float uOpacite; uniform vec3 uChaud; uniform vec3 uFroid; varying vec2 vP;
float tnH(vec3 p) { p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
float tnBruit(vec3 p) {
  vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(tnH(i), tnH(i + vec3(1.0, 0.0, 0.0)), f.x), mix(tnH(i + vec3(0.0, 1.0, 0.0)), tnH(i + vec3(1.0, 1.0, 0.0)), f.x), f.y),
             mix(mix(tnH(i + vec3(0.0, 0.0, 1.0)), tnH(i + vec3(1.0, 0.0, 1.0)), f.x), mix(tnH(i + vec3(0.0, 1.0, 1.0)), tnH(i + vec3(1.0, 1.0, 1.0)), f.x), f.y), f.z);
}
void main() {
  float r = length(vP), x = clamp((r - 0.62) / (2.7 - 0.62), 0.0, 1.0);
  float a = atan(vP.y, vP.x) + uT * (1.6 / (0.25 + x));
  vec2 cs = vec2(cos(a), sin(a));
  float bandes = tnBruit(vec3(cs * 2.2, x * 7.0)) * 0.6 + tnBruit(vec3(cs * 5.0, x * 19.0 + 3.0)) * 0.4;
  float spirale = 0.5 + 0.5 * sin(a * 3.0 + x * 14.0);
  float i = pow(1.0 - x, 1.7) * (0.45 + 0.75 * bandes) * (0.7 + 0.3 * spirale) * smoothstep(0.0, 0.06, x) * smoothstep(1.0, 0.85, x);
  gl_FragColor = vec4(mix(uFroid, uChaud, pow(1.0 - x, 2.2)) * i * uOpacite, 1.0);
}`,
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, toneMapped: false, fog: false,
    });
    const disque = new THREE.Mesh(geoDisqueTrou, mat);
    disque.rotation.x = -Math.PI / 2;
    disque.renderOrder = 5;
    const pivot = new THREE.Group();
    pivot.position.copy(H);
    const o = versLaMer(H);
    pivot.quaternion.setFromAxisAngle(V3(-o.z, 0, o.x).normalize(), 0.42);
    pivot.add(disque);
    const boule = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 16), new THREE.MeshBasicMaterial({ color: 0x000000, fog: false }));
    boule.position.copy(H);
    scene.add(pivot, boule);
    return {
      maj(r, opacite) {
        mat.uniforms.uT.value = horloge;
        mat.uniforms.uOpacite.value = opacite;
        pivot.scale.setScalar(Math.max(0.001, r));
        boule.scale.setScalar(Math.max(0.001, r * 0.45));
      },
      finir() { scene.remove(pivot, boule); mat.dispose(); boule.geometry.dispose(); boule.material.dispose(); },
    };
  }
  // ---------- la foudre : l'oiseau de tonnerre ----------
  // plusieurs traits de lumière dans une seule forme : remplir(lignes, largeur) la refait (un ruban face à la caméra par
  // ligne de points) sans rien créer de neuf à chaque image
  function traits(max, couleur, opacite) {
    const pos = new Float32Array(max * 6), idx = new Uint32Array(max * 6);
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    g.setIndex(new THREE.BufferAttribute(idx, 1));
    const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: couleur, transparent: true, opacity: opacite, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false, toneMapped: false }));
    m.frustumCulled = false;
    scene.add(m);
    return {
      m,
      remplir(lignes, largeur) {
        let n = 0, ni = 0;
        for (const pts of lignes) {
          for (let i = 0; i < pts.length && n < max; i++, n++) {
            const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)], p = pts[i];
            tan3.subVectors(b, a).normalize();
            vue3.subVectors(camera.position, p).normalize();
            cote3.crossVectors(tan3, vue3).normalize().multiplyScalar((largeur / 2) * (i === pts.length - 1 ? 0.3 : 1));
            pos[n * 6] = p.x - cote3.x; pos[n * 6 + 1] = p.y - cote3.y; pos[n * 6 + 2] = p.z - cote3.z;
            pos[n * 6 + 3] = p.x + cote3.x; pos[n * 6 + 4] = p.y + cote3.y; pos[n * 6 + 5] = p.z + cote3.z;
            if (i > 0) { const q = (n - 1) * 2; idx[ni] = q; idx[ni + 1] = q + 1; idx[ni + 2] = q + 2; idx[ni + 3] = q + 1; idx[ni + 4] = q + 3; idx[ni + 5] = q + 2; ni += 6; }
          }
        }
        g.attributes.position.needsUpdate = true;
        g.index.needsUpdate = true;
        g.setDrawRange(0, ni);
      },
      jeter() { scene.remove(m); g.dispose(); m.material.dispose(); },
    };
  }
  // des voiles de lumière (des éventails de triangles : centre, puis le contour) : les ailes de l'oiseau, pleines
  function voiles(max, couleur, opacite) {
    const pos = new Float32Array(max * 9);
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: couleur, transparent: true, opacity: opacite, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false, toneMapped: false }));
    m.frustumCulled = false;
    scene.add(m);
    return {
      m,
      remplir(eventails) {
        let n = 0;
        for (const [o, ...bord] of eventails) for (let i = 0; i < bord.length - 1 && n < max; i++, n++) pos.set([o.x, o.y, o.z, bord[i].x, bord[i].y, bord[i].z, bord[i + 1].x, bord[i + 1].y, bord[i + 1].z], n * 9);
        g.attributes.position.needsUpdate = true;
        g.setDrawRange(0, n * 3);
      },
      jeter() { scene.remove(m); g.dispose(); m.material.dispose(); },
    };
  }
  // un éclair entre a et b, au hasard fixé par graine (le même pendant quelques images : il ne grésille pas trop vite)
  function zigzagFixe(a, b, ecart, niveaux, graine) {
    let s = (graine * 9301 + 49297) % 233280 || 1;
    const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
    let pts = [a.clone(), b.clone()], e = ecart;
    for (let n = 0; n < niveaux; n++) {
      const nv = [pts[0]];
      for (let i = 0; i < pts.length - 1; i++) {
        const m = pts[i].clone().lerp(pts[i + 1], 0.5);
        m.x += (rnd() - 0.5) * e; m.y += (rnd() - 0.5) * e; m.z += (rnd() - 0.5) * e;
        nv.push(m, pts[i + 1]);
      }
      pts = nv;
      e *= 0.55;
    }
    return pts;
  }
  // l'oiseau de tonnerre (COLÈRE DU CIEL) : un oiseau géant (inventé) fait d'éclairs, qui bat des ailes ; il suit
  // chemin(u) (la tête vers où il va) pendant duree ; taille : son envergure. Rend { pos() }.
  function oiseauTonnerre(chemin, duree, c, taille = 38) {
    const coeur = traits(1600, new THREE.Color(1.5, 1.6, 2), 1), halo = traits(1600, c.clone().multiplyScalar(1.2), 0.55);
    const ailes = voiles(64, c.clone().lerp(new THREE.Color(0.55, 0.75, 1), 0.5), 0.3);
    const lueur = spriteAdd(c, taille * 0.5), oeil = spriteAdd(BLANC, taille * 0.08);
    const M = new THREE.Matrix4(), X = V3(), Y = V3(), Z = V3(), HAUT = V3(0, 1, 0), p = V3(), devant = V3(0, 0, 1);
    const L = (x, y, z) => V3(x * taille, y * taille, z * taille).applyMatrix4(M);
    // (une aile, à droite ; s = -1 pour la gauche) : l'épaule, le coude, le poignet, quatre grandes plumes, le bord de fuite
    const aile = (s, b1, b2) => {
      const rot = (x, y, z, a) => [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a), z];
      const P = (x, y, z, a) => { const [rx, ry, rz] = rot(x, y, z, a); return L(s * rx, ry, rz); };
      const epaule = P(0.05, 0.03, 0.08, 0), coude = P(0.21, 0.05, 0.04, b1), poignet = P(0.35, 0.04, -0.02, b1 + b2 * 0.5);
      const plumes = [[0.52, 0.02, -0.1], [0.5, 0, -0.16], [0.46, -0.01, -0.21], [0.4, -0.01, -0.25]].map(([x, y, z]) => P(x, y, z, b1 + b2));
      const fuite = [poignet, P(0.3, 0, -0.13, b1 + b2 * 0.4), P(0.2, 0, -0.13, b1 * 0.8), P(0.1, 0, -0.1, b1 * 0.3), L(0, 0, -0.08)];
      return { bras: [epaule, coude, poignet], plumes: plumes.map((q) => [poignet, q]), fuite, voile: [P(0.12, 0.02, -0.02, b1 * 0.5), epaule, coude, poignet, ...plumes, ...fuite.slice(1)] };
    };
    let dernierZ = null;
    effet(duree, (u) => {
      p.copy(chemin(u));
      Z.copy(chemin(Math.min(1, u + 0.012))).sub(p);
      if (Z.lengthSq() < 1e-6) Z.copy(dernierZ || devant); else Z.normalize();
      dernierZ = Z.clone();
      X.crossVectors(HAUT, Z); if (X.lengthSq() < 1e-4) X.set(1, 0, 0); X.normalize();
      Y.crossVectors(Z, X).normalize();
      M.makeBasis(X, Y, Z).setPosition(p);
      const t = horloge * 7.5, b1 = 0.55 * Math.sin(t), b2 = 0.4 * Math.sin(t - 0.8);
      const graine = Math.floor(horloge * 18) * 31;
      const lignes = [];
      const fil = (pts, k) => { const out = [pts[0]]; for (let i = 0; i < pts.length - 1; i++) out.push(...zigzagFixe(pts[i], pts[i + 1], pts[i].distanceTo(pts[i + 1]) * 0.22, 3, graine + k * 7 + i).slice(1)); return out; };
      lignes.push(fil([L(0, 0, -0.32), L(0, 0.02, 0), L(0, 0.03, 0.12), L(0, 0.06, 0.2), L(0, 0.08, 0.27), L(0, 0.05, 0.37)], 1));
      for (const [k, x] of [[2, -0.08], [3, 0], [4, 0.08]]) lignes.push(fil([L(0, 0, -0.3), L(x, -0.01, -0.5 + Math.abs(x) * 0.25)], k));
      const eventails = [[L(0, 0.02, 0), L(0, 0, -0.32), L(-0.08, -0.01, -0.48), L(0, -0.01, -0.5), L(0.08, -0.01, -0.48), L(0, 0, -0.32)]];
      for (const [s, k0] of [[1, 10], [-1, 30]]) {
        const a = aile(s, b1, b2);
        lignes.push(fil(a.bras, k0));
        a.plumes.forEach((pl, i) => lignes.push(fil(pl, k0 + 2 + i)));
        lignes.push(fil(a.fuite, k0 + 9));
        eventails.push(a.voile);
      }
      const f = Math.min(1, u * 8) * (u > 0.97 ? (1 - u) / 0.03 : 1);
      coeur.remplir(lignes, taille * 0.016); halo.remplir(lignes, taille * 0.075);
      ailes.remplir(eventails);
      coeur.m.material.opacity = f; halo.m.material.opacity = 0.55 * f * (0.8 + 0.2 * Math.sin(horloge * 40));
      ailes.m.material.opacity = 0.3 * f * (0.85 + 0.15 * Math.sin(horloge * 23));
      lueur.position.copy(L(0, 0.03, 0.05)); lueur.material.opacity = 0.75 * f;
      oeil.position.copy(L(0, 0.09, 0.28)); oeil.material.opacity = f;
    }, () => { coeur.jeter(); halo.jeter(); ailes.jeter(); oter(lueur); oter(oeil); });
    return { pos: () => p.clone() };
  }
  // le dragon : son corps de rubans, et des flammes de Blender tout le long (elles le suivent avec un retard)
  function dragon(chemin, duree, c, taille = 4.2) {
    // (un corps fait de petits pas le long du chemin : il ondule sans angles ; des flammes serrées le couvrent tout du long)
    const suite = chaine(chemin, 48, duree, c, taille, 0.007, true);
    const nf = reduit ? 14 : 32;
    for (let k = 0; k < nf; k++) {
      const f = k / nf, retard = f * 0.336, t = taille * (3.6 - f * 2.5);
      quiSuit("flamme", (u) => suite(u - retard), duree, t, { entree: 0.04 + f * 0.13, sortie: 0.12 });
    }
    // (la tête : deux grandes flammes et un cœur blanc, et la fumée qu'il laisse en volant)
    quiSuit("flamme", (u) => suite(u + 0.004).add(V3(0, taille * 0.4, 0)), duree, taille * 5, { entree: 0.03, sortie: 0.1 });
    quiSuit("flamme", (u) => suite(u - 0.01).add(V3(0, -taille * 0.3, 0)), duree, taille * 4.2, { entree: 0.03, sortie: 0.1, rot: Math.PI });
    for (let k = 0; k < 6; k++) plusTard(duree * (0.15 + k * 0.12), () => planche("fumee", suite(0.15 + k * 0.12 - 0.1), { taille: taille * 4, teinte: TEINTES.sombre, axe: "ecran", force: 0.55 }));
    return suite;
  }
  // le vrai dragon de feu (le modèle de Blender, modeles/battle/attaques/dragon.glb) : sa tête dont la mâchoire s'ouvre,
  // des anneaux posés à pas réguliers le long du chemin (il sort du poing anneau par anneau, ondule, et à la fin son
  // corps s'engouffre dans le choc), quatre pattes qui rament, la queue à nageoire de flamme. Les fentes de braise de ses
  // écailles brillent (calculées au pixel) ; ce qui brûle (yeux, crinière, barbillons, crête, langue) est en lumière.
  // Rend suite(u) (avec suite.bouche() et suite.regard() pour cracher le feu), ou null sans le modèle.
  const uBraise = { value: 2.2 };
  function matsDragon() {
    if (MATS_MOD.dragon) return;
    const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0.2, side: THREE.DoubleSide, emissive: new THREE.Color(0.05, 0.012, 0.005) });
    m.onBeforeCompile = (s) => {
      s.uniforms.uBraise = uBraise;
      s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vPosObjet;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvPosObjet = position;");
      s.fragmentShader = s.fragmentShader.replace("#include <common>", `#include <common>
varying vec3 vPosObjet;
uniform float uBraise;
float brH(vec3 p) { p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
float brBruit(vec3 p) {
  vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(brH(i), brH(i + vec3(1.0, 0.0, 0.0)), f.x), mix(brH(i + vec3(0.0, 1.0, 0.0)), brH(i + vec3(1.0, 1.0, 0.0)), f.x), f.y),
             mix(mix(brH(i + vec3(0.0, 0.0, 1.0)), brH(i + vec3(1.0, 0.0, 1.0)), f.x), mix(brH(i + vec3(0.0, 1.0, 1.0)), brH(i + vec3(1.0, 1.0, 1.0)), f.x), f.y), f.z);
}`).replace("#include <emissivemap_fragment>", `#include <emissivemap_fragment>
#ifdef USE_COLOR
  {
    float lumV = max(vColor.r, max(vColor.g, vColor.b));
    float charbon = 1.0 - smoothstep(0.1, 0.17, lumV);
    float n = brBruit(vPosObjet * 3.4) * 0.62 + brBruit(vPosObjet * 7.3 + 4.1) * 0.38;
    float fente = 1.0 - smoothstep(0.0, 0.045, abs(n - 0.5));
    totalEmissiveRadiance += vec3(1.0, 0.34, 0.05) * fente * charbon * uBraise;
    totalEmissiveRadiance += vColor.rgb * smoothstep(0.18, 0.6, vColor.r - vColor.b) * uBraise * 0.7;
  }
#endif`);
    };
    m.customProgramCacheKey = () => "br-dragon-braise";
    MATS_MOD.dragon = m;
    MATS_MOD.dragonFeu = new THREE.MeshBasicMaterial({ vertexColors: true, color: new THREE.Color(2.1, 2.1, 2.1), side: THREE.DoubleSide, toneMapped: false, fog: false });
  }
  function dragonVrai(chemin, duree, c, taille = 3.4, fin = 0.45) {
    const pieces = MODELES.get("dragon");
    if (!pieces) return null;
    const P = {};
    for (const q of pieces) P[q.nom.replace("br_att_dragon_", "")] = q;
    if (!P.tete || !P.anneau || !P.machoire) return null;
    matsDragon();
    const piece = (nom) => {
      const q = P[nom];
      if (!q) return null;
      const m = new THREE.Mesh(q.geo, /^feu_/.test(nom) ? MATS_MOD.dragonFeu : MATS_MOD.dragon);
      m.frustumCulled = false;
      return m;
    };
    const ajouter = (g, ...noms) => { for (const n of noms) { const m = piece(n); if (m) g.add(m); } return g; };
    // le chemin mesuré en longueur (les anneaux gardent leur écart, quelle que soit la vitesse)
    const N = 600, pts = [], cum = [0];
    for (let k = 0; k <= N; k++) pts.push(chemin(k / N));
    for (let k = 1; k <= N; k++) cum.push(cum[k - 1] + pts[k].distanceTo(pts[k - 1]));
    const L = cum[N];
    const enS = (u) => { const f = Math.max(0, Math.min(1, u)) * N, i = Math.min(N - 1, Math.floor(f)); return cum[i] + (cum[i + 1] - cum[i]) * (f - i); };
    const auS = (s, v) => {
      s = Math.max(0, Math.min(L, s));
      let a = 0, b = N;
      while (b - a > 1) { const m = (a + b) >> 1; if (cum[m] <= s) a = m; else b = m; }
      return v.copy(pts[a]).lerp(pts[b], cum[b] > cum[a] ? (s - cum[a]) / (cum[b] - cum[a]) : 0);
    };
    const racine = new THREE.Group();
    scene.add(racine);
    const tete = ajouter(new THREE.Group(), "tete", "feu_tete");
    const mach = ajouter(new THREE.Group(), "machoire", "feu_gueule");
    mach.position.copy(P.machoire.t || V3(0, -0.2, -0.4));
    tete.add(mach);
    tete.visible = false;
    racine.add(tete);
    const NS = petit ? 24 : 36;
    const anneaux = [];
    for (let k = 0; k < NS; k++) {
      const g = ajouter(new THREE.Group(), "anneau", "feu_crete");
      g.visible = false;
      racine.add(g);
      anneaux.push({ g, e: 1 - 0.62 * Math.pow(k / (NS - 1), 1.15), p: V3() });
    }
    // les pattes (accrochées sous deux anneaux ; la gauche est la droite retournée) et la queue (au bout du dernier)
    const pattes = [];
    for (const i of [Math.round(NS * 0.09), Math.round(NS * 0.38)]) {
      for (const cote of [-1, 1]) {
        const g = ajouter(new THREE.Group(), "patte", "griffes");
        g.position.set(cote * 0.38, -0.22, 0);
        g.scale.set(cote, 1, 1);
        anneaux[i].g.add(g);
        pattes.push({ g, d: i * 0.4 + (cote > 0 ? 0 : Math.PI) });
      }
    }
    const queue = ajouter(new THREE.Group(), "queue", "feu_queue");
    queue.position.set(0, 0, 0.5);
    anneaux[NS - 1].g.add(queue);
    // la crinière de flammes de Blender sur la nuque, et deux grandes flammes au-dessus de la tête
    const crin = (off, h) => (u) => auS(enS(u) - off * taille, V3()).add(V3(0, h * taille, 0));
    for (let k = 0; k < (reduit ? 4 : 9); k++) quiSuit("flamme", crin(0.6 + k * 0.85, 0.55 + 0.1 * Math.sin(k)), duree, taille * (3.2 - k * 0.2), { entree: 0.05 + k * 0.01, sortie: 0.08 });
    const T = duree + fin, vitesse = L / duree;
    const dir = V3(), av = V3(), ar = V3(), cible = V3(), lat = V3(), HAUT = V3(0, 1, 0), avant = V3();
    lumiere(chemin(0), new THREE.Color(1, 0.5, 0.15), 2.6, taille * 40, 0.4, { attaque: 0.3, tenue: duree - 0.3, suivre: () => tete.position });
    effet(T, (uu) => {
      const t = uu * T, u = Math.min(1, t / duree);
      const sTete = enS(u) + Math.max(0, t - duree) * vitesse;
      const ph = horloge * 6.5;
      uBraise.value = 2.1 + 0.7 * Math.sin(horloge * 5.3) * Math.sin(horloge * 2.1 + 1);
      // la tête : elle regarde où elle va ; la gueule s'entrouvre en volant et s'ouvre grand quand il plonge
      tete.visible = t < duree;
      if (tete.visible) {
        auS(sTete, tete.position);
        dir.subVectors(auS(sTete + 1.5, av), auS(sTete - 1.5, ar)).normalize();
        tete.lookAt(cible.copy(tete.position).sub(dir)); // (+Z vers l'arrière : le museau, en -Z, devant)
        tete.scale.setScalar(taille);
        mach.rotation.x = -(u > 0.72 ? 0.78 : 0.16 + 0.18 * (0.5 + 0.5 * Math.sin(horloge * 4.2)));
      }
      // les anneaux : posés le long du chemin derrière la tête, ondulant de plus en plus vers la queue ; ils
      // sortent du poing un par un (s < 0) et disparaissent dans le choc (s > L)
      let o = taille * 0.55 * anneaux[0].e, prec = tete.position;
      for (let k = 0; k < NS; k++) {
        const a = anneaux[k], s = sTete - o;
        a.g.visible = s > 0 && s < L;
        if (a.g.visible) {
          auS(s, a.p);
          dir.subVectors(auS(s + 1.5, av), auS(s - 1.5, ar)).normalize();
          lat.crossVectors(dir, HAUT);
          if (lat.lengthSq() < 1e-4) lat.set(1, 0, 0);
          lat.normalize();
          const amp = taille * 0.4 * (0.25 + 0.75 * k / NS);
          a.p.addScaledVector(lat, amp * Math.sin(ph - k * 0.5)).addScaledVector(HAUT, amp * 0.45 * Math.cos(ph * 0.8 - k * 0.42));
          a.g.position.copy(a.p);
          // (il regarde l'anneau de devant : l'ondulation se voit dans le corps)
          avant.subVectors(k === 0 || !anneaux[k - 1].g.visible ? (tete.visible ? prec : a.p.clone().add(dir)) : anneaux[k - 1].p, a.p);
          if (avant.lengthSq() < 1e-6) avant.copy(dir);
          a.g.lookAt(cible.copy(a.p).sub(avant));
          const sortie = Math.min(1, s / (taille * 1.2));
          a.g.scale.setScalar(taille * a.e * (0.35 + 0.65 * sortie));
        }
        o += taille * 0.7 * (a.e + (anneaux[k + 1] ? anneaux[k + 1].e : a.e)) / 2;
      }
      for (const p of pattes) p.g.rotation.x = 0.55 * Math.sin(ph * 0.9 + p.d);
      queue.rotation.y = 0.35 * Math.sin(ph * 1.1);
      // des braises qui tombent de son corps
      if (!reduit && Math.random() < 0.25) { const a = anneaux[Math.floor(Math.random() * NS)]; if (a.g.visible) gerbe(a.p, c, 5, 3, -5, 0.8, taille * 0.35); }
    }, () => scene.remove(racine));
    const suite = (u) => chemin(Math.max(0, Math.min(1, u)));
    suite.regard = () => { const u = Math.min(1, Math.max(0, uDe())); const s = enS(u); return V3().subVectors(auS(s + 1.5, V3()), auS(s - 1.5, V3())).normalize(); };
    suite.bouche = () => { const d = suite.regard(); return tete.position.clone().addScaledVector(d, taille * 2.25).add(V3(0, -taille * 0.25, 0)); };
    const t0 = horloge;
    const uDe = () => (horloge - t0) / duree;
    return suite;
  }

  const FILMS = {
    feu: [
      // POING ARDENT : gros plan, ses poings prennent feu ; le poing part en traînée de flammes et frappe au ralenti
      (x) => {
        const { A, B, c } = x;
        plusTard(0.05, () => { brasier(piedDe(x.pa || x.pb), 3, 2.5, 1.0, 7); flash(A, c, 2, 8, 0.4, 0.8); });
        plusTard(0.5, () => {
          son("feu-jet");
          projectile({ de: A.clone().add(V3(0, 0.5, 0)), a: B, duree: 0.42, couleur: c, taille: 4.2, coeur: new THREE.Color(1, 0.9, 0.5), trainee: 1.4, gravite: -9 });
          quiSuit("flamme", (u) => A.clone().add(V3(0, 0.5, 0)).lerp(B, u), 0.42, 8, { entree: 0.01, sortie: 0.05 });
        });
        plusTard(0.92, () => {
          flash(B, c, 5, 24, 0.7, 1, true, 4); gerbe(B, c, 50, 12, -6, 1.3, 2.4); gerbe(B, new THREE.Color(1, 0.85, 0.3), 24, 9, -4, 1, 1.6); anneau(B.x, B.z, c, 14, 0.8);
          teinter(x.pb, c, 1.4); son("fr-feu"); tremblement = Math.max(tremblement, 0.5); toucher(x);
          explosion(B, 17); brasier(x.P, 4, 3.2, 2.2, 11);
        });
        return { impact: 0.92, plans: [
          { d: 0.5, cam: travelling(deLaMer(A, 15, 3, -4), deLaMer(A, 11, 2.5, -3)), vise: fixe(A), fov: zoom(32, 24), lignes: (u) => 0.5 * u, roulis: fixe(-0.06) },
          { d: 0.42, cam: travelling(deCote(A, B, 17, 4, -6), deCote(A, B, 17, 4, 6)), vise: travelling(A, B), fov: fixe(36), lignes: fixe(0.7) },
          { d: 0.75, cam: travelling(deLaMer(B, 12, 3, 3), deLaMer(B, 17, 4, 4)), vise: fixe(B), fov: zoom(22, 30), tempo: ralenti(0.3, 0.35), voile: eclairBlanc(new THREE.Color(1, 0.6, 0.2), 0.33, 0.12), secousse: decroit(0.9), roulis: fixe(0.05) },
          { d: 0.9, cam: travelling(deLaMer(B, 24, 8, 6), deLaMer(B, 28, 10, 7)), vise: fixe(B), fov: fixe(34) },
        ] };
      },
      // MUR DE FLAMMES : vue d'en haut, un cercle de feu se referme sur lui, la caméra tourne et descend ; tout s'embrase
      (x) => {
        const { B, c } = x;
        const P = x.P;
        plusTard(0.2, () => {
          son("feu-jet");
          colonnes(P, 10, 13, 2.5, 1.45, c, 13, 1.8);
          for (let k = 0; k < 10; k++) {
            const a = (k / 10) * Math.PI * 2;
            quiSuit("flamme", (u) => { const r = 13 - 10.5 * lisse3(Math.min(1, u * 1.15)), aa = a + u * 1.2; const q = V3(P.x + Math.cos(aa) * r, 0, P.z + Math.sin(aa) * r); q.y = sol(q.x, q.z); return q; }, 1.45, 12, { axe: "y" });
          }
        });
        plusTard(1.6, () => {
          flash(B, c, 6, 30, 0.8, 1, true, 5); gerbe(B, c, 70, 15, -7, 1.4, 2.6); anneau(P.x, P.z, c, 22, 0.9); teinter(x.pb, c, 1.5);
          son("fr-feu"); son("explosion-moyenne"); tremblement = Math.max(tremblement, 0.8); toucher(x);
          explosion(B, 24); brasier(P, 8, 6, 2.6, 13); nuages(B.clone().add(V3(0, 6, 0)), 3, 4, TEINTES.sombre, 20);
        });
        return { impact: 1.6, bandes: 1, plans: [
          { d: 0.55, cam: fixe(V3(P.x + 4, P.y + 34, P.z + 4).add(versLaMer(P).multiplyScalar(10))), vise: fixe(P), fov: fixe(40) },
          { d: 1.05, cam: autour(P, 20, 12, -0.6, 0.9), vise: fixe(P.clone().add(V3(0, 4, 0))), fov: zoom(38, 30), lignes: (u) => 0.4 * u, roulis: (u) => 0.12 * u },
          { d: 0.8, cam: travelling(deLaMer(P, 13, 4, -2), deLaMer(P, 18, 6, -2)), vise: fixe(B), fov: zoom(24, 32), tempo: ralenti(0.3, 0.35), voile: eclairBlanc(new THREE.Color(1, 0.55, 0.15), 0.36, 0.12), secousse: decroit(1.1) },
          { d: 1.2, cam: travelling(deLaMer(P, 26, 10, 6), deLaMer(P, 32, 13, 8)), vise: fixe(B), fov: fixe(34) },
        ] };
      },
      // DRAGON DE FEU : le sol s'embrase autour de lui ; un dragon de flammes sort de son poing, monte en spirale, fait
      // le tour du ciel rougi, plonge sur l'autre (la caméra sur sa nuque) ; le choc au ralenti, puis tout brûle
      (x) => {
        const { A, B, c } = x;
        const PA = x.pa ? piedDe(x.pa) : V3(A.x, sol(A.x, A.z), A.z);
        const haut = V3(A.x, A.y + 34, A.z), tourne = V3((A.x + B.x) / 2, A.y + 46, (A.z + B.z) / 2);
        const D0 = 1.6, DD = 4.6; // (le dragon part à 1,6 s et vole 4,6 s)
        const chemin = (u) => {
          if (u < 0.32) { const v = u / 0.32; const p = A.clone().lerp(haut, sort3(v)); p.x += Math.sin(v * 9) * 4 * v; p.z += Math.cos(v * 9) * 4 * v; return p; }
          if (u < 0.74) { const v = (u - 0.32) / 0.42, a = v * Math.PI * 2.1; return V3(tourne.x + Math.cos(a) * 26, tourne.y + Math.sin(v * Math.PI) * 8, tourne.z + Math.sin(a) * 26); }
          const v = (u - 0.74) / 0.26, a1 = Math.PI * 2.1, d0 = V3(tourne.x + Math.cos(a1) * 26, tourne.y, tourne.z + Math.sin(a1) * 26);
          return d0.lerp(B, entre3(v));
        };
        // 1. il serre le poing : le sol s'embrase, des braises montent
        plusTard(0.1, () => { brasier(PA, 6, 4.5, 2.2, 10); gerbe(PA, c, 30, 4, -10, 1.6, 1.4); son("fr-feu"); });
        plusTard(0.8, () => { colonnes(PA, 6, 3, 6, 1.0, c, 10, 1.4); flash(A, new THREE.Color(1, 0.7, 0.3), 4, 16, 0.6, 0.9); });
        // 2. le dragon
        let suite = null;
        const tD = horloge + D0;
        // (le vrai dragon de Blender s'il est là ; sinon le serpent de flammes)
        plusTard(D0, () => { suite = dragonVrai(chemin, DD, c, 3.4) || dragon(chemin, DD, c, 4.6); gerbe(A, c, 50, 12, -8, 1.3, 2.2); explosion(A, 12, { sansFumee: true }); son("dragon-sortie"); });
        // (sa voix : il vole, il rugit avant de plonger, il crache le feu)
        plusTard(D0 + 1.3, () => son("dragon-vol"));
        plusTard(D0 + DD * 0.6, () => son("dragon-rugit"));
        plusTard(D0 + DD * 0.74, () => son("dragon-souffle"));
        // (il crache le feu en plongeant)
        for (let k = 0; k < 14; k++) plusTard(D0 + DD * 0.74 + k * 0.075, () => {
          if (!suite || !suite.bouche) return;
          const b = suite.bouche(), d = suite.regard();
          const vers = b.clone().addScaledVector(d, 28).add(V3((Math.random() - 0.5) * 7, (Math.random() - 0.5) * 5, (Math.random() - 0.5) * 7));
          projectile({ de: b, a: vers, duree: 0.32, couleur: c, taille: 4.2, trainee: 1.3, coeur: new THREE.Color(1, 0.9, 0.55), gravite: -2 });
          if (k % 2 === 0) quiSuit("flamme", (u) => b.clone().lerp(vers, u), 0.32, 9, { entree: 0.05, sortie: 0.3 });
        });
        const tete = (avance = 0) => chemin(Math.max(0, Math.min(1, (horloge - tD) / DD + avance)));
        const nuque = (recul, h) => () => { const p = tete(0), q = tete(0.03), dir = q.clone().sub(p); if (dir.lengthSq() < 1e-6) dir.set(1, 0, 0); dir.normalize(); return p.clone().addScaledVector(dir, -recul).add(V3(0, h, 0)); };
        // (des braises qui tombent du ciel pendant qu'il tourne)
        for (let k = 0; k < 8; k++) plusTard(D0 + 1.6 + k * 0.25, () => gerbe(tete(0), c, 10, 3, -12, 1.2, 1.6));
        // 3. le choc
        const T = D0 + DD; // (il touche)
        plusTard(T, () => {
          explosion(B, 34); plusTard(0.12, () => explosion(B.clone().add(V3(3, 2, -2)), 24, { sansFumee: true })); plusTard(0.25, () => explosion(B.clone().add(V3(-3, 1, 2)), 22));
          colonnes(x.P, 12, 4, 18, 1.4, c, 18, 2.2); anneau(B.x, B.z, c, 38, 1.2); anneau(B.x, B.z, new THREE.Color(1, 0.85, 0.5), 22, 0.8);
          gerbe(B, c, 90, 18, -6, 1.6, 2.8); teinter(x.pb, c, 2.4); son("fr-feu"); son("choc"); son("explosion-grosse"); tremblement = Math.max(tremblement, 1.5); toucher(x);
          brasier(x.P, 12, 9, 3.6, 14);
        });
        plusTard(T + 1.1, () => nuages(B.clone().add(V3(0, 10, 0)), 5, 7, TEINTES.sombre, 26, { etale: 0.8 }));
        return { impact: T, bandes: 1, plans: [
          { d: 0.8, cam: travelling(deLaMer(PA, 9, 1.2, -3), deLaMer(PA, 7.5, 0.8, -2)), vise: fixe(A.clone().add(V3(0, 2, 0))), fov: zoom(44, 34), lignes: (u) => 0.5 * u, roulis: fixe(-0.1) },
          { d: 0.8, cam: autour(PA, 12, 2, -0.5, 0.4), vise: fixe(A.clone().add(V3(0, 3, 0))), fov: fixe(38), voile: (u) => [new THREE.Color(1, 0.5, 0.15), 0.12 * u], secousse: (u) => 0.2 * u },
          { d: 1.4, cam: (u) => deLaMer(A, 16 + 6 * u, -1 + 2 * u, -3), vise: () => tete(0.02), fov: fixe(50), lignes: fixe(0.4), voile: eclairBlanc(new THREE.Color(1, 0.6, 0.2), 0.3, 0.1) },
          { d: 1.9, cam: (u) => deLaMer(tourne, 70 - 8 * u, -18 + 6 * u, 6 * u), vise: (u) => tete(0.01).lerp(tourne, 0.35 * (1 - u)), fov: fixe(52), nuit: (u) => 0.35 * lisse3(u), roulis: (u) => 0.08 * Math.sin(u * 3) },
          { d: 1.3, cam: nuque(26, 9), vise: () => tete(0.07), fov: zoom(44, 54), lignes: fixe(0.8), nuit: fixe(0.35), secousse: fixe(0.35), roulis: fixe(-0.07) },
          { d: 0.95, cam: travelling(deLaMer(B, 15, 3, 5), deLaMer(B, 26, 8, 7)), vise: fixe(B), fov: zoom(24, 36), tempo: ralenti(0.25, 0.4), voile: eclairBlanc(new THREE.Color(1, 0.55, 0.15), 0.55, 0.14), secousse: decroit(1.8), lignes: decroit(0.9, 0.5), nuit: decroit(0.35, 0.5), roulis: (u) => 0.1 * (1 - u) },
          { d: 2.2, cam: travelling(deLaMer(B, 34, 13, 10), deLaMer(B, 48, 22, 16)), vise: fixe(B.clone().add(V3(0, 4, 0))), fov: fixe(38), secousse: decroit(0.3, 0.4) },
        ] };
      },
    ],
    foudre: [
      // DÉCHARGE : la main crépite, un arc saute d'une affiche à l'autre, il reste cloué, parcouru d'étincelles
      (x) => {
        const { A, B, c } = x;
        plusTard(0.1, () => { son("foudre-crepite"); gerbe(A, c, 18, 4, 0, 0.5, 0.9); flash(A, c, 2, 7, 0.4, 0.8); planche("eclair", A, { taille: 9, duree: 0.45, axe: "ecran", rot: 1.6, vitesse: 2 }); });
        plusTard(0.6, () => {
          for (let k = 0; k < 3; k++) plusTard(k * 0.07, () => eclair(A.clone().add(V3(0, 1, 0)), B, c, 0.35));
          flash(B, BLANC, 6, 22, 0.35, 1); gerbe(B, c, 44, 13, 14, 0.8); secouer(x.pb, 1.2, 0.8); teinter(x.pb, c, 1.3, 1.6);
          uCiel.uEclair.value = Math.max(uCiel.uEclair.value, 1.2); son("fr-foudre"); tremblement = Math.max(tremblement, 0.6); toucher(x);
          planche("eclair", B, { taille: 12, duree: 0.9, axe: "ecran", vitesse: 2.2 }); planche("eclair", B, { taille: 10, duree: 0.9, axe: "ecran", rot: Math.PI / 2, vitesse: 2.5, image0: 7 });
          eclat(B, 12, { teinte: new THREE.Color(0.7, 0.85, 1.2) });
        });
        return { impact: 0.6, plans: [
          { d: 0.55, cam: travelling(deLaMer(A, 11, 2, -3), deLaMer(A, 9, 2, -2)), vise: fixe(A), fov: zoom(30, 24), lignes: (u) => 0.3 * u },
          { d: 0.6, cam: fixe(deCote(A, B, 19, 4)), vise: fixe(A.clone().lerp(B, 0.55)), fov: zoom(28, 36, 36, 0.3), tempo: ralenti(0.35, 0.35), voile: eclairBlanc(new THREE.Color(0.7, 0.85, 1), 0.36, 0.14), secousse: decroit(0.6) },
          { d: 0.9, cam: travelling(deLaMer(B, 12, 3, 2), deLaMer(B, 16, 4, 3)), vise: fixe(B), fov: fixe(28), roulis: fixe(0.06) },
        ] };
      },
      // JUGEMENT : contre-plongée sur lui, le doigt vers le ciel qui s'assombrit ; la foudre tombe sur l'autre
      (x) => {
        const { A, B, c } = x;
        if (x.pa) plusTard(0.2, () => { son("foudre-crepite"); gerbe(auDessus(x.pa, 0), c, 20, 5, -2, 0.7); flash(auDessus(x.pa, 0), c, 2, 8, 0.5, 0.8); planche("eclair", auDessus(x.pa, 0), { taille: 8, duree: 0.6, axe: "ecran", vitesse: 2 }); });
        plusTard(0.3, () => { uCiel.uEclair.value = 1.2; nuages(B.clone().add(V3(0, 40, 0)), 7, 18, new THREE.Color(0.5, 0.52, 0.62), 44, { force: 0.5 }); });
        plusTard(1.0, () => {
          const haut = B.clone().add(V3((Math.random() - 0.5) * 8, 60, (Math.random() - 0.5) * 8));
          eclair(haut, B, c, 0.7); plusTard(0.08, () => eclair(haut.clone().add(V3(3, 0, -2)), B, c, 0.5));
          foudreEn(x.P, 46, 0.6); plusTard(0.1, () => foudreEn(x.P, 40, 0.45));
          flash(B, new THREE.Color(0.8, 0.9, 1), 8, 30, 0.5, 1); gerbe(B, c, 60, 16, 16, 0.9); anneau(B.x, B.z, c, 18, 0.8);
          eclat(B, 20, { teinte: new THREE.Color(0.75, 0.88, 1.2) }); nuages(x.P, 3, 3, TEINTES.grise, 14);
          secouer(x.pb, 1.1, 0.9); teinter(x.pb, c, 1.2, 1.6);
          son("fr-foudre"); son("foudre-tonnerre"); tremblement = Math.max(tremblement, 0.9); toucher(x, "duel");
        });
        const S = x.pa ? A : B;
        return { impact: 1.0, bandes: 1, plans: [
          { d: 0.95, cam: travelling(deLaMer(S, 11, -2, -2), deLaMer(S, 10, -2.5, -1)), vise: travelling(S.clone().add(V3(0, 3, 0)), S.clone().add(V3(0, 11, 0))), fov: fixe(50), nuit: (u) => 0.45 * u, roulis: fixe(-0.1) },
          { d: 0.7, cam: fixe(deLaMer(B, 30, 8, 6)), vise: fixe(B.clone().add(V3(0, 8, 0))), fov: zoom(30, 40, 40, 0.15), tempo: ralenti(0.3, 0.35), voile: eclairBlanc(new THREE.Color(0.85, 0.92, 1), 0.54, 0.14), secousse: decroit(1.0), nuit: decroit(0.45, 0.4) },
          { d: 1.0, cam: travelling(deLaMer(B, 12, 3, 3), deLaMer(B, 16, 5, 4)), vise: fixe(B), fov: fixe(28) },
        ] };
      },
      // COLÈRE DU CIEL : il lève le bras, le ciel se ferme et gronde ; la tempête s'abat sur l'île en dizaines d'éclairs ;
      // la caméra tourne dans l'orage ; puis la colonne de foudre finale tombe sur lui, et l'île reste fumante
      (x) => {
        const { A, B, c } = x;
        const M = A.clone().lerp(B, 0.5);
        const ciel = M.clone().add(V3(0, 46, 0));
        // 1. le bras levé, le ciel se ferme (des nuages d'orage sombres au-dessus)
        if (x.pa) plusTard(0.3, () => { gerbe(auDessus(x.pa, 0), c, 30, 6, -2, 1, 1); planche("eclair", auDessus(x.pa, 0), { taille: 10, duree: 1.4, axe: "ecran", vitesse: 2.2 }); });
        plusTard(0.4, () => { uCiel.uEclair.value = 1.4; nuages(ciel, 16, 40, new THREE.Color(0.5, 0.52, 0.62), 60, { force: 0.5, etale: 1.2 }); son("foudre-tonnerre"); });
        for (let k = 0; k < 6; k++) plusTard(0.9 + k * 0.28, () => { uCiel.uEclair.value = Math.max(uCiel.uEclair.value, 0.9 + Math.random() * 0.5); const q = ciel.clone().add(V3((Math.random() - 0.5) * 40, 0, (Math.random() - 0.5) * 40)); flash(q, new THREE.Color(0.7, 0.8, 1), 10, 30, 0.3, 0.7); });
        // l'oiseau de tonnerre : il sort des nuages (derrière l'île), tourne au-dessus d'elle en lançant des éclairs,
        // remonte au-dessus de l'autre, et plonge sur lui : il devient la colonne de foudre finale
        const T = 6.0, TO = 1.5, mer = versLaMer(M), haut0 = M.clone().addScaledVector(mer, -55).add(V3(0, 40, 0));
        const tour = (v) => { const a = Math.atan2(-mer.z, -mer.x) + v * Math.PI * 2.3; return V3(M.x + Math.cos(a) * 24, M.y + 19 + 4 * Math.sin(v * Math.PI * 2), M.z + Math.sin(a) * 24); };
        const auDessusB = B.clone().addScaledVector(versLaMer(B), 8).add(V3(0, 44, 0));
        const vol = (u) => {
          if (u < 0.2) return haut0.clone().lerp(tour(0), lisse3(u / 0.2));
          if (u < 0.76) return tour((u - 0.2) / 0.56);
          if (u < 0.88) return tour(1).lerp(auDessusB, lisse3((u - 0.76) / 0.12));
          return auDessusB.clone().lerp(B, entre3((u - 0.88) / 0.12));
        };
        let oiseau = null;
        plusTard(TO, () => { oiseau = oiseauTonnerre(vol, T - TO, c, 44); son("foudre-oiseau"); uCiel.uEclair.value = 1.6; });
        plusTard(TO + (T - TO) * 0.8, () => son("foudre-oiseau"));
        // 2. la tempête : les éclairs tombent tout autour, de plus en plus près (certains partent de l'oiseau)
        const n = 22;
        for (let k = 0; k < n; k++) plusTard(2.6 + k * 0.13, () => {
          const a = Math.random() * Math.PI * 2, r = 30 - 22 * (k / n) + Math.random() * 6, P = V3(M.x + Math.cos(a) * r, 0, M.z + Math.sin(a) * r);
          P.y = sol(P.x, P.z) + 0.3;
          foudreEn(P, 40 + Math.random() * 16, 0.32 + Math.random() * 0.2);
          if (k % 2 === 0) eclair(oiseau && k % 4 === 0 && k < 18 ? oiseau.pos() : P.clone().add(V3((Math.random() - 0.5) * 6, 55, (Math.random() - 0.5) * 6)), P, c, 0.35);
          if (k % 3 === 0) { anneau(P.x, P.z, c, 6, 0.5); gerbe(P, c, 12, 8, 14, 0.6); nuages(P, 1, 1, TEINTES.grise, 10); son(k % 6 === 3 ? "foudre-tonnerre" : "fr-foudre"); }
          else if (k % 4 === 1) son("foudre-crepite");
          eclat(P.clone().add(V3(0, 1, 0)), 9, { teinte: new THREE.Color(0.7, 0.85, 1.2), vitesse: 2 });
          uCiel.uEclair.value = Math.max(uCiel.uEclair.value, 1.3);
        });
        // 3. la colonne finale
        plusTard(T - 0.35, () => { uCiel.uEclair.value = 1.6; flash(ciel, BLANC, 20, 60, 0.4, 0.8); });
        plusTard(T, () => {
          const hautB = B.clone().add(V3(0, 75, 0));
          for (let k = 0; k < 4; k++) eclair(hautB.clone().add(V3((k - 1.5) * 4, 0, 0)), B, c, 1.0);
          foudreEn(x.P, 80, 0.9, { vitesse: 2.4 }); plusTard(0.05, () => foudreEn(x.P, 70, 0.8, { vitesse: 2.8 })); plusTard(0.1, () => foudreEn(x.P, 60, 0.7, { vitesse: 3 }));
          eclat(B, 46, { teinte: new THREE.Color(0.8, 0.9, 1.3), vitesse: 1 }); explosion(B, 22, { teinte: new THREE.Color(0.75, 0.85, 1.1) });
          flash(B, BLANC, 10, 40, 0.6, 1); gerbe(B, c, 90, 20, 16, 1); anneau(B.x, B.z, c, 34, 1.1); anneau(B.x, B.z, BLANC, 20, 0.7);
          secouer(x.pb, 1.6, 1.3); teinter(x.pb, c, 2, 1.8);
          son("fr-foudre"); son("choc"); son("foudre-tonnerre"); tremblement = Math.max(tremblement, 1.6); toucher(x);
        });
        plusTard(T + 0.9, () => { nuages(x.P, 5, 5, TEINTES.grise, 22, { etale: 0.6 }); for (let k = 0; k < 5; k++) plusTard(k * 0.3, () => planche("eclair", B.clone().add(V3((Math.random() - 0.5) * 4, (Math.random() - 0.5) * 4, 0)), { taille: 8, duree: 0.3, axe: "ecran", rot: Math.random() * 6, vitesse: 3 })); });
        return { impact: T, bandes: 1, plans: [
          { d: 0.9, cam: travelling(deLaMer(A, 10, -1.5, -2), deLaMer(A, 9, -2, -1)), vise: travelling(A.clone().add(V3(0, 3, 0)), A.clone().add(V3(0, 12, 0))), fov: fixe(48), nuit: (u) => 0.3 * u, roulis: fixe(-0.1) },
          { d: 1.6, cam: travelling(deLaMer(M, 74, 20, -4), deLaMer(M, 62, 26, 6)), vise: fixe(ciel.clone().add(V3(0, -14, 0))), fov: fixe(46), nuit: (u) => 0.3 + 0.35 * u, secousse: (u) => 0.2 * u },
          { d: 2.2, cam: autour(M, 40, 10, -0.7, 0.6), vise: fixe(M.clone().add(V3(0, 10, 0))), fov: fixe(44), nuit: fixe(0.65), secousse: fixe(0.4), lignes: fixe(0.25), roulis: (u) => -0.08 + 0.16 * u },
          { d: 1.3, cam: travelling(deLaMer(B, 22, 1, -6), deLaMer(B, 16, 0.5, -3)), vise: fixe(B.clone().add(V3(0, 10, 0))), fov: zoom(40, 50), nuit: fixe(0.65), secousse: fixe(0.5), lignes: (u) => 0.5 * u },
          { d: 1.0, cam: travelling(deLaMer(B, 13, 2, 3), deLaMer(B, 24, 6, 4)), vise: fixe(B.clone().add(V3(0, 3, 0))), fov: zoom(24, 36), tempo: ralenti(0.25, 0.4), voile: eclairBlanc(BLANC, 0.7, 0.16), secousse: decroit(1.8), nuit: (u) => 0.65 * (1 - u), lignes: decroit(0.9, 0.5) },
          { d: 2.0, cam: travelling(deLaMer(B, 36, 12, 8), deLaMer(B, 46, 16, 12)), vise: fixe(B), fov: fixe(36), secousse: decroit(0.25, 0.5) },
        ] };
      },
    ],
    explosion: [
      // DÉTONATION : il fonce, son poing touche, tout explose au ralenti
      (x) => {
        const { A, B } = x;
        if (x.pa && x.pb && x.pa.etat === "debout" && !x.combat) x.pa.elan = { x: x.pb.groupe.position.x, z: x.pb.groupe.position.z, t0: horloge + 0.05 };
        plusTard(0.5, () => { bouleDeFeu(B, 0.8); explosion(B, 22); rochers(B, 9, 20, 1.6, { chaudes: 0.35 }); teinter(x.pb, new THREE.Color(1, 0.4, 0.1), 1.4); son("fr-explosion"); son("explosion-moyenne"); toucher(x); });
        return { impact: 0.5, plans: [
          { d: 0.5, cam: travelling(deCote(A, B, 16, 3, -8), deCote(A, B, 14, 3, 2)), vise: travelling(A, B), fov: fixe(34), lignes: (u) => 0.6 * u },
          { d: 0.85, cam: travelling(deLaMer(B, 13, 3, -3), deLaMer(B, 20, 5, -4)), vise: fixe(B), fov: zoom(22, 30), tempo: ralenti(0.3, 0.35), voile: eclairBlanc(new THREE.Color(1, 0.7, 0.3), 0.45, 0.12), secousse: decroit(1.2), roulis: fixe(-0.07) },
          { d: 0.9, cam: travelling(deLaMer(B, 26, 9, -6), deLaMer(B, 30, 11, -7)), vise: fixe(B), fov: fixe(34) },
        ] };
      },
      // BOUM : celui qui tombe gonfle, rougeoie… et explose sur son vainqueur
      (x) => {
        const { A, B } = x;
        const C0 = x.pa ? auMilieu(x.pa).add(V3(0, -1.5, 0)) : A;
        // (une boule rouge qui gonfle par-dessus son affiche, même derrière les palmiers)
        const boule = spriteAdd(new THREE.Color(1, 0.3, 0.08), 3);
        boule.material.depthTest = false; boule.renderOrder = 5;
        effet(1.05, (u) => { boule.position.copy(C0); boule.scale.setScalar(3 + u * u * 13 + Math.sin(u * 60) * 0.8 * u); boule.material.opacity = 0.65 + 0.35 * Math.sin(u * 50); }, () => oter(boule));
        plusTard(0.3, () => quiSuit("flamme", () => C0.clone().add(V3(0, 2, 0)), 0.75, 7, { teinte: new THREE.Color(1, 0.5, 0.3) }));
        plusTard(1.05, () => {
          bouleDeFeu(C0, 1.6); explosion(C0, 34); plusTard(0.15, () => explosion(C0.clone().add(V3(2, 3, 0)), 22, { sansFumee: true }));
          rochers(C0, 16, 26, 2, { chaudes: 0.4, angle: 1.1 });
          if (x.pb) teinter(x.pb, new THREE.Color(1, 0.4, 0.1), 1.5); son("fr-explosion"); son("choc"); son("explosion-grosse"); tremblement = Math.max(tremblement, 1.4); if (x.pb && x.pa) repousse(x.pb, x.pa, 5); toucher(x);
        });
        return { impact: 1.05, bandes: 1, plans: [
          { d: 1.05, cam: travelling(deLaMer(C0, 14, 3, -3), deLaMer(C0, 9, 2, -2), entre3), vise: fixe(C0), fov: zoom(32, 26, 22, 0.6), lignes: (u) => 0.7 * u, voile: (u) => [new THREE.Color(1, 0.2, 0.05), 0.25 * u * (0.6 + 0.4 * Math.sin(u * 40))] },
          { d: 0.95, cam: travelling(deLaMer(C0, 20, 5, 0), deLaMer(C0, 32, 11, 4), sort3), vise: fixe(C0.clone().lerp(B, 0.4)), fov: fixe(42), tempo: ralenti(0.3, 0.35), voile: eclairBlanc(BLANC, 0.6, 0.14), secousse: decroit(1.8) },
          { d: 1.0, cam: fixe(deLaMer(C0, 34, 12, 4)), vise: fixe(C0), fov: fixe(38) },
        ] };
      },
      // BOMBARDEMENT : il frappe le sol ; une rangée d'explosions remonte la plage jusqu'à l'autre (la caméra court à
      // côté) ; le dernier pas est un champignon de feu ; il reste un nuage noir sur la plage
      (x) => {
        const { A, B, c } = x;
        const PA = x.pa ? piedDe(x.pa) : V3(A.x, sol(A.x, A.z), A.z);
        plusTard(0.5, () => { explosion(PA.clone().add(V3(0, 1, 0)), 12, { sansFumee: true }); gerbe(PA, c, 30, 10, 14, 1); son("fr-explosion"); tremblement = Math.max(tremblement, 0.5); });
        const n = 12, T0 = 1.3, pas = 0.26;
        const ba = V3(A.x - B.x, 0, A.z - B.z); if (ba.lengthSq() < 1) ba.copy(versLaMer(B)).multiplyScalar(-1); ba.normalize();
        const D0 = B.clone().addScaledVector(ba, Math.max(26, A.distanceTo(B) + 6)); // (la rangée part d'ici)
        for (let k = 0; k < n; k++) plusTard(T0 + k * pas, () => {
          const P = D0.clone().lerp(B, (k + 1) / (n + 1.6)); P.x += (Math.random() - 0.5) * 5; P.z += (Math.random() - 0.5) * 5; P.y = sol(P.x, P.z) + 2;
          explosion(P, 16 + k * 0.9, { sansFumee: k % 2 === 1 }); bouleDeFeu(P, 0.35 + k * 0.03);
          rochers(P, 5 + Math.floor(k / 3), 18 + k, 1.4 + k * 0.05, { chaudes: 0.3 });
          if (k % 2 === 0) son("fr-explosion");
          else if (k % 4 === 3) son("explosion-moyenne");
          tremblement = Math.max(tremblement, 0.6);
        });
        const T = T0 + n * pas + 0.35;
        plusTard(T, () => {
          bouleDeFeu(B, 1.6); explosion(B, 42); plusTard(0.12, () => explosion(B.clone().add(V3(0, 7, 0)), 34, { sansFumee: true })); plusTard(0.3, () => explosion(B.clone().add(V3(0, 15, 0)), 28));
          // (les rochers : beaucoup d'éclats, et quelques gros blocs en fusion qui montent haut)
          rochers(B, 22, 30, 1.9, { chaudes: 0.35, angle: 1.15 }); rochers(B, 4, 34, 3, { chaudes: 0.7, angle: 1.3, vie: 2.8 });
          anneau(B.x, B.z, c, 40, 1.2); teinter(x.pb, new THREE.Color(1, 0.4, 0.1), 2); son("choc"); son("fr-explosion"); son("explosion-grosse"); tremblement = Math.max(tremblement, 1.7); toucher(x);
        });
        plusTard(T + 0.9, () => { nuages(B.clone().add(V3(0, 16, 0)), 5, 6, TEINTES.sombre, 30, { etale: 0.8 }); nuages(x.P, 4, 8, TEINTES.grise, 18); });
        const front = (u) => { const p = D0.clone().lerp(B, Math.min(1, u)); p.y = sol(p.x, p.z) + 3; return p; };
        return { impact: T, bandes: 1, plans: [
          { d: 0.75, cam: travelling(deLaMer(A, 10, 2, -2), deLaMer(A, 12, 3, -3)), vise: fixe(A.clone().add(V3(0, 3, 0))), fov: zoom(34, 26), roulis: fixe(0.08) },
          { d: 0.55, cam: fixe(deCote(D0, B, 40, 18, -12)), vise: fixe(D0.clone().lerp(B, 0.3)), fov: fixe(42), secousse: decroit(0.6) },
          { d: n * pas, cam: (u) => deCote(front(0.05 + u * 0.8), B, 30, 12, -8), vise: (u) => front(0.12 + u * 0.82), fov: fixe(44), secousse: fixe(0.6), lignes: fixe(0.45) },
          { d: 0.35, cam: travelling(deLaMer(B, 30, 3, -8), deLaMer(B, 22, 2, -5)), vise: fixe(B.clone().add(V3(0, 4, 0))), fov: fixe(36), lignes: fixe(0.6) },
          { d: 1.0, cam: travelling(deLaMer(B, 18, 4, 4), deLaMer(B, 34, 12, 8)), vise: fixe(B.clone().add(V3(0, 6, 0))), fov: zoom(26, 40), tempo: ralenti(0.25, 0.4), voile: eclairBlanc(new THREE.Color(1, 0.75, 0.4), 0.6, 0.14), secousse: decroit(2) },
          { d: 2.0, cam: travelling(deLaMer(B, 44, 18, 10), deLaMer(B, 56, 26, 14)), vise: fixe(B.clone().add(V3(0, 12, 0))), fov: fixe(38), secousse: decroit(0.4, 0.5) },
        ] };
      },
    ],
    caoutchouc: [
      // CATAPULTE : il s'étire en arrière, son bras part jusqu'au bout de la plage et revient en plein dessus
      (x) => {
        const { A, B, c } = x;
        const pa = x.pa;
        son("caoutchouc-etire");
        if (pa) effet(0.55, (u) => { pa.tete.scale.set(1 - 0.3 * u, 1 + 0.35 * u, 1); }, () => effet(0.25, (u) => pa.tete.scale.set(0.7 + 0.3 * u, 1.35 - 0.35 * u, 1), () => pa.tete.scale.set(1, 1, 1)));
        let bras = null;
        const poing = spriteAdd(c, 0);
        // (le poing de Blender au bout du bras, s'il est là)
        const vrai = poingMesh(c), dirAB = B.clone().sub(A).normalize(), arriere = V3();
        if (vrai) { vrai.visible = false; scene.add(vrai); }
        effet(1.0, (u) => {
          if (u < 0.55) return;
          const v = u < 0.75 ? (u - 0.55) / 0.2 : 1 - (u - 0.75) / 0.25;
          const bout = A.clone().lerp(B, sort3(Math.max(0, v)));
          if (bras) jeter(bras);
          bras = ruban([A.clone(), A.clone().lerp(bout, 0.5).add(V3(0, 1.2 * Math.sin(v * 3), 0)), bout], 1.1, c, 0.95);
          poing.position.copy(bout); poing.scale.setScalar(vrai ? 2 : 3.4);
          if (vrai) { vrai.visible = true; vrai.position.copy(bout); vrai.lookAt(arriere.copy(bout).sub(dirAB)); vrai.scale.setScalar(1.9); }
        }, () => { if (bras) jeter(bras); oter(poing); if (vrai) scene.remove(vrai); });
        plusTard(0.75, () => {
          anneau(B.x, B.z, c, 12, 0.6); gerbe(B, c, 30, 11, 12, 0.8); flash(B, BLANC, 4, 16, 0.35, 0.9); secouer(x.pb, 0.7, 0.8);
          eclat(B, 13, { vitesse: 1.8 }); nuages(x.P, 2, 2, TEINTES.poussiere, 9);
          son("fr-caoutchouc"); son("caoutchouc-poing"); tremblement = Math.max(tremblement, 0.6); toucher(x);
        });
        return { impact: 0.75, plans: [
          { d: 0.55, cam: travelling(deLaMer(A, 12, 2, -3), deLaMer(A, 10, 2, -2)), vise: fixe(A), fov: zoom(32, 26), roulis: fixe(-0.08) },
          { d: 0.2, cam: travelling(deCote(A, B, 14, 3, -7), deCote(A, B, 14, 3, 7), entre3), vise: travelling(A, B, entre3), fov: fixe(38), lignes: fixe(0.8) },
          { d: 0.8, cam: travelling(deLaMer(B, 12, 3, 3), deLaMer(B, 17, 4, 4)), vise: fixe(B), fov: zoom(22, 30), tempo: ralenti(0.35, 0.35), voile: eclairBlanc(BLANC, 0.3, 0.14), secousse: decroit(0.8) },
          { d: 0.7, cam: fixe(deLaMer(B, 24, 8, 6)), vise: fixe(B), fov: fixe(34) },
        ] };
      },
      // REBOND : le coup arrive sur lui… son affiche s'étire comme un élastique, et renvoie tout à l'envoyeur
      (x) => {
        const { A, B, c } = x;
        const pa = x.pa, pb = x.pb;
        if (!pb) return null;
        if (pa && pa.etat === "debout") pa.elan = { x: pb.pos.x, z: pb.pos.z, t0: horloge + 0.1 };
        const coup = spriteAdd(BLANC, 0);
        effet(1.3, (u) => {
          let p;
          if (u < 0.35) p = A.clone().lerp(B, u / 0.35);
          else if (u < 0.55) p = B.clone();
          else p = B.clone().lerp(A, (u - 0.55) / 0.45).add(V3(0, Math.sin(((u - 0.55) / 0.45) * Math.PI) * 4, 0));
          coup.position.copy(p); coup.scale.setScalar(u < 0.35 || u > 0.55 ? 3 : 1.5);
        }, () => oter(coup));
        plusTard(0.45, () => son("caoutchouc-etire"));
        plusTard(0.45, () => effet(1.1, (u) => { if (pb.etat !== "debout") return; const k = Math.exp(-u * 4) * Math.sin(u * 22); pb.tete.scale.set(1 - k * 0.45, 1 + k * 0.9, 1); }, () => pb.tete.scale.set(1, 1, 1)));
        plusTard(0.5, () => { anneau(B.x, B.z, c, 10, 0.6); eclat(B, 9, { vitesse: 2 }); son("fr-caoutchouc"); });
        plusTard(1.3, () => { son("caoutchouc-poing"); if (pa && pa.etat === "debout") { gerbe(A, BLANC, 24, 10, 12, 0.7); eclat(A, 12, { vitesse: 1.8 }); repousse(pa, pb, 6); pa.saut = horloge; } flotter("🎈 REBOND", auDessus(pb, 2), "rose"); });
        return { impact: 1.3, plans: [
          { d: 0.45, cam: travelling(deLaMer(B, 14, 3, 3), deLaMer(B, 11, 2.5, 2)), vise: fixe(B), fov: fixe(30) },
          { d: 0.65, cam: autour(B, 12, 3, 0.3, -0.4), vise: fixe(B.clone().add(V3(0, 1, 0))), fov: zoom(24, 30, 32, 0.3), tempo: ralenti(0.3, 0.35), lignes: (u) => 0.4 * (1 - u) },
          { d: 0.4, cam: travelling(deCote(B, A, 16, 4, 4), deCote(B, A, 16, 4, -4)), vise: travelling(B, A), fov: fixe(36), lignes: fixe(0.6) },
          { d: 0.8, cam: fixe(deLaMer(A, 20, 6, -4)), vise: fixe(A), fov: zoom(26, 32), secousse: decroit(0.6) },
        ] };
      },
      // PLUIE DE POINGS : il tend le bras en arrière comme un ressort ; des dizaines de poings en rafale (la caméra tout
      // près, chaque coup claque) ; il recule pour le dernier, énorme, qui emporte tout dans un nuage de poussière
      (x) => {
        const { A, B, c } = x;
        const pa = x.pa;
        if (pa) effet(1.0, (u) => { pa.tete.scale.set(1 - 0.25 * u, 1 + 0.3 * u, 1); }, () => pa.tete.scale.set(1, 1, 1));
        plusTard(0.2, () => { anneau(A.x, A.z, c, 8, 0.6); son("fr-caoutchouc"); son("caoutchouc-etire"); });
        const n = 44, T0 = 1.1, pas = 0.065;
        for (let k = 0; k < n; k++) plusTard(T0 + k * pas, () => {
          const cible = B.clone().add(V3((Math.random() - 0.5) * 4, (Math.random() - 0.5) * 4, (Math.random() - 0.5) * 3));
          const de = A.clone().add(V3((Math.random() - 0.5) * 2, (Math.random() - 0.3) * 2, 0));
          const auBout = () => { flash(cible, BLANC, 1, 5, 0.18, 0.8); if (k % 3 === 0) eclat(cible, 6 + Math.random() * 3, { vitesse: 2.4 }); if (k % 4 === 0) son("fr-caoutchouc"); else if (k % 4 === 2) son("caoutchouc-poing"); };
          // (de vrais poings, faits dans Blender ; sinon, des traits de couleur)
          if (!poingVolant(de, cible, 0.16, 1.4 + Math.random() * 0.7, c, auBout)) projectile({ de, a: cible, duree: 0.16, couleur: c, taille: 2.4, trainee: 0.4, coeur: new THREE.Color(1, 0.8, 0.7), auBout });
        });
        plusTard(T0 + 0.1, () => secouer(x.pb, n * pas + 0.4, 1));
        const T1 = T0 + n * pas + 0.5; // (le grand coup)
        plusTard(T1 - 0.45, () => { son("caoutchouc-etire"); if (pa) effet(0.45, (u) => pa.tete.scale.set(1 - 0.35 * u, 1 + 0.4 * u, 1), () => pa.tete.scale.set(1, 1, 1)); flash(A, c, 3, 12, 0.45, 0.9); });
        // (le dernier : un poing géant qui gonfle au bout de son bras, puis part ; sans le modèle, l'ancien coup)
        let geant = false;
        plusTard(T1 - 0.45, () => { geant = poingGeant(A.clone().add(V3(0, 1, 0)), B, c, { gonfle: 0.45, vol: 0.14, taille: 12 }); });
        plusTard(T1, () => {
          if (!geant) { projectile({ de: A.clone().add(V3(0, 1, 0)), a: B, duree: 0.14, couleur: c, taille: 8, trainee: 1.4 }); poingVolant(A.clone().add(V3(0, 1, 0)), B, 0.14, 5.5, c); }
          else gerbe(A.clone().add(V3(0, 2, 0)), BLANC, 20, 10, 8, 0.6);
          plusTard(0.14, () => {
            flash(B, BLANC, 8, 34, 0.5, 1); anneau(B.x, B.z, c, 30, 0.9); anneau(B.x, B.z, BLANC, 18, 0.6); gerbe(B, c, 70, 18, 12, 1);
            eclat(B, 30, { vitesse: 1.2 }); nuages(x.P, 6, 6, TEINTES.poussiere, 20, { etale: 0.5 }); nuages(B, 2, 2, TEINTES.poussiere, 22);
            son("choc"); son("fr-caoutchouc"); son("caoutchouc-poing"); tremblement = Math.max(tremblement, 1.4); toucher(x);
          });
        });
        return { impact: T1 + 0.14, bandes: 1, plans: [
          { d: 0.55, cam: travelling(deLaMer(A, 11, 2, -2), deLaMer(A, 9, 1.5, -1.5)), vise: fixe(A), fov: zoom(34, 26), lignes: (u) => 0.4 * u, roulis: fixe(-0.1) },
          { d: 0.55, cam: autour(A, 10, 2, 0.3, -0.3), vise: fixe(A), fov: fixe(28), voile: (u) => [c, 0.1 * u] },
          { d: n * pas * 0.55, cam: (u) => deCote(A, B, 11, 3, 4 + Math.sin(u * 30) * 0.4), vise: fixe(B), fov: fixe(30), secousse: fixe(0.45), lignes: fixe(0.75), roulis: (u) => 0.08 * Math.sin(u * 9) },
          { d: n * pas * 0.45 - 0.1, cam: (u) => deLaMer(B, 9 + 2 * u, 2, 2 + Math.sin(u * 40) * 0.3), vise: fixe(B), fov: fixe(26), secousse: fixe(0.6), lignes: fixe(0.8), roulis: (u) => -0.06 * Math.sin(u * 11) },
          { d: 0.6, cam: travelling(deCote(A, B, 30, 7, -5), deCote(A, B, 27, 6, -3)), vise: fixe(A.clone().lerp(B, 0.3).add(V3(0, 3, 0))), fov: fixe(42), lignes: (u) => 0.5 * u, secousse: (u) => 0.3 * u },
          { d: 0.95, cam: travelling(deLaMer(B, 11, 2.5, 2), deLaMer(B, 26, 7, 4)), vise: fixe(B), fov: zoom(22, 34), tempo: ralenti(0.25, 0.4), voile: eclairBlanc(BLANC, 0.6, 0.14), secousse: decroit(1.6) },
          { d: 1.7, cam: travelling(deLaMer(B, 32, 11, 6), deLaMer(B, 40, 15, 8)), vise: fixe(B), fov: fixe(36) },
        ] };
      },
    ],
    tenebres: [
      // ABÎME : l'ombre sous lui s'ouvre, noire, bordée de violet ; il s'y enfonce dans une fumée sombre
      (x) => {
        const { A, B, c } = x;
        const P = x.P;
        plusTard(0.15, () => { son("tenebres-aspire"); disque(A.x, A.z, 5, new THREE.Color(0, 0, 0), 1.8, false, 0.85); nuages(piedDe(x.pa || x.pb), 2, 2, TEINTES.nuit, 10); });
        plusTard(0.5, () => {
          disque(P.x, P.z, 8.5, new THREE.Color(0, 0, 0), 1.9, false, 0.95);
          anneau(P.x, P.z, c, 10, 1.2);
          for (let k = 0; k < 5; k++) plusTard(k * 0.12, () => gerbe(P.clone().add(V3(0, 1, 0)), c, 12, 4, -6, 0.9, 1.3));
          nuages(P, 5, 4, TEINTES.nuit, 16, { etale: 0.6 });
          teinter(x.pb, new THREE.Color(0.25, 0.05, 0.45), 1.6, 0.05);
        });
        plusTard(1.05, () => { flash(B, c, 3, 16, 0.5, 0.9); eclat(B, 12, { teinte: TEINTES.violet }); son("fr-tenebres"); son("tenebres-coup"); toucher(x); });
        return { impact: 1.05, plans: [
          { d: 0.5, cam: travelling(deLaMer(A, 11, 3, -3), deLaMer(A, 10, 2, -2)), vise: fixe(A), fov: fixe(30), nuit: (u) => 0.25 * u },
          { d: 0.95, cam: travelling(V3(P.x, P.y + 22, P.z).add(versLaMer(P).multiplyScalar(9)), V3(P.x, P.y + 15, P.z).add(versLaMer(P).multiplyScalar(11))), vise: fixe(P), fov: zoom(34, 28, 26, 0.3), tempo: ralenti(0.45, 0.35), nuit: fixe(0.3), roulis: (u) => 0.15 * u },
          { d: 0.9, cam: fixe(deLaMer(P, 18, 6, 4)), vise: fixe(B), fov: fixe(32), nuit: decroit(0.3) },
        ] };
      },
      // TROU NOIR : un trou noir s'ouvre entre eux ; la caméra recule pendant que le cadre se resserre (le vertige)
      (x) => {
        const { A, B } = x;
        if (x.pb) evtTrouNoir(x.pa, x.pb);
        const M = A.clone().lerp(B, 0.5);
        const o = versLaMer(M);
        plusTard(0.3, () => nuages(M, 6, 6, TEINTES.nuit, 18, { etale: 0.9 }));
        // (le trou noir avale l'air, puis frappe)
        plusTard(0.1, () => son("tenebres-aspire"));
        plusTard(1.2, () => son("fr-tenebres"));
        plusTard(1.8, () => son("tenebres-coup"));
        return { impact: 1.8, bandes: 1, plans: [
          { d: 1.7, cam: (u) => M.clone().addScaledVector(o, 12 + 30 * lisse3(u)).add(V3(0, 3 + 5 * u, 0)), vise: fixe(M), fov: (u) => 62 - 40 * lisse3(u), roulis: (u) => 0.18 * u, nuit: (u) => 0.4 * Math.min(1, u * 3), lignes: (u) => 0.35 * Math.sin(u * Math.PI) },
          { d: 0.9, cam: fixe(M.clone().addScaledVector(o, 42).add(V3(0, 9, 0))), vise: fixe(M), fov: fixe(28), voile: eclairBlanc(new THREE.Color(0.6, 0.3, 1), 0.3, 0.14), nuit: decroit(0.4) },
        ] };
      },
      // NUIT ÉTERNELLE : la nuit tombe sur l'île ; des ténèbres montent de partout et tournent vers lui ; tout ce qui brille
      // est aspiré dans le trou noir qui grossit au-dessus de lui ; puis tout implose, et la lumière revient lentement
      (x) => {
        const { A, B, c } = x;
        const H = A.clone().add(V3(0, 11, 0));
        const M = A.clone().lerp(B, 0.5);
        const DUR = 5.5, T = 6.4; // (le trou noir vit 5,5 s à partir de 0,9 s : jusqu'à l'implosion, à 6,4 s)
        const coeur = new THREE.Sprite(new THREE.SpriteMaterial({ map: texRond, color: 0x000000, transparent: true, opacity: 0, depthWrite: false, fog: false }));
        const bord = new THREE.Sprite(new THREE.SpriteMaterial({ map: texAnneauNoir, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, toneMapped: false }));
        coeur.position.copy(H); bord.position.copy(H); coeur.renderOrder = 3; bord.renderOrder = 4;
        scene.add(coeur, bord);
        const grains = [];
        for (let k = 0; k < (reduit ? 10 : 90); k++) {
          const s = spriteAdd(Math.random() < 0.4 ? BLANC : c, 0.6 + Math.random() * 0.8);
          const a = Math.random() * Math.PI * 2, r = 15 + Math.random() * 45;
          s.userData = { d: V3(Math.cos(a) * r, (Math.random() - 0.2) * 22, Math.sin(a) * r), t: Math.random() * 0.5 };
          s.material.opacity = 0;
          grains.push(s);
        }
        let trou = null; // (le disque qui tourne autour du trou)
        plusTard(0.9, () => effet(DUR, (u) => {
          const g = u < 0.25 ? u / 0.25 : u < 0.92 ? 1 + 0.25 * (u - 0.25) : (1.17) * (1 - (u - 0.92) / 0.08);
          const r = 2 + 7 * g * (1 + 0.05 * Math.sin(u * 60));
          if (!trou) trou = disqueTrouNoir(H, c);
          trou.maj(r, Math.min(1, g * 1.2) * (u > 0.92 ? 1 - (u - 0.92) / 0.08 : 1));
          coeur.scale.setScalar(r * 1.3); coeur.material.opacity = 0.97 * Math.min(1, g);
          bord.scale.setScalar(r * 2.5); bord.material.opacity = Math.min(1, g); bord.material.rotation = u * 16;
          for (const s of grains) {
            const v = Math.max(0, Math.min(1, (u - 0.12 - s.userData.t) / 0.55));
            s.position.copy(H).addScaledVector(s.userData.d, (1 - v) ** 1.6);
            s.material.opacity = v > 0 && v < 1 ? Math.min(1, v * 4) * (1 - v) : 0;
          }
          if (x.pb && x.pb.etat === "debout" && u > 0.6 && u < 0.9 && !x.combat) x.pb.elan = { x: H.x, z: H.z, t0: horloge };
        }, () => { oter(coeur); oter(bord); grains.forEach(oter); trou?.finir(); }));
        // les ténèbres montent de tout autour et tournent vers lui
        for (let k = 0; k < 14; k++) {
          const a0 = (k / 14) * Math.PI * 2, r0 = 26 + Math.random() * 14;
          plusTard(1.2 + k * 0.12, () => planche("fumee", null, { taille: 22, teinte: TEINTES.nuit, axe: "ecran", duree: 3.6, force: 0.8, entree: 0.15, sortie: 0.25,
            suivre: (u) => { const r = r0 * (1 - 0.85 * lisse3(u)), a = a0 + u * 2.4; return V3(H.x + Math.cos(a) * r, H.y - 6 + 8 * u, H.z + Math.sin(a) * r); } }));
        }
        plusTard(0.2, () => son("fr-tenebres"));
        plusTard(1.0, () => son("tenebres-aspire"));
        plusTard(3.4, () => son("fr-tenebres"));
        plusTard(3.9, () => son("tenebres-aspire"));
        plusTard(T, () => {
          // (l'implosion : un souffle de ténèbres et des anneaux violets ; pas de feu, presque pas de blanc)
          flash(H, c, 4, 40, 0.7, 0.85); anneau(H.x, H.z, c, 40, 1.2); anneau(H.x, H.z, c.clone().lerp(BLANC, 0.35), 24, 0.8); gerbe(H, c, 90, 20, 4, 1.3, 1.5);
          eclat(H, 26, { teinte: new THREE.Color(0.5, 0.22, 0.95), force: 0.8 });
          for (let k = 0; k < 7; k++) { const a = (k / 7) * Math.PI * 2; plusTard(k * 0.03, () => planche("fumee", H.clone().add(V3(Math.cos(a) * 4, (Math.random() - 0.5) * 4, Math.sin(a) * 4)), { taille: 30 + Math.random() * 10, teinte: TEINTES.nuit, axe: "ecran", force: 0.95, vitesse: 1.3 })); }
          teinter(x.pb, new THREE.Color(0.3, 0.05, 0.5), 2, 0.05); son("fr-tenebres"); son("choc"); son("tenebres-coup"); tremblement = Math.max(tremblement, 1.4); toucher(x);
        });
        plusTard(T + 0.8, () => nuages(H, 6, 10, TEINTES.nuit, 26, { etale: 0.6, force: 0.7 }));
        return { impact: T, bandes: 1, plans: [
          { d: 1.0, cam: travelling(deLaMer(A, 11, 1.5, -3), deLaMer(A, 9, 1, -2)), vise: fixe(A.clone().add(V3(0, 2, 0))), fov: zoom(36, 30), nuit: (u) => 0.4 * u, roulis: fixe(-0.08) },
          { d: 1.4, cam: travelling(deLaMer(M, 48, 18, -8), deLaMer(M, 38, 13, -2)), vise: fixe(H), fov: fixe(40), nuit: (u) => 0.4 + 0.8 * lisse3(u) },
          { d: 2.3, cam: autour(H, 32, 3, -0.6, 0.8), vise: fixe(H), fov: zoom(42, 30, 26, 0.7), nuit: fixe(1.2), lignes: (u) => 0.35 * u, roulis: (u) => 0.12 * Math.sin(u * 3) },
          { d: 1.7, cam: travelling(deLaMer(H, 13, -2, 2), deLaMer(H, 10, -3, 1)), vise: fixe(H), fov: zoom(36, 46), nuit: fixe(1.2), secousse: (u) => 0.5 * u, lignes: fixe(0.6), voile: (u) => [new THREE.Color(0.3, 0.1, 0.5), 0.2 * u] },
          { d: 0.95, cam: travelling(deLaMer(H, 18, 1, 3), deLaMer(H, 34, 7, 5)), vise: fixe(H), fov: zoom(24, 38), tempo: ralenti(0.25, 0.4), voile: eclairBlanc(new THREE.Color(0.45, 0.2, 0.8), 0.45, 0.16), secousse: decroit(1.6), nuit: (u) => 1.2 * (1 - lisse3(u)) },
          { d: 2.0, cam: travelling(deLaMer(M, 42, 15, 4), deLaMer(M, 50, 19, 8)), vise: fixe(M), fov: fixe(36) },
        ] };
      },
    ],
    seisme: [
      // FISSURE : il frappe l'air ; une fêlure court dans l'air et dans le sol jusqu'à l'autre
      (x) => {
        const { A, B, c } = x;
        if (x.pa && x.pa.etat === "debout" && !x.combat) x.pa.elan = { x: A.x + (B.x - A.x) * 0.15, z: A.z + (B.z - A.z) * 0.15, t0: horloge + 0.2 };
        plusTard(0.45, () => { verre(A.clone().lerp(B, 0.2), c); son("fr-seisme"); son("seisme-brise"); });
        plusTard(0.95, () => {
          son("seisme-gronde");
          const d = V3(B.x - A.x, 0, B.z - A.z).normalize(), cote = V3(-d.z, 0, d.x);
          for (let k = 1; k <= 4; k++) { const Q = A.clone().lerp(B, k / 4.6).addScaledVector(cote, (k % 2 ? 1 : -1) * 1.5); plusTard(k * 0.05, () => plaque(Q, 4 + k * 0.6, cote, 2.2, { incl: 0.7, monte: 0.15 })); }
        });
        let trait = null;
        plusTard(0.05, () => effet(0.55, (u) => { if (trait) jeter(trait); const bout = A.clone().lerp(B, u); bout.y = sol(bout.x, bout.z) + 0.6; const d0 = A.clone(); d0.y = sol(d0.x, d0.z) + 0.6; trait = ruban(zigzag(d0, bout, 2.5, 4), 0.5, BLANC.clone().lerp(c, 0.4), 0.95); }, () => plusTard(0.6, () => trait && jeter(trait))));
        plusTard(0.95, () => {
          verre(B, c); flash(B, BLANC, 6, 20, 0.35, 0.95); anneau(B.x, B.z, BLANC.clone().lerp(c, 0.4), 14, 0.8); secouer(x.pb, 0.9, 1); tremblement = Math.max(tremblement, 1); toucher(x);
          nuages(x.P, 4, 4, TEINTES.poussiere, 14, { etale: 0.3 }); planche("lave", x.P, { taille: 12, teinte: TEINTES.roche, vitesse: 1.2 });
        });
        return { impact: 0.95, plans: [
          { d: 0.45, cam: travelling(deLaMer(A, 12, 3, -3), deLaMer(A, 10, 2, -2)), vise: fixe(A), fov: zoom(32, 26) },
          { d: 0.5, cam: fixe(deCote(A, B, 20, 3)), vise: travelling(A, B), fov: fixe(36), secousse: fixe(0.4), lignes: fixe(0.4) },
          { d: 0.7, cam: travelling(deLaMer(B, 12, 3, 3), deLaMer(B, 18, 5, 4)), vise: fixe(B), fov: zoom(22, 30), tempo: ralenti(0.3, 0.35), voile: eclairBlanc(BLANC, 0.36, 0.14), secousse: decroit(1.1), roulis: fixe(0.07) },
          { d: 0.8, cam: fixe(deLaMer(B, 26, 9, 5)), vise: fixe(B), fov: fixe(34) },
        ] };
      },
      // ONDE DE CHOC : l'air se brise comme une vitre devant lui ; l'onde balaie l'île, la caméra est soufflée en arrière
      (x) => {
        const { A, B, c } = x;
        plusTard(0.55, () => {
          verre(A.clone().lerp(B, 0.3), c); verre(A.clone().lerp(B, 0.55), c);
          for (let k = 0; k < 4; k++) plusTard(k * 0.1, () => anneau(A.x, A.z, BLANC.clone().lerp(c, 0.4), 20 + k * 14, 1));
          anneau(0, 0, c, R * 2.3, 1.6, niveau + 0.5);
          flash(A.clone().lerp(B, 0.3), BLANC, 8, 30, 0.4, 1); son("fr-seisme"); son("choc"); son("seisme-brise"); son("seisme-gronde"); tremblement = Math.max(tremblement, 1.5);
          for (let k = 0; k < 10; k++) { const a = (k / 10) * Math.PI * 2; const P = V3(A.x + Math.cos(a) * 9, 0, A.z + Math.sin(a) * 9); P.y = sol(P.x, P.z); plusTard(0.05 + k * 0.02, () => nuages(P, 1, 1, TEINTES.poussiere, 12, { etale: 0 })); }
        });
        plusTard(0.7, () => { secouer(x.pb, 0.9, 1); toucher(x); nuages(x.P, 2, 2, TEINTES.poussiere, 12); });
        return { impact: 0.7, bandes: 1, plans: [
          { d: 0.55, cam: travelling(deLaMer(A, 10, 2, -2), deLaMer(A, 8, 1.5, -1.5)), vise: fixe(A), fov: zoom(30, 24), lignes: (u) => 0.5 * u },
          { d: 1.0, cam: travelling(deLaMer(A, 9, 2, -1), deLaMer(A, 52, 18, -6), sort3), vise: fixe(A.clone().lerp(B, 0.4)), fov: (u) => 24 + 18 * sort3(u), tempo: ralenti(0.3, 0.3), voile: eclairBlanc(BLANC, 0.48, 0.14), secousse: decroit(2), lignes: decroit(0.8), roulis: (u) => -0.15 * (1 - u) },
          { d: 1.0, cam: fixe(deLaMer(A, 54, 19, -6)), vise: fixe(A.clone().lerp(B, 0.5)), fov: fixe(36) },
        ] };
      },
      // CATACLYSME : il saisit l'air et le tord ; l'horizon penche, la terre éclate en geysers de roche et de poussière
      // tout autour, la mer se soulève ; il frappe une dernière fois et l'air se brise sur l'autre
      (x) => {
        const { A, B, c } = x;
        const M = A.clone().lerp(B, 0.5);
        plusTard(0.55, () => { verre(A.clone().add(V3(-3, 2, 0)), c); verre(A.clone().add(V3(3, 2, 0)), c); son("fr-seisme"); son("seisme-brise"); tremblement = Math.max(tremblement, 0.6); });
        plusTard(1.3, () => { son("seisme-brise"); verre(A.clone().add(V3(0, 5, 0)), c); anneau(A.x, A.z, BLANC.clone().lerp(c, 0.4), 24, 1); });
        const n = 12, T = 5.2;
        for (let k = 0; k < n; k++) plusTard(1.8 + k * 0.24, () => {
          anneau(0, 0, BLANC.clone().lerp(c, 0.5), R * (1.4 + k * 0.16), 1.2, niveau + 0.6);
          const a = Math.random() * Math.PI * 2, r = 8 + Math.random() * 26, P = V3(M.x + Math.cos(a) * r, 0, M.z + Math.sin(a) * r); P.y = sol(P.x, P.z);
          gerbe(P.clone().add(V3(0, 1, 0)), TERRE, 16, 12, 18, 1.2, 1.5);
          planche("lave", P, { taille: 14 + Math.random() * 6, teinte: TEINTES.roche, vitesse: 1.1 });
          // (la terre se soulève en plaques de roche, qui restent dressées jusqu'à la fin)
          const dehors = V3(P.x - M.x, 0, P.z - M.z).normalize();
          plaque(P, 7 + Math.random() * 4, dehors, T + 2.6 - (1.8 + k * 0.24));
          rochers(P, 5, 15, 1.3, { angle: 1.2 });
          nuages(P, 2, 2, TEINTES.poussiere, 16, { etale: 0.2 });
          if (k % 3 === 0) verre(P.clone().add(V3(0, 4, 0)), c);
          if (k % 2 === 0) son("fr-seisme");
          if (k % 4 === 1) son("seisme-gronde");
          tremblement = Math.max(tremblement, 0.9);
        });
        plusTard(T - 0.3, () => { flash(A, BLANC, 3, 14, 0.3, 0.9); });
        plusTard(T, () => {
          verre(B, c); verre(B.clone().add(V3(0, 3, 0)), c); verre(B.clone().add(V3(-2, -1, 0)), c); flash(B, BLANC, 8, 34, 0.5, 1); anneau(B.x, B.z, c, 34, 1.1);
          gerbe(B, TERRE, 40, 14, 16, 1.2, 1.6); planche("lave", x.P, { taille: 24, teinte: TEINTES.roche }); nuages(x.P, 6, 6, TEINTES.poussiere, 22, { etale: 0.4 });
          eclat(B, 22, { vitesse: 1.4 }); secouer(x.pb, 1.4, 1.4); son("choc"); son("fr-seisme"); son("seisme-gronde"); son("seisme-brise"); tremblement = Math.max(tremblement, 2); toucher(x);
          // (le sol éclate autour de lui en plaques dressées vers le dehors, et en rochers)
          for (let k = 0; k < 6; k++) {
            const a = (k / 6) * Math.PI * 2 + Math.random() * 0.4, d = V3(Math.cos(a), 0, Math.sin(a));
            plusTard(k * 0.03, () => plaque(x.P.clone().addScaledVector(d, 6 + Math.random() * 3), 6 + Math.random() * 3, d, 2.9, { incl: 1.0, monte: 0.16 }));
          }
          rochers(B, 16, 24, 1.6, { angle: 1.1 });
        });
        return { impact: T, bandes: 1, plans: [
          { d: 0.75, cam: travelling(deLaMer(A, 11, 2, -3), deLaMer(A, 9, 1.5, -2)), vise: fixe(A.clone().add(V3(0, 2, 0))), fov: zoom(32, 26), lignes: (u) => 0.4 * u },
          { d: 0.9, cam: autour(A, 10, 1.5, -0.3, 0.3), vise: fixe(A.clone().add(V3(0, 3, 0))), fov: fixe(30), roulis: (u) => 0.12 * u, secousse: fixe(0.3) },
          { d: 2.9, cam: travelling(deLaMer(M, 52, 22, -6), deLaMer(M, 40, 15, 10)), vise: fixe(M), fov: fixe(42), roulis: (u) => 0.3 * Math.sin(u * Math.PI * 0.7), secousse: fixe(0.9), lignes: fixe(0.3) },
          { d: 0.65, cam: travelling(deLaMer(A, 14, 1, -4), deLaMer(A, 11, 0.8, -3)), vise: fixe(A.clone().lerp(B, 0.3)), fov: fixe(34), secousse: fixe(0.6), lignes: fixe(0.6) },
          { d: 1.0, cam: travelling(deLaMer(B, 12, 2, 3), deLaMer(B, 24, 7, 4)), vise: fixe(B), fov: zoom(22, 36), tempo: ralenti(0.25, 0.4), voile: eclairBlanc(BLANC, 0.6, 0.14), secousse: decroit(2.2), roulis: (u) => 0.3 * (1 - lisse3(u)) },
          { d: 2.0, cam: travelling(deLaMer(B, 36, 13, 6), deLaMer(B, 44, 17, 9)), vise: fixe(B), fov: fixe(36), secousse: decroit(0.4, 0.6) },
        ] };
      },
    ],
    glace: [
      // SOUFFLE GLACÉ : un souffle blanc file vers lui ; il gèle sur place, couvert d'aiguilles de glace
      (x) => {
        const { A, B, c } = x;
        for (let k = 0; k < 14; k++) plusTard(0.4 + k * 0.03, () => projectile({ de: A.clone().add(V3((Math.random() - 0.5), (Math.random() - 0.5), 0)), a: B.clone().add(V3((Math.random() - 0.5) * 3, (Math.random() - 0.5) * 3, (Math.random() - 0.5) * 3)), duree: 0.4, couleur: c, taille: 1.8, trainee: 0.6, gravite: 2, coeur: BLANC }));
        plusTard(0.38, () => son("glace-souffle"));
        plusTard(0.42, () => quiSuit("fumee", (u) => A.clone().lerp(B, u), 0.45, 10, { teinte: TEINTES.givre, boucle: false, force: 0.6, image0: 6 }));
        plusTard(0.9, () => {
          pics(x.P, 10, 4.5, c, 1.6, 6); flash(B, BLANC, 5, 18, 0.4, 0.8); gerbe(B, c, 40, 10, 18, 1.1, 1.3); teinter(x.pb, new THREE.Color(0.6, 0.85, 1), 1.8, 1.3); son("fr-glace"); son("glace-brise"); toucher(x);
          planche("glace", x.P, { taille: 16 }); nuages(x.P, 3, 3, TEINTES.givre, 14, { force: 0.6 });
        });
        return { impact: 0.9, plans: [
          { d: 0.4, cam: travelling(deLaMer(A, 11, 2, -3), deLaMer(A, 9, 2, -2)), vise: fixe(A), fov: fixe(28) },
          { d: 0.5, cam: travelling(deCote(A, B, 15, 3, -5), deCote(A, B, 15, 3, 4)), vise: travelling(A, B), fov: fixe(36), lignes: fixe(0.3) },
          { d: 0.9, cam: autour(B, 13, 3, 0.3, -0.3), vise: fixe(B), fov: zoom(24, 30), tempo: ralenti(0.3, 0.35), voile: eclairBlanc(new THREE.Color(0.8, 0.95, 1), 0.27, 0.14), secousse: decroit(0.5) },
          { d: 0.8, cam: fixe(deLaMer(B, 24, 8, 4)), vise: fixe(B), fov: fixe(34) },
        ] };
      },
      // ÈRE GLACIAIRE : vue du ciel, la mer gèle d'un coup tout autour de l'île
      (x) => {
        const S = x.pa ? x.A : V3(0, 6, 0);
        evtGlace(x.pa);
        plusTard(0.3, () => {
          son("glace-gel"); son("fr-glace"); plusTard(0.3, () => son("glace-brise"));
          for (let k = 0; k < 10; k++) {
            const a = (k / 10) * Math.PI * 2; const P = V3(Math.cos(a) * R * 1.15, niveau, Math.sin(a) * R * 1.15);
            pics(P, 3, 4, couleurFruit("glace"), 2.2, 9);
            plusTard(k * 0.06, () => { planche("glace", P, { taille: 26 }); nuages(P, 1, 2, TEINTES.givre, 22, { force: 0.6 }); });
          }
        });
        return { impact: 0.6, plans: [
          { d: 0.5, cam: travelling(deLaMer(S, 10, 2, -2), deLaMer(S, 12, 3, -3)), vise: fixe(S), fov: fixe(30) },
          { d: 2.2, cam: travelling(V3(S.x * 0.3, 60, S.z * 0.3).add(versLaMer(S).multiplyScalar(60)), V3(0, 120, 0).add(versLaMer(S).multiplyScalar(80))), vise: fixe(V3(0, 0, 0)), fov: fixe(44), voile: eclairBlanc(new THREE.Color(0.85, 0.95, 1), 0.21, 0.14) },
        ] };
      },
      // ZÉRO ABSOLU : le froid descend sur l'île (givre, brume) ; le temps ralentit ; des pics de glace jaillissent en
      // cercle et se referment sur lui ; il devient une statue de glace… le silence… puis tout vole en éclats
      (x) => {
        const { A, B, c } = x;
        const P = x.P;
        const PA = x.pa ? piedDe(x.pa) : V3(A.x, sol(A.x, A.z), A.z);
        plusTard(0.3, () => { gerbe(A, c, 30, 6, 2, 1.2, 1.2); nuages(PA, 4, 4, TEINTES.givre, 14, { force: 0.6 }); son("fr-glace"); });
        plusTard(1.0, () => { son("glace-gel"); disque(P.x, P.z, 18, new THREE.Color(0.7, 0.9, 1), 6, true, 0.42); nuages(P, 8, 14, TEINTES.givre, 22, { force: 0.5, etale: 1.2 }); });
        // le cercle de glace qui se referme
        for (let k = 0; k < 10; k++) {
          const a = (k / 10) * Math.PI * 2 + 0.3;
          plusTard(1.8 + k * 0.1, () => { const r = 13 - k * 0.6; const Q = V3(P.x + Math.cos(a) * r, 0, P.z + Math.sin(a) * r); Q.y = sol(Q.x, Q.z); planche("glace", Q, { taille: 18, vitesse: 0.9 }); });
        }
        plusTard(2.2, () => { pics(P, 30, 12, c, 3.4, 5); son("glace-brise"); });
        // il gèle : la statue (des aiguilles serrées qui l'enferment), il reste figé
        const TG = 3.6, TC = 6.3; // (il gèle, puis la statue casse)
        let statue = null;
        // le champ de pics géants : une vague de pics qui court tout autour de l'autre, derrière lui (du côté de la terre :
        // les caméras sont du côté de la mer, rien ne leur cache la statue), penchés sur lui comme une cage ; puis un
        // second rang, plus près ; tout éclate avec la statue
        const champ = [];
        const mer = versLaMer(P), aMer = Math.atan2(mer.z, mer.x);
        const autourDe = (k, n, r, h, larg, penche) => {
          const a = aMer + 1.25 + (k / (n - 1)) * (Math.PI * 2 - 2.5) + (Math.random() - 0.5) * 0.15;
          const Q = V3(P.x + Math.cos(a) * r, 0, P.z + Math.sin(a) * r);
          champ.push(picGeant(Q, h, larg, penche, V3(P.x - Q.x, 0, P.z - Q.z).normalize()));
        };
        for (let k = 0; k < 11; k++) plusTard(1.75 + k * 0.06, () => { autourDe(k, 11, 10 + Math.random() * 5, 10 + Math.random() * 8, 1.7 + Math.random() * 0.9, 0.35 + Math.random() * 0.25); if (k % 3 === 0) son("glace-brise"); });
        for (let k = 0; k < 6; k++) plusTard(2.45 + k * 0.05, () => autourDe(k, 6, 6 + Math.random() * 2, 6 + Math.random() * 4, 1.1 + Math.random() * 0.5, 0.25 + Math.random() * 0.2));
        plusTard(TC, () => champ.forEach((p, k) => plusTard(k * 0.012, () => p.casser())));
        plusTard(TC + 1.4, () => champ.forEach((p) => p.finir()));
        plusTard(TG, () => {
          // la statue de glace de Blender pousse autour de son affiche (sinon, des pics et la planche de glace)
          statue = statueDeGlace(P, 4.2 * (x.pb?.echelle || 1), 0.9);
          if (!statue) { pics(P, 16, 2.6, BLANC.clone().lerp(c, 0.3), TC - TG + 0.1, 11); planche("glace", P, { taille: 20, vitesse: 0.25, duree: TC - TG, image0: 4, sortie: 0.04 }); }
          teinter(x.pb, new THREE.Color(0.65, 0.9, 1), TC - TG + 0.6, 1.6);
          eclat(B, 16, { teinte: new THREE.Color(0.8, 0.95, 1.2) }); gerbe(B, BLANC.clone().lerp(c, 0.4), 40, 8, 4, 1.2, 1.4); son("fr-glace"); son("glace-gel");
        });
        // (des paillettes de givre qui tombent pendant le silence)
        for (let k = 0; k < 5; k++) plusTard(TG + 0.6 + k * 0.4, () => gerbe(B.clone().add(V3(0, 4, 0)), BLANC.clone().lerp(c, 0.3), 10, 3, 2, 1.2, 0.8));
        plusTard(TC, () => {
          if (statue) statue.casser();
          flash(B, BLANC, 5, 26, 0.5, 0.85); gerbe(B, BLANC.clone().lerp(c, 0.4), 90, 20, 20, 1.4, 1.6); anneau(P.x, P.z, c, 30, 1.1); anneau(P.x, P.z, BLANC, 18, 0.7);
          planche("glace", P, { taille: 30, image0: 22, vitesse: 1.1 }); plusTard(0.08, () => planche("glace", B, { taille: 22, image0: 24 })); eclat(B, 30, { teinte: new THREE.Color(0.8, 0.95, 1.2) });
          nuages(P, 6, 6, TEINTES.givre, 24, { force: 0.7 });
          son("fr-glace"); son("choc"); son("glace-brise"); tremblement = Math.max(tremblement, 1.3); toucher(x);
        });
        return { impact: TC, bandes: 1, plans: [
          { d: 1.0, cam: travelling(deLaMer(A, 11, 2, -3), deLaMer(A, 9, 1.5, -2)), vise: fixe(A), fov: zoom(32, 27), voile: (u) => [new THREE.Color(0.8, 0.95, 1), 0.15 * u] },
          { d: 1.3, cam: travelling(deLaMer(P, 50, 26, -8), deLaMer(P, 40, 20, 4)), vise: fixe(P), fov: fixe(40), voile: fixe([new THREE.Color(0.8, 0.95, 1), 0.15]) },
          { d: 1.4, cam: autour(P, 18, 5, -0.5, 0.6), vise: fixe(B), fov: zoom(36, 28, 26, 0.5), tempo: (u) => 1 - 0.45 * lisse3(u), voile: (u) => [new THREE.Color(0.8, 0.95, 1), 0.15 + 0.08 * u], lignes: (u) => 0.2 * u },
          { d: 2.6, cam: autour(B, 24, 2.5, -0.55, 0.45), vise: fixe(B.clone().add(V3(0, -0.5, 0))), fov: zoom(36, 31), tempo: fixe(0.75), voile: fixe([new THREE.Color(0.8, 0.95, 1), 0.16]) },
          { d: 0.95, cam: travelling(deLaMer(B, 10, 2, 1), deLaMer(B, 26, 8, 4)), vise: fixe(B), fov: zoom(22, 36), tempo: ralenti(0.25, 0.4), voile: eclairBlanc(BLANC, 0.6, 0.14), secousse: decroit(1.4) },
          { d: 1.9, cam: travelling(deLaMer(B, 32, 11, 5), deLaMer(B, 40, 15, 8)), vise: fixe(B), fov: fixe(36) },
        ] };
      },
    ],
    magma: [
      // POING DE MAGMA : un poing de roche en fusion part en cloche et s'écrase ; la plage fond sous lui
      (x) => {
        const { A, B, c } = x;
        plusTard(0.45, () => {
          projectile({ de: A.clone().add(V3(0, 1, 0)), a: B, duree: 0.55, couleur: c, taille: 4.6, arc: 7, coeur: new THREE.Color(0.35, 0.08, 0.02), trainee: 1.2, gravite: 10 });
          quiSuit("flamme", (u) => { const p = A.clone().add(V3(0, 1, 0)).lerp(B, u); p.y += 7 * 4 * u * (1 - u); return p; }, 0.55, 8, { entree: 0.01, sortie: 0.05 });
        });
        plusTard(1.0, () => {
          const P = x.P; disque(P.x, P.z, 5.5, c, 2.2, false, 0.8); gerbe(B, c, 50, 15, 28, 1.4, 2.4); flash(B, c, 6, 22, 0.7, 0.9, true, 2); teinter(x.pb, c, 1.7);
          son("fr-magma"); son("magma-coulee"); tremblement = Math.max(tremblement, 0.8); toucher(x);
          planche("lave", P, { taille: 18 }); brasier(P, 3, 3, 1.8, 8); nuages(B.clone().add(V3(0, 4, 0)), 2, 2, TEINTES.sombre, 16);
        });
        return { impact: 1.0, plans: [
          { d: 0.45, cam: travelling(deLaMer(A, 11, 1.5, -3), deLaMer(A, 9, 1, -2)), vise: fixe(A.clone().add(V3(0, 2, 0))), fov: zoom(32, 26), roulis: fixe(-0.07) },
          { d: 0.55, cam: fixe(deCote(A, B, 22, 6)), vise: (u) => A.clone().lerp(B, u).add(V3(0, 7 * 4 * u * (1 - u), 0)), fov: fixe(38) },
          { d: 0.8, cam: travelling(deLaMer(B, 12, 2, 3), deLaMer(B, 18, 4, 4)), vise: fixe(B), fov: zoom(22, 30), tempo: ralenti(0.3, 0.35), voile: eclairBlanc(new THREE.Color(1, 0.5, 0.15), 0.36, 0.12), secousse: decroit(1) },
          { d: 0.8, cam: fixe(deLaMer(B, 26, 9, 5)), vise: fixe(B), fov: fixe(34) },
        ] };
      },
      // COULÉE DE LAVE : une coulée descend la pente et engloutit tout son côté de l'île ; la caméra la suit
      (x) => {
        const { B, c } = x;
        const S = V3(VOLCAN.x, sommet - 2, VOLCAN.z);
        const chemin = (u) => { const p = S.clone().lerp(B, u); p.y = Math.max(sol(p.x, p.z) + 0.6, p.y * (1 - u) + (sol(p.x, p.z) + 0.6) * u); return p; };
        let coulee = null;
        effet(1.4, (u) => {
          if (coulee) jeter(coulee);
          const pts = []; for (let k = 0; k <= 16; k++) pts.push(chemin((k / 16) * u));
          coulee = ruban(pts, 5 + 3 * u, c, 0.85);
        }, () => plusTard(0.8, () => coulee && jeter(coulee)));
        for (let k = 0; k < 8; k++) plusTard(0.1 + k * 0.17, () => { const q = chemin(k / 8); gerbe(q, c, 10, 6, 20, 0.8, 1.6); planche("lave", q, { taille: 12 + k, vitesse: 1.2 }); if (k % 2 === 0) brasier(q, 1, 1, 1.2, 7); });
        plusTard(1.45, () => {
          const P = x.P; disque(P.x, P.z, 7.5, c, 2.2, false, 0.8); gerbe(B, c, 60, 14, 26, 1.4, 2.4); flash(B, c, 6, 26, 0.8, 0.9, true, 3); teinter(x.pb, c, 1.8);
          son("fr-magma"); son("seisme-gronde"); tremblement = Math.max(tremblement, 1); toucher(x);
          planche("lave", P, { taille: 22 }); brasier(P, 4, 4, 2.2, 10); nuages(B.clone().add(V3(0, 5, 0)), 3, 3, TEINTES.sombre, 20);
        });
        plusTard(0.1, () => { son("fr-magma"); son("magma-coulee"); });
        return { impact: 1.45, bandes: 1, plans: [
          { d: 0.45, cam: fixe(deLaMer(S, 40, 10, 8)), vise: fixe(S), fov: fixe(36) },
          { d: 1.0, cam: (u) => { const p = chemin(Math.min(1, u * 1.05)); return deCote(p, B, 16, 8, -6); }, vise: (u) => chemin(Math.min(1, u * 1.05)), fov: fixe(40), lignes: fixe(0.3), secousse: fixe(0.3) },
          { d: 0.85, cam: travelling(deLaMer(B, 13, 3, 3), deLaMer(B, 21, 6, 4)), vise: fixe(B), fov: zoom(24, 32), tempo: ralenti(0.3, 0.35), voile: eclairBlanc(new THREE.Color(1, 0.5, 0.15), 0.39, 0.12), secousse: decroit(1.1) },
          { d: 0.9, cam: fixe(deLaMer(B, 30, 11, 5)), vise: fixe(B), fov: fixe(34) },
        ] };
      },
      // ÉRUPTION : il lève le poing, la terre tremble ; le volcan lui répond dans une colonne de feu et de fumée noire ;
      // une pluie de bombes de lave s'abat sur la plage ; la dernière, la plus grosse, tombe sur l'autre
      (x) => {
        const { A, B, c } = x;
        const S = V3(VOLCAN.x, sommet, VOLCAN.z);
        plusTard(0.4, () => { gerbe(A, c, 30, 8, -6, 1, 1.6); brasier(piedDe(x.pa || x.pb), 4, 3, 1.6, 8); tremblement = Math.max(tremblement, 0.4); son("seisme-gronde"); });
        plusTard(1.3, () => {
          flash(S, c, 10, 50, 1.2, 1, true, 10); for (let k = 0; k < 6; k++) plusTard(k * 0.08, () => gerbe(S, k % 2 ? c : new THREE.Color(1, 0.75, 0.3), 40, 30, 22, 2, 2.8));
          planche("lave", S.clone().add(V3(0, -2, 0)), { taille: 60, vitesse: 0.9 }); explosion(S.clone().add(V3(0, 6, 0)), 46, { sansFumee: true });
          brasier(S, 5, 6, 3.4, 22);
          rochers(S.clone().add(V3(0, 4, 0)), 12, 34, 2.6, { chaudes: 0.85, angle: 1.35, vie: 3.2 });
          son("fr-magma"); son("choc"); son("magma-eruption"); tremblement = Math.max(tremblement, 1.2);
        });
        // la colonne de fumée noire qui monte du cratère
        for (let k = 0; k < 9; k++) plusTard(1.6 + k * 0.22, () => planche("fumee", S.clone().add(V3((Math.random() - 0.5) * 6, 8 + k * 5, (Math.random() - 0.5) * 6)), { taille: 34 + k * 4, teinte: TEINTES.sombre, axe: "ecran", force: 0.85, vitesse: 0.7 }));
        // les bombes de lave
        const n = 11, T0 = 3.4;
        for (let k = 0; k < n; k++) plusTard(T0 + k * 0.17, () => {
          const fin = k === n - 1;
          const cible = fin ? B.clone() : B.clone().add(V3((Math.random() - 0.5) * 28, 0, (Math.random() - 0.5) * 28));
          if (!fin) cible.y = sol(cible.x, cible.z) + 1;
          const de = S.clone().add(V3(0, 12, 0));
          const arc = 30, duree = fin ? 0.85 : 0.6;
          meteore(de, cible, duree, arc, fin ? 4.2 : 1.7 + Math.random() * 0.8);
          projectile({ de, a: cible, duree, couleur: c, taille: fin ? 9 : 4.6, arc, coeur: new THREE.Color(0.4, 0.1, 0.02), trainee: 1, gravite: 8,
            auBout: () => {
              gerbe(cible, c, 24, 10, 24, 1, 2); disque(cible.x, cible.z, 3, c, 1.6, false, 0.8);
              const Q = V3(cible.x, sol(cible.x, cible.z), cible.z);
              rochers(Q.clone().add(V3(0, 1, 0)), fin ? 0 : 3, 12, 1, { chaudes: 0.7 });
              planche("lave", Q, { taille: fin ? 26 : 14 }); if (!fin) brasier(Q, 1, 1, 1.4, 7);
              if (k % 2) son("fr-magma");
              else if (k % 4 === 0) son("explosion-moyenne");
            } });
          quiSuit("flamme", (u) => { const p = de.clone().lerp(cible, u); p.y += arc * 4 * u * (1 - u); return p; }, duree, fin ? 11 : 6, { entree: 0.01, sortie: 0.05 });
        });
        const T = T0 + (n - 1) * 0.17 + 0.85;
        plusTard(T, () => {
          // (la bombe éclate en lave : une gerbe de roche en fusion, la boule de feu prise déjà orange, la fumée noire)
          const P = x.P;
          flash(B, c, 5, 30, 0.7, 0.95, true, 3); anneau(B.x, B.z, new THREE.Color(1, 0.55, 0.2), 28, 0.9); gerbe(B, c, 70, 18, 26, 1.4, 2.4); gerbe(B, new THREE.Color(1, 0.8, 0.4), 24, 12, 18, 0.9, 1.4);
          explosion(B, 30, { image0: 20, teinte: new THREE.Color(1, 0.6, 0.42), sansFumee: true });
          rochers(B, 14, 24, 1.7, { chaudes: 0.75, angle: 1.1 });
          planche("lave", P, { taille: 34 }); plusTard(0.12, () => planche("lave", P.clone().add(V3(2, 0, 1)), { taille: 26, image0: 4 }));
          plusTard(0.35, () => nuages(B.clone().add(V3(0, 5, 0)), 4, 5, TEINTES.sombre, 26, { etale: 0.4 }));
          disque(P.x, P.z, 9, c, 2.6, false, 0.8); brasier(P, 6, 6, 3, 12);
          teinter(x.pb, c, 2.2); son("choc"); son("magma-coulee"); tremblement = Math.max(tremblement, 1.6); toucher(x);
        });
        return { impact: T, bandes: 1, plans: [
          { d: 0.9, cam: travelling(deLaMer(A, 10, 1, -2), deLaMer(A, 9, 0.8, -1.5)), vise: fixe(A.clone().add(V3(0, 5, 0))), fov: zoom(36, 30), roulis: fixe(-0.1), lignes: (u) => 0.4 * u, secousse: (u) => 0.3 * u },
          { d: 2.0, cam: travelling(deLaMer(S, 90, 6, -6), deLaMer(S, 74, 14, 12)), vise: fixe(S.clone().add(V3(0, 16, 0))), fov: fixe(42), secousse: (u) => (u > 0.15 ? 0.8 * (1 - u) : 0.2), nuit: fixe(0.25) },
          { d: 1.0, cam: autour(S, 50, 26, 0.4, 0.9), vise: fixe(S.clone().add(V3(0, 20, 0))), fov: fixe(46), nuit: fixe(0.3), secousse: fixe(0.3) },
          { d: 2.05, cam: travelling(deLaMer(B, 22, 1.2, 6), deLaMer(B, 15, 1, 3)), vise: fixe(B.clone().add(V3(0, 12, 0))), fov: fixe(48), nuit: decroit(0.3), secousse: fixe(0.45), lignes: fixe(0.3) },
          { d: 1.0, cam: travelling(deLaMer(B, 13, 3, 3), deLaMer(B, 28, 9, 5)), vise: fixe(B), fov: zoom(24, 36), tempo: ralenti(0.25, 0.4), voile: eclairBlanc(new THREE.Color(1, 0.6, 0.25), 0.6, 0.14), secousse: decroit(1.8) },
          { d: 2.0, cam: travelling(deLaMer(B, 38, 14, 6), deLaMer(B, 50, 20, 10)), vise: fixe(B.clone().add(V3(0, 6, 0))), fov: fixe(38), secousse: decroit(0.3, 0.5) },
        ] };
      },
    ],
    lumiere: [
      // VITESSE DE LA LUMIÈRE : il devient un trait de lumière qui zigzague jusqu'à l'autre, et frappe avant qu'on le voie
      (x) => {
        const { A, B, c } = x;
        const pa = x.pa;
        plusTard(0.35, () => {
          flash(A, BLANC, 4, 14, 0.3, 1); eclat(A, 12, { vitesse: 2 });
          if (pa) { pa.groupe.visible = false; plusTard(0.6, () => { pa.groupe.visible = true; pa.saut = horloge; }); }
          const pts = zigzag(A, B, A.distanceTo(B) * 0.5, 3);
          const r1 = ruban(pts, 1.4, new THREE.Color(1.4, 1.3, 1), 1), r2 = ruban(pts, 4, c, 0.5);
          effet(0.5, (u) => { r1.material.opacity = 1 - u; r2.material.opacity = 0.5 * (1 - u); }, () => { jeter(r1); jeter(r2); });
          son("fr-lumiere"); son("lumiere-rayon");
        });
        plusTard(0.47, () => { flash(B, BLANC, 6, 24, 0.4, 1); gerbe(B, c, 46, 14, 4, 1, 1.2); eclat(B, 20); secouer(x.pb, 0.7, 0.7); teinter(x.pb, c, 1.2, 1.6); tremblement = Math.max(tremblement, 0.6); toucher(x); });
        return { impact: 0.47, plans: [
          { d: 0.35, cam: travelling(deLaMer(A, 11, 2, -3), deLaMer(A, 9, 2, -2)), vise: fixe(A), fov: zoom(30, 24), voile: (u) => [BLANC, 0.2 * u] },
          { d: 0.8, cam: travelling(deCote(A, B, 18, 4, -4), deLaMer(B, 14, 3, 3), entre3), vise: travelling(A, B, entre3), fov: zoom(40, 26, 30, 0.2), tempo: ralenti(0.35, 0.35), lignes: decroit(0.9, 0.8), voile: eclairBlanc(BLANC, 0.36, 0.14), secousse: decroit(0.6) },
          { d: 0.85, cam: fixe(deLaMer(B, 22, 7, 4)), vise: fixe(B), fov: fixe(34) },
        ] };
      },
      // MIRAGE : le coup arrive… il devient lumière ; le danger le traverse sans le toucher, il réapparaît à côté
      (x) => {
        const { A, B } = x;
        if (!x.pb) return null;
        if (x.pa && x.pa.etat === "debout" && !x.combat) x.pa.elan = { x: x.pb.pos.x, z: x.pb.pos.z, t0: horloge + 0.1 };
        plusTard(0.4, () => { son("lumiere-rayon"); if (x.pb.etat === "debout") { evtLumiere(x.pb); eclat(B, 14, { vitesse: 1.6 }); } });
        plusTard(0.55, () => son("fr-lumiere"));
        const S = x.pa ? A : B.clone().add(V3(-6, 0, 0));
        plusTard(0.5, () => { const pts = [S.clone(), B.clone().lerp(S, -0.6)]; const r = ruban(pts, 0.6, BLANC, 0.9); effet(0.3, (u) => { r.material.opacity = 0.9 * (1 - u); }, () => jeter(r)); });
        return { impact: 0.6, plans: [
          { d: 0.4, cam: travelling(deLaMer(B, 14, 3, 3), deLaMer(B, 11, 2.5, 2)), vise: fixe(B), fov: fixe(30) },
          { d: 0.8, cam: autour(B, 11, 3, 0.4, -0.5), vise: fixe(B), fov: zoom(24, 30), tempo: ralenti(0.3, 0.35), voile: eclairBlanc(new THREE.Color(1, 0.95, 0.7), 0.3, 0.14), lignes: (u) => 0.5 * (1 - u) },
          { d: 0.7, cam: fixe(deLaMer(B, 22, 7, 4)), vise: fixe(B), fov: fixe(34) },
        ] };
      },
      // SUPERNOVA : il s'élève dans la lumière ; une étoile naît au-dessus de lui, aspire la lumière de l'île et grossit,
      // grossit… le monde blanchit ; elle explose en rayons sur toute la plage ; une pluie d'étincelles retombe
      (x) => {
        const { A, B, c } = x;
        const H = A.clone().add(V3(0, 18, 0));
        const M = A.clone().lerp(B, 0.5);
        const TN = 5.4; // (la supernova)
        const etoile = spriteAdd(new THREE.Color(1, 0.95, 0.75), 0), halo = spriteAdd(c, 0);
        plusTard(0.9, () => effet(TN - 0.9, (u) => { const k = 1.5 + 14 * u * u; etoile.position.copy(H); halo.position.copy(H); etoile.scale.setScalar(k * (1 + 0.06 * Math.sin(u * 80))); halo.scale.setScalar(k * 2.6); halo.material.opacity = 0.7; }, () => { oter(etoile); oter(halo); }));
        plusTard(0.3, () => { eclat(A, 14, { vitesse: 1.4 }); gerbe(A, c, 30, 5, -6, 1.2, 1.2); son("fr-lumiere"); son("lumiere-rayon"); });
        // la lumière de l'île monte vers l'étoile (des éclats qui filent vers elle), et elle pulse
        for (let k = 0; k < 16; k++) plusTard(1.2 + k * 0.17, () => {
          const a = Math.random() * Math.PI * 2, r = 20 + Math.random() * 22, D = V3(H.x + Math.cos(a) * r, H.y - 14 + Math.random() * 10, H.z + Math.sin(a) * r);
          projectile({ de: D, a: H, duree: 0.6, couleur: k % 2 ? BLANC : c, taille: 1.6, trainee: 0.5, gravite: 0 });
          if (k % 4 === 0) eclat(H, 10 + k * 1.2, { vitesse: 1.8, force: 0.8 });
        });
        for (let k = 0; k < 10; k++) plusTard(0.9 + k * 0.4, () => gerbe(H, k % 2 ? BLANC : c, 10, 4, 0, 0.6, 1));
        plusTard(TN - 0.6, () => son("fr-lumiere"));
        plusTard(TN - 2.4, () => son("lumiere-charge"));
        // les grands rayons : ils sortent de l'étoile pendant qu'elle grossit (de plus en plus, et ils tournent), puis, à
        // la supernova, d'immenses rayons s'abattent sur toute l'île
        const ray = c.clone().lerp(BLANC, 0.55).multiplyScalar(1.6);
        plusTard(0.9, () => faisceaux(H, 8, 26, 2.2, ray, TN - 0.9, { tourne: 0.45, monte: 2.2, sortie: 0.2, force: 0.8 }));
        plusTard(3.0, () => faisceaux(H, 8, 24, 2.4, ray, TN - 3.0, { tourne: -0.6, monte: 1.6, sortie: 0.15, force: 0.75 }));
        plusTard(TN, () => {
          faisceaux(H, 12, 95, 5, ray, 1.1, { bas: 0.95, monte: 0.18, sortie: 0.85, force: 0.55 });
          faisceaux(H, 8, 130, 2.2, BLANC.clone().multiplyScalar(1.5), 0.9, { bas: 0.6, monte: 0.12, sortie: 0.7, force: 0.45 });
        });
        plusTard(TN, () => {
          rayons(H, 26, 80, new THREE.Color(1.3, 1.2, 0.9), 1.1);
          eclat(H, 64, { vitesse: 0.9 }); plusTard(0.1, () => eclat(H, 44, { vitesse: 1.2, rot: 0.4 }));
          flash(H, BLANC, 16, 60, 0.55, 0.7); gerbe(H, c, 110, 26, 6, 1.6, 1.6); anneau(B.x, B.z, c, 44, 1.3); anneau(M.x, M.z, BLANC, 30, 0.9);
          for (let k = 0; k < 8; k++) { const a = (k / 8) * Math.PI * 2; const Q = V3(M.x + Math.cos(a) * 18, 0, M.z + Math.sin(a) * 18); Q.y = sol(Q.x, Q.z) + 1; plusTard(0.1 + k * 0.03, () => eclat(Q, 14, { vitesse: 1.6 })); }
          for (const p of [x.pb]) if (p) { teinter(p, c, 1.8, 2); secouer(p, 1, 1); }
          son("fr-lumiere"); son("choc"); tremblement = Math.max(tremblement, 1.5);
        });
        plusTard(TN + 0.15, () => toucher(x));
        // la pluie d'étincelles
        for (let k = 0; k < 10; k++) plusTard(TN + 0.6 + k * 0.12, () => gerbe(H.clone().add(V3((Math.random() - 0.5) * 30, 4, (Math.random() - 0.5) * 30)), k % 2 ? BLANC : c, 14, 3, -8, 1.4, 1));
        return { impact: TN + 0.15, coup: TN, bandes: 1, plans: [
          { d: 0.9, cam: travelling(deLaMer(A, 11, 0.8, -2), deLaMer(A, 10, 0.6, -1.5)), vise: travelling(A.clone().add(V3(0, 4, 0)), A.clone().add(V3(0, 8, 0))), fov: fixe(46), nuit: (u) => 0.4 * u, roulis: fixe(-0.08) },
          { d: 1.6, cam: travelling(deLaMer(H, 30, -6, -4), deLaMer(H, 40, -2, 2)), vise: fixe(H), fov: fixe(42), nuit: fixe(0.45), lignes: (u) => 0.3 * u },
          { d: 1.6, cam: autour(H, 46, -4, -0.5, 0.5), vise: fixe(H), fov: zoom(42, 34, 32, 0.6), nuit: fixe(0.5), lignes: fixe(0.4), secousse: (u) => 0.4 * u, voile: (u) => [new THREE.Color(1, 0.95, 0.8), 0.15 * u] },
          { d: 1.3, cam: travelling(deLaMer(H, 28, -2, 3), deLaMer(H, 22, -3, 2)), vise: fixe(H), fov: zoom(34, 44), nuit: fixe(0.5), secousse: (u) => 0.4 + 0.4 * u, voile: (u) => [new THREE.Color(1, 0.95, 0.8), 0.15 + 0.35 * u * u], lignes: fixe(0.7) },
          { d: 0.95, cam: travelling(deLaMer(B, 30, 10, 6), deLaMer(B, 46, 17, 9)), vise: fixe(H.clone().lerp(B, 0.6)), fov: fixe(42), tempo: ralenti(0.25, 0.4), voile: (u) => [BLANC, u < 0.06 ? 0.75 : 0.75 * Math.max(0, 1 - (u - 0.06) / 0.25)], secousse: decroit(1.8), nuit: decroit(0.5, 0.3) },
          { d: 2.0, cam: travelling(deLaMer(M, 46, 17, 8), deLaMer(M, 56, 22, 12)), vise: fixe(M.clone().add(V3(0, 6, 0))), fov: fixe(38) },
        ] };
      },
    ],
  };
  // ---------- les fruits des lots 2 à 5 : en attendant leurs films à eux, trois films simples à leur couleur ----------
  // (le nom de l'attaque claque à l'écran et le cri part comme pour les autres fruits)
  // les coups que le mangeur du fruit SUBIT (il esquive, il renaît, son armure encaisse) : son pouvoir éclate autour de lui
  // (pareil pour une technique : l'œil du destin, le Tekkai, le Soru, la danse… ; et la graine-piège du tireur, qu'on vient attaquer)
  const SUBIT = /^(ESQUIVE|REBOND|REVENANT|RENAISSANCE|PICHENETTE|ARMURE DE CIRE|TÊTE DE RECHANGE|RÉGÉNÉRATION|DESSIN VIVANT|RANÇON|AMI DES BÊTES|ŒIL DU DESTIN|TEKKAI|CORPS DE FER|SORU|MIRAGE|DANSE|PRESSENTI|JAMBE DU DIABLE|GRAINE-PIÈGE)$/;
  // … ceux où il protège un allié (le Loup prend le coup, la Nue l'emporte, le Papier réécrit) : le pouvoir éclate autour de l'allié
  const PROTEGE = /^(GARDIEN|ENVOL|RÉÉCRITURE)$/;
  // … et ceux qui ne frappent pas encore (le coup vient après) : pas de « TIENT BON » au-dessus de l'autre
  const SANS_COUP = /^(ÉCHANGE|FAUX ALLIÉ|DÉSERT|CHARME|DÉCOURAGÉ|ENDORMI|LAVAGE|IL VOLE|CHARGE|GÉANT DE MÉTAL|LANGAGE DES BÊTES|\+1 VIE|UNION|RÉGÉNÉRÉ|LIBÉRÉ|IMAGE VIVANTE|PERCÉ À JOUR|COUSU|CLONAGE|TIR D'ÉLITE|PLEINE LUNE|RUMBLE BALL|FORME MONSTRE|PARALYSÉ|HAKI DES ROIS)$/;
  // (une technique dont la ligne ne montre rien de plus qu'un mot : désarmée par un fruit, le Haki qui annule un Logia, le cyborg rechargé)
  const SANS_FILM = /^(DÉSARMÉ|HAKI|RECHARGÉ)$/;
  // le pouvoir d'une ligne : « feu » pour un fruit, « tech-sabres » pour une technique ; et qui l'a, parmi les deux pirates
  const cleFilm = (l) => (l?.fruit ? l.fruit : l?.tech ? `tech-${l.tech}` : "");
  const possede = (p, cle) => Boolean(p?.d && (cle.startsWith("tech-") ? (cle === "tech-rois" ? p.d.rois : p.d.tech === cle.slice(5)) : p.d.fruit === cle));
  const FILMS_SIMPLES = [
    // la base : une salve à sa couleur file sur l'adversaire
    (x) => {
      const { A, B, c } = x;
      plusTard(0.3, () => { flash(A, c, 2, 9, 0.35, 0.8); lumiere(A, c, 2, 30, 0.5); });
      for (let k = 0; k < 9; k++) plusTard(0.4 + k * 0.04, () => projectile({ de: A.clone().add(V3((Math.random() - 0.5), (Math.random() - 0.5), 0)), a: B.clone().add(V3((Math.random() - 0.5) * 2.4, (Math.random() - 0.5) * 2.4, (Math.random() - 0.5) * 2.4)), duree: 0.42, couleur: c, taille: 1.7, trainee: 0.7, gravite: 2, coeur: BLANC }));
      plusTard(0.9, () => { flash(B, c, 5, 18, 0.4, 0.85); gerbe(B, c, 40, 10, 14, 1.1, 1.4); eclat(B, 12); anneau(x.P.x, x.P.z, c, 12, 0.8); lumiere(B, c, 3, 40, 0.6); son("choc"); toucher(x); });
      return { impact: 0.9, plans: [
        { d: 0.4, cam: travelling(deLaMer(A, 11, 2, -3), deLaMer(A, 9, 2, -2)), vise: fixe(A), fov: fixe(28) },
        { d: 0.5, cam: travelling(deCote(A, B, 15, 3, -5), deCote(A, B, 15, 3, 4)), vise: travelling(A, B), fov: fixe(36), lignes: fixe(0.3) },
        { d: 0.9, cam: autour(B, 13, 3, 0.3, -0.3), vise: fixe(B), fov: zoom(24, 30), tempo: ralenti(0.3, 0.35), voile: eclairBlanc(c, 0.25, 0.14), secousse: decroit(0.5) },
        { d: 0.8, cam: fixe(deLaMer(B, 24, 8, 4)), vise: fixe(B), fov: fixe(34) },
      ] };
    },
    // la spéciale : son pouvoir éclate (autour de lui s'il subit le coup, sinon il se referme sur l'adversaire)
    (x) => {
      const { A, B, c } = x;
      const P = x.P;
      const subit = x.subit || SUBIT.test(x.tag || "") || !x.pa;
      if (SANS_COUP.test(x.tag || "")) x.vise = false;
      if (subit) {
        // (des anneaux qui s'ouvrent autour de lui : le coup ne passe pas)
        for (let k = 0; k < 3; k++) plusTard(0.25 + k * 0.16, () => { anneau(P.x, P.z, k % 2 ? BLANC : c, 7 + k * 4, 0.8); gerbe(B.clone().add(V3(0, k, 0)), c, 14, 6, -5, 0.9, 1.2); });
        plusTard(0.3, () => { flash(B, c, 3, 12, 0.5, 0.85); lumiere(B, c, 2.5, 34, 0.9); });
        plusTard(0.9, () => { flash(B, BLANC, 5, 20, 0.45, 0.9); gerbe(B, c, 46, 12, 4, 1.2, 1.5); eclat(B, 14); disque(P.x, P.z, 10, c, 0.9, true, 0.35); if (x.pb) teinter(x.pb, c, 1.4, 1.1); son("choc"); toucher(x); });
        return { impact: 0.9, plans: [
          { d: 0.5, cam: travelling(deLaMer(B, 12, 3, -3), deLaMer(B, 10, 2, -2)), vise: fixe(B), fov: fixe(30) },
          { d: 0.4, cam: travelling(V3(P.x, P.y + 18, P.z).add(versLaMer(P).multiplyScalar(8)), V3(P.x, P.y + 13, P.z).add(versLaMer(P).multiplyScalar(10))), vise: fixe(P), fov: fixe(32), roulis: (u) => 0.1 * u },
          { d: 0.9, cam: autour(B, 12, 3, -0.3, 0.3), vise: fixe(B), fov: zoom(24, 30), tempo: ralenti(0.3, 0.35), voile: eclairBlanc(c, 0.3, 0.14), secousse: decroit(0.6) },
          { d: 0.8, cam: fixe(deLaMer(B, 24, 8, 4)), vise: fixe(B), fov: fixe(34) },
        ] };
      }
      plusTard(0.25, () => { flash(A, c, 3, 12, 0.45, 0.85); anneau(A.x, A.z, c, 9, 0.7); lumiere(A, c, 2.5, 34, 0.7); });
      for (let k = 0; k < 4; k++) plusTard(0.55 + k * 0.14, () => { disque(P.x, P.z, 13 - k * 2.6, c, 0.5, true, 0.35); gerbe(B.clone().add(V3(0, 1 + k, 0)), c, 10, 5, -6, 0.8, 1.1); });
      plusTard(1.2, () => { flash(B, BLANC, 5, 20, 0.45, 0.9); gerbe(B, c, 46, 12, 10, 1.2, 1.5); eclat(B, 14); if (x.pb) teinter(x.pb, c, 1.4, 1.1); lumiere(B, c, 3.5, 44, 0.8); son("choc"); toucher(x); });
      return { impact: 1.2, plans: [
        { d: 0.5, cam: travelling(deLaMer(A, 11, 3, -3), deLaMer(A, 10, 2, -2)), vise: fixe(A), fov: fixe(30) },
        { d: 0.7, cam: travelling(V3(P.x, P.y + 20, P.z).add(versLaMer(P).multiplyScalar(9)), V3(P.x, P.y + 14, P.z).add(versLaMer(P).multiplyScalar(11))), vise: fixe(P), fov: zoom(34, 28, 26, 0.3), roulis: (u) => 0.12 * u },
        { d: 0.9, cam: autour(B, 12, 3, -0.3, 0.3), vise: fixe(B), fov: zoom(24, 30), tempo: ralenti(0.3, 0.35), voile: eclairBlanc(c, 0.3, 0.14), secousse: decroit(0.7) },
        { d: 0.8, cam: fixe(deLaMer(B, 24, 8, 4)), vise: fixe(B), fov: fixe(34) },
      ] };
    },
    // l'ultime : sa force monte au-dessus de l'adversaire, le ciel prend sa couleur… et tout retombe d'un coup
    (x) => {
      const { A, B, c } = x;
      const P = x.P;
      const H = B.clone().add(V3(0, 20, 0));
      const TI = 3.4; // (le coup)
      plusTard(0.3, () => { eclat(A, 14, { vitesse: 1.4 }); gerbe(A, c, 30, 5, -6, 1.2, 1.2); anneau(A.x, A.z, c, 10, 0.9); lumiere(A, c, 3, 40, 2.4); });
      for (let k = 0; k < 14; k++) plusTard(0.7 + k * 0.16, () => {
        projectile({ de: A.clone().add(V3((Math.random() - 0.5) * 2, 1, (Math.random() - 0.5) * 2)), a: H.clone().add(V3((Math.random() - 0.5) * 6, (Math.random() - 0.5) * 3, (Math.random() - 0.5) * 6)), duree: 0.6, couleur: k % 2 ? BLANC : c, taille: 1.8, trainee: 0.6, gravite: 0 });
        if (k % 3 === 0) eclat(H, 10 + k * 1.4, { vitesse: 1.6, force: 0.8 });
      });
      plusTard(1.6, () => { disque(P.x, P.z, 16, c, TI - 1.2, true, 0.3); lumiere(H, c, 3, 70, TI - 1.6); });
      plusTard(TI - 0.35, () => { for (let k = 0; k < 10; k++) projectile({ de: H.clone().add(V3((Math.random() - 0.5) * 8, 0, (Math.random() - 0.5) * 8)), a: B.clone().add(V3((Math.random() - 0.5) * 5, 0, (Math.random() - 0.5) * 5)), duree: 0.32, couleur: c, taille: 2.6, trainee: 0.9, gravite: 0 }); });
      plusTard(TI, () => {
        flash(B, BLANC, 12, 46, 0.55, 0.8); gerbe(B, c, 100, 22, 10, 1.6, 1.6); gerbe(B, BLANC, 40, 14, 14, 1.1, 1.2);
        eclat(B, 44, { vitesse: 1.0 }); plusTard(0.1, () => eclat(B, 30, { vitesse: 1.3, rot: 0.4 }));
        for (let k = 0; k < 3; k++) plusTard(k * 0.12, () => anneau(P.x, P.z, k ? c : BLANC, 16 + k * 10, 1.0));
        pics(P, 14, 7, c, 1.8, 7); lumiere(B, c, 5, 80, 1.2);
        if (x.pb) teinter(x.pb, c, 1.8, 2);
        son("choc"); tremblement = Math.max(tremblement, 1.4); toucher(x);
      });
      return { impact: TI, plans: [
        { d: 0.7, cam: travelling(deLaMer(A, 12, 3, -3), deLaMer(A, 9, 2, -2)), vise: fixe(A), fov: fixe(30) },
        { d: 1.3, cam: autour(A, 14, 4, -0.5, 0.4), vise: travelling(A, A.clone().add(V3(0, 6, 0))), fov: fixe(34), lignes: (u) => 0.4 * u },
        { d: 1.4, cam: travelling(deCote(A, B, 26, 6, -4), deCote(A, B, 30, 9, 2)), vise: travelling(A.clone().lerp(B, 0.5).add(V3(0, 6, 0)), H), fov: fixe(40), secousse: (u) => 0.3 * u },
        { d: 1.1, cam: travelling(deLaMer(B, 12, 2.5, 2), deLaMer(B, 22, 6, 4)), vise: fixe(B), fov: zoom(22, 34), tempo: ralenti(0.25, 0.4), voile: eclairBlanc(BLANC, 0.6, 0.14), secousse: decroit(1.5) },
        { d: 1.6, cam: travelling(deLaMer(B, 30, 10, 6), deLaMer(B, 38, 14, 8)), vise: fixe(B), fov: fixe(36) },
      ] };
    },
  ];
  for (const id of Object.keys(FRUIT_COULEURS)) if (!FILMS[id] && ATTAQUES[id]) FILMS[id] = FILMS_SIMPLES;
  // une attaque : son film (s'il existe), son nom qui claque à l'écran, son cri (la voix de Liliano, son/cri-<fruit>-<rang>.m4a).
  // Rend { impact (le moment du coup), duree (tout le film) } en secondes, ou null (pas de film : l'ancien effet joue)
  function attaque(fruit, rang, x) {
    const film = FILMS[fruit]?.[rang];
    if (!film || !(x.pa || x.pb)) return null;
    x.c = couleurFruit(fruit);
    // (la spéciale d'un film simple : le pouvoir éclate autour de celui qui l'a s'il subit le coup, ou autour de l'allié qu'il protège)
    const simple = FILMS[fruit] === FILMS_SIMPLES && rang === 1, tag = x.tag || "";
    const aLui = simple && (SUBIT.test(tag) || (!PROTEGE.test(tag) && possede(x.pb, fruit) && !possede(x.pa, fruit)));
    if (simple) x.subit = aLui || PROTEGE.test(tag);
    x.A = x.pa ? auMilieu(x.pa) : auMilieu(x.pb).addScaledVector(versLaMer(auMilieu(x.pb)), 9).add(V3(0, 1, 0));
    x.B = x.pb ? auMilieu(x.pb) : x.A.clone();
    x.P = x.pb ? piedDe(x.pb) : V3(x.B.x, sol(x.B.x, x.B.z), x.B.z);
    const r = film(x);
    if (!r) return null;
    if (BD.actif && r.plans?.length) r.plans = plansDirect(r.plans, x);
    plusTard(r.impact, () => impactFrame(rang)); // (le coup : 2 ou 3 images en noir et blanc, façon anime)
    // (le nom sur le carton : celui qui lance l'attaque ; pour le caoutchouc et la lumière qui esquivent, celui qui la subit)
    const qui = rang === 1 && (fruit === "caoutchouc" || fruit === "lumiere" || aLui) ? x.pb || x.pa : x.pa || x.pb;
    dessinerCarton(ATTAQUES[fruit][rang], x.c, qui?.d?.nom || "", rang);
    cartonVie = { t0: horloge + 0.02, duree: [1.15, 1.4, 2.0][rang] };
    son("bandeau");
    son(`cri-${fruit}-${rang}`);
    // (les ultimes : le carton claque, la musique de cinéma monte jusqu'au coup, puis le grand coup)
    if (rang === 2) {
      son("ulti-titre");
      const coup = r.coup ?? r.impact;
      if (coup > 3) plusTard(coup - 2.4, () => son("ulti-montee"));
      plusTard(coup, () => son("ulti-impact"));
    }
    let duree = 0;
    for (const p of r.plans || []) duree += p.d;
    if (r.plans?.length) cinema(r.plans, { bandes: r.bandes ?? (rang === 2 ? 1 : 0) });
    return { impact: r.impact, duree: Math.max(duree, r.impact + 0.4) };
  }
  // (la bataille en direct : les figurines sont petites et l'île pleine de palmiers ; le film garde ses effets, son
  // ralenti, ses éclairs et ses secousses, mais la caméra reste haute : elle plonge doucement vers le coup en tournant)
  function plansDirect(plans, x) {
    let total = 0;
    for (const p of plans) total += p.d;
    const M = x.A.clone().lerp(x.B, 0.5);
    const dir = versLaMer(M);
    const a0 = Math.atan2(dir.z, dir.x);
    const ecart = Math.min(16, x.A.distanceTo(x.B));
    let t = 0;
    return plans.map((p) => {
      const debut = t;
      t += p.d;
      const g = (u) => (debut + u * p.d) / total;
      return {
        ...p,
        k: 1,
        cam: (u) => { const v = lisse3(g(u)); const a = a0 + 0.4 * (v - 0.5); const d = 23 - 5 * v + ecart * 0.6; const hh = 27 - 6 * v + ecart * 0.4; return V3(M.x + Math.cos(a) * d, M.y + hh, M.z + Math.sin(a) * d); },
        vise: (u) => x.A.clone().lerp(x.B, 0.3 + 0.45 * lisse3(g(u))).add(V3(0, 0.4, 0)),
        voile: p.voile ? (u) => { const v = p.voile(u); return v ? [v[0], v[1] * 0.4] : null; } : undefined,
        fov: (u) => 36 - 6 * lisse3(g(u)),
        roulis: undefined,
      };
    });
  }
  // quelle attaque une ligne du fil raconte : 0 la base, 1 la spéciale, 2 l'ultime ; null : aucune (la marée, un fruit sans film)
  // (une technique : pareil, avec sa clé « tech-… » ; ses lignes « tech » sans rang sont des spéciales, comme celles d'un fruit)
  const rangFilm = (l) => {
    const cle = cleFilm(l);
    if (!cle || !FILMS[cle] || l.type === "maree" || (l.tech && !l.fruit && SANS_FILM.test(l.tag || ""))) return null;
    return l.att != null ? Math.max(0, Math.min(2, Math.round(Number(l.att)) || 0)) : l.type === "fruit" || l.type === "tech" ? 1 : 0;
  };
  // (pour la rediff : l'île joue encore une attaque, ou en a encore à jouer)
  let avecFilms = false;
  function jouer(l) {
    const pa = l.a != null ? pirates.get(l.a) : null, pb = l.b != null ? pirates.get(l.b) : null;
    // une attaque d'un fruit du démon : son petit film (celui qui doit tomber attend le coup)
    const rang = rangFilm(l);
    if (rang !== null && !reduit) {
      const r = attaque(cleFilm(l), rang, { pa, pb, tag: l.tag });
      if (r) {
        tenir(r.impact + 0.15);
        // (après le film, la caméra du tour de l'île repart de là, sans grand saut)
        if (!combat && !fete && (pa || pb)) { focusCible = pa && pb ? viser(pa, pb) : viser(pa || pb); focusCible.distance *= 0.78; focusJusqua = horloge + r.duree + 2; }
        return;
      }
    }
    const ou = (l.type === "rhum" || l.type === "coffre" || l.type === "esquive" || l.type === "alliance" ? pa : pb) || pa || pb;
    if (ou) signal(ou.groupe.position.x, ou.groupe.position.z, l.type === "fruit" ? couleurFruit(l.fruit) : l.type === "tech" ? couleurFruit(cleFilm(l)) : { rhum: new THREE.Color(0.5, 1, 0.6), coffre: OR, alliance: BLEU, esquive: BLEU, bete: new THREE.Color(0.75, 0.5, 1), maree: BLEU, trahison: ROUGE }[l.type] || BLANC);
    if (l.type === "fruit") {
      // (un pouvoir de fruit, c'est rare : la caméra va le voir de près quelques secondes, sauf pendant un duel ou la fête)
      let attente = 0;
      if (!combat && !fete && !reduit && l.fruit !== "glace" && (pa || pb)) { focusCible = pa && pb ? viser(pa, pb) : viser(pa || pb); focusCible.distance *= 0.78; focusJusqua = horloge + 4; attente = 0.7; }
      tenir(attente + 0.6);
      plusTard(attente, () => {
        if (l.fruit === "foudre" && pb) evtFoudre(pa, pb, l.tag);
        else if (l.fruit === "explosion" && (pa || pb)) evtExplosion(pa, pb);
        else if (l.fruit === "caoutchouc" && pb) evtRebond(pa, pb);
        else if (l.fruit === "tenebres" && pb) evtTrouNoir(pa, pb);
        else if (l.fruit === "lumiere" && pb) evtLumiere(pb);
        else if (l.fruit === "glace") evtGlace(pa || pb);
        else if (pb) { gerbe(auMilieu(pb), couleurFruit(l.fruit), 26, 9); son(`fr-${l.fruit}`); }
      });
    } else if (l.type === "tech") {
      // (une technique sans film : une gerbe à sa couleur, autour de celui qui l'a)
      const qui = (possede(pb, cleFilm(l)) && pb) || pa || pb;
      if (qui) { gerbe(auMilieu(qui), couleurFruit(cleFilm(l)), 22, 8); tenir(0.5); }
    } else if (l.type === "rhum" && pa) evtRhum(pa);
    else if (l.type === "duel" && pa && pb) evtDuel(pa, pb, l.tag, false, l.fruit);
    else if (l.type === "trahison" && pa && pb) evtDuel(pa, pb, l.tag || "TRAHISON", true);
    else if (l.type === "maree" && pb) evtMaree(pb);
    else if (l.type === "bete" && pb) evtBete(pb, l.tag);
    else if (l.type === "piege" && pb) evtPiege(pb);
    else if (l.type === "absurde" && pb) evtAbsurde(pb);
    else if (l.type === "coffre" && pa) evtCoffre(pa, l.tag);
    else if (l.type === "alliance" && pa && pb) evtAlliance(pa, pb);
    else if (l.type === "esquive" && pa) evtEsquive(pa);
  }
  // la file des événements du round (ils se jouent l'un après l'autre)
  const file = [];
  function programmer(dr, vedette, rythme = 7) {
    const lignes = (dr.fil || []).filter((l) => !(vedette && l.type === "duel" && l.a === dr.duel.gagnant && l.b === dr.duel.perdant));
    const rhums = lignes.filter((l) => l.type === "rhum"), autres = lignes.filter((l) => l.type !== "rhum");
    rhums.forEach((l, i) => file.push({ t0: horloge + 0.2 + i * 0.45, l }));
    // (le duel du round a son film : la suite attend qu'il soit fini ; pendant un film, toute la file attend aussi)
    const finVedette = vedette && combat?.finFilm ? combat.finFilm - horloge + 0.4 : 0;
    const debut = vedette ? Math.max(3, finVedette) : 0.5;
    const pas = Math.min(1.3, Math.max(0.45, (rythme - Math.min(3, debut)) / Math.max(1, autres.length)));
    autres.forEach((l, i) => file.push({ t0: horloge + debut + i * pas, l }));
    file.sort((a, b) => a.t0 - b.t0);
    avecFilms = finVedette > 0 || lignes.some((l) => rangFilm(l) !== null);
  }
  // tout ce qui attendait est réglé tout de suite (un nouveau round arrive, on quitte la page)
  function solder() {
    file.length = 0;
    enVol = 0;
    avecFilms = false;
    for (const p of pirates.values()) if (p.aTomber) { p.aTomber = null; p.etat = "tombe"; p.fige = true; p.anim = null; redessiner(p); poserTombe(p); }
  }

  // ---------- le duel du round : face à face pendant le suspense, puis le choc ----------
  let combat = null; // { a, b, mx, mz, axe, sep, phase: "face" | "choc", t0, res, tag, cercle }
  let tremblement = 0;
  function commencerCombat(pa, pb) {
    finirCombat();
    let mx = (pa.cible.x + pb.cible.x) / 2, mz = (pa.cible.z + pb.cible.z) / 2;
    // l'arène reste au sec (la marée monte), sur le flanc du volcan s'il le faut
    for (let k = 0; k < 40 && hauteur(mx, mz) < niveauCible + 1.2; k++) { mx += (VOLCAN.x - mx) * 0.1; mz += (VOLCAN.z - mz) * 0.1; }
    let ax = pb.cible.x - pa.cible.x, az = pb.cible.z - pa.cible.z;
    // côte à côte autour du volcan (à la même hauteur), chacun du côté d'où il vient
    const vx = mx - VOLCAN.x, vz = mz - VOLCAN.z, lv = Math.hypot(vx, vz);
    if (lv > 5) {
      const tx = -vz / lv, tz = vx / lv, sens = tx * ax + tz * az < 0 ? -1 : 1;
      ax = tx * sens; az = tz * sens;
    } else {
      const la = Math.hypot(ax, az);
      if (la > 0.01) { ax /= la; az /= la; } else { ax = 1; az = 0; }
    }
    const sep = 5.4;
    pa.arene = { x: mx - ax * sep, z: mz - az * sep };
    pb.arene = { x: mx + ax * sep, z: mz + az * sep };
    for (const p of [pa, pb]) p.trajet = Math.hypot(p.arene.x - p.pos.x, p.arene.z - p.pos.z);
    // l'arène : un mur de lumière autour des deux pirates (il dépasse de la jungle)
    const cercle = new THREE.Mesh(geoArene, new THREE.MeshBasicMaterial({ map: texArene, color: new THREE.Color(1.7, 1.15, 0.4), transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false }));
    cercle.position.set(mx, Math.min(sol(pa.arene.x, pa.arene.z), sol(pb.arene.x, pb.arene.z), sol(mx, mz)) - 0.5, mz);
    cercle.scale.set(10.5, 4.6, 10.5);
    scene.add(cercle);
    combat = { a: pa, b: pb, mx, mz, axe: { x: ax, z: az }, sep, phase: "face", t0: horloge, res: null, tag: "", cercle, prochaine: 0, etapes: 0 };
    focusCible = viser(pa, pb);
    // les figurines : la caméra descend un peu, pour voir les visages sous les chapeaux (pas seulement les bords)
    if (pa.figure || pb.figure) { focusCible.angle = 0.3; focusCible.haut = 9; }
    focusJusqua = Infinity;
  }
  function finirCombat() {
    if (!combat) return;
    scene.remove(combat.cercle);
    combat.cercle.material.dispose();
    for (const p of [combat.a, combat.b]) {
      p.arene = null;
      if (p.etat === "debout") p.trajet = Math.hypot(p.cible.x - p.pos.x, p.cible.z - p.pos.z);
    }
    combat = null;
  }
  const decal = { x: 0, y: 0, z: 0 };
  // où est un duelliste par rapport à sa place, pendant le choc : il charge, puis le perdant recule
  function decalageCombat(p) {
    decal.x = decal.y = decal.z = 0;
    const c = combat;
    if (c.phase !== "choc" || p.etat !== "debout") return decal;
    const u = horloge - c.t0, moi = p === c.a ? -1 : 1;
    if (u < 0) return decal; // (le film de l'attaque n'a pas encore frappé)
    // (avec le film d'une attaque, personne ne charge : le coup part de loin ; le perdant recule seulement)
    const ax = c.axe.x * moi, az = c.axe.z * moi, course = c.film ? 0 : c.sep - 1.7;
    if (u < 0.28) { if (c.film) return decal; const k = (u / 0.28) ** 2; decal.x = -ax * course * k; decal.z = -az * course * k; return decal; }
    const v = Math.min(1, (u - 0.28) / 0.55), e = 1 - (1 - v) ** 3;
    const perdant = p.k === c.res.perdant;
    const recul = perdant ? 2.4 * (1 - lisse(1.5, 2.4, u)) : 0;
    decal.x = -ax * course * (1 - e) + ax * recul * e;
    decal.z = -az * course * (1 - e) + az * recul * e;
    decal.y = perdant ? Math.sin(v * Math.PI) * 0.9 : 0;
    return decal;
  }
  function animerCombat() {
    const c = combat;
    const u = horloge - c.t0;
    if (c.phase === "face") {
      c.cercle.material.opacity = Math.min(0.8, u * 1.2) * (0.62 + 0.38 * Math.sin(horloge * 5));
      c.cercle.rotation.y = horloge * 0.4;
      // la tension monte : des étincelles entre les deux, de plus en plus souvent
      if (!reduit && u > 1 && horloge >= c.prochaine) {
        c.prochaine = horloge + Math.max(0.16, 0.8 - u * 0.06) * (0.6 + Math.random() * 0.8);
        gerbe(new THREE.Vector3(c.mx, sol(c.mx, c.mz) + 6 + Math.random() * 3, c.mz), BLANC, 5, 5, 10);
      }
      return;
    }
    if (u < 0) { c.cercle.material.opacity = 0.8 * (0.62 + 0.38 * Math.sin(horloge * 5)); c.cercle.rotation.y = horloge * 0.4; return; } // (le film va frapper)
    c.cercle.material.opacity = Math.max(0, 0.8 * (1 - u / 0.6));
    c.cercle.scale.set(10.5 + u * 9, 4.6 * Math.max(0.1, 1 - u), 10.5 + u * 9);
    const G = pirates.get(c.res.gagnant), P = pirates.get(c.res.perdant);
    if (u >= 0.28 && c.etapes < 1) {
      // le choc
      c.etapes = 1;
      const M = new THREE.Vector3(c.mx, sol(c.mx, c.mz) + 6, c.mz);
      if (c.film) { anneau(c.mx, c.mz, OR, 17, 0.7); if (!reduit) tremblement = Math.max(tremblement, 0.55); } // (le film a son propre coup)
      else {
      gerbe(M, BLANC, 54, 17, 16);
      gerbe(M, OR, 20, 9, 10);
      anneau(c.mx, c.mz, OR, 17, 0.7);
      const eclair = new THREE.Sprite(new THREE.SpriteMaterial({ map: texEclat, color: BLANC, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
      eclair.position.copy(M);
      scene.add(eclair);
      effet(0.3, (v) => { eclair.scale.setScalar(12 + v * 26); eclair.material.opacity = 1 - v; }, () => { scene.remove(eclair); eclair.material.dispose(); });
      if (!reduit) tremblement = 0.55;
      son("choc");
      if (FRUIT_COULEURS[c.fruit]) coupDeFruit(c.fruit, M, c.mx, c.mz);
      }
    }
    if (u >= 0.34 && c.etapes < 2) {
      c.etapes = 2;
      if (P && c.res.mort && P.aTomber) {
        // il vole en arrière et tombe là où il atterrit
        const moi = P === c.a ? -1 : 1;
        P.pos = { x: P.groupe.position.x, z: P.groupe.position.z };
        P.arene = null;
        P.cible = { x: c.mx + c.axe.x * moi * (c.sep + 4.5), z: c.mz + c.axe.z * moi * (c.sep + 4.5) };
        P.vite = 6;
        P.saut = horloge;
        tomber(P, "duel");
      } else if (P && P.etat === "debout") {
        flotter("TIENT BON", auDessus(P, 2), "bleu");
        geste(P, "touche");
        anneau(P.arene?.x ?? P.pos.x, P.arene?.z ?? P.pos.z, BLEU, 6, 0.7);
      }
    }
    if (u >= 0.62 && c.etapes < 3) {
      c.etapes = 3;
      if (G && G.etat === "debout") {
        G.saut = horloge;
        if (c.res.mort) gerbe(auDessus(G, 0), OR, 30, 9, 15);
        if (c.tag && /฿/.test(c.tag)) flotter(c.tag, auDessus(G, 2.5), "or");
      }
    }
    if (u >= 1.1 && c.etapes < 4) { c.etapes = 4; if (G && G.etat === "debout") G.saut = horloge; }
    if (u > 2.7) finirCombat();
  }

  // ---------- la fête du survivant : les feux d'artifice, un faisceau de lumière sur son affiche ----------
  let fete = null; // { p, prochain }
  const faisceau = new THREE.Mesh(new THREE.CylinderGeometry(5, 0.7, 80, 18, 1, true), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.5, 1.1, 0.4), transparent: true, opacity: 0.16, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false }));
  faisceau.visible = false;
  scene.add(faisceau);
  const FEUX = [new THREE.Color(1, 0.35, 0.6), new THREE.Color(1, 0.8, 0.3), new THREE.Color(0.45, 0.8, 1), new THREE.Color(0.6, 1, 0.5), new THREE.Color(0.8, 0.55, 1), BLANC];
  function feu() {
    const a = Math.random() * Math.PI * 2, d = 10 + Math.random() * 30;
    const c = fete ? fete.p.groupe.position : new THREE.Vector3(0, 10, 0);
    const ou = new THREE.Vector3(c.x + Math.cos(a) * d, c.y + 20 + Math.random() * 26, c.z + Math.sin(a) * d);
    const couleur = FEUX[Math.floor(Math.random() * FEUX.length)];
    // la fusée monte, puis éclate
    const fusee = new THREE.Sprite(new THREE.SpriteMaterial({ map: texEclat, color: couleur, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
    fusee.scale.setScalar(1.1);
    scene.add(fusee);
    effet(0.55, (u) => { fusee.position.set(ou.x, niveau + 4 + (ou.y - niveau - 4) * (1 - (1 - u) ** 2), ou.z); fusee.material.opacity = 0.9; }, () => {
      scene.remove(fusee); fusee.material.dispose();
      gerbe(ou, couleur.clone().multiplyScalar(1.8), petit ? 30 : 58, 17, 7, 1.6, 2.3);
      gerbe(ou, BLANC, 10, 7, 5, 1.2, 1.6);
      son("feu");
    });
  }

  // ---------- l'état reçu du bot ----------
  let mode = "attente";
  let suspense = null; // { a, b }
  let dernierRound = -1;
  let dernierNiveau = 0;
  let focusCible = null; // { x, y, z, distance }
  let focusJusqua = 0;
  function etat(d) {
    const modeAvant = mode;
    mode = d.mode || "attente";
    if (mode !== modeAvant) { solder(); finirCombat(); dernierRound = -1; }
    niveauCible = NIVEAUX[Math.max(0, Math.min(4, d.maree || 0))];
    const dr = d.dernier;
    const nouveau = Boolean(dr && dr.round !== dernierRound);
    // on n'anime le résultat d'un round que si on l'a vu arriver (pas en rouvrant l'onglet, pas en en rattrapant plusieurs)
    const anime = nouveau && dernierRound >= 0 && dr.round === dernierRound + 1 && !enPause && mode === "direct";
    if (nouveau || (dr == null && dernierRound >= 0)) solder();
    if (dr == null) dernierRound = d.round === 0 && mode === "direct" ? 0 : -1; // avant le premier round : on verra arriver le round 1
    const vus = new Set();
    for (const x of d.pirates || []) {
      vus.add(x.k);
      let p = pirates.get(x.k);
      if (!p) { p = creerPirate(x); pirates.set(x.k, p); }
      const avant = p.d;
      p.d = x;
      if (x.vivant && p.etat !== "debout") relever(p); // une autre battle, une rediff qui recommence
      if (!p.fige) {
        const m = versMonde(x.x, x.y);
        if (Math.hypot(m.x - p.cible.x, m.z - p.cible.z) > 2) p.trajet = Math.hypot(m.x - p.pos.x, m.z - p.pos.z);
        p.cible = m;
      }
      if (!x.vivant && p.etat === "debout" && !p.aTomber) {
        if (anime && avant.vivant) p.aTomber = x.mort?.cause || "duel"; // il tombera quand son événement sera joué
        else { p.etat = "tombe"; p.fige = true; poserTombe(p); }
      }
      if (avant.avatar !== x.avatar || avant.portrait !== x.portrait) chargerPhoto(p);
      if (avant.fruit !== x.fruit || avant.tech !== x.tech) poserFruit(p);
      if (avant.fig !== x.fig || avant.nom !== x.nom) demanderFigure(p);
      if (avant.top !== x.top || avant.prime !== x.prime || avant.vivant !== x.vivant || avant.nom !== x.nom || avant.vies !== x.vies) redessiner(p);
      p.couronne.visible = Boolean(x.top && x.vivant);
    }
    for (const [k, p] of pirates) if (!vus.has(k)) {
      if (combat && (combat.a === p || combat.b === p)) finirCombat();
      if (fete?.p === p) fete = null;
      scene.remove(p.groupe); p.tex.dispose(); p.figure?.userData.liberer?.(); p.hit?.geometry.dispose(); pirates.delete(k); etiquettes.get(k)?.remove(); etiquettes.delete(k);
      const i = fileFig.indexOf(p); if (i >= 0) fileFig.splice(i, 1);
    }
    // la marée monte : une grande vague part de l'île
    if (niveauCible > dernierNiveau && anime) { anneau(0, 0, new THREE.Color(0.55, 0.8, 1), R * 1.9, 2.6, niveauCible + 0.5); son("maree"); }
    dernierNiveau = niveauCible;
    // le suspense du duel : les deux pirates se font face, la caméra va vers eux
    const s = mode === "direct" && d.suspense && pirates.get(d.suspense.a) && pirates.get(d.suspense.b) ? d.suspense : null;
    if (s && (!suspense || suspense.a !== s.a || suspense.b !== s.b)) {
      commencerCombat(pirates.get(s.a), pirates.get(s.b));
      son("suspense");
    }
    let vedette = false;
    if (!s && suspense) {
      // le résultat : le choc, si c'est bien ce duel-là qu'on attendait
      const du = dr?.duel;
      if (combat && anime && !reduit && du && ((du.a === combat.a.k && du.b === combat.b.k) || (du.a === combat.b.k && du.b === combat.a.k))) {
        vedette = true;
        combat.phase = "choc";
        combat.t0 = horloge;
        combat.res = du;
        const ligneDuel = (dr.fil || []).find((l) => l.type === "duel" && l.a === du.gagnant && l.b === du.perdant);
        combat.tag = ligneDuel?.tag || "";
        combat.fruit = cleFilm(ligneDuel) || null;
        // le coup du vainqueur, s'il a un fruit : son film (l'ultime à partir du niveau Maître) ; le choc tombe sur son coup
        const rangDuel = rangFilm(ligneDuel);
        const r = rangDuel !== null ? attaque(combat.fruit, rangDuel, { pa: pirates.get(du.gagnant), pb: pirates.get(du.perdant), tag: combat.tag, combat: true }) : null;
        if (r) { combat.film = true; combat.t0 = horloge + r.impact - 0.28; combat.finFilm = horloge + r.duree; }
      } else finirCombat();
      focusJusqua = horloge + 5.5; // on garde le résultat à l'écran quelques secondes
    }
    suspense = s;
    if (nouveau) {
      if (anime && !reduit) programmer(dr, vedette, d.rythme || 7);
      else solder();
      dernierRound = dr.round;
    }
    // la fête du survivant
    const f = d.fete != null ? pirates.get(d.fete) : null;
    if (f && fete?.p !== f) {
      fete = { p: f, prochain: horloge + 0.4 };
      focusCible = viser(f);
      focusCible.distance = 74;
      focusCible.angle = 0.1; // presque à sa hauteur : le ciel et les feux d'artifice derrière lui
      focusCible.haut = 15;
      focusJusqua = Infinity;
      son("victoire");
    }
    if (!f && fete) { fete = null; faisceau.visible = false; focusJusqua = horloge + 1; }
  }
  function poserTombe(p) {
    p.tete.visible = false;
    p.fig.visible = false;
    p.piquet.visible = false;
    p.tombe.visible = true;
    if (p.direct) { p.tombe.scale.set(1.25, 1.25, 1); p.tombe.position.y = 0.8; }
  }
  function relever(p) {
    p.etat = "debout"; p.fige = false; p.anim = null; p.aTomber = null; p.vite = 0; p.arene = null;
    p.tete.visible = true;
    p.figure?.userData.mouvements?.arreter();
    p.cap = undefined;
    p.piquet.visible = !p.figure;
    p.tombe.visible = false;
    p.groupe.rotation.set(0, 0, 0);
    p.tete.rotation.set(0, 0, 0);
    const m = versMonde(p.d.x, p.d.y);
    p.pos = { ...m }; p.cible = { ...m };
  }
  // chacun tombe à sa façon
  function tomber(p, cause) {
    if (p.etat !== "debout") return;
    p.etat = "tombe";
    p.aTomber = null;
    p.fige = true;
    p.anim = { cause, t0: horloge };
    if (p.figure) { p.tete.visible = false; geste(p, "tombe"); } // (la pancarte s'en va ; le pirate, lui, tombe pour de vrai)
    redessiner(p); // l'affiche devient grise et barrée
    p.couronne.visible = false;
    const pos = new THREE.Vector3(p.groupe.position.x, sol(p.pos.x, p.pos.z) + 5, p.groupe.position.z);
    if (cause === "duel" || cause === "trahison") gerbe(pos, new THREE.Color(1, 0.95, 0.8), 30, 11);
    else if (cause === "bete" || cause === "maree") gerbe(pos.setY(niveau + 1), new THREE.Color(0.55, 0.85, 1), 40, 13, 22);
    else if (cause === "piege") gerbe(pos.setY(sol(p.pos.x, p.pos.z) + 1), TERRE, 30, 7, 10);
    else gerbe(pos, new THREE.Color(0.8, 0.6, 1), 22, 8);
    son(cause === "bete" || cause === "maree" ? "plouf" : cause === "absurde" ? "envol" : "tombe");
  }

  // ---------- la caméra : elle tourne doucement autour de l'île ; on peut la faire tourner en glissant ----------
  let azimut = -0.9, azimutCible = -0.9, glisse = null;
  const vise = new THREE.Vector3(0, 6, 0), visee = new THREE.Vector3(0, 6, 0);
  let distance = 100, distanceCible = 100, angleCam = 0.3;
  canvas.addEventListener("pointerdown", (e) => { glisse = { x: e.clientX, a: azimutCible, bouge: false }; canvas.setPointerCapture?.(e.pointerId); });
  canvas.addEventListener("pointermove", (e) => {
    if (!glisse) return;
    const dx = e.clientX - glisse.x;
    if (Math.abs(dx) > 4) glisse.bouge = true;
    azimutCible = glisse.a - dx * 0.006;
  });
  const raycaster = new THREE.Raycaster();
  canvas.addEventListener("pointerup", (e) => {
    const clic = glisse && !glisse.bouge;
    glisse = null;
    if (!clic) return;
    // un clic sur une affiche : on choisit ce pirate (pour le tonneau de rhum)
    const r = canvas.getBoundingClientRect();
    raycaster.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1), camera);
    const cibles = [...pirates.values()].filter((p) => p.etat === "debout").flatMap((p) => (p.hit ? [p.affiche, p.hit] : [p.affiche]));
    const t = raycaster.intersectObjects(cibles)[0];
    if (t) {
      const p = [...pirates.values()].find((x) => x.affiche === t.object || x.hit === t.object);
      if (p) surPirate(p.k);
    }
  });
  canvas.addEventListener("pointercancel", () => { glisse = null; });
  // vers où regarder un ou deux pirates : de côté (les deux affiches côte à côte), depuis la mer
  function viser(a, b) {
    const A = a.arene || a.cible, B = b ? b.arene || b.cible : null;
    const x = B ? (A.x + B.x) / 2 : A.x, z = B ? (A.z + B.z) / 2 : A.z;
    let ox = x - VOLCAN.x, oz = z - VOLCAN.z;
    const lo = Math.hypot(ox, oz) || 1; ox /= lo; oz /= lo;
    let dx = ox, dz = oz, ecart = 0;
    if (B) {
      const ax = B.x - A.x, az = B.z - A.z;
      ecart = Math.hypot(ax, az);
      if (ecart > 0.5) { dx = -az / ecart; dz = ax / ecart; if (dx * ox + dz * oz < 0) { dx = -dx; dz = -dz; } }
      // un peu de la direction « depuis la mer » pour garder le volcan derrière
      dx = dx * 0.7 + ox * 0.3; dz = dz * 0.7 + oz * 0.3;
    }
    const voulu = Math.atan2(dz, dx);
    let ecartAngle = voulu - azimutCible;
    ecartAngle = Math.atan2(Math.sin(ecartAngle), Math.cos(ecartAngle));
    azimutCible += ecartAngle;
    return { x, z, distance: Math.max(38, Math.min(72, ecart * 1.3 + 32)) };
  }
  function focus(k) {
    const p = pirates.get(k);
    if (!p || fete || combat) return;
    focusCible = viser(p);
    focusJusqua = horloge + 6;
  }

  // ---------- LA BATAILLE EN DIRECT : le jeu live « L'Île sans retour » (js/bataille-moteur.js) ----------
  // Le bot (ou la partie d'essai du site) joue la bataille et envoie, 10 fois par seconde, où est chaque pirate, ses PV et
  // sa jauge ; et à part, ce qui se passe (les coups, les pouvoirs, les K.O.). L'île les montre un peu en retard (0,18 s :
  // le temps d'avoir l'instantané suivant), dans le temps de l'île : quand une attaque passe au ralenti, la bataille aussi,
  // puis elle rattrape le direct en accélérant un peu. Les figurines sont plus petites que dans la battle du mois (50
  // pirates sur l'île) ; au-dessus de chacun, son pseudo et sa barre de vie.
  // La caméra suit le combat le plus chaud ; une attaque sur deux ou trois passe « en vedette » (son film, son carton,
  // le cri), les autres jouent leur effet sur place. Une ultime passe toujours en vedette.
  const BD = {
    actif: false,
    roster: new Map(), // i → { nom, couleur, fruit, nivF, tech, nivT, rois, membre, pnj, fig }
    snaps: [], // [{ t, tick, phase, niveau, pirates }]
    file: [], // [{ t, e }] : les événements, dans l'ordre
    tv: 0, // le temps de la bataille qu'on montre (s)
    recu: 0, tRecu: 0, // l'heure (performance.now) et le temps (s) du dernier instantané
    labels: new Map(), // i → { e, pv, nomCourant }
    chaleur: new Map(), // i → la chaleur du combat autour de lui (la caméra va là)
    vedette: -1e9, // horloge de la dernière attaque en vedette
    sonCoup: 0,
    phase: "attente",
    objets: new Map(), // id → { g, sorte, t0, pris }
    tempete: false,
    camT: 0, cam: { x: 0, z: 0, distance: 100 }, plan: "large", planT: 6, vedettePlan: -1,
    echelle: 0.75,
  };
  const RETARD_DIRECT = 0.18;
  const SPE_LEGERE = 0.55; // (l'effet sur place d'un pouvoir : son coup arrive au bout de 0,55 s)
  // une couleur de pseudo lisible sur l'île (celle du chat Twitch, éclaircie si elle est trop sombre)
  function couleurLisible(c) {
    if (!/^#[0-9a-f]{6}$/i.test(String(c || ""))) return "#ffffff";
    const n = Number.parseInt(c.slice(1), 16);
    let r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
    const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    if (lum < 120) { const k = 120 / Math.max(1, lum); r = Math.min(255, r * k + 40); g = Math.min(255, g * k + 40); b = Math.min(255, b * k + 40); }
    return `rgb(${Math.round(r)},${Math.round(g)},${Math.round(b)})`;
  }
  function vider() {
    for (const p of pirates.values()) { scene.remove(p.groupe); p.tex.dispose(); p.figure?.userData.liberer?.(); p.hit?.geometry.dispose(); }
    pirates.clear();
    for (const e of etiquettes.values()) e.remove();
    etiquettes.clear();
    for (const l of BD.labels.values()) l.e.remove();
    BD.labels.clear();
    for (const o of BD.objets.values()) scene.remove(o.g);
    BD.objets.clear();
    fileFig.length = 0;
    BD.roster.clear(); BD.snaps.length = 0; BD.file.length = 0; BD.chaleur.clear();
    BD.tv = 0; BD.recu = 0; BD.tRecu = 0; BD.phase = "attente"; BD.tempete = false;
    file.length = 0; effets.length = 0;
    if (cine) { cine = null; surCinema(false); }
    fete = null; faisceau.visible = false;
    focusCible = null; focusJusqua = 0;
    niveau = niveauCible = 0;
  }
  // la liste des pirates (une fois, puis à chaque arrivée)
  function directRoster(liste) {
    for (const r of liste || []) {
      if (!Number.isInteger(r?.i) || r.i < 0 || r.i > 99) continue;
      const avant = BD.roster.get(r.i);
      BD.roster.set(r.i, r);
      let p = pirates.get(r.i);
      if (!p) {
        // (creerPirate attend une place de la carte du bot : on la pose ensuite à sa vraie place)
        p = creerPirate({ k: r.i, nom: r.nom, fruit: r.fruit, tech: r.tech, fig: r.fig || "", rois: Boolean(r.rois), x: 360, y: 360, vivant: true, top: false, prime: 0, portrait: null });
        p.direct = true;
        p.affiche.visible = false;
        p.piquet.visible = false;
        p.aura.visible = false;
        p.couronne.visible = false;
        p.regard = 0;
        p.vite = 1000;
        p.arrivee = horloge;
        const s = dernierInstantane()?.pirates?.[r.i];
        if (s) { p.pos = { x: s.x, z: s.z }; p.cible = { x: s.x, z: s.z }; }
        pirates.set(r.i, p);
      } else if (avant && (avant.fig !== r.fig || avant.nom !== r.nom)) {
        p.d = { ...p.d, nom: r.nom, fig: r.fig || "" };
        demanderFigure(p);
      }
    }
  }
  function releverDirect(p) {
    const ici = { x: p.pos.x, z: p.pos.z };
    relever(p);
    p.pos = { ...ici }; p.cible = { ...ici };
    p.vite = 1000;
    p.piquet.visible = false;
  }
  const dernierInstantane = () => BD.snaps[BD.snaps.length - 1] || null;
  function directInstantane(s) {
    if (!s || !Array.isArray(s.pirates)) return;
    const t = s.tick * 0.05;
    const dernier = dernierInstantane();
    if (dernier && s.tick < dernier.tick - 200) { BD.snaps.length = 0; BD.file.length = 0; BD.tv = t - RETARD_DIRECT; } // (une nouvelle bataille)
    if (dernier && s.tick <= dernier.tick) return;
    BD.snaps.push({ t, tick: s.tick, phase: s.phase, niveau: s.niveau, pirates: s.pirates, vivants: s.vivants });
    if (BD.snaps.length > 40) BD.snaps.splice(0, BD.snaps.length - 40);
    BD.recu = performance.now();
    BD.tRecu = t;
    if (!BD.tv) BD.tv = t - RETARD_DIRECT;
  }
  function directEvenements(tick, liste) {
    const t = tick * 0.05;
    for (const e of liste || []) if (e && typeof e.t === "string") BD.file.push({ t, e });
    if (BD.file.length > 600) BD.file.splice(0, BD.file.length - 600);
  }
  // un pirate dans l'instantané, au temps tv (entre deux instantanés)
  function aTemps(tv) {
    const S = BD.snaps;
    if (!S.length) return null;
    let a = S[0], b = null;
    for (let k = S.length - 1; k >= 0; k--) if (S[k].t <= tv) { a = S[k]; b = S[k + 1] || null; break; }
    const u = b ? Math.max(0, Math.min(1, (tv - a.t) / (b.t - a.t || 1))) : 0;
    return { a, b, u };
  }
  // la chaleur du combat (pour la caméra) : chaque coup et chaque pouvoir la font monter, elle redescend toute seule
  const chauffer = (i, x) => { if (i >= 0) BD.chaleur.set(i, (BD.chaleur.get(i) || 0) + x); };

  // ---------- ce qui se passe : chaque événement a son effet ----------
  const vecDe = (p, h = 0) => new THREE.Vector3(p.groupe.position.x, p.groupe.position.y + h, p.groupe.position.z);
  const hautFig = (p) => (p.figure ? (p.figure.userData.haut || 2) * FIG_K : 6) * p.echelle;
  function directJouer(e) {
    const A = e.a != null && e.a >= 0 ? pirates.get(e.a) : null, B = e.b != null && e.b >= 0 ? pirates.get(e.b) : null, P = e.i != null ? pirates.get(e.i) : null;
    switch (e.t) {
      case "arrive":
        if (P) { P.arrivee = horloge; P.arrive = false; }
        break;
      case "go":
        BD.phase = "combat";
        son("choc");
        break;
      case "coup": {
        if (!A || !B || B.etat !== "debout") break;
        chauffer(e.a, 1); chauffer(e.b, 1);
        if (!reduit) A.elan = { x: B.pos.x, z: B.pos.z, t0: horloge, force: 0.4 };
        const tir = BD.roster.get(e.a)?.tech === "tir";
        const M = vecDe(B, hautFig(B) * 0.55);
        const frappe = () => {
          if (B.etat === "debout" || B.aTomber) {
            gerbe(M, e.c ? OR : BLANC, e.c ? 12 : 5, e.c ? 8 : 5, 10, 0.5, e.c ? 1 : 0.7);
            teinter(B, e.c ? OR : ROUGE, 0.22, 0.9);
            if (e.c) secouer(B, 0.25, 0.5);
            else if (!B.figure?.userData.mouvements?.occupe && Math.random() < 0.5) geste(B, "touche", { vite: 1.4 });
            if ((e.c || distance < 75) && placePourChiffre(e.c ? 4 : 6)) flotter(e.c ? `${e.d}!` : String(e.d), M.clone().add(new THREE.Vector3(0, hautFig(B) * 0.5, 0)), e.c ? "bd-crit" : "bd-degat");
          }
          if (horloge - BD.sonCoup > 0.11) { BD.sonCoup = horloge; son(e.c ? "bd-crit" : "bd-coup"); }
        };
        if (tir) { projectile({ de: vecDe(A, hautFig(A) * 0.6), a: M, duree: 0.25, couleur: new THREE.Color(1, 0.9, 0.6), taille: 0.7, trainee: 0.5, gravite: 0, auBout: frappe }); }
        else frappe();
        break;
      }
      case "rate": {
        if (!B || B.etat !== "debout") break;
        const txt = { esquive: "ESQUIVE", intangible: "À TRAVERS", tekkai: "TEKKAI", bouclier: "BLOQUÉ" }[e.m] || "RATÉ";
        if (!cine && distance < 75 && Math.random() < 0.35) flotter(txt, vecDe(B, hautFig(B) * 1.15), "bd-rate");
        if (e.m === "intangible") gerbe(vecDe(B, hautFig(B) * 0.5), couleurFruit(BD.roster.get(e.b)?.fruit), 8, 4, -3, 0.6, 0.8);
        break;
      }
      case "spe": directPouvoir(e, A, B); break;
      case "pret": if (P && P.etat === "debout") { anneau(P.pos.x, P.pos.z, OR, 2.2, 0.6); } break;
      case "ko": {
        if (!B) break;
        const cause = e.cause === "maree" ? "maree" : e.cause === "lave" ? "absurde" : "duel";
        if (B.etat !== "debout" || B.aTomber) break;
        // (un pouvoir en route vers lui : il tombe quand le coup arrive)
        if (B.impactJusqua > horloge + 0.02) { B.aTomber = cause; const d = B.impactJusqua - horloge; plusTard(d, () => { if (B.aTomber) tomber(B, B.aTomber); }); }
        else tomber(B, cause);
        if (A && A.etat === "debout") { A.saut = horloge + 0.2; chauffer(e.a, 3); }
        break;
      }
      case "revie": {
        if (!P) break;
        if (P.etat !== "debout") releverDirect(P);
        P.aTomber = null;
        const M = vecDe(P, 1);
        anneau(P.pos.x, P.pos.z, OR, 8, 1);
        gerbe(M, OR, 40, 10, -4, 1.2, 1.3);
        lumiere(M, OR, 3, 30, 1);
        flotter("RETOUR !", vecDe(P, hautFig(P) * 1.3), "or");
        son("bd-revie");
        break;
      }
      case "eau": if (P && P.etat === "debout") { gerbe(new THREE.Vector3(P.pos.x, niveau + 0.4, P.pos.z), new THREE.Color(0.55, 0.85, 1), 14, 6, 14, 0.8); son("plouf"); } break;
      case "maree": anneau(0, 0, new THREE.Color(0.55, 0.8, 1), R * 1.9, 2.6, (e.niveau || niveau) + 0.5); son("maree"); break;
      case "tempete": BD.tempete = true; uCiel.uEclair.value = 1; son("bd-tempete"); break;
      case "rois": {
        if (!P) break;
        for (let k = 0; k < 3; k++) plusTard(k * 0.15, () => anneau(P.pos.x, P.pos.z, ROUGE, 10 + k * 6, 0.9));
        flotter("VOLONTÉ DU ROI", vecDe(P, hautFig(P) * 1.4), "rouge");
        for (const i of e.c || []) { const q = pirates.get(i); if (q) { teinter(q, ROUGE, 1.2, 1); flotter("…", vecDe(q, hautFig(q) * 1.2), "bd-rate"); } }
        son("bd-rois");
        break;
      }
      case "objet": directObjet(e); break;
      case "prend": {
        const o = BD.objets.get(e.id);
        if (o) { o.pris = horloge; }
        if (P) {
          const M = vecDe(P, hautFig(P) * 0.6);
          if (e.o === "rhum") { gerbe(M, new THREE.Color(0.4, 1, 0.55), 20, 6, -4, 1, 1); flotter("RHUM : +PV", vecDe(P, hautFig(P) * 1.2), "vert"); son("rhum"); }
          else { gerbe(M, OR, 30, 9, 8, 1.1, 1.2); flotter("COFFRE : JAUGE PLEINE", vecDe(P, hautFig(P) * 1.2), "or"); son("coffre"); }
          P.saut = horloge;
        }
        break;
      }
      case "perdu": { const o = BD.objets.get(e.id); if (o) o.perdu = horloge; break; }
      case "fin": {
        BD.phase = "fin";
        const g = e.gagnant >= 0 ? pirates.get(e.gagnant) : null;
        if (g && g.etat === "debout") {
          fete = { p: g, prochain: horloge + 0.4 };
          focusCible = viser(g);
          focusCible.distance = 40;
          focusCible.angle = 0.2;
          focusCible.haut = 3.6;
          focusJusqua = Infinity;
          son("victoire");
        }
        break;
      }
      default: break;
    }
    surEvenement(e);
  }
  // les chiffres qui s'envolent : pas plus de « max » par seconde (avec 50 pirates, l'écran resterait illisible), et
  // aucun pendant le film d'une attaque en vedette
  function placePourChiffre(max) {
    if (cine) return false;
    BD.chiffres = (BD.chiffres || []).filter((t) => horloge - t < 1);
    if (BD.chiffres.length >= max) return false;
    BD.chiffres.push(horloge);
    return true;
  }
  // un pouvoir : en vedette (son film, la caméra, le carton, le cri) ou sur place
  function directPouvoir(e, A, B) {
    if (!A) return;
    const fruit = e.f;
    chauffer(e.a, e.r === 2 ? 8 : 4);
    const cles = new Set((e.c || []).map(([i]) => i));
    const pb = B && B.etat === "debout" ? B : [...cles].map((i) => pirates.get(i)).find((q) => q && q.etat === "debout") || null;
    const enVedette = !reduit && !cine && !fete && (e.r === 2 || (horloge - BD.vedette > 9 && !BD.roster.get(e.a)?.pnj) || horloge - BD.vedette > 16);
    let impact = SPE_LEGERE;
    let filme = false;
    if (enVedette && FILMS[fruit]) {
      const r = attaque(fruit, Math.max(0, Math.min(2, e.r)), { pa: A, pb, tag: "", vise: false });
      if (r) { impact = r.impact; BD.vedette = horloge; filme = true; }
    }
    if (!filme) {
      // sur place : la version courte de son pouvoir, et son nom au-dessus de lui (comme « ATTAQUE PUISSANTE »)
      const x = { pa: A, pb, tag: "", c: couleurFruit(fruit) };
      x.A = auMilieu(A);
      x.B = pb ? auMilieu(pb) : x.A.clone().add(new THREE.Vector3(A.pos.x - VOLCAN.x, 0, A.pos.z - VOLCAN.z).normalize().multiplyScalar(-6));
      x.P = pb ? piedDe(pb) : new THREE.Vector3(x.B.x, sol(x.B.x, x.B.z), x.B.z);
      x.vise = false;
      try { const r = FILMS_SIMPLES[Math.min(1, e.r)](x); impact = Math.min(1.2, r?.impact ?? SPE_LEGERE); } catch {}
      const nom = ATTAQUES[fruit]?.[Math.max(0, Math.min(2, e.r))];
      BD.nomsPouvoirs = (BD.nomsPouvoirs || []).filter((t) => horloge - t < 1.5);
      if (nom && !cine && BD.nomsPouvoirs.length < 3) { BD.nomsPouvoirs.push(horloge); flotter(nom, vecDe(A, hautFig(A) * 1.35), "bd-pouvoir"); }
      son(FILMS[fruit] && /^(feu|foudre|explosion|caoutchouc|tenebres|seisme|glace|magma|lumiere)$/.test(fruit) ? `fr-${fruit}` : "bd-pouvoir");
    }
    // ceux qu'il touche : le coup arrive à l'impact (leurs dégâts s'affichent là, et ils tombent là s'il le faut)
    for (const [i, d] of e.c || []) {
      const q = pirates.get(i);
      if (!q) continue;
      q.impactJusqua = Math.max(q.impactJusqua || 0, horloge + impact);
      chauffer(i, 2);
      plusTard(impact, () => {
        if (q.etat !== "debout" && !q.aTomber) return;
        const M = vecDe(q, hautFig(q) * 0.6);
        // (pendant le film d'une attaque en vedette, seuls ses propres chiffres s'envolent)
        const parle = filme || (!cine && placePourChiffre(8));
        if (d > 0) { if (parle) flotter(String(d), M.clone().add(new THREE.Vector3(0, hautFig(q) * 0.55, 0)), "bd-gros"); teinter(q, couleurFruit(fruit), 0.5, 1.1); geste(q, "touche"); gerbe(M, couleurFruit(fruit), 14, 8, 8, 0.8, 1); }
        else if (parle) flotter("RATÉ", M, "bd-rate");
      });
    }
    // les pouvoirs qui protègent ou soignent : autour de lui
    if (e.soin) plusTard(impact * 0.5, () => { gerbe(vecDe(A, 1), new THREE.Color(0.45, 1, 0.6), 24, 6, -5, 1.1, 1.1); flotter("SOIN", vecDe(A, hautFig(A) * 1.25), "vert"); });
    if (e.eclair != null) { const q = pirates.get(e.eclair); if (q) plusTard(impact, () => { const H = vecDe(q, 34), M = vecDe(q, hautFig(q) * 0.5); eclair(H, M, new THREE.Color(0.6, 0.95, 1), 0.5); gerbe(M, new THREE.Color(0.6, 0.95, 1), 16, 8, 6); }); }
  }
  // les coffres et les tonneaux de rhum : un tonneau descend en parachute, un coffre sort du sable ; ils brillent en attendant
  function directObjet(e) {
    const g = new THREE.Group();
    if (e.o === "rhum") {
      const c1 = new THREE.Mesh(geoCercle, matCercle), c2 = new THREE.Mesh(geoCercle, matCercle);
      c1.position.y = 0.38; c2.position.y = -0.38;
      const para = new THREE.Mesh(geoParachute, matParachute);
      para.position.y = 2.6;
      const fils = new THREE.LineSegments(geoSuspentes, matSuspentes);
      g.add(new THREE.Mesh(geoTonneau, matTonneau), c1, c2, para, fils);
      g.userData = { para, fils };
    } else {
      const caisse = new THREE.Mesh(geoCaisse, matCoffre), ferrure = new THREE.Mesh(geoFerrure, matOr);
      caisse.position.y = ferrure.position.y = 0.48;
      const couvercle = new THREE.Mesh(geoCouvercle, matCoffre);
      couvercle.position.set(0, 1.13, 0);
      g.add(caisse, ferrure, couvercle);
    }
    const lueurObj = new THREE.Sprite(new THREE.SpriteMaterial({ map: texHaloOr, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }));
    lueurObj.position.y = 0.8;
    g.add(lueurObj);
    g.userData.lueur = lueurObj;
    g.scale.setScalar(1.2);
    scene.add(g);
    BD.objets.set(e.id, { g, sorte: e.o, x: e.x, z: e.z, t0: horloge, pris: 0, perdu: 0 });
    son(e.o === "rhum" ? "bd-parachute" : "bd-coffre-sort");
  }
  function animerObjets() {
    for (const [id, o] of BD.objets) {
      const ys = sol(o.x, o.z) + (o.sorte === "rhum" ? 0.8 : 0);
      const u = horloge - o.t0;
      const fin = o.pris || o.perdu;
      if (fin && horloge - fin > 0.5) { scene.remove(o.g); o.g.userData.lueur.material.dispose(); BD.objets.delete(id); continue; }
      let y = ys, k = 1.2;
      if (o.sorte === "rhum") { const c = Math.min(1, u / 1.6); y = ys + 30 * (1 - (1 - (1 - c) ** 2)) * 1; o.g.userData.para.scale.set(1, c < 1 ? 0.75 : Math.max(0.04, 0.75 - (u - 1.6) * 3), 1); o.g.userData.fils.visible = c < 1; o.g.rotation.z = Math.sin(u * 6) * 0.2 * (1 - c); }
      else { const c = Math.min(1, u / 0.5); y = ys - 1.5 * (1 - c); }
      if (fin) k *= Math.max(0.001, 1 - (horloge - fin) / 0.5);
      o.g.position.set(o.x, y, o.z);
      o.g.scale.setScalar(k);
      o.g.userData.lueur.material.opacity = 0.45 + 0.25 * Math.sin(horloge * 4);
      o.g.userData.lueur.scale.setScalar(4 + Math.sin(horloge * 3));
      if (o.sorte !== "rhum") o.g.rotation.y = horloge * 0.6;
    }
  }
  // ---------- chaque image : le temps de la bataille, les positions, les événements, la caméra, les noms ----------
  function animerDirect(dt) {
    const S = BD.snaps;
    if (S.length) {
      const direct = BD.horloge ? BD.horloge() : BD.tRecu + (performance.now() - BD.recu) / 1000;
      const vise = direct - RETARD_DIRECT;
      const ecart = vise - BD.tv;
      if (ecart > 6 || ecart < -2) BD.tv = vise;
      else BD.tv += dt * (ecart > 0.1 ? 1 + Math.min(1.2, ecart * 0.9) : ecart < -0.06 ? 0.5 : 1);
      // les événements dont l'heure est venue
      while (BD.file.length && BD.file[0].t <= BD.tv) directJouer(BD.file.shift().e);
      // les positions
      const T = aTemps(BD.tv);
      if (T) {
        niveau = niveauCible = T.a.niveau + ((T.b?.niveau ?? T.a.niveau) - T.a.niveau) * T.u;
        for (const pa of T.a.pirates) {
          const p = pirates.get(pa.i);
          if (!p) continue;
          const pb = T.b?.pirates?.[pa.i] || pa;
          const x = pa.x + (pb.x - pa.x) * T.u, z = pa.z + (pb.z - pa.z) * T.u;
          let da = pb.angle - pa.angle;
          da = Math.atan2(Math.sin(da), Math.cos(da));
          const ang = pa.angle + da * T.u;
          if (p.etat === "debout" && !p.aTomber) {
            const vx = x - p.cible.x, vz = z - p.cible.z;
            p.vitDirect = Math.hypot(vx, vz) / Math.max(1e-3, dt);
            p.cible = { x, z };
            p.regard = Math.PI / 2 - ang;
          }
          p.etatDirect = pa;
          // (arrivé en cours de route : ceux qui étaient déjà tombés restent des tombes ; un pirate relevé se relève)
          if (pa.ko && p.etat === "debout" && !p.aTomber && !BD.file.some((f) => f.e.t === "ko" && f.e.b === pa.i)) { p.etat = "tombe"; p.fige = true; poserTombe(p); }
          if (!pa.ko && p.etat !== "debout" && !p.anim && !BD.file.some((f) => f.e.t === "revie" && f.e.i === pa.i)) { releverDirect(p); p.pos = { x, z }; p.cible = { x, z }; }
        }
      }
    }
    // la chaleur redescend
    for (const [i, c] of BD.chaleur) { const n = c * Math.exp(-dt * 0.45); if (n < 0.05) BD.chaleur.delete(i); else BD.chaleur.set(i, n); }
    animerObjets();
    // la caméra (le réalisateur) : en alternance, un plan large (tous ceux qui restent) et un plan serré sur le combat le
    // plus chaud ; quand il en reste peu, elle les garde tous, de près
    if (!fete && !cine) {
      BD.camT -= dt;
      BD.planT -= dt;
      if (BD.planT <= 0) { BD.plan = BD.plan === "serre" ? "large" : "serre"; BD.planT = BD.plan === "serre" ? 7.5 : 5; }
      if (BD.camT <= 0) {
        BD.camT = 0.35;
        const vivants = [...pirates.values()].filter((p) => p.etat === "debout");
        if (BD.phase !== "combat" || vivants.length === 0) { BD.cam = { x: 2, z: -2, distance: 96 }; }
        else {
          const tous = (liste) => {
            let sx = 0, sz = 0;
            for (const p of liste) { sx += p.pos.x; sz += p.pos.z; }
            const cx = sx / liste.length, cz = sz / liste.length;
            const d = liste.map((p) => Math.hypot(p.pos.x - cx, p.pos.z - cz)).sort((a, b) => a - b);
            return { cx, cz, r: d[Math.min(d.length - 1, Math.floor(d.length * 0.85))] || 0 };
          };
          if (vivants.length <= 6 || BD.plan === "large") {
            const { cx, cz, r } = tous(vivants);
            BD.cam = { x: cx, z: cz, distance: Math.max(vivants.length <= 3 ? 40 : 46, Math.min(104, r * 2.3 + 34)) };
          } else {
            // le plus chaud, et ceux qui sont autour de lui
            let chaud = vivants[0], max = -1;
            for (const p of vivants) { const c = BD.chaleur.get(p.k) || 0; if (c > max) { max = c; chaud = p; } }
            if (BD.vedettePlan && pirates.get(BD.vedettePlan)?.etat === "debout" && (BD.chaleur.get(BD.vedettePlan) || 0) > max * 0.5) chaud = pirates.get(BD.vedettePlan);
            BD.vedettePlan = chaud.k;
            const pres = vivants.filter((p) => Math.hypot(p.pos.x - chaud.pos.x, p.pos.z - chaud.pos.z) < 14);
            const { cx, cz, r } = tous(pres);
            BD.cam = { x: cx, z: cz, distance: Math.max(36, Math.min(56, r * 2.2 + 32)) };
          }
        }
      }
      if (!focusCible || focusJusqua !== Infinity) { focusCible = { x: BD.cam.x, z: BD.cam.z, distance: BD.cam.distance, angle: 0.42, haut: 4 }; focusJusqua = Infinity; }
      focusCible.x += (BD.cam.x - focusCible.x) * Math.min(1, dt * 1.2);
      focusCible.z += (BD.cam.z - focusCible.z) * Math.min(1, dt * 1.2);
      focusCible.distance += (BD.cam.distance - focusCible.distance) * Math.min(1, dt * 0.9);
      // (plus elle s'approche, plus elle monte : on voit les pirates par-dessus les palmiers)
      focusCible.angle = 0.42 + Math.max(0, Math.min(1, (100 - focusCible.distance) / 55)) * 0.5;
      focusCible.haut = 2;
    }
  }
  // les pseudos et les barres de vie (au-dessus de chaque pirate)
  function etiquettesDirect(r) {
    if (!couche) return;
    // (de loin, les pseudos rapetissent : l'île reste lisible avec 50 pirates)
    const echelleNoms = Math.max(0.62, Math.min(1.08, 58 / Math.max(20, distance)));
    for (const p of pirates.values()) {
      if (!p.direct) continue;
      let L = BD.labels.get(p.k);
      const info = BD.roster.get(p.k) || {};
      if (!L) {
        const e = document.createElement("div");
        e.className = "bd-nom";
        const n = document.createElement("b");
        const barre = document.createElement("i");
        const plein = document.createElement("s");
        barre.append(plein);
        e.append(n, barre);
        couche.append(e);
        L = { e, n, plein, pv: 1, texte: "" };
        BD.labels.set(p.k, L);
      }
      const texte = `${info.rois ? "♛ " : ""}${info.nom || "Pirate"}`;
      if (L.texte !== texte) { L.texte = texte; L.n.textContent = texte; L.n.style.color = couleurLisible(info.couleur); }
      const s = p.etatDirect;
      const vivant = p.etat === "debout" || Boolean(p.aTomber);
      const pv = s && info.pvMax ? Math.max(0, Math.min(1, s.pv / info.pvMax)) : vivant ? 1 : 0;
      L.pv += (pv - L.pv) * 0.25;
      L.plein.style.width = `${(L.pv * 100).toFixed(1)}%`;
      L.plein.style.background = L.pv > 0.5 ? "#3ddc84" : L.pv > 0.25 ? "#ffc83d" : "#ff4d3d";
      const pret = Boolean(s && s.f & 2) && vivant;
      L.e.classList.toggle("pret", pret);
      L.e.classList.toggle("membre", Boolean(info.membre));
      const montrer = vivant || (p.anim && horloge - p.anim.t0 < 1.2);
      if (!montrer) { L.e.hidden = true; continue; }
      v3.set(p.groupe.position.x, p.groupe.position.y + hautFig(p) + 1.1, p.groupe.position.z).project(camera);
      L.e.hidden = v3.z > 1 || Math.abs(v3.x) > 1.15 || Math.abs(v3.y) > 1.15;
      if (!L.e.hidden) L.e.style.transform = `translate(${((v3.x + 1) / 2) * r.width}px, ${((1 - v3.y) / 2) * r.height}px) translate(-50%, -100%) scale(${echelleNoms.toFixed(3)})`;
      L.e.style.opacity = vivant ? "1" : String(Math.max(0, 1 - (horloge - (p.anim?.t0 ?? horloge)) / 1.2));
    }
  }

  // ---------- l'animation ----------
  let horloge = 0, raf = 0, enPause = true, arrete = false, l = 1, h = 1, hauteurLisse = 30;
  const v3 = new THREE.Vector3();
  function placerMouettes(t) {
    for (const m of mouettes) {
      const a = m.ph + t * m.v, sens = m.v < 0 ? -1 : 1;
      m.g.position.set(m.cx + Math.cos(a) * m.r, Math.max(m.h, niveau + 16) + Math.sin(t * 0.7 + m.ph) * 2.2, m.cz + Math.sin(a) * m.r);
      m.g.rotation.set(0, Math.atan2(-Math.sin(a) * sens, Math.cos(a) * sens), -sens * 0.22, "YXZ");
      const bat = Math.sin(t * 6.5 + m.ph) * (0.22 + 0.36 * (0.5 + 0.5 * Math.sin(t * 0.37 + m.ph * 3)));
      m.ad.rotation.z = bat;
      m.ag.rotation.z = -bat;
      m.g.visible = m.g.position.distanceToSquared(camera.position) > 34 * 34;
    }
  }
  placerMouettes(0);
  function animer(dt, dtVrai = dt) {
    const t = horloge;
    uCiel.uT.value = t;
    majLumieres();
    // les éclairs au loin, de temps en temps
    uCiel.uEclair.value = Math.max(0, uCiel.uEclair.value - dt * 3);
    if (!reduit && Math.random() < dt * (BD.tempete ? 0.6 : 0.08)) uCiel.uEclair.value = 0.6 + Math.random() * 0.4;
    // la marée monte doucement jusqu'à son niveau
    niveau += (niveauCible - niveau) * Math.min(1, dt * 0.6);
    uMer.uNiveau.value = niveau;
    // le modèle : le vent dans ses plantes, et la mer qui les avale une à une
    uPlantes.uT.value = reduit ? 0 : t;
    uPlantes.uNiveau.value = niveau;
    // (l'île dessinée par le site) les palmiers sous l'eau disparaissent
    for (const p of palmiers) {
      p.groupe.visible = p.y > niveau + 0.3;
      if (!reduit) p.palmes.rotation.z = Math.sin(t * 1.3 + p.phase) * 0.05;
    }
    // la fumée monte, les braises jaillissent
    for (const s of fumees) {
      const u = s.userData;
      const tt = (u.t + t * u.v) % 1;
      const dx = tt * tt * 95 + u.ox * (0.3 + tt);
      s.position.set(VOLCAN.x + dx, sommet + tt * 62, VOLCAN.z - tt * 22 + u.oz);
      const k2 = 5 + tt * 26;
      s.scale.set(k2, k2, 1);
      s.material.opacity = (0.22 - tt * 0.14) * Math.min(1, tt * 8);
    }
    for (let k = 0; k < NBR; k++) {
      const a = vieBraises[k * 4], b = vieBraises[k * 4 + 1], c = vieBraises[k * 4 + 2], v = vieBraises[k * 4 + 3];
      const tt = (a + t * 0.12 * v) % 1;
      posBraises[k * 3] = VOLCAN.x + (b - 0.5) * (6 + tt * 60) + tt * 20;
      posBraises[k * 3 + 1] = sommet + tt * 55 - tt * tt * 12;
      posBraises[k * 3 + 2] = VOLCAN.z + (c - 0.5) * (6 + tt * 30);
    }
    geoBraises.attributes.position.needsUpdate = true;
    lueurVolcan.intensity = 900 * (0.85 + 0.15 * Math.sin(t * 3.7) * Math.sin(t * 1.3));
    if (!reduit) { texLave.offset.x = -t * 0.18; matLac.map.offset.set(Math.sin(t * 0.21) * 0.3, t * 0.04); }
    halo.material.opacity = 0.75 + 0.15 * Math.sin(t * 2.2);
    // la vie autour : les mouettes, les navires qui tanguent, les torches, les lucioles
    if (!reduit) placerMouettes(t);
    for (const n of navires) {
      n.g.position.y = niveau - 0.9 * n.taille + (reduit ? 0 : Math.sin(t * 0.9 + n.ph) * 0.25);
      if (!reduit) { n.g.rotation.z = Math.sin(t * 0.7 + n.ph) * 0.04; n.g.rotation.x = Math.sin(t * 0.5 + n.ph * 2) * 0.03; }
      n.lanterne.scale.setScalar(3.4 * (0.9 + (reduit ? 0 : 0.12 * Math.sin(t * 9 + n.ph))));
    }
    for (const tr of torches) {
      const allumee = tr.y > niveau + 0.5;
      tr.flamme.visible = tr.lueurSol.visible = allumee;
      tr.poteau.visible = tr.y > niveau - 1.6;
      if (!allumee) continue;
      const f = reduit ? 1 : 0.85 + 0.2 * Math.sin(t * 11 + tr.ph) * Math.sin(t * 7.3 + tr.ph * 2);
      tr.flamme.scale.set(1.5 * f, 2.2 * f, 1);
      tr.lueurSol.material.opacity = 0.5 * f;
    }
    if (!reduit) {
      const pl = geoLucioles.attributes.position.array;
      for (let k = 0; k < NL; k++) {
        const bx = baseLucioles[k * 4], by = baseLucioles[k * 4 + 1], bz = baseLucioles[k * 4 + 2], ph = baseLucioles[k * 4 + 3];
        const noyee = by < niveau + 0.5;
        pl[k * 3] = bx + Math.sin(t * 0.6 + ph) * 1.3;
        pl[k * 3 + 1] = noyee ? -50 : by + 2 + Math.sin(t * 0.9 + ph * 2) * 0.9;
        pl[k * 3 + 2] = bz + Math.cos(t * 0.5 + ph * 1.7) * 1.3;
      }
      geoLucioles.attributes.position.needsUpdate = true;
      lucioles.material.opacity = 0.7 + 0.3 * Math.sin(t * 3.1);
    }
    // les événements du round, l'un après l'autre ; puis ceux qui devaient tomber sans événement à eux
    // (pendant le film d'une attaque, la file attend ; ce qui suit garde son rythme)
    while (file.length && file[0].t0 <= horloge && !cine) {
      const e = file.shift();
      const retard = horloge - e.t0;
      if (retard > 0.1) for (const f of file) f.t0 += retard;
      jouer(e.l);
    }
    if (!file.length && !enVol && !cine && !(combat && combat.phase === "choc" && combat.etapes < 2)) {
      for (const p of pirates.values()) if (p.aTomber && p.etat === "debout") tomber(p, p.aTomber);
    }
    for (let k = effets.length - 1; k >= 0; k--) {
      const e = effets[k];
      const u = (horloge - e.t0) / e.duree;
      if (u < 0) continue;
      e.maj(Math.min(1, u));
      if (u >= 1) { e.fin?.(); effets.splice(k, 1); }
    }
    if (BD.actif) animerDirect(dt);
    if (combat) animerCombat();
    animerCinema(dtVrai);
    // la fête
    if (fete) {
      const p = fete.p;
      if (!reduit && horloge >= fete.prochain) { fete.prochain = horloge + 0.45 + Math.random() * 0.75; feu(); }
      faisceau.visible = p.etat === "debout";
      faisceau.position.set(p.groupe.position.x, p.groupe.position.y + 42, p.groupe.position.z);
      faisceau.material.opacity = 0.13 + 0.05 * Math.sin(t * 2.4);
      faisceau.rotation.y = t * 0.3;
    }
    // la caméra
    const enFocus = focusCible && horloge < focusJusqua;
    if (!glisse && !reduit && (!enFocus || fete || BD.actif)) azimutCible += dt * (fete ? 0.09 : BD.actif ? 0.035 : 0.045);
    azimut += (azimutCible - azimut) * Math.min(1, dt * 3);
    if (!enFocus && focusCible && horloge >= focusJusqua) focusCible = null;
    const cx = enFocus ? focusCible.x : 0, cz = enFocus ? focusCible.z : 0;
    // en portrait (téléphone) on recule pour garder l'île entière
    const recul = l / h < 1.2 ? Math.min(1.8, Math.pow(1.25 / Math.max(0.45, l / h), 0.9)) : 1;
    distanceCible = (enFocus ? focusCible.distance : 100) * recul;
    distance += (distanceCible - distance) * Math.min(1, dt * 1.6);
    vise.set(cx, enFocus ? sol(cx, cz) + (focusCible.haut ?? 10) : 10, cz);
    visee.lerp(vise, Math.min(1, dt * 1.8));
    angleCam += ((enFocus ? focusCible.angle ?? 0.5 : 0.3) - angleCam) * Math.min(1, dt * 2);
    camera.position.set(visee.x + Math.cos(azimut) * distance, visee.y + angleCam * distance, visee.z + Math.sin(azimut) * distance);
    // la caméra ne passe jamais à travers l'île : on la remonte si la vue est bouchée
    {
      let y = Math.max(camera.position.y, hauteur(camera.position.x, camera.position.z) + 6, niveau + 4);
      if (enFocus) for (let k = 1; k < 7; k++) {
        const f = k / 8;
        const hx = camera.position.x + (visee.x - camera.position.x) * f, hz = camera.position.z + (visee.z - camera.position.z) * f;
        const besoin = (hauteur(hx, hz) + 3.5 - visee.y * f) / (1 - f);
        if (besoin > y) y = besoin;
      }
      hauteurLisse += (y - hauteurLisse) * Math.min(1, dt * 4);
      camera.position.y = Math.max(y - 0.001, hauteurLisse);
    }
    // le choc d'un duel secoue la caméra
    if (tremblement > 0) {
      camera.position.x += (Math.random() - 0.5) * tremblement * 2.2;
      camera.position.y += (Math.random() - 0.5) * tremblement * 2.2;
      tremblement = Math.max(0, tremblement - dt * 1.3);
    }
    placerCamera(dtVrai); // (le tour de l'île, ou le film d'une attaque)
    ciel.position.copy(camera.position);
    uMer.uCam.value.copy(camera.position);
    // les pirates : ils vont vers leur place (en sautant), l'affiche regarde la caméra, ceux du duel grandissent
    const r = canvas.getBoundingClientRect();
    for (const p of pirates.values()) {
      const but = p.arene || p.cible;
      const vitesse = Math.min(1, dt * (p.vite || (p.arene ? 3.2 : 2)));
      let pasX = (but.x - p.pos.x) * vitesse, pasZ = (but.z - p.pos.z) * vitesse;
      if (p.figure && !p.direct && p.etat === "debout") { const m = Math.hypot(pasX, pasZ), maxi = 7.5 * FIG_K * p.echelle * dt; if (m > maxi) { pasX *= maxi / m; pasZ *= maxi / m; } } // (à pied, il ne file pas comme une affiche)
      p.pos.x += pasX;
      p.pos.z += pasZ;
      const y = sol(p.pos.x, p.pos.z);
      let ox = 0, oy = 0, oz = 0;
      if (p.direct) {
        // (la bataille en direct) il tombe du ciel en arrivant ; il court par petits bonds
        if (p.arrivee != null) {
          const ua = (horloge - p.arrivee) / 0.7;
          if (ua < 1) oy += (1 - ua) * (1 - ua) * 34;
          else { p.arrivee = null; gerbe(new THREE.Vector3(p.pos.x, y + 0.3, p.pos.z), TERRE, 12, 6, 12, 0.7); son("bd-atterrit"); }
        }
        if (!reduit && !p.figure && p.etat === "debout" && (p.vitDirect || 0) > 1.5) oy += Math.abs(Math.sin(horloge * 13 + p.phase)) * 0.55;
      }
      if (p.saut !== null) {
        const sv = (horloge - p.saut) / 0.45;
        if (sv >= 1) p.saut = null;
        else if (sv > 0) oy += Math.sin(sv * Math.PI) * 1.6;
      }
      if (p.trajet > 0) {
        const reste = Math.hypot(but.x - p.pos.x, but.z - p.pos.z);
        if (reste < 0.3) p.trajet = 0;
        else if (!reduit && !p.figure) oy += Math.sin(Math.PI * Math.min(1, reste / p.trajet)) * Math.min(4, p.trajet * 0.18);
      }
      if (p.elan) {
        const se = (horloge - p.elan.t0) / 0.5;
        if (se >= 1) p.elan = null;
        else { const ke = Math.sin(se * Math.PI) * (p.elan.force ?? 0.6); ox += (p.elan.x - p.pos.x) * ke; oz += (p.elan.z - p.pos.z) * ke; }
      }
      const enDuel = Boolean(combat && (combat.a === p || combat.b === p));
      if (enDuel) { const o = decalageCombat(p); ox += o.x; oy += o.y; oz += o.z; }
      p.groupe.position.set(p.pos.x + ox, y + oy, p.pos.z + oz);
      p.tete.rotation.y = Math.atan2(camera.position.x - p.groupe.position.x, camera.position.z - p.groupe.position.z);
      const enFete = fete?.p === p;
      const cible = p.direct ? (enFete ? 1.5 : BD.echelle) : (enFete ? 2.1 : enDuel ? 1.7 : p.d.top && p.d.vivant ? 1.3 : 1) * 1.35;
      p.echelle += (cible - p.echelle) * Math.min(1, dt * 4);
      if (p.etat === "debout") {
        p.groupe.scale.setScalar(p.echelle);
        // pendant le suspense, les deux affiches tremblent et se penchent l'une vers l'autre
        const tension = enDuel && combat.phase === "face" ? Math.min(1, (horloge - combat.t0) / 6) : 0;
        const penche = enDuel ? (combat.a === p ? -1 : 1) * 0.07 : 0;
        p.tete.rotation.z = reduit ? 0 : Math.sin(t * 1.8 + p.phase) * 0.04 * (enDuel ? 2.2 : 1) + penche + Math.sin(t * 37 + p.phase) * 0.03 * tension;
        p.aura.material.map = enDuel ? (combat.a === p ? texHaloBleu : texHaloRouge) : texHaloOr;
        p.aura.material.opacity += ((enDuel || enFete ? 0.95 : p.d.top ? 0.6 : 0) - p.aura.material.opacity) * Math.min(1, dt * 4);
        if (p.fruitId) {
          const f = reduit ? 0 : Math.sin(t * 2.2 + p.phase);
          p.fruit.position.y = p.fruitY + f * 0.16;
          p.fruitLueur.position.y = p.fruit.position.y;
          p.fruitLueur.material.opacity = p.fruit.visible ? (p.fruitRelique ? 0.26 : 0.5) + 0.2 * f * (p.fruitRelique ? 0.5 : 1) : 0;
        }
      }
      // la chute
      if (p.anim) {
        const u = (horloge - p.anim.t0) / 1.4;
        const c = p.anim.cause;
        if (u >= 1) { p.anim = null; p.vite = 0; poserTombe(p); p.groupe.rotation.set(0, 0, 0); p.tete.rotation.set(0, 0, 0); p.groupe.position.y = y; p.groupe.scale.setScalar(1); }
        else if (c === "absurde") { p.groupe.position.y = y + u * u * 30; p.groupe.rotation.y = u * 20; p.groupe.scale.setScalar(p.echelle * (1 - u)); }
        else if (c === "bete" || c === "maree" || c === "piege") { p.groupe.position.y = y - u * u * 9; p.groupe.rotation.z = u * 0.6; }
        else {
          // il tombe en arrière, à l'opposé de la caméra (jamais sur elle) ; un pirate, lui, tombe avec son propre corps
          const k = Math.min(1, u * (p.figure ? 2.35 : 1.6)) ** 2;
          if (!p.figure) {
            p.groupe.rotation.order = "YXZ";
            p.groupe.rotation.y = p.tete.rotation.y;
            p.tete.rotation.y = 0;
            p.groupe.rotation.x = -k * 1.45;
            p.groupe.rotation.z = Math.sin(u * 14) * 0.06 * (1 - u);
          }
          if (k >= 1 && !p.anim.boum) { p.anim.boum = true; gerbe(new THREE.Vector3(p.groupe.position.x, y + 0.6, p.groupe.position.z), TERRE, 18, 6, 12); }
        }
      }
      if (p.etat === "tombe" && !p.anim) {
        // les tombes du bord partent avec la marée
        p.tombe.visible = hauteur(p.pos.x, p.pos.z) > niveau + 0.2;
      }
      // le nom : seulement pour la tête de liste et le survivant (pendant le duel, le face-à-face donne déjà les noms)
      const montrer = !p.direct && p.etat === "debout" && !enDuel && ((p.d.top && p.d.vivant) || enFete);
      const e = etiquettes.get(p.k);
      if (montrer) {
        v3.set(p.groupe.position.x, p.groupe.position.y + 9 * p.echelle, p.groupe.position.z).project(camera);
        const el = etiquette(p.k, `${p.d.nom} · ${court(p.d.prime)} ฿`, "or");
        if (el) { el.style.transform = `translate(${((v3.x + 1) / 2) * r.width}px, ${((1 - v3.y) / 2) * r.height}px) translate(-50%, -100%)`; el.hidden = v3.z > 1; }
      } else if (e) e.hidden = true;
    }
    if (BD.actif) etiquettesDirect(r);
    // ce qui s'envole
    for (let k = flottants.length - 1; k >= 0; k--) {
      const f = flottants[k];
      const u = (horloge - f.t0) / 2.4;
      if (u >= 1) { f.e.remove(); flottants.splice(k, 1); continue; }
      v3.copy(f.monde).setY(f.monde.y + u * 7).project(camera);
      f.e.style.transform = `translate(${((v3.x + 1) / 2) * r.width}px, ${((1 - v3.y) / 2) * r.height}px) translate(-50%, -50%) scale(${0.8 + Math.min(1, u * 6) * 0.3})`;
      f.e.style.opacity = String(Math.min(1, (1 - u) * 3));
    }
    for (let k = eclats.length - 1; k >= 0; k--) {
      const s = eclats[k];
      const u = s.userData;
      u.vie += dt;
      u.v.y -= u.g * dt;
      s.position.addScaledVector(u.v, dt);
      s.material.opacity = Math.max(0, 1 - u.vie / u.max);
      if (u.vie > u.max) { scene.remove(s); s.material.dispose(); eclats.splice(k, 1); }
    }
  }
  let facteur = 1; // la vitesse du temps sur l'île (la rediff peut passer en ×2)
  // ---------- la lueur (ordinateur seulement) et les « impact frames » ----------
  // La lueur : l'île se dessine dans une image en haute dynamique ; ce qui dépasse le blanc (le feu, la lave, la foudre, la
  // lumière, les éclats) est flouté en petit et rajouté autour. Les impact frames : au coup d'une attaque, 2 ou 3 images en
  // noir et blanc tranché, en négatif, avec des traits d'encre (rouges pour l'ultime), comptées en vrai temps (le ralenti ne
  // les allonge pas). Sur téléphone, pas de lueur, et l'impact frame est un simple négatif. Rien en « mouvements réduits ».
  let reel = 0, impactSeq = null;
  function impactFrame(rang) {
    if (reduit) return;
    const ROUGE = new THREE.Color(0.95, 0.1, 0.08);
    impactSeq = { t0: reel, etapes: rang === 2 ? [[0.07, 1, BLANC], [0.05, 0, BLANC], [0.07, 1, ROUGE], [0.04, 0, BLANC]] : rang === 1 ? [[0.06, 1, BLANC], [0.05, 0, BLANC]] : [[0.065, 1, BLANC]] };
  }
  function impactActuel() {
    if (!impactSeq) return null;
    let t = reel - impactSeq.t0;
    for (const e of impactSeq.etapes) { if (t < e[0]) return e; t -= e[0]; }
    impactSeq = null;
    return null;
  }
  const quadScene = new THREE.Scene(), quadCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2));
  quad.frustumCulled = false;
  quadScene.add(quad);
  const VERT_QUAD = "varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }";
  const passe = (frag, uniforms, toneMapped = false) => new THREE.ShaderMaterial({ vertexShader: VERT_QUAD, fragmentShader: frag, uniforms, depthTest: false, depthWrite: false, toneMapped });
  let post = null;
  const peutLueur = !petit && !reduit && rendu.capabilities.isWebGL2 && (rendu.extensions.has("EXT_color_buffer_float") || rendu.extensions.has("EXT_color_buffer_half_float"));
  if (peutLueur) {
    const cible = (samples = 0) => new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples, depthBuffer: samples > 0 });
    const P = { scene: cible(4), l1: cible(), l1b: cible(), l2: cible(), l2b: cible(), taille: new THREE.Vector2(-1, -1) };
    P.reduire = passe(`uniform sampler2D tSrc; uniform vec2 uTexel; uniform float uSeuil; varying vec2 vUv;
      vec3 lire(vec2 u) { vec3 c = texture2D(tSrc, u).rgb; return any(isnan(c)) || any(isinf(c)) ? vec3(0.0) : c; } // (un point « fou » resterait un point : il ne s'étale pas en carré noir)
      void main() {
        vec3 c = (lire(vUv + uTexel * vec2(-1.0, -1.0)) + lire(vUv + uTexel * vec2(1.0, -1.0)) + lire(vUv + uTexel * vec2(-1.0, 1.0)) + lire(vUv + uTexel * vec2(1.0, 1.0))) * 0.25;
        float m = max(c.r, max(c.g, c.b));
        gl_FragColor = vec4(c * smoothstep(uSeuil, uSeuil + 0.8, m), 1.0);
      }`, { tSrc: { value: null }, uTexel: { value: new THREE.Vector2() }, uSeuil: { value: 1.1 } });
    P.flou = passe(`uniform sampler2D tSrc; uniform vec2 uDir; varying vec2 vUv;
      void main() {
        vec3 c = texture2D(tSrc, vUv).rgb * 0.2270270270;
        c += (texture2D(tSrc, vUv + uDir * 1.3846153846).rgb + texture2D(tSrc, vUv - uDir * 1.3846153846).rgb) * 0.3162162162;
        c += (texture2D(tSrc, vUv + uDir * 3.2307692308).rgb + texture2D(tSrc, vUv - uDir * 3.2307692308).rgb) * 0.0702702703;
        gl_FragColor = vec4(c, 1.0);
      }`, { tSrc: { value: null }, uDir: { value: new THREE.Vector2() } });
    P.final = passe(`uniform sampler2D tScene; uniform sampler2D tL1; uniform sampler2D tL2; uniform float uLueur;
      uniform float uImpact; uniform float uInverse; uniform vec3 uTeinte; uniform vec2 uTexel; varying vec2 vUv;
      float lum(vec3 c) { float l = dot(c, vec3(0.2126, 0.7152, 0.0722)); return l / (1.0 + l); }
      void main() {
        vec3 c = texture2D(tScene, vUv).rgb + (texture2D(tL1, vUv).rgb * 0.9 + texture2D(tL2, vUv).rgb * 0.75) * uLueur;
        gl_FragColor = vec4(c, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        if (uImpact > 0.5) {
          float gx = lum(texture2D(tScene, vUv + vec2(uTexel.x, 0.0)).rgb) - lum(texture2D(tScene, vUv - vec2(uTexel.x, 0.0)).rgb);
          float gy = lum(texture2D(tScene, vUv + vec2(0.0, uTexel.y)).rgb) - lum(texture2D(tScene, vUv - vec2(0.0, uTexel.y)).rgb);
          float trait = smoothstep(0.06, 0.13, length(vec2(gx, gy)));
          float v = smoothstep(0.42, 0.48, dot(gl_FragColor.rgb, vec3(0.299, 0.587, 0.114)));
          v = mix(v, 1.0 - v, uInverse);
          v = mix(v, 1.0 - v, trait);
          gl_FragColor.rgb = mix(vec3(0.03, 0.02, 0.03), uTeinte, v);
        }
      }`, { tScene: { value: null }, tL1: { value: null }, tL2: { value: null }, uLueur: { value: 0.85 }, uImpact: { value: 0 }, uInverse: { value: 1 }, uTeinte: { value: new THREE.Color(1, 1, 1) }, uTexel: { value: new THREE.Vector2() } }, true);
    post = P;
  }
  const tailleTampon = new THREE.Vector2();
  function passer(mat, vers) { quad.material = mat; rendu.setRenderTarget(vers); rendu.render(quadScene, quadCam); }
  function rendre() {
    if (!programmesPrets) return;
    suivreFigures(horloge);
    const e = impactActuel();
    if (e) voileEcran.visible = false; // (l'impact frame reste pure : pas d'éclair coloré par-dessus)
    if (!post) {
      negatif.visible = Boolean(e && e[1]);
      if (negatif.visible) { negatif.material.color.copy(e[2]); const hh = 2 * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2); negatif.scale.set(hh * camera.aspect * 1.05, hh * 1.05, 1); }
      rendreJuste(rendu, scene, camera);
      return;
    }
    const P = post;
    rendu.getDrawingBufferSize(tailleTampon);
    if (!tailleTampon.equals(P.taille)) {
      P.taille.copy(tailleTampon);
      const w = tailleTampon.x, hb = tailleTampon.y;
      P.scene.setSize(w, hb);
      P.l1.setSize(Math.ceil(w / 4), Math.ceil(hb / 4)); P.l1b.setSize(Math.ceil(w / 4), Math.ceil(hb / 4));
      P.l2.setSize(Math.ceil(w / 8), Math.ceil(hb / 8)); P.l2b.setSize(Math.ceil(w / 8), Math.ceil(hb / 8));
    }
    // l'île (sans les calques de l'écran), en haute dynamique
    camera.layers.set(0);
    rendu.setRenderTarget(P.scene);
    rendreJuste(rendu, scene, camera);
    // la lueur : ce qui dépasse le blanc, réduit, flouté, deux fois (une lueur serrée, une large)
    const w = P.taille.x, hb = P.taille.y;
    P.reduire.uniforms.tSrc.value = P.scene.texture; P.reduire.uniforms.uTexel.value.set(1 / w, 1 / hb); P.reduire.uniforms.uSeuil.value = 1.1;
    passer(P.reduire, P.l1);
    P.flou.uniforms.tSrc.value = P.l1.texture; P.flou.uniforms.uDir.value.set(1 / P.l1.width, 0); passer(P.flou, P.l1b);
    P.flou.uniforms.tSrc.value = P.l1b.texture; P.flou.uniforms.uDir.value.set(0, 1 / P.l1.height); passer(P.flou, P.l1);
    P.reduire.uniforms.tSrc.value = P.l1.texture; P.reduire.uniforms.uTexel.value.set(1 / P.l1.width, 1 / P.l1.height); P.reduire.uniforms.uSeuil.value = -1;
    passer(P.reduire, P.l2);
    P.flou.uniforms.tSrc.value = P.l2.texture; P.flou.uniforms.uDir.value.set(1 / P.l2.width, 0); passer(P.flou, P.l2b);
    P.flou.uniforms.tSrc.value = P.l2b.texture; P.flou.uniforms.uDir.value.set(0, 1 / P.l2.height); passer(P.flou, P.l2);
    // l'image finale (la lueur, le réglage de la lumière, l'impact frame), puis les calques de l'écran par-dessus
    const F = P.final.uniforms;
    F.tScene.value = P.scene.texture; F.tL1.value = P.l1.texture; F.tL2.value = P.l2.texture;
    F.uTexel.value.set(2.2 / w, 2.2 / hb);
    F.uImpact.value = e ? 1 : 0;
    if (e) { F.uInverse.value = e[1]; F.uTeinte.value.copy(e[2]); }
    quad.material = P.final;
    rendu.setRenderTarget(null);
    rendreJuste(rendu, quadScene, quadCam);
    camera.layers.set(1);
    rendu.autoClear = false;
    const majAuto = scene.matrixWorldAutoUpdate;
    scene.matrixWorldAutoUpdate = false; // (les positions viennent d'être calculées : on ne refait pas le tour de l'île)
    rendreJuste(rendu, scene, camera);
    scene.matrixWorldAutoUpdate = majAuto;
    rendu.autoClear = true;
    camera.layers.set(0); camera.layers.enable(1);
  }
  // (un ordinateur trop lent pour la lueur : on l'enlève, l'île reste fluide)
  let lenteur = 0;
  function surveiller(dt) {
    if (!post || dt <= 0) return;
    lenteur = dt > 1 / 28 ? lenteur + dt : Math.max(0, lenteur - dt * 0.5);
    if (lenteur > 4) {
      for (const k of ["scene", "l1", "l1b", "l2", "l2b"]) post[k].dispose();
      for (const k of ["reduire", "flou", "final"]) post[k].dispose();
      post = null;
    }
  }
  function dessiner(dt) {
    const vrai = dt;
    reel += vrai;
    dt *= facteur * tempo; // (tempo : le ralenti d'une attaque)
    horloge += dt;
    animer(Math.min(dt, 0.05 * facteur), Math.min(vrai, 0.1));
    rendre();
  }
  let avant = performance.now();
  const cadence = creerCadence(); // (au plus ~60 images par seconde, même sur un écran rapide : regulateur-3d.js)
  function image(maintenant) {
    if (!cadence(maintenant)) { raf = enPause ? 0 : requestAnimationFrame(image); return; }
    const dt = Math.max(0, Math.min(0.1, (maintenant - avant) / 1000));
    avant = maintenant;
    dessiner(dt);
    surveiller(dt);
    raf = enPause ? 0 : requestAnimationFrame(image);
  }
  function pause(oui) {
    if (arrete) return;
    enPause = Boolean(oui);
    if (!enPause && !raf) { avant = performance.now(); raf = requestAnimationFrame(image); }
    if (enPause && raf) { cancelAnimationFrame(raf); raf = 0; }
  }
  function redimensionner() {
    const r = canvas.getBoundingClientRect();
    l = Math.max(1, r.width); h = Math.max(1, r.height);
    rendu.setSize(l, h, false);
    camera.aspect = l / h;
    camera.updateProjectionMatrix();
    if (enPause) dessiner(0);
  }
  const ro = typeof ResizeObserver === "function" ? new ResizeObserver(redimensionner) : null;
  ro?.observe(canvas);
  canvas.addEventListener("webglcontextlost", (e) => { e.preventDefault(); canvas.dispatchEvent(new CustomEvent("battle-perdu")); });
  // les programmes de la carte graphique : préparés en tâche de fond avant le premier dessin (regulateur-3d.js). En
  // attendant (au plus 1,5 s, pendant que la scène est encore sous l'écran), rien n'est dessiné.
  {
    const avantCM = THREE.ColorManagement.enabled;
    THREE.ColorManagement.enabled = true; // (comme pour dessiner : rendreJuste)
    const prets = preparer3D(rendu, scene, camera);
    THREE.ColorManagement.enabled = avantCM;
    prets.then(() => { programmesPrets = true; if (enPause && !arrete) dessiner(0); });
  }
  redimensionner();
  return {
    etat, focus, pause, redimensionner,
    // la bataille en direct (le jeu live) : voir plus haut
    direct: {
      activer(oui = true) { BD.actif = Boolean(oui); if (!BD.actif) { focusCible = null; focusJusqua = 0; } },
      vider,
      roster: directRoster,
      instantane: directInstantane,
      evenements: directEvenements,
      temps: () => BD.tv,
      // (un film image par image : le temps du direct vient de celui qui fait le film)
      horloge(f) { BD.horloge = typeof f === "function" ? f : null; },
      echelle(x) { BD.echelle = Math.max(0.3, Math.min(1.5, Number(x) || 0.6)); },
    },
    vitesse(v) { facteur = Math.max(0.25, Math.min(4, Number(v) || 1)); },
    avancer(dt, dessinerAussi = true) { reel += dt; const dj = dt * tempo; horloge += dj; animer(Math.min(dj, 0.05), Math.min(dt, 0.1)); if (dessinerAussi) rendre(); },
    // (la rediff attend la fin des attaques avant de passer au round suivant)
    occupe() { return Boolean(cine) || (avecFilms && file.length > 0); },
    arreter() {
      arrete = true;
      pause(true);
      fileFig.length = 0;
      for (const p of pirates.values()) { p.figure?.userData.liberer?.(); p.hit?.geometry.dispose(); }
      ro?.disconnect();
      for (const e of etiquettes.values()) e.remove();
      for (const f of flottants) f.e.remove();
      file.length = 0;
      effets.length = 0;
      if (cine) { cine = null; surCinema(false); }
      if (post) { for (const k of ["scene", "l1", "l1b", "l2", "l2b"]) post[k].dispose(); for (const k of ["reduire", "flou", "final"]) post[k].dispose(); post = null; }
      for (const t of PL.tex.values()) t.dispose();
      for (const ps of MODELES.values()) for (const q of ps) q.geo.dispose();
      for (const m of Object.values(MATS_MOD)) m.dispose();
      rendu.dispose();
    },
  };
}
