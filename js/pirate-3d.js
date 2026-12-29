// « TON PIRATE EN 3D », version 2 : de vrais personnages. Tout a été modelé dans Blender (outils/blender/pirates/) : un corps
// et un visage humains (la base libre de MakeHuman, CC0) mis aux proportions d'un héros de jeu, des vêtements taillés puis
// drapés sur lui, des cheveux et des barbes sculptés mèche par mèche. Ici, on assemble les pièces choisies en UN seul objet
// (un seul dessin par pirate), avec un vrai squelette : il respire, marche, frappe, tombe. Tout est inventé.
//   await chargerPirates("hd" | "ile")            → les pièces (une fois pour toutes)
//   creerFigurine(choix, { qualite: "haute" | "ile" | "loin", creature }) → un THREE.Group debout sur y = 0, haut d'environ 2, qui
//     regarde vers +z ; .userData.liberer() rend la mémoire ; .userData.animer(t) le fait vivre ; .userData.jouer(nom, options)
//     lance un mouvement ; .userData.ombrer() cuit l'ombre douce des creux ; .userData.haut : sa hauteur
//   choix : ce que decoder() de pirate-code.js renvoie (ou un objet partiel : le reste prend les valeurs par défaut)
import * as THREE from "./three-r170.module.min.js";
import { DEFAUT } from "./pirate-code.js";
import { Squelette, armesDe, creerMouvements } from "./pirate-anim.js";

const DOSSIER = "/modeles/pirates/", VERSION_PAQUETS = 1; // (à monter quand les fichiers changent : ils vont ensemble)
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
  const r = await fetch(`${DOSSIER}${nom}.binz?v=${VERSION_PAQUETS}`);
  if (!r.ok) throw new Error(`${nom} : ${r.status}`);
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
  return { pieces: j.pieces, os: j.os, parents: j.parents, joints: j.joints, yeux: j.yeux, ens, n: n + 1, ix: Object.fromEntries(j.os.map((o, i) => [o, i])) };
}

