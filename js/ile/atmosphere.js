// LE CIEL : la vraie lumière du soleil dans l'air (Rayleigh, Mie, ozone), d'après la méthode de Sébastien Hillaire.
// Trois petites cartes calculées par la carte graphique : ce que l'air laisse passer, la lumière qui rebondit dans l'air, et le ciel vu d'ici.
import { THREE, Passe, image } from "./outils.js";

export const AIR = /* glsl */`
#define PI 3.14159265359
const float RG = 6360.0, RT_ = 6460.0;
uniform float uBrume;
void milieu(float h, out vec3 sR, out float sM, out vec3 ext) {
  float r = exp(-h / 8.0), m = exp(-h / 1.2) * uBrume, o = max(0.0, 1.0 - abs(h - 25.0) / 15.0);
  sR = vec3(5.802, 13.558, 33.1) * 1e-3 * r; sM = 3.996e-3 * m; ext = sR + 4.44e-3 * m + vec3(0.650, 1.881, 0.085) * 1e-3 * o;
}
float versSphere(float r, float mu, float R) { float d = r * r * (mu * mu - 1.0) + R * R; if (d < 0.0) return -1.0; d = sqrt(d); float a = -r * mu - d, b = -r * mu + d; return a > 0.0 ? a : b > 0.0 ? b : -1.0; }
vec2 uvPasse(float r, float mu) { float H = sqrt(RT_ * RT_ - RG * RG), rho = sqrt(max(0.0, r * r - RG * RG)), d = max(0.0, -r * mu + sqrt(max(0.0, r * r * (mu * mu - 1.0) + RT_ * RT_))), a = RT_ - r, b = rho + H; return vec2((d - a) / (b - a), rho / H); }
float phaseR(float c) { return 3.0 / (16.0 * PI) * (1.0 + c * c); }
float phaseM(float c, float g) { float g2 = g * g; return 3.0 / (8.0 * PI) * (1.0 - g2) * (1.0 + c * c) / ((2.0 + g2) * pow(1.0 + g2 - 2.0 * g * c, 1.5)); }
`;
// lire le ciel dans une direction (y vers le haut)
export const CIEL = /* glsl */`
uniform sampler2D tCiel; uniform vec3 uSoleil;
vec2 uvCiel(vec3 d) {
  float az = atan(d.x, d.z), azS = atan(uSoleil.x, uSoleil.z), l = asin(clamp(d.y, -1.0, 1.0));
  return vec2(fract((az - azS) / 6.28318531 + 0.5), 0.5 + 0.5 * sign(l) * sqrt(abs(l) / 1.57079633));
}
vec3 ciel(vec3 d) { return textureLod(tCiel, uvCiel(d), 0.0).rgb; }`;

