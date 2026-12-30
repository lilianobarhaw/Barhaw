// « TON PIRATE EN 3D », version 2 : de vrais personnages. Tout a été modelé dans Blender (outils/blender/pirates/) : un corps
// et un visage humains (la base libre de MakeHuman, CC0) mis aux proportions d'un héros de jeu, des vêtements taillés puis
// drapés sur lui, des cheveux et des barbes sculptés mèche par mèche. Ici, on assemble les pièces choisies en UN seul objet
// (un seul dessin par pirate), avec un vrai squelette : il respire, marche, frappe, tombe. Tout est inventé.
//   await chargerPirates("hd" | "ile")            → les pièces (une fois pour toutes)
//   creerFigurine(choix, { qualite: "haute" | "ile" | "loin", creature }) → un THREE.Group debout sur y = 0, haut d'environ 2, qui
//     regarde vers +z ; .userData.liberer() rend la mémoire ; .userData.animer(t) le fait vivre ; .userData.jouer(nom, options)
//     lance un mouvement ; .userData.ombrer() cuit l'ombre douce des creux ; .userData.haut : sa hauteur
//   choix : ce que decoder() de pirate-code.js renvoie (ou un objet partiel : le reste prend les valeurs par défaut)
import { aller } from "./aller.js";
import * as THREE from "./three-r170.module.min.js";
import { DEFAUT } from "./pirate-code.js";
import { Squelette, armesDe, creerMouvements } from "./pirate-anim.js";

const DOSSIER = "/modeles/pirates/", VERSION_PAQUETS = 2; // (à monter quand les fichiers changent : ils vont ensemble)
const TAU = Math.PI * 2;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const borne = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
// les couleurs écrites en sRGB, converties à la main (d'autres modules du site coupent la gestion des couleurs de three.js)
const LIN = (v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const rgb = (h) => { const n = parseInt(String(h).slice(1), 16); return [LIN((n >> 16) / 255), LIN(((n >> 8) & 255) / 255), LIN((n & 255) / 255)]; };
const hexa = (r, g, b) => "#" + [r, g, b].map((v) => Math.round(borne(v, 0, 255)).toString(16).padStart(2, "0")).join("");
const canaux = (h) => { const n = parseInt(String(h).slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; };
const sombre = (h, k = 0.7) => hexa(...canaux(h).map((v) => v * k));
const melange = (a, b, t) => { const x = canaux(a), y = canaux(b); return hexa(...x.map((v, i) => v * (1 - t) + y[i] * t)); };

// ================================================================ les paquets (outils/blender/pirates/exporter.py)
const TYPES = { uint8: Uint8Array, int8: Int8Array, uint16: Uint16Array, int16: Int16Array, uint32: Uint32Array };
async function telecharger(nom) {
  const r = await aller(`${DOSSIER}${nom}.binz?v=${VERSION_PAQUETS}`);
  const z = await r.arrayBuffer();
  if (typeof DecompressionStream === "function") try { return await new Response(new Blob([z]).stream().pipeThrough(new DecompressionStream("gzip"))).arrayBuffer(); } catch { /* à la main */ }
  return degonfler(new Uint8Array(z)).buffer;
}
// les vieux navigateurs (iPhone d'avant iOS 16.4) ne savent pas décompresser tout seuls : le format gzip, lu à la main
export function degonfler(E) {
  let i = 10; const dr = E[3]; if (dr & 4) i += 2 + E[i] + (E[i + 1] << 8); if (dr & 8) while (E[i++]); if (dr & 16) while (E[i++]); if (dr & 2) i += 2;
  const S = new Uint8Array(new DataView(E.buffer, E.byteOffset).getUint32(E.length - 4, true)); let o = 0, b = 0, nb = 0;
  const bits = (n) => { while (nb < n) { b |= E[i++] << nb; nb += 8; } const v = b & ((1 << n) - 1); b >>>= n; nb -= n; return v; };
  const arbre = (L) => { const c = new Uint16Array(16), d = new Uint16Array(16), s = new Uint16Array(L.length); for (const l of L) c[l]++; c[0] = 0; for (let k = 1; k < 16; k++) d[k] = d[k - 1] + c[k - 1]; L.forEach((l, k) => { if (l) s[d[l]++] = k; }); return [c, s]; };
  const lire = ([c, s]) => { let code = 0, p = 0, k = 0; for (let l = 1; l < 16; l++) { if (!nb) { b = E[i++]; nb = 8; } code |= b & 1; b >>>= 1; nb--; const n = c[l]; if (code - n < p) return s[k + code - p]; k += n; p = (p + n) << 1; code <<= 1; } throw new Error("gzip"); };
  const LB = [3, 4, 5, 6, 7, 8, 9, 10, 11, 13, 15, 17, 19, 23, 27, 31, 35, 43, 51, 59, 67, 83, 99, 115, 131, 163, 195, 227, 258], LX = [0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 3, 4, 4, 4, 4, 5, 5, 5, 5, 0], DB = [1, 2, 3, 4, 5, 7, 9, 13, 17, 25, 33, 49, 65, 97, 129, 193, 257, 385, 513, 769, 1025, 1537, 2049, 3073, 4097, 6145, 8193, 12289, 16385, 24577], DX = [0, 0, 0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7, 8, 8, 9, 9, 10, 10, 11, 11, 12, 12, 13, 13], OR = [16, 17, 18, 0, 8, 7, 9, 6, 10, 5, 11, 4, 12, 3, 13, 2, 14, 1, 15];
  const fl = new Uint8Array(288).fill(8); fl.fill(9, 144, 256); fl.fill(7, 256, 280); const F1 = arbre(fl), F2 = arbre(new Uint8Array(30).fill(5));
  for (let fin = 0; !fin;) {
    fin = bits(1); const t = bits(2); if (t === 0) { b = nb = 0; const n = E[i] | (E[i + 1] << 8); i += 4; S.set(E.subarray(i, i + n), o); i += n; o += n; continue; }
    let A = F1, B = F2;
    if (t === 2) { const nl = bits(5) + 257, nd = bits(5) + 1, nc = bits(4) + 4, L = new Uint8Array(320); for (let k = 0; k < nc; k++) L[OR[k]] = bits(3); const C = arbre(L.subarray(0, 19).slice()); L.fill(0); for (let k = 0; k < nl + nd;) { const s = lire(C); if (s < 16) L[k++] = s; else { const v = s === 16 ? L[k - 1] : 0; let r = s === 16 ? 3 + bits(2) : s === 17 ? 3 + bits(3) : 11 + bits(7); while (r--) L[k++] = v; } } A = arbre(L.slice(0, nl)); B = arbre(L.slice(nl, nl + nd)); }
    for (;;) { const s = lire(A); if (s < 256) S[o++] = s; else if (s === 256) break; else { const l = LB[s - 257] + bits(LX[s - 257]), q = lire(B), d = DB[q] + bits(DX[q]); for (let k = 0; k < l; k++, o++) S[o] = S[o - d]; } }
  }
  return S;
}
async function lirePaquet(nom) {
  const b = await telecharger(nom), d = new DataView(b);
  if (d.getUint32(0, true) !== 0x32524950) throw new Error(`${nom} : illisible`);
  const lj = d.getUint32(4, true), j = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 8, lj))), o = new Uint8Array(b, 8 + lj), T = {};
  for (const [k, [type, n, cols, debut]] of Object.entries(j.tableaux)) {
    const A = TYPES[type], t = A.BYTES_PER_ELEMENT, x = new A(n * cols);
    for (let c = 0; c < cols; c++) {
      const p = debut + c * t * n; let s = 0;
      if (t === 1) for (let i = 0; i < n; i++) { s = (s + o[p + i]) & 255; x[i * cols + c] = s; }
      else if (t === 2) for (let i = 0; i < n; i++) { s = (s + (o[p + i] | (o[p + n + i] << 8))) & 65535; x[i * cols + c] = s; }
      else for (let i = 0; i < n; i++) { s = (s + (o[p + i] | (o[p + n + i] << 8) | (o[p + 2 * n + i] << 16) | (o[p + 3 * n + i] << 24))) | 0; x[i * cols + c] = s; }
    }
    T[k] = x;
  }
  return { j, T };
}
let base = null, chBase = null;
const paquets = { hd: null, ile: null }, attentes = { hd: null, ile: null };
export function chargerPirates(niveau = "ile") {
  chBase ||= lirePaquet("pirates-base").then((x) => { base = preparerBase(x); }).catch((e) => { chBase = null; throw e; });
  attentes[niveau] ||= lirePaquet(`pirates-${niveau}`).then((x) => { paquets[niveau] = x; }).catch((e) => { attentes[niveau] = null; throw e; });
  return Promise.all([chBase, attentes[niveau]]);
}
export const pretes = (niveau = "ile") => Boolean(base && paquets[niveau]);
function preparerBase({ j, T }) {
  const ens = {};
  for (const e of j.ensembles) ens[e.nom] = { ...e, ids: T[`i_${e.nom}`], d: T[`d_${e.nom}`], k: e.k / 32767 };
  let n = 0;
  for (const e of Object.values(ens)) for (const i of e.ids) if (i >= n) n = i + 1;
  return { pieces: j.pieces, os: j.os, parents: j.parents, joints: j.joints, anciens: j.reperes.anciens, yeux: j.yeux, ens, n: n + 1, T, rep: reperer(j.reperes), ix: Object.fromEntries(j.os.map((o, i) => [o, i])) };
}
// Tout a été taillé sur un corps trapu, puis remis à de vraies proportions. Les repères passent d'une silhouette à l'autre : les
// découpes et les gestes, écrits pour la première, tombent juste sur la seconde.
function reperer({ hauteurs: H, tete, large, main }) {
  const lire = (a, b) => (v) => { let i = 0; while (i < H.length - 2 && v > H[i + 1][a]) i++; const p = H[i], q = H[i + 1]; return p[b] + ((v - p[a]) * (q[b] - p[b])) / (q[a] - p[a]); }, Y = lire(0, 1), Yi = lire(1, 0), kh = (y) => { const t = borne((y - 1.44) / 0.10); return t * t * (3 - 2 * t); }, kx = (y) => large + (tete - large) * kh(y);
  return { Y, Yi, tete, large, main, vers: (p) => { const k = kx(p[1]); return [p[0] * k, Y(p[1]), p[2] * k]; }, depuis: (p) => { const y = Yi(p[1]), k = kx(y); return [p[0] / k, y, p[2] / k]; } };
}

// ================================================================ les matières : une seule pour tout le pirate
// chaque sommet dit la sienne : [rugosité, métal, relief (le numéro de sa trame), force du relief]
const TRAMES = ["laine", "lin", "cuir", "tricot", "feutre", "bois", "galon", "corde", "cheveux", "peau", "lisse", "rayures"];
const N_ = Object.fromEntries(TRAMES.map((n, i) => [n, i]));
const EMAIL = 12, OEIL = 13, TATOUAGE = 14, BRIN = 15, VISAGE = 16; // BRIN : un vrai cheveu (« envers » dit sa direction) ; VISAGE : la peau de la tête, avec sa carte
const MATIERES = {
  peau: [0.52, 0, N_.peau, 1], laine: [0.86, 0, N_.laine, 1], lin: [0.82, 0, N_.lin, 1], rayures: [0.82, 0, N_.rayures, 1], soie: [0.42, 0, N_.lin, 0.5], cuir: [0.44, 0, N_.cuir, 1],
  cheveux: [0.62, 0, N_.cheveux, 1], bois: [0.55, 0, N_.bois, 1], metal: [0.27, 1, N_.lisse, 1], galon: [0.40, 0.75, N_.galon, 1], tricot: [0.92, 0, N_.tricot, 1], fourrure: [0.95, 0, N_.feutre, 1],
  feutre: [0.86, 0, N_.feutre, 1], plume: [0.72, 0, N_.cheveux, 0.7], corde: [0.85, 0, N_.corde, 1], mat: [0.7, 0, N_.lisse, 0], email: [0.24, 0, EMAIL, 0], verre: [0.05, 0.1, N_.lisse, 0], oeil: [0.05, 0, OEIL, 0], tatouage: [0.55, 0, TATOUAGE, 0], brin: [0.32, 0, BRIN, 0],
};
// les trames, dessinées par calcul une fois pour toutes : deux pentes (le relief, juste à toutes les distances), la hauteur
const FINESSE = 256; let texTrames = null; const PENTES = new Float32Array(13);
function trames() {
  if (texTrames) return texTrames;
  const T = FINESSE, n = TRAMES.length + 1, D = new Uint8Array(T * T * n * 4), H = new Float32Array(T * T);
  const alea = (() => { const t = new Float32Array(65536); let g = 7; for (let i = 0; i < 65536; i++) { g = (g * 16807) % 2147483647; t[i] = g / 2147483647; } return (x, y, s) => t[(((x * 73) ^ (y * 9151) ^ (s * 2797)) & 65535) >>> 0]; })();
  const bruit = (u, v, f, s) => { const x = u * f, y = v * f, i = Math.floor(x), j = Math.floor(y), a = x - i, b = y - j, A = a * a * (3 - 2 * a), B = b * b * (3 - 2 * b), m = (k) => ((k % f) + f) % f, g = (p, q) => alea(m(p), m(q), s); return (g(i, j) * (1 - A) + g(i + 1, j) * A) * (1 - B) + (g(i, j + 1) * (1 - A) + g(i + 1, j + 1) * A) * B; };
  const fbm = (u, v, f, s, o = 4) => { let r = 0, k = 0.5, t = 0; for (let i = 0; i < o; i++) { r += k * bruit(u, v, f, s + i); t += k; k *= 0.5; f *= 2; } return r / t; };
  const S = Math.sin, tri = (x) => Math.abs(((x % 1) + 1) % 1 - 0.5) * 2;
  const cellules = (u, v, f, s) => { const x = u * f, y = v * f, i = Math.floor(x), j = Math.floor(y); let a = 9, b = 9; for (let p = -1; p < 2; p++) for (let q = -1; q < 2; q++) { const m = (k) => ((k % f) + f) % f, X = i + p + alea(m(i + p), m(j + q), s), Y = j + q + alea(m(i + p), m(j + q), s + 1), d = Math.hypot(x - X, y - Y); if (d < a) { b = a; a = d; } else if (d < b) b = d; } return [a, b]; };
  const F = [
    (u, v) => { const d = 0.5 + 0.5 * S((u + v) * 32 * TAU), f = 0.5 + 0.5 * S((u * 2 - v * 2) * 32 * TAU); return 0.30 + 0.34 * d * (0.72 + 0.28 * f) + 0.42 * (fbm(u, v, 24, 3, 4) - 0.5); }, // laine : un sergé un peu bourru
    (u, v) => { const a = 40, x = u * a, y = v * a, c = (Math.floor(x) + Math.floor(y)) & 1, h = c ? S((x % 1) * Math.PI) * (0.72 + 0.28 * S((y % 1) * Math.PI)) : S((y % 1) * Math.PI) * (0.72 + 0.28 * S((x % 1) * Math.PI)); return 0.22 + 0.50 * h * (0.8 + 0.4 * bruit(u, v * 0.25 + 0.01, 40, 17)) + 0.26 * (fbm(u, v, 32, 11, 3) - 0.5); }, // lin : une toile aux fils inégaux
    (u, v) => { const [a, b] = cellules(u, v, 30, 21), [c, d] = cellules(u + 0.37, v + 0.11, 12, 27); return 0.20 + 0.46 * Math.min(1, (b - a) * 2.4) ** 0.55 + 0.20 * Math.min(1, (d - c) * 5) ** 0.4 + 0.34 * (fbm(u, v, 8, 25, 4) - 0.5); }, // cuir : le grain et ses plis
    (u, v) => { const x = u * 12, y = v * 24, i = Math.floor(x), a = x - i, s = a < 0.5 ? a * 2 : (1 - a) * 2, z = y - (a < 0.5 ? a : 1 - a) * 1.7; return 0.12 + 0.72 * Math.sqrt(s) * (0.45 + 0.55 * Math.abs(S(z * Math.PI))) + 0.16 * (fbm(u, v, 48, 29, 2) - 0.5); }, // tricot : des mailles en V
    (u, v) => 0.5 + 0.60 * (fbm(u, v, 40, 31, 3) - 0.5) + 0.40 * (fbm(u, v, 6, 35, 3) - 0.5), // feutre
    (u, v) => { const g = fbm(u, v * 0.25 + 0.001, 24, 41, 4), r = S((u * 14 + 1.6 * fbm(u, v * 0.5, 4, 45, 3)) * TAU); return 0.45 + 0.24 * r * 0.6 + 0.6 * (g - 0.5) - 0.25 * (bruit(u, v * 0.12, 64, 47) > 0.86 ? 1 : 0); }, // bois : le fil
    (u, v) => { const x = u * 16, a = tri(x + tri(v * 1.5) * 1.2), b = tri(x - tri(v * 1.5) * 1.2); return 0.12 + 0.84 * Math.max(a, b) * (0.55 + 0.45 * S(v * Math.PI)); }, // galon : une tresse
    (u, v) => 0.15 + 0.75 * Math.sqrt(tri(u * 8 + v * 2)) + 0.2 * (fbm(u, v, 64, 61, 2) - 0.5), // corde
    (u, v) => { let r = 0, t = 0; for (const [f, k, s] of [[16, 0.5, 71], [40, 0.32, 72], [96, 0.18, 73]]) { r += k * bruit(u, v * 0.06 + 0.13 * s, f, s); t += k; } return 0.12 + 0.86 * r / t; }, // cheveux : des stries dans la longueur
    (u, v) => { const [a, b] = cellules(u, v, 46, 81), [c, d] = cellules(u + 0.21, v + 0.63, 28, 87), pore = Math.exp(-((a / 0.30) ** 2)), ligne = Math.exp(-(((d - c) / 0.10) ** 2)) * 0.6 + Math.exp(-(((b - a) / 0.12) ** 2)) * 0.4; return 0.72 - 0.34 * pore * (0.4 + 0.9 * bruit(u, v, 9, 84)) - 0.17 * ligne + 0.14 * (fbm(u, v, 20, 85, 3) - 0.5); }, // peau : les pores, et le fin quadrillage entre eux
    (u, v) => 0.5 + 0.4 * (fbm(u, v, 10, 91, 4) - 0.5) - 0.10 * Math.exp(-(((tri(u * 3 + fbm(u, v, 3, 95, 2) * 2) - 0.5) / 0.02) ** 2)), // métal : à peine marqué, quelques rayures
    null,
  ];
  F[11] = F[1];
  F[12] = (u, v) => { const a = fbm(u, v, 3, 101, 3) * 0.55, r = (f, s, x, y) => 1 - Math.abs(2 * fbm(x, y, f, s, 3) - 1); return borne(0.62 * r(4, 103, u + a * 0.25, v + a * 0.10) ** 2.2 + 0.38 * r(9, 107, u + a * 0.2, v) ** 1.8); }; // les plis : des arêtes douces
  for (let k = 0; k < n; k++) {
    for (let y = 0; y < T; y++) for (let x = 0; x < T; x++) H[y * T + x] = borne(F[k](x / T, y / T));
    let s2 = 0; const px = (x, y) => (H[y * T + ((x + 1) & (T - 1))] - H[y * T + ((x - 1) & (T - 1))]) * T * 0.5, py = (x, y) => (H[((y + 1) & (T - 1)) * T + x] - H[((y - 1) & (T - 1)) * T + x]) * T * 0.5;
    for (let y = 0; y < T; y += 3) for (let x = 0; x < T; x += 3) s2 += px(x, y) ** 2 + py(x, y) ** 2; const m = PENTES[k] = 6.4 * Math.sqrt(s2 / (2 * Math.ceil(T / 3) ** 2)) || 1;
    for (let y = 0; y < T; y++) for (let x = 0; x < T; x++) { const o = (k * T * T + y * T + x) * 4; D[o] = Math.round(255 * borne(px(x, y) / m + 0.5)); D[o + 1] = Math.round(255 * borne(py(x, y) / m + 0.5)); D[o + 2] = Math.round(255 * H[y * T + x]); D[o + 3] = 255; }
  }
  texTrames = new THREE.DataArrayTexture(D, T, T, n);
  Object.assign(texTrames, { format: THREE.RGBAFormat, type: THREE.UnsignedByteType, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: true, anisotropy: 8, unpackAlignment: 1 });
  texTrames.needsUpdate = true;
  return texTrames;
}
// par trame : le nombre de motifs par mètre (le pirate mesure 1,9), et la hauteur du relief en mètres
const ECHELLES = [7, 11, 8.5, 5.5, 6, 3, 3.2, 9, 1, 15, 5, 11], RELIEFS = [0.00042, 0.00034, 0.00060, 0.0016, 0.00055, 0.0007, 0.0011, 0.0020, 0.0009, 0.00026, 0.00018, 0.00034];
// la carte du visage (outils/blender/pirates/peau.py) : les pentes des plis fins et des rides, puis les lèvres, le sang sous la peau, les creux
let cartes = null; const neutre = (r, g, b, a) => { const t = new THREE.DataTexture(new Uint8Array([r, g, b, a]), 1, 1); t.needsUpdate = true; return t; };
function cartesVisage() {
  if (cartes) return cartes; cartes = { plis: { value: neutre(128, 128, 128, 128) }, teint: { value: neutre(0, 0, 255, 0) } };
  for (const k of ["plis", "teint"]) aller(`${DOSSIER}visage-${k}.webp?v=${VERSION_PAQUETS}`).then((r) => r.blob()).then((b) => createImageBitmap(b, { premultiplyAlpha: "none", colorSpaceConversion: "none", imageOrientation: "flipY" })).then((i) => { const t = new THREE.Texture(i); Object.assign(t, { flipY: false, premultiplyAlpha: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, anisotropy: 8, needsUpdate: true }); cartes[k].value = t; for (const f of cartes.pretes || []) f(); }).catch(() => {}); // (sans elles, le visage garde ses pores et sa peinture)
  return cartes;
}
const POIL = /* glsl */`
  // un cheveu est un tube transparent : la lumière s'y reflète (R), le traverse (TT) ou y fait un aller-retour (TRT) ; le reste se diffuse d'une mèche à l'autre
  float cloche_(float b, float t) { return exp(-0.5 * t * t / (b * b)) / (2.5066283 * b); }
  float fresnel_(float c) { return 0.0465 + 0.9535 * pow(1.0 - c, 5.0); }
  vec3 poil(vec3 teinte, float rug, vec3 L, vec3 V, vec3 T, float dos) {
    float vl = dot(V, L), sl = clamp(dot(T, L), -0.999, 0.999), sv = clamp(dot(T, V), -0.999, 0.999), cd = cos(0.5 * abs(asin(sv) - asin(sl))); vec3 Lp = L - sl * T, Vp = V - sv * T; float cp = dot(Lp, Vp) * inversesqrt(dot(Lp, Lp) * dot(Vp, Vp) + 1e-4), ch = sqrt(clamp(0.5 + 0.5 * cp, 0.0, 1.0)), n1 = 1.19 / cd + 0.36 * cd, r2 = rug * rug; vec3 S = vec3(0.0);
    float ca = cos(-0.07), sa = sin(-0.07), dec = 2.0 * sa * (ca * ch * sqrt(1.0 - sv * sv) + sa * sv); S += cloche_(r2 * 1.4142 * max(ch, 0.12), sl + sv - dec) * 0.25 * ch * fresnel_(sqrt(clamp(0.5 + 0.5 * vl, 0.0, 1.0)));
    float a = 1.0 / n1, h = ch * (1.0 + a * (0.6 - 0.8 * cp)), f = fresnel_(cd * sqrt(clamp(1.0 - h * h, 0.0, 1.0))); S += cloche_(r2 * 0.5, sl + sv - 0.035) * exp(-3.65 * cp - 3.98) * (1.0 - f) * (1.0 - f) * pow(teinte, vec3(0.5 * sqrt(max(0.0, 1.0 - h * h * a * a)) / cd)) * dos;
    f = fresnel_(cd * 0.5); S += cloche_(r2 * 2.0, sl + sv - 0.14) * exp(17.0 * cp - 16.78) * (1.0 - f) * (1.0 - f) * f * pow(teinte, vec3(0.8 / cd));
    vec3 N = normalize(V - T * sv); float lam = dot(teinte, vec3(0.3, 0.6, 0.1)) + 1e-3, w = clamp((dot(N, L) + 1.0) * 0.25, 0.0, 1.0); S += sqrt(teinte) * mix(w, 1.0 - abs(sl), 0.33) * 0.31831 * 0.46 * pow(teinte / lam, vec3(0.35));
    return max(S, vec3(0.0)); }
  void RE_Pirate(const in IncidentLight l, const in vec3 P, const in vec3 N, const in vec3 V, const in vec3 Nc, const in PhysicalMaterial m, inout ReflectedLight r) {
    if (gCouche == ${BRIN}.0) { float forme = clamp(dot(N, l.direction) * 0.60 + 0.40, 0.0, 1.0); r.directSpecular += l.color * poil(m.diffuseColor, m.roughness, l.direction, V, gTan, 0.55 * gOcc) * mix(0.18, 1.0, forme) * gOcc * 1.25; return; }
    if (gCouche == 9.0 || gCouche == ${VISAGE}.0) { // la peau : le rouge voyage plus loin que le bleu, l'ombre y est douce et chaude ; deux reflets, un large et un fin
      float nl = dot(N, l.direction), ng = dot(gDouce, l.direction); vec3 w = vec3(0.23, 0.11, 0.07), d = clamp((vec3(mix(nl, ng, 0.85), mix(nl, ng, 0.45), mix(nl, ng, 0.20)) + w) / ((1.0 + w) * (1.0 + w)), 0.0, 1.0); r.directDiffuse += l.color * d * BRDF_Lambert(m.diffuseColor);
      PhysicalMaterial f = m; f.roughness = max(0.20, m.roughness * 0.60); vec3 Nr = normalize(mix(gDouce, N, 0.55)); r.directSpecular += l.color * clamp(dot(Nr, l.direction), 0.0, 1.0) * gOcc * (0.62 * BRDF_GGX(l.direction, V, Nr, m) + 0.11 * BRDF_GGX(l.direction, V, Nr, f)); r.directDiffuse += l.color * m.diffuseColor * vec3(0.40, 0.115, 0.06) * pow(clamp(dot(V, -normalize(l.direction + N * 0.5)), 0.0, 1.0), 4.0) * gMince; return; }
    RE_Direct_Physical(l, P, N, V, Nc, m, r);
    if (gCouche < 5.0 && gCouche != 2.0 || gCouche == 11.0) { float nv = clamp(dot(N, V), 0.0, 1.0); r.directDiffuse += l.color * clamp(dot(N, l.direction) * 0.7 + 0.3, 0.0, 1.0) * m.diffuseColor * pow(1.0 - nv, 3.5) * 0.26; } // le duvet du tissu prend la lumière sur les bords
  }
  #undef RE_Direct
  #define RE_Direct RE_Pirate`;
