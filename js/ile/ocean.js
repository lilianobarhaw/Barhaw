// L'OCÉAN : des milliers de vagues additionnées par transformée de Fourier (FFT), calculées à chaque image par la carte graphique.
// Trois familles de vagues (longues, moyennes, courtes), l'écume là où elles se cassent, puis l'eau elle-même : transparente et
// turquoise au bord, bleue au large, avec les reflets, la lumière dans les crêtes et le fond qu'on voit à travers.
import { THREE, Passe, image, Double, GRAIN } from "./outils.js";
import { VOLUME } from "./nuages.js"; import { CRATERE } from "./etendue.js";

const N = 256, L = [230, 51, 11.3], COUPE = [0.0001, (2 * Math.PI / 51) * 6, (2 * Math.PI / 11.3) * 6, 9999];
const COMMUN = /* glsl */`precision highp float; const float PI = 3.14159265359, G = 9.81; const int N = ${N}; const float LON[3] = float[3](${L.map((v) => v.toFixed(3)).join(", ")}); const float KC[4] = float[4](${COUPE.map((v) => v.toFixed(5)).join(", ")});
vec2 onde(ivec2 p, out int c) { c = p.x / N; ivec2 q = ivec2(p.x % N, p.y); q -= ivec2(greaterThanEqual(q, ivec2(N / 2))) * N; return vec2(q) * 2.0 * PI / LON[c]; }
vec2 cx(vec2 a, vec2 b) { return vec2(a.x * b.x - a.y * b.y, a.x * b.y + a.y * b.x); }`;

