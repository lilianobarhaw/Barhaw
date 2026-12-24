// « TON PIRATE EN 3D » : la figurine de chaque membre, style figurine vinyle (grosse tête aux coins arrondis, petit
// corps trapu, yeux noirs brillants, peinture mate). Tout est fait en code, sans modèle à télécharger : c'est la même
// recette que le script Blender (outils/blender/barhaw_pirates_v4.py), refaite ici pour que la figurine tourne en direct.
// Tout est inventé (aucun personnage existant).
//   creerFigurine(choix, { qualite: "haute" | "ile" | "loin", creature }) → un THREE.Group debout sur y = 0, haut d'environ 1,9,
//     qui regarde vers +z ; .userData.liberer() rend la mémoire ; .userData.animer(t) fait vivre le compagnon (null sans) ;
//     en qualité « haute », l'ombre douce des creux est cuite dans les couleurs (ombrePlusTard : par .userData.ombrer())
//   choix : ce que decoder() de pirate-code.js renvoie (ou un objet partiel : le reste prend les valeurs par défaut)
//   creature : creerCreature de js/creatures-3d.js (passée par la page, qui la charge seulement s'il y a un compagnon)
// Pour que des dizaines de figurines tiennent sur l'île, tout ce qui a la même matière est fondu en un seul objet
// (une dizaine de dessins par pirate), et la qualité « ile » met moins de détails.
import * as THREE from "./three-r170.module.min.js";
import { DEFAUT } from "./pirate-code.js";

const TAU = Math.PI * 2;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const lisse = (x) => { x = Math.max(0, Math.min(1, x)); return x * x * (3 - 2 * x); };
// les couleurs écrites en sRGB, converties à la main (d'autres modules du site coupent la gestion des couleurs de three.js)
const C = (h) => new THREE.Color().setHex(parseInt(String(h).slice(1), 16), THREE.LinearSRGBColorSpace).convertSRGBToLinear();
function sombre(h, k = 0.7) {
  const n = parseInt(String(h).slice(1), 16);
  const f = (v) => Math.max(0, Math.min(255, Math.round(v * k))).toString(16).padStart(2, "0");
  return "#" + f(n >> 16) + f((n >> 8) & 255) + f(n & 255);
}
function melange(a, b, t) {
  const x = parseInt(String(a).slice(1), 16), y = parseInt(String(b).slice(1), 16);
  const f = (s) => Math.round(((x >> s) & 255) * (1 - t) + ((y >> s) & 255) * t).toString(16).padStart(2, "0");
  return "#" + f(16) + f(8) + f(0);
}
function hasard(graine) { let g = graine % 2147483647 || 1; return () => (g = (g * 16807) % 2147483647) / 2147483647; }

const QUALITES = {
  haute: { teteU: 56, teteV: 40, tube: 8, anneau: 40, loft: 26, details: true, boule: [22, 14], ao: true },
  ile: { teteU: 30, teteV: 22, tube: 5, anneau: 20, loft: 12, details: false, boule: [12, 8] },
  loin: { teteU: 22, teteV: 16, tube: 4, anneau: 14, loft: 10, details: false, boule: [9, 6], loin: true },
};

// ---------------------------------------------------------------- les matières (vinyle peint)
const SORTES = {
  peau: { r: 0.46, sss: 0.22 }, tissu: { r: 0.62 }, lin: { r: 0.58 }, feutre: { r: 0.66 }, soie: { r: 0.42 }, plume: { r: 0.55 },
  cuir: { r: 0.48 }, bois: { r: 0.55 }, laiton: { r: 0.32, m: 0.85 }, acier: { r: 0.22, m: 0.85 }, fer: { r: 0.4, m: 0.75 },
  cheveux: { r: 0.38, cc: 0.25 }, tricot: { r: 0.7 }, levre: { r: 0.42 }, ongle: { r: 0.35 }, oeil: { r: 0.08, cc: 1 },
  noir: { r: 0.5 }, verre: { r: 0.05, t: 0.45 },
};

// ---------------------------------------------------------------- l'ombre des creux (cuite une fois dans les couleurs)
// Chaque sommet regarde les petits disques de surface autour de lui (des deux côtés : les tissus n'ont qu'une épaisseur) ;
// plus il y en a devant lui et près, plus il est dans un creux : sous le chapeau, le cou, les aisselles, l'intérieur du
// manteau. C'est l'ombre douce qu'un rendu Blender donne toute seule.
function ombrerCreux(lots, R = 0.2, force = 1.15, nDisques = 3800) {
  let n = 0;
  for (const l of lots) n += l.n;
  if (!n) return;
  // les disques : un sommet sur « pas », chacun avec une part de la surface totale
  let aire = 0, x0 = Infinity, y0 = Infinity, z0 = Infinity, x1 = -Infinity, y1 = -Infinity, z1 = -Infinity;
  for (const l of lots) {
    const P = l.pos;
    for (let i = 0; i < l.idx.length; i += 3) {
      const a = l.idx[i] * 3, b = l.idx[i + 1] * 3, c = l.idx[i + 2] * 3;
      const ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2];
      aire += 0.5 * Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx);
    }
    for (let i = 0; i < P.length; i += 3) {
      if (P[i] < x0) x0 = P[i]; if (P[i] > x1) x1 = P[i];
      if (P[i + 1] < y0) y0 = P[i + 1]; if (P[i + 1] > y1) y1 = P[i + 1];
      if (P[i + 2] < z0) z0 = P[i + 2]; if (P[i + 2] > z1) z1 = P[i + 2];
    }
  }
  const pas = Math.max(1, Math.round(n / nDisques)), tmp = [];
  for (const l of lots) for (let i = 0; i < l.n; i += pas) tmp.push(l.pos[3 * i], l.pos[3 * i + 1], l.pos[3 * i + 2], l.nor[3 * i], l.nor[3 * i + 1], l.nor[3 * i + 2]);
  const nd = tmp.length / 6, a = aire / nd;
  // une grille dense (des cases de côté R), les disques rangés case par case
  const NX = Math.floor((x1 - x0) / R) + 1, NY = Math.floor((y1 - y0) / R) + 1, NZ = Math.floor((z1 - z0) / R) + 1, NC = NX * NY * NZ;
  const caseDe = (x, y, z) => (Math.min(NX - 1, Math.floor((x - x0) / R)) * NY + Math.min(NY - 1, Math.floor((y - y0) / R))) * NZ + Math.min(NZ - 1, Math.floor((z - z0) / R));
  const debut = new Int32Array(NC + 1), cases = new Int32Array(nd);
  for (let k = 0; k < nd; k++) { cases[k] = caseDe(tmp[6 * k], tmp[6 * k + 1], tmp[6 * k + 2]); debut[cases[k] + 1]++; }
  for (let c = 0; c < NC; c++) debut[c + 1] += debut[c];
  const D = new Float32Array(nd * 6), rang = debut.slice(0, NC);
  for (let k = 0; k < nd; k++) { const j = rang[cases[k]]++; for (let e = 0; e < 6; e++) D[6 * j + e] = tmp[6 * k + e]; }
  const R2 = R * R, piA = a;
  for (const l of lots) {
    const P = l.pos, N = l.nor, Cc = l.col;
    for (let i = 0; i < l.n; i++) {
      const x = P[3 * i], y = P[3 * i + 1], z = P[3 * i + 2], nx = N[3 * i], ny = N[3 * i + 1], nz = N[3 * i + 2];
      const gx = Math.min(NX - 1, Math.floor((x - x0) / R)), gy = Math.min(NY - 1, Math.floor((y - y0) / R)), gz = Math.min(NZ - 1, Math.floor((z - z0) / R));
      let avant = 0, arriere = 0;
      for (let ix = Math.max(0, gx - 1); ix <= Math.min(NX - 1, gx + 1); ix++) for (let iy = Math.max(0, gy - 1); iy <= Math.min(NY - 1, gy + 1); iy++) {
        const c0 = (ix * NY + iy) * NZ, za = c0 + Math.max(0, gz - 1), zb = c0 + Math.min(NZ - 1, gz + 1);
        for (let j = debut[za], fin = debut[zb + 1]; j < fin; j++) {
          const o = 6 * j, dx = D[o] - x, dy = D[o + 1] - y, dz = D[o + 2] - z, d2 = dx * dx + dy * dy + dz * dz;
          if (d2 > R2 || d2 < 1e-6) continue;
          const d = Math.sqrt(d2), cr = (nx * dx + ny * dy + nz * dz) / d, ce = Math.abs(D[o + 3] * dx + D[o + 4] * dy + D[o + 5] * dz) / d;
          const f = (piA * (0.35 + 0.65 * ce) * (1 - d / R)) / (Math.PI * d2 + piA);
          if (cr > 0.05) avant += f * cr; else if (cr < -0.05) arriere -= f * cr;
        }
      }
      const k = Math.max(0.42, 1 - force * Math.min(avant, arriere));
      Cc[3 * i] *= k; Cc[3 * i + 1] *= k; Cc[3 * i + 2] *= k;
    }
  }
}

// ---------------------------------------------------------------- l'atelier : tout ce qui a la même matière fondu ensemble
class Atelier {
  constructor(q) { this.q = q; this.lots = new Map(); this.pile = [new THREE.Matrix4()]; }
  avec(m, f) { this.pile.push(this.pile.at(-1).clone().multiply(m)); try { return f(); } finally { this.pile.pop(); } }
  // une forme : sa couleur va dans chaque sommet, et tout ce qui a la même matière ne fait qu'un objet (peu de dessins)
  ajouter(geo, couleur, sorte = "tissu", vc = false) {
    let lot = this.lots.get(sorte);
    if (!lot) this.lots.set(sorte, (lot = { sorte, pos: [], nor: [], col: [], idx: [], n: 0 }));
    if (!geo.attributes.normal) geo.computeVertexNormals();
    const M = this.pile.at(-1), N = new THREE.Matrix3().getNormalMatrix(M);
    const p = geo.attributes.position, no = geo.attributes.normal, co = vc ? geo.attributes.color : null, c = co ? null : C(couleur);
    const v = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i).applyMatrix4(M); lot.pos.push(v.x, v.y, v.z);
      v.fromBufferAttribute(no, i).applyMatrix3(N).normalize(); lot.nor.push(v.x, v.y, v.z);
      if (co) lot.col.push(co.getX(i), co.getY(i), co.getZ(i)); else lot.col.push(c.r, c.g, c.b);
    }
    const d = lot.n;
    if (geo.index) for (let i = 0; i < geo.index.count; i++) lot.idx.push(geo.index.getX(i) + d);
    else for (let i = 0; i < p.count; i++) lot.idx.push(i + d);
    lot.n += p.count;
    geo.dispose();
  }
  // differer : l'ombre des creux se fera plus tard (g.userData.ombrer()), pour que la figurine s'affiche tout de suite
  finir(differer = false) {
    const g = new THREE.Group();
    const aLiberer = [];
    const opaques = [...this.lots.values()].filter((l) => !SORTES[l.sorte]?.t);
    if (this.q.ao && !differer) ombrerCreux(opaques);
    const attributs = new Map();
    for (const lot of this.lots.values()) {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute("position", new THREE.Float32BufferAttribute(lot.pos, 3));
      geo.setAttribute("normal", new THREE.Float32BufferAttribute(lot.nor, 3));
      geo.setAttribute("color", new THREE.Float32BufferAttribute(lot.col, 3));
      attributs.set(lot, geo.attributes.color);
      geo.setIndex(lot.n > 65535 ? new THREE.Uint32BufferAttribute(lot.idx, 1) : new THREE.Uint16BufferAttribute(lot.idx, 1));
      geo.computeBoundingSphere();
      const s = SORTES[lot.sorte] || SORTES.tissu;
      const o = { color: 0xffffff, roughness: s.r, metalness: s.m || 0, vertexColors: true, side: THREE.DoubleSide };
      const mat = s.cc ? new THREE.MeshPhysicalMaterial({ ...o, clearcoat: s.cc, clearcoatRoughness: 0.08 }) : new THREE.MeshStandardMaterial(o);
      if (s.t) { mat.transparent = true; mat.opacity = s.t; mat.depthWrite = false; }
      // la peau : un peu de lumière qui passe sous la surface (les ombres restent chaudes, comme le vinyle peint)
      const lueur = (s.sss || 0) + (this.lueur || 0);
      if (lueur > 0) {
        mat.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace("#include <emissivemap_fragment>", `#include <emissivemap_fragment>\n totalEmissiveRadiance += vColor.rgb * ${lueur.toFixed(3)};`); };
        mat.customProgramCacheKey = () => `pirate-lueur-${lueur.toFixed(3)}`;
      }
      const m = new THREE.Mesh(geo, mat);
      m.name = lot.sorte;
      m.castShadow = true;
      m.receiveShadow = true;
      g.add(m);
      aLiberer.push(geo, mat);
    }
    g.userData.liberer = () => aLiberer.forEach((x) => x.dispose());
    if (this.q.ao && differer) {
      g.userData.ombrer = () => {
        if (!opaques.length) return;
        ombrerCreux(opaques);
        for (const l of opaques) { const a = attributs.get(l); a.array.set(l.col); a.needsUpdate = true; }
        opaques.length = 0;
      };
    }
    return g;
  }
}
const T = (x, y, z) => new THREE.Matrix4().makeTranslation(x, y, z);
const S = (x, y = x, z = x) => new THREE.Matrix4().makeScale(x, y, z);
const R = (x, y = 0, z = 0) => new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(x, y, z, "XYZ"));
const Q = (q) => new THREE.Matrix4().makeRotationFromQuaternion(q);
const TR = (p, r = null, s = null) => {
  const m = T(p.x ?? p[0], p.y ?? p[1], p.z ?? p[2]);
  if (r) m.multiply(r.isQuaternion ? Q(r) : Array.isArray(r) ? R(...r) : r);
  if (s) m.multiply(Array.isArray(s) ? S(...s) : S(s));
  return m;
};
const viser = (n) => new THREE.Quaternion().setFromUnitVectors(V(0, 0, 1), n.clone().normalize());
const base3 = (a, b, c) => new THREE.Matrix4().makeBasis(a, b, c);

// ---------------------------------------------------------------- les formes
function geo(pos, idx, col = null) {
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  if (col) g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}
const se = (u, a, b, n) => { const s = Math.sin(u), c = Math.cos(u); return [a * Math.sign(s) * Math.abs(s) ** (2 / n), b * Math.sign(c) * Math.abs(c) ** (2 / n)]; };

// une grille : nu × nv points (en u : fermée si ferU, sans couture)
function grille(nu, nv, f, ferU = true, couleur = null) {
  const pos = [], idx = [], col = couleur ? [] : null;
  const cu = ferU ? nu : nu + 1;
  for (let j = 0; j <= nv; j++) for (let i = 0; i < cu; i++) {
    const p = f(i / nu, j / nv);
    pos.push(p.x, p.y, p.z);
    if (col) { const c = couleur(i / nu, j / nv, p); col.push(c.r, c.g, c.b); }
  }
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
    const i2 = ferU ? (i + 1) % nu : i + 1;
    const a = j * cu + i, b = j * cu + i2, c = (j + 1) * cu + i2, d = (j + 1) * cu + i;
    idx.push(a, c, b, a, d, c);
  }
  return geo(pos, idx, col);
}
function boule(rx, ry = rx, rz = rx, nu = 18, nv = 12, o = {}) {
  const g = new THREE.SphereGeometry(1, nu, nv, o.p0 ?? 0, o.pl ?? TAU, o.t0 ?? 0, o.tl ?? Math.PI);
  g.scale(rx, ry, rz);
  g.deleteAttribute("uv");
  return g;
}
function cylindre(rt, rb, h, n = 20, ouvert = false) { const g = new THREE.CylinderGeometry(rt, rb, h, n, 1, ouvert); g.deleteAttribute("uv"); return g; }
function tore(R, r, nr = 8, nt = 32, arc = TAU) { const g = new THREE.TorusGeometry(R, r, nr, nt, arc); g.deleteAttribute("uv"); return g; }
function boite(x, y, z) { const g = new THREE.BoxGeometry(x, y, z); g.deleteAttribute("uv"); return g; }
// une boîte aux coins arrondis (un super-ellipsoïde)
function boiteRonde(x, y, z, n = 5, q = 12) {
  return grille(q * 2, q, (u, v) => {
    const th = v * Math.PI, ph = u * TAU;
    const sp = (a, e) => Math.sign(a) * Math.abs(a) ** (2 / e);
    return V((x / 2) * sp(Math.sin(th), n) * sp(Math.sin(ph), n), (y / 2) * sp(Math.cos(th), n), (z / 2) * sp(Math.sin(th), n) * sp(Math.cos(ph), n));
  });
}
function disque(r, n = 24) {
  const pos = [0, 0, 0], idx = [];
  for (let i = 0; i < n; i++) pos.push(r * Math.cos((TAU * i) / n), r * Math.sin((TAU * i) / n), 0);
  for (let i = 0; i < n; i++) idx.push(0, 1 + i, 1 + ((i + 1) % n));
  return geo(pos, idx);
}
// un profil 2D épaissi (les lames, les crosses, le bicorne)
function extrusion(pts, ep) {
  const n = pts.length, pos = [], idx = [];
  for (const [x, y] of pts) pos.push(x, y, -ep / 2);
  for (const [x, y] of pts) pos.push(x, y, ep / 2);
  const tri = THREE.ShapeUtils.triangulateShape(pts.map(([x, y]) => new THREE.Vector2(x, y)), []);
  for (const [a, b, c] of tri) { idx.push(c, b, a); idx.push(n + a, n + b, n + c); }
  for (let i = 0; i < n; i++) { const j = (i + 1) % n; idx.push(i, j, n + j, i, n + j, n + i); }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  const h = g.toNonIndexed(); // des arêtes nettes
  g.dispose();
  h.computeVertexNormals();
  return h;
}