const HAUT_ECRAN = { value: 1080 }; // la hauteur du dessin en pixels (un cheveu garde au moins un demi-pixel)
export const hauteurDessin = (h) => { HAUT_ECRAN.value = Math.max(200, h || 1080); };
function matiere({ details, visage = details, lueur = 0, transparent = false, teint = null }) { // details : le relief des étoffes, du cuir, de la peau ; visage : ses rides, ses lèvres, ses pores
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, metalness: 1, vertexColors: true, side: THREE.DoubleSide, transparent }), U = { uHaut: HAUT_ECRAN, uTeint: { value: new THREE.Vector4(0.5, 0, 0, 0) }, uLevres: { value: new THREE.Vector3(0.4, 0.1, 0.1) }, uPeau: { value: new THREE.Vector3(0.6, 0.4, 0.3) } };
  if (teint) { U.uTeint.value.set(teint.age, teint.taches, teint.fard, 0); U.uLevres.value.set(...teint.levres); U.uPeau.value.set(...teint.peau); }
  m.userData.teint = U;
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U);
    if (details) { sh.uniforms.tTrames = { value: trames() }; sh.uniforms.uTrame = { value: ECHELLES.map((e, i) => new THREE.Vector3(e, RELIEFS[i], PENTES[i])) }; sh.uniforms.uPlis = { value: new THREE.Vector3(2.1, 0.0082, PENTES[12]) }; if (visage) { const c = cartesVisage(); sh.uniforms.tPlis = c.plis; sh.uniforms.tTeint = c.teint; } }
    sh.vertexShader = sh.vertexShader.replace("#include <common>", `#include <common>
      uniform float uHaut; attribute vec3 envers; attribute vec4 mat; attribute vec2 fil; varying vec3 vEnvers; varying vec4 vMat; varying vec2 vFil; varying vec3 vRep; varying vec3 vRepN;`)
      .replace("#include <beginnormal_vertex>", "#include <beginnormal_vertex>\n vEnvers = envers; vMat = mat; vFil = fil; vRep = position; vRepN = normal;")
      .replace("#include <skinnormal_vertex>", `#include <skinnormal_vertex>\n if (mat.z == ${BRIN}.0) { vec3 tg = envers;\n#ifdef USE_SKINNING\n tg = (skinMatrix * vec4(tg, 0.0)).xyz;\n#endif\n vEnvers = normalMatrix * tg; }`)
      .replace("#include <project_vertex>", `#include <project_vertex>\n if (mat.z == ${BRIN}.0 && mat.w != 0.0) { vec3 c = mvPosition.xyz; float px = -c.z * 0.55 / (projectionMatrix[1][1] * uHaut * 0.5), m = max(0.0, px - abs(mat.w)); if (m > 0.0) { mvPosition.xyz += normalize(cross(vEnvers, c)) * (sign(mat.w) * m); gl_Position = projectionMatrix * mvPosition; } }`);
    sh.fragmentShader = sh.fragmentShader.replace("#include <common>", `#include <common>
      varying vec3 vEnvers; varying vec4 vMat; varying vec2 vFil; varying vec3 vRep; varying vec3 vRepN; float gRel = 0.5, gCouche = 0.0, gOcc = 1.0, gMince = 0.0, gLevre = 0.0; vec2 gDh = vec2(0.0); vec3 gTan = vec3(0.0, 1.0, 0.0), gDouce = vec3(0.0, 0.0, 1.0); uniform vec4 uTeint; uniform vec3 uLevres, uPeau;
      #ifdef TRAMES
        uniform mediump sampler2DArray tTrames; uniform vec3 uTrame[12], uPlis;
        #ifdef CARTES
          uniform sampler2D tPlis, tTeint;
        #endif
        void lireTrame(float c) { int i = int(c + 0.5); vec3 p = uTrame[i]; vec3 rx = dFdx(vRep), ry = dFdy(vRep); vec2 fx = dFdx(vFil), fy = dFdy(vFil);
          if (i == 8 || i == 7 || i == 6 || i == 5 || i == 3) { vec2 k = i == 8 ? vec2(1.0) : i == 5 ? vec2(1.0, p.x) : i == 3 ? vec2(5.0, p.x) : vec2(p.x, 1.0); vec4 t = textureGrad(tTrames, vec3(vFil * k, c), fx * k, fy * k); vec2 s = (t.xy - 0.5) * p.z * k; gRel = t.z; gDh = vec2(dot(s, fx), dot(s, fy)) * p.y * vMat.w; return; } // (ceux-là suivent leur dépliage : la mèche, la corde, le galon, le bois, les mailles)
          vec3 w = pow(abs(normalize(vRepN)), vec3(6.0)); w /= w.x + w.y + w.z; vec3 q = vRep * p.x; rx *= p.x; ry *= p.x; vec4 a = textureGrad(tTrames, vec3(q.zy, c), rx.zy, ry.zy), b = textureGrad(tTrames, vec3(q.xz, c), rx.xz, ry.xz), d = textureGrad(tTrames, vec3(q.xy, c), rx.xy, ry.xy);
          gRel = dot(vec3(a.z, b.z, d.z), w); vec3 g = (vec3(0.0, a.y - 0.5, a.x - 0.5) * w.x + vec3(b.x - 0.5, 0.0, b.y - 0.5) * w.y + vec3(d.x - 0.5, d.y - 0.5, 0.0) * w.z) * p.z * p.y * vMat.w; gDh = vec2(dot(g, rx), dot(g, ry));
          if (i < 2 || i == 11 || i == 2) { vec3 e = vec3(1.0, 0.42, 1.0) * uPlis.x; q = vRep * e + 0.31; rx = dFdx(vRep) * e; ry = dFdy(vRep) * e; a = textureGrad(tTrames, vec3(q.zy, 12.0), rx.zy, ry.zy); b = textureGrad(tTrames, vec3(q.xz, 12.0), rx.xz, ry.xz); d = textureGrad(tTrames, vec3(q.xy, 12.0), rx.xy, ry.xy); float fo = uPlis.z * uPlis.y * (i == 2 ? 0.45 : i == 0 ? 1.0 : 1.25); g = (vec3(0.0, a.y - 0.5, a.x - 0.5) * w.x + vec3(b.x - 0.5, 0.0, b.y - 0.5) * w.y + vec3(d.x - 0.5, d.y - 0.5, 0.0) * w.z) * fo; gDh += vec2(dot(g, rx), dot(g, ry)); gRel = mix(gRel, dot(vec3(a.z, b.z, d.z), w), 0.46); } } // les plis de l'étoffe
      #endif`)
      .replace("#include <color_fragment>", `
        gCouche = floor(vMat.z + 0.5); vec3 cSommet = gl_FrontFacing || gCouche == 11.0 || gCouche == ${BRIN}.0 ? vColor : vEnvers; diffuseColor.rgb *= cSommet;
        #ifdef TRAMES
          if (gCouche < 12.0) { lireTrame(gCouche); diffuseColor.rgb *= 1.0 + (gRel - 0.5) * vMat.w * (gCouche == 8.0 ? 1.0 : gCouche == 5.0 ? 0.9 : gCouche == 9.0 ? 0.10 : gCouche == 10.0 ? 0.25 : 0.55);
            if (gCouche < 2.0 || gCouche == 11.0) { /* l'étoffe a vécu : passée par endroits, blanchie par le soleil sur les épaules, poussiéreuse en bas */ float us = texture(tTrames, vec3(vRep.xy * vec2(0.9, 0.7) + vRep.z * vec2(0.55, 0.35), 4.0)).z + 0.5 * texture(tTrames, vec3(vRep.yx * 2.3 + vRep.z * 1.1, 4.0)).z - 0.75; diffuseColor.rgb *= 1.0 + us * 0.62; float lu = dot(diffuseColor.rgb, vec3(0.30, 0.59, 0.11)), so = smoothstep(0.35, 0.95, vRepN.y) * 0.16, bas = smoothstep(0.66, 0.28, vRep.y + us * 0.35) * 0.55; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(lu * 1.12, lu * 1.08, lu), so); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.115, 0.082, 0.055) * (0.55 + 1.4 * lu), bas * 0.62); }
          }
          #ifdef CARTES
          else if (gCouche == ${VISAGE}.0) { // le visage : ses pores, ses plis, ses rides ; les lèvres, le sang sous la peau, les creux
            lireTrame(9.0); vec4 pl = texture(tPlis, vFil) - 0.5, te = texture(tTeint, vFil); te.b = mix(te.b, 1.0, 0.20 + 0.34 * uTeint.z); vec2 s = pl.xy * mix(0.85, 0.42, uTeint.z) + pl.zw * (uTeint.x * 0.92), fx = dFdx(vFil), fy = dFdy(vFil); gDh = gDh * mix(1.0, 0.45, te.r) + vec2(dot(s, fx), dot(s, fy)) * 0.30; gLevre = te.r; gMince = te.a;
            diffuseColor.rgb = mix(diffuseColor.rgb, uLevres * (diffuseColor.rgb / max(uPeau, vec3(0.03))), te.r * 0.85); float sang = te.g * (1.0 - te.r); diffuseColor.rgb *= mix(vec3(1.0), vec3(1.03, 0.82, 0.79), sang * 0.72); { vec4 n1 = texture(tTrames, vec3(vFil * vec2(1.7, 2.3), 4.0)), n2 = texture(tTrames, vec3(vFil * vec2(5.0, 6.0) + 0.37, 4.0)); diffuseColor.rgb *= 1.0 + (n1.z - 0.5) * vec3(0.10, 0.24, 0.26) + (n2.z - 0.5) * vec3(0.12, 0.16, 0.16); } /* la peau n'est jamais d'une seule couleur */ diffuseColor.rgb *= 1.0 + (gRel - 0.62) * 0.16; gOcc = mix(0.55, 1.0, te.b) ; diffuseColor.rgb *= mix(vec3(0.62, 0.44, 0.40), vec3(1.0), te.b); }
          #endif
        #endif
        if (gCouche == 11.0) { float r = smoothstep(0.46, 0.54, abs(fract(vFil.x * 21.0) - 0.5) * 2.0); diffuseColor.rgb = mix(diffuseColor.rgb, vEnvers * diffuseColor.rgb / max(vColor, vec3(0.02)), r); }
        if (gCouche == ${BRIN}.0) { gTan = normalize(vEnvers); float u = fract(vFil.y), r = vFil.x; gOcc = mix(0.42, 1.0, smoothstep(0.0, 0.35, u)) * mix(0.70, 1.0, fract(r * 7.13)) * mix(0.45, 1.0, vMat.y); }
        if (gCouche == ${OEIL}.0) { // l'œil : la cornée est bombée, l'iris est un peu dessous
          vec3 V = normalize(vViewPosition), px = dFdx(-vViewPosition), py = dFdy(-vViewPosition); vec2 p = vFil, ux = dFdx(p), uy = dFdy(p); float det = ux.x * uy.y - ux.y * uy.x; vec3 Pu = (px * uy.y - py * ux.y) * sign(det), Pv = (py * ux.x - px * uy.x) * sign(det); vec2 dec = vec2(dot(V, normalize(Pu)), dot(V, normalize(Pv))); float a0 = length(p); p -= dec / max(0.45, dot(V, normalize(vNormal) * faceDirection_)) * 0.115 * smoothstep(0.66, 0.40, a0);
          float a = length(p), g = atan(p.y, p.x), fi = 0.5;
          #ifdef TRAMES
            fi = textureLod(tTrames, vec3(g * 0.4774648, a * 0.9, 8.0), 0.0).z * 0.65 + textureLod(tTrames, vec3(g * 1.2732395, a * 0.5 + 0.4, 8.0), 0.0).z * 0.35;
          #endif
          vec3 ir = vColor, c = ir * mix(0.55, 1.75, smoothstep(0.20, 0.46, a)) * (0.45 + 1.15 * fi); c = mix(c, ir * vec3(1.9, 1.5, 0.9) * (0.6 + 0.8 * fi), smoothstep(0.31, 0.24, a) * 0.55); c = mix(c, ir * 0.10, smoothstep(0.455, 0.545, a)); c = mix(vec3(0.0025), c, smoothstep(0.185, 0.215, a + 0.02 * fi));
          float ve = 0.0;
          #ifdef TRAMES
            ve = smoothstep(0.60, 0.80, textureLod(tTrames, vec3(vFil * vec2(0.55, 1.1), 10.0), 0.0).z) * smoothstep(0.65, 1.2, a0);
          #endif
          vec3 bl = vec3(0.74, 0.70, 0.67) * mix(vec3(1.0), vec3(0.86, 0.50, 0.46), 0.40 * smoothstep(0.75, 1.35, abs(vFil.x)) + ve * 0.25); diffuseColor.rgb = mix(c, bl, smoothstep(0.545, 0.62, a)); gOcc = mix(0.34, 1.0, smoothstep(0.62, 0.05, vFil.y)) * mix(0.55, 1.0, smoothstep(1.35, 0.8, abs(vFil.x))); diffuseColor.rgb *= gOcc; }
        if (gCouche == ${TATOUAGE}.0) { vec2 p = vec2(vFil.y * 2.0 - 1.0, vFil.x * 2.0 - 1.0); p.x *= 0.92; float d = 9.0; // une ancre et son cordage
          d = min(d, abs(length(p - vec2(0.0, -0.70)) - 0.13) - 0.045); d = min(d, max(abs(p.x) - 0.05, max(p.y - 0.62, -p.y - 0.58))); d = min(d, max(abs(p.y + 0.36) - 0.05, abs(p.x) - 0.27));
          float l = length(p - vec2(0.0, 0.12)); d = min(d, max(abs(l - 0.50) - 0.055, 0.24 - p.y)); vec2 q = vec2(abs(p.x), p.y); d = min(d, max(max(0.30 - q.x, q.x - 0.62), abs(q.y - 0.26 + (q.x - 0.46) * -0.9) - 0.075 * (0.64 - q.x) * 4.0));
          float s = sin(p.y * 9.0) * 0.17; d = min(d, max(abs(p.x - s) - 0.035, abs(p.y) - 0.72)); if (d > 0.012) discard; }`.replaceAll("faceDirection_", "(gl_FrontFacing ? 1.0 : -1.0)"))
      .replace("#include <roughnessmap_fragment>", `float roughnessFactor = clamp(vMat.x + (0.5 - gRel) * vMat.w * 0.24 - gLevre * 0.14, 0.04, 1.0); if (gCouche == ${OEIL}.0) roughnessFactor = mix(0.05, 0.16, smoothstep(0.55, 0.75, length(vFil)));`)
      .replace("#include <metalnessmap_fragment>", `float metalnessFactor = gCouche == ${BRIN}.0 ? 0.0 : vMat.y${details ? "" : " * 0.45"};`)
      .replace("#include <normal_fragment_maps>", `gDouce = normal; if (gCouche == ${BRIN}.0) normal = normalize(vNormal);
        #ifdef TRAMES
          if (gCouche < 12.0 || gCouche == ${VISAGE}.0) { vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition), n0 = normal, r1 = cross(sy, n0), r2 = cross(n0, sx); float det = dot(sx, r1) * faceDirection; vec3 g = sign(det) * (gDh.x * r1 + gDh.y * r2); normal = normalize(abs(det) * n0 - g); }
        #endif`)
      .replace("#include <lights_physical_pars_fragment>", `#include <lights_physical_pars_fragment>\n${POIL}`)
      .replace("#include <aomap_fragment>", `#include <aomap_fragment>
        reflectedLight.indirectDiffuse *= gOcc; reflectedLight.indirectSpecular *= gOcc * gOcc; if (gCouche == 9.0 || gCouche == ${VISAGE}.0) reflectedLight.indirectDiffuse *= vec3(1.10, 0.99, 0.95); if (gCouche == ${BRIN}.0) { reflectedLight.indirectDiffuse *= 1.12; reflectedLight.indirectSpecular *= 0.50; }
        if (vMat.y > 0.5) { float g = dot(reflectedLight.indirectSpecular, vec3(0.30, 0.59, 0.11)); reflectedLight.indirectSpecular = mix(vec3(g), reflectedLight.indirectSpecular, 0.52); } /* l'acier ne devient pas bleu sous un ciel bleu */`)
      .replace("#include <emissivemap_fragment>", `#include <emissivemap_fragment>\n totalEmissiveRadiance += diffuseColor.rgb * (${lueur.toFixed(3)}${"" /* la lueur demandée par le jeu */} + (gCouche == ${EMAIL}.0 ? 0.13 : 0.0));`);
  };
  if (details) m.defines = { ...(m.defines || {}), TRAMES: 1, ...(visage ? { CARTES: 1 } : {}) };
  m.customProgramCacheKey = () => `pirate3-${details ? (visage ? 2 : 1) : 0}-${lueur.toFixed(3)}-${transparent ? 1 : 0}`;
  return m;
}

