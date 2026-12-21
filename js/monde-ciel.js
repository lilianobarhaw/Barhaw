// LE MONDE (l'accueil de la VF 1.0) : le ciel. Il suit le vrai ciel de Paris : la hauteur du soleil et la phase de la lune sont
// calculées pour l'heure qu'il est. La nuit : les étoiles, la voie lactée, la lune du jour et une aurore aux couleurs de Barhaw.
// L'aurore, les nuages et le dégradé sont dessinés dans une petite image du ciel (relue par la mer et par la brume), refaite une
// image sur deux ou trois : ils bougent lentement. Les étoiles, la lune et le soleil, eux, sont dessinés à pleine finesse.
import * as THREE from "./three-r170.module.min.js";

// ---------- le soleil et la lune, vus de Paris (assez précis pour un ciel : à un degré près) ----------
const RAD = Math.PI / 180;
export function astres(ms) {
  const j = ms / 86400000 - 10957.5; // les jours depuis le 1er janvier 2000 à midi
  const M = (357.529 + 0.98560028 * j) * RAD, q = 280.459 + 0.98564736 * j;
  const L = (q + 1.915 * Math.sin(M) + 0.02 * Math.sin(2 * M)) * RAD, e = 23.439 * RAD;
  const dec = Math.asin(Math.sin(e) * Math.sin(L)), asc = Math.atan2(Math.cos(e) * Math.sin(L), Math.cos(L));
  const lat = 48.8566 * RAD, lon = 2.3522;
  const sideral = ((280.46061837 + 360.98564736629 * j + lon) % 360) * RAD;
  const hauteur = (d, a) => { const H = sideral - a; return Math.asin(Math.sin(lat) * Math.sin(d) + Math.cos(lat) * Math.cos(d) * Math.cos(H)); };
  // la lune : sa longitude suffit pour la phase (0 : nouvelle, 0,5 : pleine)
  const Lm = (218.316 + 13.176396 * j) % 360, Mm = (134.963 + 13.064993 * j) * RAD;
  const lm = Lm + 6.289 * Math.sin(Mm) - 1.274 * Math.sin(Mm - 2 * (Lm * RAD - L)) + 0.658 * Math.sin(2 * (Lm * RAD - L));
  const phase = ((((lm - L / RAD) % 360) + 360) % 360) / 360;
  return { soleil: hauteur(dec, asc) / RAD, phase, monte: Math.sin(sideral - asc) < 0 };
}

// ---------- les ciels : du plus noir au plein jour, puis on passe de l'un à l'autre selon la hauteur du soleil ----------
const c = (h) => new THREE.Color(h).convertSRGBToLinear();
const fois = (h, k) => c(h).multiplyScalar(k);
const CIELS = {
  nuit: {
    haut: fois(0x0a1240, 0.8), milieu: fois(0x18246a, 0.9), bas: fois(0x3d3a94, 1.0), lueur: fois(0xb0509a, 0.2),
    mer: c(0x040a1f), merClaire: c(0x123c74), brume: fois(0x232660, 0.85),
    ambHaut: fois(0x3f58b8, 0.5), ambBas: fois(0x1c1c48, 0.5), astre: fois(0xa9c2ff, 1.0), nuage: fois(0x3c3f86, 0.5),
    etoiles: 1, aurore: 1, nuit: 1, expo: 1.0,
  },
  crepuscule: {
    haut: c(0x1d2160), milieu: fois(0x8a3f8f, 1.0), bas: fois(0xff8a5c, 1.02), lueur: fois(0xffb35a, 0.95),
    mer: c(0x0b1a3c), merClaire: c(0x2f6f9a), brume: fois(0xb0608a, 0.8),
    ambHaut: fois(0x8a78c8, 0.75), ambBas: fois(0x7a4050, 0.6), astre: fois(0xffa060, 2.2), nuage: fois(0xff8fa0, 1.0),
    etoiles: 0.3, aurore: 0.25, nuit: 0.75, expo: 0.95,
  },
  jour: {
    haut: c(0x1f6fd0), milieu: fois(0x5fb4ee, 1.0), bas: fois(0xd6f0fb, 1.0), lueur: fois(0xfff0d0, 0.5),
    mer: c(0x05516e), merClaire: c(0x1fb8b4), brume: fois(0xbfe4f4, 0.95),
    ambHaut: fois(0xbfe0ff, 1.0), ambBas: fois(0x6fa8a0, 0.7), astre: fois(0xfff1d6, 2.6), nuage: fois(0xffffff, 1.25),
    etoiles: 0, aurore: 0, nuit: 0, expo: 0.86,
  },
};
const melCiel = (a, b, t, o = {}) => {
  for (const k of Object.keys(a)) o[k] = typeof a[k] === "number" ? a[k] + (b[k] - a[k]) * t : (o[k] || new THREE.Color()).copy(a[k]).lerp(b[k], t);
  return o;
};
const entre = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
export function cielDe(hauteurSoleil, sortie = {}) {
  if (hauteurSoleil < 0.5) return melCiel(CIELS.nuit, CIELS.crepuscule, entre(-11, -2.5, hauteurSoleil), sortie);
  return melCiel(CIELS.crepuscule, CIELS.jour, entre(0.5, 9, hauteurSoleil), sortie);
}