export function creerVagues() {
  const F = { type: THREE.FloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }, u0 = { uVent: { value: 7.6 }, uDir: { value: 0.6 }, uFetch: { value: 160000 }, uForce: { value: 1 }, uGraine: { value: 7 } };
  const H0 = image(3 * N, N, F), H = image(3 * N, N, F), T = [image(3 * N, N, { ...F, count: 2 }), image(3 * N, N, { ...F, count: 2 })];
  const p0 = new Passe(`${COMMUN} uniform float uVent, uDir, uFetch, uForce, uGraine; out vec4 o;
    uvec2 pcg(uvec2 v) { v = v * 1664525u + 1013904223u; v.x += v.y * 1664525u; v.y += v.x * 1664525u; v ^= v >> 16u; v.x += v.y * 1664525u; v.y += v.x * 1664525u; v ^= v >> 16u; return v; }
    float nf(float s) { float s2 = s * s, s3 = s2 * s, s4 = s3 * s; return s < 5.0 ? -0.000564 * s4 + 0.00776 * s3 - 0.044 * s2 + 0.192 * s + 0.163 : -4.80e-08 * s4 + 1.07e-05 * s3 - 9.53e-04 * s2 + 5.90e-02 * s + 3.93e-01; }
    float jonswap(float w, float U, float F, float g) { float wp = 22.0 * pow(U * F / G / G, -0.33), a = 0.076 * pow(U * U / F / G, 0.22), s = w <= wp ? 0.07 : 0.09, r = exp(-(w - wp) * (w - wp) / (2.0 * s * s * wp * wp)), q = wp / w; return a * G * G / pow(w, 5.0) * exp(-1.25 * q * q * q * q) * pow(g, r); }
    float dirS(float t, float w, float U, float F, float etale) { float wp = 22.0 * pow(U * F / G / G, -0.33), s = w > wp ? 9.77 * pow(abs(w / wp), -2.5) : 6.97 * pow(abs(w / wp), 5.0); s += 16.0 * tanh(min(w / wp, 20.0)) * etale * etale; return mix(2.0 / PI * max(0.0, cos(t)) * max(0.0, cos(t)), nf(s) * pow(abs(cos(0.5 * t)), 2.0 * s), 0.82); }
    void main() { int c; ivec2 p = ivec2(gl_FragCoord.xy); vec2 k = onde(p, c); float l = length(k); o = vec4(0.0); if (l < KC[c] || l >= KC[c + 1]) return;
      float w = sqrt(G * l), dw = G / (2.0 * w), t = atan(k.y, k.x), dk = 2.0 * PI / LON[c];
      float a = mod(t - uDir + PI, 2.0 * PI) - PI, b = mod(t - uDir - 0.85 + PI, 2.0 * PI) - PI;
      float S = jonswap(w, uVent, uFetch, 3.3) * dirS(a, w, uVent, uFetch, 0.25) + 0.42 * jonswap(w, uVent * 0.62 + 2.0, 420000.0, 6.0) * dirS(b, w, uVent * 0.62 + 2.0, 420000.0, 0.75); S *= exp(-l * l * 0.00042) * uForce;
      uvec2 h = pcg(uvec2(p) + uvec2(uint(uGraine) * 97u, 31u)); vec2 e = (vec2(h) + 0.5) / 4294967296.0; vec2 g = sqrt(-2.0 * log(e.x)) * vec2(cos(2.0 * PI * e.y), sin(2.0 * PI * e.y)); o = vec4(g * sqrt(2.0 * S * dw / l * dk * dk), 0.0, 0.0); }`, u0);
  const p1 = new Passe(`${COMMUN} uniform sampler2D tH; out vec4 o; void main() { ivec2 p = ivec2(gl_FragCoord.xy); int c = p.x / N; ivec2 q = ivec2(p.x % N, p.y), m = (N - q) % N; vec2 a = texelFetch(tH, p, 0).xy, b = texelFetch(tH, ivec2(m.x + c * N, m.y), 0).xy; o = vec4(a, b.x, -b.y); }`, { tH: { value: H0.texture } });
  const pT = new Passe(`${COMMUN} uniform sampler2D tH; uniform float uTemps; layout(location = 0) out vec4 a; layout(location = 1) out vec4 b; void main() { int c; ivec2 p = ivec2(gl_FragCoord.xy); vec2 k = onde(p, c); float l = max(length(k), 1e-4), w = sqrt(G * l) * uTemps; vec4 h0 = texelFetch(tH, p, 0); vec2 e = vec2(cos(w), sin(w)), h = cx(h0.xy, e) + cx(h0.zw, vec2(e.x, -e.y)), ih = vec2(-h.y, h.x);
      vec2 dx = ih * k.x / l, dy = h, dz = ih * k.y / l, dxx = -h * k.x * k.x / l, dyx = ih * k.x, dzx = -h * k.x * k.y / l, dyz = ih * k.y, dzz = -h * k.y * k.y / l;
      a = vec4(dx.x - dz.y, dx.y + dz.x, dy.x - dzx.y, dy.y + dzx.x); b = vec4(dyx.x - dyz.y, dyx.y + dyz.x, dxx.x - dzz.y, dxx.y + dzz.x); }`, { tH: { value: H.texture }, uTemps: { value: 0 } });
  const pF = new Passe(`${COMMUN} uniform sampler2D tA, tB; uniform int uSous; uniform bool uVertical; layout(location = 0) out vec4 a; layout(location = 1) out vec4 b;
    void main() { ivec2 p = ivec2(gl_FragCoord.xy); int c = p.x / N, i = uVertical ? p.y : p.x % N, d = uSous / 2, e = (i / uSous) * d + i % d; ivec2 P = uVertical ? ivec2(p.x, e) : ivec2(e + c * N, p.y), Q = P + (uVertical ? ivec2(0, N / 2) : ivec2(N / 2, 0));
      float t = 2.0 * PI * float(i % uSous) / float(uSous); vec2 w = vec2(cos(t), sin(t)); vec4 x = texelFetch(tA, P, 0), y = texelFetch(tA, Q, 0), z = texelFetch(tB, P, 0), v = texelFetch(tB, Q, 0); a = x + vec4(cx(w, y.xy), cx(w, y.zw)); b = z + vec4(cx(w, v.xy), cx(w, v.zw)); }`, { tA: { value: null }, tB: { value: null }, uSous: { value: 2 }, uVertical: { value: false } });
  const R = L.map(() => new Double(N, N, { count: 2, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, minFilter: THREE.LinearMipmapLinearFilter, generateMipmaps: true, anisotropy: 8 }));
  const pR = new Passe(`${COMMUN} uniform sampler2D tA, tB, tAvant; uniform int uC; uniform float uLambda, uDt; layout(location = 0) out vec4 a; layout(location = 1) out vec4 b; void main() { ivec2 p = ivec2(gl_FragCoord.xy); vec4 x = texelFetch(tA, ivec2(p.x + uC * N, p.y), 0), y = texelFetch(tB, ivec2(p.x + uC * N, p.y), 0); float jx = 1.0 + uLambda * y.z, jz = 1.0 + uLambda * y.w, j = jx * jz - uLambda * uLambda * x.w * x.w, av = texelFetch(tAvant, p, 0).a;
      a = vec4(uLambda * x.x, x.z, uLambda * x.y, uDt < 0.0 ? j : min(j, av + uDt * 0.42 / max(j, 0.45))); b = vec4(y.x, y.y, uLambda * y.z, uLambda * y.w); }`, { tA: { value: null }, tB: { value: null }, tAvant: { value: null }, uC: { value: 0 }, uLambda: { value: 1.12 }, uDt: { value: -1 } });
  // la mer relue par l'ordinateur : une petite carte des vagues, pour que les nageurs, les planches et la caméra montent et descendent avec elles
  const nL = 64, LU = image(nL * 2, nL, F), pL = new Passe("precision highp float; in vec2 vUv; out vec4 o; uniform sampler2D a, b; void main() { ivec2 p = ivec2(gl_FragCoord.xy); vec2 u = (vec2(p.x % 64, p.y) + 0.5) / 64.0; o = p.x < 64 ? textureLod(a, u, 2.0) : textureLod(b, u, 2.0); }", { a: { value: null }, b: { value: null } }), mer = new Float32Array(nL * 2 * nL * 4), tampon = new Float32Array(mer.length); let lit = false, tour = 0;
  const lireMer = (x, z, c, k) => { const u = (x / L[c] - Math.floor(x / L[c])) * nL - 0.5, v = (z / L[c] - Math.floor(z / L[c])) * nL - 0.5, i = Math.floor(u), j = Math.floor(v), f = u - i, g = v - j, q = (a, b) => mer[(((b + nL) % nL) * nL * 2 + ((a + nL) % nL) + c * nL) * 4 + k]; return (q(i, j) * (1 - f) + q(i + 1, j) * f) * (1 - g) + (q(i, j + 1) * (1 - f) + q(i + 1, j + 1) * f) * g; }, li = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  let clef = "", premier = true; const tD = L.map(() => ({ value: null })), tP = L.map(() => ({ value: null }));
  return {
    reglages: u0, tD, tP, L,
    // la hauteur de la vague au-dessus du niveau de la mer, en un point où il y a « prof » mètres d'eau
    houle(x, z, prof) { if (prof < 0.05) return 0; const a = li(0.1, 11, prof), b = li(0, 2.6, prof); let X = x, Z = z; for (let i = 0; i < 2; i++) { const dx = lireMer(X, Z, 0, 0) * a + lireMer(X, Z, 1, 0) * b, dz = lireMer(X, Z, 0, 2) * a + lireMer(X, Z, 1, 2) * b; X = x - dx; Z = z - dz; } return lireMer(X, Z, 0, 1) * a + lireMer(X, Z, 1, 1) * b; },
    relire(r) { if (lit || ++tour % 2) return; pL.u.a.value = tD[0].value; pL.u.b.value = tD[1].value; pL.rendre(r, LU); if (!r.readRenderTargetPixelsAsync) return; lit = true; r.readRenderTargetPixelsAsync(LU, 0, 0, nL * 2, nL, tampon).then(() => { mer.set(tampon); lit = false; }, () => { lit = false; }); },
    calculer(r, t, dt) {
      const k = [u0.uVent.value, u0.uDir.value, u0.uForce.value].map((v) => v.toFixed(2)).join(); if (k !== clef) { p0.rendre(r, H0); p1.rendre(r, H); clef = k; }
      pT.u.uTemps.value = t; pT.rendre(r, T[0]); let i = 0;
      for (const v of [false, true]) for (let s = 2; s <= N; s *= 2) { pF.u.uVertical.value = v; pF.u.uSous.value = s; pF.u.tA.value = T[i].textures[0]; pF.u.tB.value = T[i].textures[1]; pF.rendre(r, T[1 - i]); i = 1 - i; }
      for (let c = 0; c < 3; c++) { pR.u.uC.value = c; pR.u.uDt.value = premier ? -1 : dt; pR.u.tA.value = T[i].textures[0]; pR.u.tB.value = T[i].textures[1]; pR.u.tAvant.value = R[c].avant.textures[0]; pR.rendre(r, R[c].apres); R[c].tourner(); tD[c].value = R[c].avant.textures[0]; tP[c].value = R[c].avant.textures[1]; }
      premier = false;
    },
  };
}