// ================================================================ les couleurs
const DOUBLURES = { "#24345e": "#7a1f2b", "#2f5d4a": "#c9a45a", "#1e1b2b": "#8a2433", "#5b2d8f": "#d9a441", "#7a2a2a": "#1f2d4f", "#e8833a": "#24345e", "#efe6d6": "#7a1f2b", "#6d1b3a": "#c9a45a", "#3a2418": "#b8622c", "#18a39a": "#4b2470" };
const IRIS = ["#4a7a48", "#3f70a8", "#6f4522", "#5b7f8c", "#86662c", "#4a6f52", "#4a3018"];
function couleurs(P, n) {
  const rouge = ["#7a2a2a", "#6d1b3a"].includes(P.manteauCouleur) && P.manteau !== "aucun", clair = ["#efe6d6", "#f6f1e6"].includes(P.chemise), ch = P.chapeau === "noel" ? "#c0182e" : P.chapeauCouleur;
  return {
    peau: P.peau, cheveux: P.cheveux, chapeau: ch, chapeauFonce: sombre(ch, 0.72), ruban: ["#7a2a2a", "#6d1b3a", "#e2b13c"].includes(ch) ? "#1d1a26" : "#7a1f2b", cocarde: "#c23b30", plume: P.plume || "#efe7d6", plumeFonce: sombre(P.plume || "#efe7d6", 0.8),
    chemise: P.haut === "mariniere" ? "#f2ede2" : P.chemise, rayure: clair ? "#24345e" : P.chemise, manteau: P.manteauCouleur, doublure: DOUBLURES[P.manteauCouleur] || sombre(P.manteauCouleur, 0.5), cape: P.cape || "#3a1f5c", capeDedans: sombre(P.cape || "#3a1f5c", 0.55),
    pantalon: P.pantalonCouleur, bottes: P.bottesCouleur, bottesRevers: melange(P.bottesCouleur, "#a5764a", 0.38), echarpe: rouge ? "#1f6f6a" : "#9e2b25", ceinture: "#5a3a22", laiton: "#e0ad52", or: "#e6b650", acier: "#d3dae3", fer: "#4b505c", bois: "#80502f", semelle: "#1b1412", noir: "#140c0e",
    dents: "#f3ecdf", langue: "#b0474e", cicatrice: melange(P.peau, "#8f3036", 0.5), tatouage: melange(P.peau, "#13263f", 0.86), oeil: IRIS[n % IRIS.length],
  };
}

// ================================================================ quelles pièces, pour quels choix
const LONGUES = ["harpon", "trident", "mousquet"];
function pieces(P, B, hd) {
  const l = [], ajoute = (nom, o = {}) => { if (B.pieces[nom]) l.push({ nom, ...o }); };
  const manteau = P.manteau, couvert = manteau === "long" || manteau === "court", retro = P.manches === "retroussees", femme = P.genre === "femme", coudes = retro && !couvert, bois = P.jambeBois, botte = P.bottes;
  ajoute("peau-tete"); if (hd) { ajoute("dents"); ajoute("langue"); if (P.bijoux.includes("dent")) ajoute("dentor"); }
  ajoute("yeux"); ajoute(femme ? "cils-femme" : "cils-homme"); ajoute(`sourcils-${P.sourcils}`);
  for (const c of ["l", "r"]) {
    const crochet = c === "l" && P.crochet;
    if (!crochet) ajoute(`peau-main-${c}`);
    if (coudes) { ajoute(`peau-avantbras-${c}`); ajoute(`retrousse-${c}`); } else if (!crochet && !retro) ajoute(`manchette-${c}`);
    const peg = c === "r" && bois, nu = botte === "pieds" || (P.pantalon === "court" && botte !== "hautes");
    if (peg) { ajoute("jambebois-r", { monter: botte === "pieds" ? 0.04 : 0 }); if (nu) ajoute("peau-pied-r", { garder: (x, y) => y > 0.46 }); continue; }
    if (nu) ajoute(`peau-pied-${c}`, botte === "pieds" ? {} : { garder: (x, y) => y > 0.15 });
    if (botte !== "pieds") ajoute(`bottes-${botte}-${c}`, botte === "courtes" && P.pantalon !== "court" ? { mince: c, garder: (x, y, z, k) => k !== 1 } : {});
  }
  // la chemise : rentrée dans le pantalon ; sous un manteau, on ne garde que ce qui se voit (moins à dessiner, et rien ne dépasse)
  const cache = { gilet: 1, court: 2, long: 4 }[manteau] || 0, capuche = P.chapeau === "capuche", col = (x, y, k) => capuche && (k === 1 || (y > 1.42 && Math.abs(x) < 0.22)); // (sous une capuche fermée, pas de col : rien ne pousse la pèlerine)
  ajoute(`haut-${P.haut}${coudes ? "-r" : ""}`, { cache, garder: (x, y, z, k) => (col(x, y, k) ? false : k === 0 ? y > 1.005 && !(couvert && Math.abs(x) > 0.2) : k === 1 && P.haut === "chemise" ? !couvert && (!cache || z > 0.075) : !cache || z > 0) });
  ajoute(`pantalon-${P.pantalon}${botte === "hautes" ? "-h" : ""}`, { garder: bois ? (x, y) => x > 0 || y > 0.44 : null });
  ajoute("ceinture", { cache, serrer: Boolean(cache) }); if (manteau !== "aucun") ajoute(`manteau-${manteau}`, capuche || (P.cape && P.tissu) || P.coiffure === "longs" ? { garder: (x, y, z, k) => !col(x, y, k) && !(P.cape && P.tissu && k && z < 0.01 && y > 1.36 && (y < 1.535 || z < -0.045)) && !(P.coiffure === "longs" && (k === 1 || k === 4) && y > 1.36 && z < -0.035) } : {}); // (dans le dos, le bas du col est sous la cape ; et derrière, sous les cheveux longs)
  if (P.cape && !P.tissu) ajoute("cape", { large: couvert ? 0.03 : manteau === "gilet" ? 0.012 : 0.006, col: couvert ? 0.138 : manteau === "gilet" ? 0.105 : 0.088, sousCapuche: P.chapeau === "capuche" }); if (P.bandouliere) ajoute(`bandouliere-${manteau === "aucun" ? 0 : manteau}`);
  if (P.bijoux.includes("collier")) ajoute("collier"); if (P.bijoux.includes("boucle")) ajoute("boucle"); if (P.bijoux.includes("bagues")) { ajoute("bagues-r"); if (!P.crochet) ajoute("bagues-l"); }
  if (P.marques.includes("cicatrice")) ajoute("cicatrice"); if (P.marques.includes("cacheoeil")) ajoute("cacheoeil"); if (P.marques.includes("tatouage") && coudes) ajoute("tatouage");
  if (P.coiffure !== "rase") ajoute(`cheveux-${P.coiffure}`, { coiffe: true, garder: hd && ["queue", "chignon", "tresses"].includes(P.coiffure) ? (x, y, z) => Math.hypot(x, y - 1.717, z - 0.094) > 0.236 : null }); // (près du crâne, les vrais cheveux suffisent)
  if (!["aucune", "3jours"].includes(P.barbe)) ajoute(`barbe-${P.barbe}`, hd && P.barbe === "tressee" ? { garder: (x, y) => y < 1.425 } : {}); // (la tresse seule est pleine)
  if (P.chapeau !== "sans") { ajoute(`chapeau-${P.chapeau}`, P.chapeau === "capuche" ? { large: couvert ? 0.03 : manteau === "gilet" ? 0.016 : 0.01, garder: P.cape && P.tissu ? (x, y, z) => z > 0.04 || y > 1.50 : null /* (dans le dos, la cape passe par-dessus la pèlerine) */ } : {}); if (P.plume && ["tricorne", "largebord"].includes(P.chapeau)) ajoute(`plume-${P.chapeau}`); }
  return l;
}
// les formes du corps et du visage, et leur part
function formes(P, hd) {
  const f = {}, femme = P.genre === "femme", met = (n, k) => { if (n && base.ens[n]) f[n] = (f[n] || 0) + k; };
  if (femme) met("femme", 1);
  if (P.carrure !== "normal") met(P.carrure, femme ? 0.8 : 1);
  if (P.visage !== "ovale") met(P.visage, femme ? 0.7 : 1);
  if (P.nez !== "droit") met(P.nez, femme ? 0.75 : 1);
  if (P.yeux !== "amande") met(P.yeux, 1);
  if (P.expression !== "sourire") met(P.expression, hd || P.expression === "serieux" ? 1 : 0.4); // (de loin : la bouche à peine ouverte)
  met("paupieres", (femme ? -0.05 : -0.02) + (P.yeux === "ronds" ? -0.04 : 0)); // le regard au repos : la paupière couvre le haut de l'iris
  if (P.age === "vieux") met("vieux", femme ? 0.7 : 0.95); else if (P.age === "jeune") met("jeune", 0.9);
  return f;
}

// ================================================================ l'ombre des creux (cuite une fois dans les couleurs)
// Chaque sommet regarde les petits disques de surface autour de lui ; plus il y en a devant lui et près, plus il est dans un
// creux : sous le chapeau, le cou, les aisselles, l'intérieur du manteau.
function ombrer(P, N, I, n, cols, { R = 0.17, force = 1.25, nDisques = 4200, mini = 0.36, zones = [[0, n, 0, I.length]] } = {}) {
  let aire = 0;
  for (const [, , de, nb] of zones) for (let i = de; i < de + nb; i += 3) { const a = I[i] * 3, b = I[i + 1] * 3, c = I[i + 2] * 3, ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2]; aire += 0.5 * Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx); }
  // des disques répartis selon la surface (pas selon le nombre de sommets : les mains en ont beaucoup trop)
  const tmp = [], pasA = aire / nDisques; let reste = pasA * 0.5;
  for (const [, , de, nb] of zones) for (let i = de; i < de + nb; i += 3) {
    const a = I[i] * 3, b = I[i + 1] * 3, c = I[i + 2] * 3, ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2], nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, l = Math.hypot(nx, ny, nz); reste += l * 0.5;
    while (reste > pasA) { reste -= pasA; const r = ((i * 0.618034 + reste * 977) % 1 + 1) % 1, s = ((i * 0.7548777) % 1), q = Math.sqrt(r), A = 1 - q, Bq = q * (1 - s), Cq = q * s; tmp.push(P[a] * A + P[b] * Bq + P[c] * Cq, P[a + 1] * A + P[b + 1] * Bq + P[c + 1] * Cq, P[a + 2] * A + P[b + 2] * Bq + P[c + 2] * Cq, nx / l, ny / l, nz / l); }
  }
  const nd = tmp.length / 6; if (!nd) return;
  let x0 = 1e9, y0 = 1e9, z0 = 1e9, x1 = -1e9, y1 = -1e9, z1 = -1e9;
  for (const [v0, nv] of zones) for (let i = v0 * 3; i < (v0 + nv) * 3; i += 3) { if (P[i] < x0) x0 = P[i]; if (P[i] > x1) x1 = P[i]; if (P[i + 1] < y0) y0 = P[i + 1]; if (P[i + 1] > y1) y1 = P[i + 1]; if (P[i + 2] < z0) z0 = P[i + 2]; if (P[i + 2] > z1) z1 = P[i + 2]; }
  const c = R * 0.5, NX = Math.floor((x1 - x0) / c) + 1, NY = Math.floor((y1 - y0) / c) + 1, NZ = Math.floor((z1 - z0) / c) + 1, m = (v, k) => (v < 0 ? 0 : v >= k ? k - 1 : v), cle = (x, y, z) => (m(Math.floor((x - x0) / c), NX) * NY + m(Math.floor((y - y0) / c), NY)) * NZ + m(Math.floor((z - z0) / c), NZ);
  const debut = new Int32Array(NX * NY * NZ + 1), cases = new Int32Array(nd);
  for (let k = 0; k < nd; k++) { cases[k] = cle(tmp[6 * k], tmp[6 * k + 1], tmp[6 * k + 2]); debut[cases[k] + 1]++; }
  for (let k = 0; k < debut.length - 1; k++) debut[k + 1] += debut[k];
  const D = new Float32Array(nd * 6), rang = debut.slice(); for (let k = 0; k < nd; k++) { const j = rang[cases[k]]++; for (let e = 0; e < 6; e++) D[6 * j + e] = tmp[6 * k + e]; }
  const R2 = R * R, a = aire / nd;
  for (const [v0, nv] of zones) for (let i = v0; i < v0 + nv; i++) {
    const x = P[3 * i], y = P[3 * i + 1], z = P[3 * i + 2], nx = N[3 * i], ny = N[3 * i + 1], nz = N[3 * i + 2], gx = m(Math.floor((x - x0) / c), NX), gy = m(Math.floor((y - y0) / c), NY), gz = m(Math.floor((z - z0) / c), NZ);
    let av = 0, ar = 0;
    for (let ix = Math.max(0, gx - 2); ix <= Math.min(NX - 1, gx + 2); ix++) for (let iy = Math.max(0, gy - 2); iy <= Math.min(NY - 1, gy + 2); iy++) {
      const o = (ix * NY + iy) * NZ;
      for (let j = debut[o + Math.max(0, gz - 2)], fin = debut[o + Math.min(NZ - 1, gz + 2) + 1]; j < fin; j++) {
        const q = 6 * j, dx = D[q] - x, dy = D[q + 1] - y, dz = D[q + 2] - z, d2 = dx * dx + dy * dy + dz * dz;
        if (d2 > R2 || d2 < 1e-5) continue;
        const d = Math.sqrt(d2), cr = (nx * dx + ny * dy + nz * dz) / d, ce = Math.abs(D[q + 3] * dx + D[q + 4] * dy + D[q + 5] * dz) / d, f = (a * (0.3 + 0.7 * ce) * (1 - d / R)) / (Math.PI * d2 + a);
        if (cr > 0.06) av += f * cr; else if (cr < -0.06) ar -= f * cr;
      }
    }
    const k0 = Math.max(mini, 1 - force * av), k1 = Math.max(mini, 1 - force * ar);
    for (let e = 0; e < 3; e++) { cols[0][3 * i + e] *= k0; cols[1][3 * i + e] *= k1; }
  }
}

