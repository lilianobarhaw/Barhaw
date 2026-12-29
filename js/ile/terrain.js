// LE SOL DE L'ÎLE : sable, herbe, terre, roche, galets et feuilles mortes, mélangés selon la pente, l'eau et les sentiers.
import { THREE, GRAIN } from "./outils.js"; import { VOLCAN, uBraise } from "./volcan.js";

const MATIERES = ["sable", "herbe", "terre", "roche", "galets", "sousbois", "ecorce", "planches", "pierre", "enduit", "tuiles", "chaume", "paves"], LARGEUR = [2.0, 1.6, 2.0, 3.4, 1.6, 1.8];
export async function lireImage(url) { const r = await fetch(url); if (!r.ok) throw new Error(url); const b = await createImageBitmap(await r.blob(), { premultiplyAlpha: "none", colorSpaceConversion: "none" }), c = typeof OffscreenCanvas === "function" ? new OffscreenCanvas(b.width, b.height) : Object.assign(document.createElement("canvas"), { width: b.width, height: b.height }), x = c.getContext("2d", { willReadFrequently: true }); x.drawImage(b, 0, 0); const d = x.getImageData(0, 0, b.width, b.height); b.close?.(); return d; }
// toutes les matières dans deux piles d'images : la couleur (et la rugosité), le relief (et les creux)
export async function chargerMatieres(noms, { dossier = "modeles/ile/mat/", cote = 1024, aniso = 8, progres = () => {} } = {}) {
  const n = noms.length, C = new Uint8Array(cote * cote * 4 * n), R = new Uint8Array(cote * cote * 4 * n); let fait = 0;
  await Promise.all(noms.map(async (nom, i) => { const [c, a, b] = await Promise.all(["c", "n", "r"].map((k) => lireImage(`${dossier}${nom}-${k}.avif`))); let o = i * cote * cote * 4; const x = c.data, y = a.data, z = b.data; for (let p = 0; p < x.length; p += 4, o += 4) { C[o] = x[p]; C[o + 1] = x[p + 1]; C[o + 2] = x[p + 2]; C[o + 3] = z[p + 1]; R[o] = y[p]; R[o + 1] = y[p + 1]; R[o + 2] = y[p + 2]; R[o + 3] = z[p]; } progres(++fait / n); }));
  const mk = (d, cs) => { const t = new THREE.DataArrayTexture(d, cote, cote, n); Object.assign(t, { format: THREE.RGBAFormat, type: THREE.UnsignedByteType, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: true, anisotropy: aniso, colorSpace: cs }); t.needsUpdate = true; return t; };
  return { couleur: mk(C, THREE.SRGBColorSpace), relief: mk(R, THREE.NoColorSpace) };
}

// les vagues de lumière au fond de l'eau
export const CAUSTIQUES = /* glsl */`
float caustique(vec2 p, float t) { p = mod(p * 0.62, 6.2831853) - 250.0; vec2 i = p; float c = 1.0, k = 0.0056; for (int n = 0; n < 4; n++) { float s = t * (1.0 - 3.5 / float(n + 1)); i = p + vec2(cos(s - i.x) + sin(s + i.y), sin(s - i.y) + cos(s + i.x)); c += 1.0 / length(vec2(p.x / (sin(i.x + s) / k), p.y / (cos(i.y + s) / k))); } c = 1.17 - pow(c / 4.0, 1.4); return pow(abs(c), 7.0); }`;

