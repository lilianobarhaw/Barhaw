// LES NUAGES : de vrais volumes. Pour chaque point du ciel, un rayon avance dans le nuage et mesure combien de soleil y arrive
// (ray marching). Le bruit en trois dimensions est fabriqué une fois, au chargement, par la carte graphique.
import { THREE, Passe, image, Double, GRAIN } from "./outils.js";
import { AIR, CIEL } from "./atmosphere.js";

const BRUIT = /* glsl */`
uvec3 pcg(uvec3 v) { v = v * 1664525u + 1013904223u; v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y; v ^= v >> 16u; v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y; return v; }
vec3 h3(ivec3 p, int P, uint g) { uvec3 q = uvec3((p % P + P) % P) + uvec3(g * 7u, g * 13u, g * 29u); return vec3(pcg(q)) / 4294967295.0; }
float worley(vec3 x, int P, uint g) { x *= float(P); ivec3 i = ivec3(floor(x)); vec3 f = fract(x); float d = 1.0; for (int a = -1; a <= 1; a++) for (int b = -1; b <= 1; b++) for (int c = -1; c <= 1; c++) { ivec3 o = ivec3(a, b, c); vec3 r = vec3(o) + h3(i + o, P, g) - f; d = min(d, dot(r, r)); } return 1.0 - sqrt(d); }
float grad(ivec3 i, vec3 f, int P, uint g) { return dot(h3(i, P, g) * 2.0 - 1.0, f); }
float perlin(vec3 x, int P, uint g) { x *= float(P); ivec3 i = ivec3(floor(x)); vec3 f = fract(x), u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  return mix(mix(mix(grad(i, f, P, g), grad(i + ivec3(1,0,0), f - vec3(1,0,0), P, g), u.x), mix(grad(i + ivec3(0,1,0), f - vec3(0,1,0), P, g), grad(i + ivec3(1,1,0), f - vec3(1,1,0), P, g), u.x), u.y),
             mix(mix(grad(i + ivec3(0,0,1), f - vec3(0,0,1), P, g), grad(i + ivec3(1,0,1), f - vec3(1,0,1), P, g), u.x), mix(grad(i + ivec3(0,1,1), f - vec3(0,1,1), P, g), grad(i + ivec3(1,1,1), f - vec3(1,1,1), P, g), u.x), u.y), u.z); }
float rem(float v, float a, float b, float c, float d) { return c + (v - a) / (b - a) * (d - c); }`;