// ================================================================ les cheveux, un par un
// L'atelier donne le chemin de chaque mèche, son dessus, sa largeur et son épaisseur ; ici, on y fait pousser des cheveux : de fins
// rubans qui partent de la racine, suivent la mèche, s'écartent un peu, frisent, et finissent en pointe à des hauteurs différentes.
//   n : cheveux par centimètre de mèche ; pas : segments ; l : demi-largeur d'un cheveu ; onde : combien il s'écarte ; ouvre : la pointe de la mèche reste large
const BRINS = {
  hd: { court: { n: 15, pas: 7, l: 0.00062, onde: 0.0022, ouvre: 0.55 }, longs: { n: 15, pas: 14, l: 0.00068, onde: 0.0034, ouvre: 0.62 }, queue: { n: 15, pas: 9, l: 0.00060, onde: 0.0022, ouvre: 0.55 }, tresses: { n: 15, pas: 12, l: 0.00056, onde: 0.0010, ouvre: 0.25 }, crete: { n: 17, pas: 7, l: 0.00070, onde: 0.0030, ouvre: 0.50 }, chignon: { n: 15, pas: 9, l: 0.00060, onde: 0.0016, ouvre: 0.45 }, boucles: { n: 20, pas: 22, l: 0.00062, onde: 0.0026, ouvre: 0.80 }, dreads: { corde: { cotes: 9, anneaux: 26, poils: 24, pas: 13, l: 0.00042 } },
    barbe: { n: 19, pas: 7, l: 0.00054, onde: 0.0026, ouvre: 0.55 }, collier: { n: 19, pas: 5, l: 0.00048, onde: 0.0016, ouvre: 0.65 }, moustache: { n: 24, pas: 7, l: 0.00050, onde: 0.0012, ouvre: 0.35 }, sourcils: { n: 46, pas: 4, l: 0.00034, onde: 0.0007, ouvre: 0.70 }, cils: { n: 0, pas: 4, l: 0.00030, onde: 0, ouvre: 1 } },
  ile: { court: { n: 3.2, pas: 4, l: 0.0030, onde: 0.0022, ouvre: 0.5 }, longs: { n: 3.2, pas: 7, l: 0.0032, onde: 0.0034, ouvre: 0.6 }, queue: { n: 3, pas: 5, l: 0.0030, onde: 0.0020, ouvre: 0.5 }, tresses: { n: 3, pas: 9, l: 0.0028, onde: 0.0008, ouvre: 0.25 }, crete: { n: 3.6, pas: 4, l: 0.0032, onde: 0.0030, ouvre: 0.45 }, chignon: { n: 3, pas: 5, l: 0.0030, onde: 0.0014, ouvre: 0.45 }, boucles: { n: 3, pas: 11, l: 0.0032, onde: 0.0020, ouvre: 0.8 }, dreads: { corde: { cotes: 5, anneaux: 9, poils: 0, pas: 0, l: 0 } },
    barbe: { n: 4, pas: 4, l: 0.0026, onde: 0.0024, ouvre: 0.5 }, collier: { n: 4, pas: 3, l: 0.0024, onde: 0.0014, ouvre: 0.6 }, moustache: { n: 5, pas: 4, l: 0.0020, onde: 0.0008, ouvre: 0.35 } },
};
const styleBrins = (nom, niveau) => { const B = BRINS[niveau], q = nom.replace(/^(cheveux|barbe)-/, ""); return nom.startsWith("sourcils") ? B.sourcils : nom.startsWith("cils") ? B.cils : nom.startsWith("cheveux") ? B[q] : nom === "barbe-moustache" ? B.moustache : nom === "barbe-collier" ? B.collier : nom.startsWith("barbe") ? B.barbe : null; };
const des = (g) => () => { g = (g + 0x6d2b79f5) | 0; let t = Math.imul(g ^ (g >>> 15), 1 | g); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
// combien de cheveux dans chaque mèche (selon sa largeur), et donc combien de points au total
function compter(M, B, st, g = null) {
  if (st.corde) { const { cotes, anneaux, poils, pas } = st.corde, l = []; let p = 0; for (const [nc, np] of M.groupes) for (let c = 0; c < nc; c++, p += np) l.push([p, np]); return { l, nv: l.length * ((anneaux + 1) * (cotes + 1) + poils * (pas + 1) * 2), ni: l.length * (anneaux * cotes + poils * pas) * 6 }; }
  const l = [], T = B.T; let p = M.v, nv = 0, ni = 0, q = 0;
  for (const [nc, np] of M.groupes) for (let c = 0; c < nc; c++, p += np) { if (g && g[q++].semee) continue; let w = 0; for (let i = 0; i < np; i++) w = Math.max(w, T.guv[(p + i) * 2]); w = (w / 65535) * 0.08; const n = st.n ? Math.max(st.n > 8 ? 5 : 2, Math.round(st.n * w * 200)) : 1, pas = np > 24 ? Math.round(st.pas * 2.2) : st.pas; l.push([p - M.v, np, n, w, pas]); nv += n * (pas + 1) * 2; ni += n * pas * 6; }
  return { l, nv, ni };
}
function pousser(S, lot, G, st, c, graine) {
  const guide = lot.guide = new Int32Array(lot.L.nv / 2), { l } = lot.brins, { gp, gh, gw, gi, gk, cache } = G, al = des(graine), cil = !st.n; let v = lot.v0, k = S.i0; const { pos, nor, col, env, mat, fil, si, sw, idx } = S, m = MATIERES.brin;
  const T = new Float64Array(3 * 48), Bn = new Float64Array(3 * 48);
  for (const [o, np, n, w0, pas] of l) {
    for (let i = 0; i < np; i++) { const a = 3 * (o + Math.max(0, i - 1)), b = 3 * (o + Math.min(np - 1, i + 1)), q = 3 * (o + i); let x = gp[b] - gp[a], y = gp[b + 1] - gp[a + 1], z = gp[b + 2] - gp[a + 2]; const d = Math.hypot(x, y, z) || 1; x /= d; y /= d; z /= d; T[3 * i] = x; T[3 * i + 1] = y; T[3 * i + 2] = z; const hx = gh[q], hy = gh[q + 1], hz = gh[q + 2]; let bx = y * hz - z * hy, by = z * hx - x * hz, bz = x * hy - y * hx; const e = Math.hypot(bx, by, bz) || 1; Bn[3 * i] = bx / e; Bn[3 * i + 1] = by / e; Bn[3 * i + 2] = bz / e; }
    for (let s = 0; s < n; s++) {
      const a = cil ? 0 : Math.min(1, Math.max(-1, 2 * (s + al()) / n - 1)), creux = Math.sqrt(al()), dome = Math.sqrt(1 - 0.86 * a * a) * (0.25 + 0.75 * creux), fou = al() < 0.05 ? 3.2 : 1, u0 = cil ? 0 : al() * 0.05, u1 = cil ? 1 : 1 - al() * al() * 0.30 - 0.03 * Math.abs(a), A1 = st.onde * (0.35 + al()) * fou, A2 = st.onde * (0.25 + 0.6 * al()) * fou, f1 = 2 + al() * 3.5, f2 = 1.6 + al() * 3, p1 = al() * TAU, p2 = al() * TAU, id = al(), tour = (al() - 0.5) * 1.5, ct = Math.cos(tour), sn = Math.sin(tour), cl = (0.80 + 0.42 * al()) * (cil ? 1 : 0.86 + 0.20 * creux), chaud = 0.94 + 0.12 * al(); let avant = false;
      for (let j = 0; j <= pas; j++) {
        const u = u0 + (u1 - u0) * (j / pas), x = u * (np - 1), i = Math.min(np - 2, Math.floor(x)), t = x - i, q0 = 3 * (o + Math.max(0, i - 1)), q1 = 3 * (o + i), q2 = 3 * (o + i + 1), q3 = 3 * (o + Math.min(np - 1, i + 2)), t2 = t * t, t3 = t2 * t, W1 = 2 * (o + i), wa = gw[W1] + (gw[W1 + 2] - gw[W1]) * t, ea = gw[W1 + 1] + (gw[W1 + 3] - gw[W1 + 1]) * t, larg = Math.max(wa, w0 * st.ouvre * Math.min(1, u * 1.6)) * a, haut = ea * dome + (cil ? 0 : 0.0012);
        const wx = A1 * Math.sin(f1 * u * TAU + p1) * u, wy = A2 * Math.sin(f2 * u * TAU + p2) * u, dl = larg + wx, dh = haut + wy, pc = 1 - Math.pow(u, 4) * 0.88, hw = st.l * pc * (cil ? 1.15 - u : 1);
        const N = [0, 0, 0], P = [0, 0, 0], D = [0, 0, 0], Tg = [0, 0, 0];
        for (let e = 0; e < 3; e++) { const a0 = gp[q0 + e], b0 = gp[q1 + e], c0 = gp[q2 + e], d0 = gp[q3 + e], h = gh[q1 + e] + (gh[q2 + e] - gh[q1 + e]) * t, bb = Bn[3 * i + e] + (Bn[3 * i + 3 + e] - Bn[3 * i + e]) * t; P[e] = 0.5 * (2 * b0 + (c0 - a0) * t + (2 * a0 - 5 * b0 + 4 * c0 - d0) * t2 + (3 * b0 - a0 - 3 * c0 + d0) * t3) + bb * dl + h * dh; D[e] = (bb * ct + h * sn) * hw; N[e] = h * 0.78 + bb * a * 0.62; Tg[e] = T[3 * i + e] + (T[3 * i + 3 + e] - T[3 * i + e]) * t; }
        const ln = Math.hypot(N[0], N[1], N[2]) || 1, lt = Math.hypot(Tg[0], Tg[1], Tg[2]) || 1, r = cil ? 1 : (0.50 + 0.50 * lissage(u / 0.30)) * (0.94 + 0.16 * u), cc = cl * r, gq = 4 * (o + (t < 0.5 ? i : i + 1)), sous = cache && cache[o + i] && cache[o + i + 1]; guide[(v - lot.v0) >> 1] = lot.f.meches.v + o + (cil ? 0 : t < 0.5 ? i : i + 1);
        for (const z of [-1, 1]) { const d = 3 * v, f = 4 * v; for (let e = 0; e < 3; e++) { pos[d + e] = P[e] + D[e] * z; nor[d + e] = N[e] / ln; env[d + e] = Tg[e] / lt; } col[d] = c[0] * cc * chaud; col[d + 1] = c[1] * cc; col[d + 2] = c[2] * cc / chaud; mat[f] = m[0]; mat[f + 1] = cil ? 1 : creux; mat[f + 2] = BRIN; mat[f + 3] = cil ? 0 : hw * z; fil[2 * v] = id; fil[2 * v + 1] = Math.min(0.999, u); if (gi) for (let e = 0; e < 4; e++) { si[f + e] = gi[gq + e]; sw[f + e] = gk[gq + e]; } else { si[f] = G.os; sw[f] = 255; } v++; }
        if (j && !(sous && avant)) { idx[k++] = v - 4; idx[k++] = v - 3; idx[k++] = v - 2; idx[k++] = v - 3; idx[k++] = v - 1; idx[k++] = v - 2; } avant = sous;
      }
    }
  }
  S.i0 = k;
}
// Les dreads : de vraies cordes de cheveux feutrés autour de leur chemin, bosselées, et des poils qui s'en échappent.
function corder(S, lot, G, { cotes: nc, anneaux: na, poils, pas, l: fin }, c, graine) {
  const { l } = lot.brins, { gp, gh, gw, gi, gk, cache } = G, al = des(graine), { pos, nor, col, env, mat, fil, si, sw, idx } = S, mC = MATIERES.cheveux, mB = MATIERES.brin, C = new Float64Array(3 * (na + 1)), T = new Float64Array(3 * (na + 1)), X = new Float64Array(3 * (na + 1)), Y = new Float64Array(3 * (na + 1)), R = new Float64Array(na + 1), Q = new Int32Array(na + 1); let v = lot.v0, k = S.i0;
  const os = (f, q) => { if (gi) for (let e = 0; e < 4; e++) { si[f + e] = gi[4 * q + e]; sw[f + e] = gk[4 * q + e]; } else { si[f] = G.os; sw[f] = 255; } };
  for (const [o, np] of l) {
    for (let t = 0; t < 3; t++) for (let i = 1; i < np - 1; i++) { const q = 3 * (o + i); for (let e = 0; e < 3; e++) gp[q + e] = gp[q + e] * 0.5 + (gp[q - 3 + e] + gp[q + 3 + e]) * 0.25; } // (une corde n'a pas de coude)
    const f0 = al() * TAU, f1 = al() * TAU, cl = 0.74 + 0.40 * al(), gros = 0.92 + 0.22 * al();
    for (let s = 0; s <= na; s++) { const u = s / na, x = u * (np - 1), i = Math.min(np - 2, Math.floor(x)), t = x - i, a = 3 * (o + Math.max(0, i - 1)), b = 3 * (o + i), d = b + 3, f = 3 * (o + Math.min(np - 1, i + 2)), q = 3 * s; Q[s] = o + Math.round(x); R[s] = (gw[2 * (o + i)] * (1 - t) + gw[2 * (o + i) + 2] * t) * gros * (1 + 0.12 * Math.sin(s * 1.7 + f0) + 0.09 * Math.sin(s * 3.3 + f1)) * (u > 0.9 ? 1 - 0.8 * ((u - 0.9) / 0.1) ** 2 : 1);
      for (let e = 0; e < 3; e++) { const A = gp[a + e], B = gp[b + e], D = gp[d + e], E = gp[f + e]; C[q + e] = 0.5 * (2 * B + (D - A) * t + (2 * A - 5 * B + 4 * D - E) * t * t + (3 * B - A - 3 * D + E) * t * t * t); X[q + e] = gh[b + e] * (1 - t) + gh[d + e] * t; } }
    for (let s = 0; s <= na; s++) { const q = 3 * s, a = 3 * Math.max(0, s - 1), b = 3 * Math.min(na, s + 1); let x = C[b] - C[a], y = C[b + 1] - C[a + 1], z = C[b + 2] - C[a + 2]; const lt = Math.hypot(x, y, z) || 1; x /= lt; y /= lt; z /= lt; T[q] = x; T[q + 1] = y; T[q + 2] = z; const h = X[q] * x + X[q + 1] * y + X[q + 2] * z; let hx = X[q] - x * h, hy = X[q + 1] - y * h, hz = X[q + 2] - z * h; const lh = Math.hypot(hx, hy, hz) || 1; hx /= lh; hy /= lh; hz /= lh; X[q] = hx; X[q + 1] = hy; X[q + 2] = hz; Y[q] = y * hz - z * hy; Y[q + 1] = z * hx - x * hz; Y[q + 2] = x * hy - y * hx; }
    const cachee = (s) => cache && cache[Q[s]];
    for (let s = 0; s <= na; s++) for (let j = 0; j <= nc; j++) { const a = (TAU * j) / nc, ca = Math.cos(a), sa = Math.sin(a), q = 3 * s, d = 3 * v, f = 4 * v, u = s / na, r = R[s] * (1 + 0.11 * Math.sin(a * 2 + s * 1.4 + f1)), w = cl * (0.40 + 0.60 * Math.min(1, u * 3.2)) * (0.70 + 0.30 * ca) * (0.86 + 0.28 * Math.sin(s * 2.3 + f0) ** 2); for (let e = 0; e < 3; e++) { const n = X[q + e] * ca + Y[q + e] * sa; pos[d + e] = C[q + e] + n * r; nor[d + e] = n; col[d + e] = c[e] * w; env[d + e] = c[e] * w * 0.5; } mat[f] = mC[0]; mat[f + 1] = 0; mat[f + 2] = mC[2]; mat[f + 3] = 1.6; fil[2 * v] = (j / nc) * 1.2 + u * 1.5; fil[2 * v + 1] = u * 4; os(f, Q[s]); v++;
      if (s && j && !(cachee(s) && cachee(s - 1))) { const p = nc + 1; idx[k++] = v - 1; idx[k++] = v - 2; idx[k++] = v - 2 - p; idx[k++] = v - 1; idx[k++] = v - 2 - p; idx[k++] = v - 1 - p; } }
    for (let h = 0; h < poils; h++) { // les poils : ils tournent autour de la corde ; certains finissent en l'air
      const u0 = al() * 0.72, u1 = Math.min(1, u0 + 0.16 + al() * 0.34), a0 = al() * TAU, tours = (al() < 0.5 ? -1 : 1) * (0.5 + 1.3 * al()), libre = al() < 0.4 ? 0.004 + 0.010 * al() : 0, id = al(), cc = cl * (0.9 + 0.5 * al()), P = []; let avant = false;
      for (let j = 0; j <= pas; j++) { const t = j / pas, u = u0 + (u1 - u0) * t, x = u * na, s = Math.min(na - 1, Math.floor(x)), g = x - s, q = 3 * s, a = a0 + tours * TAU * t * (u1 - u0) * 2.2, ca = Math.cos(a), sa = Math.sin(a), r = (R[s] * (1 - g) + R[s + 1] * g) * (1.03 + 0.07 * Math.sin(t * 7 + a0)) + 0.0006 + libre * t ** 3, p = [0, 0, 0, 0, 0, 0]; for (let e = 0; e < 3; e++) { const n = (X[q + e] * (1 - g) + X[q + 3 + e] * g) * ca + (Y[q + e] * (1 - g) + Y[q + 3 + e] * g) * sa; p[e] = C[q + e] * (1 - g) + C[q + 3 + e] * g + n * r; p[3 + e] = n; } p.push(s, u); P.push(p); }
      for (let j = 0; j <= pas; j++) { const p = P[j], a = P[Math.max(0, j - 1)], b = P[Math.min(pas, j + 1)], t = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], lt = Math.hypot(...t) || 1, w = [t[1] * p[5] - t[2] * p[4], t[2] * p[3] - t[0] * p[5], t[0] * p[4] - t[1] * p[3]], lw = Math.hypot(...w) || 1, hw = fin * (1 - (j / pas) ** 4 * 0.85), sous = cachee(p[6]); for (const z of [-1, 1]) { const d = 3 * v, f = 4 * v; for (let e = 0; e < 3; e++) { pos[d + e] = p[e] + (w[e] / lw) * hw * z; nor[d + e] = p[3 + e]; env[d + e] = t[e] / lt; col[d + e] = c[e] * cc; } mat[f] = mB[0] + 0.05; mat[f + 1] = 0.8; mat[f + 2] = BRIN; mat[f + 3] = hw * z; fil[2 * v] = id; fil[2 * v + 1] = Math.min(0.99, 0.25 + p[7] * 0.7); os(f, Q[p[6]]); v++; } if (j && !(sous && avant)) { idx[k++] = v - 4; idx[k++] = v - 3; idx[k++] = v - 2; idx[k++] = v - 3; idx[k++] = v - 1; idx[k++] = v - 2; } avant = sous; }
    }
  }
  S.i0 = k;
}
const lissage = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));
// les poils courts (barbe de trois jours, crâne rasé) : semés sur la peau peinte
function semer(S, lot, L, T, canal, { long: Lg, l, seuil = 0.45, os }, c, graine) {
  const al = des(graine), { pos, nor, col, env, mat, fil, si, sw, idx } = S, m = MATIERES.brin, tris = [], P = L.v0; let aire = 0;
  for (let i = 0; i < L.ni; i += 3) { const a = T.idx[L.i + i], b = T.idx[L.i + i + 1], q = T.idx[L.i + i + 2], w = (T.pe[(L.peint + a) * 4 + canal] + T.pe[(L.peint + b) * 4 + canal] + T.pe[(L.peint + q) * 4 + canal]) / 765; if (w < seuil) continue; const A = 3 * (P + a), B = 3 * (P + b), C = 3 * (P + q), ux = pos[B] - pos[A], uy = pos[B + 1] - pos[A + 1], uz = pos[B + 2] - pos[A + 2], vx = pos[C] - pos[A], vy = pos[C + 1] - pos[A + 1], vz = pos[C + 2] - pos[A + 2]; aire += Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx) * (w - seuil * 0.6); tris.push([aire, P + a, P + b, P + q]); }
  let v = lot.v0, k = S.i0; if (!tris.length) return;
  for (let s = 0; s < lot.brins.n; s++) {
    const x = al() * aire; let a = 0, b = tris.length - 1; while (a < b) { const q = (a + b) >> 1; if (tris[q][0] < x) a = q + 1; else b = q; } const [, i, j, h] = tris[a]; let r1 = al(), r2 = al(); if (r1 + r2 > 1) { r1 = 1 - r1; r2 = 1 - r2; } const r0 = 1 - r1 - r2, p = [0, 0, 0], n = [0, 0, 0]; for (let e = 0; e < 3; e++) { p[e] = pos[3 * i + e] * r0 + pos[3 * j + e] * r1 + pos[3 * h + e] * r2; n[e] = nor[3 * i + e] * r0 + nor[3 * j + e] * r1 + nor[3 * h + e] * r2; }
    const L1 = Lg * (0.55 + 0.9 * al()), d = [n[0] * 0.55 + (al() - 0.5) * 0.5, n[1] * 0.55 - 0.62 + (al() - 0.5) * 0.3, n[2] * 0.55 + (al() - 0.5) * 0.5], ld = Math.hypot(d[0], d[1], d[2]) || 1, w = [d[1] * n[2] - d[2] * n[1], d[2] * n[0] - d[0] * n[2], d[0] * n[1] - d[1] * n[0]], lw = Math.hypot(w[0], w[1], w[2]) || 1, cc = 0.7 + 0.5 * al(), id = al(), jaw = 4 * i;
    for (const [g, z] of [[0, -1], [0, 1], [1, 0]]) { const o = 3 * v, f = 4 * v; for (let e = 0; e < 3; e++) { pos[o + e] = p[e] + (d[e] / ld) * L1 * g + (w[e] / lw) * l * z - n[e] * 0.0002; nor[o + e] = n[e]; env[o + e] = d[e] / ld; col[o + e] = c[e] * cc; } mat[f] = m[0] + 0.1; mat[f + 1] = 0.9; mat[f + 2] = BRIN; mat[f + 3] = l * z; fil[2 * v] = id; fil[2 * v + 1] = 0.35 + 0.6 * g; for (let e = 0; e < 4; e++) { si[f + e] = si[jaw + e]; sw[f + e] = sw[jaw + e]; } v++; }
    idx[k++] = v - 3; idx[k++] = v - 2; idx[k++] = v - 1;
  }
  S.i0 = k;
}