// ================================================================ les matières : une seule pour tout le pirate
// chaque sommet dit la sienne : [rugosité, métal, relief (le numéro de sa trame), force du relief]
const TRAMES = ["laine", "lin", "cuir", "tricot", "feutre", "bois", "galon", "corde", "cheveux", "peau", "lisse", "rayures"];
const N_ = Object.fromEntries(TRAMES.map((n, i) => [n, i]));
const EMAIL = 12, OEIL = 13, TATOUAGE = 14;
const MATIERES = {
  peau: [0.5, 0, N_.peau, 0.35], laine: [0.88, 0, N_.laine, 0.7], lin: [0.84, 0, N_.lin, 0.34], rayures: [0.84, 0, N_.rayures, 0.34], soie: [0.5, 0, N_.lin, 0.2], cuir: [0.46, 0, N_.cuir, 0.42],
  cheveux: [0.52, 0, N_.cheveux, 0.85], bois: [0.55, 0, N_.bois, 1.2], metal: [0.27, 1, N_.lisse, 0.25], galon: [0.42, 0.75, N_.galon, 1], tricot: [0.92, 0, N_.tricot, 1], fourrure: [0.95, 0, N_.feutre, 0.8],
  feutre: [0.86, 0, N_.feutre, 0.7], plume: [0.8, 0, N_.cheveux, 0.6], corde: [0.85, 0, N_.corde, 1], mat: [0.7, 0, N_.lisse, 0], email: [0.24, 0, EMAIL, 0], verre: [0.05, 0.1, N_.lisse, 0], oeil: [0.05, 0, OEIL, 0], tatouage: [0.55, 0, TATOUAGE, 0],
};
// les trames (relief et nuance), dessinées par calcul une fois pour toutes : une image grise par matière
let texTrames = null;
function trames() {
  if (texTrames) return texTrames;
  const T = 256, n = TRAMES.length, D = new Uint8Array(T * T * n);
  const alea = (() => { const t = new Float32Array(65536); let g = 7; for (let i = 0; i < 65536; i++) { g = (g * 16807) % 2147483647; t[i] = g / 2147483647; } return (x, y, s) => t[(((x * 73) ^ (y * 9151) ^ (s * 2797)) & 65535) >>> 0]; })();
  const bruit = (u, v, f, s) => { const x = u * f, y = v * f, i = Math.floor(x), j = Math.floor(y), a = x - i, b = y - j, A = a * a * (3 - 2 * a), B = b * b * (3 - 2 * b), m = (k) => ((k % f) + f) % f, g = (p, q) => alea(m(p), m(q), s); return (g(i, j) * (1 - A) + g(i + 1, j) * A) * (1 - B) + (g(i, j + 1) * (1 - A) + g(i + 1, j + 1) * A) * B; };
  const fbm = (u, v, f, s, o = 4) => { let r = 0, k = 0.5, t = 0; for (let i = 0; i < o; i++) { r += k * bruit(u, v, f, s + i); t += k; k *= 0.5; f *= 2; } return r / t; };
  const S = Math.sin, tri = (x) => Math.abs(((x % 1) + 1) % 1 - 0.5) * 2;
  const F = [
    (u, v) => { const a = 32, d = tri(u * a + v * a), e = tri(u * a * 2 - v * a * 0); return 0.42 + 0.36 * d * (0.7 + 0.3 * e) + 0.3 * (fbm(u, v, 48, 3, 3) - 0.5); }, // laine : un sergé
    (u, v) => { const a = 40, x = u * a, y = v * a, c = (Math.floor(x) + Math.floor(y)) & 1, h = c ? S((x % 1) * Math.PI) * (0.75 + 0.25 * S((y % 1) * Math.PI)) : S((y % 1) * Math.PI) * (0.75 + 0.25 * S((x % 1) * Math.PI)); return 0.25 + 0.55 * h + 0.22 * (fbm(u, v, 32, 11, 3) - 0.5); }, // lin : une toile
    (u, v) => { const f = 26, x = u * f, y = v * f, i = Math.floor(x), j = Math.floor(y); let a = 9, b = 9; for (let p = -1; p < 2; p++) for (let q = -1; q < 2; q++) { const m = (k) => ((k % f) + f) % f, X = i + p + alea(m(i + p), m(j + q), 21), Y = j + q + alea(m(i + p), m(j + q), 22), d = Math.hypot(x - X, y - Y); if (d < a) { b = a; a = d; } else if (d < b) b = d; } return 0.22 + 0.62 * Math.min(1, (b - a) * 2.6) ** 0.6 + 0.3 * (fbm(u, v, 8, 25, 4) - 0.5); }, // cuir : le grain
    (u, v) => { const x = u * 12, y = v * 24, i = Math.floor(x), a = x - i, s = a < 0.5 ? a * 2 : (1 - a) * 2, z = y - (a < 0.5 ? a : 1 - a) * 1.7; return 0.12 + 0.8 * Math.sqrt(s) * (0.45 + 0.55 * Math.abs(S(z * Math.PI))); }, // tricot : des mailles en V
    (u, v) => 0.5 + 0.55 * (fbm(u, v, 40, 31, 3) - 0.5) + 0.45 * (fbm(u, v, 6, 35, 3) - 0.5), // feutre
    (u, v) => { const g = fbm(u, v * 0.25 + 0.001, 24, 41, 4), r = S((u * 14 + 1.6 * fbm(u, v * 0.5, 4, 45, 3)) * TAU); return 0.45 + 0.24 * r * 0.6 + 0.6 * (g - 0.5) - 0.25 * (bruit(u, v * 0.12, 64, 47) > 0.86 ? 1 : 0); }, // bois : le fil
    (u, v) => { const x = u * 16, a = tri(x + tri(v * 1.5) * 1.2), b = tri(x - tri(v * 1.5) * 1.2); return 0.12 + 0.84 * Math.max(a, b) * (0.55 + 0.45 * S(v * Math.PI)); }, // galon : une tresse
    (u, v) => 0.15 + 0.75 * Math.sqrt(tri(u * 8 + v * 2)) + 0.2 * (fbm(u, v, 64, 61, 2) - 0.5), // corde
    (u, v) => { let r = 0, t = 0; for (const [f, k, s] of [[16, 0.5, 71], [40, 0.32, 72], [96, 0.18, 73]]) { r += k * bruit(u, v * 0.06 + 0.13 * s, f, s); t += k; } return 0.12 + 0.86 * r / t; }, // cheveux : des stries dans la longueur
    (u, v) => 0.5 + 0.42 * (fbm(u, v, 52, 81, 2) - 0.5) + 0.3 * (fbm(u, v, 14, 85, 3) - 0.5), // peau
    (u, v) => 0.5 + 0.4 * (fbm(u, v, 10, 91, 4) - 0.5), // métal : à peine marqué
    null,
  ];
  F[11] = F[1];
  for (let k = 0; k < n; k++) for (let y = 0; y < T; y++) for (let x = 0; x < T; x++) D[k * T * T + y * T + x] = Math.round(255 * borne(F[k](x / T, y / T)));
  texTrames = new THREE.DataArrayTexture(D, T, T, n);
  Object.assign(texTrames, { format: THREE.RedFormat, type: THREE.UnsignedByteType, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: true, anisotropy: 4, unpackAlignment: 1 });
  texTrames.needsUpdate = true;
  return texTrames;
}
// le nombre de motifs par mètre (le pirate mesure 1,9), et ceux qui suivent leur dépliage au lieu d'être projetés
const ECHELLES = [6.5, 11, 8, 5.5, 6, 3, 3.2, 9, 1, 11, 5, 11];
function matiere({ details, lueur = 0, transparent = false }) {
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, metalness: 1, vertexColors: true, side: THREE.DoubleSide, transparent });
  m.onBeforeCompile = (sh) => {
    if (details) { sh.uniforms.tTrames = { value: trames() }; sh.uniforms.uEch = { value: ECHELLES }; }
    sh.vertexShader = sh.vertexShader.replace("#include <common>", `#include <common>
      attribute vec3 envers; attribute vec4 mat; attribute vec2 fil; varying vec3 vEnvers; varying vec4 vMat; varying vec2 vFil; varying vec3 vRep; varying vec3 vRepN;`)
      .replace("#include <beginnormal_vertex>", "#include <beginnormal_vertex>\n vEnvers = envers; vMat = mat; vFil = fil; vRep = position; vRepN = normal;");
    sh.fragmentShader = sh.fragmentShader.replace("#include <common>", `#include <common>
      varying vec3 vEnvers; varying vec4 vMat; varying vec2 vFil; varying vec3 vRep; varying vec3 vRepN; float gRel = 0.5; float gCouche = 0.0;
      #ifdef TRAMES
        uniform mediump sampler2DArray tTrames; uniform float uEch[12];
        float lireTrame(float c) { int i = int(c + 0.5); float e = uEch[i];
          if (i == 8) return texture(tTrames, vec3(vFil, c)).r;                      // cheveux : le long de la mèche
          if (i == 6) return texture(tTrames, vec3(vFil.x * e, vFil.y, c)).r;         // galon
          if (i == 7) return texture(tTrames, vec3(vFil.x * e, vFil.y, c)).r;         // corde
          if (i == 5) return texture(tTrames, vec3(vFil * vec2(1.0, e), c)).r;        // bois
          if (i == 3) return texture(tTrames, vec3(vFil.x * 5.0, vFil.y * e, c)).r;   // tricot
          vec3 w = pow(abs(normalize(vRepN)), vec3(5.0)); w /= w.x + w.y + w.z; vec3 q = vRep * e;
          return texture(tTrames, vec3(q.zy, c)).r * w.x + texture(tTrames, vec3(q.xz, c)).r * w.y + texture(tTrames, vec3(q.xy, c)).r * w.z; }
      #endif`)
      .replace("#include <color_fragment>", `
        gCouche = floor(vMat.z + 0.5); vec3 cSommet = gl_FrontFacing || gCouche == 11.0 ? vColor : vEnvers; diffuseColor.rgb *= cSommet;
        #ifdef TRAMES
          if (gCouche < 12.0) { gRel = lireTrame(gCouche); diffuseColor.rgb *= 1.0 + (gRel - 0.5) * vMat.w * (gCouche == 8.0 ? 1.1 : gCouche == 5.0 ? 0.9 : gCouche == 9.0 ? 0.16 : 0.62); }
        #endif
        if (gCouche == 11.0) { float r = smoothstep(0.46, 0.54, abs(fract(vFil.x * 21.0) - 0.5) * 2.0); diffuseColor.rgb = mix(diffuseColor.rgb, vEnvers * diffuseColor.rgb / max(vColor, vec3(0.02)), r); }
        if (gCouche == ${OEIL}.0) { float a = vFil.x * 3.14159; vec3 ir = vColor; float f = smoothstep(0.30, 0.64, a);
          vec3 c = mix(ir * 0.55, ir * 1.7, f); c = mix(c, ir * 0.18, smoothstep(0.60, 0.72, a)); c = mix(vec3(0.004), c, smoothstep(0.275, 0.31, a)); diffuseColor.rgb = mix(c, vec3(0.80, 0.77, 0.74) * (1.0 - 0.30 * smoothstep(0.8, 1.5, a)), smoothstep(0.70, 0.78, a)); }
        if (gCouche == ${TATOUAGE}.0) { vec2 p = vec2(vFil.y * 2.0 - 1.0, vFil.x * 2.0 - 1.0); p.x *= 0.92; float d = 9.0; // une ancre et son cordage
          d = min(d, abs(length(p - vec2(0.0, -0.70)) - 0.13) - 0.045); d = min(d, max(abs(p.x) - 0.05, max(p.y - 0.62, -p.y - 0.58))); d = min(d, max(abs(p.y + 0.36) - 0.05, abs(p.x) - 0.27));
          float l = length(p - vec2(0.0, 0.12)); d = min(d, max(abs(l - 0.50) - 0.055, 0.24 - p.y)); vec2 q = vec2(abs(p.x), p.y); d = min(d, max(max(0.30 - q.x, q.x - 0.62), abs(q.y - 0.26 + (q.x - 0.46) * -0.9) - 0.075 * (0.64 - q.x) * 4.0));
          float s = sin(p.y * 9.0) * 0.17; d = min(d, max(abs(p.x - s) - 0.035, abs(p.y) - 0.72)); if (d > 0.012) discard; }`)
      .replace("#include <roughnessmap_fragment>", "float roughnessFactor = clamp(vMat.x + (0.5 - gRel) * vMat.w * 0.28, 0.04, 1.0);")
      .replace("#include <metalnessmap_fragment>", details ? "float metalnessFactor = vMat.y;" : "float metalnessFactor = vMat.y * 0.45;")
      .replace("#include <normal_fragment_maps>", `
        #ifdef TRAMES
          if (gCouche < 12.0) { vec2 dh = vec2(dFdx(gRel), dFdy(gRel)) * vMat.w * (gCouche == 9.0 ? 0.0016 : gCouche == 8.0 ? 0.0030 : 0.0042); vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition), n0 = normal, r1 = cross(sy, n0), r2 = cross(n0, sx); float det = dot(sx, r1) * faceDirection; vec3 g = sign(det) * (dh.x * r1 + dh.y * r2); normal = normalize(abs(det) * n0 - g); }
        #endif`)
      // la peau : un peu de lumière passe dessous ; le tissu : un duvet clair sur les bords ; et la lueur demandée par le jeu
      .replace("#include <emissivemap_fragment>", `#include <emissivemap_fragment>
        { float bd = pow(1.0 - clamp(dot(normalize(normal), normalize(vViewPosition)), 0.0, 1.0), 3.0);
          if (gCouche == 9.0) totalEmissiveRadiance += diffuseColor.rgb * vec3(0.17, 0.10, 0.085); else if (gCouche < 5.0 && gCouche != 2.0) totalEmissiveRadiance += diffuseColor.rgb * bd * 0.22; else if (gCouche == ${OEIL}.0) totalEmissiveRadiance += diffuseColor.rgb * 0.16; else if (gCouche == ${EMAIL}.0) totalEmissiveRadiance += diffuseColor.rgb * 0.30;
          totalEmissiveRadiance += diffuseColor.rgb * ${lueur.toFixed(3)}; }`);
  };
  if (details) m.defines = { ...(m.defines || {}), TRAMES: 1 };
  m.customProgramCacheKey = () => `pirate2-${details ? 1 : 0}-${lueur.toFixed(3)}-${transparent ? 1 : 0}`;
  return m;
}