// un chemin lissé (Catmull-Rom) avec ses rayons
function lisser(pts, rayons, k = 3) {
  const P = pts.map((p) => (p.isVector3 ? p.clone() : V(...p)));
  if (P.length < 3) return [P, rayons.slice()];
  const Qp = [P[0], ...P, P.at(-1)], out = [], ro = [];
  for (let i = 1; i < Qp.length - 2; i++) {
    const [p0, p1, p2, p3] = [Qp[i - 1], Qp[i], Qp[i + 1], Qp[i + 2]];
    const r1 = rayons[i - 1], r2 = rayons[i];
    for (let s = 0; s < k; s++) {
      const t = s / k, t2 = t * t, t3 = t2 * t;
      out.push(V(
        0.5 * (2 * p1.x + (p2.x - p0.x) * t + (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * t2 + (3 * p1.x - p0.x - 3 * p2.x + p3.x) * t3),
        0.5 * (2 * p1.y + (p2.y - p0.y) * t + (2 * p0.y - 5 * p1.y + 4 * p2.y - p3.y) * t2 + (3 * p1.y - p0.y - 3 * p2.y + p3.y) * t3),
        0.5 * (2 * p1.z + (p2.z - p0.z) * t + (2 * p0.z - 5 * p1.z + 4 * p2.z - p3.z) * t2 + (3 * p1.z - p0.z - 3 * p2.z + p3.z) * t3)));
      ro.push(Array.isArray(r1) ? r1.map((v, j) => v + (r2[j] - v) * t) : r1 + (r2 - r1) * t);
    }
  }
  out.push(P.at(-1)); ro.push(rayons.at(-1));
  return [out, ro];
}
// un tube le long d'un chemin, en super-ellipse (a sur le côté, b vers « ref ») ; plis(u, t) déforme le rayon
function loft(chemin, rayons, n = 20, expo = 2, ref = V(0, 0, 1), plis = null, fermer = [true, true], couleur = null) {
  const P = chemin.map((p) => (p.isVector3 ? p : V(...p))), m = P.length;
  const cad = P.map((_, j) => {
    const Tg = P[Math.min(m - 1, j + 1)].clone().sub(P[Math.max(0, j - 1)]).normalize();
    let c = Tg.clone().cross(ref);
    if (c.lengthSq() < 1e-10) c = V(1, 0, 0).cross(Tg).lengthSq() > 1e-6 ? V(1, 0, 0).cross(Tg) : V(0, 1, 0).cross(Tg);
    c.normalize();
    return [c, c.clone().cross(Tg).normalize()];
  });
  const pos = [], idx = [], col = couleur ? [] : null;
  for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) {
    const u = (TAU * i) / n, r = rayons[j], a = Array.isArray(r) ? r[0] : r, b = Array.isArray(r) ? r[1] : r;
    const [x, z] = se(u, a, b, expo), k = plis ? 1 + plis(u, j / (m - 1)) : 1;
    const p = P[j].clone().addScaledVector(cad[j][0], x * k).addScaledVector(cad[j][1], z * k);
    pos.push(p.x, p.y, p.z);
    if (col) { const c = couleur(i / n, j / (m - 1)); col.push(c.r, c.g, c.b); }
  }
  for (let j = 0; j < m - 1; j++) for (let i = 0; i < n; i++) {
    const a = j * n + i, b = j * n + ((i + 1) % n), c = (j + 1) * n + ((i + 1) % n), d = (j + 1) * n + i;
    idx.push(a, b, c, a, c, d);
  }
  for (const [j, ok] of [[0, fermer[0]], [m - 1, fermer[1]]]) {
    if (!ok) continue;
    const c0 = pos.length / 3;
    pos.push(P[j].x, P[j].y, P[j].z);
    if (col) col.push(...col.slice(j * n * 3, j * n * 3 + 3));
    for (let i = 0; i < n; i++) if (j === 0) idx.push(c0, j * n + ((i + 1) % n), j * n + i); else idx.push(c0, j * n + i, j * n + ((i + 1) % n));
  }
  return geo(pos, idx, col);
}
// des tubes effilés (mèches, cils, lèvres…) : rayons par point
const tube = (pts, rayons, n = 6, k = 3) => { const [p, r] = lisser(pts, rayons, k); return loft(p, r, n, 2); };

// des anneaux en super-ellipse empilés sur y : [y, a, b, expo, cx, cz, (ouverture devant)]
function anneaux(an, n = 40, plis = null, ouvert = false, fermeHaut = false, fermeBas = false, couleur = null) {
  const m = an.length, pos = [], idx = [], col = couleur ? [] : null;
  const cu = ouvert ? n + 1 : n;
  for (let j = 0; j < m; j++) for (let i = 0; i < cu; i++) {
    const [y, a, b, e, cx, cz, o] = an[j];
    const u = ouvert ? o / 2 + ((TAU - o) * i) / n : (TAU * i) / n;
    const [x, z] = se(u, a, b, e), k = plis ? 1 + plis(u, y) : 1;
    pos.push(cx + x * k, y, cz + z * k);
    if (col) { const c = couleur(u, y); col.push(c.r, c.g, c.b); }
  }
  for (let j = 0; j < m - 1; j++) for (let i = 0; i < n; i++) {
    const i2 = ouvert ? i + 1 : (i + 1) % n;
    const a = j * cu + i, b = j * cu + i2, c = (j + 1) * cu + i2, d = (j + 1) * cu + i;
    idx.push(a, b, c, a, c, d);
  }
  if (!ouvert) for (const [j, ok] of [[0, fermeBas], [m - 1, fermeHaut]]) {
    if (!ok) continue;
    const [y, , , , cx, cz] = an[j], c0 = pos.length / 3;
    pos.push(cx, y, cz);
    if (col) col.push(...col.slice(j * cu * 3, j * cu * 3 + 3));
    for (let i = 0; i < n; i++) if (j === 0) idx.push(c0, j * cu + ((i + 1) % n), j * cu + i); else idx.push(c0, j * cu + i, j * cu + ((i + 1) % n));
  }
  return geo(pos, idx, col);
}
function interpAnneau(an, y) {
  const A = [...an].sort((a, b) => a[0] - b[0]);
  if (y <= A[0][0]) return A[0];
  if (y >= A.at(-1)[0]) return A.at(-1);
  for (let k = 0; k < A.length - 1; k++) {
    const [r0, r1] = [A[k], A[k + 1]];
    if (r0[0] <= y && y <= r1[0]) { const t = (y - r0[0]) / Math.max(1e-9, r1[0] - r0[0]); return r0.map((v, i) => v + (r1[i] - v) * t); }
  }
  return A.at(-1);
}
function pointAnneau(an, u, decal = 0, plis = null) {
  const [y, a, b, e, cx, cz] = an;
  const [x, z] = se(u, a + decal, b + decal, e), k = plis ? 1 + plis(u, y) : 1;
  return V(cx + x * k, y, cz + z * k);
}
const plisTissu = (ampl, haut, bas, graine = 0) => (ph, y) => ampl * lisse((haut - y) / Math.max(1e-6, haut - bas)) ** 1.2 * (0.55 * Math.sin(7 * ph + 0.4 + graine) + 0.3 * Math.sin(13 * ph + 2.1 + graine) + 0.15 * Math.sin(23 * ph + 1.0));

// ================================================================ la tête (dans ses propres unités ; la figurine l'agrandit 2,6 fois)
const TETE_K = 2.6;
const O = V(0, 0.02, -0.01); // d'où partent les rayons vers le cuir chevelu
const dir = (th, ph) => V(Math.sin(th) * Math.sin(ph), Math.cos(th), Math.sin(th) * Math.cos(ph));
const LIGNE = (a) => 0.98 + (2.12 - 0.98) * lisse((a - 0.55) / 2.1); // la limite des cheveux selon l'angle (0 = devant)

function formeTete(P) {
  let a = 0.175, b = 0.16, c = 0.152, n = 2.7, menton = 0.12;
  if (P.visage === "ovale") { n = 2.35; menton = 0.16; }
  else if (P.visage === "carre") { n = 3.4; menton = 0.03; a *= 1.03; }
  else if (P.visage === "long") { a *= 0.93; b *= 1.1; n = 2.8; menton = 0.1; }
  else if (P.visage === "anguleux") { n = 2.6; menton = 0.3; }
  if (P.age === "jeune") { b *= 0.97; menton += 0.04; }
  const femme = P.genre === "femme", m = Math.max(2, n - 0.3);
  const F = (x, y, z) => {
    const ty = y < 0 ? lisse(-y / b) : 0;
    const ax = a * (1 - menton * ty * ty) * (femme ? 1 - 0.07 * ty * ty : 1), cz = c * (1 - 0.4 * menton * ty * ty);
    return Math.abs(x / ax) ** n + Math.abs(y / b) ** m + Math.abs(z / cz) ** n;
  };
  const joues = (p) => {
    const d = V();
    for (const sx of [-1, 1]) {
      const g = Math.exp(-(((p.x - sx * 0.1) / 0.05) ** 2) - ((p.y + 0.06) / 0.04) ** 2 - ((p.z - 0.11) / 0.05) ** 2);
      d.x += sx * 0.004 * g; d.z += 0.006 * g;
    }
    return d;
  };
  // un rayon depuis o dans la direction d : le point de la surface et sa normale
  function rayon(o, d) {
    d = d.clone().normalize();
    let lo = 0, hi = 0.6;
    for (let k = 0; k < 28; k++) { const t = (lo + hi) / 2; const p = o.clone().addScaledVector(d, t); if (F(p.x, p.y, p.z) < 1) lo = t; else hi = t; }
    const p = o.clone().addScaledVector(d, lo), e = 0.0008;
    const nrm = V(F(p.x + e, p.y, p.z) - F(p.x - e, p.y, p.z), F(p.x, p.y + e, p.z) - F(p.x, p.y - e, p.z), F(p.x, p.y, p.z + e) - F(p.x, p.y, p.z - e)).normalize();
    return [p.add(joues(p)), nrm];
  }
  return { F, rayon, b };
}

function masqueCuir(p) {
  const d = p.clone().sub(O).normalize();
  const th = Math.acos(Math.max(-1, Math.min(1, d.y))), a = Math.abs(Math.atan2(d.x, d.z));
  return lisse((LIGNE(a) - th) / 0.07 + 0.5);
}
function masqueBarbe(p) {
  if (p.z < -0.04) return 0;
  const yh = -0.066 + 0.042 * lisse((Math.abs(p.x) - 0.07) / 0.08);
  let m = lisse((yh - p.y) / 0.03 + 0.5) * lisse((p.z + 0.03) / 0.05);
  const mo = lisse(1 - Math.abs(p.x) / 0.042) * lisse(1 - Math.abs(p.y + 0.057) / 0.012) * lisse((p.z - 0.1) / 0.03);
  m = Math.max(m, mo);
  const dl = (p.x / 0.034) ** 2 + ((p.y + 0.072) / 0.012) ** 2;
  return m * lisse((dl - 1) / 0.6);
}
const COUPE = {
  bandana: (p) => 0.07 - 0.1 * lisse((-p.z + 0.02) / 0.18),
  bonnet: (p) => 0.06 - 0.09 * lisse((-p.z + 0.02) / 0.18),
  noel: (p) => 0.066 - 0.09 * lisse((-p.z + 0.02) / 0.18),
};
function permis(P) {
  const h = P.chapeau;
  if (h === "tricorne") return (v) => v.y < 0.135 + 0.12 * v.z;
  if (h === "hautdeforme") return (v) => v.y < 0.18;
  if (h === "largebord") return (v) => v.y < 0.078;
  if (h === "bandana" || h === "bonnet" || h === "noel") return (v) => v.y < COUPE[h](v) - 0.004;
  return () => true;
}

// la tête, sa peau peinte (joues roses, barbe de trois jours, crâne rasé) et son visage
function tete(at, P, H) {
  const q = at.q, peau = C(P.peau), rose = C("#ff8fa3");
  const ombre = C(sombre(P.cheveux, 0.75));
  const trois = P.barbe !== "aucune", rase = P.coiffure === "rase" || P.coiffure === "crete";
  const forceB = { "3jours": 0.5, collier: 0.3, bouc: 0.3, moustache: 0.25 }[P.barbe] ?? 0.4;
  at.ajouter(grille(q.teteU, q.teteV, (u, v) => H.rayon(V(), dir(v * Math.PI, u * TAU))[0], true, (u, v, p) => {
    const c = peau.clone();
    for (const sx of [-1, 1]) {
      const g = Math.exp(-(((p.x - sx * 0.108) / 0.03) ** 2) - ((p.y + 0.05) / 0.022) ** 2) * (p.z > 0.08 ? 1 : 0);
      c.lerp(rose, 0.38 * g);
    }
    if (trois) c.lerp(ombre, forceB * masqueBarbe(p));
    if (rase) c.lerp(ombre, 0.45 * masqueCuir(p));
    return c;
  }), "#ffffff", "peau", true);
  const face = (x, y, lift = 0) => { const [p, n] = H.rayon(V(x, y, -0.03), V(0, 0, 1)); return [p.addScaledVector(n, lift), n]; };
  const surf = (th, ph, lift = 0) => { const [p, n] = H.rayon(O, dir(th, ph)); return p.addScaledVector(n, lift); };
  H.face = face; H.surf = surf;
  for (const sx of [-1, 1]) {
    if (sx < 0 && P.marques.includes("cacheoeil")) cacheOeil(at, P, H);
    else oeil(at, P, H, sx);
  }
  sourcils(at, P, H);
  nez(at, P, H);
  bouche(at, P, H);
  oreilles(at, P, H);
  if (P.age === "vieux") rides(at, P, H);
  if (P.marques.includes("cicatrice")) cicatrice(at, P, H);
}

function dimsOeil(P) {
  const k = P.age === "jeune" ? 1.12 : 1;
  const [rx, ry] = { ronds: [0.024, 0.029], amande: [0.029, 0.021], plisses: [0.027, 0.009] }[P.yeux];
  return [rx * k, (P.expression === "feroce" ? 0.85 : 1) * ry * k, k];
}
// on pose une forme à une place : at.poser(geo, matrice, couleur, sorte)
Atelier.prototype.poser = function (g, m, couleur, sorte = "tissu", vc = false) { this.avec(m, () => this.ajouter(g, couleur, sorte, vc)); };

