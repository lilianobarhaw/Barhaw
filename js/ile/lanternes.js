// LES LANTERNES VOLANTES : des petites montgolfières de papier qui montent de l'île, la nuit. Chacune, c'est quelqu'un de la commu.
// Tout bouge sur la carte graphique : une seule forme, dessinée autant de fois qu'il y a de monde.
import { THREE } from "./outils.js";

const PROFIL = [[0.30, 0], [0.335, 0.02], [0.40, 0.16], [0.475, 0.40], [0.515, 0.66], [0.50, 0.90], [0.425, 1.08], [0.29, 1.20], [0.13, 1.265], [0.0, 1.28]];

export function creerLanternes({ n = 240, U = {} } = {}) {
  const t0 = new THREE.LatheGeometry(PROFIL.map(([x, y]) => new THREE.Vector2(x, y)), 20), g = new THREE.InstancedBufferGeometry(); g.index = t0.index; for (const k of ["position", "normal"]) g.setAttribute(k, t0.attributes[k]);
  const s = new Float32Array(n * 4); let a = 20261229; const h = () => { a = (a * 16807) % 2147483647; return a / 2147483647; }; for (let i = 0; i < s.length; i++) s[i] = h();
  g.setAttribute("graine", new THREE.InstancedBufferAttribute(s, 4)); g.instanceCount = n;
  const u = { uT: { value: 0 }, uK: { value: 1 }, uDepart: { value: new THREE.Vector4(0, 6, 60, 60) }, uVol: { value: new THREE.Vector4(70, 150, 30, 0) }, uTaille: { value: 1.25 }, ...U };
  const m = new THREE.ShaderMaterial({ side: THREE.DoubleSide, toneMapped: false, uniforms: u, vertexShader: /* glsl */`
    attribute vec4 graine; uniform float uT, uTaille; uniform vec4 uDepart, uVol; varying vec3 vP, vN, vV; varying float vA, vF;
    void main() {
      float vie = uVol.x * mix(0.8, 1.35, graine.w), age = fract(graine.z + uT / vie), y = uVol.y * (age * 0.72 + age * age * 0.28), r = sqrt(graine.x) * uDepart.w, a = graine.y * 6.2831853, f = graine.w * 50.0;
      vec3 c = vec3(uDepart.x + cos(a) * r, uDepart.y + y, uDepart.z + sin(a) * r); c.xz += vec2(0.88, 0.47) * uVol.z * pow(age, 1.3) * mix(0.6, 1.5, graine.x) + vec2(sin(uT * 0.21 + f), cos(uT * 0.17 + f * 1.7)) * (0.6 + 3.0 * age);
      float px = sin(uT * 0.8 + f) * 0.10, pz = cos(uT * 0.66 + f * 2.1) * 0.10; vec3 q = position; q.xy = mat2(cos(pz), sin(pz), -sin(pz), cos(pz)) * q.xy; q.yz = mat2(cos(px), sin(px), -sin(px), cos(px)) * q.yz;
      float k = uTaille * mix(0.85, 1.25, graine.y) * smoothstep(0.0, 0.03, age); vP = position; vN = normal; vec4 w = vec4(c + q * k, 1.0); vV = cameraPosition - w.xyz; vA = smoothstep(1.0, 0.86, age) * smoothstep(0.0, 0.05, age); vF = 0.86 + 0.14 * sin(uT * (5.0 + 4.0 * graine.x) + f) * sin(uT * 3.1 + f * 1.3); gl_Position = projectionMatrix * viewMatrix * w; }`, fragmentShader: /* glsl */`
    uniform float uK; varying vec3 vP, vN, vV; varying float vA, vF;
    void main() {
      float h = vP.y / 1.28, an = atan(vP.z, vP.x), cote = abs(fract(an / 6.2831853 * 6.0) - 0.5) * 2.0, nerf = smoothstep(0.93, 1.0, cote), f = abs(dot(normalize(vN), normalize(vV)));
      float feu = exp(-pow((h - 0.10) / 0.34, 2.0)) * 1.25 + 0.30; vec3 c = mix(vec3(1.0, 0.24, 0.05), vec3(1.0, 0.62, 0.24), clamp(feu, 0.0, 1.0)); c *= feu * (0.72 + 0.28 * f) * (1.0 - 0.42 * nerf);
      if (!gl_FrontFacing) c = vec3(1.0, 0.70, 0.34) * (h < 0.25 ? 2.6 : 1.0); if (vP.y < 0.02) c *= 0.35; gl_FragColor = vec4(c * uK * vF * vA, 1.0); }` });
  const maille = new THREE.Mesh(g, m); maille.frustumCulled = false; maille.castShadow = false; maille.name = "lanternes volantes";
  return { maille, u, nombre(k) { g.instanceCount = Math.max(0, Math.min(n, Math.round(k))); }, avancer(t) { u.uT.value = t; } };
}
