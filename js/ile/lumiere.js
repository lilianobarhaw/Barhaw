// LA LUMIÈRE : le soleil et ses ombres (douces au loin, nettes au contact), et la lumière qui rebondit partout (illumination globale).
// Pour les rebonds, l'île est aussi connue en petits cubes : des milliers de sondes y lancent des rayons, un étage à chaque image.
import { THREE, Passe, image, GRAIN, borne } from "./outils.js";
import { VOLUME } from "./nuages.js";

const C = THREE.ShaderChunk;
import { VOX, SONDES, OMBRE_LOIN } from "./etendue.js"; export { VOX };
const T = VOX.n.map((v) => v * VOX.pas), v3 = (a) => `vec3(${a.map((v) => v.toFixed(4)).join(", ")})`;

export const OMBRES = /* glsl */`
uniform highp sampler2DShadow tOmbre0, tOmbre1, tOmbre2; uniform highp sampler2D tOmbreC0, tOmbreC1; uniform mat4 uOmbreM[3]; uniform vec4 uOmbreR; uniform vec3 uSoleil; uniform float uN;
uniform sampler2D tOmbreNuages;
float depaq(vec4 v) { return dot(v, vec4(255.0 / 256.0, 255.0 / 65536.0, 255.0 / 16777216.0, 1.0 / 16777216.0)); }
float ombreNuage2(vec3 p) { vec2 q = p.xz - uSoleil.xz / max(uSoleil.y, 0.08) * p.y; return textureLod(tOmbreNuages, q / 2048.0 + 0.5, 0.0).r; }
// les ombres vues de loin, sans calcul fin (pour la brume et les rebonds)
float ombreSimple(vec3 p) { vec3 a = (uOmbreM[1] * vec4(p, 1.0)).xyz; if (all(greaterThan(a.xy, vec2(0.01))) && all(lessThan(a.xy, vec2(0.99))) && a.z < 1.0) return texture(tOmbre1, vec3(a.xy, a.z - 0.0006)); a = (uOmbreM[2] * vec4(p, 1.0)).xyz; if (any(lessThan(a.xy, vec2(0.004))) || any(greaterThan(a.xy, vec2(0.996))) || a.z > 1.0) return 1.0; return texture(tOmbre2, vec3(a.xy, a.z - 0.0012)); }`;