function oeil(at, P, H, sx) {
  const [rx, ry, k] = dimsOeil(P), x = sx * 0.066, y = -0.012;
  const tilt = P.yeux === "amande" ? sx * 0.22 : 0;
  const [h, n] = H.face(x, y);
  const q = viser(n).multiply(new THREE.Quaternion().setFromAxisAngle(V(0, 0, 1), tilt));
  at.poser(boule(rx, ry, 0.012, ...at.q.boule), TR(h.clone().addScaledVector(n, -0.003), q), "#121014", "oeil");
  if (P.yeux !== "plisses") {
    const [h2, n2] = H.face(x - 0.008 * k, y + ry * 0.42);
    at.poser(boule(0.0042 * k, 0.0042 * k, 0.0042 * k, 10, 8), TR(h2.clone().addScaledVector(n2, 0.008)), "#ffffff", "ongle");
  }
  if (P.genre === "femme") {
    // des cils peints : le bord du haut de l'œil, et trois petits cils vers l'extérieur
    const bord = [];
    for (let i = 0; i < 9; i++) {
      const a = Math.PI * (0.08 + (0.84 * i) / 8);
      let dx = Math.cos(a) * rx * 1.08, dy = Math.sin(a) * ry * 1.12;
      [dx, dy] = [dx * Math.cos(tilt) - dy * Math.sin(tilt), dx * Math.sin(tilt) + dy * Math.cos(tilt)];
      bord.push(H.face(x + dx, y + dy, 0.0025)[0]);
    }
    at.ajouter(tube(bord, bord.map(() => 0.0032), 5, 2), "#121014", "oeil");
    for (let j = 0; j < 3; j++) {
      const a = 0.25 + 0.35 * j, d = V(sx * Math.cos(a), Math.sin(a), 0.25).normalize();
      const b0 = sx > 0 ? bord[Math.min(8, j)] : bord[Math.max(0, 8 - j)];
      at.ajouter(tube([b0, b0.clone().addScaledVector(d, 0.006), b0.clone().addScaledVector(d, 0.012).add(V(0, 0.003, 0))], [0.0026, 0.0018, 0.0008], 4, 2), "#121014", "oeil");
    }
  }
}
function cacheOeil(at, P, H) {
  const [h, n] = H.face(-0.066, -0.012);
  at.poser(boule(0.036, 0.038, 0.011, ...at.q.boule), TR(h.clone().addScaledVector(n, 0.003), viser(n)), "#1a1418", "cuir");
  const R0 = [[-0.42, -0.012], [0.0, 0.05], [0.55, 0.075], [1.57, 0.07], [3.14, 0.04], [-1.57, 0.02], [-0.9, 0.005]].sort((a, b) => a[0] - b[0]);
  const ext = [[R0.at(-1)[0] - TAU, R0.at(-1)[1]], ...R0, [R0[0][0] + TAU, R0[0][1]]];
  const yDe = (u) => {
    u = ((u + Math.PI) % TAU + TAU) % TAU - Math.PI;
    for (let k = 0; k < ext.length - 1; k++) { const [u0, y0] = ext[k], [u1, y1] = ext[k + 1]; if (u0 <= u && u <= u1) return y0 + (y1 - y0) * lisse((u - u0) / Math.max(1e-6, u1 - u0)); }
    return 0.04;
  };
  const pts = [];
  for (let k = 0; k <= 48; k++) {
    const u = (TAU * k) / 48;
    const [p, nn] = H.rayon(O, V(Math.sin(u), (yDe(u) - O.y) / 0.16, Math.cos(u)));
    pts.push(p.addScaledVector(nn, 0.0035));
  }
  at.ajouter(loft(pts, pts.map(() => 0.0042), 5, 2, V(0, 1, 0), null, [false, false]), "#1a1418", "cuir");
}
function sourcils(at, P, H) {
  let typ = P.sourcils;
  if (P.genre === "femme") typ = { epais: "fins", broussailleux: "epais" }[typ] || "fins";
  const rad = { fins: 0.0065, epais: 0.0105, broussailleux: 0.0125 }[typ];
  const rnd = hasard(3), coul = sombre(P.cheveux, 0.85);
  for (const sx of [-1, 1]) {
    const pts = [], rr = [];
    for (let k = 0; k < 7; k++) {
      const u = k / 6, x = sx * (0.04 + 0.06 * u);
      const pente = { feroce: -0.017 * (1 - u), sourire: 0.004, rieur: 0.007, serieux: -0.004 * (1 - u) }[P.expression];
      const [h, n] = H.face(x, 0.03 + 0.008 * Math.sin(Math.PI * (0.2 + 0.8 * u)) + pente);
      pts.push(h.addScaledVector(n, rad * 0.5)); rr.push(rad * (1 - 0.45 * u));
    }
    at.ajouter(tube(pts, rr, 6, 2), coul, "cheveux");
    if (typ === "broussailleux") for (let k = 0; k < 10; k++) {
      const u = rnd(), x = sx * (0.04 + 0.06 * u);
      const [h, n] = H.face(x, 0.03 + 0.008 * Math.sin(Math.PI * (0.2 + 0.8 * u)) + (rnd() * 0.012 - 0.004));
      const d = V(sx * (0.2 + rnd() * 0.8), 0.3 + rnd() * 0.6, 0.3).normalize(), p0 = h.addScaledVector(n, 0.005);
      at.ajouter(tube([p0, p0.clone().addScaledVector(d, 0.008).addScaledVector(n, 0.002), p0.clone().addScaledVector(d, 0.016)], [0.004, 0.003, 0.0015], 4, 1), coul, "cheveux");
    }
  }
}
function nez(at, P, H) {
  const cn = melange(P.peau, "#d07070", 0.12);
  if (P.nez === "crochu") {
    const pts = [[-0.012, 0.002], [-0.028, 0.013], [-0.043, 0.014], [-0.05, 0.005]].map(([y, l]) => H.face(0, y, l)[0]);
    at.ajouter(tube(pts, [0.008, 0.011, 0.01, 0.007], 10, 3), cn, "peau");
    return;
  }
  const [y, r, ech, dx] = { droit: [-0.034, 0.013, [1, 0.85, 0.9], 0], gros: [-0.036, 0.02, [1.15, 0.9, 0.85], 0], retrousse: [-0.03, 0.012, [1, 0.8, 1], 0], casse: [-0.034, 0.013, [1, 0.85, 0.9], 0.006] }[P.nez];
  const [h, n] = H.face(dx, y);
  at.poser(boule(r * ech[0], r * ech[1], r * ech[2], ...at.q.boule), TR(h.addScaledVector(n, r * 0.35).add(V(0, P.nez === "retrousse" ? 0.003 : 0, 0))), cn, "peau");
  if (P.nez === "casse") { const [h2, n2] = H.face(0.002, -0.018); at.poser(boule(0.008, 0.0096, 0.0056, 10, 8), TR(h2.addScaledVector(n2, 0.002)), cn, "peau"); }
}
function bouche(at, P, H) {
  const e = P.expression;
  const coin = { sourire: 0.007, serieux: 0, feroce: -0.006, rieur: 0.009 }[e], ouv = { sourire: 0, serieux: 0, feroce: 0.007, rieur: 0.013 }[e];
  const W = { sourire: 0.028, serieux: 0.013, feroce: 0.026, rieur: 0.032 }[e], cy = -0.072;
  const femme = P.genre === "femme", trait = femme ? melange(P.peau, "#b0435a", 0.75) : "#4a2226", ep = femme ? 0.0033 : 0.0026;
  const hautes = [], basses = [], ns = [];
  for (let k = 0; k <= 10; k++) {
    const u = -1 + (2 * k) / 10, x = u * W;
    const [pu, nu] = H.face(x, cy + coin * u * u + 0.5 * ouv * (1 - u * u)), [pl, nl] = H.face(x, cy + coin * u * u - ouv * (1 - u * u));
    hautes.push(pu.addScaledVector(nu, 0.0008)); basses.push(pl.addScaledVector(nl, 0.0008)); ns.push(nu);
  }
  at.ajouter(tube(hautes, hautes.map(() => ep), 5, 2), trait, "levre");
  if (ouv > 0) {
    at.ajouter(tube(basses, basses.map(() => ep), 5, 2), trait, "levre");
    const pos = [], idx = [];
    for (let k = 0; k <= 10; k++) { const a = hautes[k].clone().addScaledVector(ns[k], -0.002), b = basses[k].clone().addScaledVector(ns[k], -0.002); pos.push(a.x, a.y, a.z, b.x, b.y, b.z); }
    for (let k = 0; k < 10; k++) idx.push(2 * k, 2 * k + 1, 2 * k + 3, 2 * k, 2 * k + 3, 2 * k + 2);
    at.ajouter(geo(pos, idx), "#3a1216", "noir");
    const h = Math.min(0.007, ouv * 0.6);
    for (let k = -2; k <= 2; k++) {
      const x = k * 0.0085, u = x / W;
      const [p, n] = H.face(x, cy + coin * u * u + 0.5 * ouv * (1 - u * u) - h / 2 - 0.0016);
      const or = P.bijoux.includes("dent") && k === 1;
      at.poser(boite(0.0078, h, 0.003), TR(p.addScaledVector(n, -0.0012), viser(n)), or ? "#d9a441" : "#f4efe4", or ? "laiton" : "ongle");
    }
  }
}
function oreilles(at, P, H) {
  for (const sx of [-1, 1]) {
    const [h] = H.rayon(V(0, -0.012, -0.004), V(sx, 0, 0));
    at.avec(TR(h, [0, -sx * 0.2, 0]), () => {
      at.poser(boule(0.034 * 0.36, 0.034, 0.034 * 0.72, 14, 10), T(sx * 0.004, 0, 0), P.peau, "peau");
      at.poser(boule(0.02 * 0.22, 0.02 * 0.72, 0.02 * 0.52, 10, 8), T(sx * 0.0085, 0, 0.002), sombre(P.peau, 0.8), "peau");
      if (P.bijoux.includes("boucle")) at.poser(tore(0.012, 0.003, 6, 20), TR([sx * 0.008, -0.04, 0.004], [0, Math.PI / 2, 0]), "#d9a441", "laiton");
    });
  }
}
function rides(at, P, H) {
  const c = sombre(P.peau, 0.72);
  for (const y of [0.095, 0.11]) {
    const pts = []; for (let k = 0; k <= 6; k++) { const x = -0.04 + (0.08 * k) / 6; pts.push(H.face(x, y + 0.003 * Math.cos((x / 0.04) * 1.5), 0.0005)[0]); }
    at.ajouter(tube(pts, pts.map(() => 0.0018), 4, 2), c, "levre");
  }
  for (const sx of [-1, 1]) {
    for (const dy of [-0.008, 0.004]) {
      const a = H.face(sx * 0.1, -0.012 + dy, 0.0005)[0], b = H.face(sx * 0.116, -0.012 + dy * 1.8, 0.0005)[0];
      at.ajouter(tube([a, a.clone().lerp(b, 0.5), b], [0.0016, 0.0015, 0.001], 4, 1), c, "levre");
    }
    const pts = []; for (let k = 0; k <= 5; k++) { const t = k / 5; pts.push(H.face(sx * (0.02 + 0.014 * t), -0.044 - 0.026 * t, 0.0005)[0]); }
    at.ajouter(tube(pts, pts.map(() => 0.0018), 4, 2), c, "levre");
  }
}
function cicatrice(at, P, H) {
  const c = melange(P.peau, "#9a4040", 0.55);
  const pts = [[0.048, 0.05], [0.058, 0.025], [0.068, 0], [0.078, -0.025], [0.088, -0.045]].map(([x, y]) => H.face(x, y, 0.0012)[0]);
  at.ajouter(tube(pts, [0.004, 0.0048, 0.005, 0.0046, 0.0034], 5, 2), c, "levre");
  for (const t of [0.2, 0.45, 0.7, 0.9]) {
    const i = Math.min(pts.length - 2, Math.floor(t * (pts.length - 1)));
    const p = pts[i].clone().lerp(pts[i + 1], t * (pts.length - 1) - i), d = pts[i + 1].clone().sub(pts[i]).normalize();
    const nn = p.clone().sub(O).normalize(), cc = d.clone().cross(nn).normalize();
    at.ajouter(tube([p.clone().addScaledVector(cc, -0.009), p.clone().addScaledVector(nn, 0.002), p.clone().addScaledVector(cc, 0.009)], [0.0019, 0.0022, 0.0019], 4, 1), c, "levre");
  }
}

// une « peau » posée sur la tête (cuir chevelu, bandana, bonnet, masse de la barbe) : là où garder(p) le dit. Les sommets
// du bord sont ramenés exactement sur la limite (sinon le bord ferait des marches d'escalier)
function calotte(at, H, garder, decal, couleur, sorte, bosse = null) {
  const nu = at.q.teteU, nv = at.q.teteV, dirs = [], pts = [], nrm = [], dedans = [];
  for (let j = 0; j <= nv; j++) for (let i = 0; i < nu; i++) {
    const d = dir((j / nv) * Math.PI, (i / nu) * TAU), [p, n] = H.rayon(V(), d);
    dirs.push(d); pts.push(p); nrm.push(n); dedans.push(garder(p));
  }
  const k = (i, j) => j * nu + (((i % nu) + nu) % nu), idx = [], utile = new Uint8Array(pts.length);
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
    const q4 = [k(i, j), k(i + 1, j), k(i + 1, j + 1), k(i, j + 1)];
    if (!q4.some((x) => dedans[x])) continue;
    idx.push(q4[0], q4[2], q4[1], q4[0], q4[3], q4[2]);
    for (const x of q4) utile[x] = 1;
  }
  if (!idx.length) return;
  for (let j = 0; j <= nv; j++) for (let i = 0; i < nu; i++) {
    const x = k(i, j);
    if (!utile[x] || dedans[x]) continue;
    const somme = V();
    let nb = 0;
    for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]]) {
      if (j + dj < 0 || j + dj > nv) continue;
      const y = k(i + di, j + dj);
      if (!dedans[y]) continue;
      let lo = 0, hi = 1; // lo : dehors, hi : dedans
      for (let e = 0; e < 10; e++) { const t = (lo + hi) / 2; if (garder(H.rayon(V(), dirs[x].clone().lerp(dirs[y], t))[0])) hi = t; else lo = t; }
      somme.add(dirs[x].clone().lerp(dirs[y], hi).normalize());
      nb++;
      if (di === 0 || dj === 0) if (nb >= 2) break;
    }
    if (!nb) continue;
    const [p, n] = H.rayon(V(), somme.normalize());
    pts[x] = p; nrm[x] = n;
  }
  const pos = [];
  for (let x = 0; x < pts.length; x++) { const p = pts[x].clone().addScaledVector(nrm[x], decal + (bosse ? bosse(pts[x]) : 0)); pos.push(p.x, p.y, p.z); }
  at.ajouter(geo(pos, idx), couleur, sorte);
}

// les mèches : des tubes effilés (racine plus fine si elle part du crâne, bout pointu)
function poserMeche(at, pts, w, ok, couleur, racine = true, pointe = 0.86, sorte = "cheveux", n = null) {
  let k = 0;
  while (k < pts.length && !ok(pts[k])) k++;
  pts = pts.slice(k);
  if (pts.length < 3) return;
  const m = pts.length, ray = pts.map((_, i) => {
    const t = i / (m - 1);
    return w * (k === 0 && racine ? 0.55 + 0.45 * lisse(t / 0.18) : 1) * (1 - pointe * lisse((t - 0.6) / 0.4));
  });
  at.ajouter(tube(pts, ray, n || at.q.tube, at.q.loin ? 2 : 3), couleur, sorte);
}
function tresse(at, chemin, w, couleur, tours = 7) {
  const [pts] = lisser(chemin, chemin.map(() => 0), 10), n = pts.length;
  for (let k = 0; k < 3; k++) {
    const q = pts.map((p, i) => {
      const t = i / (n - 1), Tg = pts[Math.min(n - 1, i + 1)].clone().sub(pts[Math.max(0, i - 1)]).normalize();
      let c = Tg.clone().cross(V(0, 0, 1)); if (c.lengthSq() < 1e-8) c = V(1, 0, 0); c.normalize();
      const nn = c.clone().cross(Tg).normalize(), a = TAU * tours * t + (k * TAU) / 3, amp = w * (1 - 0.35 * t);
      return p.clone().addScaledVector(c, Math.sin(a) * amp).addScaledVector(nn, Math.sin(2 * a) * amp * 0.45);
    });
    at.ajouter(loft(q, q.map((_, i) => w * 0.95 * (1 - (0.3 * i) / (n - 1))), at.q.tube, 2), couleur, "cheveux");
  }
  return pts.at(-1);
}

function coiffure(at, P, H) {
  const style = P.coiffure, c = P.cheveux, ok = permis(P), rnd = hasard(7), surf = H.surf;
  const libre = () => true;
  if (["court", "longs", "queue", "tresses", "boucles", "chignon", "dreads"].includes(style)) calotte(at, H, (p) => masqueCuir(p) > 0.5 && ok(p), 0.0035, sombre(c, 0.7), "cheveux");
  if (style === "longs") at.ajouter(anneaux([[-0.34, 0.15, 0.1, 2.2, 0, -0.06, 2.6], [-0.15, 0.15, 0.15, 2.2, 0, -0.04, 2.4], [0, 0.14, 0.16, 2.2, 0, -0.02, 2.2]], 24, null, true), sombre(c, 0.86), "cheveux");
  const noeud = surf(1.85, Math.PI, 0.012), attaches = { 1: surf(1.8, 2.35, 0.01), "-1": surf(1.8, -2.35, 0.01) };
  if (["court", "longs", "queue", "tresses", "boucles"].includes(style)) {
    const nb = style === "boucles" ? 20 : 16;
    for (const couche of [0, 1]) for (let i = 0; i < nb; i++) {
      let ph0 = (TAU * (i + 0.5 * couche)) / nb + (rnd() - 0.5) * 0.08;
      ph0 = ((ph0 + Math.PI) % TAU + TAU) % TAU - Math.PI;
      const a = Math.abs(ph0);
      const thS = (couche ? 0.36 : 0.1) + rnd() * 0.1;
      let thE = LIGNE(a) - (couche ? 0.05 : 0) + (rnd() - 0.5) * 0.06;
      let w = (couche ? 0.021 : 0.024) * (0.9 + rnd() * 0.2), swirl, bout, pointe;
      if (a < 0.85) {
        thE = 1.03 + (rnd() - 0.5) * 0.06 + (style === "longs" ? 0.07 : 0);
        swirl = style === "longs" ? Math.sign(ph0) * 0.42 * (1 - a / 0.85) + Math.sign(ph0) * 0.05 : 0.28 * (1 - a / 0.85) + 0.05;
        bout = -0.002; pointe = 0.6; w *= 1.1;
      } else { swirl = (rnd() - 0.5) * 0.1; bout = 0.012; pointe = 0.85; }
      const vol = style === "boucles" ? 0.012 : 0.01, n = 12;
      let cible = null;
      if (style === "queue" && a > 1.55) cible = noeud;
      if (style === "tresses" && a > 1.55) cible = attaches[ph0 > 0 ? 1 : "-1"];
      let pts = [];
      if (cible) {
        const d0 = dir(thS, ph0), d1 = cible.clone().sub(O).normalize();
        for (let k = 0; k < n; k++) { const t = k / (n - 1); const [p, nn] = H.rayon(O, d0.clone().lerp(d1, t).normalize()); pts.push(p.addScaledVector(nn, 0.005 + vol * Math.sin(Math.PI * t))); }
        poserMeche(at, pts, w, ok, c, true, 0.7);
        continue;
      }
      const thF = style === "longs" ? Math.min(thE, 1.85) : thE;
      for (let k = 0; k < n; k++) {
        const t = k / (n - 1);
        pts.push(surf(thS + (thF - thS) * t, ph0 + swirl * t * t, 0.005 + vol * Math.sin(Math.PI * Math.min(1, t * 1.15)) + bout * lisse((t - 0.72) / 0.28)));
      }
      if (style === "longs" && thE > 1.85) {
        const p = pts.at(-1), Rr = Math.hypot(p.x, p.z), yb = -0.38 + 0.12 * (1 - lisse((a - 1.3) / 1.2));
        for (let k = 1; k <= 6; k++) { const t = k / 6, RR = Rr * (1 + 0.16 * Math.sin(Math.PI * t * 0.8)); pts.push(V((p.x / Rr) * RR, p.y + (yb - p.y) * t, (p.z / Rr) * RR - 0.03 * t)); }
        pts[pts.length - 1].add(V((p.x / Rr) * 0.02, 0.015, (p.z / Rr) * 0.02));
      }
      if (style === "boucles") {
        [pts] = lisser(pts, pts.map(() => 0), 3);
        const m = pts.length, tours = 2 + rnd();
        pts = pts.map((p, k) => {
          const t = k / (m - 1), Tg = pts[Math.min(m - 1, k + 1)].clone().sub(pts[Math.max(0, k - 1)]).normalize();
          const Nn = p.clone().sub(O).normalize(), Bv = Tg.clone().cross(Nn).normalize(), an = TAU * tours * t + i;
          return p.clone().addScaledVector(Nn, Math.cos(an) * 0.011 * lisse(t / 0.3)).addScaledVector(Bv, Math.sin(an) * 0.011 * lisse(t / 0.3));
        });
        pointe = 0.5;
      }
      poserMeche(at, pts, w, ok, c, true, pointe);
    }
  }
  if (style === "queue") {
    at.poser(tore(0.019, 0.005, 6, 18), TR(noeud.clone().add(V(0, -0.006, -0.012)), viser(V(0, -0.4, -1))), "#3a2418", "cuir");
    for (let k = 0; k < 9; k++) {
      const a = (TAU * k) / 9, dx = Math.cos(a) * 0.014, dz = Math.sin(a) * 0.01, bc = 0.02 * Math.sin(a * 2 + 0.5);
      const ch = [[dx * 0.4, 0, -0.012 + dz * 0.4], [dx, -0.03, -0.05 + dz], [dx * 1.4, -0.11, -0.07 + dz], [dx * 1.3 + bc, -0.2, -0.055 + dz], [dx * 0.9 + bc * 1.5, -0.27, -0.025 + dz]].map((v) => noeud.clone().add(V(...v)));
      poserMeche(at, ch, 0.016, libre, c, false);
    }
  }
  if (style === "tresses") for (const sx of [1, -1]) {
    const A = attaches[sx > 0 ? 1 : "-1"];
    const fin = tresse(at, [[0, 0, 0], [sx * 0.012, -0.05, -0.03], [sx * 0.02, -0.15, -0.045], [sx * 0.02, -0.27, -0.05], [sx * 0.018, -0.36, -0.045]].map((v) => A.clone().add(V(...v))), 0.011, c);
    at.poser(tore(0.012, 0.0045, 6, 16), TR(fin, [Math.PI / 2, 0, 0]), "#3a2418", "cuir");
  }
  if (style === "crete") for (let k = 0; k < 20; k++) {
    const s = k / 19, be = -0.95 + 2.7 * s;
    for (const xo of [-0.012, 0, 0.012]) {
      const [p, nn] = H.rayon(O, V(xo * 4, Math.cos(be), -Math.sin(be)));
      const haut = 0.055 + 0.045 * Math.sin(Math.PI * Math.min(1, s * 1.1)) - (xo ? 0.012 : 0);
      const dp = nn.clone().multiplyScalar(0.75).add(V(0, 0.21, -0.27)).normalize();
      poserMeche(at, [p.clone().addScaledVector(nn, -0.002), p.clone().addScaledVector(dp, haut * 0.35).addScaledVector(nn, 0.004), p.clone().addScaledVector(dp, haut * 0.7), p.clone().addScaledVector(dp, haut)], 0.014, libre, c, false, 0.95);
    }
  }
  if (style === "chignon") {
    const Bn = surf(0.7, Math.PI, 0.035);
    for (const couche of [0, 1]) for (let i = 0; i < 18; i++) {
      let ph0 = (TAU * (i + 0.5 * couche)) / 18; ph0 = ((ph0 + Math.PI) % TAU) - Math.PI;
      const d0 = dir(LIGNE(Math.abs(ph0)) - 0.02 - (couche ? 0.08 : 0), ph0), d1 = Bn.clone().sub(O).normalize(), pts = [];
      for (let k = 0; k < 10; k++) { const t = k / 9; const [p, nn] = H.rayon(O, d0.clone().lerp(d1, t).normalize()); pts.push(p.addScaledVector(nn, 0.004 + 0.004 * Math.sin(Math.PI * t) + couche * 0.002)); }
      poserMeche(at, pts.reverse(), 0.02, ok, c, false, 0.4);
    }
    at.poser(boule(0.04, 0.04, 0.04, ...at.q.boule), TR(Bn), sombre(c, 0.8), "cheveux");
    for (let k = 0; k < 6; k++) {
      const qq = new THREE.Quaternion().setFromAxisAngle(V(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).normalize(), rnd() * Math.PI);
      const pts = []; for (let j = 0; j < 12; j++) { const a = (TAU * j) / 14; pts.push(Bn.clone().add(V(Math.cos(a) * 0.043, Math.sin(a) * 0.043, 0).applyQuaternion(qq))); }
      poserMeche(at, pts, 0.016, libre, c, false, 0.3);
    }
    for (const sx of [-1, 1]) { const p0 = Bn.clone().add(V(sx * 0.06, 0.03, -0.01)); at.ajouter(tube([p0, Bn, Bn.clone().sub(p0.clone().sub(Bn).multiplyScalar(0.8))], [0.003, 0.003, 0.0025], 5, 1), "#6b4529", "bois"); }
  }
  if (style === "dreads") {
    const nd = 40;
    for (let i = 0; i < nd; i++) {
      const ph0 = ((i * 2.39996) % TAU) - Math.PI, a = Math.abs(ph0);
      if (a < 0.9) continue; // rien devant le visage
      const th0 = 0.15 + (LIGNE(a) - 0.3) * Math.sqrt((i + 0.5) / nd);
      const p0 = surf(th0, ph0, 0.004), p1 = surf(Math.min(th0 + 0.3, LIGNE(a) + 0.05), ph0, 0.016);
      if (!ok(p0)) continue;
      const Rr = Math.hypot(p1.x, p1.z), hx = p1.x / Rr, hz = p1.z / Rr, yb = -0.33 + 0.12 * (1 - lisse((a - 1) / 1.6));
      const pts = [p0, p1, ...[0.33, 0.66, 1].map((t) => V(hx * Rr * (1 + 0.18 * t), p1.y + (yb - p1.y) * t, hz * Rr * (1 + 0.18 * t) - 0.03 * t))];
      at.ajouter(tube(pts, [0.0105, 0.0105, 0.0105, 0.0105, 0.009], at.q.tube, 3), c, "cheveux");
      if (i % 5 === 0) at.poser(tore(0.0125, 0.004, 6, 16), TR(pts[3], viser(pts[4].clone().sub(pts[2]))), i % 10 === 0 ? "#d9a441" : "#7b4f2f", i % 10 === 0 ? "laiton" : "bois");
    }
  }
}