// ================================================================ les couleurs
const DOUBLURES = { "#24345e": "#7a1f2b", "#2f5d4a": "#c9a45a", "#1e1b2b": "#8a2433", "#5b2d8f": "#d9a441", "#7a2a2a": "#1f2d4f", "#e8833a": "#24345e", "#efe6d6": "#7a1f2b", "#6d1b3a": "#c9a45a", "#3a2418": "#b8622c", "#18a39a": "#4b2470" };
const IRIS = ["#4f8a4a", "#3f78b8", "#7a4b22", "#5b7f8c", "#8a6a2a", "#4a6f52", "#6a4a8a"];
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
  const cache = { gilet: 1, court: 2, long: 4 }[manteau] || 0;
  ajoute(`haut-${P.haut}${coudes ? "-r" : ""}`, { cache, garder: (x, y, z, k) => (k === 0 ? y > 1.005 && !(couvert && Math.abs(x) > 0.2) : k === 1 && P.haut === "chemise" ? !couvert && (!cache || z > 0.075) : !cache || z > 0) });
  ajoute(`pantalon-${P.pantalon}${botte === "hautes" ? "-h" : ""}`, { garder: bois ? (x, y) => x > 0 || y > 0.44 : null });
  ajoute("ceinture", { cache, serrer: Boolean(cache) }); if (manteau !== "aucun") ajoute(`manteau-${manteau}`);
  if (P.cape && !P.tissu) ajoute("cape", { large: couvert ? 0.03 : manteau === "gilet" ? 0.012 : 0 }); if (P.bandouliere) ajoute(`bandouliere-${manteau === "aucun" ? 0 : manteau}`);
  if (P.bijoux.includes("collier")) ajoute("collier"); if (P.bijoux.includes("boucle")) ajoute("boucle"); if (P.bijoux.includes("bagues")) { ajoute("bagues-r"); if (!P.crochet) ajoute("bagues-l"); }
  if (P.marques.includes("cicatrice")) ajoute("cicatrice"); if (P.marques.includes("cacheoeil")) ajoute("cacheoeil"); if (P.marques.includes("tatouage") && coudes) ajoute("tatouage");
  if (P.coiffure !== "rase") ajoute(`cheveux-${P.coiffure}`, { coiffe: true });
  if (!["aucune", "3jours"].includes(P.barbe)) ajoute(`barbe-${P.barbe}`);
  if (P.chapeau !== "sans") { ajoute(`chapeau-${P.chapeau}`, P.chapeau === "capuche" ? { large: couvert ? 0.03 : manteau === "gilet" ? 0.016 : 0.01 } : {}); if (P.plume && ["tricorne", "largebord"].includes(P.chapeau)) ajoute(`plume-${P.chapeau}`); }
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
  met("paupieres", femme ? -0.12 : -0.13); // le regard bien ouvert
  if (P.age === "vieux") met("vieux", femme ? 0.7 : 0.95); else if (P.age === "jeune") met("jeune", 0.9);
  return f;
}