export const SOLEIL = /* glsl */`
vec2 vogel(int i, int n, float f) { float r = sqrt((float(i) + 0.5) / float(n)), t = float(i) * 2.39996323 + f; return r * vec2(cos(t), sin(t)); }
float disque0(vec3 c, float r, float f, int n) { float s = 0.0; for (int i = 0; i < n; i++) s += texture(tOmbre0, vec3(c.xy + vogel(i, n, f) * r, c.z)); return s / float(n); }
float disque1(vec3 c, float r, float f, int n) { float s = 0.0; for (int i = 0; i < n; i++) s += texture(tOmbre1, vec3(c.xy + vogel(i, n, f) * r, c.z)); return s / float(n); }
float disque2(vec3 c, float r, float f, int n) { float s = 0.0; for (int i = 0; i < n; i++) s += texture(tOmbre2, vec3(c.xy + vogel(i, n, f) * r, c.z)); return s / float(n); }
// le bord de l'ombre s'adoucit avec la distance entre l'objet et le sol
float ombreSoleil(vec3 p, vec3 n) {
  float f = grain(gl_FragCoord.xy, uN) * 6.2831853, nl = clamp(dot(n, uSoleil), 0.0, 1.0), k = 1.0 - nl; vec3 q; vec3 a = (uOmbreM[0] * vec4(p + n * uOmbreR.x * (0.7 + 2.2 * k) * 0.0012, 1.0)).xyz; vec2 b = abs(a.xy - 0.5) * 2.0; float d0 = max(b.x, b.y);
  vec3 a1 = (uOmbreM[1] * vec4(p + n * uOmbreR.y * (0.7 + 2.2 * k) * 0.0012, 1.0)).xyz; vec2 b1 = abs(a1.xy - 0.5) * 2.0; float d1 = max(b1.x, b1.y), s = 1.0;
  if (d1 > 0.88) { vec3 a2 = (uOmbreM[2] * vec4(p + n * uOmbreR.z * (0.8 + 2.0 * k) * 0.0012, 1.0)).xyz; vec2 b2 = abs(a2.xy - 0.5) * 2.0; s = max(b2.x, b2.y) < 0.995 && a2.z < 1.0 ? disque2(a2 - vec3(0.0, 0.0, 0.0004), 1.6 / OMBRE_T, f, 6) : 1.0; }
  if (d1 < 0.98) { float z = 0.0, m = 0.0; for (int i = 0; i < 5; i++) { float v = depaq(textureLod(tOmbreC1, a1.xy + vogel(i, 5, f) * (0.55 / uOmbreR.y), 0.0)); if (v < a1.z - 0.0004) { z += v; m += 1.0; } } float o = 1.0; if (m > 0.0) { float w = (a1.z - z / m) * uOmbreR.w * 0.028; o = disque1(a1 - vec3(0.0, 0.0, 0.00022), clamp(w / (2.0 * uOmbreR.y), 1.3 / OMBRE_T, 14.0 / OMBRE_T), f, 9); } s = mix(o, s, smoothstep(0.88, 0.98, d1)); }
  if (d0 < 0.98) { float z = 0.0, m = 0.0; for (int i = 0; i < 6; i++) { float v = depaq(textureLod(tOmbreC0, a.xy + vogel(i, 6, f) * (0.34 / uOmbreR.x), 0.0)); if (v < a.z - 0.0002) { z += v; m += 1.0; } } float o = 1.0; if (m > 0.0) { float w = (a.z - z / m) * uOmbreR.w * 0.024; o = disque0(a - vec3(0.0, 0.0, 0.00010), clamp(w / (2.0 * uOmbreR.x), 1.4 / OMBRE_T, 26.0 / OMBRE_T), f, 11); } s = mix(o, s, smoothstep(0.88, 0.98, d0)); }
  return s;
}`;

export const REBONDS = /* glsl */`
uniform highp sampler3D tGI; uniform float uGI, uAmbK; uniform sampler2D tEnv, tAO; uniform mat4 uAvantVP; uniform float uAOok;
void sh4(vec3 p, out vec4 r, out vec4 g, out vec4 b) { vec3 N = ${v3(SONDES)}, u = clamp((p - ${v3(VOX.o)}) / ${v3(T)}, 0.5 / N, 1.0 - 0.5 / N); r = textureLod(tGI, vec3(u.x / 3.0, u.yz), 0.0); g = textureLod(tGI, vec3((u.x + 1.0) / 3.0, u.yz), 0.0); b = textureLod(tGI, vec3((u.x + 2.0) / 3.0, u.yz), 0.0); }
float irr1(vec4 c, vec3 n) { float a = c.x * 0.886227, d = length(c.yzw) * 1.023328, l = dot(c.yzw, n) * 1.023328; d = min(d, a * 0.98 + 1e-6); return max(0.0, a + l * min(1.0, a * 0.98 / max(length(c.yzw) * 1.023328, 1e-6))); }
vec3 irradianceGI(vec3 p, vec3 n) { vec4 r, g, b; sh4(p + n * 1.9, r, g, b); return vec3(irr1(r, n), irr1(g, n), irr1(b, n)) * uAmbK; }
vec3 radianceGI(vec3 p, vec3 d) { vec4 r, g, b; sh4(p, r, g, b); return max(vec3(0.0), vec3(r.x, g.x, b.x) * 0.282095 + 0.488603 * vec3(dot(r.yzw, d), dot(g.yzw, d), dot(b.yzw, d)) * 0.8); }
vec3 envLod(vec3 d, float l) { return textureLod(tEnv, vec2(atan(d.z, d.x) * 0.15915494 + 0.5, asin(clamp(d.y, -1.0, 1.0)) * 0.31830989 + 0.5), l).rgb; }
float aoEcran(vec3 p) { vec4 q = uAvantVP * vec4(p, 1.0); vec2 u = q.xy / q.w * 0.5 + 0.5; if (uAOok < 0.5 || q.w <= 0.0 || any(lessThan(u, vec2(0.0))) || any(greaterThan(u, vec2(1.0)))) return 1.0; vec2 v = textureLod(tAO, u, 0.0).rg; return abs(v.g - q.w) > 0.12 * q.w + 0.25 ? 1.0 : v.r; }`;

