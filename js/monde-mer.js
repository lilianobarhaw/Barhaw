// LE MONDE (l'accueil de la VF 1.0) : la mer. De vraies vagues (les mêmes pour la carte graphique et pour ce qui flotte dessus),
// le reflet de tout ce qui est au-dessus de l'eau (la scène est dessinée une fois à l'envers, en plus petit), la traînée de la
// lune, l'eau claire autour des îles, le sillage des bateaux et la lumière qui traverse les crêtes.
import * as THREE from "./three-r170.module.min.js";
import { GLSL_CIEL } from "./monde-ciel.js";

// direction (x, z), longueur, hauteur, raideur : une houle calme, vue de près
export const VAGUES = [
  [0.86, 0.51, 46, 0.34, 0.55], [0.36, 0.93, 27, 0.2, 0.6], [-0.55, 0.83, 17, 0.12, 0.6], [0.97, -0.24, 10.5, 0.075, 0.55], [-0.2, -0.98, 7.2, 0.045, 0.5],
].map(([x, z, l, a, q]) => { const n = Math.hypot(x, z), k = (2 * Math.PI) / l; return { x: x / n, z: z / n, k, a, q: q / (k * a * 5), w: Math.sqrt(4.2 * k) }; });

// la hauteur de l'eau en un point, et sa pente (pour ce qui flotte)
export function eau(x, z, t, sortie = { y: 0, px: 0, pz: 0 }) {
  let y = 0, px = 0, pz = 0;
  for (const v of VAGUES) {
    const f = v.k * (v.x * x + v.z * z) - v.w * t, c = Math.cos(f);
    y += v.a * Math.sin(f);
    px += v.a * v.k * v.x * c;
    pz += v.a * v.k * v.z * c;
  }
  sortie.y = y; sortie.px = px; sortie.pz = pz;
  return sortie;
}
const f = (x) => { const s = String(+x.toFixed(6)); return s.includes(".") ? s : `${s}.0`; };
const GLSL_VAGUES = `
  void vagues(vec2 p, float t, float calme, out vec3 dep, out vec3 nor) {
    dep = vec3(0.0); vec3 s = vec3(0.0); float a, c, si;
    ${VAGUES.map((v) => `a = ${f(v.k)} * dot(vec2(${f(v.x)}, ${f(v.z)}), p) - ${f(v.w)} * t; c = cos(a); si = sin(a);
    dep += vec3(${f(v.q * v.a * v.x)} * c, ${f(v.a)} * si, ${f(v.q * v.a * v.z)} * c); s += vec3(${f(v.a * v.k * v.x)} * c, ${f(v.q * v.a * v.k)} * si, ${f(v.a * v.k * v.z)} * c);`).join("\n    ")}
    dep *= calme; nor = normalize(vec3(-s.x * calme, 1.0 - s.y * calme, -s.z * calme));
  }`;

// une grille ronde centrée sous la caméra : fine tout près, de plus en plus large au loin
function grille(anneaux, secteurs, rayonMin, rayonMax) {
  const v = [0, 0, 0], ix = [];
  for (let i = 0; i < anneaux; i++) {
    const r = rayonMin * Math.pow(rayonMax / rayonMin, i / (anneaux - 1));
    for (let j = 0; j < secteurs; j++) { const a = ((j + (i % 2) * 0.5) / secteurs) * Math.PI * 2; v.push(Math.cos(a) * r, 0, Math.sin(a) * r); }
  }
  for (let j = 0; j < secteurs; j++) ix.push(0, 1 + ((j + 1) % secteurs), 1 + j);
  for (let i = 0; i < anneaux - 1; i++) for (let j = 0; j < secteurs; j++) {
    const a = 1 + i * secteurs + j, b = 1 + i * secteurs + ((j + 1) % secteurs), c = a + secteurs, d = b + secteurs;
    if (i % 2) ix.push(a, b, d, a, d, c); else ix.push(a, b, c, b, d, c);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(v), 3));
  g.setIndex(v.length / 3 > 65535 ? new THREE.BufferAttribute(new Uint32Array(ix), 1) : new THREE.BufferAttribute(new Uint16Array(ix), 1));
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), rayonMax);
  return g;
}

