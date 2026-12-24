// LE MONDE, À NOËL (du 24 au 27 décembre 2026) : la neige qui tombe sur la mer, et le cadeau du père Barhaw qui flotte devant
// l'enseigne. (La neige posée sur les toits, les îles et les lettres est dans les matières : js/monde-matieres.js, « neiger ».)
import * as THREE from "./three-r170.module.min.js";
import { avecCommuns, COMMUNS, matiereUnie, matiereLumiere } from "./monde-matieres.js";

const hasard = (g) => () => { g = (g * 16807) % 2147483647; return (g - 1) / 2147483646; };
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const borne = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));

// ---------- la neige : une boîte de flocons qui suit la caméra ; celui qui sort d'un côté rentre de l'autre ----------
const BOITE = [84, 40, 84];
export function creerNeige(communs, { nombre = 1600, uPx }) {
  const R = hasard(24122), pos = new Float32Array(nombre * 3), graine = new Float32Array(nombre * 4);
  for (let i = 0; i < nombre; i++) { pos.set([R() * BOITE[0], R() * BOITE[1], R() * BOITE[2]], i * 3); graine.set([R() ** 2.4, R(), R() * 6.283, R()], i * 4); }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(pos, 3)); geo.setAttribute("graine", new THREE.BufferAttribute(graine, 4));
  const uForce = { value: 0 }, uAvant = { value: V(0, 0, -1) };
  const m = new THREE.Points(geo, new THREE.ShaderMaterial({
    uniforms: avecCommuns(communs, { uPx, uForce, uAvant }), transparent: true, depthWrite: false,
    vertexShader: `attribute vec4 graine; uniform float uTemps, uPx, uForce; uniform vec3 uAvant; varying float vA, vFlou; varying vec3 vP;
      void main() {
        const vec3 B = vec3(${BOITE.map((x) => x.toFixed(1)).join(", ")}); vec3 p = position; float t = uTemps;
        p.y -= t * (1.5 + graine.y * 1.7 + graine.x * 1.2);
        p.x += t * 1.25 + sin(t * (0.45 + graine.y * 0.8) + graine.z) * (0.5 + graine.w);
        p.z += t * 0.4 + cos(t * (0.35 + graine.w * 0.7) + graine.z * 1.7) * 0.8;
        vec3 c = cameraPosition + uAvant * 30.0; p = c + mod(p - c + B * 0.5, B) - B * 0.5; vP = p;
        vec4 v = viewMatrix * vec4(p, 1.0); float d = max(-v.z, 0.01);
        float r = 0.055 + graine.x * 0.13, px = r * projectionMatrix[1][1] * uPx * 2.0 / d; // en pixels
        vFlou = smoothstep(9.0, 3.0, d);                                                   // tout près, le flocon est flou
        vA = uForce * smoothstep(1.4, 5.0, d) * smoothstep(1.0, 0.72, length((p - c) / (B * 0.5) * vec3(1.0, 0.6, 1.0))) * smoothstep(-0.2, 0.7, p.y) * min(1.0, px / 1.7) * mix(0.92, 0.4, vFlou);
        gl_PointSize = clamp(px * (1.0 + vFlou * 0.8), 1.7, 34.0); gl_Position = projectionMatrix * v; if (vA < 0.004) gl_Position = vec4(0.0, 0.0, 2.0, 1.0);
      }`,
    fragmentShader: `${COMMUNS} varying float vA, vFlou; varying vec3 vP;
      void main() { float d = length(gl_PointCoord - 0.5) * 2.0; if (d > 1.0) discard;
        vec3 nuit = uAmbHaut * 0.9 + uAstre * 0.6 + vec3(0.42, 0.45, 0.54) + enseigne(vP, normalize(cameraPosition - vP)) * 1.3 + uFeux * 1.1;
        gl_FragColor = vec4(mix(vec3(0.98, 0.99, 1.0), nuit, uNuit), vA * smoothstep(1.0, mix(0.35, 0.0, vFlou), d)); }`,
  }));
  m.frustumCulled = false; m.renderOrder = 9;
  const vers = V(0, 0, -1);
  return {
    maille: m,
    // elle arrive doucement, et sa boîte reste devant la caméra
    suivre(camera, dt) { uForce.value += (1 - uForce.value) * (1 - Math.exp(-dt * 0.9)); camera.getWorldDirection(vers); vers.y = 0; uAvant.value.copy(vers.normalize()); },
    net() { uForce.value = 1; },
  };
}