// Les vrais cheveux (qualité haute) : chacun sort de la peau et suit les mèches voisines, leurs chemins mélangés selon leur distance.
// Plus de touffes séparées : une chevelure continue, qui se resserre un peu en mèches vers les pointes.
//   n : combien ; pas : segments ; l : demi-largeur ; r : jusqu'où ils poussent autour des mèches ; gonfle : l'épaisseur ; touffe : combien
//   ils rejoignent leur mèche ; serre : la largeur d'une mèche au bout ; onde : ils s'écartent ; fin : la part de la mèche suivie
const SEMIS = {
  "barbe-longue": { n: 5600, pas: 9, l: 0.00031, r: 0.0125, gonfle: 0.0060, touffe: 0.42, serre: 0.8, onde: 0.0024, fin: 1 }, "barbe-tressee": { n: 4600, pas: 8, l: 0.00030, r: 0.0125, gonfle: 0.0045, touffe: 0.35, serre: 0.7, onde: 0.0016, fin: 1 },
  "barbe-collier": { n: 5600, pas: 5, l: 0.00027, r: 0.0115, gonfle: 0.0030, touffe: 0.22, serre: 0.9, onde: 0.0014, fin: 1 }, "barbe-bouc": { n: 3000, pas: 7, l: 0.00028, r: 0.0105, gonfle: 0.0042, touffe: 0.40, serre: 0.7, onde: 0.0016, fin: 1 }, "barbe-moustache": { n: 1700, pas: 9, l: 0.00027, r: 0.0080, gonfle: 0.0030, touffe: 1.05, serre: 0.16, unir: 0.80, tip: 0.0060, lisse: 14, onde: 0.0008, fin: 1 },
  "cheveux-court": { n: 9600, pas: 7, l: 0.00036, r: 0.0210, gonfle: 0.0060, touffe: 0.40, serre: 0.7, onde: 0.0020, fin: 1 }, "cheveux-longs": { n: 9200, pas: 14, l: 0.00040, r: 0.0290, gonfle: 0.0070, touffe: 0.45, serre: 0.7, onde: 0.0032, fin: 1 }, "cheveux-crete": { n: 4600, pas: 8, l: 0.00038, r: 0.0130, gonfle: 0.0040, touffe: 0.45, serre: 0.8, onde: 0.0028, fin: 1 },
  "cheveux-queue": { n: 9000, pas: 9, l: 0.00038, r: 0.0190, gonfle: 0.0036, leve: 0.0052, touffe: 0.30, serre: 0.8, onde: 0.0012, fin: 1 }, "cheveux-chignon": { n: 9000, pas: 9, l: 0.00038, r: 0.0190, gonfle: 0.0036, leve: 0.0052, touffe: 0.30, serre: 0.8, onde: 0.0012, fin: 1 }, "cheveux-tresses": { n: 8600, pas: 9, l: 0.00038, r: 0.0200, gonfle: 0.0036, leve: 0.0052, touffe: 0.30, serre: 0.8, onde: 0.0012, fin: 1 },
  "cheveux-boucles": { n: 6800, pas: 24, l: 0.00036, r: 0.0165, gonfle: 0.0030, touffe: 0.96, serre: 0.42, onde: 0.0022, fin: 1 },
  "sourcils-fins": { n: 760, pas: 4, l: 0.00015, r: 0.015, arc: { demi: 0.0030, long: 0.0068, dresse: 0.0006 } }, "sourcils-epais": { n: 1300, pas: 4, l: 0.00016, r: 0.016, arc: { demi: 0.0046, long: 0.0084, dresse: 0.0009 } }, "sourcils-broussailleux": { n: 1700, pas: 4, l: 0.00017, r: 0.017, arc: { demi: 0.0058, long: 0.0112, dresse: 0.0020 } },
};
// où ils poussent (calculé une fois par coiffure) : les triangles de la peau près des racines des mèches, et les mèches voisines de chacun
const VOISINES = 5;
function terrain(f, tete, r) {
  if (f.terrain) return f.terrain;
  const M = f.meches, G = base.T, T = paquets.hd.T, e = M.ech.map((x) => x / 65535), g = [], ht = tete.ech.map((x) => x / 65535); let o = 0;
  for (const [nc, np] of M.groupes) for (let c = 0; c < nc; c++, o += np) { const a = (M.v + o) * 3, b = (M.v + o + np - 1) * 3, p = [0, 1, 2].map((k) => M.lo[k] + G.gpos[a + k] * e[k]), q = [0, 1, 2].map((k) => M.lo[k] + G.gpos[b + k] * e[k] - p[k]), l = Math.hypot(...q) || 1; g.push({ o, np, p, d: q.map((v) => v / l), libre: 9, l }); }
  const tris = [], C = [0, 0, 0], bd = new Float64Array(VOISINES), bi = new Int32Array(VOISINES);
  for (let i = 0; i < tete.ni; i += 3) {
    const t = [T.idx[tete.i + i], T.idx[tete.i + i + 1], T.idx[tete.i + i + 2]]; let levre = 0; for (let k = 0; k < 3; k++) C[k] = 0; for (const v of t) { const s = (tete.v + v) * 3; for (let k = 0; k < 3; k++) C[k] += (tete.lo[k] + T.pos[s + k] * ht[k]) / 3; levre += T.pe[(tete.peint + v) * 4] / 765; }
    bd.fill(9); for (let j = 0; j < g.length; j++) { if (g[j].np > 24) continue; const p = g[j].p, d = Math.hypot(p[0] - C[0], p[1] - C[1], p[2] - C[2]); if (d < g[j].libre) g[j].libre = d; if (d < bd[VOISINES - 1]) { let k = VOISINES - 1; while (k > 0 && bd[k - 1] > d) { bd[k] = bd[k - 1]; bi[k] = bi[k - 1]; k--; } bd[k] = d; bi[k] = j; } }
    if (bd[0] < r && levre < 0.2) tris.push({ t, w: 1 - lissage((bd[0] - r * 0.5) / (r * 0.5)), v: Array.from(bi).filter((_, k) => bd[k] < 9) });
  }
  for (const q of g) q.semee = q.np <= 24 && q.libre < 0.016;
  return (f.terrain = { g, tris });
}
// Les sourcils : une courbe par côté. Près du nez les poils montent, au milieu ils se couchent, vers la tempe ils redescendent ; ceux
// du haut et du bas se rejoignent sur l'arête.
function sourciller(S, lot, G, c, graine, peau, femme) {
  const { sem, n, pas, gros } = lot.pousse, { g, tris } = lot.f.terrain, { gp } = G, { demi, long, dresse } = sem.arc, al = des(graine), { pos, nor, col, env, mat, fil, si, sw, idx } = S, m = MATIERES.brin, guide = lot.guide = new Int32Array(lot.L.nv / 2); let v = lot.v0, k = S.i0;
  const cotes = [-1, 1].map((s) => {
    const l = g.filter((q) => Math.sign(q.p[0]) === s), lire = (q, i) => [0, 1, 2].map((e) => gp[3 * (q.o + i) + e]); let A = l.map((q) => lire(q, 0)); const d = l[l.length - 1]; A.push(lire(d, d.np - 1));
    for (let t = 0; t < 4; t++) A = A.map((p, i) => (i === 0 || i === A.length - 1 ? p : p.map((x, e) => 0.25 * A[i - 1][e] + 0.5 * x + 0.25 * A[i + 1][e])));
    const N_ = A.length - 1; A = A.map((p, i) => { const u = i / N_; return [p[0], p[1] - (femme ? 0.0062 - 0.0030 * Math.sin(Math.PI * Math.min(1, u * 0.95)) : 0.0062 - 0.0008 * u), p[2]]; }); return { l, A, s, N_ };
  });
  const cum = new Float64Array(tris.length); let aire = 0; for (let i = 0; i < tris.length; i++) { const { t } = tris[i], A = 3 * (peau + t[0]), B = 3 * (peau + t[1]), C = 3 * (peau + t[2]), ux = pos[B] - pos[A], uy = pos[B + 1] - pos[A + 1], uz = pos[B + 2] - pos[A + 2], vx = pos[C] - pos[A], vy = pos[C + 1] - pos[A + 1], vz = pos[C + 2] - pos[A + 2]; aire += Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx); cum[i] = aire; } if (!tris.length) return;
  const place = [0, 0, 0], nn = [0, 0, 0];
  for (let s = 0; s < n; s++) {
    let u = -1, w = 0, h = 1, tg = null, C = null, seg = 0;
    for (let e = 0; e < 60 && u < 0; e++) { // un point de la peau, gardé s'il tombe dans la forme du sourcil
      const x = al() * aire; let a = 0, b = tris.length - 1; while (a < b) { const q = (a + b) >> 1; if (cum[q] < x) a = q + 1; else b = q; } let r1 = al(), r2 = al(); if (r1 + r2 > 1) { r1 = 1 - r1; r2 = 1 - r2; } const { t } = tris[a], r0 = 1 - r1 - r2, i0 = 3 * (peau + t[0]), i1 = 3 * (peau + t[1]), i2 = 3 * (peau + t[2]); for (let q = 0; q < 3; q++) { place[q] = pos[i0 + q] * r0 + pos[i1 + q] * r1 + pos[i2 + q] * r2; nn[q] = nor[i0 + q] * r0 + nor[i1 + q] * r1 + nor[i2 + q] * r2; }
      C = cotes[place[0] < 0 ? 0 : 1]; const { A, N_ } = C; let md = 9, mu = 0, mw = 0;
      for (let i = 0; i < N_; i++) { const p = A[i], q = A[i + 1], dx = q[0] - p[0], dy = q[1] - p[1], dz = q[2] - p[2], l2 = dx * dx + dy * dy + dz * dz, f = Math.max(i ? 0 : -0.3, Math.min(1, ((place[0] - p[0]) * dx + (place[1] - p[1]) * dy + (place[2] - p[2]) * dz) / l2)), ex = place[0] - p[0] - dx * f, ey = place[1] - p[1] - dy * f, ez = place[2] - p[2] - dz * f, d = Math.hypot(ex, ey, ez); if (d < md) { md = d; mu = (i + f) / N_; seg = i; const l = Math.sqrt(l2); tg = [dx / l, dy / l, dz / l]; mw = ey >= 0 ? d : -d; } }
      if (mu < 0.005 || mu > 0.985) continue; const L_ = demi * (femme ? 0.80 : 1); h = L_ * (mu < 0.16 ? 0.62 + 2.4 * mu : mu < 0.55 ? 1.0 : 1.0 - 0.86 * lissage((mu - 0.55) / 0.45)); const r = Math.abs(mw) / h; if (r > 1.12 || al() > (1.12 - r * r * 0.55) * lissage(mu / 0.09 + 0.25)) continue; u = mu; w = mw / h;
    }
    if (u < 0) { u = 0.5; w = 0; C = cotes[s & 1]; tg = [C.s, 0, 0]; } const ln = Math.hypot(...nn) || 1, N = nn.map((x) => x / ln);
    // la direction : dans la peau, de « vers le haut » (près du nez) à « vers la tempe », puis un peu vers le bas
    const kt = tg[0] * N[0] + tg[1] * N[1] + tg[2] * N[2], t0 = tg.map((x, e) => x - N[e] * kt), lt = Math.hypot(...t0) || 1, T = t0.map((x) => x / lt), H = [N[1] * T[2] - N[2] * T[1], N[2] * T[0] - N[0] * T[2], N[0] * T[1] - N[1] * T[0]], sg = H[1] < 0 ? -1 : 1, an = ((u < 0.10 ? 68 - 180 * u : u < 0.45 ? 50 - 122 * (u - 0.10) : 7.3 - 26 * (u - 0.45)) - w * (18 + 16 * u) + (al() - 0.5) * 20) * Math.PI / 180, ca = Math.cos(an), sa = Math.sin(an) * sg, D = [0, 1, 2].map((e) => T[e] * ca + H[e] * sa), E = [N[1] * D[2] - N[2] * D[1], N[2] * D[0] - N[0] * D[2], N[0] * D[1] - N[1] * D[0]];
    const L1 = long * (femme ? 0.84 : 1) * (0.66 + 0.42 * Math.sin(Math.PI * Math.min(1, 0.12 + u * 0.8))) * (0.72 + 0.46 * al()), fou = al() < 0.035 ? 2.2 : 1, le = dresse * fou * (0.6 + 0.8 * al()), co = (al() - 0.5) * 0.10 * L1 - 0.10 * L1 * w, id = al(), cc = (0.78 + 0.42 * al()), chaud = 0.95 + 0.10 * al(), tour = (al() - 0.5) * 1.4, ct = Math.cos(tour), sn = Math.sin(tour), q = C.l[Math.min(C.l.length - 1, seg)], pt = q.o + Math.min(q.np - 1, 1);
    for (let j = 0; j <= pas; j++) { const t = j / pas, d1 = L1 * t, d2 = co * t * t, d3 = 0.00015 + le * Math.sin(Math.PI * Math.min(1, t * 0.8 + 0.05)), hw = sem.l * gros * (1 - t ** 3 * 0.85); guide[(v - lot.v0) >> 1] = lot.f.meches.v + pt; for (const z of [-1, 1]) { const o = 3 * v, f = 4 * v; for (let e = 0; e < 3; e++) { pos[o + e] = place[e] + D[e] * d1 + E[e] * d2 + N[e] * d3 + (E[e] * ct + N[e] * sn) * hw * z; nor[o + e] = N[e]; env[o + e] = D[e]; } const ci = cc * (0.80 + 0.25 * t); col[o] = c[0] * ci * chaud; col[o + 1] = c[1] * ci; col[o + 2] = (c[2] * ci) / chaud; mat[f] = m[0] + 0.06; mat[f + 1] = 0.75; mat[f + 2] = BRIN; mat[f + 3] = hw * z; fil[2 * v] = id; fil[2 * v + 1] = 0.30 + 0.69 * t; si[f] = G.os; sw[f] = 255; v++; } if (j) { idx[k++] = v - 4; idx[k++] = v - 3; idx[k++] = v - 2; idx[k++] = v - 3; idx[k++] = v - 1; idx[k++] = v - 2; } }
  }
  S.i0 = k;
}
const FINS = 24; // les mèches, relues à pas réguliers
function planter(S, lot, G, c, graine, peau) {
  const { sem, n, pas } = lot.pousse, { g, tris } = lot.f.terrain, { gp, gh, gi, gk, cache } = G, al = des(graine), { pos, nor, col, env, mat, fil, si, sw, idx } = S, m = MATIERES.brin, F1 = FINS + 1, guide = lot.guide = new Int32Array(lot.L.nv / 2); let v = lot.v0, k = S.i0;
  const Q = new Float32Array(g.length * F1 * 9); // position, dessus, côté
  g.forEach((q, j) => { if (!q.semee) return; const { o, np } = q; for (let s = 0; s <= FINS; s++) { const x = (s / FINS) * (np - 1), i = Math.min(np - 2, Math.floor(x)), t = x - i, a = 3 * (o + Math.max(0, i - 1)), b = 3 * (o + i), d = 3 * (o + i + 1), f = 3 * (o + Math.min(np - 1, i + 2)), z = (j * F1 + s) * 9, T = [0, 0, 0]; for (let e = 0; e < 3; e++) { const A = gp[a + e], B = gp[b + e], C = gp[d + e], D = gp[f + e]; Q[z + e] = 0.5 * (2 * B + (C - A) * t + (2 * A - 5 * B + 4 * C - D) * t * t + (3 * B - A - 3 * C + D) * t * t * t); T[e] = 0.5 * (C - A + 2 * (2 * A - 5 * B + 4 * C - D) * t + 3 * (3 * B - A - 3 * C + D) * t * t); Q[z + 3 + e] = gh[b + e] + (gh[d + e] - gh[b + e]) * t; } const bx = T[1] * Q[z + 5] - T[2] * Q[z + 4], by = T[2] * Q[z + 3] - T[0] * Q[z + 5], bz = T[0] * Q[z + 4] - T[1] * Q[z + 3], l = Math.hypot(bx, by, bz) || 1; Q[z + 6] = bx / l; Q[z + 7] = by / l; Q[z + 8] = bz / l; } });
  for (let q = 0; q < (sem.lisse || 0); q++) for (let j = 0; j < g.length; j++) if (g[j].semee) for (let e = 0; e < 3; e++) { let a = Q[j * F1 * 9 + e]; for (let s = 1; s < FINS; s++) { const z = (j * F1 + s) * 9 + e, b = Q[z]; Q[z] = 0.25 * a + 0.5 * b + 0.25 * Q[z + 9]; a = b; } } // (une courbe sans coude)
  if (sem.unir) for (const cote of [-1, 1]) { const l = g.map((q, j) => (q.semee && Math.sign(q.p[0]) === cote ? j : -1)).filter((j) => j >= 0); for (let s = 0; s <= FINS; s++) for (let e = 0; e < 3; e++) { let mo = 0; for (const j of l) mo += Q[(j * F1 + s) * 9 + e] / l.length; const k = sem.unir * (s / FINS) ** 1.6; for (const j of l) { const z = (j * F1 + s) * 9 + e; Q[z] += (mo - Q[z]) * k; } } } // (toutes les mèches d'un côté se rejoignent)
  const cum = new Float64Array(tris.length); let aire = 0; for (let i = 0; i < tris.length; i++) { const { t, w } = tris[i], A = 3 * (peau + t[0]), B = 3 * (peau + t[1]), C = 3 * (peau + t[2]), ux = pos[B] - pos[A], uy = pos[B + 1] - pos[A + 1], uz = pos[B + 2] - pos[A + 2], vx = pos[C] - pos[A], vy = pos[C + 1] - pos[A + 1], vz = pos[C + 2] - pos[A + 2]; aire += Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx) * w; cum[i] = aire; }
  if (!tris.length) return;
  const X = new Float64Array(3 * (pas + 1)), H = new Float64Array(3 * (pas + 1)), E = new Float64Array(3 * (pas + 1)), W = new Float64Array(VOISINES);
  for (let s = 0; s < n; s++) {
    const x = ((s + al()) / n) * aire; let a = 0, b = tris.length - 1; while (a < b) { const q = (a + b) >> 1; if (cum[q] < x) a = q + 1; else b = q; } const { t, w, v: vs } = tris[a]; let r1 = al(), r2 = al(); if (r1 + r2 > 1) { r1 = 1 - r1; r2 = 1 - r2; } const r0 = 1 - r1 - r2, i0 = 3 * (peau + t[0]), i1 = 3 * (peau + t[1]), i2 = 3 * (peau + t[2]), px = pos[i0] * r0 + pos[i1] * r1 + pos[i2] * r2, py = pos[i0 + 1] * r0 + pos[i1 + 1] * r1 + pos[i2 + 1] * r2, pz = pos[i0 + 2] * r0 + pos[i1 + 2] * r1 + pos[i2 + 2] * r2;
    let mj = vs[0], md = 9, tw = 0; for (let q = 0; q < vs.length; q++) { const z = vs[q] * F1 * 9, d = g[vs[q]].semee ? Math.hypot(Q[z] - px, Q[z + 1] - py, Q[z + 2] - pz) : 9; W[q] = d; if (d < md) { md = d; mj = vs[q]; } } if (md > 8) { for (let j = 0; j <= pas; j++) { for (let q = 0; q < 2; q++) { pos[3 * v] = px; pos[3 * v + 1] = py; pos[3 * v + 2] = pz; mat[4 * v] = m[0]; mat[4 * v + 2] = BRIN; si[4 * v] = G.os; sw[4 * v] = 255; v++; } } continue; }
    const dm = g[mj].d; for (let q = 0; q < vs.length; q++) { const d = g[vs[q]].d, ac = d[0] * dm[0] + d[1] * dm[1] + d[2] * dm[2]; W[q] = W[q] > 8 || ac < 0.45 ? 0 : 1 / (W[q] * W[q] + 1.6e-5); tw += W[q]; } for (let q = 0; q < vs.length; q++) W[q] /= tw;
    let qx = px, qy = py, qz = pz; for (let q = 0; q < vs.length; q++) if (W[q]) { const z = vs[q] * F1 * 9; qx -= W[q] * Q[z]; qy -= W[q] * Q[z + 1]; qz -= W[q] * Q[z + 2]; }
    const z0 = mj * F1 * 9, ox = px - Q[z0], oy = py - Q[z0 + 1], oz = pz - Q[z0 + 2], oa = ox * Q[z0 + 6] + oy * Q[z0 + 7] + oz * Q[z0 + 8], ob = Math.max(0, ox * Q[z0 + 3] + oy * Q[z0 + 4] + oz * Q[z0 + 5]), creux = Math.sqrt(al()), fou = al() < 0.04 ? 2.6 : 1, u1 = sem.fin * (1 - al() * al() * 0.34) * (0.62 + 0.38 * w), A1 = sem.onde * (0.35 + al()) * fou, A2 = sem.onde * (0.25 + 0.6 * al()) * fou, f1 = 1.4 + al() * 2.6, f2 = 1.1 + al() * 2.4, p1 = al() * TAU, p2 = al() * TAU, id = al(), tour = (al() - 0.5) * 1.6, ct = Math.cos(tour), sn = Math.sin(tour), force = sem.touffe * (0.55 + 0.75 * al()), ec = (al() - 0.5) * 0.012, ed_ = al() * 0.006, cl = (0.86 + 0.34 * al()) * (0.50 + 0.62 * creux), chaud = 0.93 + 0.14 * al(), reste = cache ? 0.25 : 0.9;
    for (let j = 0; j <= pas; j++) {
      const u = (u1 * j) / pas, x_ = u * FINS, i = Math.min(FINS - 1, Math.floor(x_)), f = x_ - i, T_ = Math.min(1, force * Math.pow(Math.min(1, u * 1.5), 1.3)), ft = 1 - lissage(u / reste) * (cache ? 1 : 0.35), se = 1 + (sem.serre - 1) * u, o = 3 * j; let x1 = qx * ft, y1 = qy * ft, z1 = qz * ft;
      for (let q = 0; q < vs.length; q++) if (W[q]) { const z = (vs[q] * F1 + i) * 9, k0 = W[q] * (1 - f), k1 = W[q] * f; x1 += Q[z] * k0 + Q[z + 9] * k1; y1 += Q[z + 1] * k0 + Q[z + 10] * k1; z1 += Q[z + 2] * k0 + Q[z + 11] * k1; }
      const z = z0 + i * 9, L_ = (c_) => Q[z + c_] + (Q[z + 9 + c_] - Q[z + c_]) * f, hx = L_(3), hy = L_(4), hz = L_(5), ex = L_(6), ey = L_(7), ez = L_(8), a_ = (oa + ec) * se, b_ = (ob + ed_) * se; x1 += (L_(0) + ex * a_ + hx * b_ - x1) * T_; y1 += (L_(1) + ey * a_ + hy * b_ - y1) * T_; z1 += (L_(2) + ez * a_ + hz * b_ - z1) * T_;
      const am = Math.min(1, u * 2.2), ha = sem.gonfle * creux * Math.sin(Math.PI * Math.min(1, u * 0.85 + 0.06)) + A2 * Math.sin(f2 * u * TAU + p2) * am + 0.0003 + (sem.leve || 0) * Math.min(1, u * 7) + (sem.tip || 0) * u * u, la = A1 * Math.sin(f1 * u * TAU + p1) * am; X[o] = x1 + hx * ha + ex * la; X[o + 1] = y1 + hy * ha + ey * la; X[o + 2] = z1 + hz * ha + ez * la; H[o] = hx; H[o + 1] = hy; H[o + 2] = hz; E[o] = ex; E[o + 1] = ey; E[o + 2] = ez;
    }
    let avant = false; const q0 = g[mj].o, npj = g[mj].np;
    for (let j = 0; j <= pas; j++) {
      const u = j / pas, o = 3 * j, a = 3 * Math.max(0, j - 1), b = 3 * Math.min(pas, j + 1); let tx = X[b] - X[a], ty = X[b + 1] - X[a + 1], tz = X[b + 2] - X[a + 2]; const lt = Math.hypot(tx, ty, tz) || 1; tx /= lt; ty /= lt; tz /= lt;
      const hw = sem.l * lot.pousse.gros * (1 - Math.pow(u, 4) * 0.90), gx = E[o] * ct + H[o] * sn, gy = E[o + 1] * ct + H[o + 1] * sn, gz = E[o + 2] * ct + H[o + 2] * sn, nx = H[o] * 0.8 + E[o] * oa * 40, ny = H[o + 1] * 0.8 + E[o + 1] * oa * 40, nz = H[o + 2] * 0.8 + E[o + 2] * oa * 40, ln = Math.hypot(nx, ny, nz) || 1, cc = cl * (0.62 + 0.38 * lissage(u / 0.35)) * (0.92 + 0.18 * u), gu = Math.min(npj - 1, Math.round(u * u1 * (npj - 1))), pt = q0 + gu, sous = cache && cache[pt] && cache[Math.min(q0 + npj - 1, pt + 1)]; guide[(v - lot.v0) >> 1] = lot.f.meches.v + pt;
      for (const z of [-1, 1]) { const d = 3 * v, f = 4 * v; pos[d] = X[o] + gx * hw * z; pos[d + 1] = X[o + 1] + gy * hw * z; pos[d + 2] = X[o + 2] + gz * hw * z; nor[d] = nx / ln; nor[d + 1] = ny / ln; nor[d + 2] = nz / ln; env[d] = tx; env[d + 1] = ty; env[d + 2] = tz; col[d] = c[0] * cc * chaud; col[d + 1] = c[1] * cc; col[d + 2] = (c[2] * cc) / chaud; mat[f] = m[0]; mat[f + 1] = creux; mat[f + 2] = BRIN; mat[f + 3] = hw * z; fil[2 * v] = id; fil[2 * v + 1] = Math.min(0.999, u); if (gi) for (let e = 0; e < 4; e++) { si[f + e] = gi[4 * pt + e]; sw[f + e] = gk[4 * pt + e]; } else { si[f] = G.os; sw[f] = 255; } v++; }
      if (j && !(sous && avant)) { idx[k++] = v - 4; idx[k++] = v - 3; idx[k++] = v - 2; idx[k++] = v - 3; idx[k++] = v - 1; idx[k++] = v - 2; } avant = sous;
    }
  }
  S.i0 = k;
}

