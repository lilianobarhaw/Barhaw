// LE VOLCAN, vu par le sol et les falaises : la roche noire de cendre, les fissures qui rougeoient, la lueur de la lave sur les parois.
import { CRATERE as C } from "./etendue.js";
const v = (x) => x.toFixed(2);
export const VOLCAN = C ? /* glsl */`
uniform float uBraise; vec3 lueurVolcan = vec3(0.0);
float cratere(vec2 p) { return length(p - vec2(${v(C.x)}, ${v(C.z)})); }
float sec(vec2 p) { return step(cratere(p), ${v(C.r)}); }
// la cendre : tout le haut du cône, avec un bord déchiré, et des coulées anciennes qui descendent
float cendre(vec3 p, float n) { vec2 q = p.xz - vec2(${v(C.x)}, ${v(C.z)}); float d = length(q), a = atan(q.y, q.x), co = pow(0.5 + 0.5 * sin(a * 5.0 + sin(a * 3.0) * 1.7 + d * 0.035), 6.0); return smoothstep(62.0 + co * 46.0, 30.0 + co * 40.0, d + (n - 0.5) * 36.0) * smoothstep(5.0, 17.0, p.y + (n - 0.5) * 12.0); }
void noircir(vec3 p, vec3 n, float bruit, float creux, inout vec3 al, inout float ru) {
  float ce = cendre(p, bruit), d = cratere(p.xz); if (ce < 0.004) return; float li = dot(al, vec3(0.36, 0.44, 0.20)), rouille = smoothstep(0.52, 0.78, bruit) * smoothstep(40.0, 20.0, d);
  al = mix(al, mix(vec3(0.60, 0.55, 0.53), vec3(1.05, 0.50, 0.32), rouille * 0.55) * li * 0.40 + vec3(0.007, 0.006, 0.006), ce * 0.94); ru = mix(ru, 0.88, ce * 0.6);
  // près de la lave : ses reflets sur la paroi, et les fentes encore chaudes
  if (d < 26.0) { vec2 w = (p.xz - vec2(${v(C.x)}, ${v(C.z)})) / max(d, 0.1); float h = max(p.y - ${v(C.lave)}, 0.0), au = max(d - ${v(C.rl)}, 0.0), k = 1.0 / (1.0 + (h * h + au * au) * 0.055), face = clamp(0.5 - 0.5 * dot(n, normalize(vec3(w.x * (au + 3.0), h + 0.6, w.y * (au + 3.0)))), 0.0, 1.0);
    lueurVolcan = al * vec3(1.0, 0.27, 0.055) * uBraise * 34.0 * k * (0.15 + face * face * 1.5) * smoothstep(${v(C.r + 2.6)}, ${v(C.r - 0.6)}, d); lueurVolcan += vec3(1.0, 0.20, 0.03) * smoothstep(0.55, 0.16, creux) * smoothstep(3.4, 0.0, h) * step(d, ${v(C.r)}) * 4.2 * uBraise; }
}` : "";
export const uBraise = { value: 1 };
