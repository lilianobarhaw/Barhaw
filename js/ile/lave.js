// LA LAVE DU CRATÈRE : une croûte qui se fend et dérive, des bulles, des gerbes, sa fumée qu'on voit de partout, sa lumière sur les parois.
// De temps en temps le volcan se réveille : il crache des bombes sur l'île, aux mêmes endroits pour tous les joueurs d'un salon.
import { THREE, borne, lisse, mix } from "./outils.js"; import { CRATERE as K, GRANDE } from "./etendue.js"; import { T } from "./effets.js"; import { uBraise } from "./volcan.js";

const al = (a, b) => a + Math.random() * (b - a), hyp = Math.hypot, TAU = Math.PI * 2;
export const REVEILS = [112, 186, 252, 312, 352]; // à quels moments il crache (en secondes de bataille)
export function creerLave(jeu) {
  if (!K) return null; const { scene, lumiere, effets: E, combat: C, carte } = jeu, U = { uT: { value: 0 }, uBraise }, R = K.rl + 3.4;
  // ---------- la surface : un disque un peu bombé, posé dans le cratère
  const g = new THREE.RingGeometry(0.02, R, 96, 26); { const p = g.attributes.position, n = g.attributes.normal; for (let i = 0; i < p.count; i++) { p.setXYZ(i, K.x + p.getX(i), K.lave, K.z - p.getY(i)); n.setXYZ(i, 0, 1, 0); } g.computeBoundingSphere(); }
  const m = new THREE.MeshStandardMaterial({ color: 0x0b0908, roughness: 0.82, metalness: 0 }); m.name = "lave"; m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, U); const HOULE = "float houle(vec2 p) { float r = length(p - vec2(" + K.x.toFixed(1) + ", " + K.z.toFixed(1) + ")); return (sin(p.x * 0.42 + uT * 0.33) + sin(p.y * 0.37 - uT * 0.27) + sin((p.x + p.y) * 0.71 + uT * 0.61) * 0.5) * 0.11 * smoothstep(" + (R - 0.5).toFixed(1) + ", 8.0, r) + 0.45 * exp(-r * r * 0.05) * (0.8 + 0.2 * sin(uT * 0.8)); }";
    s.vertexShader = s.vertexShader.replace("#include <common>", `#include <common>\nvarying vec3 vLave; uniform float uT; ${HOULE}`).replace("#include <begin_vertex>", "vec3 transformed = position; transformed.y += houle(position.xz); vLave = transformed;");
    s.fragmentShader = s.fragmentShader.replace("#include <common>", /* glsl */`#include <common>
varying vec3 vLave; uniform float uT, uBraise; vec3 feuLave; float bosse;
vec2 h2(vec2 p) { return fract(sin(vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3)))) * 43758.5453); }
float b1(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h2(i).x, h2(i + vec2(1, 0)).x, f.x), mix(h2(i + vec2(0, 1)).x, h2(i + vec2(1, 1)).x, f.x), f.y); }
float bf(vec2 p) { float s = 0.0, a = 0.5; for (int i = 0; i < 5; i++) { s += a * b1(p); p = mat2(1.6, 1.2, -1.2, 1.6) * p + 3.7; a *= 0.5; } return s; }
// les plaques de croûte : la distance au bord, et un numéro par plaque
vec2 plaque(vec2 p) { vec2 n = floor(p), f = fract(p), mg = vec2(0.0), mr = vec2(0.0); float m = 9.0; for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) { vec2 q = vec2(i, j), o = h2(n + q), r = q + o - f; float d = dot(r, r); if (d < m) { m = d; mr = r; mg = q; } } float b = 9.0; for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) { vec2 q = mg + vec2(i, j), r = q + h2(n + q) - f; if (dot(mr - r, mr - r) > 1e-4) b = min(b, dot(0.5 * (mr + r), normalize(r - mr))); } return vec2(b, h2(n + mg + 7.0).x); }
// x : la chaleur, y : l'épaisseur de la croûte
vec2 couche(vec2 p, float cote) { vec2 w = vec2(bf(p * 0.9), bf(p * 0.9 + 5.2)) - 0.5; vec2 a = plaque(p * 0.55 + w * 0.9), b = plaque(p * 1.7 + w * 1.6 + a.y * 9.0); float ouvert = smoothstep(0.44, 0.72, bf(p * 0.24 + uT * 0.012) + 0.10 * cote), f1 = 1.0 - smoothstep(0.0, 0.05 + 0.13 * ouvert, a.x), f2 = (1.0 - smoothstep(0.0, 0.035 + 0.07 * ouvert, b.x)) * (0.45 + 0.55 * ouvert), c = max(max(f1, f2 * 0.72), ouvert * (0.42 + 0.7 * bf(p * 2.1 + w * 3.0))); c = clamp(c - 0.18 * bf(p * 5.0) * (1.0 - f1), 0.0, 1.0); return vec2(c, (1.0 - c) * (0.35 + 0.65 * bf(p * 4.2 + a.y * 3.0)) * smoothstep(0.0, 0.16, a.x)); }`)
      .replace("#include <map_fragment>", /* glsl */`
vec2 pL = vLave.xz - vec2(${K.x.toFixed(1)}, ${K.z.toFixed(1)}); float rL = length(pL); vec2 dL = pL / max(rL, 0.6); float aL = uT * 0.034, i0 = floor(aL), i1 = floor(aL + 0.5), f0 = aL - i0, f1_ = aL + 0.5 - i1, kL = abs(f0 * 2.0 - 1.0), vL = 6.5 * smoothstep(0.0, 5.0, rL) * (1.0 - 0.6 * rL / ${R.toFixed(1)});
float coL = smoothstep(9.0, 0.0, rL) + smoothstep(${(K.rl - 2).toFixed(1)}, ${(K.rl + 1).toFixed(1)}, rL) * 1.3; vec2 L0 = couche(pL - dL * f0 * vL + i0 * 7.3, coL), L1 = couche(pL - dL * f1_ * vL + i1 * 7.3 + 41.0, coL), LL = mix(L0, L1, kL); float ch = smoothstep(0.03, 0.95, LL.x); bosse = LL.y;
feuLave = vec3(1.0, 0.075 + 0.52 * pow(ch, 1.7), 0.004 + 0.20 * pow(ch, 4.0)) * (0.30 * smoothstep(0.0, 0.25, ch) + 13.0 * pow(ch, 2.1)) * uBraise * (0.88 + 0.12 * sin(uT * 2.1 + rL * 0.7)); diffuseColor.rgb = vec3(0.030, 0.024, 0.022) * (0.5 + 1.3 * LL.y);`)
      .replace("#include <normal_fragment_maps>", "{ vec3 dX = dFdx(-vViewPosition), dY = dFdy(-vViewPosition); vec3 r1 = cross(dY, normal), r2 = cross(normal, dX); float de = dot(dX, r1), bx = dFdx(bosse), by = dFdy(bosse); normal = normalize(abs(de) * normal - sign(de) * (bx * r1 + by * r2) * 0.55 * smoothstep(90.0, 20.0, length(vViewPosition))); }")
      .replace("#include <emissivemap_fragment>", "totalEmissiveRadiance += feuLave;");
  }; m.customProgramCacheKey = () => "lave"; lumiere.habiller(m); const nappe = new THREE.Mesh(g, m); nappe.name = "lave"; nappe.receiveShadow = true; scene.add(nappe);
  // la lave éclaire aussi la lumière qui rebondit : des cubes orangés, à sa surface
  // ---------- la fumée, les braises, les bulles
  const V = (k) => ({ vx: jeu.vent.x * 0.62 * k + al(-0.6, 0.6), vz: jeu.vent.y * 0.62 * k + al(-0.6, 0.6) });
  const bouffee = (age = 0, k = 1) => { const a = al(0, TAU), q = Math.sqrt(Math.random()) * K.rl * 0.62, v = V(al(0.8, 1.15)), vy = al(4.2, 6.0) * k, vie = al(17, 23); E.particule({ x: K.x + Math.cos(a) * q + v.vx * age, y: K.lave + 2.5 + vy * age, z: K.z + Math.sin(a) * q + v.vz * age, ...v, vy, s: 4.2, s1: al(17, 26), T: T.FUMEE, c: [0.175, 0.16, 0.152].map((x) => x * al(0.75, 1.2)), a: 0.62, vie, age, w: al(-0.10, 0.10), f0: 0.04, f1: 0.78, entre: 0.10, sort: 0.62 }); };
  let fum = 0, bra = 0, bul = 0, lampe = null, gronde = 0, faites = 0; const chutes = [];
  const gerbe = (x, z, k = 1) => { const n = Math.round(14 * k); for (let i = 0; i < n; i++) { const a = al(0, TAU), w = al(0.6, 3.4) * k; E.particule({ x, y: K.lave + 0.3, z, vx: Math.cos(a) * w, vy: al(3.5, 8.5) * Math.sqrt(k), vz: Math.sin(a) * w, s: al(0.06, 0.17) * k, s1: 0.03, T: T.ETINCELLE, c: [42, 14, 2.6], vie: al(0.8, 1.5), g: 13, et: 0.03, entre: 0, sort: 0.35 }); } for (let i = 0; i < 3 * k; i++) E.particule({ x: x + al(-0.4, 0.4), y: K.lave + 0.4, z: z + al(-0.4, 0.4), vy: al(1, 3), s: 0.7 * k, s1: 1.7 * k, T: T.LUEUR, c: [9, 2.6, 0.5], vie: 0.5, entre: 0 }); };
  const api = {
    U, nappe, eruptions: [], chutes,
    // au début d'une partie : on rallume sa lumière, sa fumée est déjà haute, et l'on tire au sort où tomberont les bombes
    amorcer(rnd = Math.random) {
      fum = 0; faites = 0; gronde = 0; chutes.length = 0; lampe = C.lampe({ x: K.x, y: K.lave + 4.5, z: K.z, c: [1, 0.33, 0.075], f: 2300, vie: 1e9, plate: true, tremble: 0.05, r: 8 }); if (jeu.Q.nom !== "légère") for (let i = 0; i < 34; i++) bouffee(i * 0.56); const S = (a, b) => a + rnd() * (b - a);
      api.eruptions = REVEILS.map((t, i) => ({ t, L: Array.from({ length: 9 + i * 3 }, (_, q) => { let x = 0, z = 0; for (let k = 0; k < 24; k++) { const a = S(0, TAU), d = 24 + Math.sqrt(rnd()) * (i < 3 ? 190 : i < 4 ? 90 : 46); x = K.x + Math.cos(a) * d; z = K.z + Math.sin(a) * d; if (carte.hauteur(x, z) > jeu.niveauVoulu(t + 6) + 0.6) break; } return { x, z, dt: 1.4 + q * S(0.28, 0.5), vol: S(3.3, 4.3), r: S(0.75, 1.35) }; }) }));
    },
    // ce que la lave fait à ceux qui y tombent : elle brûle et elle les renvoie en l'air
    toucher(h) { if (jeu.phase !== "jeu") return; for (const p of jeu.pirates) { if (!p.vivant || !jeu.autorite(p) || p.y > K.lave + 0.55 || p.y < K.lave - 9) continue; const dx = p.x - K.x, dz = p.z - K.z, d = hyp(dx, dz); if (d > K.rl + 2.4) continue; if (jeu.t - (p.laveT ?? -9) < 0.5) continue; p.laveT = jeu.t; gerbe(p.x, p.z, 1.8); jeu.bruit("magma1", p, 1.2); const k = d > 0.3 ? 1 / d : 0; p.vx = dx * k * 8.5; p.vz = dz * k * 8.5; p.vy = 17; p.y = K.lave + 0.6; p.sol = false; p.sauts = 1; C.blesser(p, 24, null, { raison: "lave", effet: { brule: 2.4 } }); } },
    avancer(dt, t) {
      U.uT.value = t; if (dt <= 0) return; const c = jeu.camera.position, d = hyp(c.x - K.x, c.y - K.lave, c.z - K.z), leger = jeu.Q.nom === "légère", H = jeu.heure; gronde = Math.max(0, gronde - dt * 0.16); uBraise.value = (H?.lueur ?? 1) * (1 + gronde * 0.9 + 0.05 * Math.sin(t * 1.7)); if (lampe) lampe.f = 2300 * (1 + gronde * 1.3);
      if ((fum -= dt) <= 0) { fum = (leger ? 1.1 : 0.56) / (1 + gronde * 1.5); bouffee(0, 1 + gronde * 0.5); }
      if (d < 150 && (bra -= dt) <= 0) { bra = 0.05; const a = al(0, TAU), q = Math.sqrt(Math.random()) * K.rl; E.particule({ x: K.x + Math.cos(a) * q, y: K.lave + 0.4, z: K.z + Math.sin(a) * q, vx: jeu.vent.x * 0.4 + al(-1, 1), vy: al(3, 8) * (1 + gronde), vz: jeu.vent.y * 0.4 + al(-1, 1), s: al(0.03, 0.07), T: T.ETINCELLE, c: [34, 12, 2.6], vie: al(1.6, 4), g: -0.4, fr: 0.25, et: 0.012, sort: 0.5 }); }
      if (d < 120 && (bul -= dt) <= 0) { bul = al(0.5, 1.6) / (1 + gronde * 4); const a = al(0, TAU), q = Math.sqrt(Math.random()) * (K.rl - 2); gerbe(K.x + Math.cos(a) * q, K.z + Math.sin(a) * q, al(0.5, 1.1)); if (d < 60) jeu.bruit("magma1", { x: K.x + Math.cos(a) * q, y: K.lave, z: K.z + Math.sin(a) * q }, 0.4); }
      // le réveil : la terre tremble, il crache, et l'on voit où ça va tomber
      if (jeu.phase === "jeu" || jeu.phase === "fini") while (faites < api.eruptions.length && jeu.tp >= api.eruptions[faites].t) { const e = api.eruptions[faites++]; if (jeu.tp - e.t > 6) continue; gronde = 1.5; jeu.bruit("magma3", null, 0.85); jeu.bruit("seisme2", null, 0.7); C.secouer(c.x, c.y, c.z, 0.55); jeu.ui?.volcan?.(); for (let i = 0; i < 5; i++) C.apres(i * 0.35, () => { const a = al(0, TAU), q = al(0, 7); E.jet(K.x + Math.cos(a) * q, K.lave - 0.6, K.z + Math.sin(a) * q, { r: al(3, 4.6), h: al(16, 27), vie: 2.4 }); gerbe(K.x + Math.cos(a) * q, K.z + Math.sin(a) * q, 3.2); }); for (const b of e.L) chutes.push({ ...b, t: e.t + b.dt, y: carte.hauteur(b.x, b.z), parti: false }); }
      for (let i = chutes.length - 1; i >= 0; i--) { const b = chutes[i]; if (jeu.tp < b.t) continue; chutes.splice(i, 1); if (jeu.tp - b.t > 1.5) continue; const o = { x: K.x + al(-4, 4), y: K.lave + 3, z: K.z + al(-4, 4) }, y = Math.max(b.y, jeu.niveau); jeu.cible?.(b.x, b.z, 4.2, b.vol, [26, 7, 2]); jeu.bombe(null, o, { x: (b.x - o.x) / b.vol, y: (y - o.y) / b.vol + 8 * b.vol, z: (b.z - o.z) / b.vol }, b.r, { R: 4.0, n: 26, casse: 150 }); }
    },
    couper() { chutes.length = 0; lampe = null; },
  };
  void borne; void lisse; void mix; void GRANDE; return api;
}