// ================================================================ assembler le pirate
const HABILLE = /longs|dreads|boucles|tresses|queue/; // (les coiffures qui touchent les épaules)
const hache = (t) => { let h = 7; for (const c of String(t)) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h; };
const AGES = { jeune: 0, adulte: 0.42, vieux: 1.25 };
function assembler(P, niveau, { brins = 1 } = {}) {
  const hd = niveau === "hd", paq = paquets[niveau], T = paq.T, B = base, Rp = B.rep, lod = hd ? 0 : 1, F = formes(P, hd), graine = hache(P.cheveux + P.peau + P.nez + P.visage + P.manteauCouleur + P.chemise);
  // les écarts de morphologie, pour chaque point du support ; à part, ceux du seul visage (le chapeau et les cheveux ne les suivent pas)
  const Dc = new Float32Array(B.n * 3), Dv = new Float32Array(B.n * 3), J = B.joints.map((j) => j.slice()), yeux = B.yeux.map((y) => y.slice()), CORPS = new Set(["femme", "mince", "costaud", "ventru"]);
  for (const [n, k] of Object.entries(F)) {
    const e = B.ens[n], D = CORPS.has(n) ? Dc : Dv, q = e.k * k;
    for (let i = 0; i < e.ids.length; i++) { const o = e.ids[i] * 3; D[o] += e.d[3 * i] * q; D[o + 1] += e.d[3 * i + 1] * q; D[o + 2] += e.d[3 * i + 2] * q; }
    for (const [o, v] of Object.entries(e.joints)) for (let c = 0; c < 3; c++) J[o][c] += v[c] * k;
    for (let c = 0; c < 2; c++) for (let a = 0; a < 4; a++) yeux[c][a] += e.yeux[c][a] * k;
  }
  for (const c of [0, 1]) { const o = B.ix[c ? "oeil_r" : "oeil_l"]; if (o !== undefined) J[o] = yeux[c].slice(0, 3); }
  const liste = pieces(P, B, hd), coul = couleurs(P, graine), lots = [];
  let nv = 0, ni = 0;
  for (const p of liste) B.pieces[p.nom].forEach((f, k) => {
    const L = f.lod[lod], st = f.meches && (brins > 0 || p.nom === "cheveux-dreads") ? styleBrins(p.nom, niveau) : null, sem = hd && st && !st.corde ? (P.genre === "femme" && p.nom.startsWith("sourcils") ? { ...SEMIS[p.nom], n: SEMIS[p.nom].n * 0.80, l: SEMIS[p.nom].l * 0.90 } : SEMIS[p.nom]) : null; if (!hd && p.nom === "plume" && k) return;
    if (st && (/^(cils|sourcils)/.test(p.nom) || sem && p.nom.startsWith("barbe") && p.nom !== "barbe-tressee")) { /* seulement des poils, sans mèche dessous */ } else { lots.push({ p, f, L, k, v0: nv, sous: Boolean(st) && !st.corde }); nv += L.nv; ni += L.ni; }
    let g = null; if (sem) { g = terrain(f, B.pieces["peau-tete"][0].lod[0], sem.r).g; const n = Math.round(sem.n * brins), l = { nv: n * (sem.pas + 1) * 2, ni: n * sem.pas * 6 }; lots.push({ p, f, L: l, k, v0: nv, brins: true, pousse: { sem, n, pas: sem.pas, gros: brins < 1 ? 1 / Math.sqrt(brins) : 1 } }); nv += l.nv; ni += l.ni; }
    if (st) { const q = compter(f.meches, B, brins < 1 && !st.corde ? { ...st, n: st.n * brins } : st, g); if (q.nv) { lots.push({ p, f, L: { nv: q.nv, ni: q.ni }, k, v0: nv, brins: q, st }); nv += q.nv; ni += q.ni; } }
  });
  // la barbe de trois jours, et les cheveux ras : de petits poils semés sur la peau
  if (hd && brins > 0) { const tete = lots.find((l) => l.p.nom === "peau-tete"), poils = (canal, n, o) => { const q = Math.round(n * brins); lots.push({ p: { nom: "poils" }, f: { mat: "brin", teinte: "cheveux", accroche: "peau" }, L: { nv: q * 3, ni: q * 3 }, k: 0, v0: nv, brins: { n: q }, semis: { canal, tete, ...o } }); nv += q * 3; ni += q * 3; }; if (P.barbe === "3jours") poils(3, 9000, { long: 0.0030, l: 0.00020, seuil: 0.28, fonce: 0.34 }); if (P.coiffure === "rase" && P.chapeau === "sans" || P.coiffure === "crete") poils(2, 9000, { long: 0.0026, l: 0.00020, seuil: 0.55, fonce: 0.45 }); }
  const sq = new Squelette(B, J, { semelle: P.bottes === "pieds" ? 0 : 0.032 }), tenues = armesDe(sq, P);
  // les armes : dans la main, à la ceinture ou dans le dos ; le crochet au bout du bras
  for (const a of tenues.armes) B.pieces[`arme-${a.nom}`]?.forEach((f) => { const L = f.lod[lod]; lots.push({ p: { nom: `arme-${a.nom}` }, f, L, k: 1, v0: nv, dur: a }); nv += L.nv; ni += L.ni; });
  if (P.crochet) B.pieces.crochet?.forEach((f) => { const L = f.lod[lod]; lots.push({ p: { nom: "crochet" }, f, L, k: 1, v0: nv, dur: tenues.crochet }); nv += L.nv; ni += L.ni; });
  const S = { pos: new Float32Array(nv * 3), nor: new Float32Array(nv * 3), col: new Float32Array(nv * 3), env: new Float32Array(nv * 3), mat: new Float32Array(nv * 4), fil: new Float32Array(nv * 2), si: new Uint8Array(nv * 4), sw: new Uint8Array(nv * 4), idx: new Uint32Array(ni), i0: 0 }, { pos, nor, col, env, mat, fil, si, sw, idx } = S;
  const BRAS = new Set(B.os.map((o, i) => (/^(upperarm|lowerarm|hand|epaule|bras|coude|avbras)/.test(o) ? i : -1)).filter((i) => i >= 0)), crane = { n: 0, l: [] }, champs = {}; let cale = null; // le haut du crâne avant et après le visage choisi : le chapeau et les cheveux suivent d'un bloc
  const head = B.ix.head, chapeau = P.chapeau !== "sans" ? B.pieces[`chapeau-${P.chapeau}`]?.[0]?.coupe : null, cp = V(), HAUT_CRANE = Rp.Y(1.715), teinte = (t) => rgb(t[0] === "#" ? t : coul[t] || "#ff00ff");
  // un point ancré suit la morphologie, le visage, ou d'un bloc la forme du crâne
  const ancrer = (x, y, z, ai, ab, a, b, acc) => {
    const i1 = ai[a] * 3, i2 = ai[a + 1] * 3, i3 = ai[a + 2] * 3, w1 = ab[b] / 255, w2 = ab[b + 1] / 255, w3 = Math.max(0, 1 - w1 - w2);
    x += Dc[i1] * w1 + Dc[i2] * w2 + Dc[i3] * w3; y += Dc[i1 + 1] * w1 + Dc[i2 + 1] * w2 + Dc[i3 + 1] * w3; z += Dc[i1 + 2] * w1 + Dc[i2 + 2] * w2 + Dc[i3 + 2] * w3;
    if (acc === "tete" && cale) { x = cale.c[0] + (x - cale.c[0]) * cale.s[0] + cale.d[0]; y = cale.c[1] + (y - cale.c[1]) * cale.s[1] + cale.d[1]; z = cale.c[2] + (z - cale.c[2]) * cale.s[2] + cale.d[2]; }
    else if (acc === "visage" || acc === "peau" || acc === "corps") { x += Dv[i1] * w1 + Dv[i2] * w2 + Dv[i3] * w3; y += Dv[i1 + 1] * w1 + Dv[i2 + 1] * w2 + Dv[i3 + 1] * w3; z += Dv[i1 + 2] * w1 + Dv[i2 + 2] * w2 + Dv[i3 + 2] * w3; }
    return [x, y, z];
  };
  for (const lot of lots) {
    const { p, f, L, v0, dur } = lot, n = L.nv, acc = f.accroche;
    // ---------- des cheveux : leurs guides d'abord, puis ce qui y pousse
    if (lot.semis) { lot.i0 = S.i0; semer(S, lot, { ...lot.semis.tete.L, v0: lot.semis.tete.v0 }, T, lot.semis.canal, lot.semis, teinte("cheveux").map((v) => v * (lot.semis.fonce || 0.5)), graine + 5); lot.ni = S.i0 - lot.i0; continue; }
    if (lot.brins) {
      const M = f.meches, G = B.T, N = M.nv, gp = new Float32Array(N * 3), gh = new Float32Array(N * 3), gw = new Float32Array(N * 2), e = M.ech.map((x) => x / 65535);
      for (let i = 0; i < N; i++) { const a = (M.v + i) * 3, [x, y, z] = ancrer(M.lo[0] + G.gpos[a] * e[0], M.lo[1] + G.gpos[a + 1] * e[1], M.lo[2] + G.gpos[a + 2] * e[2], G.gai, G.gab, a, (M.v + i) * 2, acc); gp[3 * i] = x; gp[3 * i + 1] = y; gp[3 * i + 2] = z; for (let c = 0; c < 3; c++) gh[3 * i + c] = G.gnor[a + c] / 127; gw[2 * i] = (G.guv[(M.v + i) * 2] / 65535) * 0.08; gw[2 * i + 1] = (G.guv[(M.v + i) * 2 + 1] / 65535) * 0.08; }
      const g = { gp, gh, gw, os: head, gi: null, gk: null, cache: null }; if (M.poids !== undefined) { g.gi = G.gij.subarray(M.poids * 4, (M.poids + N) * 4); g.gk = G.giw.subarray(M.poids * 4, (M.poids + N) * 4); }
      if (p.coiffe) { const l = lots.filter((l) => l.v0 < v0); poserSurEpaules(gp, 0, N, l, false, Rp, S.pos); if (HABILLE.test(p.nom)) { const plus = lot.st?.corde ? 0.007 : 0; sortir(gp, 0, N, l, S.nor, Rp, 0.016 + plus, { source: S.pos, loin: 0.095 }); nuque(gp, 0, N, l, Rp, 0.012 + plus, S.pos); if (P.tissu && P.cape) g.cache = sousCape(gp, 0, N, Rp); } }
      if (p.coiffe && chapeau) { const l = {}; rentrer(gp, 0, N, chapeau, cale, l, Rp); const j = l.jete || l.jete3; if (j) for (let i = 0; i < N; i++) if (j[i]) { gw[2 * i] *= 0.35; gw[2 * i + 1] *= 0.3; } if (j && g.cache) for (let i = 0; i < N; i++) g.cache[i] |= j[i]; else g.cache = j || g.cache; }
      const c = p.nom.startsWith("cils") ? [0.012, 0.008, 0.008] : teinte(f.teinte).map((v) => Math.min(1, (p.nom.startsWith("sourcils") ? v * 0.72 : v * 1.02) + 0.003)); lot.i0 = S.i0; if (lot.pousse?.sem.arc) sourciller(S, lot, g, c, graine + v0, lots.find((l) => l.p.nom === "peau-tete").v0, P.genre === "femme"); else if (lot.pousse) planter(S, lot, g, c, graine + v0, lots.find((l) => l.p.nom === "peau-tete").v0); else if (lot.st.corde) corder(S, lot, g, lot.st.corde, c, graine + v0); else pousser(S, lot, g, lot.st, c, graine + v0); lot.ni = S.i0 - lot.i0; continue;
    }
    const m = p.nom === "peau-tete" && hd ? [MATIERES.peau[0], 0, VISAGE, 1] : MATIERES[f.mat] || MATIERES.mat, c = p.nom.startsWith("sourcils") ? teinte("peau").map((v, i) => v * 0.52 + teinte(f.teinte)[i] * 0.48) /* des sourcils pleins, vus de loin : la peau passe entre les poils */ : teinte(f.teinte).map((v) => (f.mat === "cheveux" ? Math.min(1, v * (lot.sous ? 0.42 : 1.2) + 0.002) : v)), ce = f.mat === "rayures" ? rgb(coul.rayure) : f.envers ? teinte(f.envers).map((v) => v * 0.85) : c.map((v) => v * 0.55), e = L.ech.map((x) => x / 65535), lo = L.lo, u = L.uv, oeil = f.mat === "oeil" ? (f.cote === "l" ? 0 : 1) : -1, osOeil = oeil >= 0 ? B.ix[oeil ? "oeil_r" : "oeil_l"] : -1;
    for (let i = 0; i < n; i++) {
      const s = (L.v + i) * 3, d = (v0 + i) * 3;
      let x = lo[0] + T.pos[s] * e[0], y = lo[1] + T.pos[s + 1] * e[1], z = lo[2] + T.pos[s + 2] * e[2], nx = T.nor[s] / 127, ny = T.nor[s + 1] / 127, nz = T.nor[s + 2] / 127;
      if (oeil >= 0) { const o = B.yeux[oeil], w = yeux[oeil], k = w[3] / o[3]; x = w[0] + (x - o[0]) * k; y = w[1] + (y - o[1]) * k; z = w[2] + (z - o[2]) * k; }
      else if (L.ancre !== undefined) {
        const x0 = x, y0 = y, z0 = z, a = (L.ancre + i) * 3, b = (L.ancre + i) * 2; [x, y, z] = ancrer(x, y, z, T.ai, T.ab, a, b, acc);
        if (p.nom === "peau-tete" && y0 > HAUT_CRANE) { const i1 = T.ai[a] * 3, i2 = T.ai[a + 1] * 3, i3 = T.ai[a + 2] * 3, w1 = T.ab[b] / 255, w2 = T.ab[b + 1] / 255, w3 = Math.max(0, 1 - w1 - w2), v = [0, 1, 2].map((k) => Dv[i1 + k] * w1 + Dv[i2 + k] * w2 + Dv[i3 + k] * w3); crane.n++; crane.l.push([x - v[0], y - v[1], z - v[2]], v, [x0, y0, z0]); }
      } else if (dur) { cp.set(x, y, z).applyMatrix4(dur.matrice); x = cp.x; y = cp.y; z = cp.z; cp.set(nx, ny, nz).applyMatrix3(dur.normales); nx = cp.x; ny = cp.y; nz = cp.z; }
      else if (acc.startsWith("os:")) { const o = B.ix[acc.slice(3)], j = J[o], r = B.joints[o]; x += j[0] - r[0]; y += j[1] - r[1] + (p.monter || 0); z += j[2] - r[2]; }
      if (lot.sous) { const q = !hd ? 0.0022 : /queue|chignon|tresses/.test(p.nom) ? 0.0085 : 0.0040; x -= nx * q; y -= ny * q; z -= nz * q; } // (la mèche pleine reste sous ses cheveux)
      pos[d] = x; pos[d + 1] = y; pos[d + 2] = z; nor[d] = nx; nor[d + 1] = ny; nor[d + 2] = nz;
      col[d] = c[0]; col[d + 1] = c[1]; col[d + 2] = c[2]; env[d] = ce[0]; env[d + 1] = ce[1]; env[d + 2] = ce[2];
      const q = (v0 + i) * 4; mat[q] = m[0]; mat[q + 1] = m[1]; mat[q + 2] = m[2]; mat[q + 3] = m[3];
      if (u) { const a = (u[0] + i) * 2; fil[(v0 + i) * 2] = u[1] + (T.uv[a] / 65535) * u[3]; fil[(v0 + i) * 2 + 1] = u[2] + (T.uv[a + 1] / 65535) * u[4]; }
      if (L.poids !== undefined) { const a = (L.poids + i) * 4; for (let k = 0; k < 4; k++) { si[q + k] = T.ij[a + k]; sw[q + k] = T.iw[a + k]; } }
      else { si[q] = dur ? dur.os : osOeil >= 0 ? osOeil : acc.startsWith("os:") ? B.ix[acc.slice(3)] : head; sw[q] = 255; }
    }
    // peindre la tête : les lèvres, les joues, le crâne rasé, la barbe de trois jours
    if (L.peint !== undefined) {
      const levre = rgb(melange(P.peau, "#a83a42", P.genre === "femme" ? 0.55 : 0.30)), joue = rgb(melange(P.peau, "#c8564a", 0.42)), poil = rgb(sombre(P.cheveux, 0.8)), nu = P.coiffure === "rase" || P.coiffure === "crete", kc = nu ? 0.40 : hd ? 0.86 : 0.62, kb = P.barbe === "3jours" ? 0.42 : ["aucune", "moustache", "bouc"].includes(P.barbe) ? (P.genre !== "femme" ? 0.07 : 0) : hd ? 0.62 : P.barbe === "collier" ? 0.45 : 0;
      for (let i = 0; i < n; i++) { const a = (L.peint + i) * 4, d = (v0 + i) * 3, kl = hd ? 0 : T.pe[a] / 255, kj = (T.pe[a + 1] / 255) * (hd ? 0.42 : 0.7), kk = (T.pe[a + 2] / 255) * kc, k3 = (T.pe[a + 3] / 255) * kb; for (let q = 0; q < 3; q++) { let v = col[d + q]; v += (joue[q] - v) * kj; v += (levre[q] - v) * kl; v += (poil[q] * 0.8 - v) * Math.max(kk, k3); col[d + q] = v; } }
    }
    if (p.nom === "peau-tete" && crane.n) {
      const m = (j) => [0, 1, 2].map((k) => { let q = 0; for (let i = j; i < crane.l.length; i += 3) q += crane.l[i][k]; return q / crane.n; }), c = m(0), d = m(1), r = m(2), u = [0, 0, 0], w = [0, 0, 0], ur = [0, 0, 0], wr = [0, 0, 0];
      for (let i = 0; i < crane.l.length; i += 3) for (let k = 0; k < 3; k++) { const q = crane.l[i][k] - c[k], f = q + crane.l[i + 1][k] - d[k], g = crane.l[i + 2][k] - r[k]; u[k] += q * q; w[k] += q * f; ur[k] += g * g; wr[k] += g * f; }
      const e = (x, y) => x.map((v, k) => (v > 1e-9 ? borne(y[k] / v, 0.85, 1.2) : 1)); cale = { c, d, s: e(u, w), r, f: c.map((v, k) => v + d[k]), sr: e(ur, wr) };
    }
    // la cape passe par-dessus le manteau
    const depart = p.large && acc === "corps" ? pos.slice(3 * v0, 3 * (v0 + n)) : null;
    if (p.large && acc === "corps") { const y1 = Rp.Y(1.49); for (let i = 0; i < n; i++) { const d = (v0 + i) * 3, x = pos[d], z = pos[d + 2] - 0.02, r = Math.hypot(x, z) || 1, k = p.large * borne((y1 - pos[d + 1]) / 0.09); pos[d] += (x / r) * k; pos[d + 2] += (z / r) * k; } }
    if (p.large && acc === "corps") { const avant = lots.filter((l) => l.v0 < v0 && l.p.nom !== p.nom && !(p.nom === "chapeau-capuche" && l.k === 1 && /^(manteau|haut)/.test(l.p.nom))); if (!champs[p.nom]) poserSurEpaules(pos, v0, n, avant, true, Rp); if (!champs[p.nom]) sortir(pos, v0, n, avant, nor, Rp, 0.012, p.nom === "cape" ? { bas: 1.24, tours: 3, loin: 0.085, filtre: /^(manteau|haut)/ } : { bas: 1.20, haut: 1.43, tours: 2, loin: 0.06, filtre: /^(manteau|haut|cape)/ }); champs[p.nom] = entrainer(pos, v0, n, depart, champs[p.nom]); if (p.nom === "cape") autour(pos, v0, n, lots.filter((l) => l.v0 < v0 && /^(manteau|haut|pantalon|ceinture)/.test(l.p.nom)), Rp, S.si, S.sw, BRAS); if (p.nom === "cape" || p.nom === "chapeau-capuche") epouser(pos, v0, n, lots.filter((l) => l.v0 < v0), Rp, S.si, S.sw, p.nom === "cape" ? 9 : Rp.Y(1.50));
      if (p.nom === "cape") { /* contre le cou, le col la cache ; sous une capuche, tout le haut */ const yc = Rp.Y(1.42), yk = Rp.Y(1.375), j = lot.jete = new Uint8Array(n); for (let i = 0; i < n; i++) { const d = (v0 + i) * 3, y = pos[d + 1], r = Math.hypot(pos[d], pos[d + 2] + 0.015); if (p.sousCapuche ? f.mat === "metal" || y > yk && r < 0.215 : y > yc && r < p.col) j[i] = 1; } } }
    // la chemise reste sous les épaules du gilet
    if (P.manteau === "gilet" && p.nom.startsWith("haut") && lot.k === 0) for (let i = 0; i < n; i++) { const d = (v0 + i) * 3, g = Rp.depuis([pos[d], pos[d + 1], pos[d + 2]]), k = 0.008 * borne((g[1] - 1.30) / 0.05) * borne((0.205 - Math.abs(g[0])) / 0.03) * Math.max(borne((Math.abs(g[0]) - 0.060) / 0.03), borne((0.03 - g[2]) / 0.03)); if (k > 0) for (let e = 0; e < 3; e++) pos[d + e] -= nor[d + e] * k; }
    // les bottes courtes passent dans le pantalon
    if (p.mince) { const f = J[B.ix[`foot_${p.mince}`]]; for (let i = 0; i < n; i++) { const d = (v0 + i) * 3, t = borne((pos[d + 1] - 0.045) / 0.065), k = 1 - 0.17 * t * t * (3 - 2 * t); pos[d] = f[0] + (pos[d] - f[0]) * k; pos[d + 2] = f[2] - 0.010 + (pos[d + 2] - f[2] + 0.010) * k; } }
    // les cheveux longs se posent sur les épaules (au lieu de passer à travers le manteau)
    if (p.coiffe) { const l = lots.filter((l) => l.v0 < v0); poserSurEpaules(pos, v0, n, l, false, Rp, pos); if (HABILLE.test(p.nom)) sortir(pos, v0, n, l, nor, Rp, lot.sous ? 0.005 : 0.011, { epais: lot.sous ? 0.002 : 0.007, loin: 0.095 }); if (HABILLE.test(p.nom)) { nuque(pos, v0, n, l, Rp, lot.sous ? 0.004 : 0.010); if (P.tissu && P.cape) lot.dedans = sousCape(pos, v0, n, Rp); } }
    // l'écharpe et la ceinture, plus serrées sous le manteau (sauf devant, où on les voit)
    if (p.serrer) for (let i = 0; i < n; i++) { const d = (v0 + i) * 3, x = pos[d], z = pos[d + 2] - 0.02, r = Math.hypot(x, z); const k = 0.012 * borne((Math.abs(x) - 0.078) / 0.05 + (z < 0 ? 1 : 0)); if (r < 0.4) { pos[d] -= (x / r) * k; pos[d + 2] -= (z / r) * k; } }
    // les cheveux rentrent sous le chapeau
    if (p.coiffe && chapeau) rentrer(pos, v0, n, chapeau, cale, lot, Rp);
    if (p.nom === "peau-tete" && chapeau) calotter(pos, v0, n, chapeau, cale, lot, Rp);
    const garder = p.garder || null; let i0 = S.i0;
    lot.i0 = i0;
    for (let i = 0; i < L.ni; i += 3) {
      const a = T.idx[L.i + i], b = T.idx[L.i + i + 1], q = T.idx[L.i + i + 2];
      if (garder) { const cx = (k) => { const s = (L.v + a) * 3 + k, r = (L.v + b) * 3 + k, w = (L.v + q) * 3 + k; return lo[k] + ((T.pos[s] + T.pos[r] + T.pos[w]) / 3) * e[k]; }, g = Rp.depuis([cx(0), cx(1), cx(2)]); if (!garder(g[0], g[1], g[2], lot.k)) continue; }
      if (p.cache && L.cache !== undefined && T.ca[L.cache + i / 3] & p.cache) continue; // caché sous le manteau
      if (lot.dedans && lot.dedans[a] && lot.dedans[b] && lot.dedans[q]) continue; // sous la cape
      if (lot.jete3 && (lot.jete3[a] && lot.jete3[b] && lot.jete3[q] || lot.jete3[a] + lot.jete3[b] + lot.jete3[q] > 3)) continue; // sous le chapeau
      if (lot.jete && (lot.jete[a] || lot.jete[b] || lot.jete[q])) continue;
      if (lot.tire && hd && dechire(lot.tire, a, b, q)) continue; // un bout de mèche étiré entre le dessous et le dehors du chapeau : les vrais cheveux suffisent
      idx[i0++] = v0 + a; idx[i0++] = v0 + b; idx[i0++] = v0 + q;
    }
    lot.ni = i0 - lot.i0; S.i0 = i0;
    // le visage a changé de forme : ses normales aussi
    if (acc === "peau" && Object.keys(F).length) renormaler(pos, nor, idx, lot.i0, i0, v0, n);
  }
  dessous(lots, pos, nor, idx, Rp);
  // ses mesures (la taille, le ventre, la poitrine) : pour poser le poing sur la hanche, croiser les bras, ranger l'arme
  const m = { taille: 0.15, ceinture: Rp.Y(0.98), ventre: 0.12, torse: 0.12, oeil: yeux[1].slice(0, 3) }, ya = Rp.Y(1.12), yb = Rp.Y(1.3), yc = Rp.Y(1.0); let hc = 0, nc = 0;
  for (const lot of lots) {
    if (lot.brins) continue;
    if (lot.p.nom === "ceinture" && lot.k !== 2) for (let i = 0; i < lot.L.nv; i++) { const d = (lot.v0 + i) * 3; if (Math.abs(pos[d + 2]) < 0.06) m.taille = Math.max(m.taille, Math.abs(pos[d])); if (Math.abs(pos[d]) < 0.11) m.ventre = Math.max(m.ventre, pos[d + 2]); if (lot.k === 0) { hc += pos[d + 1]; nc++; } }
    if (/^(haut|manteau|bandouliere)/.test(lot.p.nom)) for (let i = 0; i < lot.L.nv; i++) { const d = (lot.v0 + i) * 3, y = pos[d + 1], x = Math.abs(pos[d]); if (y > ya && y < yb && x < 0.14) m.torse = Math.max(m.torse, pos[d + 2]); if (/^manteau/.test(lot.p.nom) && Math.abs(y - yc) < 0.03 && Math.abs(pos[d + 2]) < 0.08 && x < 0.33) m.taille = Math.max(m.taille, x); }
  }
  if (nc) m.ceinture = hc / nc;
  // les cheveux à la fin : l'ombre se contente des mèches pleines
  const rang = new Uint32Array(S.i0); let i1 = 0, plein = 0; for (const l of [...lots.filter((q) => !q.brins), ...lots.filter((q) => q.brins)]) { const n = l.ni || 0; rang.set(idx.subarray(l.i0, l.i0 + n), i1); l.i0 = i1; i1 += n; if (!l.brins) plein = i1; }
  return { pos, nor, col, env, mat, fil, si, sw, idx: rang.slice(0, i1), plein, nv, sq, mv: creerMouvements(sq, P, m), lots, Dv, J, F, mesures: m, coul };
}
// Les cheveux longs passent par-dessus les vêtements : on relève la forme des épaules habillées (de dessus, de devant et de
// derrière, en cases de 2 cm) ; une mèche qui serait dedans ressort par le côté le plus proche.
function poserSurEpaules(pos, v0, n, lots, tissu, Rp, source = pos) {
  const y_ = Rp.Y, YB = y_(0.96), YH = y_(1.57), YE = y_(1.2), Y3 = y_(1.53), N = 32, C = 0.02, X0 = -0.32, Z0 = -0.32, Y0 = YB, H = new Float32Array(N * N), F = new Float32Array(N * N).fill(-9), D = new Float32Array(N * N).fill(9), m = (v) => (v < 0 ? 0 : v > N - 1.001 ? N - 1.001 : v);
  for (const lot of lots) {
    if (lot.brins || !(tissu ? /^(haut|manteau)/ : /^(haut|manteau|cape|bandouliere|chapeau-capuche)/).test(lot.p.nom)) continue;
    for (let i = 0; i < lot.L.nv; i++) {
      const d = (lot.v0 + i) * 3, x = source[d], y = source[d + 1], z = source[d + 2]; if (y < YB || y > YH || Math.abs(x) > 0.31) continue;
      const a = Math.round(m((x - X0) / C)), b = Math.round(m((z - Z0) / C)), c = Math.round(m((y - Y0) / C)); if (y > YE && y > H[a * N + b]) H[a * N + b] = y; if (z > F[a * N + c]) F[a * N + c] = z; if (z < D[a * N + c]) D[a * N + c] = z;
    }
  }
  const lisser = (G, vide, mieux) => { for (let t = 0; t < 3; t++) { const A = G.slice(); for (let a = 1; a < N - 1; a++) for (let b = 1; b < N - 1; b++) { let s = 0, k = 0; for (let p = -1; p < 2; p++) for (let q = -1; q < 2; q++) { const h = A[(a + p) * N + b + q]; if (h !== vide) { s += h; k++; } } if (k) { const g = A[a * N + b]; G[a * N + b] = g !== vide ? mieux(g, s / k) : s / k; } } } };
  lisser(H, 0, Math.max); lisser(F, -9, Math.max); lisser(D, 9, Math.min);
  const lit = (G, vide, u, w) => { const a = Math.floor(u), b = Math.floor(w), p = u - a, q = w - b; let s = 0, k = 0; for (const [i, j, f] of [[a, b, (1 - p) * (1 - q)], [a + 1, b, p * (1 - q)], [a, b + 1, (1 - p) * q], [a + 1, b + 1, p * q]]) { const h = G[i * N + j]; if (h !== vide) { s += h * f; k += f; } } return k > 0.2 ? s / k : null; };
  for (let i = 0; i < n; i++) {
    const d = (v0 + i) * 3; let x = pos[d]; const y = pos[d + 1], z = pos[d + 2]; if (y > YH - 0.01 || y < YB + 0.02) continue;
    if (y < Y3 && !tissu) { const q = Math.abs(x), e = q > 0.105 ? 0.105 + (q - 0.105) * 0.4 : q, k = borne((Y3 - y) / 0.06); x = Math.sign(x) * (q + (e - q) * k); pos[d] = x; } // les pointes retombent près du cou
    const u = m((x - X0) / C), h = lit(H, 0, u, m((z - Z0) / C)), w = m((y - Y0) / C), av = lit(F, -9, u, w), ar = lit(D, 9, u, w); if (av === null || ar === null) continue;
    const mg = tissu ? 0.012 : 0.012 + 0.024 * borne((Y3 - 0.03 - y) / 0.12); // (plus loin en bas : la tête tourne)
    const haut = h === null ? 9 : h + 0.012 - y, devant = av + mg - z, derriere = z - ar + mg; if (haut <= 0 || devant <= 0 || derriere <= 0) continue; // déjà dehors
    const mini = Math.min(haut * 1.5, z > -0.02 ? devant : 9, z < 0.04 ? derriere : 9); /* (ce qui est devant ressort devant) */ if (mini > (tissu ? 0.08 : 0.15)) continue;
    const bord = tissu ? borne((0.3 - Math.abs(x)) / 0.08) : 1; if (mini === devant) pos[d + 2] = z + devant * bord; else if (mini === derriere) pos[d + 2] = z - derriere * bord; else pos[d + 1] = y + haut * bord;
  }
}
// Les deux faces d'une étoffe, son galon et son agrafe s'écartent du corps ensemble : on lisse l'écart de l'étoffe de proche en
// proche, puis tout le reste de la pièce le suit (sinon les deux faces se touchent et se déchirent).
function entrainer(pos, v0, n, depart, champ) {
  const C = 0.045, NX = 26, NY = 48, NZ = 24, c_ = (v, m) => (v < 0 ? 0 : v >= m ? m - 1 : v | 0), cx = (x) => c_((x + 0.58) / C, NX), cy = (y) => c_(y / C, NY), cz = (z) => c_((z + 0.52) / C, NZ), neuf = !champ;
  if (neuf) { champ = { p: depart, d: new Float32Array(3 * n), t: new Int32Array(NX * NY * NZ).fill(-1), s: new Int32Array(n), n }; for (let i = 0; i < n; i++) { const o = 3 * i; for (let e = 0; e < 3; e++) champ.d[o + e] = pos[3 * v0 + o + e] - depart[o + e]; const k = (cx(depart[o]) * NY + cy(depart[o + 1])) * NZ + cz(depart[o + 2]); champ.s[i] = champ.t[k]; champ.t[k] = i; } }
  const lire = (P, o, r) => { const x = P[o], y = P[o + 1], z = P[o + 2], a = cx(x), b = cy(y), c = cz(z); let X = 0, Y = 0, Z = 0, W = 0; for (let p = Math.max(0, a - 1); p <= Math.min(NX - 1, a + 1); p++) for (let q = Math.max(0, b - 1); q <= Math.min(NY - 1, b + 1); q++) for (let e = Math.max(0, c - 1); e <= Math.min(NZ - 1, c + 1); e++) for (let i = champ.t[(p * NY + q) * NZ + e]; i >= 0; i = champ.s[i]) { const j = 3 * i, l = ((champ.p[j] - x) ** 2 + (champ.p[j + 1] - y) ** 2 + (champ.p[j + 2] - z) ** 2) / (C * C); if (l >= 1) continue; const w = (1 - l) ** 2; X += champ.d[j] * w; Y += champ.d[j + 1] * w; Z += champ.d[j + 2] * w; W += w; } r[0] = W ? X / W : 0; r[1] = W ? Y / W : 0; r[2] = W ? Z / W : 0; }, r = [0, 0, 0];
  if (neuf) for (let t = 0; t < 2; t++) { const D = new Float32Array(3 * n); for (let i = 0; i < n; i++) { lire(champ.p, 3 * i, r); D.set(r, 3 * i); } champ.d = D; }
  for (let i = 0; i < n; i++) { const o = 3 * i; if (neuf) { r[0] = champ.d[o]; r[1] = champ.d[o + 1]; r[2] = champ.d[o + 2]; } else lire(depart, o, r); for (let e = 0; e < 3; e++) pos[3 * v0 + o + e] = depart[o + e] + r[e]; }
  return champ;
}
// Une cape de vrai tissu se met par-dessus les cheveux longs : dehors, ils s'arrêtent à son col roulé et rentrent dedans ; ce qui est
// sous la cape n'est pas dessiné. Devant les épaules, les mèches et les tresses restent dehors.
const COL_CAPE = [[0, 0.116, 1.553], [0.942, 0.136, 1.546], [1.496, 0.158, 1.512], [1.83, 0.203, 1.478]]; // (l'angle depuis la nuque, le rayon, la hauteur)
function sousCape(pos, v0, n, Rp) {
  const cache = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    const d = (v0 + i) * 3, g = Rp.depuis([pos[d], pos[d + 1], pos[d + 2]]), y = g[1]; if (y > 1.72) continue; const a = Math.abs(Math.atan2(g[0], -g[2])); if (a > 1.80) continue;
    let c = 0; while (c < 2 && a > COL_CAPE[c + 1][0]) c++; const [a0, r0, y0] = COL_CAPE[c], [a1, r1, y1] = COL_CAPE[c + 1], f = Math.min(1, (a - a0) / (a1 - a0)), Y = y0 + (y1 - y0) * f, t = borne((1.80 - a) / 0.30), w = t * t * (3 - 2 * t), r = Math.hypot(g[0], g[2]) || 1e-4, m = r0 + (r1 - r0) * f - 0.016 + Math.max(0, y - Y - 0.010) * 1.1;
    if (r > m) { const k = 1 - w * (1 - m / r); pos[d] *= k; pos[d + 2] *= k; } if (y < Y - 0.022 && w > 0.5) cache[i] = 1;
  }
  return cache;
}
// Rien ne passe à travers l'étoffe : chaque point regarde le morceau d'habit le plus proche ; s'il est du mauvais côté, il ressort.
function sortir(pos, v0, n, lots, nor, Rp, marge, { source = pos, tours = 2, bas = 0.92, haut = 1.62, loin = 0.05, filtre = /^(manteau|haut|cape|bandouliere)/, pas = 0, epais = 0 } = {}) { // epais : une mèche pleine garde son épaisseur (le dessus sort plus que le dessous)
  const C = loin / 2 + 0.005, NX = Math.ceil(1.08 / C), NZ = Math.ceil(0.96 / C), X0 = -0.54, Z0 = -0.48, y0 = Rp.Y(bas), y1 = Rp.Y(haut), NY = Math.ceil((y1 - y0) / C) + 1, tete = new Int32Array(NX * NY * NZ).fill(-1), suite = [], pt = [], c_ = (v, m) => (v < 0 ? 0 : v >= m ? m - 1 : v | 0);
  for (const lot of lots) { if (lot.brins || !filtre.test(lot.p.nom)) continue; for (let i = 0; i < lot.L.nv; i++) { const d = (lot.v0 + i) * 3, y = source[d + 1]; if (y < y0 || y > y1) continue; const k = (c_((source[d] - X0) / C, NX) * NY + c_((y - y0) / C, NY)) * NZ + c_((source[d + 2] - Z0) / C, NZ); suite.push(tete[k]); pt.push(d); tete[k] = pt.length - 1; } }
  if (!pt.length) return;
  for (let t = 0; t < tours; t++) for (let i = 0; i < n; i++) {
    const d = (v0 + i) * 3, x = pos[d], y = pos[d + 1], z = pos[d + 2]; if (y < y0 || y > y1 + 0.01) continue; const a = c_((x - X0) / C, NX), b = c_((y - y0) / C, NY), c = c_((z - Z0) / C, NZ); let m = loin * loin, q = -1;
    for (let p = Math.max(0, a - 2); p <= Math.min(NX - 1, a + 2); p++) for (let r = Math.max(0, b - 2); r <= Math.min(NY - 1, b + 2); r++) for (let s = Math.max(0, c - 2); s <= Math.min(NZ - 1, c + 2); s++) for (let e = tete[(p * NY + r) * NZ + s]; e >= 0; e = suite[e]) { const o = pt[e], l = (source[o] - x) ** 2 + (source[o + 1] - y) ** 2 + (source[o + 2] - z) ** 2; if (l < m) { m = l; q = o; } }
    if (q < 0) continue; const s = (x - source[q]) * nor[q] + (y - source[q + 1]) * nor[q + 1] + (z - source[q + 2]) * nor[q + 2]; const mg = epais ? marge + epais * (nor[d] * nor[q] + nor[d + 1] * nor[q + 1] + nor[d + 2] * nor[q + 2]) : marge; if (s >= mg) continue; const k = (mg - s) * borne((loin - Math.sqrt(m)) / (loin * 0.4)); pos[d] = x + nor[q] * k; pos[d + 1] = y + nor[q + 1] * k; pos[d + 2] = z + nor[q + 2] * k;
  }
  if (pas) for (let i = 1; i < n - 1; i++) if (i % pas && (i + 1) % pas) { const d = (v0 + i) * 3; for (let e = 0; e < 3; e++) pos[d + e] = pos[d + e] * 0.5 + (pos[d - 3 + e] + pos[d + 3 + e]) * 0.25; }
}
// Dans la nuque, les cheveux passent par-dessus le col (qui a deux épaisseurs : son dos les repousse).
function nuque(pos, v0, n, lots, Rp, marge, source = pos) {
  const NA = 40, NY = 9, y0 = Rp.Y(1.475), y1 = Rp.Y(1.60), R = new Float32Array(NA * NY), za = 0.005, dir = (x, z) => (Math.atan2(x, -z) / Math.PI + 1) * 0.5 * (NA - 1);
  for (const lot of lots) { if (lot.brins || !/^(manteau|haut|cape|bandouliere)/.test(lot.p.nom)) continue; for (let i = 0; i < lot.L.nv; i++) { const d = (lot.v0 + i) * 3, y = source[d + 1]; if (y < y0 || y > y1) continue; const x = source[d], z = source[d + 2] - za, r = Math.hypot(x, z), k = Math.min(NY - 1, Math.floor(((y - y0) / (y1 - y0)) * NY)) * NA + Math.round(dir(x, z)); if (r < 0.20 && r > R[k]) R[k] = r; } }
  for (let t = 0; t < 2; t++) { const A = R.slice(); for (let b = 0; b < NY; b++) for (let a = 0; a < NA; a++) { let m = 0; for (let p = -1; p < 2; p++) for (let q = -1; q < 2; q++) m = Math.max(m, A[Math.max(0, Math.min(NY - 1, b + p)) * NA + Math.max(0, Math.min(NA - 1, a + q))] * (p > 0 || t ? 0.97 : 1)); R[b * NA + a] = Math.max(A[b * NA + a], m); } }
  for (let i = 0; i < n; i++) { const d = (v0 + i) * 3, y = pos[d + 1]; if (y < y0 - 0.004 || y > y1 + 0.03) continue; const x = pos[d], z = pos[d + 2] - za, r = Math.hypot(x, z) || 1, c = -z / r, w = borne((c + 0.05) / 0.35); if (!w) continue; const v = Math.max(0, Math.min(NY - 1.001, ((y - y0) / (y1 - y0)) * NY - 0.5)), b = Math.floor(v), f = v - b, u = dir(x, z), a = Math.min(NA - 2, Math.floor(u)), g = u - a, l = (p, q) => R[p * NA + q], m = (l(b, a) * (1 - g) + l(b, a + 1) * g) * (1 - f) + (l(b + 1, a) * (1 - g) + l(b + 1, a + 1) * g) * f, but = m + marge; if (m && r < but) { const k = 1 + ((but - r) / r) * w * borne((y1 + 0.03 - y) / 0.03); pos[d] = x * k; pos[d + 2] = z * k + za; } }
}
// La cape tombe autour du manteau, jamais dedans : pour chaque direction et chaque hauteur, on sait jusqu'où va l'habit de dessous.
function autour(pos, v0, n, lots, Rp, si, sw, BRAS) {
  const NA = 48, NY = 40, Y1 = Rp.Y(1.34), R = new Float32Array(NA * NY), cle = (x, z) => ((Math.atan2(x, z) / TAU + 1) % 1) * NA;
  for (const lot of lots) { if (lot.brins) continue; for (let i = 0; i < lot.L.nv; i++) { const d = (lot.v0 + i) * 3, y = pos[d + 1], q = (lot.v0 + i) * 4; if (y > Y1 || y < 0) continue; let b_ = 0; for (let k = 0; k < 4; k++) if (BRAS.has(si[q + k])) b_ += sw[q + k]; if (b_ > 50) continue; /* (pas les manches : les bras bougent) */ const z = pos[d + 2] - 0.01, r = Math.hypot(pos[d], z), a = Math.round(cle(pos[d], z)) % NA, b = Math.min(NY - 1, Math.floor((y / Y1) * NY)); if (r > R[b * NA + a]) R[b * NA + a] = r; } }
  for (let t = 0; t < 3; t++) { const A = R.slice(); for (let b = 0; b < NY; b++) for (let a = 0; a < NA; a++) { let m = 0, s = 0; for (let p = -1; p < 2; p++) for (let q = -1; q < 2; q++) { const v = A[Math.max(0, Math.min(NY - 1, b + p)) * NA + ((a + q + NA) % NA)]; m = Math.max(m, v); s += v / 9; } R[b * NA + a] = t ? Math.max(s, A[b * NA + a]) : m; } }
  for (let i = 0; i < n; i++) { const d = (v0 + i) * 3, y = pos[d + 1]; if (y > Y1) continue; const x = pos[d], z = pos[d + 2] - 0.01, r = Math.hypot(x, z) || 1, u = cle(x, z), a = Math.floor(u) % NA, f = u - Math.floor(u), w = Math.max(0, Math.min(NY - 1.001, (y / Y1) * NY - 0.5)), b = Math.floor(w), g = w - b, l = (p, q) => R[Math.min(NY - 1, p) * NA + (q % NA)], v = (l(b, a) * (1 - f) + l(b, a + 1) * f) * (1 - g) + (l(b + 1, a) * (1 - f) + l(b + 1, a + 1) * f) * g, m = v + 0.018 * borne((Y1 - y) / 0.12) + 0.014 * borne((Y1 * 0.7 - y) / 0.3); if (r < m) { pos[d] = (x / r) * m; pos[d + 2] = (z / r) * m + 0.01; } }
}
// Ce qui est vraiment caché aux épaules (sous la pèlerine d'une capuche, sous le haut d'une cape) n'est pas dessiné : rien ne peut
// plus passer au travers. On garde une bande sous les bords : de près, on ne voit pas de trou.
function dessous(lots, pos, nor, idx, Rp) {
  const y0 = Rp.Y(1.27), C = 0.05, X0 = -0.45, Z0 = -0.4, NX = 18, NZ = 16, NY = Math.ceil((Rp.Y(1.62) - y0) / C) + 1, c_ = (v, m) => (v < 0 ? 0 : v >= m ? m - 1 : v | 0), cle = (x, y, z) => (c_((x - X0) / C, NX) * NY + c_((y - y0) / C, NY)) * NZ + c_((z - Z0) / C, NZ);
  const ranger = (l) => { const t = new Int32Array(NX * NY * NZ).fill(-1), s = new Int32Array(l.length); l.forEach((o, i) => { const k = cle(pos[o], pos[o + 1], pos[o + 2]); s[i] = t[k]; t[k] = i; }); return { l, t, s }; };
  const proche = (g, x, y, z, r) => { const a = c_((x - X0) / C, NX), b = c_((y - y0) / C, NY), c = c_((z - Z0) / C, NZ); let m = r * r, q = -1; for (let p = Math.max(0, a - 1); p <= Math.min(NX - 1, a + 1); p++) for (let e = Math.max(0, b - 1); e <= Math.min(NY - 1, b + 1); e++) for (let f = Math.max(0, c - 1); f <= Math.min(NZ - 1, c + 1); f++) for (let i = g.t[(p * NY + e) * NZ + f]; i >= 0; i = g.s[i]) { const o = g.l[i], d = (pos[o] - x) ** 2 + (pos[o + 1] - y) ** 2 + (pos[o + 2] - z) ** 2; if (d < m) { m = d; q = o; } } return q; };
  for (const [nom, sous] of [["cape", /^(manteau|haut)/], ["chapeau-capuche", /^(manteau|haut|cape|bandouliere)/]]) {
    const L = lots.filter((l) => l.p.nom === nom && !l.brins); if (!L.length) continue; const bord = [], etoffe = [];
    for (const l of L) { const or = MATIERES[l.f.mat] === MATIERES.metal, vu = new Uint8Array(l.L.nv); for (let i = l.i0; i < l.i0 + l.ni; i++) vu[idx[i] - l.v0] = 1; for (let i = 0; i < l.L.nv; i++) { const o = (l.v0 + i) * 3; if (pos[o + 1] < y0 - 0.06) continue; if (or || !vu[i]) bord.push(o); else etoffe.push(o); } }
    const B = ranger(bord), E = ranger(etoffe.filter((o) => proche(B, pos[o], pos[o + 1], pos[o + 2], 0.030) < 0)); if (!E.l.length) continue;
    for (const l of lots) { if (l.brins || !l.ni || !sous.test(l.p.nom)) continue; const cache = new Uint8Array(l.L.nv); let n = 0;
      for (let i = 0; i < l.L.nv; i++) { const o = (l.v0 + i) * 3, x = pos[o], y = pos[o + 1], z = pos[o + 2]; if (y < y0) continue; const q = proche(E, x, y, z, 0.045); if (q < 0 || (x - pos[q]) * nor[q] + (y - pos[q + 1]) * nor[q + 1] + (z - pos[q + 2]) * nor[q + 2] > 0.018) continue; cache[i] = 1; n++; }
      if (!n) continue; let j = l.i0; for (let i = l.i0; i < l.i0 + l.ni; i += 3) { const a = idx[i], b = idx[i + 1], c = idx[i + 2]; if (cache[a - l.v0] && cache[b - l.v0] && cache[c - l.v0]) continue; idx[j++] = a; idx[j++] = b; idx[j++] = c; } l.ni = j - l.i0; }
  }
}
// En haut, la cape bouge comme l'habit qu'elle recouvre : quand le bras se lève, l'épaule du manteau ne passe plus au travers
function epouser(pos, v0, n, lots, Rp, si, sw, plafond = 9) {
  const y0 = Rp.Y(1.14), y1 = Rp.Y(1.26), C = 0.045, X0 = -0.5, Z0 = -0.4, NX = 24, NZ = 20, NY = Math.ceil((Rp.Y(1.62) - y0) / C) + 1, tete = new Int32Array(NX * NY * NZ).fill(-1), suite = [], pt = [], c_ = (v, m) => (v < 0 ? 0 : v >= m ? m - 1 : v | 0);
  for (const lot of lots) { if (lot.brins || !/^(manteau|haut|cape)/.test(lot.p.nom)) continue; for (let i = 0; i < lot.L.nv; i++) { const d = (lot.v0 + i) * 3, y = pos[d + 1]; if (y < y0 - 0.05) continue; const k = (c_((pos[d] - X0) / C, NX) * NY + c_((y - y0) / C, NY)) * NZ + c_((pos[d + 2] - Z0) / C, NZ); suite.push(tete[k]); pt.push(lot.v0 + i); tete[k] = pt.length - 1; } }
  if (!pt.length) return; const P = [0, 0, 0, 0, 0, 0, 0, 0], W = [0, 0, 0, 0, 0, 0, 0, 0];
  for (let i = 0; i < n; i++) {
    const d = (v0 + i) * 3, x = pos[d], y = pos[d + 1], z = pos[d + 2]; if (y < y0 || y > plafond) continue; const a = c_((x - X0) / C, NX), b = c_((y - y0) / C, NY), c = c_((z - Z0) / C, NZ); let m = 0.0081, q = -1;
    for (let p = Math.max(0, a - 2); p <= Math.min(NX - 1, a + 2); p++) for (let r = Math.max(0, b - 2); r <= Math.min(NY - 1, b + 2); r++) for (let s = Math.max(0, c - 2); s <= Math.min(NZ - 1, c + 2); s++) for (let e = tete[(p * NY + r) * NZ + s]; e >= 0; e = suite[e]) { const o = pt[e] * 3, l = (pos[o] - x) ** 2 + (pos[o + 1] - y) ** 2 + (pos[o + 2] - z) ** 2; if (l < m) { m = l; q = pt[e]; } }
    if (q < 0) continue; const t = borne((0.088 - Math.sqrt(m)) / 0.040) * borne((y - y0) / (y1 - y0)); if (t <= 0) continue; const v = (v0 + i) * 4; let k = 0;
    for (let e = 0; e < 4; e++) { P[k] = si[v + e]; W[k++] = sw[v + e] * (1 - t); } for (let e = 0; e < 4; e++) { const o = si[q * 4 + e], w = sw[q * 4 + e] * t; let f = 0; while (f < k && P[f] !== o) f++; if (f < k) W[f] += w; else { P[k] = o; W[k++] = w; } }
    let S_ = 0; for (let e = 0; e < 4; e++) { let g = e; for (let f = e + 1; f < k; f++) if (W[f] > W[g]) g = f; [P[e], P[g]] = [P[g], P[e]]; [W[e], W[g]] = [W[g], W[e]]; S_ += W[e]; } let r = 255; for (let e = 3; e > 0; e--) { const w = Math.round(W[e] / S_ * 255); si[v + e] = P[e]; sw[v + e] = w; r -= w; } si[v] = P[0]; sw[v] = r;
  }
}
// le crâne sous un chapeau : personne ne le voit, et il pourrait dépasser par le haut
function calotter(pos, v0, n, c, cale, lot, Rp) {
  if (c[0] === "capuche") return; const o = cale ? c[0].map((v, k) => cale.f[k] + (v - cale.r[k]) * cale.sr[k]) : c[0], [, up, seuil] = c, m = lot.jete3 = new Uint8Array(n);
  for (let i = 0; i < n; i++) { const d = (v0 + i) * 3; if ((pos[d] - o[0]) * up[0] + (pos[d + 1] - o[1]) * up[1] + (pos[d + 2] - o[2]) * up[2] > seuil + 0.030 * Rp.tete) m[i] = 1; }
}
const dechire = (T, a, b, q) => { for (const [i, j] of [[a, b], [b, q], [q, a]]) if (Math.hypot(T[3 * i] - T[3 * j], T[3 * i + 1] - T[3 * j + 1], T[3 * i + 2] - T[3 * j + 2]) > 0.014) return true; return false; };
function rentrer(pos, v0, n, c, cale, lot, Rp) {
  const kt = Rp.tete;
  const place = (o) => (cale ? o.map((v, k) => cale.f[k] + (v - cale.r[k]) * cale.sr[k]) : o), large = cale ? (cale.sr[0] + cale.sr[2]) / 2 : 1;
  if (c[0] === "capuche") { const [x0, y0, z0] = place(c[1]); lot.jete = new Uint8Array(n); for (let i = 0; i < n; i++) { const d = (v0 + i) * 3, x = pos[d] - x0, y = pos[d + 1] - y0, r = Math.hypot(x, y); if (pos[d + 2] < z0 - 0.01 * kt || y < -0.13 * kt) lot.jete[i] = 1; else if (r > 0.205 * kt) { pos[d] = x0 + (x * 0.205 * kt) / r; pos[d + 1] = y0 + (y * 0.205 * kt) / r; } } return; }
  const o = place(c[0]), [, up, seuil] = c, lim = c[3] * large; lot.jete3 = new Uint8Array(n); const T = lot.tire = new Float32Array(3 * n); // (tire : de combien chaque point a été rentré)
  for (let i = 0; i < n; i++) {
    const d = (v0 + i) * 3, x = pos[d] - o[0], y = pos[d + 1] - o[1], z = pos[d + 2] - o[2]; let h = x * up[0] + y * up[1] + z * up[2]; if (h < seuil) continue; if (h > seuil + 0.02 * kt) lot.jete3[i] = h > seuil + 0.045 * kt ? 2 : 1;
    const rx = x - h * up[0], ry = y - h * up[1], rz = z - h * up[2], r = Math.hypot(rx, ry, rz), m = lim * (1 - 0.45 * borne((h - 0.02 * kt) / (0.12 * kt))), k = r > m ? m / r : 1; h = Math.min(h, 0.075 * kt);
    const a = pos[d], b = pos[d + 1], e = pos[d + 2], j = 3 * i; pos[d] = o[0] + h * up[0] + rx * k; pos[d + 1] = o[1] + h * up[1] + ry * k; pos[d + 2] = o[2] + h * up[2] + rz * k; T[j] = pos[d] - a; T[j + 1] = pos[d + 1] - b; T[j + 2] = pos[d + 2] - e;
  }
}
function renormaler(P, N, I, a, b, v0, n) {
  const s = new Float32Array(n * 3);
  for (let i = a; i < b; i += 3) {
    const p = I[i] * 3, q = I[i + 1] * 3, r = I[i + 2] * 3, ux = P[q] - P[p], uy = P[q + 1] - P[p + 1], uz = P[q + 2] - P[p + 2], vx = P[r] - P[p], vy = P[r + 1] - P[p + 1], vz = P[r + 2] - P[p + 2], x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx;
    for (const k of [p, q, r]) { const d = k - v0 * 3; s[d] += x; s[d + 1] += y; s[d + 2] += z; }
  }
  for (let i = 0; i < n; i++) { const d = i * 3, l = Math.hypot(s[d], s[d + 1], s[d + 2]); if (l > 1e-12) { const e = v0 * 3 + d; N[e] = s[d] / l; N[e + 1] = s[d + 1] / l; N[e + 2] = s[d + 2] / l; } }
}

