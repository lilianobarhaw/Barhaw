// LE MONDE (l'accueil de la VF 1.0) : la vie. Les fumées des cheminées, les pinceaux du phare, les feux d'artifice, les barques à
// lanterne des visiteurs, les chats sur les lettres. Tout est calculé par la carte graphique à partir de l'heure : ici, on ne fait
// que poser les choses.
import * as THREE from "./three-r170.module.min.js";
import { avecCommuns, COMMUNS } from "./monde-matieres.js";

const carre = (n) => {
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  g.instanceCount = n;
  return g;
};
const hasard = (g) => () => { g = (g * 16807) % 2147483647; return (g - 1) / 2147483646; };

// ---------- les fumées : quelques bouffées par cheminée, qui montent, s'étalent et s'effacent ----------
export function creerFumees(communs, bruit, sources, { par = 6 } = {}) {
  const n = sources.length * par, geo = carre(n), lieu = new Float32Array(n * 4), vie = new Float32Array(n * 4), R = hasard(4127);
  sources.forEach((s, k) => {
    const cap = s.cap ?? 0.35, force = s.force ?? 0.5, dep = R();
    for (let j = 0; j < par; j++) { lieu.set([s.x, s.y, s.z, s.g], (k * par + j) * 4); vie.set([dep + (j + R() * 0.4) / par, Math.cos(cap) * force, -Math.sin(cap) * force, R() * 6.28], (k * par + j) * 4); }
  });
  geo.setAttribute("lieu", new THREE.InstancedBufferAttribute(lieu, 4)); geo.setAttribute("vie", new THREE.InstancedBufferAttribute(vie, 4));
  const m = new THREE.Mesh(geo, new THREE.ShaderMaterial({
    uniforms: avecCommuns(communs, { uBruit: { value: bruit } }), transparent: true, depthWrite: false,
    vertexShader: `attribute vec4 lieu, vie; uniform float uTemps; varying vec2 vQ, vB; varying float vA, vAge; varying vec3 vP;
      void main() { float age = fract(uTemps * 0.07 + vie.x); vAge = age; vQ = position.xy; vB = vec2(vie.w, vie.x);
        vec3 p = lieu.xyz + vec3(vie.y * age * (0.4 + age) * 2.4 + sin(age * 7.0 + vie.w) * 0.1, age * 2.6, vie.z * age * (0.4 + age) * 2.4) * lieu.w * 2.0; vP = p;
        float an = vie.w + age * 1.2, r = lieu.w * (0.34 + 1.35 * age); vec4 v = viewMatrix * vec4(p, 1.0);
        v.xy += mat2(cos(an), sin(an), -sin(an), cos(an)) * position.xy * r;
        vA = smoothstep(0.0, 0.1, age) * pow(1.0 - age, 1.5); gl_Position = projectionMatrix * v; }`,
    fragmentShader: `${COMMUNS} uniform sampler2D uBruit; varying vec2 vQ, vB; varying float vA, vAge; varying vec3 vP;
      void main() { float g = texture2D(uBruit, vQ * 0.13 + vB).r; float a = smoothstep(1.0, 0.1, length(vQ) + (g - 0.5) * 0.9) * vA * 0.42; if (a < 0.004) discard;
        vec3 nuit = uAmbHaut * 0.95 + uAstre * 0.14 + vec3(1.0, 0.42, 0.14) * exp(-vAge * 10.0) * 0.45 + enseigne(vP, vec3(0.0, -1.0, 0.0)) * 0.6 + uFeux * 0.5;
        gl_FragColor = vec4(brume(mix(vec3(0.95, 0.97, 1.0), nuit, uNuit), vP), a); }`,
  }));
  m.frustumCulled = false; m.renderOrder = 5;
  return m;
}