function barbe(at, P, H) {
  const style = P.barbe, c = P.cheveux, libre = () => true;
  if (style === "aucune" || style === "3jours") return;
  const moustache = (guidon) => {
    const xs = [0.004, 0.014, 0.026, 0.037, 0.043], ys = [-0.054, -0.057, -0.062, -0.068, -0.075];
    for (const sx of [-1, 1]) {
      let pts = xs.map((x, k) => H.face(sx * x, ys[k], 0.004)[0]);
      if (guidon) pts = [...pts.slice(0, 4), H.face(sx * 0.052, -0.066, 0.006)[0], H.face(sx * 0.058, -0.05, 0.006)[0]];
      poserMeche(at, pts, 0.012, libre, c, false, 0.7);
    }
  };
  if (["longue", "tressee", "bouc", "collier"].includes(style)) {
    const nb = 9, phis = style === "collier" ? Array.from({ length: 13 }, (_, i) => -1.5 + (3 * i) / 12) : style === "bouc" ? Array.from({ length: 7 }, (_, i) => -0.55 + (1.1 * i) / 6) : Array.from({ length: nb }, (_, i) => -1.45 + (2.9 * i) / (nb - 1));
    const seuil = style === "bouc" ? 0.6 : 0.35;
    calotte(at, H, style === "bouc" ? (p) => masqueBarbe(p) > seuil && Math.abs(p.x) < 0.05 : (p) => masqueBarbe(p) > seuil, 0.01, c, "cheveux", (p) => 0.012 * masqueBarbe(p));
    if (style === "longue") at.poser(boule(0.09, 0.1035, 0.054, ...at.q.boule), T(0, -0.2, 0.035), c, "cheveux");
    const rb = hasard(5), bout = { longue: -0.34, tressee: -0.24, bouc: -0.2 }[style];
    for (const ph0 of phis) {
      const a = Math.abs(ph0);
      let thS, thE;
      if (style === "bouc") { thS = 2.32; thE = 2.78; }
      else if (style === "collier") { thS = 2.42 - 0.42 * lisse(a / 1.4); thE = thS + 0.28; }
      else { thS = 2.22 - 0.38 * lisse(a / 1.4); thE = 2.8; }
      const pts = [];
      for (let k = 0; k < 9; k++) { const t = k / 8; pts.push(H.surf(thS + (thE - thS) * t, ph0 * (1 - (style !== "collier" ? 0.55 : 0.15) * t * t), 0.006 + 0.01 * Math.sin(Math.PI * t))); }
      if (bout !== undefined) {
        const dern = pts.at(-1), cible = V(ph0 * (style === "longue" ? 0.025 : 0.02), bout + (rb() * 0.05 - 0.03), 0.1);
        for (let k = 1; k <= 4; k++) { const t = k / 4; pts.push(dern.clone().lerp(cible, t).add(V(0, 0, 0.02 * Math.sin(Math.PI * t)))); }
      }
      poserMeche(at, pts, style === "longue" ? 0.022 : 0.02, libre, c, false, 0.6);
    }
    if (style === "tressee") {
      const fin = tresse(at, [[0, -0.22, 0.1], [0, -0.27, 0.11], [0, -0.32, 0.11], [0, -0.37, 0.1]].map((v) => V(...v)), 0.01, c, 5);
      at.poser(tore(0.013, 0.005, 6, 16), TR(fin.clone().add(V(0, 0.012, 0)), [Math.PI / 2, 0, 0]), "#d9a441", "laiton");
    }
  }
  if (["longue", "tressee", "bouc", "moustache"].includes(style)) moustache(style === "moustache");
}

// ================================================================ les chapeaux (les anciens dans leurs unités, agrandis à la tête)
function galon(at, pts, c, ep = 0.022, ferme = true) {
  const P = ferme ? [...pts, pts[0], pts[1]] : pts;
  const [lp] = lisser(P, P.map(() => 0), 2);
  at.ajouter(loft(lp, lp.map(() => ep), at.q.tube, 2, V(0, 1, 0), null, [!ferme, !ferme]), c, "laiton");
  if (!at.q.details) return;
  let L = 0; for (let i = 0; i < pts.length - 1; i++) L += V(...pts[i + 1]).distanceTo(V(...pts[i]));
  const n = Math.max(4, Math.floor(L / 0.05));
  for (let k = 0; k < n; k++) {
    const t = (k / n) * (pts.length - 1), i = Math.min(Math.floor(t), pts.length - 2);
    const v = V(...pts[i]).lerp(V(...pts[i + 1]), t - i);
    at.poser(boule(ep * 1.25, ep * 1.25, ep * 1.25, 8, 6), T(v.x, v.y, v.z), c, "laiton");
  }
}
function cocarde(at, m, c1, c2) {
  at.avec(m, () => {
    for (let k = 0; k < 10; k++) { const a = (TAU * k) / 10; at.poser(boule(0.045, 0.045, 0.018, 10, 8), T(Math.cos(a) * 0.075, Math.sin(a) * 0.075, 0), c1, "soie"); }
    at.poser(boule(0.045, 0.045, 0.0225, 12, 8), T(0, 0, 0.02), c2, "laiton");
  });
}
function plume(at, couleur, racine, direction, longueur = 0.78) {
  const r0 = V(...racine), d = V(...direction).normalize(), haut = V(0, 1, 0);
  const c1 = r0.clone().addScaledVector(d, longueur * 0.55).addScaledVector(haut, 0.14), r1 = r0.clone().addScaledVector(d, longueur).addScaledVector(haut, -0.06);
  const Sp = (t) => r0.clone().multiplyScalar((1 - t) ** 2).addScaledVector(c1, 2 * (1 - t) * t).addScaledVector(r1, t * t);
  const n = at.q.details ? 48 : 24, rangs = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n, p = Sp(t), Tg = Sp(Math.min(1, t + 0.01)).sub(Sp(Math.max(0, t - 0.01))).normalize();
    const cote = Tg.clone().cross(haut).normalize(), nrm = cote.clone().cross(Tg).normalize();
    rangs.push([p, Tg, cote, nrm, 0.125 * Math.sin(Math.PI * Math.min(1, 0.08 + t)) ** 0.6 * (1 - 0.3 * t)]);
  }
  const pos = [], idx = [], rnd = hasard(5);
  for (const sens of [-1, 1]) {
    const fentes = new Set(); for (let i = 3; i < n; i += 6 + Math.floor(rnd() * 8)) fentes.add(i);
    for (let i = 0; i < n; i++) {
      if (fentes.has(i)) continue;
      for (let j = 0; j < 3; j++) {
        const q = [];
        for (const [p, Tg, cote, nrm, w] of [rangs[i], rangs[i + 1]]) for (const f of [j / 3, (j + 1) / 3]) q.push(p.clone().addScaledVector(cote, sens * (0.004 + w * f)).addScaledVector(Tg, w * 0.85 * f).addScaledVector(nrm, -w * 0.32 * f * f));
        const k0 = pos.length / 3;
        for (const v of [q[0], q[2], q[3], q[1]]) pos.push(v.x, v.y, v.z);
        idx.push(k0, k0 + 1, k0 + 2, k0, k0 + 2, k0 + 3);
      }
    }
  }
  at.ajouter(geo(pos, idx), couleur, "plume");
  const tige = Array.from({ length: 13 }, (_, i) => Sp(i / 12));
  at.ajouter(tube(tige, tige.map((_, i) => 0.009 * (1 - (0.8 * i) / 12)), 5, 1), sombre(couleur, 0.85), "plume");
}
function bordTricorne(N) {
  const f = (a) => ((1 - Math.cos(3 * a)) / 2) ** 1.1;
  const surface = grille(N, 8, (u, v) => { const a = TAU * u, t = v, r = 0.36 + (0.74 - 0.14 * f(a) - 0.36) * t; return V(Math.sin(a) * r, 0.02 + 0.27 * f(a) * t ** 1.25, Math.cos(a) * r); });
  const bord = [];
  for (let i = 0; i < N; i++) { const a = (TAU * i) / N, r = 0.74 - 0.14 * f(a); bord.push([Math.sin(a) * r, 0.02 + 0.27 * f(a), Math.cos(a) * r]); }
  return [surface, bord];
}
function bordCoupe(H, coupe, decal) {
  const pts = [];
  for (let k = 0; k <= 48; k++) {
    const u = (TAU * k) / 48;
    let prec = null;
    for (let j = 0; j < 60; j++) { const p = H.surf(0.3 + (2.4 * j) / 59, u); if (p.y < coupe(p)) break; prec = p; }
    const [p, n] = H.rayon(O, (prec || H.surf(1.5, u)).clone().sub(O));
    pts.push(p.addScaledVector(n, decal));
  }
  return pts;
}

function chapeau(at, P, H) {
  const h = P.chapeau, c = P.chapeauCouleur, l = "#d9a441";
  if (h === "sans") return;
  if (h === "tricorne" || h === "bicorne" || h === "hautdeforme" || h === "capuche") {
    const m = h === "capuche" ? TR([0, -0.004, -0.002], null, [0.41, 0.4, 0.41]) : TR([0, 0, -0.008], [0.02, 0, 0], [0.39, 0.38, 0.39]);
    return at.avec(m, () => ancienChapeau(at, P, h, c, l));
  }
  if (h === "bandana") {
    const coupe = COUPE.bandana;
    calotte(at, H, (p) => p.y > coupe(p), 0.007, c, "lin");
    const rnd = hasard(11);
    for (let k = 0; k < 34; k++) {
      const th = 0.15 + rnd() * 1.3, ph = rnd() * TAU, [p, n] = H.rayon(O, dir(th, ph));
      if (p.y < coupe(p) + 0.012) continue;
      at.poser(disque(0.007, 10), TR(p.addScaledVector(n, 0.0085), viser(n)), "#ffffff", "lin");
    }
    const bord = bordCoupe(H, coupe, 0.008);
    at.ajouter(loft(bord, bord.map(() => 0.0085), at.q.tube, 2, V(0, 1, 0), null, [false, false]), c, "lin");
    const k = bord[27].clone().add(V(0, 0, -0.012));
    at.poser(boule(0.0242, 0.0198, 0.0198, ...at.q.boule), TR(k), c, "lin");
    for (const [sx, lg] of [[1, 0.11], [-1, 0.09]]) at.ajouter(loft([k, k.clone().add(V(sx * 0.01, -0.03, -0.02)), k.clone().add(V(sx * 0.02, -lg, -0.03))], [[0.016, 0.004], [0.02, 0.004], [0.014, 0.003]], 10, 3, V(0, 0, -1)), c, "lin");
    return;
  }
  if (h === "bonnet") {
    const coupe = COUPE.bonnet;
    calotte(at, H, (p) => p.y > coupe(p) - 0.01, 0.014, c, "tricot", (p) => 0.012 * lisse((p.y - 0.06) / 0.12) * lisse((-p.z + 0.06) / 0.16));
    const bord = bordCoupe(H, coupe, 0.02);
    at.ajouter(loft(bord, bord.map(() => 0.019), at.q.tube + 2, 2, V(0, 1, 0), null, [false, false]), sombre(c, 0.92), "tricot");
    return;
  }
  // le bonnet du cadeau de Noël 2026 : toujours rouge ; sa pointe retombe sur le côté, avec le pompon
  if (h === "noel") {
    const rouge = "#c0182e", blanc = "#f4f1ea", coupe = COUPE.noel;
    calotte(at, H, (p) => p.y > coupe(p) - 0.01, 0.014, rouge, "tricot");
    const pointe = [[0, 0.1, -0.012], [0.004, 0.17, -0.02], [0.022, 0.235, -0.03], [0.066, 0.285, -0.042], [0.128, 0.292, -0.05], [0.18, 0.25, -0.05], [0.206, 0.185, -0.044], [0.212, 0.125, -0.036]];
    const [lp, lr] = lisser(pointe, [0.158, 0.146, 0.122, 0.094, 0.07, 0.051, 0.036, 0.024], 4);
    at.ajouter(loft(lp, lr, at.q.anneau, 2.1, V(0, 0, 1), null, [true, true]), rouge, "tricot");
    const bord = bordCoupe(H, coupe, 0.024);
    at.ajouter(loft(bord, bord.map(() => 0.036), at.q.tube + 4, 2, V(0, 1, 0), null, [false, false]), blanc, "tricot");
    // la fourrure : des touffes serrées, à peine sorties du bord (et du pompon), comme de la peau de mouton
    const rnd = hasard(24), serre = at.q.details ? 1 : at.q.loin ? 0.12 : 0.35, n = bord.length - 1;
    const touffe = (x, y, z, r) => at.poser(boule(r, r, r, 8, 6), T(x, y, z), blanc, "tricot");
    for (let k = 0; k < 210 * serre; k++) {
      const b = bord[k < 14 ? (k % 2 ? n : 0) : Math.floor(rnd() * n)], a = k < 14 ? (k / 14) * TAU : (rnd() - 0.32) * 1.35 * Math.PI, d = V(b.x, 0, b.z).normalize(), r = 0.017 + rnd() * 0.008, m = 0.043 - r;
      touffe(b.x + d.x * m * Math.cos(a), b.y + m * Math.sin(a), b.z + d.z * m * Math.cos(a), r);
    }
    at.poser(boule(0.046, 0.046, 0.046, ...at.q.boule), T(0.213, 0.1, -0.034), blanc, "tricot");
    for (let k = 0; k < 70 * serre; k++) { const r = 0.018 + rnd() * 0.008, p = dir(Math.acos(2 * rnd() - 1), rnd() * TAU).multiplyScalar(0.053 - r); touffe(0.213 + p.x, 0.1 + p.y, -0.034 + p.z, r); }
    return;
  }
  if (h === "largebord") {
    at.avec(S(1.22, 0.95, 1.08), () => {
      at.ajouter(anneaux([[0.085, 0.148, 0.172, 2.3, 0, -0.008], [0.15, 0.142, 0.165, 2.3, 0, -0.008], [0.205, 0.127, 0.15, 2.4, 0, -0.008], [0.235, 0.104, 0.124, 2.5, 0, -0.008], [0.228, 0.03, 0.04, 2.2, 0, -0.008]], at.q.anneau, null, false, true), c, "feutre");
      at.ajouter(anneaux([[0.09, 0.152, 0.176, 2.3, 0, -0.008], [0.122, 0.15, 0.173, 2.3, 0, -0.008]], at.q.anneau), sombre(l, 0.8), "soie");
      at.ajouter(grille(at.q.anneau + 8, 6, (u, v) => {
        const a = TAU * u, t = v, [x, z] = se(a, 0.148 + (0.3 - 0.148) * t, 0.172 + (0.32 - 0.172) * t, 2.2); // (un peu moins large que dans Blender : sur l'île, il cachait les voisins)
        return V(x, 0.09 - 0.034 * t * t * (1 + 0.6 * Math.sin(2 * a + 0.5)) + 0.022 * t * Math.cos(a), z - 0.008);
      }), c, "feutre");
      if (P.plume) at.avec(S(0.36), () => plume(at, P.plume, [0.3, 0.3, -0.2], [0.8, 0.55, -0.3], 0.85));
    });
  }
}
function ancienChapeau(at, P, h, c, l) {
  const q = at.q;
  if (h === "tricorne") {
    at.poser(cylindre(0.29, 0.37, 0.27, q.anneau), T(0, 0.48, 0), c, "feutre");
    at.poser(boule(0.29, 0.1015, 0.29, ...q.boule), T(0, 0.6, 0), c, "feutre");
    at.poser(tore(0.37, 0.025, 6, q.anneau), TR([0, 0.39, 0], [Math.PI / 2, 0, 0]), sombre(c, 0.6), "soie");
    const [surface, bord] = bordTricorne(q.details ? 96 : 48);
    const mb = TR([0, 0.33, 0], [-0.12, 0, 0]);
    at.avec(mb, () => {
      at.ajouter(surface, c, "feutre");
      galon(at, bord, l);
      cocarde(at, TR([0.45, 0.2, 0.32], viser(V(1.05, 0.1, 0.88))), sombre(c, 0.5), l);
    });
    if (P.plume) plume(at, P.plume, [0.25, 0.5, -0.02], [0.82, 0.52, -0.3], 0.9);
  } else if (h === "bicorne") {
    at.avec(TR([0, 0.08, 0], null, 0.86), () => {
      const pts = [];
      for (let i = 0; i <= 40; i++) { const a = 0.22 + ((Math.PI - 0.44) * i) / 40; pts.push([Math.cos(a) * 0.82, Math.sin(a) * 0.82]); }
      for (let i = 0; i <= 30; i++) { const a = Math.PI - 0.5 - ((Math.PI - 1) * i) / 30; pts.push([Math.cos(a) * 0.43, Math.sin(a) * 0.43]); }
      at.poser(extrusion(pts, 0.2), T(0, 0.12, 0), c, "feutre");
      const arc = []; for (let i = 0; i <= 40; i++) { const a = 0.24 + ((Math.PI - 0.48) * i) / 40; arc.push([Math.cos(a) * 0.84, 0.12 + Math.sin(a) * 0.84]); }
      for (const z of [0.105, -0.105]) galon(at, arc.map(([x, y]) => [x, y, z]), l, 0.02, false);
      cocarde(at, T(0.36, 0.62, 0.13), P.cocarde || "#e8e1d2", l);
    });
  } else if (h === "hautdeforme") {
    at.avec(R(0, 0, -0.08), () => {
      at.poser(cylindre(0.6, 0.62, 0.045, q.anneau), T(0, 0.47, 0), c, "soie");
      at.poser(cylindre(0.34, 0.36, 0.56, q.anneau), T(0.03, 0.77, 0), c, "soie");
      at.poser(cylindre(0.368, 0.368, 0.1, q.anneau), T(0.012, 0.55, 0), sombre(l, 0.9), "soie");
      at.poser(boite(0.13, 0.11, 0.03), T(0.02, 0.55, 0.36), l, "laiton");
    });
  } else if (h === "capuche") {
    at.avec(T(0, 0.05, -0.08), () => {
      const Rr = 0.64, tc = 1.55, dt = 0.75, dh = 1.0, nu = q.details ? 64 : 32, nv = q.details ? 32 : 16;
      const pos = [], idx = [];
      for (let j = 0; j <= nv; j++) for (let i = 0; i < nu; i++) { const p = dir((2.25 * j) / nv, (TAU * i) / nu).multiplyScalar(Rr); pos.push(p.x, p.y, p.z); }
      for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
        const th = (2.25 * (j + 0.5)) / nv, ph = (TAU * (i + 0.5)) / nu, hh = Math.atan2(Math.sin(ph), Math.cos(ph));
        if ((hh / dh) ** 2 + ((th - tc) / dt) ** 2 < 1) continue;
        const a = j * nu + i, b = j * nu + ((i + 1) % nu), cc = (j + 1) * nu + ((i + 1) % nu), d = (j + 1) * nu + i;
        idx.push(a, cc, b, a, d, cc);
      }
      at.ajouter(geo(pos, idx), c, "tissu");
      const amax = Math.acos((tc - 2.25) / dt), bord = [];
      for (let i = 0; i <= 40; i++) { const al = -amax + (2 * amax * i) / 40, th = tc - dt * Math.cos(al), hh = dh * Math.sin(al); bord.push(dir(th, hh).multiplyScalar(Rr + 0.004)); }
      at.ajouter(loft(bord, bord.map(() => 0.034), q.tube, 2, V(0, 1, 0)), sombre(c, 0.92), "tissu");
      at.poser(cylindre(0, 0.17, 0.4, 16), TR([0, 0.32, -0.55], [-1.2, 0, 0]), c, "tissu");
      for (const sx of [-1, 1]) {
        at.poser(cylindre(0.012, 0.012, 0.36, 6), TR([sx * 0.24, -0.55, 0.42], [0.15, 0, sx * 0.05]), l, "lin");
        at.poser(cylindre(0.022, 0.018, 0.06, 8), T(sx * 0.245, -0.75, 0.45), "#cfc4b0", "laiton");
      }
    });
  }
}

