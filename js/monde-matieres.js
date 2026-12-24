// LE MONDE (l'accueil de la VF 1.0) : les matières. Toutes partagent les mêmes réglages (« communs ») : la lune ou le soleil, la
// lumière du ciel, la nuit, la brume, le faisceau du phare. Une seule heure pour toute la mer.
import * as THREE from "./three-r170.module.min.js";

export function creerCommuns() {
  return {
    uTemps: { value: 0 }, uNuit: { value: 1 }, uAstreDir: { value: new THREE.Vector3(-0.4, 0.4, -0.8).normalize() }, uAstre: { value: new THREE.Color() },
    uAmbHaut: { value: new THREE.Color() }, uAmbBas: { value: new THREE.Color() }, uBrume: { value: new THREE.Color() }, uBrumeForce: { value: 0.0036 },
    uPhare: { value: new THREE.Vector4(0, 0, 0, 0) }, uPhareCoul: { value: new THREE.Color(1, 0.75, 0.5) }, uFenetres: { value: 0.6 }, uFeux: { value: new THREE.Color(0, 0, 0) },
    uEnseigne: { value: 0 }, uNeige: { value: 0 },
  };
}
const NOMS = ["uTemps", "uNuit", "uAstreDir", "uAstre", "uAmbHaut", "uAmbBas", "uBrume", "uBrumeForce", "uPhare", "uPhareCoul", "uFenetres", "uFeux", "uEnseigne", "uNeige"];
export const COMMUNS = `
  uniform float uTemps, uNuit, uBrumeForce, uFenetres, uEnseigne, uNeige; uniform vec3 uAstreDir, uAstre, uAmbHaut, uAmbBas, uBrume, uPhareCoul, uFeux; uniform vec4 uPhare;
  vec3 brume(vec3 col, vec3 p) { float d = length(cameraPosition - p); float bas = exp(-max(0.0, p.y) * 0.018); return mix(col, uBrume, 1.0 - exp(-pow(d * uBrumeForce, 1.35) * mix(0.55, 1.0, bas))); }
  float h11(float n) { return fract(sin(n * 127.1) * 43758.5453); }
  // la lumière des lettres géantes sur ce qui passe à côté : rose à gauche, violette à droite
  vec3 enseigne(vec3 p, vec3 n) {
    vec3 d = vec3(clamp(p.x, -37.0, 37.0) - p.x, 8.0 - p.y, clamp(p.z, -1.0, 4.0) - p.z); float l = length(d);
    return mix(vec3(1.0, 0.2, 0.44), vec3(0.34, 0.12, 1.0), clamp((p.x + 37.0) / 74.0, 0.0, 1.0)) * uEnseigne * (0.3 + 0.7 * max(dot(n, d / max(l, 0.01)), 0.0)) * exp(-l * 0.06);
  }
  // à Noël, la neige tient sur tout ce qui regarde le ciel (uNeige : 0 le reste de l'année) ; elle garde les ombres de l'image
  vec3 neiger(vec3 b, vec3 n, vec3 p, vec2 u) {
    if (uNeige < 0.01) return b;
    float l = clamp(dot(b, vec3(0.33)), 0.0, 1.0), g = sin(u.x * 310.0 + sin(u.y * 190.0) * 1.4) * sin(u.y * 270.0 + sin(u.x * 230.0) * 1.6);
    float q = smoothstep(0.42, 0.68, n.y + g * 0.08 + (l - 0.3) * 0.15) * smoothstep(0.5, 1.8, p.y) * uNeige;
    return mix(b, vec3(0.8, 0.87, 1.0) * (0.62 + 0.55 * sqrt(l)), q);
  }`;
export const avecCommuns = (communs, plus = {}) => { const o = { ...plus }; for (const n of NOMS) o[n] = communs[n]; return o; };
const avec = avecCommuns;
const POSE = `
  #ifdef USE_INSTANCING
    mat4 pose = modelMatrix * instanceMatrix;
  #else
    mat4 pose = modelMatrix;
  #endif
`;