// ---------- le phare : deux pinceaux de lumière dans l'air humide, et l'éclair quand ils passent sur nous ----------
export function creerFaisceau(communs, bruit, { x, y, z, long = 150, large = 7.5 }) {
  const g = new THREE.Group(), pos = [], ix = [], T = 14, S = 18;
  for (let i = 0; i <= T; i++) for (let j = 0; j <= S; j++) { const a = (j / S) * Math.PI * 2; pos.push(Math.pow(i / T, 1.6), Math.cos(a), Math.sin(a)); }
  for (let i = 0; i < T; i++) for (let j = 0; j < S; j++) { const a = i * (S + 1) + j, b = a + S + 1; ix.push(a, b, a + 1, a + 1, b, b + 1); }
  const uniforms = avecCommuns(communs, { uBruit: { value: bruit }, uLieu: { value: new THREE.Vector3(x, y, z) }, uLong: { value: long }, uLarge: { value: large }, uSens: { value: 1 } });
  for (const sens of [1, -1]) {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(pos), 3)); geo.setIndex(ix);
    const m = new THREE.Mesh(geo, new THREE.ShaderMaterial({
      uniforms: { ...uniforms, uSens: { value: sens } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      vertexShader: `uniform vec3 uLieu; uniform vec4 uPhare; uniform float uLong, uLarge, uSens; varying float vT; varying vec3 vP, vN;
        void main() { vec3 d = normalize(vec3(cos(uPhare.z) * uSens, -0.045, sin(uPhare.z) * uSens)), h = vec3(0.0, 1.0, 0.0), c = normalize(cross(d, h)); h = cross(c, d);
          vT = position.x; vN = c * position.y + h * position.z; vP = uLieu + d * vT * uLong + vN * (0.35 + uLarge * vT); gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.0); }`,
      fragmentShader: `${COMMUNS} uniform sampler2D uBruit; uniform float uSens; varying float vT; varying vec3 vP, vN;
        void main() { float bord = pow(abs(dot(normalize(vN), normalize(cameraPosition - vP))), 2.4);
          float n = texture2D(uBruit, vP.xz * 0.011 + vec2(uTemps * 0.004, vP.y * 0.02)).r * 0.7 + texture2D(uBruit, vP.xy * 0.03 - uTemps * 0.006).g * 0.3;
          float a = bord * exp(-vT * 3.4) * smoothstep(1.0, 0.7, vT) * smoothstep(0.0, 0.012, vT) * (0.45 + 0.9 * n) * (uSens > 0.0 ? 1.0 : 0.6);
          gl_FragColor = vec4(uPhareCoul * a * uPhare.w * 0.62 * uNuit, 1.0); }`,
    }));
    m.frustumCulled = false; m.renderOrder = 7; g.add(m);
  }
  // le feu lui-même : un halo, et l'éclair quand le pinceau regarde la caméra
  const h = new THREE.Mesh(carre(1), new THREE.ShaderMaterial({
    uniforms, transparent: true, depthWrite: false, depthTest: true, blending: THREE.AdditiveBlending,
    vertexShader: `uniform vec3 uLieu; uniform vec4 uPhare; varying vec2 vQ; varying float vE;
      void main() { vQ = position.xy; vec3 v = normalize(cameraPosition - uLieu); vec2 d = vec2(cos(uPhare.z), sin(uPhare.z)); float al = dot(normalize(v.xz), d);
        vE = pow(max(al, 0.0), 90.0) + pow(max(-al, 0.0), 90.0) * 0.5; vec4 w = viewMatrix * vec4(uLieu, 1.0); w.xy += position.xy * (3.2 + vE * 16.0); w.z += 2.2; gl_Position = projectionMatrix * w; }`,
    fragmentShader: `${COMMUNS} varying vec2 vQ; varying float vE;
      void main() { float d = length(vQ); if (d > 1.0) discard; float rais = pow(max(0.0, 1.0 - abs(vQ.y) * 9.0), 3.0) * pow(1.0 - abs(vQ.x), 3.0);
        gl_FragColor = vec4(uPhareCoul * uPhare.w * uNuit * ((pow(1.0 - d, 3.0) * 0.6 + pow(1.0 - d, 14.0) * 3.0) * (0.7 + vE * 1.6) + rais * vE * 1.4), 1.0); }`,
  }));
  h.frustumCulled = false; h.renderOrder = 7; g.add(h);
  return g;
}

