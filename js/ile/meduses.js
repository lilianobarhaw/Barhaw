// LES MÉDUSES : elles montent la nuit, sous la surface, et elles éclairent. Une seule forme pour toutes ; chacune a sa taille,
// sa couleur et son rythme. La transparence est faite au grain (une image cache ce que la suivante montre) : aucun tri à faire.
import { THREE, GRAIN } from "./outils.js";

const BRAS = 5, FILS = 16, HAUT = 26;
function forme() {
  const p = [], n = [], q = [], idx = []; // q : ce que c'est (0 cloche, 1 dessous, 2 bras, 3 fil), l'angle, la place le long, le côté
  const pose = (x, y, z, nx, ny, nz, a, b, c, d) => { p.push(x, y, z); n.push(nx, ny, nz); q.push(a, b, c, d); return p.length / 3 - 1; };
  // la cloche : dessus et dessous
  for (const s of [0, 1]) { const M = 22, N = 48, base = p.length / 3; for (let j = 0; j <= M; j++) { const v = j / M, an = v * 1.72, r = Math.sin(Math.min(an, 1.72)) * (s ? 0.93 : 1), y = Math.cos(an) * (s ? 0.62 : 0.80); for (let i = 0; i <= N; i++) { const u = i / N * 6.2831853, c = Math.cos(u), d = Math.sin(u); pose(c * r, y, d * r, c * Math.sin(an) * (s ? -1 : 1), Math.cos(an) * (s ? -1 : 1), d * Math.sin(an) * (s ? -1 : 1), s, u, v, 0); } } for (let j = 0; j < M; j++) for (let i = 0; i < N; i++) { const a = base + j * (N + 1) + i, b = a + N + 1; s ? idx.push(a, a + 1, b, b, a + 1, b + 1) : idx.push(a, b, a + 1, a + 1, b, b + 1); } }
  // les bras, larges et plissés, au milieu ; les fils, tout autour
  for (const [sorte, K] of [[2, BRAS], [3, FILS]]) for (let k = 0; k < K; k++) { const u = (k + 0.37 * (k % 3)) / K * 6.2831853, base = p.length / 3; for (let j = 0; j <= HAUT; j++) for (const c of [-1, 1]) pose(0, 0, 0, 0, 0, 1, sorte, u, j / HAUT, c); for (let j = 0; j < HAUT; j++) { const a = base + j * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); } }
  const g = new THREE.InstancedBufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(p, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(n, 3)); g.setAttribute("sorte", new THREE.Float32BufferAttribute(q, 4)); g.setIndex(idx); return g;
}