// ce que la mer fait en un point (même calcul pour le dessin, l'écume et ce qui flotte)
export const HOULE = /* glsl */`
uniform sampler2D tD0, tD1, tD2, tP0, tP1, tP2, tHauteur, tFond; uniform float uNiveau, uTemps, uCote;
float sol(vec2 p) { vec2 u = p / uCote + 0.5; if (u.x < 0.002 || u.y < 0.002 || u.x > 0.998 || u.y > 0.998) return -40.0; return textureLod(tHauteur, u, 0.0).r; }
// le fond adouci, lu sans marches (courbe à seize points, en quatre lectures)
float fondDoux(vec2 p) { vec2 T = vec2(256.0), u = clamp(p / uCote + 0.5, 0.006, 0.994) * T - 0.5, i = floor(u), f = u - i, w0 = (1.0 - f) * (1.0 - f) * (1.0 - f) / 6.0, w1 = (4.0 - 6.0 * f * f + 3.0 * f * f * f) / 6.0, w3 = f * f * f / 6.0, w2 = 1.0 - w0 - w1 - w3, g0 = w0 + w1, g1 = w2 + w3, h0 = (i - 0.5 + w1 / g0) / T + 0.0 / T, h1 = (i + 1.5 + w3 / g1) / T; return g0.y * (g0.x * textureLod(tFond, vec2(h0.x, h0.y), 0.0).r + g1.x * textureLod(tFond, vec2(h1.x, h0.y), 0.0).r) + g1.y * (g0.x * textureLod(tFond, vec2(h0.x, h1.y), 0.0).r + g1.x * textureLod(tFond, vec2(h1.x, h1.y), 0.0).r); }
float hasard(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float doux(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hasard(i), hasard(i + vec2(1, 0)), f.x), mix(hasard(i + vec2(0, 1)), hasard(i + vec2(1, 1)), f.x), f.y); }
// les rouleaux du bord : ils suivent les lignes de profondeur, se dressent, puis s'étalent sur le sable
vec2 rouleau(vec2 p, float prof) { prof = mix(prof, uNiveau - fondDoux(p), 0.92); float n = doux(p * 0.045) * 5.0 + doux(p * 0.13) * 1.3, f = prof * 2.05 + uTemps * 0.82 + n, q = fract(f / 6.2831853), s = 0.5 + 0.5 * sin(f), k = smoothstep(4.0, 1.1, prof) * smoothstep(-0.5, 0.35, prof) * (0.40 + 0.75 * doux(p * 0.021 + uTemps * 0.03)), e = q > 0.19 ? smoothstep(0.19, 0.25, q) * exp(-(q - 0.25) * 3.4) : exp(-(q + 0.75) * 3.4); return vec2(pow(s, 4.0) * 0.46 * k + 0.07 * sin(uTemps * 0.61 + n) * smoothstep(1.4, 0.0, prof), k * e); }`;