// ================================================================ la figurine
export const HAUTEUR = 1.94;
const TAILLES = { petit: 0.9, moyen: 1, grand: 1.09 };
// Une pointe refermée sur elle-même (un bout de semelle) n'a pas de direction : la carte graphique en ferait un point « fou », que la lueur
// de la bataille étale en carré noir. On lui donne celle de ses voisins.
function redresser({ nor, idx, nv }) {
  const nul = new Uint8Array(nv); let n = 0;
  for (let i = 0, j = 0; i < nv; i++, j += 3) if (!(nor[j] * nor[j] + nor[j + 1] * nor[j + 1] + nor[j + 2] * nor[j + 2] > 0.01)) { nul[i] = 1; nor[j] = nor[j + 1] = nor[j + 2] = 0; n++; }
  if (!n) return;
  for (let t = 0; t < idx.length; t += 3) for (let a = 0; a < 3; a++) { const i = idx[t + a]; if (nul[i]) for (let b = 1; b < 3; b++) { const v = idx[t + (a + b) % 3]; if (!nul[v]) for (let k = 0; k < 3; k++) nor[3 * i + k] += nor[3 * v + k]; } }
  for (let i = 0; i < nv; i++) if (nul[i]) { const j = 3 * i, l = Math.hypot(nor[j], nor[j + 1], nor[j + 2]); if (l > 1e-4) { nor[j] /= l; nor[j + 1] /= l; nor[j + 2] /= l; } else nor[j + 1] = 1; }
}
export function creerFigurine(choix = {}, { qualite = "haute", creature = null, ombrePlusTard = false, lueur = 0, tissu = false, details = null, brins = 1 } = {}) {
  const P = { ...DEFAUT, ...(choix || {}), tissu }; /* tissu : la cape est faite à part (js/ile/tissu.js) */ P.bijoux = Array.isArray(P.bijoux) ? P.bijoux : []; P.marques = Array.isArray(P.marques) ? P.marques : [];
  const niveau = qualite === "haute" && paquets.hd ? "hd" : paquets.ile ? "ile" : "hd";
  if (!base || !paquets[niveau]) throw new Error("les pièces des pirates ne sont pas chargées (chargerPirates)");
  const A = assembler(P, niveau, { brins }); redresser(A); const geo = new THREE.BufferGeometry(), att = (nom, t, k, norme = false) => { const a = new THREE.BufferAttribute(t, k, norme); geo.setAttribute(nom, a); return a; };
  att("position", A.pos, 3); att("normal", A.nor, 3); const aCol = att("color", A.col, 3), aEnv = att("envers", A.env, 3); att("mat", A.mat, 4); att("fil", A.fil, 2); att("skinIndex", A.si, 4); att("skinWeight", A.sw, 4, true);
  geo.setIndex(new THREE.BufferAttribute(A.nv > 65535 ? A.idx : new Uint16Array(A.idx), 1));
  const zones = A.lots.filter((l) => !l.brins).map((l) => [l.v0, l.L.nv, l.i0, l.ni]);
  const cuire = () => { ombrer(A.pos, A.nor, A.idx, A.nv, [aCol.array, aEnv.array], niveau === "hd" ? { zones } : { zones, nDisques: 1500, force: 1.15 }); for (const { p, L, v0, f } of A.lots) if (p.nom === "dents" || p.nom === "dentor") { const c = rgb(f.teinte === "or" ? "#e6b650" : f.teinte[0] === "#" ? f.teinte : "#f6eee0"); for (let i = v0; i < v0 + L.nv; i++) for (let k = 0; k < 3; k++) aCol.array[3 * i + k] = aEnv.array[3 * i + k] = c[k] * 0.72; } aCol.needsUpdate = aEnv.needsUpdate = true; }; // (les dents restent claires, même au fond de la bouche)
  if (!ombrePlusTard) cuire();
  const femme = P.genre === "femme", teint = { age: AGES[P.age] ?? 0.42, taches: 0, fard: femme ? 1 : 0, levres: rgb(melange(P.peau, femme ? "#a8303c" : "#9c4a46", femme ? 0.62 : 0.44)), peau: rgb(P.peau) };
  const m = matiere({ details: details ?? niveau === "hd", visage: niveau === "hd", lueur, teint }), maille = new THREE.SkinnedMesh(geo, m), g = new THREE.Group(), interieur = new THREE.Group();
  maille.onBeforeShadow = () => geo.setDrawRange(0, A.plein); maille.onAfterShadow = () => geo.setDrawRange(0, Infinity); maille.name = "pirate"; maille.castShadow = maille.receiveShadow = true; maille.bindMode = THREE.DetachedBindMode; maille.skeleton = A.sq.pourThree(); maille.bindMatrix.identity(); maille.bindMatrixInverse.identity(); maille.boundingSphere = new THREE.Sphere(V(0, 1.05, 0), 1.5); maille.boundingBox = new THREE.Box3(V(-1, -0.1, -1), V(1, 2.3, 1));
  const k = TAILLES[P.taille] || 1; interieur.scale.setScalar(k); interieur.add(maille); g.add(interieur); g.name = "figurine";
  // le compagnon : à côté de lui
  let animerCompagnon = null; const aLiberer = [];
  if (P.compagnon && creature) {
    try {
      const c = creature(P.compagnon), q = 0.36 / (c.rayon || 1.8), pivot = new THREE.Group(); c.racine.scale.setScalar(q); pivot.add(c.racine);
      const y0 = c.vole ? 1.2 : -(c.bas ?? -1) * q; pivot.position.set(0.78, y0, 0.12); pivot.rotation.y = -0.4; g.add(pivot); aLiberer.push(c.racine);
      animerCompagnon = (t) => { c.animer?.(t); if (c.vole) pivot.position.y = y0 + 0.05 * Math.sin(t * 2.1); };
    } catch { /* pas de compagnon si la créature ne se fabrique pas */ }
  }
  const mine = niveau === "hd" ? visageVivant(A, geo, P) : null;
  A.mv.animer(0, 0); A.sq.calculer();
  let avant = null, ou = null, suivi = false;
  // ce qu'il a parcouru dans le monde depuis la dernière image : ses pieds y restent plantés
  const parcouru = () => { g.updateWorldMatrix(true, false); const e = g.matrixWorld.elements, c = Math.atan2(e[8], e[10]), s = (Math.hypot(e[8], e[9], e[10]) || 1) * k; if (ou) { const dx = (e[12] - ou[0]) / s, dz = (e[14] - ou[1]) / s, co = Math.cos(ou[2]), si = Math.sin(ou[2]), dc = c - ou[2]; A.mv.deplace(dx * co - dz * si, dx * si + dz * co, Math.atan2(Math.sin(dc), Math.cos(dc))); } else ou = [0, 0, 0]; ou[0] = e[12]; ou[1] = e[14]; ou[2] = c; };
  Object.assign(g.userData, {
    haut: ({ hautdeforme: 2.12, noel: 2.10, sans: 1.95 }[P.chapeau] || 2.03) * k, triangles: A.idx.length / 3, sommets: A.nv, yeux: A.mesures.oeil[1],
    animer(t) { const dt = avant === null ? 0 : borne(t - avant, 0, 0.1); avant = t; if (suivi) parcouru(); A.mv.animer(t, dt); A.sq.calculer(); mine?.(t, dt, A.mv.occupe); animerCompagnon?.(t); },
    jouer: (nom, o) => A.mv.jouer(nom, o), allure: (v) => A.mv.allure(v), regarder: (x, y, d) => A.mv.regarder(x, y, d), /* suivre(true) : il se déplace vraiment dans la scène (ses pieds se plantent dans le monde) ; sinon, il court sur place */ suivre(oui = true) { suivi = oui; ou = null; return g; }, mouvements: A.mv, squelette: A.sq,
    liberer() { geo.dispose(); m.dispose(); A.sq.liberer(); for (const r of aLiberer) r.traverse((o) => { o.geometry?.dispose(); (Array.isArray(o.material) ? o.material : [o.material]).forEach((q) => { q?.map?.dispose(); q?.dispose?.(); }); }); },
  });
  if (ombrePlusTard) g.userData.ombrer = () => { cuire(); g.userData.ombrer = null; };
  return g;
}
// Le visage vit (qualité haute) : il cligne des yeux, il serre les dents quand il frappe, il rit quand il fait la fête. Quelques
// milliers de points (la peau, les dents, les cils, les sourcils, la barbe), déplacés seulement quand son expression change.
function visageVivant(A, geo, P) {
  const ecart = (nom) => { const e = base.ens[nom], D = new Float32Array(base.n * 3); if (e) for (let i = 0; i < e.ids.length; i++) { const o = e.ids[i] * 3; for (let c = 0; c < 3; c++) D[o + c] = e.d[3 * i + c] * e.k; } return D; };
  const moins = (nom) => { const D = ecart(nom); if (P.expression !== "sourire") { const E = ecart(P.expression); for (let i = 0; i < D.length; i++) D[i] -= E[i]; } return D; }; // (une autre expression à la place de la sienne)
  const formes_ = [ecart("paupieres"), moins("feroce"), moins("rieur")], T = paquets.hd.T, G = base.T, M = formes_.length, V0 = [], Q = [], D = [];
  const noter = (q, ai, ab, a, b) => { const w1 = ab[b] / 255, w2 = ab[b + 1] / 255, w3 = Math.max(0, 1 - w1 - w2), i1 = ai[a] * 3, i2 = ai[a + 1] * 3, i3 = ai[a + 2] * 3, d = []; let s = 0; for (const F of formes_) for (let c = 0; c < 3; c++) { const v = F[i1 + c] * w1 + F[i2 + c] * w2 + F[i3 + c] * w3; d.push(v); s += Math.abs(v); } if (s > 3e-4) { Q.push(q); V0.push(A.pos[q], A.pos[q + 1], A.pos[q + 2]); D.push(...d); } };
  for (const lot of A.lots) {
    const n = lot.p.nom; if (!/^(peau-tete|dents|dentor|langue|cils|sourcils|barbe|cicatrice)/.test(n)) continue;
    if (!lot.brins) { for (let i = 0; i < lot.L.nv; i++) noter((lot.v0 + i) * 3, T.ai, T.ab, (lot.L.ancre + i) * 3, (lot.L.ancre + i) * 2); continue; }
    for (let i = 0; i < lot.L.nv; i++) { const g = lot.guide[i >> 1]; noter((lot.v0 + i) * 3, G.gai, G.gab, g * 3, g * 2); }
  }
  if (!Q.length) return null;
  const p = geo.attributes.position, mini = Math.min(...[Q[0]]), k = new Float64Array(M), kv = new Float64Array(M), q = Uint32Array.from(Q), v0 = Float32Array.from(V0), d = Float32Array.from(D); let bas = mini, haut = mini; for (const x of q) { if (x < bas) bas = x; if (x > haut) haut = x; } let prochain = 1.2 + Math.random() * 2, double = 0;
  return (t, dt, geste) => {
    const dc = t - prochain; let cil = 0; if (dc > 0.24) { prochain = double-- > 0 ? t + 0.10 : t + 1.4 + Math.random() * 3.6; if (double < 0) double = Math.random() < 0.18 ? 1 : 0; } else if (dc > 0) cil = dc < 0.07 ? dc / 0.07 : dc < 0.11 ? 1 : 1 - (dc - 0.11) / 0.13;
    kv[1] = geste === "frappe" || geste === "touche" || geste === "lance2" || geste === "invoque" ? 1 : 0; kv[2] = geste === "fete" || geste === "bravo" ? 1 : 0; let bouge = Math.abs(cil - k[0]) > 1e-3; k[0] = cil; for (let i = 1; i < M; i++) { const e = kv[i] - k[i]; if (Math.abs(e) > 2e-3) { k[i] += e * (1 - Math.exp(-(kv[i] ? 16 : 6) * Math.max(dt, 0.001))); bouge = true; } else if (k[i] !== kv[i]) { k[i] = kv[i]; bouge = true; } }
    if (!bouge) return; const a = p.array, [k0, k1, k2] = k;
    for (let i = 0, j = 0, o = 0; i < q.length; i++, j += 3, o += 9) { const x = q[i]; a[x] = v0[j] + d[o] * k0 + d[o + 3] * k1 + d[o + 6] * k2; a[x + 1] = v0[j + 1] + d[o + 1] * k0 + d[o + 4] * k1 + d[o + 7] * k2; a[x + 2] = v0[j + 2] + d[o + 2] * k0 + d[o + 5] * k1 + d[o + 8] * k2; }
    p.clearUpdateRanges?.(); p.addUpdateRange?.(bas, haut - bas + 3); p.needsUpdate = true;
  };
}