export function creerMeduses(lumiere, { n = 30, centre = [0, 160], etendue = [30, 24], fond = () => -20, haut = -1.6, tailles = [0.45, 1.8], sauf = () => false, teintes = [[0.18, 0.75, 1.0], [1.0, 0.26, 0.62], [0.55, 0.28, 1.0], [0.25, 1.0, 0.82]] } = {}) {
  const g = forme(), a = new Float32Array(n * 4), b = new Float32Array(n * 4); let s = 77; const h = () => { s = (s * 16807) % 2147483647; return s / 2147483647; }, liste = [];
  for (let i = 0; i < n; i++) { const e = tailles[0] + (tailles[1] - tailles[0]) * h() ** 2.2, c = teintes[Math.floor(h() * teintes.length)], o = { x: 0, y: 0, z: 0, e, ph: h() * 6.28, c }; for (let k = 0; k < 60; k++) { o.x = centre[0] + (h() * 2 - 1) * etendue[0]; o.z = centre[1] + (h() * 2 - 1) * etendue[1]; const b = fond(o.x, o.z) + 2.2 + e * 2.4; o.y = b + (haut - e - b) * h(); if (o.y > b && !sauf(o)) break; } liste.push(o); a.set([o.x, o.y, o.z, e], i * 4); b.set([...c, o.ph], i * 4); }
  g.setAttribute("ou", new THREE.InstancedBufferAttribute(a, 4)); g.setAttribute("quoi", new THREE.InstancedBufferAttribute(b, 4)); g.instanceCount = n;
  const u = { uT: { value: 0 }, uK: { value: 1 }, uN: lumiere.U.uN };
  const m = new THREE.ShaderMaterial({ side: THREE.DoubleSide, toneMapped: false, uniforms: u, vertexShader: /* glsl */`
    attribute vec4 sorte, ou, quoi; uniform float uT; varying vec3 vN, vV, vC; varying vec4 vS; varying float vB;
    void main() {
      float ph = quoi.w, w = 1.5 / sqrt(ou.w), T = uT * w + ph, bat = pow(0.5 + 0.5 * sin(T), 2.2), avance = sin(T - 0.9); vec3 q = position, N = normal; float v = sorte.z;
      if (sorte.x < 1.5) { // la cloche se ferme et s'ouvre ; le bord suit avec un temps de retard, et ondule
        float r = 0.5 + 0.5 * sin(T - v * 1.1); r = r * r; float k = 1.0 - 0.34 * r * v * v; q.xz *= k; q.y = q.y * (1.0 + 0.16 * bat) - 0.10 * r * v * v; float on = smoothstep(0.80, 1.0, v); q.xz *= 1.0 + on * 0.045 * sin(sorte.y * 16.0); q.y += on * 0.05 * sin(sorte.y * 16.0 + 1.0 + T);
      } else { // les bras et les fils traînent derrière, dans le courant
        float fil = step(2.5, sorte.x), L = mix(3.1, 5.2, fil) * (0.8 + 0.4 * fract(sorte.y * 7.13)), R = mix(0.16, 0.86 * (1.0 - 0.30 * bat), fil), larg = mix(0.17 * (1.0 - v * 0.75), 0.016 * (1.0 - v * 0.6), fil), f = sorte.y * 3.0;
        vec2 c = vec2(cos(sorte.y), sin(sorte.y)); float ond = v * v * (0.55 + 0.35 * fil); vec2 dl = vec2(sin(v * 5.0 - T * 1.3 + f), cos(v * 4.3 - T * 1.1 + f * 1.7)) * ond; q = vec3(c.x * R, mix(0.18, -0.10, fil), c.y * R); q.y -= v * L; q.xz += dl + c * 0.10 * sin(v * 9.0 - T * 2.0) * v; vec2 cote = vec2(-c.y, c.x); float pli = (1.0 - fil) * sin(v * 34.0 + f * 5.0 + sorte.w * 1.4) * 0.07; q.xz += (cote * sorte.w * larg + c * pli); N = normalize(vec3(c.x, 0.15, c.y)); }
      float pa = 0.30 * sin(uT * 0.13 + ph), pb = 0.30 * cos(uT * 0.11 + ph * 1.7); mat2 A = mat2(cos(pa), sin(pa), -sin(pa), cos(pa)), B = mat2(cos(pb), sin(pb), -sin(pb), cos(pb)); q.xy = A * q.xy; N.xy = A * N.xy; q.zy = B * q.zy; N.zy = B * N.zy;
      vec3 c = ou.xyz + vec3(sin(uT * 0.05 + ph) * 3.0, 1.6 * sin(uT * 0.08 + ph * 2.0) + 0.16 * ou.w * avance, cos(uT * 0.043 + ph * 1.3) * 3.0); vec4 M = vec4(c + q * ou.w, 1.0); vN = N; vV = cameraPosition - M.xyz; vC = quoi.rgb; vS = sorte; vB = bat; gl_Position = projectionMatrix * viewMatrix * M; }`, fragmentShader: /* glsl */`
    uniform float uK, uN; varying vec3 vN, vV, vC; varying vec4 vS; varying float vB; ${GRAIN}
    void main() {
      vec3 N = normalize(vN), V = normalize(vV); float f = 1.0 - abs(dot(N, V)), v = vS.z, a, l; vec3 c = vC, blanc = mix(vC, vec3(1.0), 0.55);
      if (vS.x < 1.5) { float ray = pow(0.5 + 0.5 * cos(vS.y * 8.0), 14.0) * smoothstep(0.10, 0.45, v), bord = smoothstep(0.86, 1.0, v), coeur = exp(-pow((v - 0.16) / 0.20, 2.0)) * (0.6 + 0.4 * cos(vS.y * 4.0)); a = 0.10 + 0.62 * pow(f, 2.2) + 0.30 * ray + 0.55 * bord + 0.42 * coeur; l = 0.20 + 1.5 * pow(f, 2.6) + 0.9 * ray + 1.8 * bord * (0.6 + 0.4 * sin(vS.y * 16.0)) + 1.9 * coeur; c = mix(vC, blanc, clamp(pow(f, 3.0) + coeur * 0.6, 0.0, 1.0)); if (vS.x > 0.5) { a *= 0.45; l *= 0.7; } }
      else if (vS.x < 2.5) { a = 0.62 * (1.0 - v * 0.85); l = 1.25 * (1.0 - v * 0.8) + 0.5 * abs(vS.w); c = blanc; }
      else { a = 0.75 * (1.0 - v * 0.8); float perle = smoothstep(0.80, 1.0, sin(v * 70.0)); l = 0.6 * (1.0 - v) + 1.7 * perle * (1.0 - v * 0.6); }
      l *= 0.75 + 0.55 * vB; if (grain(gl_FragCoord.xy, uN) > a) discard; gl_FragColor = vec4(c * l * uK, 1.0); }` });
  const maille = new THREE.Mesh(g, m); maille.frustumCulled = false; maille.name = "méduses";
  return { maille, u, liste, avancer(t) { u.uT.value = t; }, // où elles sont, pour leur lumière
    place(i, t) { const o = liste[i]; return { x: o.x + Math.sin(t * 0.05 + o.ph) * 3, y: o.y + 1.6 * Math.sin(t * 0.08 + o.ph * 2), z: o.z + Math.cos(t * 0.043 + o.ph * 1.3) * 3, c: o.c, e: o.e }; } };
}