// ---------- un modèle cuit (l'atlas) : le jour, son image telle quelle ; la nuit, la lune, le ciel et ses propres lanternes ----------
export function matiereCuite(communs, atlas, { vent = false, teinte = null, lueur = 1, chaud = [1, 0.56, 0.24] } = {}) {
  return new THREE.ShaderMaterial({
    uniforms: avec(communs, { uAtlas: { value: atlas }, uC1: { value: new THREE.Color(teinte?.[0] || "#ffffff").convertSRGBToLinear() }, uC2: { value: new THREE.Color(teinte?.[1] || "#ffffff").convertSRGBToLinear() }, uLueurForce: { value: lueur }, uChaud: { value: new THREE.Vector3(...chaud) } }),
    defines: { ...(vent ? { VENT: 1 } : {}), ...(teinte ? { TEINTE: 1 } : {}) },
    vertexShader: `
      uniform float uTemps; attribute float lueur;
      #if defined(VENT) || defined(TEINTE)
        attribute vec3 couleur;
      #endif
      varying vec2 vUv; varying vec3 vP, vN; varying float vL; varying vec3 vC;
      void main() {
        vUv = uv; vL = lueur; vC = vec3(1.0); vec3 p = position;
        #ifdef VENT
          float v5 = 1.0 - couleur.g; float ph = uTemps * 1.25 + position.x * 0.7 + position.z * 0.55;
          if (v5 > 0.01 && couleur.b > 0.5) { p.x += (sin(ph) * 0.05 + sin(ph * 2.3 + 1.7) * 0.016) * v5; p.z += cos(ph * 0.8 + 0.6) * 0.034 * v5; }
        #endif
        #ifdef TEINTE
          vC = couleur;
        #endif
        ${POSE}
        vec4 w = pose * vec4(p, 1.0); vP = w.xyz; vN = normalize(mat3(pose) * normal);
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: `${COMMUNS}
      uniform sampler2D uAtlas; uniform vec3 uC1, uC2, uChaud; uniform float uLueurForce; varying vec2 vUv; varying vec3 vP, vN, vC; varying float vL;
      void main() {
        vec3 base = texture2D(uAtlas, vUv).rgb;
        #ifdef TEINTE
          base *= vC.r > 0.5 && vC.g < 0.5 ? uC1 : vC.g > 0.5 && vC.r < 0.5 ? uC2 : vec3(1.0);
        #endif
        vec3 N = normalize(vN); if (!gl_FrontFacing) N = -N;
        base = neiger(base, N, vP, vUv);
        float ndl = max(dot(N, uAstreDir), 0.0);
        // de jour, la lumière est déjà dans l'image
        vec3 jour = base * mix(uAmbHaut * 0.5 + uAstre * 0.42, vec3(1.18), 0.45);
        // de nuit : le ciel au-dessus, l'eau en dessous, la lune, puis la lueur chaude des lanternes
        float creux = 0.55 + 0.45 * smoothstep(0.02, 0.5, dot(base, vec3(0.33)));
        vec3 nuit = base * (mix(uAmbBas, uAmbHaut, N.y * 0.5 + 0.5) * creux + uAstre * (ndl * 0.62 + pow(1.0 - max(dot(N, normalize(cameraPosition - vP)), 0.0), 3.0) * 0.16));
        float vac = 0.93 + 0.07 * sin(uTemps * 5.3 + vP.x * 1.7) * sin(uTemps * 3.1 + vP.z * 1.3);
        nuit += base * uChaud * vL * uLueurForce * 3.4 * vac;
        // le faisceau du phare et les feux d'artifice éclairent ce qu'ils touchent
        vec2 dp = vP.xz - uPhare.xy; float lp = max(length(dp), 0.01); float aligne = dot(dp / lp, vec2(cos(uPhare.z), sin(uPhare.z)));
        nuit += base * uPhareCoul * smoothstep(0.985, 1.0, aligne) * uPhare.w * exp(-lp * 0.006) * 0.8 * smoothstep(3.0, 14.0, lp);
        nuit += base * (uFeux * (0.35 + 0.65 * max(N.y, 0.0)) + enseigne(vP, N));
        gl_FragColor = vec4(brume(mix(jour, nuit, uNuit), vP), 1.0);
      }`,
  });
}
// ---------- les lettres de BARHAW : deux images. Le jour cuit par Blender, et la lumière de leurs propres néons, ampoules et
// fenêtres, cuite à part dans le noir complet : chaque lettre peut donc s'allumer, grésiller ou s'éteindre toute seule ----------
export function matiereLettre(communs, jour, nuit, allume, { force = 1, coupe = { value: -99 } } = {}) {
  return new THREE.ShaderMaterial({
    uniforms: avec(communs, { uAtlas: { value: jour }, uPropre: { value: nuit }, uAllume: allume, uForce: { value: force }, uCoupe: coupe }),
    vertexShader: `varying vec2 vUv; varying vec3 vP, vN;
      void main() { vUv = uv; ${POSE} vec4 w = pose * vec4(position, 1.0); vP = w.xyz; vN = normalize(mat3(pose) * normal); gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `${COMMUNS}
      uniform sampler2D uAtlas, uPropre; uniform float uAllume, uForce, uCoupe; varying vec2 vUv; varying vec3 vP, vN;
      void main() {
        if (vP.y < uCoupe) discard; // sur téléphone, BAR est monté sur son échafaudage : ses rochers restent en bas
        vec3 base = texture2D(uAtlas, vUv).rgb, l = texture2D(uPropre, vUv).rgb; l *= l * 6.0; // l'image garde la racine de la lumière
        l = l * 1.9 / (1.0 + max(l.r, max(l.g, l.b)) * 1.5) * mix(0.26, 1.2, smoothstep(0.03, 0.42, dot(base, vec3(0.33)))); // les néons n'écrasent pas la peinture : on voit encore le bois nu et la rouille
        vec3 N = normalize(vN); if (!gl_FrontFacing) N = -N;
        base = neiger(base, N, vP, vUv);
        vec3 jour = base * mix(uAmbHaut * 0.5 + uAstre * 0.42, vec3(1.18), 0.45);
        float creux = 0.55 + 0.45 * smoothstep(0.02, 0.5, dot(base, vec3(0.33)));
        vec3 nuit = base * (mix(uAmbBas, uAmbHaut, N.y * 0.5 + 0.5) * creux + uAstre * (max(dot(N, uAstreDir), 0.0) * 0.62 + pow(1.0 - max(dot(N, normalize(cameraPosition - vP)), 0.0), 3.0) * 0.16) + uFeux * (0.35 + 0.65 * max(N.y, 0.0)));
        nuit += l * uAllume * uForce;
        gl_FragColor = vec4(brume(mix(jour + l * uAllume * 0.12, nuit, uNuit), vP), 1.0);
      }`,
  });
}
// un tube de néon : un cœur presque blanc, un bord de sa couleur ; éteint, il reste un tube de verre teinté
export function matiereNeon(communs, couleur, allume, { force = 3.1 } = {}) {
  return new THREE.ShaderMaterial({
    uniforms: avec(communs, { uCouleur: { value: new THREE.Color(couleur).convertSRGBToLinear() }, uAllume: allume, uForce: { value: force } }),
    vertexShader: `varying vec3 vP, vN; void main() { ${POSE} vec4 w = pose * vec4(position, 1.0); vP = w.xyz; vN = normalize(mat3(pose) * normal); gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `${COMMUNS} uniform vec3 uCouleur; uniform float uForce, uAllume; varying vec3 vP, vN;
      void main() { float f = max(dot(normalize(vN), normalize(cameraPosition - vP)), 0.0);
        vec3 c = mix(uCouleur, uCouleur * 0.45 + 0.55, pow(f, 3.0) * 0.55) * (0.94 + 0.06 * sin(uTemps * 9.0 + vP.y * 0.7));
        vec3 eteint = uCouleur * 0.05 + pow(f, 8.0) * 0.03 * uAstre;
        gl_FragColor = vec4(brume(mix(uCouleur * 0.55 + 0.25 + c * uAllume * 0.5, eteint + c * uForce * uAllume, uNuit), vP), 1.0); }`,
  });
}
// les ampoules du bord : une lumière court le long de chaque lettre, comme sur les vieilles enseignes de fête foraine
export function matiereAmpoules(communs, allume, { force = 5 } = {}) {
  return new THREE.ShaderMaterial({
    uniforms: avec(communs, { uAllume: allume, uForce: { value: force } }),
    vertexShader: `attribute float numero; varying float vNum; varying vec3 vP; void main() { vNum = numero; ${POSE} vec4 w = pose * vec4(position, 1.0); vP = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `${COMMUNS} uniform float uForce, uAllume; varying float vNum; varying vec3 vP;
      void main() { float n = floor(vNum + 0.5), a = h11(n + 1.3);
        float court = 0.5 + 0.5 * cos((n / 9.0 - uTemps * 0.42) * 6.2831853); // le courant qui passe d'ampoule en ampoule
        float use = a > 0.94 ? 0.35 + 0.35 * smoothstep(-0.2, 0.5, sin(uTemps * (1.1 + a) + a * 90.0)) : 1.0; // les plus vieilles faiblissent
        vec3 c = mix(vec3(1.0, 0.5, 0.17), vec3(1.0, 0.7, 0.38), court);
        gl_FragColor = vec4(brume(mix(vec3(0.95, 0.86, 0.7) + c * uAllume * 0.3, vec3(0.05, 0.045, 0.05) + c * uForce * uAllume * use * (0.42 + 0.75 * court * court), uNuit), vP), 1.0); }`,
  });
}
// ---------- un chat assis là-haut : son image, toujours tournée vers nous, éclairée par l'enseigne ----------
export function matierePortrait(communs, image, { lumiere = 0x3a1a30 } = {}) {
  return new THREE.ShaderMaterial({
    uniforms: avec(communs, { uT: { value: image }, uLumiere: { value: new THREE.Color(lumiere).convertSRGBToLinear() }, uAllume: { value: 1 }, uMiroir: { value: 1 } }),
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
    vertexShader: "varying vec2 vUv; varying vec3 vP; void main() { vUv = uv; vec4 w = modelMatrix * vec4(position, 1.0); vP = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }",
    fragmentShader: `${COMMUNS} uniform sampler2D uT; uniform vec3 uLumiere; uniform float uAllume; varying vec2 vUv; varying vec3 vP;
      void main() { vec4 t = texture2D(uT, vUv); if (t.a < 0.02) discard; vec3 b = t.rgb / max(t.a, 0.001);
        vec3 nuit = b * (uAmbHaut * 0.9 + uAstre * 0.35 + uLumiere * 1.5 * uAllume * (1.15 - vUv.y * 0.55));
        gl_FragColor = vec4(brume(mix(b, nuit, uNuit), vP), t.a); }`,
  });
}
// ---------- une matière unie (les fanions, le bois, l'or…), avec la même lumière ----------
export function matiereUnie(communs, couleur, { deux = false, flotte = false, lueur = 0, transparent = false, opacite = 1 } = {}) {
  return new THREE.ShaderMaterial({
    uniforms: avec(communs, { uCouleur: { value: new THREE.Color(couleur).convertSRGBToLinear() }, uPropre: { value: lueur }, uOpacite: { value: opacite } }),
    side: deux ? THREE.DoubleSide : THREE.FrontSide, transparent, depthWrite: !transparent, defines: flotte ? { FLOTTE: 1 } : {},
    vertexShader: `uniform float uTemps; varying vec3 vP, vN;
      void main() { vec3 p = position;
        #ifdef FLOTTE
          p.z += sin(uTemps * 3.2 + position.x * 5.0 + position.y * 2.0) * 0.06 * clamp(abs(position.x) * 2.0, 0.0, 1.0);
        #endif
        ${POSE}
        vec4 w = pose * vec4(p, 1.0); vP = w.xyz; vN = normalize(mat3(pose) * normal); gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `${COMMUNS} uniform vec3 uCouleur; uniform float uPropre, uOpacite; varying vec3 vP, vN;
      void main() { vec3 N = normalize(vN); if (!gl_FrontFacing) N = -N;
        vec3 l = mix(uAmbBas, uAmbHaut, N.y * 0.5 + 0.5) * 1.1 + uAstre * max(dot(N, uAstreDir), 0.0) * 0.6 + mix(vec3(0.5), vec3(0.0), uNuit) + uFeux * 0.5 + enseigne(vP, N) * uNuit;
        gl_FragColor = vec4(brume(uCouleur * (l + uPropre), vP), uOpacite); }`,
  });
}
// ---------- les fenêtres : chacune a son habitant (allumée ou non, selon le nombre de membres en ligne) ----------
export function matiereVitres(communs, { couleur = 0xffb257, force = 3.2, toutes = false } = {}) {
  return new THREE.ShaderMaterial({
    uniforms: avec(communs, { uCouleur: { value: new THREE.Color(couleur).convertSRGBToLinear() }, uForce: { value: force } }), defines: toutes ? { TOUTES: 1 } : {},
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    vertexShader: `attribute float numero; varying float vNum; varying vec3 vP; void main() { vNum = numero; ${POSE} vec4 w = pose * vec4(position, 1.0); vP = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `${COMMUNS} uniform vec3 uCouleur; uniform float uForce; varying float vNum; varying vec3 vP;
      void main() {
        float num = floor(vNum + 0.5), a = h11(num + 3.7), b = h11(num * 1.7 + 9.1);
        #ifdef TOUTES
          float allumee = 1.0;
        #else
          float allumee = smoothstep(uFenetres + 0.02, uFenetres - 0.02, a);
        #endif
        float feu = 0.88 + 0.12 * sin(uTemps * (1.5 + b * 3.0) + a * 40.0);
        vec3 c = mix(uCouleur, uCouleur * vec3(1.0, 0.72, 0.62), b * 0.6);
        vec3 nuit = mix(vec3(0.012, 0.012, 0.03), c * uForce * feu * (0.65 + 0.7 * b), allumee);
        gl_FragColor = vec4(brume(mix(vec3(0.06, 0.1, 0.14), nuit, uNuit), vP), 1.0); }`,
  });
}
// ---------- ce qui brille tout seul (les lanternes, les lucioles, la lave, les cristaux) ----------
export function matiereLumiere(communs, couleur, force = 7, { jour = 1.0, bat = 0 } = {}) {
  return new THREE.ShaderMaterial({
    uniforms: avec(communs, { uCouleur: { value: new THREE.Color(couleur).convertSRGBToLinear() }, uForce: { value: force }, uJour: { value: jour }, uBat: { value: bat } }),
    vertexShader: `varying vec3 vP; void main() { ${POSE} vec4 w = pose * vec4(position, 1.0); vP = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `${COMMUNS} uniform vec3 uCouleur; uniform float uForce, uJour, uBat; varying vec3 vP;
      void main() { float f = mix(uJour, uForce, uNuit) * (0.92 + 0.08 * sin(uTemps * 6.0 + vP.x * 2.0) + uBat * sin(uTemps * 1.3 + vP.x + vP.z)); gl_FragColor = vec4(brume(uCouleur * f, vP), 1.0); }`,
  });
}
// ---------- au bord de l'eau : le ressac, et l'ombre des quais ----------
export function matiereRivage(communs, ressac) {
  return new THREE.ShaderMaterial({
    uniforms: avec(communs), transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4,
    vertexShader: "varying vec2 vUv; varying vec3 vP; void main() { vUv = uv; vec4 w = modelMatrix * vec4(position, 1.0); w.y += 0.34; vP = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }",
    fragmentShader: `${COMMUNS} varying vec2 vUv; varying vec3 vP;
      float h21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
      float br(vec2 p, float per) { vec2 i = floor(p), f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f); float x0 = mod(i.x, per), x1 = mod(i.x + 1.0, per);
        return mix(mix(h21(vec2(x0, i.y)), h21(vec2(x1, i.y)), u.x), mix(h21(vec2(x0, i.y + 1.0)), h21(vec2(x1, i.y + 1.0)), u.x), u.y); }
      void main() {
        vec2 q = vec2(vUv.x, 1.0 - vUv.y); float g1 = br(vec2(q.x * 6.0, q.y * 5.0 + uTemps * 0.22), 96.0), g2 = br(vec2(q.x * 14.0 + 5.0, q.y * 11.0 - uTemps * 0.31), 224.0), grain = g1 * 0.55 + g2 * 0.45;
        float dent = smoothstep(0.5, 0.92, (1.0 - abs(g1 * 2.0 - 1.0)) * 0.72 + g2 * 0.42);
        vec3 blanc = mix(vec3(0.97, 0.99, 1.0), vec3(0.4, 0.44, 0.78), uNuit);
        ${ressac ? `
        float a = 0.0;
        for (int k = 0; k < 2; k++) {
          float fk = float(k), t = fract(uTemps * 0.085 + fk * 0.5 + br(vec2(q.x * 0.375 + fk * 3.0, fk * 9.0), 6.0) * 0.5), av = smoothstep(0.0, 0.58, t), re = smoothstep(0.58, 1.0, t);
          float front = mix(0.96, 0.05, av) + re * 0.2, dv = q.y - front, fo = smoothstep(0.0, 0.22, t) * (1.0 - re);
          a = max(a, (smoothstep(-0.035, 0.0, dv) * smoothstep(0.11, 0.01, dv) * (0.5 + 0.5 * smoothstep(0.25, 0.6, grain)) + smoothstep(0.0, 0.06, dv) * smoothstep(0.55, 0.08, dv) * dent * 0.8) * fo);
        }
        a = max(a, smoothstep(0.1, 0.0, q.y) * smoothstep(0.35, 0.65, grain) * 0.7) * smoothstep(1.0, 0.85, q.y);
        gl_FragColor = vec4(brume(blanc, vP), clamp(a, 0.0, 1.0) * 0.85);` : `
        float tache = step(1.5, q.y), loin = clamp(q.y - 2.0 * tache, 0.0, 1.0), ombre = pow(1.0 - loin, 1.7) * 0.5;
        gl_FragColor = vec4(brume(mix(vec3(0.01, 0.05, 0.07), vec3(0.004, 0.006, 0.02), uNuit), vP), ombre);`}
      }`,
  });
}
// ---------- le halo d'une lanterne : un petit disque doux tourné vers l'œil ----------
export function creerHalos(communs, liste) {
  const n = liste.length, geo = new THREE.InstancedBufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3));
  geo.setIndex([0, 1, 2, 0, 2, 3]);
  const lieu = new Float32Array(n * 4), coul = new Float32Array(n * 3);
  liste.forEach((h, k) => { lieu.set([h.x, h.y, h.z, h.r], k * 4); coul.set(h.c || [1, 0.62, 0.28], k * 3); });
  const aL = new THREE.InstancedBufferAttribute(lieu, 4), aC = new THREE.InstancedBufferAttribute(coul, 3);
  geo.setAttribute("lieu", aL); geo.setAttribute("teinte", aC);
  geo.instanceCount = n;
  const m = new THREE.Mesh(geo, new THREE.ShaderMaterial({
    uniforms: avec(communs, { uForce: { value: 1 } }), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `attribute vec4 lieu; attribute vec3 teinte; uniform float uTemps; varying vec2 vQ; varying vec3 vT, vP;
      void main() { vQ = position.xy; vT = teinte; vec4 v = viewMatrix * modelMatrix * vec4(lieu.xyz, 1.0); vP = (modelMatrix * vec4(lieu.xyz, 1.0)).xyz;
        float b = 0.9 + 0.1 * sin(uTemps * 4.0 + lieu.x * 3.0) * sin(uTemps * 2.3 + lieu.z * 5.0); v.xy += position.xy * lieu.w * b; v.z += lieu.w * 0.35; gl_Position = projectionMatrix * v; }`,
    fragmentShader: `${COMMUNS} uniform float uForce; varying vec2 vQ; varying vec3 vT, vP;
      void main() { float d = length(vQ); if (d > 1.0) discard; float a = pow(1.0 - d, 2.6) * 0.55 + pow(1.0 - d, 9.0) * 1.6; float loin = length(cameraPosition - vP);
        gl_FragColor = vec4(vT * a * uForce * uNuit * exp(-pow(loin * uBrumeForce * 0.8, 1.35)), 1.0); }`,
  }));
  m.frustumCulled = false; m.renderOrder = 6;
  m.userData.maj = () => { aL.needsUpdate = true; aC.needsUpdate = true; };
  m.userData.lieu = lieu; m.userData.teinte = coul;
  return m;
}

// ---------- préparer un modèle : ses lanternes, la lueur reçue par chaque sommet, le numéro de chaque fenêtre ----------
const v = new THREE.Vector3();
function morceaux(geo) { // les parties séparées d'une maille (une lanterne, une fenêtre) : [ { sommets } ]
  const n = geo.attributes.position.count, pere = new Int32Array(n).map((_, i) => i);
  const racine = (i) => { while (pere[i] !== i) { pere[i] = pere[pere[i]]; i = pere[i]; } return i; };
  const ix = geo.index.array;
  const cle = new Map(), p = geo.attributes.position; // deux sommets au même endroit sont le même
  for (let i = 0; i < n; i++) { const k = `${Math.round(p.getX(i) * 200)},${Math.round(p.getY(i) * 200)},${Math.round(p.getZ(i) * 200)}`; if (cle.has(k)) pere[racine(i)] = racine(cle.get(k)); else cle.set(k, i); }
  for (let t = 0; t < ix.length; t += 3) { const a = racine(ix[t]); pere[racine(ix[t + 1])] = a; pere[racine(ix[t + 2])] = a; }
  const g = new Map();
  for (let i = 0; i < n; i++) { const r = racine(i); if (!g.has(r)) g.set(r, []); g.get(r).push(i); }
  return [...g.values()];
}
// un numéro par morceau (une ampoule, une fenêtre), dans l'ordre où Blender les a posés : le long du contour
export function numeroter(geo, depart = 0) {
  const num = new Float32Array(geo.attributes.position.count), m = morceaux(geo).sort((a, b) => a[0] - b[0]);
  m.forEach((s, k) => { for (const i of s) num[i] = k + 1 + depart; });
  geo.setAttribute("numero", new THREE.BufferAttribute(num, 1));
  return m.length;
}
export function preparerModele(racine, { portee = 1.15 } = {}) {
  const lampes = [];
  racine.updateMatrixWorld(true);
  const inv = racine.matrixWorld.clone().invert();
  racine.traverse((m) => {
    if (!m.isMesh) return;
    const nom = m.userData.matiere, geo = m.geometry;
    if (nom === "vitre") numeroter(geo);
    if (["lumiere", "vitre", "feu", "luciole", "astre"].includes(nom)) {
      const M = inv.clone().multiply(m.matrixWorld);
      for (const s of morceaux(geo)) {
        const c = new THREE.Vector3(); let r = 0;
        for (const i of s) c.add(v.fromBufferAttribute(geo.attributes.position, i).applyMatrix4(M));
        c.divideScalar(s.length);
        for (const i of s) r = Math.max(r, v.fromBufferAttribute(geo.attributes.position, i).applyMatrix4(M).distanceTo(c));
        lampes.push({ x: c.x, y: c.y, z: c.z, r, genre: nom });
      }
    }
  });
  // la lueur : chaque lanterne éclaire autour d'elle (les fenêtres un peu moins)
  const cases = new Map(), pas = portee * 1.6, cleDe = (x, y, z) => `${Math.floor(x / pas)},${Math.floor(y / pas)},${Math.floor(z / pas)}`;
  for (const l of lampes) { const k = cleDe(l.x, l.y, l.z); if (!cases.has(k)) cases.set(k, []); cases.get(k).push(l); }
  racine.traverse((m) => {
    if (!m.isMesh || !m.userData.matiere.startsWith("atlas")) return;
    const geo = m.geometry, p = geo.attributes.position, L = new Float32Array(p.count), M = inv.clone().multiply(m.matrixWorld);
    if (!geo.attributes.normal) geo.computeVertexNormals();
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i).applyMatrix4(M);
      const cx = Math.floor(v.x / pas), cy = Math.floor(v.y / pas), cz = Math.floor(v.z / pas);
      let s = 0;
      for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (let c = -1; c <= 1; c++) {
        const g = cases.get(`${cx + a},${cy + b},${cz + c}`);
        if (!g) continue;
        for (const l of g) {
          const d2 = (v.x - l.x) ** 2 + (v.y - l.y) ** 2 + (v.z - l.z) ** 2, R = portee * (l.genre === "vitre" ? 0.62 : 1);
          if (d2 < R * R * 2.4) { const k = Math.max(0, 1 - Math.sqrt(d2) / (R * 1.55)); s += k * k * (l.genre === "vitre" ? 0.3 : 1); }
        }
      }
      L[i] = Math.min(1.6, s);
    }
    geo.setAttribute("lueur", new THREE.BufferAttribute(L, 1));
  });
  return lampes;
}

// ---------- ce qui bouge dans un modèle (les « extras » posés dans Blender) ----------
const axeDe = (a) => (Array.isArray(a) ? new THREE.Vector3(a[0], a[2], -a[1]).normalize() : a === "x" ? new THREE.Vector3(1, 0, 0) : a === "y" ? new THREE.Vector3(0, 0, -1) : new THREE.Vector3(0, 1, 0));
export function animer(racine) {
  const liste = [], q = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0);
  racine.traverse((o) => {
    const u = o.userData;
    if (!u.anim || u.role === "repere") return;
    const q0 = o.quaternion.clone(), p0 = o.position.clone(), ph = u.phase || 0, vit = u.vitesse ?? 1, am = u.ampl ?? 0.3, axe = axeDe(u.axe);
    if (u.anim === "tourne") liste.push((s) => o.quaternion.copy(q0).multiply(q.setFromAxisAngle(axe, s * vit)));
    else if (u.anim === "balance") liste.push((s) => o.quaternion.copy(q0).multiply(q.setFromAxisAngle(axe, Math.sin(s * vit + ph) * am)));
    else if (u.anim === "flotte") liste.push((s) => { o.position.y = p0.y + Math.sin(s * 1.3 + ph) * am * 0.5 + 0.06; });
    else if (u.anim === "drapeau" || u.anim === "flamme") liste.push((s) => o.quaternion.copy(q0).multiply(q.setFromAxisAngle(Y, Math.sin(s * (u.anim === "flamme" ? 5 : 3) + ph) * 0.3)));
    else if (u.anim === "voile") { const k = Math.abs(axe.x) > 0.5 ? "x" : Math.abs(axe.y) > 0.5 ? "y" : "z"; liste.push((s) => { o.scale[k] = 1 + Math.sin(s * 1.7 + ph) * 0.06; }); }
    else if (u.anim === "marche" && Array.isArray(u.chemin) && u.chemin.length >= 6) {
      const c = u.chemin, pts = [];
      for (let k = 0; k + 2 < c.length; k += 3) pts.push(new THREE.Vector3(c[k], c[k + 2], -c[k + 1]));
      if (u.boucle) pts.push(pts[0].clone());
      const longs = []; let total = 0;
      for (let k = 0; k < pts.length - 1; k++) { const d = pts[k].distanceTo(pts[k + 1]); longs.push(d); total += d; }
      const tour = u.boucle ? total : total * 2, dep = ((ph % 1) + 1) % 1;
      liste.push((s) => {
        let d = (s * vit + dep * tour) % tour, sens = 1;
        if (!u.boucle && d > total) { d = tour - d; sens = -1; }
        let k = 0; while (k < longs.length - 1 && d > longs[k]) { d -= longs[k]; k++; }
        o.position.lerpVectors(pts[k], pts[k + 1], longs[k] ? Math.min(1, d / longs[k]) : 0);
        if (u.roulis) o.position.y += 0.05 + Math.sin(s * 1.6 + ph) * u.roulis * 0.2; else o.position.y += Math.abs(Math.sin(s * 9 + ph * 7)) * (u.saut ?? 0.02);
        o.rotation.set(0, Math.atan2(-(pts[k + 1].z - pts[k].z) * sens, (pts[k + 1].x - pts[k].x) * sens), 0);
      });
    }
  });
  return (s) => { for (const f of liste) f(s); };
}