// ---------- les feux d'artifice : une fusée monte, puis la fleur s'ouvre ; la lumière tombe sur les îles et sur l'eau ----------
const FUSEES = 14, GRAINS = 170, MONTEE = 1.25, VIE = 3.4;
export const TEINTES_FEU = [[1, 0.2, 0.46], [0.5, 0.16, 1], [1, 0.62, 0.16], [0.12, 0.85, 0.74], [1, 0.42, 0.62], [0.75, 0.82, 1]];
export function creerFeux(communs) {
  const N = FUSEES * GRAINS, dir = new Float32Array(N * 4), lieu = new Float32Array(N * 4), teinte = new Float32Array(N * 3), num = new Float32Array(N);
  lieu.fill(-99);
  for (let i = 0; i < N; i++) num[i] = i % GRAINS;
  const geo = new THREE.BufferGeometry(), aD = new THREE.BufferAttribute(dir, 4), aL = new THREE.BufferAttribute(lieu, 4), aT = new THREE.BufferAttribute(teinte, 3);
  geo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(N * 3), 3)); geo.setAttribute("dir", aD); geo.setAttribute("lieu", aL); geo.setAttribute("teinte", aT); geo.setAttribute("num", new THREE.BufferAttribute(num, 1));
  const uPx = { value: 900 };
  const m = new THREE.Points(geo, new THREE.ShaderMaterial({
    uniforms: avecCommuns(communs, { uPx }), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    // lieu : le centre de la fleur et l'heure du départ ; dir : où part chaque grain, et sa lourdeur
    vertexShader: `attribute vec4 dir, lieu; attribute vec3 teinte; attribute float num; uniform float uTemps, uPx; varying vec3 vC;
      void main() { float age = uTemps - lieu.w; vec3 p = lieu.xyz; float f = 0.0, taille = 0.34;
        if (age < 0.0 || age > ${(MONTEE + VIE).toFixed(2)}) { gl_Position = vec4(0.0, 0.0, 2.0, 1.0); gl_PointSize = 1.0; vC = vec3(0.0); return; }
        if (age < ${MONTEE.toFixed(2)}) { // la montée : la tête et sa traîne d'étincelles
          float t = age / ${MONTEE.toFixed(2)} - num * 0.0035; float m = 1.0 - pow(1.0 - clamp(t, 0.0, 1.0), 2.2); p.y = mix(0.4, lieu.y, m); p.x += sin(num * 12.9) * num * 0.0022; p.z += cos(num * 7.7) * num * 0.0022;
          f = num < 46.0 && t > 0.0 ? 3.2 * exp(-num * 0.1) : 0.0; vC = vec3(1.0, 0.66, 0.34) * f; taille = 0.26;
        } else { float a = age - ${MONTEE.toFixed(2)}; float k = 1.7; p += dir.xyz * (1.0 - exp(-a * k)) / k; p.y -= dir.w * a * a * 0.9;
          float fin = smoothstep(${VIE.toFixed(2)}, ${(VIE * 0.35).toFixed(2)}, a); float scint = 0.62 + 0.38 * sin(uTemps * 22.0 + num * 5.7) * smoothstep(0.7, 1.7, a);
          f = fin * scint * (1.0 + 7.0 * exp(-a * 5.0)) * 2.1; vC = mix(teinte, vec3(1.0), exp(-a * 6.0) * 0.8) * f; taille = 0.42 * (0.55 + 0.45 * fin); }
        vec4 v = viewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * v; gl_PointSize = clamp(taille * projectionMatrix[1][1] * uPx / max(-v.z, 1.0), 1.4, 26.0); }`,
    fragmentShader: "varying vec3 vC; void main() { float d = length(gl_PointCoord - 0.5) * 2.0; if (d > 1.0) discard; gl_FragColor = vec4(vC * (pow(1.0 - d, 2.0) + 0.5 * step(d, 0.35)), 1.0); }",
  }));
  m.frustumCulled = false; m.renderOrder = 8;
  let suivante = 0; const actives = [], R = hasard(90211);
  function lancer(t, { x, y, z, teinte: c = TEINTES_FEU[Math.floor(R() * TEINTES_FEU.length)], seconde = null, forme = "boule", force = 1 } = {}) {
    const k = suivante++ % FUSEES, c2 = seconde || c;
    for (let i = 0; i < GRAINS; i++) {
      const j = k * GRAINS + i; let a = R() * 6.2832, b = Math.acos(2 * R() - 1), v = 11.5 * (0.86 + R() * 0.2), dx = Math.sin(b) * Math.cos(a), dy = Math.cos(b), dz = Math.sin(b) * Math.sin(a), lourd = 0.9;
      if (forme === "anneau") { a = (i / GRAINS) * 6.2832; dx = Math.cos(a); dy = Math.sin(a) * 0.42; dz = Math.sin(a) * 0.9; v = i % 5 ? 12.5 : 6; }
      else if (forme === "palmier") { v = 5 + R() * 9; dy = Math.abs(dy) * 0.8 + 0.25; lourd = 2.3; }
      else if (forme === "coeur") { a = (i / GRAINS) * 6.2832; dx = (16 * Math.sin(a) ** 3) / 16; dy = (13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a)) / 16; dz = (R() - 0.5) * 0.08; v = 11; lourd = 0.6; }
      v *= force;
      dir.set([dx * v, dy * v, dz * v, lourd], j * 4); lieu.set([x, y, z, t], j * 4); teinte.set(i % 3 ? c : c2, j * 3);
    }
    for (const at of [aD, aL, aT]) at.needsUpdate = true;
    actives.push({ t: t + MONTEE, c });
  }
  // la lumière que toutes les fleurs donnent à la scène, en ce moment
  const lum = communs.uFeux.value;
  function lumiere(t) {
    lum.setRGB(0, 0, 0);
    for (let i = actives.length - 1; i >= 0; i--) { const a = t - actives[i].t; if (a > VIE) { actives.splice(i, 1); continue; } if (a < 0) continue; const f = Math.exp(-a * 2.6) * 0.75; lum.r += actives[i].c[0] * f; lum.g += actives[i].c[1] * f; lum.b += actives[i].c[2] * f; }
    m.visible = actives.length > 0;
  }
  return { maille: m, lancer, lumiere, uPx };
}