// la hauteur de l'eau à la verticale d'un point (les vagues poussent aussi de côté : on remonte à leur départ)
export const SURFACE = /* glsl */`uniform float uL0, uL1, uL2; ${HOULE}
float surfaceEn(vec2 x) { vec2 p = x; vec3 q = vec3(0.0); for (int i = 0; i < 3; i++) { float prof = uNiveau - sol(p); q = textureLod(tD0, p / uL0, 0.0).xyz * smoothstep(0.1, 11.0, prof) + textureLod(tD1, p / uL1, 0.0).xyz * smoothstep(0.0, 2.6, prof) + textureLod(tD2, p / uL2, 0.0).xyz * smoothstep(-0.05, 0.5, prof); q.y += rouleau(p, prof).x; p = x - q.xz; } return uNiveau + q.y; }`;

const EAU_V = /* glsl */`precision highp float; uniform vec2 uCentre; uniform float uL0, uL1, uL2; ${HOULE} in float espace; out vec3 vM; out vec2 vP; out float vProf;
void main() { vec2 p = position.xz + uCentre; float d = length(position.xz), prof = uNiveau - sol(p); vProf = prof; vec3 q = vec3(0.0); float e = espace;
  float a = smoothstep(0.1, 11.0, prof), b = smoothstep(0.0, 2.6, prof), c = smoothstep(-0.05, 0.5, prof);
  q += textureLod(tD0, p / uL0, max(0.0, log2(e * 256.0 / uL0))).xyz * a; q += textureLod(tD1, p / uL1, max(0.0, log2(e * 256.0 / uL1))).xyz * b * (1.0 - smoothstep(280.0, 520.0, d)); q += textureLod(tD2, p / uL2, max(0.0, log2(e * 256.0 / uL2))).xyz * c * (1.0 - smoothstep(50.0, 110.0, d));
  if (d < 400.0) q.y += rouleau(p, prof).x; vP = p; vec3 m = vec3(p.x + q.x, uNiveau + q.y, p.y + q.z); m.y -= d * d / (2.0 * 6360000.0); vM = m; gl_Position = projectionMatrix * viewMatrix * vec4(m, 1.0); }`;