export const MAX_ILES = 10, MAX_SILLAGES = 8;

export function creerMer({ surface, bruit, ciel, communs, anneaux = 150, secteurs = 220, prises = 5 }) {
  const uniforms = {
    uSurface: { value: surface }, uBruit: { value: bruit }, uCiel: { value: ciel }, uReflet: { value: null }, uVP: { value: new THREE.Matrix4() }, uAvecReflet: { value: 1 },
    uMer: { value: new THREE.Color() }, uMerClaire: { value: new THREE.Color() }, uAstreDir: communs.uAstreDir, uAstre: communs.uAstre, uBrume: communs.uBrume, uBrumeForce: communs.uBrumeForce,
    uTemps: communs.uTemps, uNuit: communs.uNuit, uCentre: { value: new THREE.Vector2() },
    uIles: { value: Array.from({ length: MAX_ILES }, () => new THREE.Vector4(0, 0, 0, 0)) },
    uSillages: { value: Array.from({ length: MAX_SILLAGES }, () => new THREE.Vector4(0, 0, 0, 0)) }, // x, z, cap, force
    uSillLong: { value: Array.from({ length: MAX_SILLAGES }, () => new THREE.Vector2(1, 1)) }, // longueur, largeur
    uOndes: { value: Array.from({ length: 6 }, () => new THREE.Vector4(0, 0, -99, 0)) }, // x, z, départ, force
    uPhare: communs.uPhare, uPhareCoul: communs.uPhareCoul,
  };
  const mat = new THREE.ShaderMaterial({
    uniforms, transparent: false,
    vertexShader: `
      uniform float uTemps; uniform vec2 uCentre; varying vec3 vP; varying vec2 vPlat; varying vec3 vN; varying float vCrete;
      ${GLSL_VAGUES}
      void main() {
        vec2 p = position.xz + uCentre; vPlat = p;
        float loin = length(position.xz); float calme = 1.0 - smoothstep(90.0, 330.0, loin);
        vec3 dep, n; vagues(p, uTemps, calme, dep, n);
        vec3 w = vec3(p.x + dep.x, dep.y, p.y + dep.z); vP = w; vN = n; vCrete = dep.y;
        gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
      }`,
    defines: { PRISES: prises },
    fragmentShader: `
      uniform sampler2D uSurface, uBruit, uCiel, uReflet; uniform mat4 uVP; uniform float uTemps, uNuit, uBrumeForce, uAvecReflet;
      uniform vec3 uMer, uMerClaire, uAstreDir, uAstre, uBrume, uPhareCoul; uniform vec4 uPhare;
      uniform vec4 uIles[${MAX_ILES}]; uniform vec4 uSillages[${MAX_SILLAGES}]; uniform vec2 uSillLong[${MAX_SILLAGES}]; uniform vec4 uOndes[6];
      varying vec3 vP; varying vec2 vPlat; varying vec3 vN; varying float vCrete;
      ${GLSL_CIEL}
      void main() {
        vec3 versOeil = cameraPosition - vP; float dist = length(versOeil); vec3 V = versOeil / dist;
        // les rides : trois tailles de la même surface, qui glissent l'une sur l'autre
        float pres = 1.0 / (1.0 + dist * 0.012);
        vec2 r1 = texture2D(uSurface, vPlat * 0.021 + uTemps * vec2(0.0062, 0.0036)).rg - 0.5;
        vec2 r2 = texture2D(uSurface, vPlat.yx * vec2(0.067, -0.067) + uTemps * vec2(-0.011, 0.014)).rg - 0.5;
        vec2 r3 = texture2D(uSurface, vPlat * 0.19 + uTemps * vec2(0.031, -0.021)).rg - 0.5;
        vec2 rides = (r1 * 0.5 + r2.yx * vec2(-1.0, 1.0) * 0.42 * (0.35 + 0.65 * pres) + r3 * 0.34 * pres) * 0.62;
        // les ronds dans l'eau (un doigt, une barque qui arrive)
        float eclatOnde = 0.0;
        for (int k = 0; k < 6; k++) {
          float age = uTemps - uOndes[k].z; if (age < 0.0 || age > 5.0 || uOndes[k].w <= 0.0) continue;
          vec2 dv = vPlat - uOndes[k].xy; float d = length(dv) + 1e-3, front = age * 4.6;
          float o = sin((d - front) * 2.6) * exp(-abs(d - front) * 0.55) * exp(-age * 0.9) * uOndes[k].w;
          rides += dv / d * o * 0.42; eclatOnde += abs(o) * 0.22;
        }
        // le sillage : un V d'écume derrière la coque, qui s'ouvre et se défait
        float ecume = 0.0;
        for (int k = 0; k < ${MAX_SILLAGES}; k++) {
          vec4 s = uSillages[k]; if (s.w <= 0.0) continue;
          vec2 q = vPlat - s.xy; float c = cos(s.z), si = sin(s.z);
          vec2 l = vec2(q.x * c + q.y * si, -q.x * si + q.y * c); // l.x : devant la coque
          float lon = uSillLong[k].x, lar = uSillLong[k].y;
          if (l.x > lon * 0.62 || l.x < -lon * 7.0 || abs(l.y) > lon * 3.0) continue;
          float recul = max(0.0, lon * 0.42 - l.x), u = recul / (lon * 7.0);
          float bord = abs(abs(l.y) - (lar * 0.55 + recul * 0.21));
          float g = texture2D(uBruit, vPlat * 0.11 + uTemps * 0.006).b * 0.6 + texture2D(uBruit, vPlat * 0.31).a * 0.4;
          float v = smoothstep(0.42 + recul * 0.05, 0.0, bord) * smoothstep(0.22, 0.7, g + 0.25 * (1.0 - u));
          float traine = smoothstep(lar * (0.75 + recul * 0.03), 0.0, abs(l.y)) * step(l.x, -lon * 0.3) * smoothstep(0.35, 0.8, g);
          float f = pow(max(0.0, 1.0 - u), 1.6) * s.w * smoothstep(lon * 0.62, lon * 0.4, l.x);
          ecume = max(ecume, max(v * (0.25 + 0.75 * exp(-u * 5.0)), traine * 0.7) * f); // les bords du V se fondent vite, la traînée reste plus longtemps
          rides += vec2(-si, c) * sign(l.y) * smoothstep(1.6 + recul * 0.1, 0.0, bord) * f * 0.12;
        }
        // l'eau claire et peu profonde autour des îles
        float haut = 0.0;
        for (int k = 0; k < ${MAX_ILES}; k++) { vec4 i = uIles[k]; if (i.w > 0.0) haut = max(haut, smoothstep(i.z * 1.5, i.z * 0.72, length(vPlat - i.xy) + (texture2D(uBruit, vPlat * 0.013).r - 0.5) * i.z * 0.35) * i.w); }

        vec3 N = normalize(vec3(vN.x - rides.x, vN.y, vN.z - rides.y));
        float cosV = max(dot(N, V), 0.0);
        float F = 0.022 + 0.978 * pow(1.0 - cosV, 5.0);

        // le reflet : la scène à l'envers. On regarde dans la direction du rayon réfléchi ; plusieurs prises, des rides les plus
        // douces aux plus fortes, étirent les lumières en longues traînées. Hors de l'image : la petite image du ciel.
        vec3 R = reflect(-V, N); R.y = abs(R.y) + 0.012; R = normalize(R);
        vec3 leCiel = texture2D(uCiel, uvCiel(R)).rgb;
        vec3 refl = leCiel;
        if (uAvecReflet > 0.5) {
          vec3 s = vec3(0.0); float tot = 0.0; float calme = 0.3 + 0.7 * smoothstep(8.0, 70.0, dist);
          for (int k = 0; k < PRISES; k++) {
            float fk = (float(k) + 0.5) / float(PRISES);
            vec2 pente = N.xz * (0.16 + 0.62 * fk * calme) + r3 * 0.05 * fk;
            vec3 Rk = reflect(-V, normalize(vec3(pente.x, 1.0, pente.y))); Rk.y = abs(Rk.y) + 0.002;
            vec4 pr = uVP * vec4(Rk, 0.0); vec2 q = pr.xy / max(pr.w, 1e-4) * 0.5 + 0.5;
            vec2 b2 = smoothstep(vec2(0.0), vec2(0.05), q) * smoothstep(vec2(1.0), vec2(0.95), q); float dedans = b2.x * b2.y;
            float w = 1.0 - 0.6 * fk;
            s += mix(leCiel, min(texture2D(uReflet, clamp(q, 0.002, 0.998)).rgb, vec3(14.0)), dedans) * w; tot += w;
          }
          refl = s / tot;
        }
        // l'eau elle-même : sombre au fond, plus claire dans les crêtes et près des îles
        float traverse = pow(max(dot(-V, vec3(uAstreDir.x, 0.12, uAstreDir.z)), 0.0), 3.0) * smoothstep(0.0, 0.75, vCrete + 0.2);
        vec3 fond = mix(uMer, uMerClaire, clamp(0.12 + 0.3 * smoothstep(-0.2, 0.75, vCrete) + traverse * 0.7, 0.0, 1.0) * 0.55);
        vec3 lagon = mix(vec3(0.02, 0.42, 0.44), vec3(0.03, 0.2, 0.42), uNuit) * mix(1.25, 0.62, uNuit);
        fond = mix(fond, lagon, haut * 0.72);
        vec3 col = mix(fond, refl, clamp(F * 0.86 + 0.14, 0.0, 1.0));
        // la traînée de l'astre sur l'eau
        vec3 H = normalize(V + uAstreDir); float ndh = max(dot(N, H), 0.0);
        float grains = texture2D(uSurface, vPlat * 0.45 + uTemps * vec2(0.02, 0.05)).b;
        col += uAstre * (pow(ndh, 420.0) * 5.0 * (0.35 + 1.3 * smoothstep(0.45, 0.8, grains)) + pow(ndh, 60.0) * 0.12);
        // le faisceau du phare qui passe sur l'eau
        vec2 dp = vP.xz - uPhare.xy; float lp = length(dp); vec2 np = dp / max(lp, 0.01);
        float faisceau = max(pow(max(dot(np, vec2(cos(uPhare.z), sin(uPhare.z))), 0.0), 520.0), pow(max(dot(np, -vec2(cos(uPhare.z), sin(uPhare.z))), 0.0), 520.0) * 0.6);
        col += uPhareCoul * faisceau * uPhare.w * exp(-lp * 0.009) * (0.05 + 0.16 * pow(clamp(N.x * -np.x - N.z * np.y + 0.25, 0.0, 1.0), 2.0) * 6.0) * smoothstep(4.0, 26.0, lp);
        // l'écume : des moutons sur les crêtes, le sillage, les ronds
        float dent = texture2D(uBruit, vPlat * 0.047 + uTemps * vec2(0.0035, 0.0018)).b * 0.6 + texture2D(uBruit, vPlat * 0.19 - uTemps * 0.004).a * 0.4;
        float moutons = smoothstep(0.52, 0.82, vCrete) * smoothstep(0.55, 0.85, dent) * pres;
        ecume = clamp(ecume + moutons * 0.55 + eclatOnde * 0.35, 0.0, 1.0);
        vec3 cEcume = mix(vec3(0.95, 0.98, 1.0), vec3(0.42, 0.5, 0.86) + vec3(0.5, 0.18, 0.4) * 0.35, uNuit);
        col = mix(col, cEcume, ecume * 0.8);
        // la brume au loin, de la couleur du ciel à l'horizon
        vec3 dirH = normalize(vec3(-V.x, 0.03, -V.z));
        vec3 horizon = mix(uBrume, texture2D(uCiel, uvCiel(dirH)).rgb, 0.65);
        col = mix(col, horizon, 1.0 - exp(-pow(dist * uBrumeForce, 1.35)));
        gl_FragColor = vec4(col, 1.0);
      }`,
  });
  const maille = new THREE.Mesh(grille(anneaux, secteurs, 0.6, 950), mat);
  maille.frustumCulled = false;
  maille.renderOrder = 1;

  // ---------- la scène à l'envers ----------
  const oeil = new THREE.PerspectiveCamera();
  const plan = new THREE.Plane(), planVue = new THREE.Plane(), clip = new THREE.Vector4(), q = new THREE.Vector4();
  let cible = null;
  function taille(l, h) {
    cible?.dispose();
    cible = new THREE.WebGLRenderTarget(Math.max(2, Math.round(l)), Math.max(2, Math.round(h)), { type: THREE.HalfFloatType, depthBuffer: true });
    uniforms.uReflet.value = cible.texture;
  }
  const vers = new THREE.Vector3(), haut = new THREE.Vector3(), pos = new THREE.Vector3(), but = new THREE.Vector3();
  let ondes = 0;
  return {
    maille, uniforms, taille,
    centrer(camera) { uniforms.uCentre.value.set(Math.round(camera.position.x / 2) * 2, Math.round(camera.position.z / 2) * 2); },
    onde(x, z, t, force = 1) { uniforms.uOndes.value[ondes++ % 6].set(x, z, t, force); },
    refleter(rendu, scene, camera, niveau = 0) {
      camera.updateMatrixWorld();
      pos.setFromMatrixPosition(camera.matrixWorld);
      camera.getWorldDirection(vers);
      oeil.position.set(pos.x, 2 * niveau - pos.y, pos.z);
      but.copy(pos).add(vers); but.y = 2 * niveau - but.y;
      haut.set(0, 1, 0).applyQuaternion(camera.quaternion);
      oeil.up.set(-haut.x, haut.y, -haut.z);
      oeil.lookAt(but);
      oeil.near = camera.near; oeil.far = camera.far; oeil.fov = camera.fov; oeil.aspect = camera.aspect; oeil.view = null;
      oeil.projectionMatrix.copy(camera.projectionMatrix);
      oeil.projectionMatrix.elements[9] *= -1; // la vue décalée vers le haut (téléphone) : dans le miroir, elle l'est vers le bas
      oeil.updateMatrixWorld();
      oeil.matrixWorldInverse.copy(oeil.matrixWorld).invert();
      uniforms.uVP.value.copy(oeil.projectionMatrix).multiply(oeil.matrixWorldInverse);
      // on coupe tout ce qui est sous l'eau : le plan de coupe proche devient la surface
      plan.set(new THREE.Vector3(0, 1, 0), -niveau + 0.06);
      planVue.copy(plan).applyMatrix4(oeil.matrixWorldInverse);
      clip.set(planVue.normal.x, planVue.normal.y, planVue.normal.z, planVue.constant);
      const m = oeil.projectionMatrix.elements;
      q.set((Math.sign(clip.x) + m[8]) / m[0], (Math.sign(clip.y) + m[9]) / m[5], -1, (1 + m[10]) / m[14]);
      clip.multiplyScalar(2 / clip.dot(q));
      m[2] = clip.x; m[6] = clip.y; m[10] = clip.z + 1 - 0.003; m[14] = clip.w;
      oeil.projectionMatrixInverse.copy(oeil.projectionMatrix).invert();
      maille.visible = false;
      const avant = rendu.getRenderTarget();
      rendu.setRenderTarget(cible);
      rendu.clear();
      rendu.render(scene, oeil);
      rendu.setRenderTarget(avant);
      maille.visible = true;
    },
    detruire() { cible?.dispose(); maille.geometry.dispose(); mat.dispose(); },
  };
}