// ================================================================ le corps (dans ses unités ; la figurine l'écrase en 1,12 × 0,6 × 1,1)
const ECRASE = [1.12, 0.6, 1.1];
const LONGUES = ["harpon", "trident", "mousquet"];
const LISERE = "#d9a441", CEINTURE = "#5a3a22", ECHARPE = "#9e2b25";
const mi = (a, b, t) => a.clone().lerp(b, t);
const plus = (a, x, y, z) => a.clone().add(V(x, y, z));

function squelette(P) {
  const L = { petit: 0.88, moyen: 1, grand: 1.1 }[P.taille] ?? 1, Tt = (1 + L) / 2, c = P.carrure;
  const W = { mince: 0.86, normal: 1, costaud: 1.16, ventru: 1.06 }[c] ?? 1, hip = 0.96 * L;
  const S = { L, T: Tt, W, hip, knee: 0.5 * L, y_w: hip + 0.16 * Tt, y_c: hip + 0.4 * Tt, y_s: hip + 0.555 * Tt, y_n: hip + 0.6 * Tt, avant: 0.72, main: 1.3 };
  S.xs = 0.215 * W + (c === "costaud" ? 0.02 : 0);
  S.xj = 0.095 * W;
  let [A_c, B_c, A_w, B_w, cz_w, A_h, B_h] = [0.19 * W, 0.125 * W, 0.165 * W, 0.12 * W, 0, 0.175 * W, 0.12 * W];
  if (c === "costaud") [A_c, B_c, A_w, B_w] = [0.235, 0.15, 0.2, 0.135];
  if (c === "ventru") [A_w, B_w, cz_w, A_h, B_h] = [0.215, 0.19, 0.045, 0.2, 0.14];
  Object.assign(S, { A_c, B_c, A_w, B_w, cz_w, A_h, B_h });
  S.femme = P.genre === "femme";
  if (S.femme) { S.xs *= 0.86; S.A_c *= 0.86; S.A_w *= 0.78; S.B_w *= 0.9; S.A_h *= 1.12; S.B_h *= 1.06; } // épaules et taille plus fines, hanches plus larges
  return S;
}
function anneauxTorse(S, d = 0, db = d) {
  const W = S.W, v = S.cz_w;
  const R = [
    [S.hip - 0.03, S.A_h + d, S.B_h + db, 2.6, 0, 0],
    [S.hip + 0.05, S.A_h * 0.98 + d, S.B_h + db, 2.6, 0, v * 0.3],
    [S.y_w, S.A_w + d, S.B_w + db, 2.5, 0, v],
    [S.y_w + 0.1, (S.A_w + S.A_c) / 2 + d, (S.B_w + S.B_c) / 2 + db, 2.6, 0, v * 0.6],
    [S.y_c, S.A_c + d, S.B_c + db, 2.9, 0, 0.005],
    [S.y_c + 0.08, S.A_c * 0.98 + d, S.B_c * 0.95 + db, 3.0, 0, 0],
    [S.y_s + 0.005, S.A_c * 0.93 + d, S.B_c * 0.82 + db, 3.2, 0, -0.01],
    [S.y_n - 0.005, 0.085 * W + d, 0.075 * W + db, 2.2, 0, -0.02],
  ];
  if (!S.femme) return R;
  const out = [];
  for (const r of R) {
    if (Math.abs(r[0] - S.y_c) < 1e-6) { out.push([S.y_c - 0.07, r[1] * 0.95, r[2] * 0.94, r[3], r[4], r[5]]); out.push([...r.slice(0, 5), r[5] + 0.018]); } // une poitrine discrète
    else if (Math.abs(r[0] - (S.y_c + 0.08)) < 1e-6) out.push([...r.slice(0, 5), r[5] + 0.01]);
    else out.push(r);
  }
  return out.sort((a, b) => a[0] - b[0]);
}
const froisse = (u, t) => 0.05 * Math.sin(4 * u + 12 * t + 0.5) * (0.35 + 0.65 * lisse(1 - Math.abs(t - 0.5) / 0.25));

// des rayures nettes (marinière, bas rayés) : deux anneaux collés à chaque changement de couleur
function rayerAnneaux(an, bande) {
  const y0 = an[0][0], y1 = an.at(-1)[0], ys = new Set(an.map((r) => r[0]));
  for (let k = Math.ceil(y0 / bande); k * bande < y1; k++) for (const e of [-0.0006, 0.0006]) { const y = k * bande + e; if (y > y0 && y < y1) ys.add(y); }
  return [...ys].sort((a, b) => a - b).map((y) => { const r = interpAnneau(an, y).slice(); r[0] = y; return r; });
}
function rayerChemin(pts, rr, bande, c1, c2) {
  const P = pts.map((p) => (p.isVector3 ? p : V(...p))), s = [0];
  for (let i = 1; i < P.length; i++) s.push(s[i - 1] + P[i].distanceTo(P[i - 1]));
  const marques = [];
  for (let k = 1; k * bande < s.at(-1); k++) marques.push(k * bande - 0.0006, k * bande + 0.0006);
  const tous = [...s, ...marques].sort((a, b) => a - b), P2 = [], R2 = [], cols = [];
  const lerpR = (a, b, t) => (Array.isArray(a) ? a.map((v, i) => v + (b[i] - v) * t) : a + (b - a) * t);
  for (const v of tous) {
    let i = 0;
    while (i < s.length - 2 && s[i + 1] < v) i++;
    const t = Math.max(0, Math.min(1, (v - s[i]) / Math.max(1e-9, s[i + 1] - s[i])));
    P2.push(mi(P[i], P[i + 1], t)); R2.push(lerpR(rr[i], rr[i + 1], t)); cols.push(C(Math.floor(v / bande) % 2 ? c2 : c1));
  }
  const m = P2.length;
  return [P2, R2, (u, t) => cols[Math.round(t * (m - 1))]];
}
function couleursMariniere(P) {
  const clair = ["#efe6d6", "#f6f1e6"].includes(P.chemise);
  return ["#f2ede2", clair ? "#24345e" : P.chemise];
}

// de petits points de couture le long d'une ligne (« axe » : le centre (x, z) qui dit où est l'extérieur) ; qualité haute seulement
function couture(at, pts, couleur, axe = [0, 0], pas = 0.026, long = 0.015, ep = 0.0045) {
  if (!at.q.details) return;
  const P = pts.map((p) => (p.isVector3 ? p : V(...p)));
  let total = 0;
  for (let i = 0; i < P.length - 1; i++) total += P[i].distanceTo(P[i + 1]);
  let i = 0, acc = 0;
  for (let k = 0; k < Math.floor(total / pas); k++) {
    const s = pas * (k + 0.5);
    while (i < P.length - 2 && acc + P[i].distanceTo(P[i + 1]) < s) { acc += P[i].distanceTo(P[i + 1]); i++; }
    const l = P[i].distanceTo(P[i + 1]);
    if (l < 1e-6) continue;
    const p = mi(P[i], P[i + 1], Math.min(1, (s - acc) / l)), Tg = P[i + 1].clone().sub(P[i]).normalize();
    let Nn = V(p.x - axe[0], 0, p.z - axe[1]);
    Nn = Nn.lengthSq() > 1e-8 ? Nn.normalize() : V(0, 0, 1);
    const B = Tg.clone().cross(Nn);
    if (B.lengthSq() < 1e-8) continue;
    B.normalize();
    Nn = B.clone().cross(Tg).normalize();
    at.poser(boite(long, ep, ep), base3(Tg, B, Nn).setPosition(p), couleur, "lin");
  }
}

// ---------------------------------------------------------------- les jambes, les bottes, les pieds
function contourPied(x0, fp, fr, marge, z0 = null, z1 = null) {
  const zs = fp.map((p) => p[2]);
  const largeur = (z) => {
    if (z <= zs[0]) return fr[0][0];
    for (let k = 0; k < zs.length - 1; k++) if (zs[k] <= z && z <= zs[k + 1]) return fr[k][0] + (fr[k + 1][0] - fr[k][0]) * ((z - zs[k]) / (zs[k + 1] - zs[k]));
    return fr.at(-1)[0];
  };
  const a = z0 ?? zs[0] - 0.035, b = z1 ?? zs.at(-1) + 0.022, pas = Array.from({ length: 17 }, (_, k) => a + ((b - a) * k) / 16);
  return [...pas.map((z) => [x0 + largeur(z) + marge, z]), ...pas.slice().reverse().map((z) => [x0 - largeur(z) - marge, z])];
}
// un contour (x, z) épaissi entre y0 et y1 (les semelles)
const prisme = (at, contour, y0, y1, couleur, sorte) => at.poser(extrusion(contour, y1 - y0), TR([0, (y0 + y1) / 2, 0], [Math.PI / 2, 0, 0]), couleur, sorte);

function botte(at, P, S, sx, haute) {
  const q = at.q, x0 = sx * S.xj * 1.05, W = S.W ** 0.7, c = P.bottesCouleur;
  const top = haute ? S.knee + 0.05 : 0.3;
  let ch = [[x0, 0.06, -0.012], [x0, 0.14, -0.006], [x0, 0.25, 0], [x0, top - 0.02, 0.004], [x0, top, 0.005]];
  let ray = [[0.058, 0.062], [0.06, 0.064], [0.07, 0.074], [0.076, 0.08], [0.079, 0.083]];
  if (!haute) { ch = [[x0, 0.06, -0.012], [x0, 0.14, -0.006], [x0, 0.22, 0], [x0, top, 0.003]]; ray = [[0.058, 0.062], [0.061, 0.065], [0.066, 0.07], [0.072, 0.076]]; }
  const [p, r] = lisser(ch, ray.map(([a, b]) => [a * W, b * W]), 3);
  at.ajouter(loft(p, r, q.anneau, 2.3, V(0, 0, 1), null, [true, false]), c, "cuir");
  const fp = [[x0, 0.06, -0.072], [x0, 0.068, -0.02], [x0, 0.06, 0.05], [x0, 0.048, 0.12], [x0, 0.042, 0.158]];
  const fr = [[0.05 * W, 0.05], [0.056 * W, 0.058], [0.055 * W, 0.045], [0.05 * W, 0.034], [0.042 * W, 0.026]];
  const [pp, rp] = lisser(fp, fr, 3);
  at.ajouter(loft(pp, rp, q.anneau, 2.9, V(0, 1, 0)), c, "cuir");
  prisme(at, contourPied(x0, fp, fr, 0.006), 0, 0.026, sombre(c, 0.45), "cuir");
  prisme(at, contourPied(x0, fp, fr, 0.004, -0.108, -0.035), 0, 0.045, sombre(c, 0.45), "cuir");
  const clair = melange(c, "#d8c6a6", 0.55), bord = contourPied(x0, fp, fr, 0.004).map(([x, z]) => [x, 0.0275, z]);
  couture(at, [...bord, bord[0]], clair, [x0, 0.03]);
  if (haute) couture(at, Array.from({ length: 49 }, (_, i) => { const u = (TAU * i) / 48; return [x0 + Math.sin(u) * 0.096 * W, top - 0.06, 0.004 + Math.cos(u) * 0.1 * W]; }), clair, [x0, 0.004]);
  if (haute) at.ajouter(loft([[x0, top - 0.07, 0.004], [x0, top - 0.03, 0.005], [x0, top + 0.012, 0.006]], [[0.088 * W, 0.092 * W], [0.092 * W, 0.096 * W], [0.094 * W, 0.098 * W]], q.anneau, 2.3, V(0, 0, 1), null, [false, false]), melange(c, "#8a6a4a", 0.25), "cuir");
  at.poser(tore(0.066 * W, 0.009, 6, q.anneau), TR([x0, 0.12, -0.004], [Math.PI / 2, 0, 0]), sombre(c, 0.7), "cuir");
  at.poser(boite(0.012, 0.03, 0.028), T(x0 + sx * 0.06 * W, 0.12, 0.02), "#d9a441", "laiton");
}
function piedNu(at, P, S, sx) {
  const q = at.q, x0 = sx * S.xj * 1.04, W = S.W ** 0.6, pe = P.peau;
  at.ajouter(loft([[x0, 0.2, -0.01], [x0, 0.12, -0.012], [x0, 0.07, -0.02]], [[0.046 * W, 0.048 * W], [0.042 * W, 0.045 * W], [0.044 * W, 0.05 * W]], q.anneau / 2 + 4, 2.2), pe, "peau");
  const [pp, rp] = lisser([[x0, 0.045, -0.07], [x0, 0.05, -0.02], [x0, 0.04, 0.05], [x0, 0.028, 0.1]], [[0.042 * W, 0.042], [0.047 * W, 0.045], [0.05 * W, 0.032], [0.052 * W, 0.022]], 3);
  at.ajouter(loft(pp, rp, q.anneau / 2 + 4, 2.4, V(0, 1, 0)), pe, "peau");
  const on = melange(pe, "#f3dcd6", 0.45);
  for (let k = 0; k < 5; k++) {
    const x = x0 - sx * 0.038 * W + sx * k * 0.019 * W, r = [0.017, 0.013, 0.012, 0.011, 0.01][k] * W, z = 0.118 - k * 0.006 - (k === 0 ? 0.006 : 0);
    at.poser(boule(r, r * 0.85, r * 1.25, 10, 8), T(x, 0.018 + r * 0.3, z), pe, "peau");
    if (q.details) at.poser(boule(r * 0.6, r * 0.25, r * 0.6, 8, 6), T(x, 0.018 + r * 0.95, z + r * 0.4), on, "ongle");
  }
}
function jambeBois(at, P, S, sx) {
  const x0 = sx * S.xj * 1.04, yk = S.knee;
  const profil = [[0.0, yk + 0.03], [0.072, yk + 0.03], [0.074, yk - 0.03], [0.062, yk - 0.09], [0.044, yk - 0.14], [0.037, 0.25], [0.031, 0.08], [0.0, 0.08]];
  const g = new THREE.LatheGeometry(profil.map(([r, y]) => new THREE.Vector2(r, y)).reverse(), at.q.anneau / 2 + 4);
  g.deleteAttribute("uv");
  at.poser(g, T(x0, 0, 0.01), "#7b4f2f", "bois");
  at.poser(cylindre(0.033, 0.029, 0.08, 16), T(x0, 0.04, 0.01), "#4a4644", "fer");
  for (const y of [yk - 0.02, yk + 0.06]) at.poser(tore(0.078, 0.009, 6, 28), TR([x0, y, 0.01], [Math.PI / 2, 0, 0]), "#3a2418", "cuir");
}
function jambes(at, P, S) {
  const q = at.q, L = S.L, W = S.W, yk = S.knee, cp = P.pantalonCouleur;
  for (const sx of [-1, 1]) {
    const bois = P.jambeBois && sx < 0, x0 = sx * S.xj, typ = P.pantalon, bt = P.bottes;
    let ch = [[x0, S.hip + 0.02, 0], [x0 * 1.02, S.hip - 0.2 * L, 0.004], [x0 * 1.04, yk + 0.03, 0.012], [x0 * 1.05, yk - 0.12 * L, -0.002], [x0 * 1.05, 0.12, 0]];
    let ray = [[0.095, 0.098], [0.082, 0.085], [0.064, 0.068], [0.068, 0.072], [0.05, 0.052]].map(([a, b]) => [a * W, b * W]);
    if (typ === "large") ray = ray.map((r, i) => r.map((v) => v * [1, 1.12, 1.3, 1.45, 1.6][i]));
    let fin;
    if (bois || typ === "court") { ch = [...ch.slice(0, 3), [x0 * 1.04, yk - 0.05, 0.01]]; ray = [...ray.slice(0, 3), ray[2].map((v) => v * 1.08)]; fin = "genou"; }
    else if (bt === "hautes" || bt === "courtes") {
      const yb = (bt === "hautes" ? yk + 0.05 : 0.3) - 0.035, rb = 0.079 * S.W ** 0.7 * (bt === "hautes" ? 1 : 0.92) * 0.9;
      const garde = ch.map((p, i) => [p, ray[i]]).filter(([p]) => p[1] > yb + 0.04);
      ch = [...garde.map((g) => g[0]), [x0 * 1.05, yb, 0.003]];
      ray = [...garde.map((g) => g[1]), [Math.min(rb, ray[2][0] * 1.2), Math.min(rb, ray[2][1] * 1.2)]];
      fin = "botte";
    } else {
      if (typ === "large") { ch = [...ch.slice(0, 4), [x0 * 1.06, 0.2, 0]]; ray = [...ray.slice(0, 4), ray[4]]; }
      fin = "cheville";
    }
    const [p, r] = lisser(ch, ray, 4);
    at.ajouter(loft(p, r, q.anneau, 2.3, V(0, 0, 1), (u, t) => 0.035 * Math.sin(5 * u + 9 * t) * lisse(t / 0.4)), cp, "tissu");
    if (fin !== "botte") { const pb = V(...ch.at(-1)), rb = ray.at(-1); at.poser(tore(rb[0] * 1.02, 0.009, 6, q.anneau), TR(pb, [Math.PI / 2, 0, 0], [1, rb[1] / rb[0], 1]), sombre(cp, 0.8), "tissu"); }
    if (bois) { jambeBois(at, P, S, sx); continue; }
    if (fin === "genou") {
      const chb = [[x0 * 1.04, yk - 0.03, 0.01], [x0 * 1.05, yk - 0.12 * L, -0.002], [x0 * 1.05, 0.12, 0]], rbas = [[0.063 * W, 0.066 * W], [0.066 * W, 0.07 * W], [0.048 * W, 0.05 * W]];
      const [pb, rb] = lisser(chb, rbas, 4);
      if (bt === "pieds") { const [p2, r2, col] = rayerChemin(pb, rb, 0.0175, "#f2ebdd", "#9e2b25"); at.ajouter(loft(p2, r2, q.anneau, 2.2, V(0, 0, 1), null, [true, true], col), "#ffffff", "lin", true); }
      else at.ajouter(loft(pb, rb, q.anneau, 2.2), "#efe6d6", "lin");
    }
    if (bt === "pieds") piedNu(at, P, S, sx); else botte(at, P, S, sx, bt === "hautes");
  }
}