const EAU_F = /* glsl */`precision highp float; precision highp sampler3D; precision highp sampler2DShadow; in vec3 vM; in vec2 vP; in float vProf; out vec4 o;
uniform sampler2D tScene, tLoin, tEnv, tEcume; uniform vec2 uEcran; uniform vec3 uOeil, uSoleil, uCoulSoleil, uAmbiance, uTeinte; uniform mat4 uVue, uProj, uOmbreM[3]; uniform highp sampler2DShadow tOmbre0, tOmbre1, tOmbre2; uniform float uL0, uL1, uL2, uN, uPluie, uTourbe, uDessous; uniform vec4 uSillage[28]; uniform int uNbS; uniform mat4 viewMatrix; ${HOULE} ${VOLUME} ${GRAIN}
vec3 reflet(vec3 d, float l) { return textureLod(tEnv, vec2(atan(d.z, d.x) * 0.15915494 + 0.5, asin(clamp(d.y, -1.0, 1.0)) * 0.31830989 + 0.5), l).rgb; }
bool dans(vec3 c) { return all(greaterThan(c.xy, vec2(0.01))) && all(lessThan(c.xy, vec2(0.99))) && c.z < 1.0; }
float ombre(vec3 p) { float f = grain(gl_FragCoord.xy, uN) * 6.2831853; vec2 k = vec2(cos(f), sin(f)); vec3 a = (uOmbreM[0] * vec4(p, 1.0)).xyz; if (dans(a)) return (texture(tOmbre0, vec3(a.xy + k * 0.0022, a.z - 0.0004)) + texture(tOmbre0, vec3(a.xy - k * 0.0022, a.z - 0.0004))) * 0.5; a = (uOmbreM[1] * vec4(p, 1.0)).xyz; if (dans(a)) return (texture(tOmbre1, vec3(a.xy + k * 0.0012, a.z - 0.0005)) + texture(tOmbre1, vec3(a.xy - k * 0.0012, a.z - 0.0005))) * 0.5; a = (uOmbreM[2] * vec4(p, 1.0)).xyz; return dans(a) ? texture(tOmbre2, vec3(a.xy + k * 0.0007, a.z - 0.0012)) : 1.0; }
vec4 miroir(vec3 p, vec3 r, float j) { // on suit le reflet dans l'image déjà dessinée
  vec3 a = (uVue * vec4(p, 1.0)).xyz, d = normalize((uVue * vec4(r, 0.0)).xyz); float t = 0.25 + j * 0.5, pas = 0.55; for (int i = 0; i < 26; i++) { vec3 q = a + d * t; if (q.z > -0.05) break; vec4 c = uProj * vec4(q, 1.0); vec2 u = c.xy / c.w * 0.5 + 0.5; if (any(lessThan(u, vec2(0.0))) || any(greaterThan(u, vec2(1.0)))) break; float z = textureLod(tLoin, u, 0.0).r, e = -q.z - z;
    if (e > 0.0 && e < pas * 1.8 + 0.6 && z < 4000.0) { float x = t - pas, y = t; for (int k = 0; k < 5; k++) { float m = (x + y) * 0.5; vec3 w = a + d * m; vec4 v = uProj * vec4(w, 1.0); vec2 s = v.xy / v.w * 0.5 + 0.5; if (-w.z > textureLod(tLoin, s, 0.0).r) { y = m; u = s; } else x = m; } vec2 b = smoothstep(vec2(0.0), vec2(0.09), u) * smoothstep(vec2(1.0), vec2(0.91), u); return vec4(min(textureLod(tScene, u, 0.0).rgb, vec3(24.0)), b.x * b.y); }
    pas *= 1.19; t += pas; } return vec4(0.0); }
// la coque du bateau à quai écarte la mer : aucune vague ne se dessine à l'intérieur
uniform vec4 uCoque; uniform float uCoqueY; bool dansLaCoque(vec3 m) { if (uCoque.z == 0.0 && uCoque.w == 0.0) return false; vec2 d = m.xz - uCoque.xy; if (dot(d, d) > 150.0) return false; float s = d.x * uCoque.z - d.y * uCoque.w, c = abs(d.x * uCoque.w + d.y * uCoque.z), h = m.y - uCoqueY; if (abs(s) > 11.3) return false; float w = s < -1.0 ? 5.4 - 0.0154 * (s + 1.0) * (s + 1.0) : 5.4 * pow(max(0.0, 1.0 - pow((s + 1.0) / 12.4, 2.6)), 0.8); return c < w * (1.0 - 0.05 * pow(max(0.0, 1.0 - h / 1.5), 1.6)) - 0.07; }
void main() { if (dansLaCoque(vM)) discard;${CRATERE ? ` if (length(vM.xz - vec2(${CRATERE.x.toFixed(1)}, ${CRATERE.z.toFixed(1)})) < ${CRATERE.r.toFixed(1)}) discard;` : ""}
  vec2 uv = gl_FragCoord.xy / uEcran; vec3 V = uOeil - vM; float dist = length(V); V /= dist; float prof = vProf, ka = smoothstep(0.1, 11.0, prof), kb = smoothstep(0.0, 2.6, prof), kc = smoothstep(-0.05, 0.5, prof);
  vec4 p0 = texture(tP0, vP / uL0) * ka, p1 = texture(tP1, vP / uL1) * kb, p2 = texture(tP2, vP / uL2) * kc; float f1 = 1.0 - smoothstep(180.0, 900.0, dist), f2 = 1.0 - smoothstep(24.0, 150.0, dist); vec4 P = p0 + p1 * mix(0.35, 1.0, f1) + p2 * mix(0.16, 1.0, f2);
  vec2 s = P.xy / (1.0 + clamp(P.zw, vec2(-0.55), vec2(2.0))); vec2 g = vec2(0.0); if (prof < 5.0 && dist < 160.0) { float e = 0.22, r0 = rouleau(vP, prof).x; g = vec2(rouleau(vP + vec2(e, 0.0), uNiveau - sol(vP + vec2(e, 0.0))).x - r0, rouleau(vP + vec2(0.0, e), uNiveau - sol(vP + vec2(0.0, e))).x - r0) / e; } s += g;
  if (uPluie > 0.0 && dist < 46.0) { for (int i = 0; i < 3; i++) { vec2 q = vP * 2.6 + float(i) * 17.3, c = floor(q); float h = hasard(c + float(i)), t = fract(uTemps * 1.5 + h), r = length(fract(q) - 0.5 - (vec2(hasard(c + 3.1), hasard(c + 7.7)) - 0.5) * 0.5), w = sin((r - t * 0.55) * 46.0) * exp(-abs(r - t * 0.55) * 26.0) * (1.0 - t); s += normalize(fract(q) - 0.5 + 1e-4) * w * 0.62 * uPluie * step(h, 0.72); } }
  vec3 Nn = normalize(vec3(-s.x, 1.0, -s.y)); float nv = dot(Nn, V); if (nv < 0.02) { Nn = normalize(Nn + V * (0.02 - nv)); nv = 0.02; }
  float soleilla = ombreNuages(vM, uSoleil) * ombre(vM); vec3 Ls = uCoulSoleil * soleilla, E = Ls * max(uSoleil.y, 0.0) + uAmbiance;
  // l'écume : les vagues qui se cassent, les rouleaux, le bord
  float j = min(min(mix(1.0, texture(tD0, vP / uL0).a, ka), mix(1.0, texture(tD1, vP / uL1).a, kb * 0.9)), mix(1.0, texture(tD2, vP / uL2).a, kc * 0.45 * f2)), casse = clamp((0.70 - j) * 1.9, 0.0, 1.0);
  vec2 ro = prof < 5.0 ? rouleau(vP, prof) : vec2(0.0); vec4 e1 = texture(tEcume, vP * 0.115 + vec2(uTemps * 0.006, 0.0)), e2 = texture(tEcume, vP * 0.41 - vec2(0.0, uTemps * 0.011)); float motif = e1.r * 0.55 + e2.r * 0.45;
  float loin = texture(tLoin, uv).r, moi = -(uVue * vec4(vM, 1.0)).z, sous = max(0.0, loin - moi) * dist / moi, film = sous * max(V.y, 0.14) * 1.4, bord = smoothstep(0.34, 0.02, film) * (0.62 + 0.38 * sin(uTemps * 0.61 + doux(vP * 0.045) * 5.0)) * smoothstep(0.0, 0.05, film);
  float lac = smoothstep(2.4, 0.2, prof) * (0.30 + 0.30 * doux(vP * 0.16 - uTemps * 0.05)), si = 0.0; for (int i = 0; i < uNbS; i++) { vec4 w = uSillage[i]; si = max(si, w.w * smoothstep(w.z, w.z * 0.10, length(vM.xz - w.xy))); } float ec = clamp(casse + ro.y * 0.86 + bord * 0.62 + lac * 0.55 + si * 0.75, 0.0, 0.98), mousse = smoothstep(1.0 - ec, 1.0 - ec + 0.50, motif) * smoothstep(0.02, 0.2, ec); mousse *= mix(1.0, 0.75, smoothstep(60.0, 500.0, dist));
  // vue de dessous : le ciel dans un rond de lumière, et autour le fond qui se reflète
  if (uDessous > 0.5 && !gl_FrontFacing && V.y < 0.22) { vec3 n = normalize(vec3(s.x, -1.0, s.y)); float c = dot(n, V); if (c < 0.03) { n = normalize(n + V * (0.03 - c)); c = max(dot(n, V), 0.03); } vec3 T = refract(-V, n, 1.333), haut = vec3(0.0); float Fr = 1.0;
    if (dot(T, T) > 0.1) { float ct = -dot(T, n), rs = (1.333 * c - ct) / (1.333 * c + ct), rp = (1.333 * ct - c) / (1.333 * ct + c); Fr = clamp(0.5 * (rs * rs + rp * rp), 0.0, 1.0); vec2 u2 = clamp(uv + (uVue * vec4(n.x, 0.0, n.z, 0.0)).xy * 0.16, vec2(0.001), vec2(0.999)); float l3 = textureLod(tLoin, u2, 0.0).r; if (l3 < moi) { u2 = uv; l3 = loin; } T.y = max(T.y, 0.01); haut = reflet(normalize(T), 1.6); if (l3 < 5000.0) haut = mix(haut, textureLod(tScene, u2, 0.0).rgb, 0.9); float sd = max(dot(normalize(T), uSoleil), 0.0); haut += Ls * (pow(sd, 700.0) * 5.0 + pow(sd, 40.0) * 0.10); }
    vec3 R = reflect(-V, n); R.y = -abs(R.y) - 0.01; R = normalize(R); vec3 bas = uTeinte * E * 0.20; if (dist < 90.0) { vec4 mi = miroir(vM, R, grain(gl_FragCoord.xy, uN)); bas = mix(bas, mi.rgb * vec3(0.55, 0.86, 0.90), mi.a); }
    vec3 cd = mix(haut * vec3(0.86, 0.98, 1.0), bas, Fr); cd = mix(cd, vec3(0.42, 0.66, 0.70) * E * 0.318 * (0.45 + 0.5 * motif), clamp(mousse * 0.85, 0.0, 0.9)); o = vec4(cd, 0.985); return; }
  // ce qu'on voit à travers
  vec2 dv = (uVue * vec4(Nn.x, 0.0, Nn.z, 0.0)).xy * 0.34 * min(sous, 3.0) / max(dist, 2.5), uv2 = clamp(uv + dv, vec2(0.001), vec2(0.999)); float l2 = textureLod(tLoin, uv2, 0.0).r; if (l2 < moi) { uv2 = uv; l2 = loin; } float x = max(0.0, l2 - moi) * dist / moi; vec3 fond = textureLod(tScene, uv2, 0.0).rgb;
  vec3 abs_ = vec3(0.40, 0.072, 0.050) * (1.0 + uTourbe * 1.6), tr = exp(-abs_ * min(x, 60.0)), dif = uTeinte * (E * 0.32) * (1.0 - exp(-vec3(0.15, 0.13, 0.11) * min(x, 80.0)));
  float crete = clamp(vM.y - uNiveau, 0.0, 3.5), con = pow(max(dot(V, -normalize(uSoleil + Nn * 0.42)), 0.0), 3.0), sss = (con * smoothstep(0.25, 2.6, crete) * 0.95 + 0.05 * crete * pow(1.0 - nv, 2.0)) * (0.4 + 0.6 * ka); dif += vec3(0.02, 0.42, 0.34) * Ls * sss * 0.11;
  vec3 corps = fond * tr + dif;
  float ru = clamp(0.055 + 0.11 * smoothstep(20.0, 700.0, dist) + uPluie * 0.05, 0.0, 1.0), F = 0.02 + 0.98 * pow(1.0 - nv, 5.0) * mix(1.0, 0.72, smoothstep(100.0, 1500.0, dist)); vec3 R = reflect(-V, Nn); R.y = abs(R.y) + 0.004; R = normalize(R); vec3 re = reflet(R, 2.4 + ru * 9.0); if (dist < 420.0) { vec4 mi = miroir(vM, R, grain(gl_FragCoord.xy, uN)); re = mix(re, mi.rgb, mi.a); }
  vec3 Hh = normalize(uSoleil + V); float nh = max(dot(Nn, Hh), 0.0), nl = max(dot(Nn, uSoleil), 0.0), a2 = ru * ru; a2 = max(a2 * a2, 2e-5) + 0.00016 * smoothstep(30.0, 900.0, dist); float D = nh * nh * (a2 - 1.0) + 1.0; D = a2 / (3.14159 * D * D); float vis = 0.25 / max(mix(nv * nl, 0.5 * (nv + nl), 0.35), 0.02); vec3 brille = min(Ls * D * vis * nl * (0.02 + 0.98 * pow(1.0 - max(dot(Hh, V), 0.0), 5.0)), vec3(70.0));
  vec3 col = mix(corps, re, F) + brille; vec3 cm = vec3(0.80, 0.84, 0.86) * E * 0.318 * (0.62 + 0.55 * motif); col = mix(col, cm, clamp(mousse, 0.0, 0.96)); col = mix(texture(tScene, uv).rgb * mix(1.0, 0.72, smoothstep(0.0, 0.02, sous)), col, smoothstep(0.0, 0.16, film)); o = vec4(col, 1.0); }`;