// ---------- les barques à lanterne : une par visiteur, sur la même mer ----------
export const MAX_BARQUES = 160;
export function creerBarques(communs, { racine, atlas }, { eau, e = 1.5 }) {
  const n = MAX_BARQUES, corps = [], g = new THREE.Group(), M = new THREE.Matrix4(), q = new THREE.Quaternion(), P = new THREE.Vector3(), E = new THREE.Vector3(1, 1, 1), eul = new THREE.Euler(0, 0, 0, "YXZ");
  const teintes = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3);
  const lanterne = new THREE.Vector3();
  racine.updateMatrixWorld(true);
  racine.traverse((m) => {
    if (!m.isMesh) return;
    const nom = m.userData.matiere, geo = m.geometry.clone(); geo.applyMatrix4(m.matrixWorld);
    if (!geo.attributes.normal) geo.computeVertexNormals();
    geo.setAttribute("teinte", teintes);
    if (nom === "lumiere") { geo.computeBoundingSphere(); lanterne.copy(geo.boundingSphere.center); }
    corps.push([nom, geo]);
  });
  const uL = { value: lanterne };
  for (const [nom, geo] of corps) {
    const genre = nom.startsWith("atlas") ? 0 : nom === "lumiere" ? 2 : 1;
    const mat = new THREE.ShaderMaterial({
      uniforms: avecCommuns(communs, { uAtlas: { value: atlas }, uLanterne: uL }), defines: { GENRE: genre },
      vertexShader: `attribute vec3 teinte; uniform vec3 uLanterne; varying vec2 vUv; varying vec3 vP, vN, vT; varying float vL;
        void main() { vUv = uv; vT = teinte; vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.0); vP = w.xyz; vN = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * normal);
          vec3 l = uLanterne - position; float d = length(l); vL = (0.35 + 0.65 * max(dot(normalize(normal), l / d), 0.0)) / (0.25 + d * d * 3.4); gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: `${COMMUNS} uniform sampler2D uAtlas; varying vec2 vUv; varying vec3 vP, vN, vT; varying float vL;
        void main() { vec3 N = normalize(vN);
          #if GENRE == 2
            vec3 c = mix(vT * 0.9 + 0.3, (vT * 0.8 + 0.2) * 6.5 * (0.9 + 0.1 * sin(uTemps * 5.0 + vP.x * 3.0)), uNuit);
          #else
            #if GENRE == 0
              vec3 b = texture2D(uAtlas, vUv).rgb;
            #else
              vec3 b = vT * 0.8;
            #endif
            vec3 c = mix(b * (mix(uAmbHaut * 0.5 + uAstre * 0.42, vec3(1.18), 0.45)), b * (mix(uAmbBas, uAmbHaut, N.y * 0.5 + 0.5) + uAstre * max(dot(N, uAstreDir), 0.0) * 0.6 + vT * vec3(1.0, 0.8, 0.7) * vL * 1.5 + uFeux * 0.6 + enseigne(vP, N)), uNuit);
          #endif
          gl_FragColor = vec4(brume(c, vP), 1.0); }`,
    });
    const im = new THREE.InstancedMesh(geo, mat, n); im.frustumCulled = false; im.count = 0; im.instanceMatrix.setUsage(THREE.DynamicDrawUsage); g.add(im);
  }
  const E1 = { y: 0, px: 0, pz: 0 }, v = new THREE.Vector3();
  // liste : [{ x, z, cap, teinte: [r, v, b], e, salut }] ; halos : le maillage de creerHalos (monde-matieres.js)
  function poser(liste, s, halos) {
    const nb = Math.min(n, liste.length);
    for (let k = 0; k < nb; k++) {
      const b = liste[k], ech = e * (b.e || 1);
      eau(b.x, b.z, s, E1);
      const c = Math.cos(b.cap), si = Math.sin(b.cap), avant = E1.px * c - E1.pz * si, cote = E1.px * si + E1.pz * c;
      eul.set(-cote * 0.7 + Math.sin(s * 1.1 + b.ph) * 0.05, b.cap, Math.atan(avant) * 0.8 + Math.sin(s * 0.9 + b.ph * 2) * 0.04);
      q.setFromEuler(eul); P.set(b.x, E1.y + 0.05, b.z); E.setScalar(ech); M.compose(P, q, E);
      for (const im of g.children) im.setMatrixAt(k, M);
      teintes.setXYZ(k, b.teinte[0], b.teinte[1], b.teinte[2]);
      v.copy(lanterne).applyMatrix4(M); b.lx = v.x; b.ly = v.y; b.lz = v.z;
      if (halos) { const f = 1 + (b.salut > 0 ? Math.sin(Math.min(1, b.salut) * Math.PI) * 2.2 : 0); halos.userData.lieu.set([v.x, v.y, v.z, 1.5 * (b.e || 1) * f], k * 4); halos.userData.teinte.set([b.teinte[0] * 0.95, b.teinte[1] * 0.85, b.teinte[2] * 0.85], k * 3); }
    }
    for (const im of g.children) { im.count = nb; im.instanceMatrix.needsUpdate = true; }
    teintes.needsUpdate = true;
    if (halos) { halos.geometry.instanceCount = nb; halos.userData.maj(); }
  }
  return { groupe: g, poser };
}