// ---------------------------------------------------------------- les bras, les mains, le crochet
function main(at, P, S, Wr, Dv, sx, poing, PnVoulu = null) {
  const q = at.q, pe = P.peau, hs = S.W ** 0.4 * S.main;
  const Pn = (PnVoulu ? PnVoulu.clone() : V(-sx, 0, 0));
  Pn.addScaledVector(Dv, -Pn.dot(Dv)).normalize();
  const Th = Pn.clone().cross(Dv).multiplyScalar(sx).normalize();
  const L = (u, v, w) => Wr.clone().addScaledVector(Dv, u * hs).addScaledVector(Pn, v * hs).addScaledVector(Th, w * hs);
  at.poser(boiteRonde(0.088 * hs, 0.036 * hs, 0.082 * hs, 4, q.details ? 10 : 6), base3(Dv, Pn, Th).setPosition(L(0.05, 0, -0.003)), pe, "peau");
  const angles = poing ? [1.35, 1.65, 1.05] : [0.22, 0.32, 0.22], on = melange(pe, "#f3dcd6", 0.45);
  [0.03, 0.01, -0.01, -0.03].forEach((w, j) => {
    const l = [0.95, 1, 0.94, 0.78][j] * 0.088, segs = [0.45 * l, 0.32 * l, 0.23 * l], r = 0.0118 * [1, 1, 0.95, 0.85][j] * hs;
    let u = 0.092, v = 0, a = 0;
    const pts = [L(u, v, w)], rr = [r];
    segs.forEach((sg, k) => { a += angles[k] * (1 - 0.08 * j); u += Math.cos(a) * sg; v += Math.sin(a) * sg; pts.push(L(u, v, w * (1 + 0.06 * (k + 1)))); rr.push(r * (k < 2 ? 1.05 : 0.9)); });
    at.ajouter(tube(pts, rr, q.tube, q.loin ? 1 : 3), pe, "peau");
    at.poser(boule(r * 0.86, r * 0.86, r * 0.86, 10, 8), T(...pts.at(-1).toArray()), pe, "peau");
    if (q.details) {
      const dos = Dv.clone().multiplyScalar(Math.sin(a)).addScaledVector(Pn, -Math.cos(a)), av = Dv.clone().multiplyScalar(Math.cos(a)).addScaledVector(Pn, Math.sin(a));
      at.poser(boule(r * 0.8, r * 0.95, r * 0.3, 12, 8), TR(pts.at(-1).clone().addScaledVector(av, -0.005).addScaledVector(dos, r * 0.72), viser(dos)), on, "ongle");
      at.poser(boule(0.0105 * hs, 0.0105 * hs, 0.0105 * hs, 10, 8), T(...L(0.09, -0.012, w).toArray()), pe, "peau");
    }
    if (P.bijoux.includes("bagues") && j === 1) at.poser(tore(r * 1.08, 0.0026, 6, 20), TR(mi(pts[0], pts[1], 0.5), viser(pts[1].clone().sub(pts[0]))), "#d9a441", "laiton");
  });
  const pouce = poing ? [[0.015, 0.012, 0.036], [0.045, 0.026, 0.056], [0.07, 0.046, 0.046], [0.084, 0.052, 0.026]] : [[0.015, 0.012, 0.036], [0.045, 0.02, 0.056], [0.074, 0.022, 0.063], [0.094, 0.02, 0.065]];
  const pp = pouce.map((x) => L(...x));
  at.ajouter(tube(pp, [0.0145 * hs, 0.014 * hs, 0.0128 * hs, 0.0122 * hs], q.tube, 3), pe, "peau");
  at.poser(boule(0.0112 * hs, 0.0112 * hs, 0.0112 * hs, 10, 8), T(...pp.at(-1).toArray()), pe, "peau");
  return { prise: L(0.072, 0.04, 0), D: Dv.clone(), Pn, Th };
}
function crochet(at, Wr, Dv, sx) {
  const Pn = V(-sx, 0, 0); Pn.addScaledVector(Dv, -Pn.dot(Dv));
  if (Pn.lengthSq() < 1e-6) Pn.set(0, 0, 1);
  Pn.normalize();
  const L = (u, v) => Wr.clone().addScaledVector(Dv, u).addScaledVector(Pn, v);
  at.ajouter(loft([L(-0.04, 0), L(0.03, 0), L(0.065, 0)], [[0.05, 0.05], [0.052, 0.052], [0.04, 0.04]], at.q.anneau / 2 + 4, 2.2), "#4a2e1e", "cuir");
  at.poser(tore(0.053, 0.006, 6, at.q.anneau), TR(L(0.03, 0), viser(Dv)), "#8d8a84", "fer");
  at.ajouter(tube([L(0.06, 0), L(0.11, 0), L(0.15, 0.02), L(0.168, 0.052), L(0.152, 0.08), L(0.124, 0.082)], [0.009, 0.0085, 0.008, 0.007, 0.0055, 0.004], at.q.tube + 2, 3), "#c8ccd2", "acier");
}
// un tatouage inventé sur l'avant-bras nu : une vague, un trait, une corde
function tatouage(at, A, B, r0, r1) {
  const D = B.clone().sub(A), lg = D.length(); D.normalize();
  let c1 = V(0, 1, 0).cross(D); if (c1.lengthSq() < 1e-4) c1 = V(1, 0, 0).cross(D); c1.normalize();
  const c2 = D.clone().cross(c1).normalize();
  const sur = (s, u) => A.clone().addScaledVector(D, s * lg).addScaledVector(c1, Math.cos(u) * (r0 + (r1 - r0) * s + 0.0012)).addScaledVector(c2, Math.sin(u) * (r0 + (r1 - r0) * s + 0.0012));
  const encre = "#1f3553";
  const vague = Array.from({ length: 49 }, (_, k) => { const u = (TAU * k) / 48; return sur(0.32 + 0.05 * Math.sin(4 * u), u); });
  at.ajouter(tube(vague, vague.map(() => 0.004), 4, 1), encre, "levre");
  const trait = Array.from({ length: 33 }, (_, k) => sur(0.5, (TAU * k) / 32));
  at.ajouter(tube(trait, trait.map(() => 0.003), 4, 1), encre, "levre");
  for (let k = 0; k < 8; k++) { const u = (TAU * k) / 8; const brin = [0, 0.5, 1].map((t) => sur(0.58 + 0.2 * t, u + 0.7 * t)); at.ajouter(tube(brin, [0.0032, 0.0036, 0.0032], 4, 2), encre, "levre"); }
}
function bouton(at, c, p, rad, quat) {
  at.avec(TR(p, quat), () => {
    at.ajouter(boule(rad, rad, rad * 0.55, ...(at.q.details ? [14, 8] : [8, 5])), c, "laiton");
    if (at.q.details) at.poser(tore(rad * 0.82, rad * 0.16, 5, 18), T(0, 0, rad * 0.32), c, "laiton");
  });
}
function bras(at, P, S, sx, geste) {
  const q = at.q, rw = S.W ** 0.8, { E, Wr } = geste;
  const Sh = V(sx * S.xs, S.y_s - 0.035, -0.005), Dv = Wr.clone().sub(E).normalize();
  const manteau = P.manteau === "long" || P.manteau === "court", retrousse = P.manches === "retroussees" && !manteau;
  const base = [[0.068, 0.066], [0.062, 0.06], [0.054, 0.052], [0.05, 0.048], [0.044, 0.042]].map(([a, b]) => [a * rw, b * rw]);
  const mar = P.haut === "mariniere" ? couleursMariniere(P) : null;
  const manche = (pts, rr, plis) => {
    const [p, r] = lisser(pts, rr, 5);
    if (mar) { const [p2, r2, col] = rayerChemin(p, r, 0.035, ...mar); at.ajouter(loft(p2, r2, q.anneau, 2.3, V(0, 0, 1), plis, [true, true], col), "#ffffff", "lin", true); }
    else at.ajouter(loft(p, r, q.anneau, 2.3, V(0, 0, 1), plis), P.chemise, "lin");
  };
  if (manteau) {
    const cm = P.manteauCouleur;
    const [p, r] = lisser([Sh, mi(Sh, E, 0.5), E, mi(E, Wr, 0.5), Wr.clone().addScaledVector(Dv, -0.06)], base.map(([a, b]) => [a + 0.017, b + 0.017]), 5);
    at.ajouter(loft(p, r, q.anneau, 2.3, V(0, 0, 1), froisse), cm, "tissu");
    at.poser(boule(0.082 * rw, 0.082 * rw, 0.082 * rw, ...q.boule), T(...Sh.toArray()), cm, "tissu");
    at.ajouter(loft([-0.11, -0.06, -0.014].map((k) => Wr.clone().addScaledVector(Dv, k)), [[0.068 * rw, 0.066 * rw], [0.072 * rw, 0.07 * rw], [0.075 * rw, 0.073 * rw]], q.anneau, 2.4, V(0, 0, 1), null, [false, false]), P.doublure, "tissu");
    const haut = V(0, 1, 0).addScaledVector(Dv, -Dv.y);
    if (haut.lengthSq() < 1e-4) haut.set(0, 0, 1);
    haut.normalize();
    if (q.details) for (const k of [0.035, 0.075]) bouton(at, LISERE, Wr.clone().addScaledVector(Dv, -k).addScaledVector(haut, 0.078 * rw), 0.012, viser(haut));
    at.ajouter(loft([Wr.clone().addScaledVector(Dv, -0.03), Wr.clone().addScaledVector(Dv, 0.012)], [[0.046, 0.044], [0.056, 0.054]], q.anneau, 2, V(0, 0, 1), null, [false, false]), P.haut === "mariniere" ? "#f2ede2" : P.chemise, "lin");
  } else {
    at.poser(boule(0.072 * rw, 0.072 * rw, 0.072 * rw, ...q.boule), T(...Sh.toArray()), mar ? mar[0] : P.chemise, "lin");
    if (retrousse) {
      const cut = mi(E, Wr, 0.32);
      manche([Sh, mi(Sh, E, 0.5), E, cut], [...base.slice(0, 3), [0.056 * rw, 0.054 * rw]], froisse);
      at.ajouter(loft([cut.clone().addScaledVector(Dv, -0.022), cut, cut.clone().addScaledVector(Dv, 0.022)], [[0.058 * rw, 0.056 * rw], [0.066 * rw, 0.064 * rw], [0.058 * rw, 0.056 * rw]], q.anneau, 2.2), mar ? mar[0] : P.chemise, "lin");
      const A = mi(E, Wr, 0.22), B = Wr.clone().addScaledVector(Dv, 0.01);
      at.ajouter(loft([A, mi(E, Wr, 0.6), B], [[0.047 * rw, 0.045 * rw], [0.045 * rw, 0.043 * rw], [0.038 * rw, 0.036 * rw]], q.anneau, 2.2), P.peau, "peau");
      if (P.marques.includes("tatouage")) tatouage(at, A, B, 0.046 * rw, 0.037 * rw);
    } else {
      manche([Sh, mi(Sh, E, 0.5), E, mi(E, Wr, 0.5), Wr.clone().addScaledVector(Dv, -0.03)], base, froisse);
      at.ajouter(loft([Wr.clone().addScaledVector(Dv, -0.06), Wr.clone().addScaledVector(Dv, -0.012)], [[0.05 * rw, 0.048 * rw], [0.05 * rw, 0.048 * rw]], q.anneau, 2.3), mar ? mar[0] : P.chemise, "lin");
    }
  }
  if (P.crochet && sx < 0) { crochet(at, Wr, Dv, sx); return null; }
  return main(at, P, S, Wr, Dv, sx, geste.poing, geste.Pn);
}

// les poses : où vont le coude (E) et le poignet (Wr) de chaque bras
function gestes(P, S) {
  const Tt = S.T, Sh = (sx) => V(sx * S.xs, S.y_s - 0.035, -0.005), arme = P.arme === "aucune" ? null : P.arme, dp = arme === "deuxpistolets";
  const std = (sx, type) => {
    const sh = Sh(sx);
    let E, Wr;
    if (type === "arme") { E = plus(sh, sx * 0.07, -0.27 * Tt, -0.03); Wr = plus(E, sx * 0.015, -0.07 * Tt, 0.24 * Tt * S.avant); }
    else if (type === "long") { E = plus(sh, sx * 0.07, -0.28 * Tt, -0.02); Wr = plus(E, sx * 0.02, -0.13 * Tt, 0.21 * Tt * S.avant); }
    else { E = plus(sh, sx * 0.045, -0.29 * Tt, -0.02); Wr = plus(E, sx * 0.02, -0.26 * Tt, 0.035); }
    return { E, Wr, poing: type !== "repos" };
  };
  const typeD = arme ? (LONGUES.includes(arme) ? "long" : "arme") : "repos";
  const manteau = P.manteau === "long" || P.manteau === "court";
  const zf = S.B_c + (manteau ? 0.045 : 0.012) + 0.07;
  let d, g;
  if (P.pose === "levee") { const E = plus(Sh(1), 0.2, 0.03, 0.02); d = { E, Wr: plus(E, 0.05, 0.3 * Tt, 0.02), poing: true, Pn: V(0, 0, -1), an: 1.15 }; }
  else if (P.pose === "croises") d = { E: V(S.xs + 0.11, S.y_c - 0.08, zf - 0.1), Wr: V(-0.02, S.y_c - 0.04, zf), poing: true, Pn: V(0, -0.3, -1) };
  else {
    d = std(1, typeD);
    if (["sabre", "hache", "dague"].includes(arme)) { d.an = 0.42; d.ecart = V(0.24, 0, 0.04); } // la lame vers l'extérieur, pas devant le visage
    if (typeD === "long") d.axe = V(0.3, 1, 0.05); // debout à côté de la tête (la grosse tête ne laisse pas passer devant)
  }
  if (P.pose === "hanche") g = { E: V(-(S.xs + 0.2), S.y_s - 0.2, -0.05), Wr: V(-(S.A_w + 0.1), S.y_w + 0.07, 0.01), poing: true };
  else if (P.pose === "salut") { const E = plus(Sh(-1), -0.19, 0.02, 0.04); g = { E, Wr: plus(E, -0.05, 0.3 * Tt, 0.03), poing: false, Pn: V(0, 0, 1) }; }
  else if (P.pose === "croises") g = { E: V(-(S.xs + 0.11), S.y_c - 0.12, zf - 0.06), Wr: V(0.02, S.y_c - 0.09, zf + 0.07), poing: true, Pn: V(0, -0.3, -1) };
  else g = std(-1, dp && !P.crochet ? "arme" : "repos");
  // ce que tiennent les mains, et ce qui se porte à la ceinture ou dans le dos
  d.tient = arme && P.pose !== "croises" ? (dp ? "pistolet" : arme) : null;
  g.tient = dp && !P.crochet && (P.pose === "repos" || P.pose === "levee") ? "pistolet" : null;
  const portes = [];
  if (P.pose === "croises" && arme) portes.push(...(dp ? ["pistolet", "pistolet2"] : [arme]));
  else if (dp && !g.tient) portes.push("pistolet2");
  return { d, g, portes };
}