export const ENTETE_EAU = EAU_F.slice(0, EAU_F.indexOf("// la coque du bateau à quai")).replace("uniform mat4 viewMatrix;", ""); // tout ce que la rivière partage avec la mer

export function creerEau(vagues, U) {
  const R = 210, S = 720, pos = new Float32Array((R * S + 1) * 3), esp = new Float32Array(R * S + 1), idx = []; const ray = (i) => 0.35 * (Math.exp(i * 0.0487) - 1) + i * 0.045;
  for (let i = 0; i < R; i++) for (let j = 0; j < S; j++) { const a = (j + (i & 1) * 0.5) / S * 2 * Math.PI, r = ray(i + 1), k = 1 + i * S + j; pos.set([Math.cos(a) * r, 0, Math.sin(a) * r], k * 3); esp[k] = Math.max(ray(i + 2) - r, r * 2 * Math.PI / S); }
  esp[0] = 0.05; for (let j = 0; j < S; j++) idx.push(0, 1 + ((j + 1) % S), 1 + j); for (let i = 0; i < R - 1; i++) for (let j = 0; j < S; j++) { const a = 1 + i * S + j, b = 1 + i * S + (j + 1) % S, c = 1 + (i + 1) * S + j, d = 1 + (i + 1) * S + (j + 1) % S; if (i & 1) idx.push(a, d, c, a, b, d); else idx.push(a, b, c, b, d, c); }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(pos, 3)); g.setAttribute("espace", new THREE.BufferAttribute(esp, 1)); g.setIndex(idx);
  // la texture d'écume : des bulles et des filaments
  const tE = image(512, 512, { wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, minFilter: THREE.LinearMipmapLinearFilter, generateMipmaps: true, anisotropy: 4, type: THREE.UnsignedByteType });
  const pE = new Passe(`precision highp float; in vec2 vUv; out vec4 o; vec2 h(vec2 p, float P) { p = mod(p, P); return fract(sin(vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3)))) * 43758.5453); }
    vec2 cel(vec2 x, float P) { x *= P; vec2 i = floor(x), f = fract(x); float a = 9.0, b = 9.0; for (int m = -1; m <= 1; m++) for (int n = -1; n <= 1; n++) { vec2 g = vec2(n, m), r = g + h(i + g, P) - f; float d = dot(r, r); if (d < a) { b = a; a = d; } else if (d < b) b = d; } return sqrt(vec2(a, b)); }
    void main() { vec2 w = vUv + 0.018 * vec2(cel(vUv + 0.3, 7.0).x, cel(vUv + 0.7, 7.0).x), a = cel(w, 9.0), b = cel(w + 0.37, 21.0), c = cel(w + 0.11, 52.0); float f = 0.52 * (1.0 - smoothstep(0.0, 0.34, a.y - a.x)) + 0.34 * (1.0 - smoothstep(0.0, 0.42, b.y - b.x)) + 0.24 * (1.0 - smoothstep(0.0, 0.5, c.y - c.x)) + 0.16 * (1.0 - a.x); o = vec4(vec3(clamp(f, 0.0, 1.0)), 1.0); }`);
  const u = { ...U, tD0: vagues.tD[0], tD1: vagues.tD[1], tD2: vagues.tD[2], tP0: vagues.tP[0], tP1: vagues.tP[1], tP2: vagues.tP[2], uL0: { value: L[0] }, uL1: { value: L[1] }, uL2: { value: L[2] }, uCentre: { value: new THREE.Vector2() }, tEcume: { value: tE.texture }, uTeinte: { value: new THREE.Color(0.012, 0.115, 0.150) }, uTourbe: { value: 0 }, uDessous: { value: 0 } };
  const m = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: EAU_V, fragmentShader: EAU_F.replace("uniform mat4 viewMatrix;", ""), uniforms: u, side: THREE.DoubleSide, toneMapped: false }), eau = new THREE.Mesh(g, m); eau.frustumCulled = false; eau.name = "eau"; let pret = false;
  return { eau, u, avancer(r, camera) { if (!pret) { pE.rendre(r, tE); pret = true; } u.uCentre.value.set(camera.position.x, camera.position.z); } };
}