// ce que valent les nuages en un point (tout en mètres)
export const VOLUME = /* glsl */`
uniform highp sampler3D tBruit; uniform float uHeure, uCouvert; uniform vec2 uVent; uniform vec4 uTours[6];
const float NB = 620.0, NH = 2700.0;
float rem(float v, float a, float b, float c, float d) { return c + (v - a) / (b - a) * (d - c); }
vec2 meteo(vec2 p) { // la couverture, et la hauteur que le nuage peut prendre
  vec2 q = (p + uVent * uHeure) / 9500.0; float a = textureLod(tBruit, vec3(q, 0.13), 0.0).r, b = textureLod(tBruit, vec3(q * 2.7 + 0.31, 0.61), 0.0).g, c = clamp((a * 0.72 + b * 0.38 - 0.62) * 3.2 + uCouvert, 0.0, 1.0), h = 0.24 + 0.34 * smoothstep(0.3, 0.9, a);
  for (int i = 0; i < 6; i++) { vec4 t = uTours[i]; if (t.z < 1.0) continue; vec2 e = p - t.xy; float k = exp(-dot(e, e) / (t.z * t.z)); c = max(c, clamp(k * 1.5, 0.0, 1.0)); h = max(h, t.w * smoothstep(0.12, 0.85, k)); }
  return vec2(c, h);
}
float densite(vec3 p, float alt, vec2 m, bool fin) {
  float h = (alt - NB) / (NH - NB); if (h < 0.0 || h > 1.0) return 0.0;
  float prof = smoothstep(0.0, 0.055, h) * smoothstep(m.y, m.y * 0.42, h); if (prof * m.x < 0.01) return 0.0;
  vec3 w = vec3(uVent.x, 0.0, uVent.y) * uHeure, q = (p + w + vec3(h * 320.0, 0.0, h * 140.0)) / 2300.0; vec4 n = textureLod(tBruit, q, 0.0);
  float wf = n.g * 0.58 + n.b * 0.28 + n.a * 0.14, base = clamp(rem(n.r, wf - 1.0, 1.0, 0.0, 1.0), 0.0, 1.0), d = clamp(rem(base * prof, 1.0 - m.x * 0.94, 1.0, 0.0, 1.0), 0.0, 1.0);
  if (d <= 0.0 || !fin) return d;
  vec4 e = textureLod(tBruit, (p + w * 1.4) / 430.0 + vec3(0.0, -uHeure * 0.004, 0.0), 0.0); float ef = e.g * 0.6 + e.b * 0.27 + e.a * 0.13; vec4 e2 = textureLod(tBruit, (p + w * 1.9) / 131.0 + vec3(0.0, -uHeure * 0.011, 0.3), 0.0); ef = mix(ef, e2.g * 0.62 + e2.b * 0.38, 0.26); float r = mix(1.0 - ef, ef, clamp(h * 7.0, 0.0, 1.0)); // les gros choux, puis les petits filaments
  return clamp(rem(d, r * 0.54, 1.0, 0.0, 1.0), 0.0, 1.0);
}
// l'ombre des nuages sur la mer et sur l'île
float ombreNuages(vec3 p, vec3 s) { vec2 q = p.xz + s.xz / max(s.y, 0.08) * 1050.0; vec2 m = meteo(q); vec4 n = textureLod(tBruit, vec3((q + uVent * uHeure) / 2300.0, 0.36), 0.0); float d = clamp((clamp(n.r * 0.7 + n.g * 0.4, 0.0, 1.0) - (1.0 - m.x * 0.94)) * 2.6, 0.0, 1.0); return mix(1.0, 0.16, smoothstep(0.02, 0.55, d)); }`;

const MARCHE = /* glsl */`
uniform sampler2D tPasse; uniform float uEclat; uniform vec3 uFoudre, uFoudreCoul, uAstre;
float hg(float c, float g) { float g2 = g * g; return (1.0 - g2) / (4.0 * PI * pow(1.0 + g2 - 2.0 * g * c, 1.5)); }
// à quelle distance le rayon atteint cette altitude (la Terre est ronde : les nuages descendent derrière l'horizon)
float atteint(float y, float dy, float A) { float k = (1.0 - dy * dy) / (2.0 * RG * 1000.0), e = max(A - y, 0.0); return 2.0 * e / (dy + sqrt(dy * dy + 4.0 * k * e)); }
vec4 nuages(vec3 o, vec3 d, float j, int pas, bool fin) {
  if (d.y < -0.004) return vec4(0.0, 0.0, 0.0, 1.0); float a = atteint(o.y, d.y, NB), b = atteint(o.y, d.y, NH);
  float t = a, tf = min(b, a + 11000.0), D = (tf - t) / float(pas), T = 1.0, prof = 0.0, som = 0.0; t += D * j; vec3 L = vec3(0.0); float c = dot(d, uSoleil);
  vec3 sol = texture(tPasse, uvPasse(RG + 1.6, uSoleil.y)).rgb * 22.0 * uAstre, haut = ciel(vec3(0.0, 1.0, 0.0)) * 1.25 + ciel(normalize(vec3(-uSoleil.x, 0.35, -uSoleil.z))) * 0.55, bas = ciel(normalize(vec3(uSoleil.x, 0.08, uSoleil.z))) * 0.34; bool dedans = false; float p = D; int vide = 0;
  for (int i = 0; i < pas * 2; i++) {
    if (t > tf || T < 0.012) break; vec3 q = o + d * t; float alt = q.y + dot(q.xz, q.xz) / (2.0 * RG * 1000.0); vec2 m = meteo(q.xz); float x = densite(q, alt, m, false);
    if (x > 0.0) {
      if (!dedans) { dedans = true; t -= p * 0.6; p = D * 0.42; vide = 0; continue; }
      x = fin ? densite(q, alt, m, true) : x;
      if (x > 0.0) {
        float e = x * 0.052, h = clamp((alt - NB) / (NH - NB), 0.0, 1.0), tau = 0.0, s = 42.0, z = 0.0;
        for (int k = 0; k < 6; k++) { z += s * 0.5; vec3 v = q + uSoleil * z; float av = v.y + dot(v.xz, v.xz) / (2.0 * RG * 1000.0); tau += densite(v, av, meteo(v.xz), k < 2 && fin) * 0.052 * s; z += s * 0.5; s *= 1.85; }
        vec3 S = vec3(0.0); float ka = 1.0, kb = 1.0, kg = 1.0; for (int k = 0; k < 4; k++) { S += sol * ka * exp(-tau * kb) * mix(hg(c, 0.80 * kg), hg(c, -0.25 * kg), 0.42) * 2.9; ka *= 0.62; kb *= 0.36; kg *= 0.5; }
        float poudre = 1.0 - exp(-(tau * 0.6 + e * 90.0) * 2.0); S *= mix(1.0, poudre, 0.55 * clamp(0.6 - c * 0.5, 0.0, 1.0));
        vec3 amb = mix(bas, haut, 0.25 + 0.75 * h) * (0.34 + 0.66 * smoothstep(0.0, 0.5, h)) * 0.42; S += amb;
        if (uEclat > 0.0) { vec3 f = q - uFoudre; S += uFoudreCoul * uEclat * exp(-dot(f, f) / 1.6e6) * 30.0; }
        float tr = exp(-e * p); L += T * S * (1.0 - tr); prof += t * T * (1.0 - tr); som += T * (1.0 - tr); T *= tr;
      }
    } else if (dedans && ++vide > 3) { dedans = false; p = D; }
    t += dedans ? p : D;
  }
  if (som > 0.0) { float z = prof / som, k = exp(-z / 21000.0 - max(0.0, z - 5200.0) / 14000.0); vec3 f = ciel(normalize(vec3(d.x, max(d.y, 0.012), d.z))); L = L * k + f * (1.0 - T) * (1.0 - k); }
  return vec4(L, T);
}`;