// ---------------------------------------------------------------- la ceinture, le manteau, la cape, la bandoulière, le collier
function boiteOrientee(at, c, sorte, centre, axes, tailles, rond = false) {
  at.poser(rond ? boiteRonde(...tailles, 6, 6) : boite(...tailles), base3(...axes).setPosition(centre), c, sorte);
}
function ceinture(at, P, S) {
  const q = at.q, y = S.y_w, [, a, b, e, cx, cz] = interpAnneau(anneauxTorse(S), y);
  at.ajouter(anneaux([[y - 0.035, a + 0.012, b + 0.012, e, cx, cz], [y + 0.035, a + 0.012, b + 0.012, e, cx, cz]], q.anneau * 2), CEINTURE, "cuir");
  for (const dy of [-0.026, 0.026]) couture(at, Array.from({ length: 91 }, (_, i) => pointAnneau([y + dy, a + 0.018, b + 0.018, e, cx, cz], (TAU * i) / 90)), melange(CEINTURE, "#d8c6a6", 0.55), [cx, cz]);
  const p = pointAnneau([y, a, b, e, cx, cz], 0, 0.026);
  for (const [x, yy, w, h] of [[0, 0.03, 0.075, 0.012], [0, -0.03, 0.075, 0.012], [-0.033, 0, 0.012, 0.07], [0.033, 0, 0.012, 0.07]]) at.poser(boite(w, h, 0.012), T(p.x + x, y + yy, p.z), "#d9a441", "laiton");
  at.poser(boite(0.006, 0.05, 0.01), T(p.x, y, p.z + 0.004), "#c9cdd4", "acier");
  const ys = y + 0.065, re = [ys, a + 0.02, b + 0.02, e, cx, cz];
  at.ajouter(anneaux([[ys - 0.028, a + 0.016, b + 0.016, e, cx, cz], [ys, a + 0.024, b + 0.024, e, cx, cz], [ys + 0.028, a + 0.014, b + 0.014, e, cx, cz]], q.anneau * 2, (u) => 0.03 * Math.sin(9 * u)), ECHARPE, "soie");
  const k = pointAnneau(re, -0.6, 0.012);
  at.poser(boule(0.03, 0.027, 0.021, ...q.boule), T(...k.toArray()), ECHARPE, "soie");
  for (const [dx, lg] of [[0, 0.2], [0.02, 0.16]]) at.ajouter(loft([k, plus(k, dx - 0.01, -0.06, 0.01), plus(k, dx - 0.02, -lg, 0.005)], [[0.025, 0.006], [0.03, 0.006], [0.026, 0.005]], 12, 3, V(0, 0, 1), (u, t) => 0.15 * Math.sin(3 * u + 6 * t)), ECHARPE, "soie");
}
function manteau(at, P, S) {
  const typ = P.manteau;
  if (!["long", "court", "gilet"].includes(typ)) return null;
  const q = at.q, W = S.W, L = S.L, base = anneauxTorse(S, 0.022, 0.026);
  let an, ouvs, hem;
  if (typ === "long") {
    hem = S.knee + 0.03;
    an = [[hem, S.A_h + 0.15, S.B_h + 0.13, 2.2, 0, 0], [S.hip - 0.24 * L, S.A_h + 0.1, S.B_h + 0.09, 2.3, 0, 0], ...base];
    ouvs = [[hem, 1.35], [S.hip, 1], [S.y_w, 0.85], [S.y_c, 0.7], [S.y_n, 0.95]];
  } else if (typ === "court") {
    hem = S.hip - 0.1;
    an = [[hem, S.A_h + 0.065, S.B_h + 0.06, 2.4, 0, 0], ...base];
    ouvs = [[hem, 1.15], [S.hip, 1], [S.y_w, 0.85], [S.y_c, 0.7], [S.y_n, 0.95]];
  } else {
    hem = S.y_w - 0.06;
    const b2 = anneauxTorse(S, 0.016, 0.018);
    an = [interpAnneau(b2, hem).slice(0, 6), ...b2.filter((r) => hem < r[0] && r[0] < S.y_s), [S.y_s + 0.005, S.A_c * 0.84, S.B_c * 0.8 + 0.018, 3.2, 0, -0.01]];
    ouvs = [[hem, 1.5], [S.y_w, 1.35], [S.y_c, 1.2], [S.y_s, 1.7]];
  }
  const ouv = (y) => {
    if (y <= ouvs[0][0]) return ouvs[0][1];
    for (let k = 0; k < ouvs.length - 1; k++) { const [[y0, o0], [y1, o1]] = [ouvs[k], ouvs[k + 1]]; if (y0 <= y && y <= y1) return o0 + ((o1 - o0) * (y - y0)) / (y1 - y0); }
    return ouvs.at(-1)[1];
  };
  an = an.map((r) => [...r.slice(0, 6), ouv(r[0])]).sort((a, b) => a[0] - b[0]);
  const pf = plisTissu(typ === "long" ? 0.075 : typ === "court" ? 0.035 : 0, S.y_w, hem), cm = P.manteauCouleur, n = q.anneau * 2;
  at.ajouter(anneaux(an, n, pf, true), cm, "tissu");
  at.ajouter(anneaux(an.map((r) => [r[0], r[1] - 0.012, r[2] - 0.012, ...r.slice(3)]), n, pf, true), P.doublure, "soie");
  for (const sg of [-1, 1]) { const bord = an.map((r) => pointAnneau(r, (sg * r[6]) / 2, 0.01, pf)); at.ajouter(tube(bord, bord.map(() => 0.0075), q.tube, 4), LISERE, "laiton"); }
  const r0 = an[0], ourlet = Array.from({ length: n + 1 }, (_, i) => pointAnneau(r0, r0[6] / 2 + ((TAU - r0[6]) * i) / n, 0.01, pf));
  at.ajouter(tube(ourlet, ourlet.map(() => 0.0085), q.tube, 1), LISERE, "laiton");
  const fil = melange(P.manteauCouleur, "#e8dcc0", 0.5);
  for (const sg of [-1, 1]) couture(at, an.filter((r) => r[0] > hem + 0.04).map((r) => pointAnneau(r, sg * (r[6] / 2 + 0.07), 0.011, pf)), fil);
  const r1 = interpAnneau(an, hem + 0.045);
  couture(at, Array.from({ length: n - 3 }, (_, i) => pointAnneau(r1, r1[6] / 2 + ((TAU - r1[6]) * (i + 2)) / n, 0.011, pf)), fil);
  if (typ !== "gilet") {
    for (const sg of [-1, 1]) {
      const [ra, rb, rc, rd] = [S.y_n - 0.012, S.y_c - 0.03, S.y_c + 0.045, S.y_n - 0.004].map((y) => interpAnneau(an, y));
      const pts = [pointAnneau(ra, (sg * ra[6]) / 2, 0.012), pointAnneau(rb, (sg * rb[6]) / 2, 0.012), pointAnneau(rc, sg * (rc[6] / 2 + 0.45), 0.016), pointAnneau(rd, sg * (rd[6] / 2 + 0.32), 0.016)];
      at.ajouter(geo(pts.flatMap((p) => p.toArray()), [0, 1, 2, 0, 2, 3]), P.doublure, "soie");
    }
    at.ajouter(anneaux([[S.y_n - 0.02, 0.1 * W + 0.03, 0.09 * W + 0.03, 2.3, 0, -0.02, 2.0], [S.y_n + 0.05, 0.108 * W + 0.032, 0.1 * W + 0.032, 2.3, 0, -0.03, 2.0]], q.anneau, null, true), cm, "tissu");
  }
  const ys = typ !== "gilet" ? [S.y_c + 0.05, S.y_c - 0.03, S.y_w + 0.08] : [S.y_c - 0.02, S.y_w + 0.07, S.y_w];
  for (const y of ys) {
    const r = interpAnneau(an, y);
    for (const sg of [-1, 1]) { const p = pointAnneau(r, sg * (r[6] / 2 + 0.16), 0.008, pf); bouton(at, LISERE, p, 0.019, viser(V(p.x - r[4], 0, p.z - r[5]))); }
  }
  if (typ !== "gilet") {
    const r = interpAnneau(an, typ === "long" ? S.hip - 0.04 : S.hip - 0.05);
    for (const sg of [-1, 1]) {
      const p = pointAnneau(r, sg * 1.25, 0.012, pf), nn = V(p.x - r[4], 0, p.z - r[5]).normalize(), tg = V(0, 1, 0).cross(nn).normalize();
      boiteOrientee(at, cm, "tissu", p, [tg, V(0, 1, 0), nn], [0.15, 0.05, 0.016], true);
      bouton(at, LISERE, p.clone().addScaledVector(nn, 0.01).add(V(0, -0.008, 0)), 0.012, viser(nn));
    }
  }
  return an;
}
function cape(at, P, S) {
  const q = at.q, c = P.cape, xs = S.xs, W = S.W;
  const an = [[S.knee - 0.02, xs + 0.2, 0.27 * W, 2.2, 0, -0.05, 3.05], [S.hip, xs + 0.16, 0.23 * W, 2.3, 0, -0.04, 3.0], [S.y_c, xs + 0.12, S.B_c + 0.08, 2.6, 0, -0.025, 2.9], [S.y_s + 0.03, xs + 0.085, S.B_c + 0.055, 3.0, 0, -0.02, 2.4], [S.y_n + 0.005, 0.1 * W, 0.09 * W, 2.3, 0, -0.02, 1.4]];
  const pf = plisTissu(0.11, S.y_c, S.knee, 1.3);
  at.ajouter(anneaux(an, q.anneau * 2, pf, true), c, "feutre");
  at.ajouter(anneaux(an.map((r) => [r[0], r[1] - 0.01, r[2] - 0.01, ...r.slice(3)]), q.anneau * 2, pf, true), sombre(c, 0.55), "soie");
  const r = an.at(-1), pa = pointAnneau(r, -0.7, 0.012), pb = pointAnneau(r, 0.7, 0.012);
  for (const p of [pa, pb]) at.poser(cylindre(0.018, 0.018, 0.006, 16), TR(p, viser(V(p.x, 0, p.z + 0.02)).multiply(new THREE.Quaternion().setFromAxisAngle(V(1, 0, 0), Math.PI / 2))), "#d9a441", "laiton");
  const m = mi(pa, pb, 0.5).add(V(0, -0.03, 0.01));
  at.ajouter(tube([pa, m, pb], [0.003, 0.003, 0.003], 4, 4), "#d9a441", "laiton");
}
function bandouliere(at, P, S, an) {
  const W = S.W, dec = an && P.manteau !== "gilet" ? 0.034 : 0.016, ref = an || anneauxTorse(S);
  const sur = (x, y, sg) => { const [, a, b, e, cx, cz] = interpAnneau(ref, y), qq = Math.min(0.999, Math.abs(x - cx) / (a + dec)); return V(x, y, cz + sg * (b + dec) * (1 - qq ** e) ** (1 / e)); };
  const y0 = S.y_s - 0.005, y1 = S.hip + 0.03;
  for (const sg of [1, -1]) {
    const pts = Array.from({ length: 11 }, (_, k) => { const t = k / 10; return sur(-0.13 * W + 0.31 * W * t, y0 + (y1 - y0) * t, sg); });
    at.ajouter(loft(pts, pts.map(() => [0.028, 0.004]), 12, 4, V(0, 0, sg)), CEINTURE, "cuir");
    if (sg > 0) {
      const p = pts[3], tg = pts[4].clone().sub(pts[2]).normalize(), nn = V(0, 0, 1), sd = tg.clone().cross(nn).normalize();
      for (const [[ox, oy], [wx, wy]] of [[[0.022, 0], [0.008, 0.06]], [[-0.022, 0], [0.008, 0.06]], [[0, 0.03], [0.05, 0.008]], [[0, -0.03], [0.05, 0.008]]]) {
        boiteOrientee(at, "#d9a441", "laiton", p.clone().addScaledVector(tg, oy).addScaledVector(sd, ox).addScaledVector(nn, 0.006), [sd, tg, nn], [wx, wy, 0.007]);
      }
    }
  }
  const top = [sur(-0.13 * W, y0, 1), V(-0.135 * W, S.y_s + 0.04, -0.005), sur(-0.13 * W, y0, -1)];
  at.ajouter(loft(top, top.map(() => [0.028, 0.004]), 12, 4, V(0, 1, 0)), CEINTURE, "cuir");
}
function collier(at, P, S) {
  const tors = anneauxTorse(S), pts = [];
  for (let k = 0; k < 48; k++) { const u = (TAU * k) / 48, y = S.y_n - 0.004 - 0.075 * Math.max(0, Math.cos(u)) ** 3; pts.push(pointAnneau(interpAnneau(tors, y), u, 0.007)); }
  const boucle = [...pts, pts[0]];
  at.ajouter(tube(boucle, boucle.map(() => 0.0026), 4, 1), "#2a1d14", "cuir");
  const bas = pts[0];
  at.poser(cylindre(0, 0.011, 0.042, 12), TR(plus(bas, 0, -0.024, 0.006), [Math.PI, 0, 0]), "#efe6cf", "ongle");
  at.poser(tore(0.009, 0.003, 6, 16), TR(plus(bas, 0, -0.004, 0.006), [Math.PI / 2, 0, 0]), "#d9a441", "laiton");
}

// ---------------------------------------------------------------- le corps entier (écrasé par la figurine)
function corps(at, P, S, G) {
  const q = at.q, W = S.W, torse = anneauxTorse(S);
  const bassin = [[S.hip - 0.1, S.A_h * 0.8, S.B_h * 0.82, 2.4, 0, 0], ...torse.filter((r) => r[0] <= S.y_w + 1e-6)];
  bassin[bassin.length - 1] = [S.y_w + 0.012, ...bassin.at(-1).slice(1)];
  at.ajouter(anneaux(bassin, q.anneau + 8, null, false, false, true), P.pantalonCouleur, "tissu");
  jambes(at, P, S);
  const chemiseAn = [[S.y_w - 0.012, ...interpAnneau(torse, S.y_w).slice(1)], ...torse.filter((r) => r[0] > S.y_w), [S.y_n + 0.012, 0.062 * W, 0.058 * W, 2, 0, -0.02]];
  const pl = plisTissu(0.04, S.y_w + 0.16, S.y_w);
  if (P.haut === "mariniere") {
    const [c1, c2] = couleursMariniere(P).map(C), bande = 0.035;
    at.ajouter(anneaux(rayerAnneaux(chemiseAn, bande), q.anneau + 16, pl, false, true, false, (u, y) => (Math.floor(y / bande) % 2 ? c2 : c1)), "#ffffff", "lin", true);
  } else at.ajouter(anneaux(chemiseAn, q.anneau + 16, pl, false, true), P.chemise, "lin");
  const wn = W ** 0.6;
  at.ajouter(anneaux([[S.y_n - 0.03, 0.07 * wn, 0.066 * wn, 2.1, 0, -0.02], [S.y_n + 0.06, 0.066 * wn, 0.062 * wn, 2.1, 0, -0.02], [S.y_n + 0.14, 0.064 * wn, 0.06 * wn, 2.0, 0, -0.02]], q.anneau), P.peau, "peau");
  if (P.haut === "chemise") {
    const r0 = interpAnneau(chemiseAn, S.y_n - 0.008), r1 = interpAnneau(chemiseAn, S.y_n - 0.1);
    const zf0 = r0[5] + r0[2] + 0.003, zf1 = r1[5] + r1[2] + 0.003;
    at.ajouter(geo([-0.045, S.y_n - 0.008, zf0, 0.045, S.y_n - 0.008, zf0, 0, S.y_n - 0.11, zf1], [0, 2, 1]), P.peau, "peau");
    for (let k = 0; k < 3; k++) {
      const y = S.y_n - 0.032 - k * 0.024, rk = interpAnneau(chemiseAn, y), z = rk[5] + rk[2] + 0.007, l = 0.065 - k * 0.013;
      for (const sx of [-1, 1]) at.poser(cylindre(0.004, 0.004, l, 6), TR([0, y, z], [0, 0, Math.PI / 2 + sx * 0.5]), "#6b4529", "cuir");
    }
  }
  ceinture(at, P, S);
  const prises = { d: bras(at, P, S, 1, G.d), g: bras(at, P, S, -1, G.g) };
  const an = manteau(at, P, S);
  if (P.cape) cape(at, P, S);
  if (P.bandouliere) bandouliere(at, P, S, an);
  if (P.bijoux.includes("collier")) collier(at, P, S);
  return prises;
}