// ---------- la neige posée sur les lettres géantes : une corniche le long de chaque bord du haut, avec ses coulures. Les bords ont
// été relevés une fois sur le modèle (des rayons lancés d'en haut, tous les 0,17) : par lettre, des morceaux [x de départ, puis
// hauteur, bord avant, bord arrière…], en centièmes ----------
const BORDS = [[[-1517,632,159,131,636,229,117,645,257,117,650,257,117,652,257,117,648,243,187],[-1415,363,271,257,344,257,257,345,257,257],[-1364,636,229,89,643,229,89,647,229,89,652,215,75,654,215,75,654,215,75,655,215,75,654,201,61,653,201,61,650,201,61,644,187,47,637,187,47,628,187,89,607,187,159]],[[-1036,351,156,16,369,156,16,360,156,16,355,156,16,354,142,86],[-917,650,142,2,654,142,2,655,142,2,650,128,2,638,128,86,620,128,-12,630,128,-12,643,128,-12],[-781,346,142,128,360,142,128,345,142,128,364,142,128]],[[-590,642,97,-43,651,97,-43,653,97,-43,652,97,-43,646,83,-43,638,83,-43,624,83,83,631,83,83,642,83,69,649,83,69,653,83,69,654,83,69,655,83,69,654,83,-57,654,83,-57,653,83,-57,651,83,-57],[-301,495,97,83,510,97,83,495,97,83,514,97,83]],[[-119,650,60,-66,657,60,-66,659,60,-66],[-68,350,88,74,349,88,74,349,88,74],[-17,657,60,60,641,74,-66,651,74,-66,655,74,-66,655,74,-66,651,74,-66],[119,642,74,-66,651,74,-66,653,74,-66,651,74,-66,646,74,-66],[204,492,88,88,492,88,88,491,88,88],[255,644,74,-66,650,74,-66,650,74,-66,648,74,-66,636,74,-66]],[[385,363,79,-61,355,79,-61,350,79,-61,347,79,-47],[470,640,93,79,651,93,-47,654,93,-47,652,93,-47,644,93,37,631,93,-47,615,93,-47],[589,421,121,107,421,121,107,421,121,121,440,121,121]],[[826,654,118,76,659,118,6,658,118,-8],[928,350,160,146,349,160,160,368,174,160],[979,656,146,6,655,146,20,644,160,20],[1098,650,174,104,655,174,34,654,174,48,647,188,48],[1166,513,216,202,494,216,202,494,216,202],[1217,652,202,62,653,202,62,651,202,62,641,202,76],[1353,648,230,160,652,230,90,649,230,90],[1421,617,244,104,628,244,104,640,244,104,647,244,118,650,258,118,642,258,118,637,188,118]]];
const PAS_BORD = 0.17;
export function creerCorniches(communs, { teintes, allume }) {
  return BORDS.map((morceaux, k) => {
    const pos = [], ix = [], R = hasard(911 + k * 37);
    for (const [x0, ...v] of morceaux) {
      const n = v.length / 3, pt = (i) => { const j = borne(i, 0, n - 1) * 3; return [v[j] / 100, v[j + 1] / 100, v[j + 2] / 100]; }, FIN = 4, m = (n - 1) * FIN, coul = Array.from({ length: n + 1 }, () => R() ** 2.6 * 0.42), dos = Array.from({ length: n + 1 }, () => 0.8 + R() * 0.5), d0 = pos.length / 3, M = 8;
      for (let i = 0; i <= m; i++) {
        const u = i / FIN, a = Math.floor(u), f = u - a, s = f * f * (3 - 2 * f), A = pt(a), B = pt(a + 1), L = (q) => q[a] + ((q[a + 1] ?? q[a]) - q[a]) * s;
        const y = A[0] + (B[0] - A[0]) * f, zf = A[1] + (B[1] - A[1]) * f, zb = Math.min(zf - 0.16, A[2] + (B[2] - A[2]) * f), bout = Math.sqrt(borne(Math.min(i, m - i) / (FIN * 0.9))), h = 0.17 * L(dos) * bout, c = L(coul) * bout, x = x0 / 100 + u * PAS_BORD;
        for (const [z, yy] of [[zf + 0.03, y - 0.04 - c], [zf + 0.1 * bout, y - c * 0.72], [zf + 0.12 * bout, y + h * 0.3], [zf + 0.05, y + h * 0.82], [zf - 0.1, y + h * 1.1], [(zf + zb) / 2, y + h * 1.16], [zb + 0.04, y + h * 0.9], [zb - 0.07 * bout, y - 0.02]]) pos.push(x, yy, z);
      }
      for (let i = 0; i < m; i++) for (let j = 0; j < M - 1; j++) { const a = d0 + i * M + j, b = a + M; ix.push(a, b, a + 1, a + 1, b, b + 1); }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(ix); g.computeVertexNormals();
    return new THREE.Mesh(g, new THREE.ShaderMaterial({
      uniforms: avecCommuns(communs, { uNeon: { value: new THREE.Color(teintes[k]).convertSRGBToLinear() }, uAllume: allume[k] }), side: THREE.DoubleSide,
      vertexShader: "varying vec3 vP, vN; void main() { vec4 w = modelMatrix * vec4(position, 1.0); vP = w.xyz; vN = normalize(mat3(modelMatrix) * normal); gl_Position = projectionMatrix * viewMatrix * w; }",
      fragmentShader: `${COMMUNS} uniform vec3 uNeon; uniform float uAllume; varying vec3 vP, vN;
        void main() { vec3 N = normalize(vN); if (!gl_FrontFacing) N = -N; float bord = pow(1.0 - max(dot(N, normalize(cameraPosition - vP)), 0.0), 2.0);
          float grain = 0.94 + 0.06 * sin(vP.x * 23.0 + sin(vP.y * 31.0) * 2.0) * sin(vP.y * 27.0 + vP.z * 19.0);
          vec3 b = vec3(0.86, 0.91, 1.0) * grain, nuit = b * (mix(uAmbBas, uAmbHaut, N.y * 0.5 + 0.5) * 1.5 + vec3(0.13, 0.15, 0.22) + uAstre * (max(dot(N, uAstreDir), 0.0) * 0.8 + bord * 0.3) + uNeon * uAllume * (0.3 + 0.75 * max(N.z, 0.0)) * (1.0 - 0.6 * max(N.y, 0.0)) + uFeux * 0.9);
          vec3 jour = b * (0.72 + 0.34 * max(N.y, 0.0) + 0.2 * max(dot(N, uAstreDir), 0.0));
          gl_FragColor = vec4(brume(mix(jour, nuit, uNuit), vP), 1.0); }`,
    }));
  });
}

// ---------- la matière du paquet : le papier (des rayures et des flocons imprimés) ou le satin du ruban, l'ombre sous le
// couvercle et au ras de l'eau, un bord qui accroche la lumière ----------
function matierePaquet(communs, c1, c2, { satin = false, haut = 1.45 } = {}) {
  return new THREE.ShaderMaterial({
    uniforms: avecCommuns(communs, { uC1: { value: new THREE.Color(c1).convertSRGBToLinear() }, uC2: { value: new THREE.Color(c2).convertSRGBToLinear() } }), side: THREE.DoubleSide, defines: satin ? { SATIN: 1 } : {},
    vertexShader: "varying vec3 vL, vNl, vP, vN; void main() { vL = position; vNl = normal; vec4 w = modelMatrix * vec4(position, 1.0); vP = w.xyz; vN = normalize(mat3(modelMatrix) * normal); gl_Position = projectionMatrix * viewMatrix * w; }",
    fragmentShader: `${COMMUNS} uniform vec3 uC1, uC2; varying vec3 vL, vNl, vP, vN;
      void main() { vec3 N = normalize(vN), oeil = normalize(cameraPosition - vP); if (dot(N, oeil) < 0.0) N = -N;
        vec3 a = abs(vNl); vec2 q = a.y > 0.6 ? vL.xz : a.x > a.z ? vL.zy : vL.xy; vec3 b = uC1;
        #ifdef SATIN
          b = mix(uC2, uC1, 0.5 + 0.5 * sin((q.x + q.y) * 9.0 + vL.y * 4.0) * 0.6);
        #else
          b = mix(uC1, uC2, 0.55 * smoothstep(0.44, 0.5, abs(fract((q.x + q.y) * 1.3) - 0.5) * 2.0 * 0.5 + 0.25));
          vec2 c = fract(q * 2.1 + vec2(0.0, 0.5 * floor(q.x * 2.1))) - 0.5; float an = atan(c.y, c.x), r = length(c); // six branches
          b = mix(b, vec3(1.0, 0.86, 0.74), 0.85 * smoothstep(0.03, 0.0, abs(sin(an * 3.0)) * r) * smoothstep(0.24, 0.2, r) + 0.7 * smoothstep(0.06, 0.04, r));
        #endif
        float ombre = mix(0.42, 1.0, smoothstep(-0.1, 0.9, vP.y)) * mix(1.0, 0.62, smoothstep(${(haut - 0.34).toFixed(2)}, ${haut.toFixed(2)}, vL.y) * step(vL.y, ${(haut + 0.02).toFixed(2)}) * (1.0 - step(0.6, a.y)));
        float fin = pow(1.0 - max(dot(N, oeil), 0.0), 3.0), reflet = pow(max(dot(reflect(-oeil, N), normalize(vec3(-0.35, 0.75, 0.55))), 0.0), 18.0);
        vec3 nuit = b * (mix(uAmbBas, uAmbHaut, N.y * 0.5 + 0.5) * 1.5 + uAstre * max(dot(N, uAstreDir), 0.0) * 0.6 + vec3(1.0, 0.72, 0.5) * (0.3 + 0.42 * max(dot(N, normalize(vec3(-0.45, 0.5, 0.75))), 0.0)) + enseigne(vP, N) * 0.9 + uFeux * 0.7);
        vec3 jour = b * (0.62 + 0.55 * max(dot(N, normalize(vec3(-0.4, 0.8, 0.5))), 0.0));
        vec3 col = mix(jour, nuit, uNuit) * ombre + vec3(1.0, 0.8, 0.6) * (fin * 0.16 + reflet * ${satin ? "0.55" : "0.2"}) * ombre;
        gl_FragColor = vec4(brume(col, vP), 1.0); }`,
  });
}

// ---------- le cadeau : un gros paquet rouge, son ruban doré, sa neige sur le couvercle. Il flotte ; on l'ouvre : le couvercle
// saute, une lumière chaude en sort, et il coule doucement, tout content ----------
function paquet(l, h, p, r = 0.09) { // une boîte aux arêtes adoucies
  const s = new THREE.Shape(), a = l / 2 - r, b = p / 2 - r;
  s.moveTo(-a, -b - r); s.lineTo(a, -b - r); s.absarc(a, -b, r, -Math.PI / 2, 0); s.lineTo(a + r, b); s.absarc(a, b, r, 0, Math.PI / 2); s.lineTo(-a, b + r); s.absarc(-a, b, r, Math.PI / 2, Math.PI); s.lineTo(-a - r, -b); s.absarc(-a, -b, r, Math.PI, Math.PI * 1.5);
  const g = new THREE.ExtrudeGeometry(s, { depth: h - r * 1.2, bevelEnabled: true, bevelThickness: r * 0.6, bevelSize: r * 0.6, bevelSegments: 3, curveSegments: 5 });
  g.rotateX(-Math.PI / 2); g.translate(0, r * 0.6, 0);
  return g;
}
function boucle(sens) { // une coque du nœud : un ruban plat qui fait une boucle
  const c = new THREE.CatmullRomCurve3([[0, 0, 0], [0.34, 0.34, 0.05], [0.78, 0.5, 0.02], [0.92, 0.22, -0.04], [0.56, 0.02, -0.02], [0, 0, 0]].map(([x, y, z]) => V(x * sens, y, z)));
  const n = 40, pos = [], ix = [];
  for (let i = 0; i <= n; i++) { const q = c.getPoint(i / n), large = 0.12 + 0.2 * Math.sin(Math.PI * borne(i / n, 0.02, 0.98)); for (const k of [-1, 1]) pos.push(q.x, q.y, q.z + k * large); }
  for (let i = 0; i < n; i++) { const a = i * 2; ix.push(a, a + 1, a + 2, a + 2, a + 1, a + 3); }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(ix); g.computeVertexNormals();
  return g;
}
export function creerCadeau(communs, { eau, x, z, e = 1.7 }) {
  const rouge = matierePaquet(communs, 0xd3172f, 0xa80e24), rouge2 = matierePaquet(communs, 0xdc1c36, 0xb01128, { haut: 9 });
  const or = matierePaquet(communs, 0xffcf62, 0xd98f17, { satin: true, haut: 9 }), neige = matiereUnie(communs, 0xeef4ff, { lueur: 0.35 });
  const g = new THREE.Group(), corps = new THREE.Group(), couvercle = new THREE.Group();
  const mettre = (dans, geo, mat, x0 = 0, y0 = 0, z0 = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x0, y0, z0); dans.add(m); return m; };
  mettre(corps, paquet(2, 1.45, 2), rouge);
  mettre(corps, paquet(0.44, 1.44, 2.13, 0.03), or, 0, 0.005, 0); mettre(corps, paquet(2.13, 1.44, 0.44, 0.03), or, 0, 0.005, 0);
  mettre(couvercle, paquet(2.22, 0.5, 2.22), rouge2);
  mettre(couvercle, paquet(0.46, 0.52, 2.35, 0.03), or, 0, 0.004, 0); mettre(couvercle, paquet(2.35, 0.52, 0.46, 0.03), or, 0, 0.004, 0);
  for (const s of [1, -1]) { const b = mettre(couvercle, boucle(s), or, 0, 0.55, 0); b.rotation.y = 0.5; b.scale.setScalar(1.18); const c = mettre(couvercle, boucle(s), or, 0, 0.54, 0); c.rotation.y = 0.5 + Math.PI / 2; c.scale.setScalar(0.92); }
  mettre(couvercle, new THREE.SphereGeometry(0.22, 16, 12), or, 0, 0.66, 0).scale.set(1.1, 0.8, 1.1);
  // un petit tas de neige sur deux coins du couvercle
  { const R = hasard(77); for (let k = 0; k < 9; k++) { const coin = k < 5 ? [-0.72, 0.62] : [0.74, -0.6], s = mettre(couvercle, new THREE.SphereGeometry(1, 12, 8), neige, coin[0] + (R() - 0.5) * 0.5, 0.52, coin[1] + (R() - 0.5) * 0.5); s.scale.set(0.2 + R() * 0.16, 0.07 + R() * 0.05, 0.2 + R() * 0.16); } }
  couvercle.position.y = 1.42;
  // la lumière qui en sort : un halo chaud, et un cône quand il s'ouvre
  const uOuvert = { value: 0 }, lueur = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    uniforms: avecCommuns(communs, { uOuvert }), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: "varying vec2 vQ; uniform float uOuvert; void main() { vQ = position.xy; vec4 w = viewMatrix * modelMatrix * vec4(0.0, 1.0, 0.0, 1.0); w.xy += position.xy * (4.6 + uOuvert * 5.0); w.z += 0.6; gl_Position = projectionMatrix * w; }",
    fragmentShader: `${COMMUNS} varying vec2 vQ; uniform float uOuvert; void main() { float d = length(vQ); if (d > 1.0) discard; float bat = 0.85 + 0.15 * sin(uTemps * 2.2);
      gl_FragColor = vec4(vec3(1.0, 0.56, 0.2) * pow(1.0 - d, 3.0) * mix(0.28, 1.0, uNuit) * (0.34 * bat + uOuvert * 0.95), 1.0); }`,
  }));
  lueur.renderOrder = 6; lueur.frustumCulled = false;
  const braise = mettre(corps, new THREE.BoxGeometry(1.7, 0.1, 1.7), matiereLumiere(communs, 0xffb454, 7, { jour: 1.6 }), 0, 1.38, 0); braise.visible = false;
  corps.add(couvercle); g.add(corps, lueur); g.scale.setScalar(e);
  const lieu = { x, z, e }, E = { y: 0, px: 0, pz: 0 };
  let ouvertA = null, parti = false, dep = 0;
  return {
    groupe: g, lieu,
    get ouvert() { return ouvertA !== null; },
    placer(px, pz, pe = e) { lieu.x = px; lieu.z = pz; lieu.e = pe; g.scale.setScalar(pe); },
    ouvrir(s) { if (ouvertA === null) ouvertA = s; },
    cacher() { parti = true; g.visible = false; },
    bouger(s, dt) {
      if (parti) return;
      eau(lieu.x, lieu.z, s, E);
      const a = ouvertA === null ? 0 : s - ouvertA, saut = borne(a / 0.9), fin = borne((a - 5.2) / 2.4);
      dep += (E.y - dep) * (1 - Math.exp(-dt * 5));
      // une petite secousse de temps en temps : il y a quelque chose dedans
      const c = (s * 0.21) % 1, remue = ouvertA === null && c > 0.93 ? Math.sin((c - 0.93) * 180) * 0.05 : 0;
      g.position.set(lieu.x, dep - 0.42 * lieu.e - fin * 4.5 * lieu.e, lieu.z);
      g.rotation.set(E.pz * 0.5 + remue, 0.62 + Math.sin(s * 0.23) * 0.22, -E.px * 0.5 + Math.sin(s * 0.9) * 0.035 + remue);
      if (a > 0) {
        const h = saut * 2.9 - Math.max(0, a - 0.45) ** 2 * 2.6; couvercle.position.set(saut * 1.9 + Math.max(0, a - 0.9) * 0.9, 1.42 + h, saut * 0.7); couvercle.rotation.set(a * 1.7, a * 0.8, -a * 2.3); couvercle.visible = couvercle.position.y > -2.4;
        braise.visible = true; uOuvert.value = Math.min(1, a / 0.35) * (1 - fin);
        if (fin >= 1) { parti = true; g.visible = false; }
      }
    },
  };
}