// on remplace, dans three.js, la partie qui éclaire : tous les objets de l'île reçoivent la même lumière
export function installerLumiere({ ombre = 2048 } = {}) {
  if (C.ile) return; C.ile = "// l'île";
  C.lights_pars_begin += `\n#define OMBRE_T ${ombre.toFixed(1)}\n${GRAIN}\n${OMBRES}\n${SOLEIL}\n${REBONDS}\nuniform float uMouille, uNiveau;\nfloat ombreIci = 1.0; vec3 mondeP, mondeN;`;
  const a = C.lights_fragment_begin, d = a.indexOf("#if ( NUM_DIR_LIGHTS > 0 ) && defined( RE_Direct )"), f = a.indexOf("#if ( NUM_RECT_AREA_LIGHTS > 0 )");
  C.lights_fragment_begin = (a.slice(0, d) + /* glsl */`
mondeP = cameraPosition - transpose( mat3( viewMatrix ) ) * vViewPosition; mondeN = inverseTransformDirection( normal, viewMatrix );
#if ( NUM_DIR_LIGHTS > 0 ) && defined( RE_Direct )
	DirectionalLight directionalLight = directionalLights[ 0 ]; getDirectionalLightInfo( directionalLight, directLight );
	
	#ifdef FEUILLAGE
		ombreIci = ombreSoleil( mondeP + uSoleil * 0.10, uSoleil ) * ombreNuage2( mondeP );
	#else
		ombreIci = ombreSoleil( mondeP, inverseTransformDirection( nonPerturbedNormal, viewMatrix ) ) * ombreNuage2( mondeP );
	#endif
	 directLight.color *= ombreIci;
	RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
	#ifdef FEUILLAGE
		{ float vl = saturate( dot( geometryViewDir, - directLight.direction ) ), arr = saturate( - dot( geometryNormal, directLight.direction ) * 0.6 + 0.4 ); reflectedLight.directDiffuse += directLight.color * translucide * ( arr * 0.5 + 0.9 * pow( vl, 5.0 ) ) * RECIPROCAL_PI; }
	#endif
#endif
` + a.slice(f)).replace("vec3 irradiance = getAmbientLightIrradiance( ambientLightColor );", `float aoE = aoEcran( mondeP ); vec3 irradiance = irradianceGI( mondeP, mondeN ) * aoE * OCCLUSION;`)
    .replace("vec3 radiance = vec3( 0.0 );", /* glsl */`vec3 dirR = inverseTransformDirection( reflect( - geometryViewDir, geometryNormal ), viewMatrix ); dirR = normalize( mix( dirR, mondeN, material.roughness * material.roughness ) );
	vec3 radGI = radianceGI( mondeP + mondeN * 1.5, dirR ); float horizon = saturate( 1.0 + dot( dirR, mondeN ) * 1.4 ), libre = saturate( dot( radGI, vec3( 0.333 ) ) / max( dot( envLod( dirR, 6.0 ), vec3( 0.333 ) ), 1e-4 ) * 1.25 );
	vec3 radiance = mix( envLod( dirR, material.roughness * 7.0 ) * libre, radGI, smoothstep( 0.5, 0.85, material.roughness ) ) * horizon * mix( 1.0, aoE * OCCLUSION, 0.8 );`);
  C.lights_physical_fragment = "#ifndef OCCLUSION\n#define OCCLUSION 1.0\n#endif\n" + C.lights_physical_fragment;
  C.lights_fragment_maps = C.shadowmap_vertex = C.shadowmap_pars_vertex = C.shadowmap_pars_fragment = ""; // l'environnement et les ombres sont déjà là
}

const VIDE = () => { const t = new THREE.Data3DTexture(new Uint8Array(4), 1, 1, 1); t.needsUpdate = true; return t; };