// ================================================================ les armes (debout sur y ; on les tient par « la prise »)
const PRISES = { sabre: [[0, -0.02, 0], 0.9], pistolet: [[0, -0.07, -0.085], 0.78], harpon: [[0, 0.15, 0], 0.72], longuevue: [[0, 0, 0.07], 0.72], hache: [[0, 0, 0], 0.8], mousquet: [[0, -0.06, 0], 0.9], trident: [[0, 0.15, 0], 0.75], dague: [[0, -0.025, 0], 1] };
const ARME_K = 0.78;
const courbe2 = (p0, c, p1, n = 16) => Array.from({ length: n + 1 }, (_, i) => { const t = i / n; return [(1 - t) ** 2 * p0[0] + 2 * (1 - t) * t * c[0] + t * t * p1[0], (1 - t) ** 2 * p0[1] + 2 * (1 - t) * t * c[1] + t * t * p1[1]]; });
function construireArme(at, nom) {
  const q = at.q, acier = "#e6ebf2", laiton = "#d9a441", bois = "#8a5a36", nc = q.details ? 20 : 12, nt = q.details ? 28 : 16;
  const cyl = (c, s, p, rt, rb, h, r = null, e = null) => at.poser(cylindre(rt, rb, h, nc), TR(p, r, e), c, s);
  const ann = (c, s, p, R, e, r = null, arc = TAU, ech = null) => at.poser(tore(R, e, 6, nt, arc), TR(p, r, ech), c, s);
  const bt = (c, s, p, t, r = null) => at.poser(boite(...t), TR(p, r), c, s);
  const sph = (c, s, p, rad, ech = [1, 1, 1]) => at.poser(boule(rad * ech[0], rad * ech[1], rad * ech[2], ...q.boule), T(...p), c, s);
  const ext = (c, s, pts, ep, p = [0, 0, 0], r = null) => at.poser(extrusion(pts, ep), TR(p, r), c, s);
  if (nom === "sabre") {
    const dos = courbe2([-0.035, 0], [0.02, 0.5], [0.17, 0.95]), tranchant = courbe2([0.17, 0.95], [0.1, 0.55], [0.035, 0]).slice(1);
    ext(acier, "acier", [...dos, ...tranchant].map(([x, y]) => [x, y + 0.1]), 0.016);
    if (q.details) { const gorge = courbe2([-0.012, 0.06], [0.03, 0.45], [0.13, 0.78]); for (const z of [0.0085, -0.0085]) at.ajouter(tube(gorge.map(([x, y]) => V(x, y + 0.1, z)), gorge.map(() => 0.0035), 4, 1), "#9aa3b0", "acier"); }
    for (let k = 0; k < 3; k++) ann(laiton, "laiton", [0.02 * k, 0.03, 0.01], 0.085 - k * 0.012, 0.012, [0, Math.PI / 2 + k * 0.25, Math.PI], Math.PI);
    bt(laiton, "laiton", [0, 0.085, 0], [0.16, 0.025, 0.04]);
    for (let k = 0; k < 7; k++) ann("#3a2418", "cuir", [0, 0.06 - k * 0.025, 0], 0.03, 0.012, [Math.PI / 2, 0, 0.2]);
    sph(laiton, "laiton", [0, -0.12, 0], 0.042);
  } else if (nom === "pistolet") {
    cyl("#3e424b", "fer", [0, 0.06, 0.25], 0.03, 0.036, 0.44, [Math.PI / 2, 0, 0]);
    ann(laiton, "laiton", [0, 0.06, 0.47], 0.034, 0.012);
    at.poser(boiteRonde(0.085, 0.1, 0.24, 6, 6), T(0, 0.04, 0.05), bois, "bois");
    cyl(bois, "bois", [0, -0.07, -0.08], 0.05, 0.045, 0.22, [0.55, 0, 0], [1, 1, 0.85]);
    sph(laiton, "laiton", [0, -0.16, -0.14], 0.045, [1, 0.8, 1]);
    for (const z of [0.18, 0.34]) ann(laiton, "laiton", [0, 0.06, z], 0.04, 0.011);
    bt("#5a5f6a", "fer", [0.05, 0.1, -0.02], [0.02, 0.06, 0.08]);
    bt("#5a5f6a", "fer", [0.05, 0.14, 0.01], [0.015, 0.04, 0.03], [0.5, 0, 0]);
    ann(laiton, "laiton", [0, -0.02, 0.06], 0.035, 0.006, [0, Math.PI / 2, 0], Math.PI);
  } else if (nom === "harpon" || nom === "trident") {
    const tr = nom === "trident";
    cyl(bois, "bois", [0, 0.35, 0], tr ? 0.02 : 0.03, tr ? 0.02 : 0.03, 1.75);
    if (tr) {
      bt("#5a5f6a", "fer", [0, 1.24, 0], [0.22, 0.034, 0.034]);
      for (const x of [-0.095, 0, 0.095]) {
        const h = x === 0 ? 0.28 : 0.21;
        cyl(acier, "acier", [x, 1.25 + h / 2, 0], 0.012, 0.014, h);
        cyl(acier, "acier", [x, 1.25 + h + 0.035, 0], 0, 0.024, 0.075);
        cyl(acier, "acier", [x + 0.016, 1.25 + h - 0.012, 0], 0, 0.012, 0.05, [0, 0, -2.6]);
      }
    } else {
      cyl(acier, "acier", [0, 1.34, 0], 0, 0.065, 0.26);
      cyl("#5a5f6a", "fer", [0, 1.18, 0], 0.035, 0.035, 0.1);
      for (const sx of [-1, 1]) cyl(acier, "acier", [sx * 0.055, 1.18, 0], 0, 0.03, 0.16, [0, 0, -sx * 2.6]);
    }
    for (let k = 0; k < 10; k++) ann("#c8b48a", "lin", [0, 0.05 + k * 0.022, 0], tr ? 0.023 : 0.033, tr ? 0.008 : 0.01, [Math.PI / 2, 0, 0.15]);
  } else if (nom === "longuevue") {
    let z = -0.05;
    for (const [r, l, s, c] of [[0.06, 0.24, "cuir", "#4a2e1e"], [0.05, 0.2, "laiton", laiton], [0.042, 0.18, "laiton", laiton]]) {
      cyl(c, s, [0, 0, z + l / 2], r, r, l, [Math.PI / 2, 0, 0]);
      ann(laiton, "laiton", [0, 0, z + l], r + 0.004, 0.012);
      z += l - 0.02;
    }
    cyl("#9fd3ff", "verre", [0, 0, z + 0.012], 0.038, 0.038, 0.01, [Math.PI / 2, 0, 0]);
  } else if (nom === "hache") {
    cyl(bois, "bois", [0, 0.25, 0], 0.03, 0.035, 0.8);
    for (let k = 0; k < 5; k++) ann("#3a2418", "cuir", [0, -0.05 + k * 0.025, 0], 0.036, 0.011, [Math.PI / 2, 0, 0.2]);
    const pts = [...courbe2([0, -0.12], [0.34, -0.2], [0.32, 0], 14), ...courbe2([0.32, 0], [0.34, 0.2], [0, 0.12], 14).slice(1)];
    ext(acier, "acier", pts.map(([x, y]) => [x + 0.02, y + 0.55]), 0.03);
  } else if (nom === "mousquet") {
    cyl("#3e424b", "fer", [0, 0.55, 0.012], 0.017, 0.021, 1.0);
    ann("#3e424b", "fer", [0, 1.05, 0.012], 0.02, 0.006, [Math.PI / 2, 0, 0]);
    at.poser(boiteRonde(0.034, 0.78, 0.03, 8, 6), T(0, 0.42, -0.012), bois, "bois");
    ext(bois, "bois", [[-0.03, -0.02], [0.03, -0.02], [0.045, -0.2], [0.085, -0.46], [0.08, -0.53], [-0.045, -0.53], [-0.04, -0.3]], 0.046, [0, 0, -0.008], [0, Math.PI / 2, 0]);
    for (const y of [0.3, 0.6, 0.88]) ann(laiton, "laiton", [0, y, 0], 0.03, 0.006, [Math.PI / 2, 0, 0], TAU, [1, 0.8, 1]);
    bt("#5a5f6a", "fer", [0.026, 0.03, 0], [0.008, 0.11, 0.035]);
    bt("#5a5f6a", "fer", [0.03, 0.09, 0.01], [0.01, 0.035, 0.012], [0.5, 0, 0]);
    ann(laiton, "laiton", [0, -0.02, -0.035], 0.03, 0.005, [0, Math.PI / 2, 0], Math.PI);
    sph(laiton, "laiton", [0, -0.535, -0.008], 0.03, [1.6, 0.35, 1.2]);
  } else if (nom === "dague") {
    ext(acier, "acier", [[-0.018, 0.04], [0.018, 0.04], [0.012, 0.25], [0, 0.33], [-0.012, 0.25]], 0.008);
    bt(laiton, "laiton", [0, 0.035, 0], [0.1, 0.014, 0.02]);
    for (const x of [-0.05, 0.05]) sph(laiton, "laiton", [x, 0.035, 0], 0.012);
    cyl("#3a2418", "cuir", [0, -0.025, 0], 0.016, 0.018, 0.1);
    sph(laiton, "laiton", [0, -0.085, 0], 0.02);
  }
}
// pose l'arme : son repère (X, Y, Z) dans la figurine, l'endroit où va son point « local »
function poserArme(at, nom, [X, Y, Z], ou, local = null) {
  const [pl, ech] = PRISES[nom], l = local || pl, k = ech * ARME_K;
  at.avec(base3(X, Y, Z).setPosition(ou).multiply(new THREE.Matrix4().makeScale(k, k, k)).multiply(T(-l[0], -l[1], -l[2])), () => construireArme(at, nom));
}
// dans la main : le même calcul que le script Blender (tenir)
function tenir(at, nom, prise, an = null, ecart = null, axe = null) {
  const D = prise.D.clone().normalize(), Th = prise.Th.clone().addScaledVector(D, -prise.Th.dot(D)).normalize();
  let X, Y, Z;
  if (axe) { Y = axe.clone().normalize(); Z = D.clone().addScaledVector(Y, -D.dot(Y)).normalize(); X = Y.clone().cross(Z); }
  else if (nom === "pistolet") { Y = Th; Z = D; X = Y.clone().cross(Z); }
  else if (nom === "longuevue") { Z = D.clone().addScaledVector(Th, 0.5).normalize(); Y = Th.clone().addScaledVector(Z, -Th.dot(Z)).normalize(); X = Y.clone().cross(Z); }
  else {
    const a = an ?? (["sabre", "hache", "dague"].includes(nom) ? 0.35 : 0.12);
    Y = Th.clone().multiplyScalar(Math.cos(a)).addScaledVector(D, Math.sin(a));
    X = D.clone().multiplyScalar(Math.cos(a)).addScaledVector(Th, -Math.sin(a));
    Z = X.clone().cross(Y);
  }
  if (ecart) { Y.normalize().add(ecart).normalize(); Z.addScaledVector(Y, -Z.dot(Y)).normalize(); X = Y.clone().cross(Z); }
  poserArme(at, nom, [X.normalize(), Y.normalize(), Z.normalize()], prise.prise);
}
const versFigurine = (v) => V(v.x * ECRASE[0], v.y * ECRASE[1], v.z * ECRASE[2]);
// ce que les mains ne tiennent pas : à la ceinture (pistolets, sabre, hache, dague, longue-vue) ou dans le dos (les longues)
function porter(at, P, S, nom) {
  const manteau = P.manteau === "long" || P.manteau === "court";
  const taille = interpAnneau(anneauxTorse(S), S.y_w);
  const surTaille = (u, decal, dy = 0) => { const p = pointAnneau(taille, u, decal); p.y += dy; return versFigurine(p); };
  const normale = (u) => V(Math.sin(u), 0, Math.cos(u));
  const repere = (Y, versZ) => { Y = Y.clone().normalize(); const Z = versZ.clone().addScaledVector(Y, -versZ.dot(Y)).normalize(); return [Y.clone().cross(Z), Y, Z]; };
  const parAxeZ = (Z, versX) => { Z = Z.clone().normalize(); const X = versX.clone().addScaledVector(Z, -versX.dot(Z)).normalize(); return [X, Z.clone().cross(X), Z]; };
  if (nom === "pistolet" || nom === "pistolet2") {
    const u = nom === "pistolet" ? 0.36 : -0.36;
    return poserArme(at, "pistolet", parAxeZ(V(u * 0.3, -1, 0.18), normale(u)), surTaille(u, 0.05, 0.01), [0, 0.04, 0.05]);
  }
  if (nom === "sabre") return poserArme(at, "sabre", repere(V(-0.35, -1, -0.35), normale(-1.3)), surTaille(-1.3, manteau ? 0.08 : 0.05, 0.02), [0, 0.03, 0]);
  if (nom === "hache") return poserArme(at, "hache", repere(V(-0.12, 1, 0.12), normale(-1.3)), surTaille(-1.3, manteau ? 0.08 : 0.05, 0), [0, 0.3, 0]);
  if (nom === "dague") return poserArme(at, "dague", repere(V(-0.15, -1, 0.06), normale(-0.4)), surTaille(-0.4, 0.045, 0.01), [0, 0.035, 0]);
  if (nom === "longuevue") return poserArme(at, "longuevue", parAxeZ(V(0.05, -1, 0.1), normale(1.3)), surTaille(1.3, manteau ? 0.08 : 0.05, 0), [0, 0, 0.05]);
  if (LONGUES.includes(nom)) {
    const dos = versFigurine(V(0, S.y_c - 0.02, -(S.B_c + (manteau ? 0.05 : 0.015) + (P.cape ? 0.05 : 0) + 0.04)));
    return poserArme(at, nom, repere(V(1, 0.5, -0.05), V(0, 0, -1)), dos, [0, { harpon: 0.45, trident: 0.5, mousquet: 0.25 }[nom], 0]);
  }
}

// ================================================================ la figurine
export const HAUTEUR = 1.9;
export function creerFigurine(choix = {}, { qualite = "haute", creature = null, ombrePlusTard = false, lueur = 0 } = {}) {
  const P = { ...DEFAUT, ...(choix || {}) };
  P.bijoux = Array.isArray(P.bijoux) ? P.bijoux : [];
  P.marques = Array.isArray(P.marques) ? P.marques : [];
  P.doublure = sombre(P.manteauCouleur, 0.5);
  const at = new Atelier(QUALITES[qualite] || QUALITES.haute);
  at.lueur = lueur;
  const Sq = squelette(P), G = gestes(P, Sq);
  let prises = { d: null, g: null };
  at.avec(new THREE.Matrix4().makeScale(...ECRASE), () => { prises = corps(at, P, Sq, G); });
  const versFig = (pr) => ({ prise: versFigurine(pr.prise), D: versFigurine(pr.D).normalize(), Th: versFigurine(pr.Th).normalize() });
  if (G.d.tient && prises.d) tenir(at, G.d.tient, versFig(prises.d), G.d.an, G.d.ecart, G.d.axe);
  if (G.g.tient && prises.g) tenir(at, G.g.tient, versFig(prises.g), G.g.an);
  for (const nom of G.portes) porter(at, P, Sq, nom);
  const H = formeTete(P);
  at.avec(TR([0, Sq.y_n * ECRASE[1] + 0.07 + 0.16 * TETE_K * 0.9, 0], [0.03, 0, 0], TETE_K), () => {
    tete(at, P, H);
    coiffure(at, P, H);
    barbe(at, P, H);
    chapeau(at, P, H);
  });
  const g = at.finir(ombrePlusTard);
  g.name = "figurine";
  const liberer = g.userData.liberer;
  let animerCompagnon = null; // (seulement s'il y a un compagnon : sinon rien ne bouge, rien à redessiner)
  const aLiberer = [];
  if (P.compagnon && creature) {
    try {
      const c = creature(P.compagnon), k = 0.36 / (c.rayon || 1.8), pivot = new THREE.Group();
      c.racine.scale.setScalar(k);
      pivot.add(c.racine);
      const y0 = c.vole ? 1.2 : -(c.bas ?? -1) * k;
      pivot.position.set(-0.7, y0, 0.12);
      pivot.rotation.y = 0.4;
      g.add(pivot);
      aLiberer.push(c.racine);
      animerCompagnon = (t) => { c.animer?.(t); if (c.vole) pivot.position.y = y0 + 0.05 * Math.sin(t * 2.1); };
    } catch (e) { /* pas de compagnon si la créature ne se fabrique pas */ }
  }
  g.userData.liberer = () => {
    liberer();
    for (const r of aLiberer) r.traverse((o) => { o.geometry?.dispose(); (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => { m?.map?.dispose(); m?.dispose?.(); }); });
  };
  g.userData.animer = animerCompagnon;
  g.userData.haut = new THREE.Box3().setFromObject(g).max.y;
  return g;
}

// ================================================================ le socle de l'éditeur (le même que dans Blender)
// des planches de pont clouées, cerclées de laiton, avec une corde tout autour ; le dessus est à y = 0
export function creerSocle() {
  const at = new Atelier(QUALITES.haute), R = 0.95, n = 7, jeu = 0.012, larg = (2 * R) / n;
  at.poser(cylindre(0.97, 1.0, 0.13, 96), T(0, -0.125, 0), "#4a3020", "bois");
  for (let i = 0; i < n; i++) {
    const xa = -R + i * larg + jeu / 2, xb = -R + (i + 1) * larg - jeu / 2;
    const xs = Array.from({ length: 11 }, (_, k) => xa + ((xb - xa) * k) / 10);
    const haut = xs.map((x) => [x, Math.sqrt(Math.max(0, R * R - x * x))]);
    // (x, z) : la planche vue de dessus, épaissie vers le bas
    const teinte = ["#7e5030", "#704529", "#875a36", "#744a2b"][i % 4], base = C(teinte), fonce = C(sombre(teinte, 0.6));
    prisme(at, [...haut, ...haut.slice().reverse().map(([x, z]) => [x, -z])], -0.06, 0, teinte, "bois");
    // le fil du bois : de fines lignes ondulées dans la longueur de la planche
    const hz = (x) => Math.sqrt(Math.max(0, R * R - x * x));
    at.ajouter(grille(40, 80, (u, v) => { const x = xa + (xb - xa) * u; return V(x, 0.0008, -hz(x) + 2 * hz(x) * v); }, false, (u, v, q) => {
      const w = Math.sin((q.x + 0.011 * Math.sin(q.z * 23 + i * 1.7) + 0.004 * Math.sin(q.z * 61 + i)) * 190 + i * 2.1);
      return base.clone().lerp(fonce, 0.7 * lisse((w - 0.45) / 0.5) + 0.14 * Math.sin(q.z * 3 + i));
    }), "#ffffff", "bois", true);
    const xc = (xa + xb) / 2, zb = Math.sqrt(Math.max(0, R * R - xc * xc)) - 0.075;
    for (const z of [zb, -zb]) for (const dx of [-0.045, 0.045]) at.poser(boule(0.012, 0.006, 0.012, 10, 5, { tl: Math.PI / 2 }), T(xc + dx, 0, z), "#3c3a3a", "fer");
  }
  at.poser(tore(0.975, 0.022, 10, 120), TR([0, -0.06, 0], [Math.PI / 2, 0, 0]), "#d9a441", "laiton");
  for (let k = 0; k < 3; k++) {
    const pts = [];
    for (let i = 0; i <= 720; i++) { const u = (TAU * i) / 720, v = u * 46 + (k * TAU) / 3; pts.push(V(Math.cos(u) * (1.012 + 0.017 * Math.cos(v)), -0.13 + 0.017 * Math.sin(v), Math.sin(u) * (1.012 + 0.017 * Math.cos(v)))); }
    at.ajouter(loft(pts, pts.map(() => 0.016), 6, 2, V(0, 1, 0), null, [false, false]), "#c9b487", "lin");
  }
  return at.finir();
}
