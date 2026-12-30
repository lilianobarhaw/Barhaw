// LE VOLCAN, vu par le sol et les falaises : la roche noire de cendre, les fissures qui rougeoient, la lueur de la lave sur les parois.
import { CRATERE as C } from "./etendue.js";
const v = (x) => x.toFixed(2);
export const VOLCAN = C ? /* glsl */`
uniform float uBraise; vec3 lueurVolcan = vec3(0.0);
float cratere(vec2 p) { return length(p - vec2(${v(C.x)}, ${v(C.z)})); }
float sec(vec2 p) { return step(cratere(p), ${v(C.r)}); }
// des fentes de feu : elles courent sur la couronne et au départ des vieilles coulées
float hv(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); } float bv(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hv(i), hv(i + vec2(1, 0)), f.x), mix(hv(i + vec2(0, 1)), hv(i + vec2(1, 1)), f.x), f.y); }
float fentes(vec2 q, float d) {
  float ou = smoothstep(0.48, 0.70, bv(q * 0.17 + 3.0)) * smoothstep(47.0, 30.0, d); if (ou < 0.01) return 0.0;
  vec2 p = q * 0.40 + (vec2(bv(q * 0.9), bv(q * 0.9 + 9.0)) - 0.5) * 0.60 + (vec2(bv(q * 3.3), bv(q * 3.3 + 5.0)) - 0.5) * 0.17, n = floor(p), f = p - n, mr = vec2(0.0), mg = vec2(0.0); float m = 9.0, b = 9.0;
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) { vec2 g = vec2(i, j), r = g + vec2(hv(n + g), hv(n + g + 37.0)) - f; float e = dot(r, r); if (e < m) { m = e; mr = r; mg = g; } }
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) { vec2 g = mg + vec2(i, j), r = g + vec2(hv(n + g), hv(n + g + 37.0)) - f; if (dot(mr - r, mr - r) > 1e-4) b = min(b, dot(0.5 * (mr + r), normalize(r - mr))); }
  float l = 0.010 + 0.060 * bv(q * 0.55 + 21.0) * ou; return smoothstep(l, l * 0.12, b) * ou * smoothstep(0.22, 0.60, bv(q * 0.37 + 50.0)); }
// la cendre : tout le haut du cône, avec un bord déchiré, et des coulées anciennes qui descendent
float cendre(vec3 p, float n) { vec2 q = p.xz - vec2(${v(C.x)}, ${v(C.z)}); float d = length(q), a = atan(q.y, q.x), co = pow(0.5 + 0.5 * sin(a * 5.0 + sin(a * 3.0) * 1.7 + d * 0.035), 6.0); return smoothstep(62.0 + co * 46.0, 30.0 + co * 40.0, d + (n - 0.5) * 36.0) * smoothstep(5.0, 17.0, p.y + (n - 0.5) * 12.0); }
void noircir(vec3 p, vec3 n, float bruit, float creux, inout vec3 al, inout float ru) {
  float ce = cendre(p, bruit), d = cratere(p.xz); if (ce < 0.004) return; float li = dot(al, vec3(0.36, 0.44, 0.20)), rouille = smoothstep(0.52, 0.78, bruit) * smoothstep(40.0, 20.0, d);
  al = mix(al, mix(vec3(0.60, 0.55, 0.53), vec3(1.05, 0.50, 0.32), rouille * 0.55) * li * 0.40 + vec3(0.007, 0.006, 0.006), ce * 0.94); ru = mix(ru, 0.88, ce * 0.6);
  if (d > 16.0 && d < 47.0 && n.y > 0.45) { float f = fentes(p.xz - vec2(${v(C.x)}, ${v(C.z)}), d) * smoothstep(16.5, 19.0, d); lueurVolcan += vec3(1.0, 0.20, 0.028) * (f * f * 5.5 + f * 0.35) * uBraise; al *= 1.0 - 0.6 * min(1.0, f * 1.5); }
  // près de la lave : ses reflets sur la paroi, et les fentes encore chaudes
  if (d < 26.0) { vec2 w = (p.xz - vec2(${v(C.x)}, ${v(C.z)})) / max(d, 0.1); float h = max(p.y - ${v(C.lave)}, 0.0), au = max(d - ${v(C.rl)}, 0.0), k = 1.0 / (1.0 + (h * h + au * au) * 0.055), face = clamp(0.5 - 0.5 * dot(n, normalize(vec3(w.x * (au + 3.0), h + 0.6, w.y * (au + 3.0)))), 0.0, 1.0);
    lueurVolcan += al * vec3(1.0, 0.27, 0.055) * uBraise * 34.0 * k * (0.15 + face * face * 1.5) * smoothstep(${v(C.r + 2.6)}, ${v(C.r - 0.6)}, d); lueurVolcan += vec3(1.0, 0.20, 0.03) * smoothstep(0.55, 0.16, creux) * smoothstep(3.4, 0.0, h) * step(d, ${v(C.r)}) * 4.2 * uBraise; }
}` : "";
export const uBraise = { value: 1 };