export function creerLumiere(atmo, nuages, { ombre = 2048 } = {}) {
  const groupe = new THREE.Group();
  const R = [15, 54, OMBRE_LOIN.r], PROF = 420, casc = R.map((r, i) => {
    const l = new THREE.DirectionalLight(); l.castShadow = true; const s = l.shadow; s.mapSize.set(ombre, ombre); Object.assign(s.camera, { left: -r, right: r, top: r, bottom: -r, near: 1, far: i === 2 ? OMBRE_LOIN.prof : PROF }); s.camera.updateProjectionMatrix(); s.autoUpdate = false; s.needsUpdate = true;
    const d = new THREE.DepthTexture(ombre, ombre, THREE.UnsignedIntType); d.compareFunction = THREE.LessEqualCompare; d.minFilter = d.magFilter = THREE.LinearFilter;
    s.map = new THREE.WebGLRenderTarget(ombre, ombre, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthTexture: d }); s.map.texture.name = "ombre"; groupe.add(l, l.target); return l;
  }), soleil = casc[0]; // la première lampe éclaire ; les deux autres ne servent qu'aux ombres plus lointaines
  // les cubes de l'île (couleur, plein ou vide) et les sondes
  const [nx, ny, nz] = VOX.n, vox = new Uint8Array(nx * ny * nz * 4), tVox = new THREE.Data3DTexture(vox, nx, ny, nz); Object.assign(tVox, { format: THREE.RGBAFormat, type: THREE.UnsignedByteType, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: true, unpackAlignment: 1 });
  const [sx, sy, sz] = SONDES, mk = () => { const g = new THREE.WebGL3DRenderTarget(sx * 3, sy, sz, { depthBuffer: false }); Object.assign(g.texture, { type: THREE.HalfFloatType, format: THREE.RGBAFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false }); return g; };
  let G = [mk(), mk()], etage = 0, tour = 0; const feux = Array.from({ length: 8 }, () => new THREE.Vector4(0, -99, 0, 1)), feuxC = Array.from({ length: 8 }, () => new THREE.Vector3());
  const ON = image(256, 256, { type: THREE.UnsignedByteType, wrapS: THREE.ClampToEdgeWrapping });
  const U = { tOmbre0: { value: casc[0].shadow.map.depthTexture }, tOmbre1: { value: casc[1].shadow.map.depthTexture }, tOmbre2: { value: casc[2].shadow.map.depthTexture }, tOmbreC0: { value: casc[0].shadow.map.texture }, tOmbreC1: { value: casc[1].shadow.map.texture }, uOmbreM: { value: casc.map(() => new THREE.Matrix4()) }, uOmbreR: { value: new THREE.Vector4(...R, PROF) }, uSoleil: atmo.uSoleil, uN: { value: 0 }, tOmbreNuages: { value: ON.texture },
    tGI: { value: G[0].texture }, uGI: { value: 1 }, uAmbK: { value: 1 }, tEnv: nuages.tEnv, tAO: { value: null }, uAvantVP: { value: new THREE.Matrix4() }, uAOok: { value: 0 }, uMouille: { value: 0 }, uNiveau: { value: 0 } };
  const pON = new Passe(`precision highp float; precision highp sampler3D; ${VOLUME} uniform vec3 uSoleil; in vec2 vUv; out vec4 o; void main() { o = vec4(vec3(ombreNuages(vec3((vUv.x - 0.5) * 2048.0, 0.0, (vUv.y - 0.5) * 2048.0), uSoleil)), 1.0); }`, nuages.commun);
  // un étage de sondes : chaque sonde lance des cônes dans les cubes et garde la lumière qui revient
  const pG = new Passe(`precision highp float; precision highp sampler3D; ${GRAIN} ${OMBRES} ${REBONDS.replace("uniform sampler2D tEnv, tAO;", "uniform sampler2D tEnv, tAO; ")}
    uniform highp sampler3D tVox; uniform float uEtage, uTour, uMele, uCones; uniform vec3 uCoul; uniform vec4 uFeux[8]; uniform vec3 uFeuxC[8]; in vec2 vUv; out vec4 o;
    void main() { vec3 N = ${v3(SONDES)}; ivec2 q = ivec2(gl_FragCoord.xy); int c = q.x / ${sx}; vec3 id = vec3(float(q.x % ${sx}), float(q.y), uEtage), O = ${v3(VOX.o)}, S = ${v3(T)}, p = O + (id + 0.5) / N * S; vec4 r = vec4(0.0);
      // une sonde tombée dans la roche remonte jusqu'à l'air libre
      float dedans = textureLod(tVox, (p - O) / S, 0.0).a; for (int k = 0; k < 4 && dedans > 0.45; k++) { p.y += 1.3; dedans = textureLod(tVox, (p - O) / S, 0.0).a; }
      float t0 = fract(uTour * 0.61803399) * 6.2831853; int n = int(uCones);
      for (int i = 0; i < n; i++) { float a = (float(i) + 0.5) / float(n), y = 1.0 - 2.0 * a, f = float(i) * 2.39996323 + t0; vec3 d = vec3(sqrt(1.0 - y * y) * cos(f), y, sqrt(1.0 - y * y) * sin(f)); vec3 L = vec3(0.0); float T = 1.0, t = 1.7;
        for (int k = 0; k < 15; k++) { vec3 x = p + d * t, u = (x - O) / S; if (any(lessThan(u, vec3(0.0))) || any(greaterThan(u, vec3(1.0)))) break; float l = t * 0.42, m = max(0.0, log2(l / ${VOX.pas.toFixed(3)})); vec4 v = textureLod(tVox, u, m); float op = clamp(v.a * (1.0 + m * 0.35), 0.0, 1.0);
          if (op > 0.02) { vec3 al = v.rgb / max(v.a, 0.05); al *= al; vec3 E = uCoul * ombreSimple(x + uSoleil * 1.6 - d * 0.8) * ombreNuage2(x) * 0.52; vec4 a1, b1, c1; sh4(x - d * 2.0, a1, b1, c1); E += vec3(a1.x, b1.x, c1.x) * 0.886227 * uGI; for (int z = 0; z < 8; z++) { if (uFeuxC[z].x + uFeuxC[z].y + uFeuxC[z].z > 0.0) { vec3 e = x - uFeux[z].xyz; E += uFeuxC[z] / (dot(e, e) + uFeux[z].w * uFeux[z].w) * 0.5; } } L += T * op * al * E * 0.318; T *= 1.0 - op; }
          if (T < 0.03) break; t += l * 0.9 + 0.45; }
        L += T * envLod(d, 5.0); for (int z = 0; z < 8; z++) { vec3 e = uFeux[z].xyz - p; float pr = dot(e, d); if (pr > 0.0 && uFeuxC[z].x + uFeuxC[z].y + uFeuxC[z].z > 0.0) { float h2 = dot(e, e) - pr * pr, w = uFeux[z].w; L += T * uFeuxC[z] / (w * w * 3.1416) * smoothstep(w * w * 1.6, 0.0, h2) * 0.5; } }
        r += vec4(1.0, d) * L[c]; }
      r *= 4.0 * 3.14159265 / float(n) * vec4(0.282095, vec3(0.488603)); vec4 av = texelFetch(tGI, ivec3(q, int(uEtage)), 0); o = mix(av, r, uMele); if (any(isnan(o)) || any(isinf(o))) o = vec4(0.0); }`,
  { ...U, tVox: { value: tVox }, uEtage: { value: 0 }, uTour: { value: 0 }, uMele: { value: 1 }, uCones: { value: 20 }, uCoul: { value: new THREE.Vector3() }, uFeux: { value: feux }, uFeuxC: { value: feuxC } });
  const pCopie = new Passe(`precision highp float; precision highp sampler3D; uniform sampler3D tG; uniform int uE; out vec4 o; void main() { o = texelFetch(tG, ivec3(ivec2(gl_FragCoord.xy), uE), 0); }`, { tG: { value: null }, uE: { value: 0 } });
  const bias = new THREE.Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1), c = new THREE.Vector3(), d = new THREE.Vector3(), mv = new THREE.Matrix4(), haut = new THREE.Vector3(0, 1, 0), av = new THREE.Vector3(); let image_ = 0, forcer = true;
  const L = {
    U, groupe, soleil, casc, vox, tVox, feux, feuxC, tours: 0,
    // brancher la lumière sur une matière (toutes celles de l'île passent par ici)
    habiller(m) { if (m.userData.ile) return m; const a = m.onBeforeCompile, clef = Object.hasOwn(m, "customProgramCacheKey") ? m.customProgramCacheKey.bind(m) : () => a.toString(); m.onBeforeCompile = function (s, r) { a.call(this, s, r); Object.assign(s.uniforms, U); }; m.customProgramCacheKey = () => `ile|${clef()}`; m.userData.ile = true; return m; },
    habillerTout(o) { o.traverse((x) => { if (x.material) for (const m of [].concat(x.material)) if (m.isMeshStandardMaterial) L.habiller(m); }); return o; },
    cube(x, y, z, r, g, b, a) { const [ox, oy, oz] = VOX.o, i = Math.floor((x - ox) / VOX.pas), j = Math.floor((y - oy) / VOX.pas), k = Math.floor((z - oz) / VOX.pas); if (i < 0 || j < 0 || k < 0 || i >= nx || j >= ny || k >= nz) return; const p = (k * nx * ny + j * nx + i) * 4; vox[p] = r * a; vox[p + 1] = g * a; vox[p + 2] = b * a; vox[p + 3] = 255 * a; },
    cubesPrets() { tVox.needsUpdate = true; }, ombresAuLoin() { forcer = true; },
    // une autre heure d'un coup : toutes les ombres tout de suite, et la lumière qui rebondit repart à neuf
    reprendre() { forcer = true; etage = tour = L.tours = 0; },
    // à appeler avant le dessin : three.js redessine alors lui-même les cartes d'ombre demandées
    ombrer(camera) {
      U.uN.value = image_; const s = atmo.uSoleil.value; const col = atmo.couleurSoleil(s.y), k = borne((s.y + 0.02) / 0.06); soleil.color.setRGB(col[0] * k, col[1] * k, col[2] * k); pG.u.uCoul.value.set(col[0] * k, col[1] * k, col[2] * k);
      camera.getWorldDirection(av);
      casc.forEach((l, i) => {
        if (i === 2 && !forcer && image_ % 24) return; if (i === 1 && image_ % 2 && !forcer) return;
        if (i < 2) c.copy(camera.position).addScaledVector(av, R[i] * 0.62); else c.set(...OMBRE_LOIN.c);
        mv.lookAt(s, d.set(0, 0, 0), haut); const m = mv.elements, px = c.x * m[0] + c.y * m[1] + c.z * m[2], py = c.x * m[4] + c.y * m[5] + c.z * m[6], pas = 2 * R[i] / ombre, dx = Math.round(px / pas) * pas - px, dy = Math.round(py / pas) * pas - py;
        c.x += m[0] * dx + m[4] * dy; c.y += m[1] * dx + m[5] * dy; c.z += m[2] * dx + m[6] * dy; l.target.position.copy(c); l.position.copy(c).addScaledVector(s, (i === 2 ? OMBRE_LOIN.prof : PROF) * 0.55); l.updateMatrixWorld(); l.target.updateMatrixWorld(); l.shadow.needsUpdate = true; l.shadow.updateMatrices(l); const o = l.shadow.camera; U.uOmbreM.value[i].copy(bias).multiply(o.projectionMatrix).multiply(o.matrixWorldInverse);
      });
      forcer = false; image_++;
    },
    ombreDesNuages(r) { pON.rendre(r, ON); },
    // quelques étages de sondes par image ; « tout » les calcule tous (au chargement)
    rebondir(r, n = 3) { for (let q = 0; q < n; q++) { pG.u.uEtage.value = etage; pG.u.uTour.value = tour; pG.u.uMele.value = tour === 0 ? 1 : 0.28; pG.u.tGI.value = G[0].texture; pG.rendre(r, G[1], etage); etage++; if (etage === sz) { etage = 0; tour++; L.tours = tour; G.reverse(); U.tGI.value = G[0].texture; } } },
  };
  return L;
}