export function creerAtmosphere() {
  // uAstre : la force et la teinte de l'astre qui éclaire (1 pour le soleil ; bien moins, et bleuté, pour la lune)
  const uAstre = { value: new THREE.Vector3(1, 1, 1) }, uBrume = { value: 1.0 }, uSoleil = { value: new THREE.Vector3(0.4, 0.5, 0.7).normalize() };
  const T = image(256, 64), M = image(32, 32), C = image(256, 144, { wrapS: THREE.RepeatWrapping });
  const pT = new Passe(`${AIR} in vec2 vUv; out vec4 o; void main() {
    float H = sqrt(RT_ * RT_ - RG * RG), rho = H * vUv.y, r = sqrt(rho * rho + RG * RG), a = RT_ - r, b = rho + H, d = a + vUv.x * (b - a), mu = d == 0.0 ? 1.0 : clamp((H * H - rho * rho - d * d) / (2.0 * r * d), -1.0, 1.0);
    vec3 s = vec3(0.0); float D = versSphere(r, mu, RT_), p = D / 40.0; for (int i = 0; i < 40; i++) { float t = (float(i) + 0.5) * p, h = sqrt(r * r + t * t + 2.0 * r * mu * t) - RG; vec3 sR, e; float sM; milieu(max(0.0, h), sR, sM, e); s += e * p; } o = vec4(exp(-s), 1.0); }`, { uBrume });
  const pM = new Passe(`${AIR} uniform sampler2D tT; in vec2 vUv; out vec4 o; void main() {
    float cs = vUv.x * 2.0 - 1.0, r = RG + max(0.002, vUv.y * (RT_ - RG)); vec3 S = vec3(sqrt(max(0.0, 1.0 - cs * cs)), cs, 0.0), L2 = vec3(0.0), F = vec3(0.0);
    for (int i = 0; i < 64; i++) { float a = (float(i) + 0.5) / 64.0, z = 1.0 - 2.0 * a, f = float(i) * 2.39996323; vec3 d = vec3(sqrt(1.0 - z * z) * cos(f), z, sqrt(1.0 - z * z) * sin(f));
      float sol = versSphere(r, d.y, RG), tm = sol > 0.0 ? sol : versSphere(r, d.y, RT_), p = tm / 20.0; vec3 t = vec3(1.0);
      for (int k = 0; k < 20; k++) { float x = (float(k) + 0.3) * p; vec3 q = vec3(0.0, r, 0.0) + d * x; float rq = length(q), c = dot(q, S) / rq; vec3 sR, e; float sM; milieu(max(0.0, rq - RG), sR, sM, e); vec3 se = exp(-e * p), sc = sR + sM, i1 = (sc - sc * se) / max(e, vec3(1e-7)); F += t * i1 / 64.0; vec3 v = versSphere(rq, c, RG) > 0.0 ? vec3(0.0) : texture(tT, uvPasse(rq, c)).rgb; L2 += t * i1 * v / (4.0 * PI) / 64.0; t *= se; }
      if (sol > 0.0) { vec3 q = vec3(0.0, r, 0.0) + d * sol; float c = dot(normalize(q), S); L2 += t * max(0.0, c) * 0.3 / PI * texture(tT, uvPasse(RG + 0.001, c)).rgb / 64.0; } }
    o = vec4(L2 / (1.0 - F), 1.0); }`, { uBrume, tT: { value: T.texture } });
  const pC = new Passe(`${AIR} uniform sampler2D tT, tM; uniform vec3 uSoleil, uAstre; uniform float uAlt; in vec2 vUv; out vec4 o; void main() {
    float v = vUv.y * 2.0 - 1.0, l = sign(v) * v * v * 1.57079633, az = (vUv.x - 0.5) * 6.28318531; vec3 d = vec3(sin(az) * cos(l), sin(l), cos(az) * cos(l)); float sy = uSoleil.y; vec3 S = vec3(0.0, sy, sqrt(max(0.0, 1.0 - sy * sy)));
    float r = RG + uAlt, sol = versSphere(r, d.y, RG), tm = sol > 0.0 ? sol : versSphere(r, d.y, RT_); vec3 t = vec3(1.0), L = vec3(0.0); float ct = dot(d, S), pr = phaseR(ct), pm = phaseM(ct, 0.8), av = 0.0;
    for (int i = 0; i < 40; i++) { float a = (float(i) + 1.0) / 40.0, x1 = tm * a * a, p = x1 - av, x = av + p * 0.4; av = x1; vec3 q = vec3(0.0, r, 0.0) + d * x; float rq = length(q), c = dot(q, S) / rq; vec3 sR, e; float sM; milieu(max(0.0, rq - RG), sR, sM, e); vec3 se = exp(-e * p);
      vec3 vs = versSphere(rq, c, RG) > 0.0 ? vec3(0.0) : texture(tT, uvPasse(rq, c)).rgb, ms = texture(tM, vec2(c * 0.5 + 0.5, clamp((rq - RG) / (RT_ - RG), 0.0, 1.0))).rgb;
      vec3 sc = vs * (sR * pr + sM * pm) + ms * (sR + sM); L += t * (sc - sc * se) / max(e, vec3(1e-7)); t *= se; }
    o = vec4(L * 22.0 * uAstre, 1.0); }`, { uBrume, uSoleil, uAstre, uAlt: { value: 0.02 }, tT: { value: T.texture }, tM: { value: M.texture } });
  let brume = -1, hs = 9, astre = -1;
  // la couleur du soleil arrivée au sol, calculée aussi ici (pour les lampes de three.js)
  const passeCPU = (sy, alt = 0.01) => { const r = 6360 + alt, mu = sy, D = -r * mu + Math.sqrt(r * r * (mu * mu - 1) + 6460 * 6460), n = 48, s = [0, 0, 0]; let a = 0; for (let i = 0; i < n; i++) { const b = (i + 1) / n, x1 = D * b * b, p = x1 - a, x = (a + x1) / 2; a = x1; const h = Math.max(0, Math.sqrt(r * r + x * x + 2 * r * mu * x) - 6360), R = Math.exp(-h / 8), m = Math.exp(-h / 1.2) * uBrume.value, o = Math.max(0, 1 - Math.abs(h - 25) / 15); [[5.802, 0.65], [13.558, 1.881], [33.1, 0.085]].forEach(([q, z], c) => { s[c] += (q * 1e-3 * R + 4.44e-3 * m + z * 1e-3 * o) * p; }); } return s.map((v) => Math.exp(-v)); };
  return {
    uBrume, uSoleil, uAstre, tCiel: { value: C.texture }, tPasse: { value: T.texture },
    couleurSoleil: (sy) => { const a = uAstre.value.toArray(); return passeCPU(Math.max(sy, 0.004)).map((v, i) => v * 22 * a[i]); },
    calculer(r) {
      if (uBrume.value !== brume) { pT.rendre(r, T); pM.rendre(r, M); }
      const a = uAstre.value.x + uAstre.value.y * 3 + uAstre.value.z * 7; if (uBrume.value !== brume || Math.abs(uSoleil.value.y - hs) > 1e-5 || a !== astre) { pC.rendre(r, C); hs = uSoleil.value.y; astre = a; } brume = uBrume.value;
    },
  };
}