// ================================================================ l'ombre des creux (cuite une fois dans les couleurs)
// Chaque sommet regarde les petits disques de surface autour de lui ; plus il y en a devant lui et près, plus il est dans un
// creux : sous le chapeau, le cou, les aisselles, l'intérieur du manteau.
function ombrer(P, N, I, n, cols, { R = 0.17, force = 1.25, nDisques = 4200, mini = 0.36 } = {}) {
  let aire = 0; const a3 = I.length;
  for (let i = 0; i < a3; i += 3) { const a = I[i] * 3, b = I[i + 1] * 3, c = I[i + 2] * 3, ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2]; aire += 0.5 * Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx); }
  // des disques répartis selon la surface (pas selon le nombre de sommets : les mains en ont beaucoup trop)
  const tmp = [], pasA = aire / nDisques; let reste = pasA * 0.5;
  for (let i = 0; i < a3; i += 3) {
    const a = I[i] * 3, b = I[i + 1] * 3, c = I[i + 2] * 3, ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2], nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, l = Math.hypot(nx, ny, nz); reste += l * 0.5;
    while (reste > pasA) { reste -= pasA; const r = ((i * 0.618034 + reste * 977) % 1 + 1) % 1, s = ((i * 0.7548777) % 1), q = Math.sqrt(r), A = 1 - q, Bq = q * (1 - s), Cq = q * s; tmp.push(P[a] * A + P[b] * Bq + P[c] * Cq, P[a + 1] * A + P[b + 1] * Bq + P[c + 1] * Cq, P[a + 2] * A + P[b + 2] * Bq + P[c + 2] * Cq, nx / l, ny / l, nz / l); }
  }
  const nd = tmp.length / 6; if (!nd) return;
  let x0 = 1e9, y0 = 1e9, z0 = 1e9, x1 = -1e9, y1 = -1e9, z1 = -1e9;
  for (let i = 0; i < n * 3; i += 3) { if (P[i] < x0) x0 = P[i]; if (P[i] > x1) x1 = P[i]; if (P[i + 1] < y0) y0 = P[i + 1]; if (P[i + 1] > y1) y1 = P[i + 1]; if (P[i + 2] < z0) z0 = P[i + 2]; if (P[i + 2] > z1) z1 = P[i + 2]; }
  const c = R * 0.5, NX = Math.floor((x1 - x0) / c) + 1, NY = Math.floor((y1 - y0) / c) + 1, NZ = Math.floor((z1 - z0) / c) + 1, m = (v, k) => (v < 0 ? 0 : v >= k ? k - 1 : v), cle = (x, y, z) => (m(Math.floor((x - x0) / c), NX) * NY + m(Math.floor((y - y0) / c), NY)) * NZ + m(Math.floor((z - z0) / c), NZ);
  const debut = new Int32Array(NX * NY * NZ + 1), cases = new Int32Array(nd);
  for (let k = 0; k < nd; k++) { cases[k] = cle(tmp[6 * k], tmp[6 * k + 1], tmp[6 * k + 2]); debut[cases[k] + 1]++; }
  for (let k = 0; k < debut.length - 1; k++) debut[k + 1] += debut[k];
  const D = new Float32Array(nd * 6), rang = debut.slice(); for (let k = 0; k < nd; k++) { const j = rang[cases[k]]++; for (let e = 0; e < 6; e++) D[6 * j + e] = tmp[6 * k + e]; }
  const R2 = R * R, a = aire / nd;
  for (let i = 0; i < n; i++) {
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

// ================================================================ assembler le pirate
const hache = (t) => { let h = 7; for (const c of String(t)) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h; };
function assembler(P, niveau) {
  const hd = niveau === "hd", paq = paquets[niveau], T = paq.T, B = base, lod = hd ? 0 : 1, F = formes(P, hd), graine = hache(P.cheveux + P.peau + P.nez + P.visage + P.manteauCouleur + P.chemise);
  // les écarts de morphologie, pour chaque point du support ; à part, ceux du seul visage (le chapeau et les cheveux ne les suivent pas)
  const Dc = new Float32Array(B.n * 3), Dv = new Float32Array(B.n * 3), J = B.joints.map((j) => j.slice()), yeux = B.yeux.map((y) => y.slice()), CORPS = new Set(["femme", "mince", "costaud", "ventru"]);
  for (const [n, k] of Object.entries(F)) {
    const e = B.ens[n], D = CORPS.has(n) ? Dc : Dv, q = e.k * k;
    for (let i = 0; i < e.ids.length; i++) { const o = e.ids[i] * 3; D[o] += e.d[3 * i] * q; D[o + 1] += e.d[3 * i + 1] * q; D[o + 2] += e.d[3 * i + 2] * q; }
    for (const [o, v] of Object.entries(e.joints)) for (let c = 0; c < 3; c++) J[o][c] += v[c] * k;
    for (let c = 0; c < 2; c++) for (let a = 0; a < 4; a++) yeux[c][a] += e.yeux[c][a] * k;
  }
  const liste = pieces(P, B, hd), coul = couleurs(P, graine), lots = [];
  let nv = 0, ni = 0;
  for (const p of liste) B.pieces[p.nom].forEach((f, k) => { const L = f.lod[lod]; if (!hd && p.nom === "plume" && k) return; lots.push({ p, f, L, k, v0: nv }); nv += L.nv; ni += L.ni; });
  const sq = new Squelette(B, J, { semelle: P.bottes === "pieds" ? 0 : 0.04 }), tenues = armesDe(sq, P);
  // les armes : dans la main, à la ceinture ou dans le dos ; le crochet au bout du bras
  for (const a of tenues.armes) B.pieces[`arme-${a.nom}`]?.forEach((f) => { const L = f.lod[lod]; lots.push({ p: { nom: `arme-${a.nom}` }, f, L, k: 1, v0: nv, dur: a }); nv += L.nv; ni += L.ni; });
  if (P.crochet) B.pieces.crochet?.forEach((f) => { const L = f.lod[lod]; lots.push({ p: { nom: "crochet" }, f, L, k: 1, v0: nv, dur: tenues.crochet }); nv += L.nv; ni += L.ni; });
  const pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), col = new Float32Array(nv * 3), env = new Float32Array(nv * 3), mat = new Float32Array(nv * 4), fil = new Float32Array(nv * 2), si = new Uint8Array(nv * 4), sw = new Uint8Array(nv * 4), idx = new Uint32Array(ni);
  let i0 = 0;
  const crane = { n: 0, l: [] }; let cale = null; // le haut du crâne avant et après le visage choisi : le chapeau et les cheveux suivent d'un bloc
  const head = B.ix.head, chapeau = P.chapeau !== "sans" ? B.pieces[`chapeau-${P.chapeau}`]?.[0]?.coupe : null, cp = V();
  for (const lot of lots) {
    const { p, f, L, v0, dur } = lot, n = L.nv, acc = f.accroche, m = MATIERES[f.mat] || MATIERES.mat, teinte = (t) => rgb(t[0] === "#" ? t : coul[t] || "#ff00ff");
    const c = teinte(f.teinte).map((v) => (f.mat === "cheveux" ? Math.min(1, v * 1.3 + 0.004) : v)), ce = f.mat === "rayures" ? rgb(coul.rayure) : f.envers ? teinte(f.envers).map((v) => v * 0.85) : c.map((v) => v * 0.55), e = L.ech.map((x) => x / 65535), lo = L.lo, u = L.uv, visage = acc === "visage" || acc === "peau" || acc === "corps", oeil = f.mat === "oeil" ? (f.cote === "l" ? 0 : 1) : -1;
    for (let i = 0; i < n; i++) {
      const s = (L.v + i) * 3, d = (v0 + i) * 3;
      let x = lo[0] + T.pos[s] * e[0], y = lo[1] + T.pos[s + 1] * e[1], z = lo[2] + T.pos[s + 2] * e[2], nx = T.nor[s] / 127, ny = T.nor[s + 1] / 127, nz = T.nor[s + 2] / 127;
      if (oeil >= 0) { const o = B.yeux[oeil], w = yeux[oeil], k = w[3] / o[3]; x = w[0] + (x - o[0]) * k; y = w[1] + (y - o[1]) * k; z = w[2] + (z - o[2]) * k; }
      else if (L.ancre !== undefined) {
        const x0 = x, y0 = y, z0 = z, a = (L.ancre + i) * 3, b = (L.ancre + i) * 2, i1 = T.ai[a] * 3, i2 = T.ai[a + 1] * 3, i3 = T.ai[a + 2] * 3, w1 = T.ab[b] / 255, w2 = T.ab[b + 1] / 255, w3 = Math.max(0, 1 - w1 - w2);
        x += Dc[i1] * w1 + Dc[i2] * w2 + Dc[i3] * w3; y += Dc[i1 + 1] * w1 + Dc[i2 + 1] * w2 + Dc[i3 + 1] * w3; z += Dc[i1 + 2] * w1 + Dc[i2 + 2] * w2 + Dc[i3 + 2] * w3;
        if (p.nom === "peau-tete" && y0 > 1.715) { crane.n++; const o = [x, y, z], v = [0, 1, 2].map((k) => Dv[i1 + k] * w1 + Dv[i2 + k] * w2 + Dv[i3 + k] * w3); crane.l.push(o, v, [x0, y0, z0]); }
        if (acc === "tete" && cale) { x = cale.c[0] + (x - cale.c[0]) * cale.s[0] + cale.d[0]; y = cale.c[1] + (y - cale.c[1]) * cale.s[1] + cale.d[1]; z = cale.c[2] + (z - cale.c[2]) * cale.s[2] + cale.d[2]; }
        if (visage) { x += Dv[i1] * w1 + Dv[i2] * w2 + Dv[i3] * w3; y += Dv[i1 + 1] * w1 + Dv[i2 + 1] * w2 + Dv[i3 + 1] * w3; z += Dv[i1 + 2] * w1 + Dv[i2 + 2] * w2 + Dv[i3 + 2] * w3; }
      } else if (dur) { cp.set(x, y, z).applyMatrix4(dur.matrice); x = cp.x; y = cp.y; z = cp.z; cp.set(nx, ny, nz).applyMatrix3(dur.normales); nx = cp.x; ny = cp.y; nz = cp.z; }
      else if (acc.startsWith("os:")) { const o = B.ix[acc.slice(3)], j = J[o], r = B.joints[o]; x += j[0] - r[0]; y += j[1] - r[1] + (p.monter || 0); z += j[2] - r[2]; }
      pos[d] = x; pos[d + 1] = y; pos[d + 2] = z; nor[d] = nx; nor[d + 1] = ny; nor[d + 2] = nz;
      col[d] = c[0]; col[d + 1] = c[1]; col[d + 2] = c[2]; env[d] = ce[0]; env[d + 1] = ce[1]; env[d + 2] = ce[2];
      const q = (v0 + i) * 4; mat[q] = m[0]; mat[q + 1] = m[1]; mat[q + 2] = m[2]; mat[q + 3] = m[3];
      if (u) { const a = (u[0] + i) * 2; fil[(v0 + i) * 2] = u[1] + (T.uv[a] / 65535) * u[3]; fil[(v0 + i) * 2 + 1] = u[2] + (T.uv[a + 1] / 65535) * u[4]; }
      if (L.poids !== undefined) { const a = (L.poids + i) * 4; for (let k = 0; k < 4; k++) { si[q + k] = T.ij[a + k]; sw[q + k] = T.iw[a + k]; } }
      else { si[q] = dur ? dur.os : acc.startsWith("os:") ? B.ix[acc.slice(3)] : head; sw[q] = 255; }
    }
    // peindre la tête : les lèvres, les joues, le crâne rasé, la barbe de trois jours
    if (L.peint !== undefined) {
      const levre = rgb(melange(P.peau, "#a83a42", P.genre === "femme" ? 0.55 : 0.34)), joue = rgb(melange(P.peau, "#c8564a", 0.42)), poil = rgb(P.cheveux), kc = P.coiffure === "rase" || P.coiffure === "crete" ? 0.62 : 0.4, kb = P.barbe === "3jours" ? 0.52 : 0;
      for (let i = 0; i < n; i++) { const a = (L.peint + i) * 4, d = (v0 + i) * 3, kl = T.pe[a] / 255, kj = (T.pe[a + 1] / 255) * 0.75, kk = (T.pe[a + 2] / 255) * kc, k3 = (T.pe[a + 3] / 255) * kb; for (let q = 0; q < 3; q++) { let v = col[d + q]; v += (joue[q] - v) * kj; v += (levre[q] - v) * kl; v += (poil[q] * 0.8 - v) * Math.max(kk, k3); col[d + q] = v; } }
    }
    if (p.nom === "peau-tete" && crane.n) {
      const m = (j) => [0, 1, 2].map((k) => { let q = 0; for (let i = j; i < crane.l.length; i += 3) q += crane.l[i][k]; return q / crane.n; }), c = m(0), d = m(1), r = m(2), u = [0, 0, 0], w = [0, 0, 0], ur = [0, 0, 0], wr = [0, 0, 0];
      for (let i = 0; i < crane.l.length; i += 3) for (let k = 0; k < 3; k++) { const q = crane.l[i][k] - c[k], f = q + crane.l[i + 1][k] - d[k], g = crane.l[i + 2][k] - r[k]; u[k] += q * q; w[k] += q * f; ur[k] += g * g; wr[k] += g * f; }
      const e = (x, y) => x.map((v, k) => (v > 1e-9 ? borne(y[k] / v, 0.85, 1.2) : 1)); cale = { c, d, s: e(u, w), r, f: c.map((v, k) => v + d[k]), sr: e(ur, wr) };
    }
    // la cape passe par-dessus le manteau
    if (p.large && acc === "corps") for (let i = 0; i < n; i++) { const d = (v0 + i) * 3, x = pos[d], z = pos[d + 2] - 0.02, r = Math.hypot(x, z) || 1, k = p.large * borne((1.49 - pos[d + 1]) / 0.08); pos[d] += (x / r) * k; pos[d + 2] += (z / r) * k; }
    if (p.large && acc === "corps") poserSurEpaules(pos, v0, n, lots, true);
    // les bottes courtes passent dans le pantalon
    if (p.mince) { const f = J[B.ix[`foot_${p.mince}`]]; for (let i = 0; i < n; i++) { const d = (v0 + i) * 3, t = borne((pos[d + 1] - 0.05) / 0.07), k = 1 - 0.17 * t * t * (3 - 2 * t); pos[d] = f[0] + (pos[d] - f[0]) * k; pos[d + 2] = f[2] - 0.012 + (pos[d + 2] - f[2] + 0.012) * k; } }
    // les cheveux longs se posent sur les épaules (au lieu de passer à travers le manteau)
    if (p.coiffe) poserSurEpaules(pos, v0, n, lots);
    // l'écharpe et la ceinture, plus serrées sous le manteau (sauf devant, où on les voit)
    if (p.serrer) for (let i = 0; i < n; i++) { const d = (v0 + i) * 3, x = pos[d], z = pos[d + 2] - 0.02, r = Math.hypot(x, z); const k = 0.012 * borne((Math.abs(x) - 0.085) / 0.05 + (z < 0 ? 1 : 0)); if (r < 0.4) { pos[d] -= (x / r) * k; pos[d + 2] -= (z / r) * k; } }
    // les cheveux rentrent sous le chapeau
    if (p.coiffe && chapeau) rentrer(pos, v0, n, chapeau, cale, lot);
    const garder = p.garder || null;
    lot.i0 = i0;
    for (let i = 0; i < L.ni; i += 3) {
      const a = T.idx[L.i + i], b = T.idx[L.i + i + 1], q = T.idx[L.i + i + 2];
      if (garder) { const cx = (k) => { const s = (L.v + a) * 3 + k, r = (L.v + b) * 3 + k, w = (L.v + q) * 3 + k; return lo[k] + ((T.pos[s] + T.pos[r] + T.pos[w]) / 3) * e[k]; }; if (!garder(cx(0), cx(1), cx(2), lot.k)) continue; }
      if (p.cache && L.cache !== undefined && T.ca[L.cache + i / 3] & p.cache) continue; // caché sous le manteau
      if (lot.jete3 && lot.jete3[a] && lot.jete3[b] && lot.jete3[q]) continue; // sous le chapeau
      if (lot.jete && (lot.jete[a] || lot.jete[b] || lot.jete[q])) continue;
      idx[i0++] = v0 + a; idx[i0++] = v0 + b; idx[i0++] = v0 + q;
    }
    lot.ni = i0 - lot.i0;
    // le visage a changé de forme : ses normales aussi
    if (acc === "peau" && Object.keys(F).length) renormaler(pos, nor, idx, lot.i0, i0, v0, n);
  }
  // ses mesures (la taille, le ventre, la poitrine) : pour poser le poing sur la hanche, croiser les bras, ranger l'arme
  const m = { taille: 0.18, ceinture: 0.98, ventre: 0.14, torse: 0.14, oeil: yeux[1].slice(0, 3) }; let hc = 0, nc = 0;
  for (const lot of lots) {
    if (lot.p.nom === "ceinture" && lot.k !== 2) for (let i = 0; i < lot.L.nv; i++) { const d = (lot.v0 + i) * 3; if (Math.abs(pos[d + 2]) < 0.06) m.taille = Math.max(m.taille, Math.abs(pos[d])); if (Math.abs(pos[d]) < 0.12) m.ventre = Math.max(m.ventre, pos[d + 2]); if (lot.k === 0) { hc += pos[d + 1]; nc++; } }
    if (/^(haut|manteau|bandouliere)/.test(lot.p.nom)) for (let i = 0; i < lot.L.nv; i++) { const d = (lot.v0 + i) * 3, y = pos[d + 1], x = Math.abs(pos[d]); if (y > 1.12 && y < 1.3 && x < 0.15) m.torse = Math.max(m.torse, pos[d + 2]); if (/^manteau/.test(lot.p.nom) && Math.abs(y - 1.0) < 0.03 && Math.abs(pos[d + 2]) < 0.08 && x < 0.36) m.taille = Math.max(m.taille, x); }
  }
  if (nc) m.ceinture = hc / nc;
  return { pos, nor, col, env, mat, fil, si, sw, idx: idx.slice(0, i0), nv, sq, mv: creerMouvements(sq, P, m), lots, Dv, J, F, mesures: m };
}
// Les cheveux longs passent par-dessus les vêtements : on relève la forme des épaules habillées (de dessus, de devant et de
// derrière, en cases de 2 cm) ; une mèche qui serait dedans ressort par le côté le plus proche.
function poserSurEpaules(pos, v0, n, lots, tissu = false) {
  const N = 32, C = 0.02, X0 = -0.32, Z0 = -0.32, Y0 = 0.96, H = new Float32Array(N * N), F = new Float32Array(N * N).fill(-9), D = new Float32Array(N * N).fill(9), m = (v) => (v < 0 ? 0 : v > N - 1.001 ? N - 1.001 : v);
  for (const lot of lots) {
    if (!(tissu ? /^(haut|manteau)/ : /^(haut|manteau|cape|bandouliere|chapeau-capuche)/).test(lot.p.nom) || lot.v0 >= v0) continue;
    for (let i = 0; i < lot.L.nv; i++) {
      const d = (lot.v0 + i) * 3, x = pos[d], y = pos[d + 1], z = pos[d + 2]; if (y < 0.96 || y > 1.57 || Math.abs(x) > 0.31) continue;
      const a = Math.round(m((x - X0) / C)), b = Math.round(m((z - Z0) / C)), c = Math.round(m((y - Y0) / C)); if (y > 1.2 && y > H[a * N + b]) H[a * N + b] = y; if (z > F[a * N + c]) F[a * N + c] = z; if (z < D[a * N + c]) D[a * N + c] = z;
    }
  }
  const lisser = (G, vide, mieux) => { for (let t = 0; t < 3; t++) { const A = G.slice(); for (let a = 1; a < N - 1; a++) for (let b = 1; b < N - 1; b++) { let s = 0, k = 0; for (let p = -1; p < 2; p++) for (let q = -1; q < 2; q++) { const h = A[(a + p) * N + b + q]; if (h !== vide) { s += h; k++; } } if (k) { const g = A[a * N + b]; G[a * N + b] = g !== vide ? mieux(g, s / k) : s / k; } } } };
  lisser(H, 0, Math.max); lisser(F, -9, Math.max); lisser(D, 9, Math.min);
  const lit = (G, vide, u, w) => { const a = Math.floor(u), b = Math.floor(w), p = u - a, q = w - b; let s = 0, k = 0; for (const [i, j, f] of [[a, b, (1 - p) * (1 - q)], [a + 1, b, p * (1 - q)], [a, b + 1, (1 - p) * q], [a + 1, b + 1, p * q]]) { const h = G[i * N + j]; if (h !== vide) { s += h * f; k += f; } } return k > 0.2 ? s / k : null; };
  for (let i = 0; i < n; i++) {
    const d = (v0 + i) * 3; let x = pos[d]; const y = pos[d + 1], z = pos[d + 2]; if (y > 1.56 || y < 0.98) continue;
    if (y < 1.53 && !tissu) { const q = Math.abs(x), e = q > 0.125 ? 0.125 + (q - 0.125) * 0.4 : q, k = borne((1.53 - y) / 0.06); x = Math.sign(x) * (q + (e - q) * k); pos[d] = x; } // les pointes retombent près du cou
    const u = m((x - X0) / C), h = lit(H, 0, u, m((z - Z0) / C)), w = m((y - Y0) / C), av = lit(F, -9, u, w), ar = lit(D, 9, u, w); if (av === null || ar === null) continue;
    const mg = tissu ? 0.012 : 0.014 + 0.03 * borne((1.5 - y) / 0.12); // (plus loin en bas : la tête tourne)
    const haut = h === null ? 9 : h + 0.012 - y, devant = av + mg - z, derriere = z - ar + mg; if (haut <= 0 || devant <= 0 || derriere <= 0) continue; // déjà dehors
    const mini = Math.min(haut * 1.5, devant, derriere); if (mini > (tissu ? 0.08 : 0.15)) continue;
    const bord = tissu ? borne((0.3 - Math.abs(x)) / 0.08) : 1; if (mini === devant) pos[d + 2] = z + devant * bord; else if (mini === derriere) pos[d + 2] = z - derriere * bord; else pos[d + 1] = y + haut * bord;
  }
}
function rentrer(pos, v0, n, c, cale, lot) {
  const place = (o) => (cale ? o.map((v, k) => cale.f[k] + (v - cale.r[k]) * cale.sr[k]) : o), large = cale ? (cale.sr[0] + cale.sr[2]) / 2 : 1;
  if (c[0] === "capuche") { const [x0, y0, z0] = place(c[1]); lot.jete = new Uint8Array(n); for (let i = 0; i < n; i++) { const d = (v0 + i) * 3, x = pos[d] - x0, y = pos[d + 1] - y0, r = Math.hypot(x, y); if (pos[d + 2] < z0 - 0.01 || y < -0.13) lot.jete[i] = 1; else if (r > 0.205) { pos[d] = x0 + (x * 0.205) / r; pos[d + 1] = y0 + (y * 0.205) / r; } } return; }
  const o = place(c[0]), [, up, seuil] = c, lim = c[3] * large; lot.jete3 = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    const d = (v0 + i) * 3, x = pos[d] - o[0], y = pos[d + 1] - o[1], z = pos[d + 2] - o[2]; let h = x * up[0] + y * up[1] + z * up[2]; if (h < seuil) continue; if (h > seuil + 0.02) lot.jete3[i] = 1;
    const rx = x - h * up[0], ry = y - h * up[1], rz = z - h * up[2], r = Math.hypot(rx, ry, rz), m = lim * (1 - 0.45 * borne((h - 0.02) / 0.12)), k = r > m ? m / r : 1; h = Math.min(h, 0.075);
    pos[d] = o[0] + h * up[0] + rx * k; pos[d + 1] = o[1] + h * up[1] + ry * k; pos[d + 2] = o[2] + h * up[2] + rz * k;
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
export function creerFigurine(choix = {}, { qualite = "haute", creature = null, ombrePlusTard = false, lueur = 0, tissu = false } = {}) {
  const P = { ...DEFAUT, ...(choix || {}), tissu }; /* tissu : la cape est faite à part (js/ile/tissu.js) */ P.bijoux = Array.isArray(P.bijoux) ? P.bijoux : []; P.marques = Array.isArray(P.marques) ? P.marques : [];
  const niveau = qualite === "haute" && paquets.hd ? "hd" : paquets.ile ? "ile" : "hd";
  if (!base || !paquets[niveau]) throw new Error("les pièces des pirates ne sont pas chargées (chargerPirates)");
  const A = assembler(P, niveau), geo = new THREE.BufferGeometry(), att = (nom, t, k, norme = false) => { const a = new THREE.BufferAttribute(t, k, norme); geo.setAttribute(nom, a); return a; };
  att("position", A.pos, 3); att("normal", A.nor, 3); const aCol = att("color", A.col, 3), aEnv = att("envers", A.env, 3); att("mat", A.mat, 4); att("fil", A.fil, 2); att("skinIndex", A.si, 4); att("skinWeight", A.sw, 4, true);
  geo.setIndex(new THREE.BufferAttribute(A.nv > 65535 ? A.idx : new Uint16Array(A.idx), 1));
  const cuire = () => { ombrer(A.pos, A.nor, A.idx, A.nv, [aCol.array, aEnv.array], niveau === "hd" ? {} : { nDisques: 1500, force: 1.15 }); for (const { p, L, v0, f } of A.lots) if (p.nom === "dents" || p.nom === "dentor") { const c = rgb(f.teinte === "or" ? "#e6b650" : "#f3ecdf"); for (let i = v0; i < v0 + L.nv; i++) for (let k = 0; k < 3; k++) aCol.array[3 * i + k] = aEnv.array[3 * i + k] = c[k] * 0.85; } aCol.needsUpdate = aEnv.needsUpdate = true; }; // (les dents restent claires, même au fond de la bouche)
  if (!ombrePlusTard) cuire();
  const m = matiere({ details: niveau === "hd", lueur }), maille = new THREE.SkinnedMesh(geo, m), g = new THREE.Group(), interieur = new THREE.Group();
  maille.name = "pirate"; maille.castShadow = maille.receiveShadow = true; maille.bindMode = THREE.DetachedBindMode; maille.skeleton = A.sq.pourThree(); maille.bindMatrix.identity(); maille.bindMatrixInverse.identity(); maille.boundingSphere = new THREE.Sphere(V(0, 1.05, 0), 1.5); maille.boundingBox = new THREE.Box3(V(-1, -0.1, -1), V(1, 2.3, 1));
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
  const cligner = niveau === "hd" ? paupieres(A, geo) : null;
  A.mv.animer(0, 0); A.sq.calculer();
  let avant = null;
  Object.assign(g.userData, {
    haut: (P.chapeau === "hautdeforme" ? 2.24 : P.chapeau === "noel" ? 2.2 : P.chapeau === "sans" ? 1.98 : 2.1) * k,
    animer(t) { const dt = avant === null ? 0 : borne(t - avant, 0, 0.1); avant = t; A.mv.animer(t, dt); A.sq.calculer(); cligner?.(t); animerCompagnon?.(t); },
    jouer: (nom, o) => A.mv.jouer(nom, o), allure: (v) => A.mv.allure(v), mouvements: A.mv, squelette: A.sq,
    liberer() { geo.dispose(); m.dispose(); A.sq.liberer(); for (const r of aLiberer) r.traverse((o) => { o.geometry?.dispose(); (Array.isArray(o.material) ? o.material : [o.material]).forEach((q) => { q?.map?.dispose(); q?.dispose?.(); }); }); },
  });
  if (ombrePlusTard) g.userData.ombrer = () => { cuire(); g.userData.ombrer = null; };
  return g;
}
// les paupières (qualité haute) : quelques centaines de sommets, déplacés seulement pendant qu'il cligne
function paupieres(A, geo) {
  const e = base.ens.paupieres; if (!e) return null;
  const D = new Float32Array(base.n * 3), T = paquets.hd.T, l = [];
  for (let i = 0; i < e.ids.length; i++) { const o = e.ids[i] * 3; for (let c = 0; c < 3; c++) D[o + c] = e.d[3 * i + c] * e.k; }
  for (const lot of A.lots) {
    if (!["peau-tete", "cils-homme", "cils-femme"].includes(lot.p.nom)) continue;
    for (let i = 0; i < lot.L.nv; i++) { const a = (lot.L.ancre + i) * 3, b = (lot.L.ancre + i) * 2, w1 = T.ab[b] / 255, w2 = T.ab[b + 1] / 255, w3 = Math.max(0, 1 - w1 - w2), d = [0, 1, 2].map((c) => D[T.ai[a] * 3 + c] * w1 + D[T.ai[a + 1] * 3 + c] * w2 + D[T.ai[a + 2] * 3 + c] * w3); if (Math.abs(d[0]) + Math.abs(d[1]) + Math.abs(d[2]) > 2e-4) { const q = (lot.v0 + i) * 3; l.push([q, A.pos[q], A.pos[q + 1], A.pos[q + 2], ...d]); } }
  }
  if (!l.length) return null;
  const p = geo.attributes.position, mini = Math.min(...l.map((x) => x[0])), maxi = Math.max(...l.map((x) => x[0])) + 3; let ferme = 0, prochain = 2.4;
  return (t) => {
    let k = 0; const d = t - prochain;
    if (d > 0.26) prochain = t + 1.8 + Math.abs(Math.sin(t * 12.9898)) * 3.6; else if (d > 0) k = d < 0.08 ? d / 0.08 : d < 0.13 ? 1 : 1 - (d - 0.13) / 0.13;
    if (k === ferme) return; ferme = k;
    for (const [q, x, y, z, dx, dy, dz] of l) { p.array[q] = x + dx * k; p.array[q + 1] = y + dy * k; p.array[q + 2] = z + dz * k; }
    p.clearUpdateRanges?.(); p.addUpdateRange?.(mini, maxi - mini); p.needsUpdate = true;
  };
}

// ================================================================ le socle de l'éditeur : un bout de pont, cerclé de laiton et de corde
export function creerSocle() {
  const niveau = paquets.hd ? "hd" : "ile", T = paquets[niveau].T, L = base.pieces.socle; const g = new THREE.Group();
  if (!L) return g;
  const l = L.map((f) => ({ f, L: f.lod[niveau === "hd" ? 0 : 1] })), nv = l.reduce((s, x) => s + x.L.nv, 0), ni = l.reduce((s, x) => s + x.L.ni, 0), pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), col = new Float32Array(nv * 3), mat = new Float32Array(nv * 4), fil = new Float32Array(nv * 2), idx = new Uint32Array(ni), C = { bois: "#5c4123", laiton: "#d9a441", corde: "#a8906a", fer: "#3a3f4a", boisFonce: "#2a1d12" };
  let v0 = 0, i0 = 0;
  for (const { f, L: q } of l) {
    const c = rgb(f.teinte[0] === "#" ? f.teinte : C[f.teinte] || "#80502f"), m = MATIERES[f.mat], u = q.uv;
    for (let i = 0; i < q.nv; i++) { const s = (q.v + i) * 3, d = (v0 + i) * 3; for (let k = 0; k < 3; k++) { pos[d + k] = q.lo[k] + (T.pos[s + k] * q.ech[k]) / 65535; nor[d + k] = T.nor[s + k] / 127; col[d + k] = c[k]; } for (let k = 0; k < 4; k++) mat[(v0 + i) * 4 + k] = m[k]; if (u) { const a = (u[0] + i) * 2; fil[(v0 + i) * 2] = u[1] + (T.uv[a] / 65535) * u[3]; fil[(v0 + i) * 2 + 1] = u[2] + (T.uv[a + 1] / 65535) * u[4]; } }
    for (let i = 0; i < q.ni; i++) idx[i0++] = v0 + T.idx[q.i + i];
    v0 += q.nv;
  }
  ombrer(pos, nor, idx, nv, [col, col.slice()], { R: 0.1, force: 0.8 });
  const geo = new THREE.BufferGeometry(); for (const [n, t, k] of [["position", pos, 3], ["normal", nor, 3], ["color", col, 3], ["envers", col.slice(), 3], ["mat", mat, 4], ["fil", fil, 2]]) geo.setAttribute(n, new THREE.BufferAttribute(t, k)); geo.setIndex(new THREE.BufferAttribute(idx, 1));
  const x = new THREE.Mesh(geo, matiere({ details: true })); x.receiveShadow = true; x.castShadow = false; g.add(x);
  g.userData.liberer = () => { geo.dispose(); x.material.dispose(); };
  return g;
}