export function creerTerrain(carte, mat, lumiere, { aniso = 8 } = {}) {
  const n = carte.n, L = carte.cote, pas = carte.pas, h = carte.h;
  // la normale de chaque point, à pleine finesse, et la hauteur (pour l'eau et l'herbe)
  const nor = new Uint16Array(n * n * 2), hf = new Uint16Array(n * n), D = THREE.DataUtils.toHalfFloat; for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const p = j * n + i, a = h[p + (i > 0 ? -1 : 0)] - h[p + (i < n - 1 ? 1 : 0)], b = h[p + (j > 0 ? -n : 0)] - h[p + (j < n - 1 ? n : 0)], l = Math.hypot(a, 2 * pas, b); nor[p * 2] = D(a / l); nor[p * 2 + 1] = D(b / l); hf[p] = D(h[p]); }
  const tex = (d, f, t, o = {}) => { const x = new THREE.DataTexture(d, n, n, f, t); Object.assign(x, { minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: true, anisotropy: aniso, unpackAlignment: 1, ...o }); x.needsUpdate = true; return x; };
  const tNor = tex(nor, THREE.RGFormat, THREE.HalfFloatType), tHauteur = tex(hf, THREE.RedFormat, THREE.HalfFloatType, { minFilter: THREE.LinearFilter, generateMipmaps: false }), tSol = tex(carte.sol, THREE.RGBAFormat, THREE.UnsignedByteType);
  // le fond de l'eau, très adouci (pour les rouleaux du bord)
  const nf = 256, k = n / nf, fd = new Float32Array(nf * nf), fg = new Float32Array(nf * nf); for (let j = 0; j < nf; j++) for (let i = 0; i < nf; i++) { let s = 0; for (let b = 0; b < k; b++) for (let a = 0; a < k; a++) s += h[(j * k + b) * n + i * k + a]; fd[j * nf + i] = Math.max(-12, Math.min(8, s / k / k)); } for (let t = 0; t < 3; t++) { const [A, B] = t % 2 ? [fg, fd] : [fd, fg]; for (let j = 0; j < nf; j++) for (let i = 0; i < nf; i++) { let s = 0, w = 0; for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { const x = Math.max(0, Math.min(nf - 1, i + a)), y = Math.max(0, Math.min(nf - 1, j + b)), q = (2 - Math.abs(a)) * (2 - Math.abs(b)); s += A[y * nf + x] * q; w += q; } B[j * nf + i] = s / w; } }
  const hd = new Uint16Array(nf * nf); for (let i = 0; i < hd.length; i++) hd[i] = D(fg[i]); const tFond = new THREE.DataTexture(hd, nf, nf, THREE.RedFormat, THREE.HalfFloatType); Object.assign(tFond, { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, unpackAlignment: 1 }); tFond.needsUpdate = true;
  const U = { tNor: { value: tNor }, tHauteur: { value: tHauteur }, tSol: { value: tSol }, tMatC: { value: mat.couleur }, tMatR: { value: mat.relief }, uCote: { value: L }, uTemps: { value: 0 }, tForet: { value: null }, ...(VOLCAN ? { uBraise } : {}) };
  const m = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0 }); m.name = "sol";
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, U);
    s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vMonde;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvMonde = position;");
    s.fragmentShader = s.fragmentShader.replace("#include <common>", /* glsl */`#include <common>
varying vec3 vMonde; uniform sampler2D tNor, tSol, tForet; uniform highp sampler2DArray tMatC, tMatR; uniform float uCote, uTemps; float creuxSol = 1.0, sousEau = 0.0; vec3 nSol; ${CAUSTIQUES}
${VOLCAN}
const float LARG[6] = float[6](${LARGEUR.map((v) => v.toFixed(2)).join(", ")});
float hz(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); } float bz(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hz(i), hz(i + vec2(1, 0)), f.x), mix(hz(i + vec2(0, 1)), hz(i + vec2(1, 1)), f.x), f.y); }
// deux lectures tournées et décalées : on ne voit plus que la matière se répète
void lire(vec2 p, int k, float me, vec2 id, vec2 dx, vec2 dy, inout vec4 c, inout vec4 r, float w) { if (w < 0.004) return; float e = 1.0 / LARG[k]; vec2 u = p * e; dx *= e; dy *= e; vec4 c1 = textureGrad(tMatC, vec3(u + id, float(k)), dx, dy), r1 = textureGrad(tMatR, vec3(u + id, float(k)), dx, dy); vec2 v = vec2(-u.y, u.x) * 0.83 + id.yx * 1.7; vec4 c2 = textureGrad(tMatC, vec3(v, float(k)), vec2(-dx.y, dx.x) * 0.83, vec2(-dy.y, dy.x) * 0.83), r2 = textureGrad(tMatR, vec3(v, float(k)), vec2(-dx.y, dx.x) * 0.83, vec2(-dy.y, dy.x) * 0.83); vec2 q = r2.xy * 2.0 - 1.0; r2.xy = vec2(q.y, -q.x) * 0.5 + 0.5; float t = smoothstep(0.34, 0.66, me + (r2.z - r1.z) * 0.35); c = mix(c1, c2, t); r = mix(r1, r2, t); }`)
      .replace("#include <map_fragment>", /* glsl */`
vec2 uvS = vMonde.xz / uCote + 0.5; vec4 sp = texture(tSol, uvS); vec2 nn = texture(tNor, uvS).xy; nSol = vec3(nn.x, sqrt(max(0.0, 1.0 - dot(nn, nn))), nn.y); float y = vMonde.y, dV = length(vViewPosition); float g1 = bz(vMonde.xz * 0.21), g2 = bz(vMonde.xz * 0.9 + 7.0), g3 = bz(vMonde.xz * 0.043 + 3.0), var_ = g1 * 0.6 + g2 * 0.4;
float pente = 1.0 - nSol.y, P[6]; P[3] = smoothstep(0.17, 0.30, pente + (var_ - 0.5) * 0.10); float bas = smoothstep(3.0, 1.9, y + (var_ - 0.5) * 1.5), mer = smoothstep(0.2, -1.2, y);
P[0] = bas; P[2] = sp.r * (1.0 - bas * 0.8) + (1.0 - bas) * (1.0 - sp.a) * 0.75; P[1] = (1.0 - bas) * sp.a * 1.1; float fo = texture(tForet, uvS).r; P[5] = (1.0 - bas) * sp.a * max(smoothstep(0.60, 0.78, g3 * 0.75 + g2 * 0.25), smoothstep(0.25, 0.75, fo + (g2 - 0.5) * 0.3)) * 1.35; P[4] = clamp(smoothstep(0.42, 0.62, sp.g) * 1.2 * (1.0 - sp.r) + smoothstep(0.70, 0.82, g1 * 0.7 + g3 * 0.3) * smoothstep(-3.0, 0.4, y) * smoothstep(1.5, 0.5, y) * 1.5, 0.0, 1.5); for (int i = 0; i < 6; i++) if (i != 3) P[i] *= 1.0 - P[3];
vec2 pX = dFdx(vMonde.xz), pY = dFdy(vMonde.xz); float me = bz(vMonde.xz * 0.37 + 11.0); vec2 id = vec2(0.37, 0.71); vec4 C_[6], R_[6]; float mx = 0.0, som = 0.0; vec3 al = vec3(0.0); vec4 re = vec4(0.0); float ru = 0.0;
for (int i = 0; i < 6; i++) { C_[i] = vec4(0.0); R_[i] = vec4(0.5, 0.5, 0.0, 1.0); if (i != 3) { lire(vMonde.xz, i, me, id, pX, pY, C_[i], R_[i], P[i]); } }
if (P[3] > 0.004) { // la roche se lit de trois côtés, pour ne pas s'étirer sur les falaises
  vec3 w = pow(abs(nSol), vec3(5.0)); w /= w.x + w.y + w.z; vec4 c = vec4(0.0), r = vec4(0.0), a, b; vec3 dX = dFdx(vMonde), dY = dFdy(vMonde); vec3 nr = vec3(0.0);
  if (w.x > 0.02) { lire(vMonde.zy, 3, me, id, dX.zy, dY.zy, a, b, 1.0); c += a * w.x; r += b * w.x; vec2 q = b.xy * 2.0 - 1.0; nr += vec3(0.0, q.y, q.x) * w.x; }
  if (w.z > 0.02) { lire(vMonde.xy, 3, me, id, dX.xy, dY.xy, a, b, 1.0); c += a * w.z; r += b * w.z; vec2 q = b.xy * 2.0 - 1.0; nr += vec3(q.x, q.y, 0.0) * w.z; }
  if (w.y > 0.02) { lire(vMonde.xz, 3, me, id, dX.xz, dY.xz, a, b, 1.0); c += a * w.y; r += b * w.y; vec2 q = b.xy * 2.0 - 1.0; nr += vec3(q.x, 0.0, q.y) * w.y; }
  C_[3] = c; R_[3] = vec4(nr.xz * 0.5 + 0.5, r.z, r.w); C_[3].rgb *= mix(vec3(0.80, 0.77, 0.74), vec3(1.16, 1.10, 1.02), bz(vec2(y * 0.55 + g1 * 2.0, g3 * 4.0))); C_[3].rgb = mix(C_[3].rgb, C_[3].rgb * vec3(0.72, 0.82, 0.52), smoothstep(0.62, 0.86, nSol.y + (g2 - 0.5) * 0.2) * smoothstep(1.5, 5.0, y) * 0.75); }
for (int i = 0; i < 6; i++) mx = max(mx, P[i] > 0.004 ? P[i] + R_[i].z * 0.55 : 0.0); for (int i = 0; i < 6; i++) { float w = P[i] > 0.004 ? max(0.0, P[i] + R_[i].z * 0.55 - mx + 0.16) : 0.0; som += w; al += C_[i].rgb * w; ru += C_[i].a * w; re += R_[i] * w; } al /= som; re /= som; ru /= som;
// les grandes nuances, le sable mouillé, la pluie
float loin = smoothstep(18.0, 120.0, dV); al *= mix(0.86, 1.14, g3) * mix(1.0, mix(0.82, 1.16, g1), 0.5 + 0.5 * loin); al = mix(al, al * vec3(1.13, 1.02, 0.72), smoothstep(0.45, 0.85, g3) * sp.a * 0.5);
${VOLCAN ? "noircir(vMonde, nSol, g1 * 0.55 + g3 * 0.45, re.w * 0.6 + re.z * 0.4, al, ru); float haut_ = y + sec(vMonde.xz) * 90.0;" : "float haut_ = y;"}
float hum = clamp(smoothstep(0.62, 0.05, haut_ - uNiveau + (g2 - 0.5) * 0.25) + uMouille * 0.8, 0.0, 1.0); al *= mix(1.0, 0.52, hum); ru = mix(ru, max(0.16, ru * 0.36), hum); float flaque = uMouille * smoothstep(0.55, 0.75, g1 * 0.5 + sp.b * 0.7) * smoothstep(0.06, 0.015, pente); ru = mix(ru, 0.05, flaque); re.xy = mix(re.xy, vec2(0.5), flaque);
creuxSol = mix(re.w, 1.0, loin * 0.6) * mix(0.62, 1.0, smoothstep(0.62, 0.42, sp.b)) * mix(1.0, 0.7, fo); sousEau = smoothstep(0.05, -0.35, haut_ - uNiveau); diffuseColor.rgb = al;`)
      .replace("#include <emissivemap_fragment>", VOLCAN ? "totalEmissiveRadiance += lueurVolcan;" : "")
      .replace("#include <roughnessmap_fragment>", "float roughnessFactor = clamp(ru, 0.04, 1.0);")
      .replace("#include <normal_fragment_maps>", /* glsl */`{ vec2 q = (re.xy * 2.0 - 1.0) * 1.25 * mix(1.0, 0.35, smoothstep(20.0, 140.0, dV)); vec3 w = normalize(nSol + vec3(q.x, 0.0, q.y) + (P[3] > 0.004 ? vec3(0.0) : vec3(0.0))); normal = normalize((viewMatrix * vec4(w, 0.0)).xyz); nonPerturbedNormal = normalize((viewMatrix * vec4(nSol, 0.0)).xyz); }`)
      .replace("#include <lights_physical_fragment>", "#undef OCCLUSION\n#define OCCLUSION creuxSol\n#include <lights_physical_fragment>")
      .replace("#include <aomap_fragment>", /* glsl */`if (sousEau > 0.0) { float pr = max(uNiveau - vMonde.y, 0.0), ca = caustique(vMonde.xz + uSoleil.xz / max(uSoleil.y, 0.2) * pr, uTemps * 0.55); float f = mix(1.0, 0.55 + ca * 1.5, sousEau * smoothstep(0.0, 0.5, pr) * exp(-pr * 0.10)); reflectedLight.directDiffuse *= f * exp(-vec3(0.30, 0.05, 0.03) * pr); reflectedLight.indirectDiffuse *= exp(-vec3(0.24, 0.05, 0.035) * pr); reflectedLight.directSpecular *= 1.0 - sousEau; reflectedLight.indirectSpecular *= 1.0 - sousEau; }`);
  };
  lumiere.habiller(m);
  // le sol en carrés : fins près de nous, plus simples au loin ; une jupe cache les raccords
  const K = n / 64, c = n / K, geos = [1, 2, 4].map((s) => { const q = c / s, w = q + 1, idx = []; for (let j = 0; j < q; j++) for (let i = 0; i < q; i++) { const a = j * w + i; if ((i + j) & 1) idx.push(a, a + w, a + 1, a + 1, a + w, a + w + 1); else idx.push(a, a + w, a + w + 1, a, a + w + 1, a + 1); } const B = w * w, bord = []; for (let i = 0; i < q; i++) bord.push([i, i + 1]); for (let j = 0; j < q; j++) bord.push([j * w + q, (j + 1) * w + q]); for (let i = q; i > 0; i--) bord.push([q * w + i, q * w + i - 1]); for (let j = q; j > 0; j--) bord.push([j * w, (j - 1) * w]); bord.forEach(([a, b], k) => { const e = B + k * 2; idx.push(a, b, e, b, e + 1, e); }); return { s, q, w, B, bord, idx: new THREE.BufferAttribute(new Uint16Array(idx), 1) }; });
  const g = new THREE.Group(), carres = []; g.name = "sol";
  for (let cj = 0; cj < K; cj++) for (let ci = 0; ci < K; ci++) {
    let haut = -99, bas = 99; for (let j = 0; j <= c; j++) for (let i = 0; i <= c; i++) { const y = h[Math.min(n - 1, cj * c + j) * n + Math.min(n - 1, ci * c + i)]; if (y > haut) haut = y; if (y < bas) bas = y; } if (haut < -16) continue;
    const lod = geos.map(({ s, q, w, B, bord, idx }) => { const v = new Float32Array((B + bord.length * 2) * 3), N = new Int8Array((B + bord.length * 2) * 4), met = (k, i, j, d) => { const x = Math.min(n - 1, ci * c + i * s), z = Math.min(n - 1, cj * c + j * s), p = z * n + x; v[k * 3] = (x + 0.5) * pas - L / 2; v[k * 3 + 1] = h[p] - d; v[k * 3 + 2] = (z + 0.5) * pas - L / 2; const a = THREE.DataUtils.fromHalfFloat(nor[p * 2]), b = THREE.DataUtils.fromHalfFloat(nor[p * 2 + 1]); N[k * 4] = a * 127; N[k * 4 + 1] = Math.sqrt(Math.max(0, 1 - a * a - b * b)) * 127; N[k * 4 + 2] = b * 127; };
      for (let j = 0; j <= q; j++) for (let i = 0; i <= q; i++) met(j * w + i, i, j, 0); bord.forEach(([a, b], k) => { met(B + k * 2, a % w, (a / w) | 0, 0.6 * s); met(B + k * 2 + 1, b % w, (b / w) | 0, 0.6 * s); });
      const e = new THREE.BufferGeometry(); e.setAttribute("position", new THREE.BufferAttribute(v, 3)); e.setAttribute("normal", new THREE.BufferAttribute(N, 4, true)); e.setIndex(idx); e.boundingSphere = new THREE.Sphere(new THREE.Vector3((ci + 0.5) * c * pas - L / 2, (haut + bas) / 2, (cj + 0.5) * c * pas - L / 2), Math.hypot(c * pas * 0.71, (haut - bas) / 2) + 1); return e; });
    const o = new THREE.Mesh(lod[2], m); o.castShadow = haut > 0; o.receiveShadow = true; o.matrixAutoUpdate = false; o.userData = { lod, x: lod[0].boundingSphere.center.x, z: lod[0].boundingSphere.center.z }; carres.push(o); g.add(o);
  }
  return { groupe: g, matiere: m, U, tHauteur, tFond, tSol, tNor, carres, avancer(p, t) { U.uTemps.value = t; for (const o of carres) { const d = Math.hypot(o.userData.x - p.x, o.userData.z - p.z); o.geometry = o.userData.lod[d < 62 ? 0 : d < 130 ? 1 : 2]; } } };
}
export { MATIERES };