export function creerNuages(atmo, { cote = 128 } = {}) {
  const B = new THREE.WebGL3DRenderTarget(cote, cote, cote, { depthBuffer: false }); Object.assign(B.texture, { type: THREE.UnsignedByteType, format: THREE.RGBAFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, wrapR: THREE.RepeatWrapping, generateMipmaps: false });
  const pB = new Passe(`precision highp float; ${BRUIT} uniform float uZ; in vec2 vUv; out vec4 o; void main() { vec3 p = vec3(vUv, uZ);
    float P = 0.0, a = 1.0, n = 0.0; int f = 4; for (int i = 0; i < 5; i++) { P += perlin(p, f, uint(i)) * a; n += a; a *= 0.55; f *= 2; } P = clamp(P / n * 1.35 + 0.5, 0.0, 1.0);
    float w1 = worley(p, 4, 11u) * 0.625 + worley(p, 8, 12u) * 0.25 + worley(p, 16, 13u) * 0.125, w2 = worley(p, 8, 14u) * 0.625 + worley(p, 16, 15u) * 0.25 + worley(p, 32, 16u) * 0.125, w3 = worley(p, 16, 17u) * 0.68 + worley(p, 32, 18u) * 0.32;
    o = vec4(clamp(rem(P, 0.0, 1.0, w1 * 0.9, 1.0), 0.0, 1.0), w1, w2, w3); }`, { uZ: { value: 0 } });
  const U = { tBruit: { value: B.texture }, uHeure: { value: 0 }, uCouvert: { value: 0.0 }, uVent: { value: new THREE.Vector2(9, 4) }, uTours: { value: Array.from({ length: 6 }, () => new THREE.Vector4()) }, uEclat: { value: 0 }, uFoudre: { value: new THREE.Vector3(0, 1200, 0) }, uFoudreCoul: { value: new THREE.Color(0.75, 0.85, 1.4) } };
  const commun = { ...U, uSoleil: atmo.uSoleil, uBrume: atmo.uBrume, tCiel: atmo.tCiel, tPasse: atmo.tPasse, uAstre: atmo.uAstre };
  let H = null; const u = { ...commun, uInv: { value: new THREE.Matrix4() }, uAvant: { value: new THREE.Matrix4() }, uOeil: { value: new THREE.Vector3() }, uN: { value: 0 }, tAvant: { value: null }, uMele: { value: 0.1 }, uPas: { value: 44 }, uTaille: { value: new THREE.Vector2() } };
  const pV = new Passe(`precision highp float; precision highp sampler3D; ${AIR} ${CIEL} ${VOLUME} ${MARCHE} ${GRAIN}
    uniform mat4 uInv, uAvant; uniform vec3 uOeil; uniform float uN, uMele; uniform sampler2D tAvant; uniform int uPas; uniform vec2 uTaille; in vec2 vUv; out vec4 o;
    void main() { vec4 p = uInv * vec4(vUv * 2.0 - 1.0, 1.0, 1.0); vec3 d = normalize(p.xyz / p.w - uOeil); vec4 c = nuages(uOeil, d, grain(gl_FragCoord.xy, uN), uPas, true);
      vec4 q = uAvant * vec4(d, 0.0); vec2 uv = q.xy / q.w * 0.5 + 0.5; float k = uMele; if (q.w <= 0.0 || uv.x < 0.0 || uv.y < 0.0 || uv.x > 1.0 || uv.y > 1.0) k = 1.0;
      o = k >= 1.0 ? c : mix(textureLod(tAvant, uv, 0.0), c, k); if (any(isnan(o)) || any(isinf(o))) o = vec4(0.0, 0.0, 0.0, 1.0); }`, u);
  // le ciel entier, nuages compris, sur une petite image ronde : pour les reflets et la lumière d'ambiance
  const E = image(384, 192, { wrapS: THREE.RepeatWrapping, minFilter: THREE.LinearMipmapLinearFilter, generateMipmaps: true }); E.texture.mapping = THREE.EquirectangularReflectionMapping;
  const pE = new Passe(`precision highp float; precision highp sampler3D; ${AIR} ${CIEL} ${VOLUME} ${MARCHE} uniform vec3 uMer; in vec2 vUv; out vec4 o; void main() {
    float az = (vUv.x - 0.5) * 6.28318531, l = (vUv.y - 0.5) * PI; vec3 d = vec3(cos(l) * cos(az), sin(l), cos(l) * sin(az)); vec3 h = normalize(vec3(d.x, max(d.y, 0.004), d.z)), c = ciel(h); vec4 n = nuages(vec3(0.0, 20.0, 0.0), h, 0.5, 26, false); c = c * n.a + n.rgb; if (d.y < 0.0) c = mix(c * 0.42, uMer * uAstre * (0.2 + max(uSoleil.y, 0.0)), smoothstep(0.0, -0.22, d.y)); o = vec4(min(c, vec3(60.0)), 1.0); }`, { ...commun, uMer: { value: new THREE.Color(0.10, 0.42, 0.52) } });
  let pret = false, av = new THREE.Matrix4(), rempli = 0;
  return {
    U, commun, tVue: { value: null }, tEnv: { value: E.texture }, env: E,
    preparer(r) { if (pret) return; for (let z = 0; z < cote; z++) { pB.u.uZ.value = (z + 0.5) / cote; pB.rendre(r, B, z); } pret = true; },
    taille(l, h, k = 0.5) { const a = Math.max(2, Math.round(l * k)), b = Math.max(2, Math.round(h * k)); if (!H) H = new Double(a, b); else H.taille(a, b); u.uTaille.value.set(a, b); rempli = 0; },
    oublier() { rempli = 0; },
    ciel(r) { this.preparer(r); pE.rendre(r, E); },
    dessiner(r, camera, n, pas) {
      this.preparer(r); u.uOeil.value.copy(camera.position); u.uInv.value.copy(camera.matrixWorld).multiply(camera.projectionMatrixInverse); u.uAvant.value.copy(av); u.uN.value = n; u.uPas.value = pas; u.uMele.value = Math.max(0.07, 1 / (++rempli)); u.tAvant.value = H.avant.texture;
      pV.rendre(r, H.apres); H.tourner(); this.tVue.value = H.avant.texture; const v = camera.matrixWorldInverse.clone(); v.setPosition(0, 0, 0); av.copy(camera.projectionMatrix).multiply(v);
    },
  };
}