export const GLSL_CIEL = `
  // la petite image du ciel : l'azimut en largeur, la hauteur en racine carrée (plus de finesse près de l'horizon)
  vec2 uvCiel(vec3 d) { return vec2(atan(d.z, d.x) * 0.15915494 + 0.5, sqrt(clamp(d.y, 0.0, 1.0))); }`;

export function creerCiel({ bruit, largeur = 1024, hauteur = 512, pas = 10 }) {
  const cible = new THREE.WebGLRenderTarget(largeur, hauteur, { type: THREE.HalfFloatType, depthBuffer: false, wrapS: THREE.RepeatWrapping, magFilter: THREE.LinearFilter, minFilter: THREE.LinearFilter });
  const u = {
    uBruit: { value: bruit }, uTemps: { value: 0 }, uHaut: { value: new THREE.Color() }, uMilieu: { value: new THREE.Color() }, uBas: { value: new THREE.Color() },
    uLueur: { value: new THREE.Color() }, uNuage: { value: new THREE.Color() }, uAurore: { value: 1 }, uAstreDir: { value: new THREE.Vector3(0, 1, 0) }, uAstre: { value: new THREE.Color() },
    uLueurDir: { value: new THREE.Vector2(0.4, -0.9) }, uFete: { value: 0 },
  };
  const petit = new THREE.ShaderMaterial({
    uniforms: u, depthTest: false, depthWrite: false,
    vertexShader: "varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }",
    fragmentShader: `
      uniform sampler2D uBruit; uniform float uTemps, uAurore, uFete; uniform vec3 uHaut, uMilieu, uBas, uLueur, uNuage, uAstreDir, uAstre; uniform vec2 uLueurDir; varying vec2 vUv;
      float n1(vec2 p) { return texture2D(uBruit, p).r; }
      float n2(vec2 p) { return texture2D(uBruit, p).g; }
      void main() {
        float az = (vUv.x - 0.5) * 6.2831853; float y = vUv.y * vUv.y; float h = sqrt(max(0.0, 1.0 - y * y));
        vec3 d = vec3(cos(az) * h, y, sin(az) * h);
        // le dégradé : l'horizon garde une lueur du côté de la ville
        float cote = dot(normalize(d.xz + 1e-4), normalize(uLueurDir)) * 0.5 + 0.5;
        vec3 col = mix(uBas, uMilieu, smoothstep(0.0, 0.26, y));
        col = mix(col, uHaut, smoothstep(0.14, 0.85, y));
        col += uLueur * pow(cote, 2.4) * exp(-y * 9.0);
        // l'aurore : des rideaux qui ondulent ; on monte dans chaque rideau, de la base turquoise au sommet violet
        if (uAurore > 0.01) {
          vec3 au = vec3(0.0); float t = uTemps * 0.006;
          for (int k = 0; k < ${pas}; k++) {
            float fk = (float(k) + 0.5) / float(${pas});
            vec2 p = d.xz / (y + 0.16) * (0.62 + fk * 0.2);
            vec2 w = vec2(n1(p * 0.055 + t), n1(p * 0.055 + vec2(0.37, 0.61) - t * 0.8)) - 0.5;
            vec2 q = p * vec2(0.05, 0.085) + w * 0.42 + vec2(t * 0.6, 0.0);
            float r = 1.0 - abs(n2(q) * 2.0 - 1.0);
            float rideau = smoothstep(0.72, 1.0, r); rideau *= rideau;
            float stries = 0.55 + 0.45 * n1(vec2(p.x * 0.9 + w.x * 3.0, p.y * 0.03 + t * 3.0));
            float montee = exp(-fk * 2.6) * smoothstep(0.0, 0.12, fk);
            vec3 teinte = mix(vec3(0.05, 0.72, 0.62), vec3(0.86, 0.10, 0.46), smoothstep(0.04, 0.42, fk));
            teinte = mix(teinte, vec3(0.26, 0.08, 0.95), smoothstep(0.35, 0.9, fk));
            au += teinte * rideau * stries * montee;
          }
          float zone = smoothstep(0.03, 0.2, y) * smoothstep(0.8, 0.3, y) * (0.35 + 0.65 * smoothstep(0.25, 0.6, n1(d.xz * 0.11 + 0.2 + t * 0.5)));
          au = max(mix(vec3(dot(au, vec3(0.34))), au, 1.75), 0.0); au /= 1.0 + max(au.r, max(au.g, au.b)) * 0.16; // plusieurs rideaux l'un sur l'autre restent colorés
          col += au * zone * uAurore * (3.5 + uFete * 2.4) / float(${pas});
        }
        // de fins nuages en nappes, éclairés par l'astre
        vec2 pc = d.xz / (y + 0.1);
        float base = n1(pc * 0.021 + uTemps * vec2(0.00042, 0.0002)) * 0.62 + n2(pc * 0.06 - uTemps * vec2(0.0005, 0.0003)) * 0.38;
        float nuage = smoothstep(0.5, 0.86, base) * smoothstep(0.015, 0.11, y);
        float versAstre = pow(max(dot(d, uAstreDir), 0.0), 10.0);
        vec3 cn = uNuage * (0.5 + 0.7 * n2(pc * 0.13)) + uAstre * versAstre * 0.8;
        col = mix(col, cn, nuage * 0.62);
        gl_FragColor = vec4(col, nuage);
      }`,
  });
  const scenePetite = new THREE.Scene();
  const oeil = new THREE.Camera();
  scenePetite.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), petit));

  const uDome = {
    uCiel: { value: cible.texture }, uBruit: u.uBruit, uTemps: u.uTemps, uEtoiles: { value: 1 }, uAstreDir: u.uAstreDir, uAstre: u.uAstre,
    uLune: { value: 1 }, uPhase: { value: 0.5 }, uBrume: { value: new THREE.Color() },
  };
  const dome = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 24), new THREE.ShaderMaterial({
    uniforms: uDome, side: THREE.BackSide, depthWrite: false, depthTest: false,
    vertexShader: "varying vec3 vD; void main() { vD = position; vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0); gl_Position = p.xyww; }",
    fragmentShader: `
      uniform sampler2D uCiel, uBruit; uniform float uTemps, uEtoiles, uLune, uPhase; uniform vec3 uAstreDir, uAstre, uBrume; varying vec3 vD;
      ${GLSL_CIEL}
      vec3 h33(vec3 p) { p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.xxy + p.yxx) * p.zyx); }
      // une étoile au plus par case d'une grille posée sur la sphère : son éclat, sa teinte et son scintillement
      vec3 etoiles(vec3 d, float grille, float seuil, float finesse) {
        vec3 p = d * grille, i = floor(p), a = h33(i);
        if (a.x > seuil) return vec3(0.0);
        vec3 e = normalize(i + 0.2 + 0.6 * h33(i + 17.0));
        float s = acos(clamp(dot(d, e), -1.0, 1.0));
        float scint = 0.72 + 0.28 * sin(uTemps * (1.2 + a.y * 3.5) + a.z * 40.0);
        float eclat = pow(a.y, 9.0) * 4.2 + 0.16;
        vec3 teinte = mix(vec3(0.72, 0.82, 1.0), vec3(1.0, 0.82, 0.74), a.z);
        return teinte * eclat * scint * smoothstep(finesse * (0.7 + a.y * a.y * 0.7), 0.0, s);
      }
      void main() {
        vec3 d = normalize(vD);
        vec4 fond = texture2D(uCiel, uvCiel(d));
        vec3 col = fond.rgb;
        float clair = 1.0 - fond.a * 0.85;
        if (uEtoiles > 0.01 && d.y > -0.02) {
          float px = max(length(fwidth(d)), 0.0006);
          float bande = exp(-pow(dot(d, normalize(vec3(0.55, 0.42, 0.72))) * 3.4, 2.0)); // la voie lactée
          float poussiere = texture2D(uBruit, d.xz * 0.7 + d.y * 0.3).r;
          col += vec3(0.42, 0.34, 0.78) * bande * (0.25 + poussiere * poussiere) * 0.12 * uEtoiles * clair;
          vec3 et = etoiles(d, 64.0, 0.06 + bande * 0.06, px * 1.3) + etoiles(d.zxy, 120.0, 0.05 + bande * 0.2, px * 1.0) * 0.5;
          col += et * uEtoiles * clair * smoothstep(0.0, 0.16, d.y);
        }
        // la lune du jour (sa vraie phase) ou le soleil, avec leur halo
        float cosA = dot(d, uAstreDir); float ang = acos(clamp(cosA, -1.0, 1.0));
        if (uLune > 0.5) {
          float R = 0.056;
          if (ang < R * 1.15) {
            vec3 cx = normalize(cross(vec3(0.0, 1.0, 0.0), uAstreDir)), cy = cross(uAstreDir, cx);
            vec2 q = vec2(dot(d, cx), dot(d, cy)) / sin(R); float r2 = dot(q, q);
            vec3 n = vec3(q, sqrt(max(0.0, 1.0 - r2)));
            float aPh = uPhase * 6.2831853; vec3 lum = vec3(sin(aPh), 0.12, -cos(aPh));
            float jourLune = smoothstep(-0.08, 0.22, dot(n, normalize(lum)));
            float mers = texture2D(uBruit, q * 0.11 + 0.31).r * 0.65 + texture2D(uBruit, q * 0.31 + 0.1).g * 0.35;
            vec3 sol = vec3(1.0, 0.96, 0.88) * (0.42 + 0.72 * smoothstep(0.3, 0.66, mers)) * (0.72 + 0.28 * n.z);
            float bord = smoothstep(1.0, 0.94, sqrt(r2));
            col = mix(col, sol * (0.03 + jourLune * 1.02), bord * (0.35 + 0.65 * clair));
          }
          col += uAstre * (exp(-ang * 15.0) * 0.34 + exp(-ang * 4.2) * 0.07) * (0.5 + 0.5 * clair);
        } else {
          col += uAstre * (smoothstep(0.034, 0.028, ang) * 9.0 + exp(-ang * 9.0) * 0.55 + exp(-ang * 2.6) * 0.12);
        }
        gl_FragColor = vec4(col, 1.0);
      }`,
  }));
  dome.frustumCulled = false;
  dome.renderOrder = -100;

  let tour = 0;
  return {
    dome, texture: cible.texture, uniforms: u, uDome,
    // refait la petite image du ciel (une image sur « tous »)
    dessiner(rendu, t, tous = 2, force = false) {
      u.uTemps.value = t;
      if (!force && tour++ % tous) return;
      const avant = rendu.getRenderTarget();
      rendu.setRenderTarget(cible);
      rendu.render(scenePetite, oeil);
      rendu.setRenderTarget(avant);
    },
    regler(p, { fete = 0 } = {}) {
      u.uHaut.value.copy(p.haut); u.uMilieu.value.copy(p.milieu); u.uBas.value.copy(p.bas); u.uLueur.value.copy(p.lueur); u.uNuage.value.copy(p.nuage);
      u.uAstre.value.copy(p.astre); u.uAurore.value = p.aurore; u.uFete.value = fete;
      uDome.uEtoiles.value = p.etoiles; uDome.uBrume.value.copy(p.brume);
    },
    detruire() { cible.dispose(); petit.dispose(); dome.geometry.dispose(); dome.material.dispose(); },
  };
}
