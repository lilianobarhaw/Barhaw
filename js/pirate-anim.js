// LE SQUELETTE ET LES MOUVEMENTS des pirates (les pièces : js/pirate-3d.js). Chaque os se souvient de sa place au repos ; une pose
// dit vers où vont les bras, où sont plantés les pieds, comment la main tient l'arme ; les mouvements passent d'une pose à
// l'autre. Par-dessus : la respiration, le regard, le poids du corps, et les pans du manteau, la cape, la barbe et les cheveux qui
// suivent avec un temps de retard. Repère : y vers le haut, le pirate regarde +z, sa main droite est du côté des x négatifs.
import * as THREE from "./three-r170.module.min.js";
import { Marche } from "./pirate-pas.js";

const RAD = Math.PI / 180, PI = Math.PI, TAU = PI * 2;
const lisse = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));
const vers = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
const plus = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], moins = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], croix = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const long = (a) => Math.hypot(a[0], a[1], a[2]), unite = (a) => { const l = long(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
// les rotations (quaternions x, y, z, w)
const ID = [0, 0, 0, 1];
const axe = (x, y, z, deg) => { const l = Math.hypot(x, y, z) || 1, s = Math.sin((deg * RAD) / 2) / l; return [x * s, y * s, z * s, Math.cos((deg * RAD) / 2)]; };
const mulQ = (a, b) => [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] + a[1] * b[3] + a[2] * b[0] - a[0] * b[2], a[3] * b[2] + a[2] * b[3] + a[0] * b[1] - a[1] * b[0], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]];
const invQ = (a) => [-a[0], -a[1], -a[2], a[3]];
const tourneQ = (q, v) => { const [x, y, z, w] = q, a = 2 * (y * v[2] - z * v[1]), b = 2 * (z * v[0] - x * v[2]), c = 2 * (x * v[1] - y * v[0]); return [v[0] + w * a + y * c - z * b, v[1] + w * b + z * a - x * c, v[2] + w * c + x * b - y * a]; };
const normQ = (q) => { const l = Math.hypot(...q) || 1; return q.map((v) => v / l); };
function entre(a, b) { // la plus petite rotation qui mène de a vers b (unitaires)
  const d = dot(a, b); if (d < -0.99999) { const p = unite(croix(a, Math.abs(a[0]) < 0.8 ? [1, 0, 0] : [0, 1, 0])); return [p[0], p[1], p[2], 0]; }
  const c = croix(a, b); return normQ([c[0], c[1], c[2], 1 + d]);
}
function deRepere(X, Y, Z) { // la rotation dont les colonnes sont X, Y, Z
  const m = new THREE.Matrix4().set(X[0], Y[0], Z[0], 0, X[1], Y[1], Z[1], 0, X[2], Y[2], Z[2], 0, 0, 0, 0, 1), q = new THREE.Quaternion().setFromRotationMatrix(m); return [q.x, q.y, q.z, q.w];
}
const repere = (Y, Z) => { const y = unite(Y), z = unite(plus(Z, y, -dot(Z, y))), x = croix(y, z); return [x, y, z]; };
function deuxOs(S, W, l1, l2, coude) { // deux os de longueurs données, de S jusqu'à W : la direction de chacun
  let d = moins(W, S), L = long(d); const maxi = (l1 + l2) * 0.998, mini = Math.abs(l1 - l2) * 1.02 + 0.01; const u = unite(d); if (L > maxi) L = maxi; if (L < mini) L = mini;
  const a = (l1 * l1 - l2 * l2 + L * L) / (2 * L), h = Math.sqrt(Math.max(0, l1 * l1 - a * a)), k = unite(plus(coude, u, -dot(coude, u))), E = plus(plus(S, u, a), k, h);
  return [unite(moins(E, S)), unite(moins(plus(S, u, L), E))];
}

const DOIGTS = ["index", "middle", "ring", "pinky"], BOUTS = { upperarm: "lowerarm", lowerarm: "hand", hand: "middle_01", thigh: "calf", calf: "foot", foot: "ball" };

// ================================================================ le squelette
export class Squelette {
  constructor(B, J, { semelle = 0.04 } = {}) {
    const noms = [...B.os, "arme_r", "arme_l"], ix = Object.fromEntries(noms.map((n, i) => [n, i])), parents = [...B.parents, ix.hand_r, ix.hand_l], n = noms.length; J = J.map((j) => j.slice());
    this.semelle = semelle; this.mains = {}; { const h = (n) => [B.anciens[B.ix[n]][1], J[B.ix[n]][1]], [a0, a1] = h("thigh_l"), [b0, b1] = h("foot_l"); this.pas = (a1 - b1) / (a0 - b0); } // (combien ses jambes sont plus longues que celles du corps trapu)
    for (const c of ["r", "l"]) { // la main au repos : l'axe du poing (vers le pouce), l'avant (vers les doigts), la paume, et l'endroit que le poing serre
      const j = (o) => J[ix[`${o}_${c}`]], P0 = DOIGTS.reduce((s, d) => plus(s, j(`${d}_01`), 0.25), [0, 0, 0]), a = unite(moins(j("index_01"), j("pinky_01"))), av = unite(moins(P0, j("hand")));
      let pn = unite(croix(a, av)); if (pn[0] * (c === "r" ? 1 : -1) < 0) pn = pn.map((v) => -v);
      const y = unite(plus(a, av, 0.3)), R = repere(y, av), cen = plus(plus(P0, av, -0.017), pn, 0.029); this.mains[c] = { a, av, pn, cen, R, q: deRepere(...R) }; J.push(cen);
    }
    Object.assign(this, { noms, ix, parents, J, n });
    // du bassin vers les bouts
    this.ordre = []; const vu = new Set(), passer = (i) => { if (vu.has(i)) return; if (parents[i] >= 0) passer(parents[i]); vu.add(i); this.ordre.push(i); }; for (let i = 0; i < n; i++) passer(i);
    this.D = new Float32Array(n * 3); for (let i = 0; i < n; i++) if (parents[i] >= 0) for (let c = 0; c < 3; c++) this.D[3 * i + c] = J[i][c] - J[parents[i]][c];
    this.q = new Float32Array(n * 4); for (let i = 0; i < n; i++) this.q[4 * i + 3] = 1; // les rotations, chacune par rapport à l'os d'avant
    this.racine = [0, 0, 0]; this.glisse = { r: [0, 0, 0], l: [0, 0, 0] }; this.porte = { r: 0, l: 0 }; this.etui = { r: null, l: null }; this.sol = 1; this.saut = 0; this.pieds = null;
    this.Q = new Float32Array(n * 4); this.T = new Float32Array(n * 3); this.mat = new Float32Array(32 * 16 * 4); this.texture = null; this.rep = B.rep; this.bouche = 0; this.regard = [0, 0]; this.preparer(); this.sale = true; this.baisse = 0; this.frais = false; this.marche = new Marche(this); // (les pas : js/pirate-pas.js)
    // les points d'appui sous les pieds (talon, plante, pointe), pour que personne ne flotte ni ne s'enfonce
    this.appuis = ["l", "r"].flatMap((c) => { const f = J[ix[`foot_${c}`]], b = J[ix[`ball_${c}`]], y = -semelle; return [[ix[`foot_${c}`], [f[0], y, f[2] - 0.045]], [ix[`foot_${c}`], [b[0], y, b[2] - 0.016]], [ix[`ball_${c}`], [b[0] * 1.02, y, b[2] + 0.068]]]; }).map(([i, p]) => [i, moins(p, J[i])]);
  }
  // Les os en plus. Une demi-articulation tourne de la moitié de l'angle : le coude, le genou, l'épaule et la hanche gardent leur
  // volume au lieu de se pincer. Les torsions se partagent le long du bras : la peau ne s'enroule plus autour du poignet.
  preparer() {
    const { ix, J } = this, l = []; const long_ = (a, b) => unite(moins(J[ix[b]], J[ix[a]]));
    for (const c of ["l", "r"]) { const q = (n) => ix[`${n}_${c}`]; if (q("coude") === undefined) continue; l.push(["demi", q("coude"), q("lowerarm"), 0.5], ["demi", q("genou"), q("calf"), 0.5], ["demi", q("epaule"), q("upperarm"), 0.52], ["demi", q("hanche"), q("thigh"), 0.5], ["tors", q("bras"), q("upperarm"), -0.72, long_(`upperarm_${c}`, `lowerarm_${c}`)], ["tors", q("avbras"), q("hand"), 0.72, long_(`lowerarm_${c}`, `hand_${c}`)]); }
    this.deduits = l;
  }
  deduire() {
    const { q, ix } = this;
    for (const [sorte, i, j, k, u] of this.deduits) {
      const a = 4 * i, b = 4 * j, x = q[b], y = q[b + 1], z = q[b + 2], w = q[b + 3];
      if (sorte === "demi") { const s = w < 0 ? -k : k, X = x * s, Y = y * s, Z = z * s, W = 1 - k + w * s, n = 1 / (Math.sqrt(X * X + Y * Y + Z * Z + W * W) || 1); q[a] = X * n; q[a + 1] = Y * n; q[a + 2] = Z * n; q[a + 3] = W * n; continue; }
      let t = 2 * Math.atan2(x * u[0] + y * u[1] + z * u[2], w); if (t > PI) t -= TAU; else if (t < -PI) t += TAU; t *= k * 0.5; const s = Math.sin(t); q[a] = u[0] * s; q[a + 1] = u[1] * s; q[a + 2] = u[2] * s; q[a + 3] = Math.cos(t);
    }
    const m = ix.machoire; if (m !== undefined) { const t = Math.max(0, Math.min(1, this.bouche)) * 0.16; q[4 * m] = Math.sin(t); q[4 * m + 1] = q[4 * m + 2] = 0; q[4 * m + 3] = Math.cos(t); }
    for (const c of ["l", "r"]) { const i = ix[`oeil_${c}`]; if (i === undefined) continue; const r = axe(0, 1, 0, this.regard[0] + (c === "l" ? -1.4 : 1.4)), p = axe(1, 0, 0, -this.regard[1]), e = mulQ(r, p); for (let k = 0; k < 4; k++) q[4 * i + k] = e[k]; }
  }
  // les places et rotations de tous les os, puis les matrices que lit la carte graphique
  calculer() {
    const { ordre, parents, D, q, Q, T, mat, J, ix } = this; if (this.frais) { this.frais = false; this.baisse = 0; this.marche.poser(); } this.deduire();
    for (const i of ordre) {
      const p = parents[i], k = 4 * i, m = 3 * i;
      if (p < 0) { for (let c = 0; c < 4; c++) Q[k + c] = q[k + c]; for (let c = 0; c < 3; c++) T[m + c] = J[i][c] + this.racine[c]; T[m + 1] += this.baisse; continue; }
      const g = 4 * p, ax = Q[g], ay = Q[g + 1], az = Q[g + 2], aw = Q[g + 3], bx = q[k], by = q[k + 1], bz = q[k + 2], bw = q[k + 3];
      Q[k] = aw * bx + ax * bw + ay * bz - az * by; Q[k + 1] = aw * by + ay * bw + az * bx - ax * bz; Q[k + 2] = aw * bz + az * bw + ax * by - ay * bx; Q[k + 3] = aw * bw - ax * bx - ay * by - az * bz;
      let x = D[m], y = D[m + 1], z = D[m + 2]; const s = i === ix.arme_r ? this.glisse.r : i === ix.arme_l ? this.glisse.l : null; if (s) { x += s[0]; y += s[1]; z += s[2]; }
      const a = 2 * (ay * z - az * y), b = 2 * (az * x - ax * z), c = 2 * (ax * y - ay * x), h = 3 * p; T[m] = T[h] + x + aw * a + ay * c - az * b; T[m + 1] = T[h + 1] + y + aw * b + az * a - ax * c; T[m + 2] = T[h + 2] + z + aw * c + ax * b - ay * a;
    }
    for (const c of ["r", "l"]) { // l'arme rangée (à la ceinture, dans le dos), ou entre l'étui et la main
      const e = this.etui[c], w = this.porte[c]; if (!e || w <= 0) continue;
      const i = ix[`arme_${c}`], P = Array.from(Q.subarray(4 * e.os, 4 * e.os + 4)), q1 = mulQ(P, e.q), t1 = plus(Array.from(T.subarray(3 * e.os, 3 * e.os + 3)), tourneQ(P, moins(e.p, J[e.os]))); let s = 0; for (let k = 0; k < 4; k++) s += q1[k] * Q[4 * i + k]; const sg = s < 0 ? -1 : 1, r = normQ([0, 1, 2, 3].map((k) => Q[4 * i + k] * (1 - w) + q1[k] * w * sg)); for (let k = 0; k < 4; k++) Q[4 * i + k] = r[k]; for (let k = 0; k < 3; k++) T[3 * i + k] += (t1[k] - T[3 * i + k]) * w;
    }
    let bas = 1e9; if (this.sol > 0) for (const [i, d] of this.appuis) { const k = 4 * i, x = Q[k], y = Q[k + 1], z = Q[k + 2], w = Q[k + 3], a = 2 * (y * d[2] - z * d[1]), b = 2 * (z * d[0] - x * d[2]), c = 2 * (x * d[1] - y * d[0]), h = T[3 * i + 1] + d[1] + w * b + z * a - x * c; if (h < bas) bas = h; }
    const dy = (this.sol > 0 ? (-bas + (this.pieds ? Math.min(this.pieds.l, this.pieds.r) * (this.pieds.k ?? 1) : 0)) * this.sol : 0) + this.saut; this.leve = dy;
    for (let i = 0; i < this.n; i++) {
      const k = 4 * i, x = Q[k], y = Q[k + 1], z = Q[k + 2], w = Q[k + 3], o = 16 * i, xx = 2 * x * x, yy = 2 * y * y, zz = 2 * z * z, xy = 2 * x * y, xz = 2 * x * z, yz = 2 * y * z, wx = 2 * w * x, wy = 2 * w * y, wz = 2 * w * z, j = J[i];
      const a = 1 - yy - zz, b = xy + wz, c = xz - wy, d = xy - wz, e = 1 - xx - zz, f = yz + wx, g = xz + wy, h = yz - wx, l = 1 - xx - yy;
      mat[o] = a; mat[o + 1] = b; mat[o + 2] = c; mat[o + 3] = 0; mat[o + 4] = d; mat[o + 5] = e; mat[o + 6] = f; mat[o + 7] = 0; mat[o + 8] = g; mat[o + 9] = h; mat[o + 10] = l; mat[o + 11] = 0;
      mat[o + 12] = T[3 * i] - (a * j[0] + d * j[1] + g * j[2]); mat[o + 13] = T[3 * i + 1] + dy - (b * j[0] + e * j[1] + h * j[2]); mat[o + 14] = T[3 * i + 2] - (c * j[0] + f * j[1] + l * j[2]); mat[o + 15] = 1;
    }
    this.sale = true;
  }
  // la place d'un point accroché à un os (dans le repère du pirate)
  point(os, p = null) { const i = this.ix[os], q = Array.from(this.Q.subarray(4 * i, 4 * i + 4)), t = Array.from(this.T.subarray(3 * i, 3 * i + 3)); t[1] += this.leve || 0; return p ? plus(t, tourneQ(q, moins(p, this.J[i]))) : t; }
  // ce que three.js attend d'un squelette
  pourThree() {
    const s = this;
    return { bones: [], boneInverses: [], boneMatrices: s.mat, get boneTexture() { return s.texture; }, set boneTexture(v) { s.texture = v; }, frame: -1, init() {}, pose() {}, calculateInverses() {},
      computeBoneTexture() { const t = new THREE.DataTexture(s.mat, 32, 16, THREE.RGBAFormat, THREE.FloatType); t.needsUpdate = true; s.texture = t; return this; },
      update() { if (s.sale && s.texture) { s.texture.needsUpdate = true; s.sale = false; } }, dispose() { s.texture?.dispose(); s.texture = null; } };
  }
  liberer() { this.texture?.dispose(); this.texture = null; }
}

// ================================================================ une pose
class Fabrique {
  constructor(sq) { this.sq = sq; this.L = { clavicle_l: axe(0, 0, 1, 9), clavicle_r: axe(0, 0, 1, -9) }; this.G = {}; this.V = {}; this.M = {}; this.W = {}; this.I = {}; this.racine = [0, 0, 0]; this.gl = { r: 0, l: 0 }; this.porte = { r: 0, l: 0 }; this.apres = []; }
  tourne(os, x, y, z, deg) { this.L[os] = mulQ(axe(x, y, z, deg), this.L[os] || ID); return this; }             // tourner un os
  vise(os, x, y, z, torsion = 0) { this.V[os] = [unite([x, y, z]), torsion]; return this; }                       // le pointer quelque part
  bassin(x, y, z) { const k = this.sq.pas; this.racine = [x, y * k, z * k]; return this; }
  bassinVrai(x, y, z) { this.racine = [x, y, z]; return this; }
  bras(c, poignet, coude) { return this.brasVrai(c, this.sq.rep.vers(poignet), coude); }
  brasVrai(c, poignet, coude) { this.I[`upperarm_${c}`] = [poignet, coude, `lowerarm_${c}`, `hand_${c}`]; return this; } // le poignet à un endroit précis
  pied(c, x, z, { angle = 0, y = 0, pointe = 0, genou = null } = {}) { // un pied planté là ; angle : ouvert vers l'extérieur ; pointe : le talon se lève
    x *= 0.92; z *= this.sq.pas; const s = c === "l" ? 1 : -1, J = this.sq.J, ix = this.sq.ix, r = mulQ(axe(0, 1, 0, s * angle), axe(1, 0, 0, pointe)), f = J[ix[`foot_${c}`]], b = J[ix[`ball_${c}`]], pivot = [f[0], 0, f[2]], app = [b[0] - pivot[0], -this.sq.semelle, b[2] - pivot[2]];
    let ch = [x, f[1] + y, z]; if (pointe > 0) { const o = tourneQ(axe(0, 1, 0, s * angle), app), dcal = [0, f[1], 0], rel = moins(dcal, app); ch = plus([x, y, z], plus(o, tourneQ(r, rel))); }
    this.I[`thigh_${c}`] = [ch, genou || [s * 0.25 + s * angle * 0.012, 0.1, 1], `calf_${c}`, `foot_${c}`]; this.G[`foot_${c}`] = r; if (pointe > 0) this.G[`ball_${c}`] = mulQ(axe(0, 1, 0, s * angle), axe(1, 0, 0, pointe * 0.15)); return this;
  }
  main(c, avant, haut) { this.M[c] = [avant, haut]; return this; }                                                 // la main : où vont les doigts, où est le pouce
  arme(c, lame, devant, glisse = 0) { this.W[c] = [lame, devant]; this.gl[c] = glisse; return this; }              // l'arme : où pointe-t-elle ; glisse : l'endroit où on la tient
  range(c, k = 1) { this.porte[c] = k; return this; }
  poing(c, k = 1, pouce = k) { // la main se ferme : chaque phalange tourne autour de l'axe des jointures
    const J = (n) => this.sq.J[this.sq.ix[`${n}_${c}`]], a = unite(moins(J("index_01"), J("pinky_01"))), dv = unite(moins(J("middle_02"), J("middle_01"))); let dedans = unite(moins(J("thumb_03"), J("index_01"))); dedans = plus(plus(dedans, dv, -dot(dedans, dv)), a, -dot(dedans, a)); const s = dot(croix(a, dv), dedans) > 0 ? 1 : -1;
    for (const d of DOIGTS) [70, 88, 56].forEach((deg, i) => this.tourne(`${d}_0${i + 1}_${c}`, ...a, s * deg * k));
    const f = unite(croix(moins(J("thumb_02"), J("thumb_01")), dv)); this.tourne(`thumb_01_${c}`, ...a, s * 24 * pouce).tourne(`thumb_02_${c}`, ...f, 28 * pouce).tourne(`thumb_03_${c}`, ...f, 38 * pouce); return this;
  }
  auSol() { const { Q, T } = this.calculer(); let bas = 9; for (const [i, d] of this.sq.appuis) bas = Math.min(bas, T[i][1] + tourneQ(Q[i], d)[1]); this.racine[1] -= bas; return this; }
  // l'autre main vient tenir l'arme, à « d » le long d'elle
  aussi(c, d, coude, avant, haut) { this.apres.push([c, d, coude, avant, haut]); return this; }
  finir() {
    if (this.apres.length) { const l = this.apres; this.apres = []; const r = this.calculer(), o = this.sq.ix[l[0][0] === "l" ? "arme_r" : "arme_l"]; for (const [c, d, coude, avant, haut] of l) { const lame = unite(this.W[c === "l" ? "r" : "l"][0]), m = this.sq.mains[c], h = this.sq.J[this.sq.ix[`hand_${c}`]]; this.main(c, avant, haut); const qm = this.quaternionMain(c); this.brasVrai(c, moins(plus(r.T[o], lame, d), tourneQ(qm, moins(m.cen, h))), coude); } }
    const { Q } = this.calculer(), s = this.sq, q = new Float32Array(s.n * 4), g = { r: [0, 0, 0], l: [0, 0, 0] };
    for (let i = 0; i < s.n; i++) { const p = s.parents[i], r = p < 0 ? Q[i] : mulQ(invQ(Q[p]), Q[i]), k = r[3] < 0 ? -1 : 1; for (let c = 0; c < 4; c++) q[4 * i + c] = r[c] * k; }
    for (const c of ["r", "l"]) if (this.W[c] && this.gl[c]) g[c] = tourneQ(invQ(Q[s.ix[`hand_${c}`]]), unite(this.W[c][0])).map((v) => -v * this.gl[c]);
    return { q, racine: this.racine.slice(), glisse: g, porte: { ...this.porte } };
  }
  quaternionMain(c) { const m = this.sq.mains[c], [avant, haut] = this.M[c], X = repere(m.a, m.av), Y = repere(haut, avant); return normQ(mulQ(deRepere(...Y), invQ(deRepere(...X)))); }
  calculer() {
    const s = this.sq, Q = [], T = [], J = s.J;
    for (const i of s.ordre) {
      const n = s.noms[i], p = s.parents[i], Qp = p < 0 ? ID : Q[p], t = p < 0 ? plus(J[i], this.racine) : plus(T[p], tourneQ(Qp, moins(J[i], J[p]))), c = n.slice(-1); let q;
      if (this.I[n]) { const [cible, coude, b, e] = this.I[n], jb = J[s.ix[b]], [d1, d2] = deuxOs(t, cible, long(moins(jb, J[i])), long(moins(J[s.ix[e]], jb)), coude); this.V[n] = [d1, 0]; this.V[b] = [d2, 0]; }
      if (this.G[n]) q = this.G[n];
      else if (n.startsWith("hand_") && this.M[c]) q = this.quaternionMain(c);
      else if (n.startsWith("arme_") && this.W[c]) q = normQ(mulQ(deRepere(...repere(...this.W[c])), invQ(s.mains[c].qa || s.mains[c].q)));
      else if (this.V[n]) { const [d, tor] = this.V[n], a = tourneQ(Qp, unite(moins(J[s.ix[`${BOUTS[n.slice(0, -2)]}_${c}`]], J[i]))); q = mulQ(entre(a, d), Qp); if (tor) q = mulQ(axe(...d, tor), q); }
      else q = mulQ(Qp, this.L[n] || ID);
      if (n.startsWith("lowerarm_") && this.M[c]) { // la moitié de la torsion du poignet se fait dans l'avant-bras
        const u = unite(moins(J[s.ix[`hand_${c}`]], J[i])), r = mulQ(invQ(q), this.quaternionMain(c)), k = dot(r, u), tw = normQ([u[0] * k, u[1] * k, u[2] * k, r[3]]); let a = 2 * Math.atan2(dot(tw, u), tw[3]); if (a > PI) a -= TAU; if (a < -PI) a += TAU; q = mulQ(q, axe(...u, (a / RAD) * 0.2)); // (le reste se partage le long de l'avant-bras : Squelette.deduire)
      }
      Q[i] = q; T[i] = t;
    }
    return { Q, T };
  }
}

// ================================================================ les armes dans les mains
const FAMILLE = { sabre: "lame", hache: "lame", dague: "lame", harpon: "hampe", trident: "hampe", pistolet: "feu", deuxpistolets: "feu", mousquet: "long", longuevue: "vue", aucune: "poing" };
const BAS = { harpon: 0.86, trident: 0.86, mousquet: 0.388 }; // ce qui dépasse sous la main
export function armesDe(sq, P) {
  const l = [], pose = (nom, c) => { const m = sq.mains[c], R = nom === "longuevue" ? [m.R[0], m.R[2].map((v) => -v), m.R[1]] : m.R, M = new THREE.Matrix4().set(R[0][0], R[1][0], R[2][0], m.cen[0], R[0][1], R[1][1], R[2][1], m.cen[1], R[0][2], R[1][2], R[2][2], m.cen[2], 0, 0, 0, 1); const h = { sabre: 0.036, dague: 0.03, hache: 0 }[nom] || 0; if (h) M.multiply(new THREE.Matrix4().makeTranslation(0, h, 0)); m.qa = deRepere(...R); l.push({ nom, os: sq.ix[`arme_${c}`], matrice: M, normales: new THREE.Matrix3().setFromMatrix4(M) }); };
  if (P.arme === "deuxpistolets") { pose("pistolet", "r"); if (!P.crochet) pose("pistolet", "l"); } else if (P.arme !== "aucune") pose(P.arme, "r");
  const h = sq.J[sq.ix.hand_l], av = unite(moins(h, sq.J[sq.ix.lowerarm_l])), R = repere(av, sq.mains.l.pn), M = new THREE.Matrix4().set(R[0][0], R[1][0], R[2][0], h[0], R[0][1], R[1][1], R[2][1], h[1], R[0][2], R[1][2], R[2][2], h[2], 0, 0, 0, 1);
  return { armes: l, crochet: { os: sq.ix.hand_l, matrice: M, normales: new THREE.Matrix3().setFromMatrix4(M) } };
}

// ================================================================ les mouvements
// mesures : { taille, ceinture, ventre, torse } : la demi-largeur à la ceinture, sa hauteur, et jusqu'où avancent le ventre et la poitrine
export function creerMouvements(sq, P, mesures = {}) {
  const Rp = sq.rep, M0 = { taille: 0.18, ceinture: 1.05, ventre: 0.15, torse: 0.15, oeil: [-0.036, 1.76, 0.14], ...mesures }, taille = M0.taille / Rp.large, ceinture = Rp.Yi(M0.ceinture), ventre = M0.ventre / Rp.large, torse = M0.torse / Rp.large, oeil = Rp.depuis(M0.oeil), // (les gestes sont écrits pour le corps trapu : ses mesures y retournent, puis chaque place revient par les repères)
    fam = FAMILLE[P.arme] || "poing", J = sq.J, ix = sq.ix, crochet = Boolean(P.crochet), deux = P.arme === "deuxpistolets" && !crochet, arme = P.arme, n = sq.n;
  const cache = {}, fait = (nom, f) => (cache[nom] ||= (() => { const p = new Fabrique(sq); f(p); return p.finir(); })());
  // l'arme rangée : à la ceinture (à gauche, la poignée devant), ou en travers du dos
  { const dos = -(P.cape ? 0.235 : ["long", "court"].includes(P.manteau) ? 0.2 : 0.17), range = (c, os, p, lame, devant) => { sq.etui[c] = { os: ix[os], p: Rp.vers(p), q: normQ(mulQ(deRepere(...repere(lame, devant)), invQ(sq.mains[c].qa || sq.mains[c].q))) }; };
    if (arme === "sabre") range("r", "pelvis", [taille + 0.045, ceinture - 0.02, 0.07], [0.22, -0.62, -0.75], [0.1, -0.7, 0.6]);
    else if (arme === "dague") range("r", "pelvis", [-taille * 0.62, ceinture + 0.075, ventre - 0.005], [0.35, -0.93, 0.02], [1, 0.3, 0.1]);
    else if (arme === "hache") range("r", "pelvis", [-(taille + 0.035), ceinture - 0.2, 0.03], [0.03, 0.97, 0.12], [-0.25, -0.1, 1]);
    else if (arme === "longuevue") range("r", "pelvis", [-(taille + 0.05), ceinture - 0.02, 0.05], [-0.1, -0.96, -0.2], [0, 0.2, 1]);
    else if (fam === "hampe") range("r", "spine_03", [0.02, 1.16, dos - 0.02], [0.42, 0.9, 0.02], [0, 0, -1]);
    else if (fam === "long") range("r", "spine_03", [0.06, 1.04, dos - 0.035], [-0.48, 0.87, 0.02], [0, 0, -1]);
    else if (fam === "feu") { range("r", "pelvis", [taille * 0.5, ceinture + 0.055, ventre + 0.02], [-0.42, 0.9, 0.12], [0.38, -0.92, 0.0]); range("l", "pelvis", [-taille * 0.5, ceinture + 0.055, ventre + 0.02], [0.42, 0.9, 0.12], [-0.38, -0.92, 0.0]); } }
  // ---------- les morceaux de poses
  const jambes = (p) => p.bassin(-0.018, -0.014, 0).tourne("pelvis", 0, 0, 1, -1.8).tourne("spine_01", 0, 0, 1, 2.6).pied("r", -0.165, -0.015, { angle: 10 }).pied("l", 0.215, 0.075, { angle: 20 }), buste = (p, k = 1) => p.tourne("spine_02", 0, 1, 0, -4 * k).tourne("spine_03", 0, 1, 0, -4 * k).tourne("head", 0, 1, 0, 7 * k).tourne("head", 0, 0, 1, -2);
  const brasLache = (p, c) => { const s = c === "l" ? 1 : -1, w = Math.max(0, taille - 0.2); return p.vise(`upperarm_${c}`, s * (0.36 + w * 1.2), -0.93, -0.06).vise(`lowerarm_${c}`, s * (0.16 + w * 0.6), -0.93, 0.32).main(c, [s * 0.04, -0.97, 0.22], [-s * 0.18, 0.2, 1]).poing(c, 0.34, 0.25); };
  const garde = (p, c = "r") => { // l'arme en main, prêt
    const s = c === "l" ? 1 : -1;
    if (fam === "lame") return p.vise(`upperarm_${c}`, s * 0.46, -0.87, 0.14).vise(`lowerarm_${c}`, s * 0.24, -0.36, 0.9).main(c, [s * 0.2, -0.18, 0.96], [s * 0.46, 0.86, 0.2]).poing(c);
    if (fam === "hampe") { const y = 1.09; return p.bras(c, [s * (0.44 + Math.max(0, taille - 0.2)), y, 0.2], [s, -0.4, -0.5]).main(c, [-s * 0.12, 0.02, 1], [0, 1, 0]).arme(c, [s * 0.03, 1, 0.015], [0, 0, 1], Rp.Y(y) - 0.03 - BAS[arme]).poing(c); }
    if (fam === "long") { const y = 0.99; return p.bras(c, [s * (0.44 + Math.max(0, taille - 0.2)), y, 0.17], [s, -0.2, -0.6]).main(c, [-s * 0.05, -0.32, 0.95], [0, 0.95, 0.32]).arme(c, [s * 0.05, 1, -0.02], [-s * 0.3, 0, -1], Rp.Y(y) - 0.07 - BAS[arme]).poing(c); }
    if (fam === "feu") return p.vise(`upperarm_${c}`, s * 0.42, -0.9, 0.06).vise(`lowerarm_${c}`, s * 0.16, -0.72, 0.68).main(c, [s * 0.05, -0.55, 0.83], [-s * 0.05, 0.83, 0.55]).arme(c, [0, 0.83, 0.5], [s * 0.04, -0.5, 0.86]).poing(c);
    if (fam === "vue") return p.vise(`upperarm_${c}`, s * 0.40, -0.9, 0.1).vise(`lowerarm_${c}`, -s * 0.10, -0.1, 1).main(c, [-s * 0.45, 0.1, 0.9], [-s * 0.1, 1, 0]).arme(c, [0, -0.35, 0.94], [-s * 0.55, 0.8, 0.3]).poing(c, 0.86);
    return brasLache(p, c);
  };
  // au repos : la lame basse, pointée devant ses pieds (elle ne passe pas devant son visage)
  const bas = (p) => (fam === "lame" ? p.vise("upperarm_r", -0.42 - Math.max(0, taille - 0.2), -0.9, -0.03).vise("lowerarm_r", -0.26, -0.84, 0.48).main("r", [-0.16, -0.86, 0.48], [-0.2, 0.44, 0.87]).arme("r", [-0.34, -0.34, 0.88], [-0.05, -0.93, -0.36]).poing("r") : garde(p));
  const gauche = (p) => (deux ? garde(p, "l") : brasLache(p, "l"));
  // ---------- les cinq poses de l'éditeur
  const POSES = {
    repos: (p) => gauche(bas(buste(jambes(p)))),
    hanche: (p) => garde(buste(jambes(p))).bras("l", [taille + 0.05, ceinture + 0.03, 0.0], [1, 0.05, -0.5]).main("l", [-0.5, -0.62, 0.6], [0.35, 0.45, 0.8]).poing("l", 0.9, 0.7),
    levee: (p) => {
      jambes(p).tourne("spine_02", 0, 1, 0, -5).tourne("spine_03", 0, 1, 0, -4).tourne("spine_03", 1, 0, 0, -5).tourne("head", 0, 1, 0, 6).tourne("head", 1, 0, 0, -5);
      if (fam === "vue") p.bras("r", [oeil[0] - 0.045, oeil[1] - 0.085, oeil[2] + 0.17], [-0.9, -0.6, 0.1]).main("r", [0.35, 0.9, -0.1], [0.05, 0.05, -1]).arme("r", [0, 1, -0.05], [0.0, 0.05, 1]).poing("r", 0.86);
      else if (fam === "feu") for (const c of deux ? ["r", "l"] : ["r"]) { const s = c === "l" ? 1 : -1; p.vise(`upperarm_${c}`, s * 0.72, 0.42, 0.3).vise(`lowerarm_${c}`, -s * 0.02, 0.97, 0.18).main(c, [-s * 0.05, 1, 0.05], [-s * 0.45, 0, -0.9]).arme(c, [-s * 0.3, 0.05, -0.95], [-s * 0.05, 1, 0]).poing(c); }
      else p.vise("upperarm_r", -0.7, 0.58, 0.32).vise("lowerarm_r", -0.12, 0.9, 0.42).main("r", fam === "poing" ? [0.02, 1, 0.1] : [-0.08, 0.62, 0.78], fam === "poing" ? [0.5, 0, -0.85] : [0.06, 0.78, -0.62]).arme("r", [0.02, 0.97, -0.24], [0, 0.24, 0.97]).poing("r");
      return deux ? p : p.vise("upperarm_l", 0.45, -0.86, -0.2).vise("lowerarm_l", 0.18, -0.72, 0.66).main("l", [0.02, -0.6, 0.8], [-0.2, 0.75, 0.6]).poing("l", 0.85);
    },
    croises: (p) => { const z = torse, y = 1.2; return jambes(p).tourne("spine_03", 1, 0, 0, -3).tourne("head", 1, 0, 0, -2).tourne("head", 0, 1, 0, 3).range("r").range("l")
      .bras("r", [0.155, y - 0.015, z + 0.075], [-0.8, -0.6, 0.35]).main("r", [0.86, 0.22, -0.46], [-0.15, 0.95, 0.2]).poing("r", 0.5, 0.15).bras("l", [-0.155, y - 0.055, z + 0.03], [0.8, -0.6, 0.35]).main("l", [-0.86, 0.12, -0.5], [0.1, 0.95, 0.2]).poing("l", 0.55, 0.3); },
    salut: (p) => bas(buste(jambes(p), 0.5)).tourne("spine_03", 0, 0, 1, -3).vise("upperarm_l", 0.86, -0.12, 0.42).vise("lowerarm_l", 0.22, 0.96, 0.16).main("l", [0.1, 1, 0.02], [-1, 0.05, 0.15]).poing("l", crochet ? 0 : 0.04, 0),
  };
  const nomBase = POSES[P.pose] ? P.pose : "repos", base = fait(nomBase, POSES[nomBase]);
  // debout, jambes droites : le départ de la marche ; et les bras pliés de la course
  const debout = fait("debout", (p) => { p.vise("thigh_l", 0.045, -1, 0).vise("calf_l", 0.0, -1, 0).vise("thigh_r", -0.045, -1, 0).vise("calf_r", 0.0, -1, 0); for (const c of ["l", "r"]) { p.G[`foot_${c}`] = axe(0, 1, 0, c === "l" ? 6 : -6); } if (nomBase === "croises") { p.range("r").range("l"); brasLache(p, "r"); brasLache(p, "l"); return p; } const enMain = fam === "hampe" || fam === "long"; if (enMain) p.vise("upperarm_r", -0.42, -0.9, 0.05).vise("lowerarm_r", -0.12, -0.5, 0.86).main("r", [-0.05, -0.2, 0.98], [0.02, 0.9, 0.35]).arme("r", [0.06, 0.42, 0.9], [0, 0.9, -0.42], fam === "long" ? 0.16 : 0.1).poing("r"); else garde(p); return gauche(p); });
  const course = fait("course", (p) => { p.vise("thigh_l", 0.03, -1, 0).vise("calf_l", 0.0, -1, 0).vise("thigh_r", -0.03, -1, 0).vise("calf_r", 0.0, -1, 0); for (const c of ["l", "r"]) p.G[`foot_${c}`] = axe(0, 1, 0, c === "l" ? 4 : -4); for (const [c, s] of [["l", 1], ["r", -1]]) p.vise(`upperarm_${c}`, s * 0.36, -0.92, -0.14).vise(`lowerarm_${c}`, -s * 0.02, 0.08, 1).main(c, [-s * 0.1, 0.12, 1], [-s * 0.15, 1, -0.1]).poing(c, 0.95, 0.8); if (nomBase === "croises") p.range("r").range("l"); else if (fam === "hampe" || fam === "long") p.arme("r", [0.1, 0.35, 0.93], [0, 0.93, -0.35], 0.1); return p; });
  // ---------- les gestes : des poses clés, et quand on y arrive ; « haut » : seulement le haut du corps quand il marche
  const ranger = (p) => (nomBase === "croises" ? p.range("r").range("l") : p);
  const recul = (p, k) => p.tourne("spine_01", 1, 0, 0, -9 * k).tourne("spine_02", 1, 0, 0, -10 * k).tourne("spine_03", 1, 0, 0, -8 * k).tourne("head", 1, 0, 0, 10 * k);
  const fente = (p, k) => p.bassin(0.0, -0.055 - 0.05 * k, 0.16 * k - 0.06).pied("l", 0.16, 0.30 * k + 0.1, { angle: 6 }).pied("r", -0.2, -0.24, { angle: 26, pointe: 16 * k });
  const GESTES = {
    lame: () => [[0.17, fait("L1", (p) => fente(p, 0).tourne("pelvis", 0, 1, 0, -14).tourne("spine_02", 0, 1, 0, -16).tourne("spine_03", 0, 1, 0, -16).tourne("spine_02", 1, 0, 0, -5).tourne("head", 0, 1, 0, 34).vise("upperarm_r", -0.72, 0.52, -0.24).vise("lowerarm_r", 0.12, 0.9, -0.38).main("r", [0.1, 0.75, -0.62], [-0.15, -0.55, -0.8]).arme("r", [-0.2, 0.42, -0.88], [0, 0.88, 0.42]).poing("r").vise("upperarm_l", 0.55, -0.35, 0.75).vise("lowerarm_l", -0.15, 0.1, 1).main("l", [-0.2, 0.2, 1], [-0.4, 1, 0]).poing("l", 0.5))], [0.27, fait("L2", (p) => fente(p, 1).tourne("pelvis", 0, 1, 0, 16).tourne("spine_01", 1, 0, 0, 8).tourne("spine_02", 0, 1, 0, 14).tourne("spine_03", 0, 1, 0, 16).tourne("spine_03", 1, 0, 0, 7).tourne("head", 0, 1, 0, -34).tourne("head", 1, 0, 0, -8).vise("upperarm_r", 0.12, -0.42, 0.9).vise("lowerarm_r", 0.52, -0.42, 0.74).main("r", [0.6, -0.3, 0.74], [0.35, 0.55, -0.2]).arme("r", [0.86, -0.08, 0.5], [0.1, -0.95, 0.1]).poing("r").vise("upperarm_l", 0.72, -0.5, -0.5).vise("lowerarm_l", 0.35, -0.6, 0.4).main("l", [0.2, -0.7, 0.6], [-0.2, 0.7, 0.7]).poing("l", 0.6))], [0.42, "tenir"], [0.78, "base"]],
    hampe: () => [[0.2, fait("H1", (p) => fente(p, 0).tourne("pelvis", 0, 1, 0, -22).tourne("spine_02", 0, 1, 0, -14).tourne("spine_03", 0, 1, 0, -14).tourne("head", 0, 1, 0, 42).vise("upperarm_r", -0.55, -0.42, -0.72).vise("lowerarm_r", -0.12, -0.18, 0.97).main("r", [-0.05, -0.1, 1], [0.1, 1, 0.1]).arme("r", [0.1, 0.06, 1], [0, 1, 0], 0.02).poing("r").aussi("l", 0.42, [0.9, -0.6, 0], [-0.85, 0.1, 0.5], [0.2, 0.5, 0.85]).poing("l"))], [0.31, fait("H2", (p) => fente(p, 1.15).tourne("pelvis", 0, 1, 0, 14).tourne("spine_01", 1, 0, 0, 9).tourne("spine_02", 0, 1, 0, 12).tourne("spine_03", 0, 1, 0, 14).tourne("head", 0, 1, 0, -30).tourne("head", 1, 0, 0, -8).vise("upperarm_r", -0.12, -0.42, 0.9).vise("lowerarm_r", 0.12, 0.02, 1).main("r", [0.05, 0.02, 1], [0.05, 1, 0]).arme("r", [0.04, 0.0, 1], [0, 1, 0], -0.1).poing("r").vise("upperarm_l", 0.7, -0.35, 0.45).vise("lowerarm_l", 0.2, 0.1, 1).main("l", [0, 0.3, 1], [-0.6, 0.8, 0]).poing("l", 0.4))], [0.46, "tenir"], [0.82, "base"]],
    feu: () => { const vise = (p, k) => { p.bassin(0, -0.03, -0.02 - 0.03 * k).pied("l", 0.17, 0.2, { angle: 8 }).pied("r", -0.19, -0.2, { angle: 28 }).tourne("spine_02", 0, 1, 0, deux ? 0 : 9).tourne("spine_03", 0, 1, 0, deux ? 0 : 10).tourne("spine_02", 1, 0, 0, -7 * k).tourne("head", 0, 1, 0, deux ? 0 : -17); for (const c of deux ? ["r", "l"] : ["r"]) { const s = c === "l" ? 1 : -1, h = 0.62 * k; p.vise(`upperarm_${c}`, s * 0.16, -0.12 + 0.2 * k, 0.97).vise(`lowerarm_${c}`, -s * 0.08, 0.1 + h * 0.8, 1).main(c, [-s * 0.03, 0.04 + h, 1], [-s * 0.05, 1, -h]).arme(c, [0, 1, -0.05 - h], [0, 0.03 + h, 1]).poing(c); } if (!deux) p.vise("upperarm_l", 0.5, -0.8, -0.2).vise("lowerarm_l", 0.2, -0.75, 0.6).main("l", [0.05, -0.6, 0.8], [-0.2, 0.75, 0.6]).poing("l", 0.7); return p; }; return [[0.2, fait("F1", (p) => vise(p, 0))], [0.3, "tenir"], [0.35, fait("F2", (p) => vise(p, 1))], [0.52, fait("F1", null)], [0.86, "base"]]; },
    long: () => { const vise = (p, k) => p.bassin(0, -0.035, -0.02 - 0.05 * k).tourne("pelvis", 0, 1, 0, -24).pied("l", 0.14, 0.22, { angle: 4 }).pied("r", -0.2, -0.2, { angle: 46 }).tourne("spine_02", 0, 1, 0, -8).tourne("spine_02", 1, 0, 0, 5 - 9 * k).tourne("head", 0, 1, 0, 28).tourne("head", 0, 0, 1, 7).bras("r", [-0.2, 1.31 + 0.02 * k, 0.24 - 0.06 * k], [-0.9, -0.45, 0]).main("r", [0.15, 0.35, 0.92], [0.25, 0.9, -0.3]).arme("r", [0.06, 0.03 + 0.1 * k, 1], [0, 1, 0], 0).poing("r").aussi("l", 0.34, [0.5, -1, 0.1], [-0.55, 0.75, 0.35], [0.1, -0.35, 0.93]).poing("l", 0.8); return [[0.24, fait("M1", (p) => vise(p, 0))], [0.38, "tenir"], [0.43, fait("M2", (p) => vise(p, 1))], [0.62, fait("M1", null)], [1.0, "base"]]; },
    poing: () => [[0.15, fait("P1", (p) => fente(p, 0).tourne("pelvis", 0, 1, 0, -18).tourne("spine_02", 0, 1, 0, -14).tourne("spine_03", 0, 1, 0, -14).tourne("head", 0, 1, 0, 38).vise("upperarm_r", -0.5, -0.5, -0.72).vise("lowerarm_r", -0.05, 0.25, 0.97).main("r", [0, 0.1, 1], [0.2, 1, 0]).poing("r").vise("upperarm_l", 0.35, -0.6, 0.7).vise("lowerarm_l", -0.35, 0.75, 0.55).main("l", [-0.3, 0.8, 0.5], [-0.6, 0.1, -0.8]).poing("l"))], [0.24, fait("P2", (p) => fente(p, 1).tourne("pelvis", 0, 1, 0, 18).tourne("spine_01", 1, 0, 0, 7).tourne("spine_02", 0, 1, 0, 15).tourne("spine_03", 0, 1, 0, 16).tourne("head", 0, 1, 0, -36).vise("upperarm_r", 0.05, -0.05, 1).vise("lowerarm_r", 0.1, 0.02, 1).main("r", [0.06, 0, 1], [0.9, 0.35, 0]).poing("r").vise("upperarm_l", 0.6, -0.7, -0.35).vise("lowerarm_l", 0.05, 0.3, 0.95).main("l", [0, 0.2, 1], [-0.3, 1, 0]).poing("l"))], [0.36, "tenir"], [0.68, "base"]],
    touche: () => [[0.11, fait("T1", (p) => { recul(p, 1).bassin(0, -0.05, -0.09).pied("l", 0.19, 0.14, { angle: 14 }).pied("r", -0.2, -0.2, { angle: 22 }).tourne("spine_02", 0, 1, 0, 9); for (const [c, s] of [["l", 1], ["r", -1]]) p.vise(`upperarm_${c}`, s * 0.72, -0.5, 0.1).vise(`lowerarm_${c}`, s * 0.35, 0.15, 0.92).main(c, [s * 0.4, 0.5, 0.75], [-s * 0.3, 0.8, -0.5]).poing(c, c === "r" && fam !== "poing" ? 1 : 0.35); return ranger(p); })], [0.19, "tenir"], [0.52, "base"]],
    tombe: () => GESTES.touche() && [[0.12, fait("T1", null)], [0.42, fait("K1", (p) => { p.tourne("pelvis", 1, 0, 0, -48).bassin(0, -0.40, -0.26).tourne("spine_02", 1, 0, 0, 10).tourne("head", 1, 0, 0, 16).vise("thigh_l", 0.3, -0.5, 0.8).vise("calf_l", 0.1, -0.85, 0.2).vise("thigh_r", -0.25, -0.7, 0.62).vise("calf_r", -0.1, -0.95, -0.1); for (const [c, s] of [["l", 1], ["r", -1]]) p.vise(`upperarm_${c}`, s * 0.8, 0.25, 0.4).vise(`lowerarm_${c}`, s * 0.4, 0.6, 0.6).poing(c, 0.3); return ranger(p).auSol(); })], [0.62, fait("K2", (p) => { p.tourne("pelvis", 1, 0, 0, -90).tourne("pelvis", 0, 1, 0, 6).bassinVrai(0, 0.152 + Math.max(0, torse - 0.2) * 0.45 - J[ix.pelvis][1], -0.42 * sq.pas).tourne("spine_02", 1, 0, 0, 3).tourne("neck_01", 1, 0, 0, 8).tourne("head", 0, 1, 0, 24).vise("thigh_l", 0.34, 0.42, 0.84).vise("calf_l", 0.1, -0.5, 0.86).vise("thigh_r", -0.25, 0.02, 1).vise("calf_r", -0.12, -0.12, 1).vise("foot_l", 0.22, -0.44, 0.88).vise("foot_r", -0.5, 0.75, 0.4); p.vise("upperarm_l", 0.92, -0.10, -0.38).vise("lowerarm_l", 0.7, -0.02, -0.72).main("l", [0.6, 0.0, -0.8], [-0.7, 0.1, -0.6]).poing("l", 0.22, 0.1).vise("upperarm_r", -0.95, -0.12, 0.2).vise("lowerarm_r", -0.75, -0.02, 0.66).main("r", [-0.85, 0, 0.5], [0.5, 0.2, 0.85]).arme("r", [-0.35, 0.02, 0.94], [0, 1, 0]).poing("r", 0.45, 0.3); return ranger(p); }), { sol: 0 }], [1e9, "tenir"]],
    fete: () => { const haut = (p, k) => { p.tourne("spine_02", 1, 0, 0, -5).tourne("head", 1, 0, 0, -9).bassin(0, k ? 0 : -0.1, 0).pied("l", 0.2, 0.05, { angle: 16 }).pied("r", -0.2, 0.0, { angle: 16 }); for (const [c, s] of [["l", 1], ["r", -1]]) { p.vise(`upperarm_${c}`, s * (0.62 - 0.12 * k), 0.6 + 0.2 * k, 0.2).vise(`lowerarm_${c}`, s * (0.1 - 0.05 * k), 0.95, 0.2).main(c, [0, 1, 0.1], [-s * 0.6, 0, -0.8]).poing(c); } if (fam !== "poing" && fam !== "feu") p.main("r", [-0.08, 0.62, 0.78], [0.06, 0.78, -0.62]).arme("r", [0.02, 0.97, -0.24], [0, 0.24, 0.97]); return ranger(p); }; return [[0.18, fait("V0", (p) => haut(p, 0))], [0.34, fait("V1", (p) => haut(p, 1)), { saut: 0.16 }], [0.5, fait("V0", null)], [0.66, fait("V1", null), { saut: 0.16 }], [0.82, fait("V0", null)], [0.98, fait("V1", null), { saut: 0.12 }], [1.14, fait("V0", null)], [1.5, "base"]]; },
    // le bras levé, un instant : « ça, c'est pour moi »
    bravo: () => [[0.17, fait("B1", (p) => { jambes(p).tourne("spine_03", 1, 0, 0, -5).tourne("head", 1, 0, 0, -7); if (fam === "poing" || fam === "vue") p.vise("upperarm_r", -0.62, 0.66, 0.26).vise("lowerarm_r", -0.05, 0.97, 0.2).main("r", [0.02, 1, 0.1], [0.5, 0, -0.85]).poing("r"); else if (fam === "feu") p.vise("upperarm_r", -0.72, 0.42, 0.3).vise("lowerarm_r", 0.02, 0.97, 0.18).main("r", [0.05, 1, 0.05], [0.45, 0, -0.9]).arme("r", [0.3, 0.05, -0.95], [0.05, 1, 0]).poing("r"); else p.vise("upperarm_r", -0.7, 0.58, 0.32).vise("lowerarm_r", -0.12, 0.9, 0.42).main("r", [-0.08, 0.62, 0.78], [0.06, 0.78, -0.62]).arme("r", [0.02, 0.97, -0.24], [0, 0.24, 0.97]).poing("r"); return p.vise("upperarm_l", 0.5, -0.82, -0.2).vise("lowerarm_l", 0.1, -0.55, 0.8).main("l", [0.02, -0.4, 0.9], [-0.2, 0.85, 0.4]).poing("l") && ranger(p); })], [0.5, "tenir"], [0.8, "base"]],
    releve: () => GESTES.tombe() && [[0.35, fait("K1", null)], [0.75, "base"]],
    // assis au bord du feu, les avant-bras sur les genoux ; il y reste jusqu'au prochain geste
    assis: () => [[0.55, fait("S1", (p) => { p.bassin(0, -0.47, -0.10).tourne("pelvis", 1, 0, 0, -8).tourne("spine_01", 1, 0, 0, 14).tourne("spine_02", 1, 0, 0, 11).tourne("spine_03", 1, 0, 0, 6).tourne("head", 1, 0, 0, -12).pied("l", 0.23, 0.40, { angle: 14 }).pied("r", -0.21, 0.34, { angle: 16 }); for (const [c, s] of [["l", 1], ["r", -1]]) p.bras(c, [s * 0.16, 0.66, 0.44], [s, -0.35, -0.3]).main(c, [-s * 0.42, -0.42, 0.8], [-s * 0.55, 0.75, 0.2]).poing(c, 0.42, 0.3); return p.range("r").range("l"); })], [1e7, "tenir"]],
  };
  // ses manies, quand on le laisse tranquille : il rajuste son chapeau, il caresse sa barbe, il roule les épaules, il regarde son arme, il s'étire
  Object.assign(GESTES, {
    chapeau: () => [[0.55, fait("M_1", (p) => bas(buste(jambes(p), 0.6)).tourne("head", 1, 0, 0, 7).tourne("head", 0, 0, 1, -4).bras("l", [0.135, 1.80, 0.17], [0.95, -0.2, 0.25]).main("l", [-0.55, 0.62, 0.55], [-0.3, 0.55, -0.78]).poing("l", 0.42, 0.55))], [0.95, "tenir"], [1.35, fait("M_2", (p) => bas(buste(jambes(p), 0.6)).tourne("head", 1, 0, 0, 13).tourne("head", 0, 0, 1, -5).bras("l", [0.135, 1.775, 0.20], [0.95, -0.2, 0.25]).main("l", [-0.55, 0.55, 0.62], [-0.3, 0.6, -0.72]).poing("l", 0.46, 0.55))], [1.65, "tenir"], [2.15, fait("M_1", null)], [2.8, "base"]],
    barbe: () => { const t = (n, y, z, a) => fait(n, (p) => bas(buste(jambes(p), 0.8)).tourne("head", 1, 0, 0, a).tourne("head", 0, 1, 0, -6).bras("l", [0.055, y, z], [0.85, -0.75, 0.1]).main("l", [-0.62, 0.66, -0.35], [0.25, 0.62, 0.72]).poing("l", 0.55, 0.5)); return [[0.6, t("M_3", 1.350, 0.285, -4)], [1.0, t("M_4", 1.255, 0.300, 0)], [1.35, t("M_3", 1.350, 0.285, -4)], [1.85, t("M_4", 1.255, 0.300, 0)], [2.5, "base"]]; },
    epaules: () => [[0.5, fait("M_5", (p) => gauche(bas(buste(jambes(p))).tourne("clavicle_l", 0, 0, 1, 13).tourne("clavicle_r", 0, 0, 1, -13).tourne("spine_03", 1, 0, 0, -5).tourne("head", 1, 0, 0, -5).tourne("head", 0, 0, 1, 9)))], [1.0, fait("M_6", (p) => gauche(bas(buste(jambes(p))).tourne("clavicle_l", 0, 1, 0, 9).tourne("clavicle_r", 0, 1, 0, -9).tourne("spine_03", 1, 0, 0, -9).tourne("spine_02", 1, 0, 0, -4).tourne("head", 1, 0, 0, -4).tourne("head", 0, 0, 1, -11)))], [1.6, fait("M_7", (p) => gauche(bas(buste(jambes(p))).tourne("spine_03", 1, 0, 0, 3).tourne("head", 1, 0, 0, 3)))], [2.1, "base"]],
    admire: () => [[0.65, fait("M_8", (p) => { buste(jambes(p), 0.4).tourne("spine_03", 0, 1, 0, -7).tourne("head", 0, 1, 0, -24).tourne("head", 1, 0, 0, 4).vise("upperarm_r", -0.40, -0.55, 0.72).vise("lowerarm_r", 0.10, 0.62, 0.78).main("r", [0.1, 0.55, 0.82], [0.10, 0.82, -0.55]).arme("r", [0.06, 0.98, 0.12], [0.35, -0.10, 0.93]).poing("r"); return gauche(p); })], [1.35, "tenir"], [1.95, fait("M_9", (p) => { buste(jambes(p), 0.4).tourne("spine_03", 0, 1, 0, -7).tourne("head", 0, 1, 0, -22).tourne("head", 1, 0, 0, 0).vise("upperarm_r", -0.42, -0.50, 0.75).vise("lowerarm_r", 0.05, 0.66, 0.74).main("r", [0.35, 0.55, 0.74], [0.02, 0.82, -0.55]).arme("r", [0.02, 0.98, 0.16], [0.93, -0.05, 0.35]).poing("r"); return gauche(p); })], [2.6, "tenir"], [3.2, "base"]],
    loin: () => [[0.55, fait("M_10", (p) => bas(buste(jambes(p), 0.5)).tourne("spine_03", 0, 1, 0, 10).tourne("head", 0, 1, 0, 24).tourne("head", 1, 0, 0, -3).bras("l", [0.105, 1.735, 0.215], [0.95, 0.05, 0.25]).main("l", [-0.93, 0.10, 0.22], [0.1, 0.12, -1]).poing("l", 0.12, 0))], [1.2, "tenir"], [2.0, fait("M_11", (p) => bas(buste(jambes(p), 0.5)).tourne("spine_03", 0, 1, 0, -6).tourne("head", 0, 1, 0, -18).tourne("head", 1, 0, 0, -3).bras("l", [0.085, 1.735, 0.215], [0.95, 0.05, 0.25]).main("l", [-0.93, 0.10, 0.22], [0.1, 0.12, -1]).poing("l", 0.12, 0))], [2.7, "tenir"], [3.3, "base"]],
  });
  const MANIES = nomBase === "salut" ? [] : ["epaules", "loin", ...(P.chapeau !== "sans" && P.chapeau !== "capuche" ? ["chapeau"] : []), ...(["bouc", "collier", "longue", "tressee"].includes(P.barbe) && !crochet ? ["barbe"] : []), ...(fam === "lame" && nomBase !== "croises" ? ["admire"] : [])];
  GESTES.vue = GESTES.poing;
  // ---------- les gestes du jeu « L'Île sans retour » : la main gauche lance le pouvoir, les deux mains poussent, les bras appellent le ciel
  const appui = (p, k = 0) => p.bassin(0, -0.05 - 0.03 * k, 0.04 * k).pied("l", 0.18, 0.18 + 0.1 * k, { angle: 8 }).pied("r", -0.2, -0.2, { angle: 28, pointe: 6 * k });
  const pousse = (p, c, y = 0.02) => { const m = c === "l" ? 1 : -1; return p.vise(`upperarm_${c}`, m * 0.16, y - 0.1, 1).vise(`lowerarm_${c}`, -m * 0.02, y + 0.06, 1).main(c, [0, 1, 0.12], [-m, 0, 0.05]).poing(c, crochet && c === "l" ? 0.5 : 0.05, 0); };
  Object.assign(GESTES, {
    lance: () => [[0.085, fait("J1", (p) => appui(garde(p), 0).tourne("spine_02", 0, 1, 0, 14).tourne("spine_03", 0, 1, 0, 16).tourne("head", 0, 1, 0, -26).vise("upperarm_l", 0.72, -0.42, -0.42).vise("lowerarm_l", 0.05, 0.35, 0.94).main("l", [-0.1, 0.8, 0.6], [-1, 0.1, 0]).poing("l", 0.6))], [0.16, fait("J2", (p) => pousse(appui(garde(p), 1).tourne("spine_02", 0, 1, 0, -14).tourne("spine_03", 0, 1, 0, -16).tourne("spine_02", 1, 0, 0, 6).tourne("head", 0, 1, 0, 26), "l"))], [0.30, "tenir"], [0.52, "base"]],
    lance2: () => [[0.17, fait("J3", (p) => { appui(p, 0).tourne("spine_02", 1, 0, 0, -10).tourne("spine_03", 1, 0, 0, -8).tourne("head", 1, 0, 0, 10); for (const [c, m] of [["l", 1], ["r", -1]]) p.vise(`upperarm_${c}`, m * 0.6, -0.5, -0.55).vise(`lowerarm_${c}`, -m * 0.25, 0.25, 0.94).main(c, [0, 0.7, 0.7], [-m, 0, 0]).poing(c, c === "r" && fam !== "poing" ? 1 : 0.45); return p; })], [0.27, fait("J4", (p) => { appui(p, 1.6).tourne("spine_02", 1, 0, 0, 13).tourne("spine_03", 1, 0, 0, 8).tourne("head", 1, 0, 0, -16); pousse(p, "l"); return fam === "poing" ? pousse(p, "r") : p.vise("upperarm_r", -0.3, 0.0, 0.95).vise("lowerarm_r", 0.04, 0.05, 1).main("r", [0.05, 0.2, 1], [0, 1, -0.2]).poing("r"); })], [0.46, "tenir"], [0.74, "base"]],
    invoque: () => [[0.26, fait("J5", (p) => { appui(p, 0).tourne("spine_02", 1, 0, 0, -9).tourne("spine_03", 1, 0, 0, -9).tourne("head", 1, 0, 0, -13); for (const [c, m] of [["l", 1], ["r", -1]]) p.vise(`upperarm_${c}`, m * 0.62, 0.78, 0.12).vise(`lowerarm_${c}`, m * 0.12, 0.98, 0.1).main(c, [m * 0.2, 1, 0.1], [-m, 0.1, 0]).poing(c, c === "r" && fam !== "poing" ? 1 : 0.1, 0); return p; })], [0.62, "tenir"], [0.80, fait("J6", (p) => { p.bassin(0, -0.30, 0.02).pied("l", 0.22, 0.26, { angle: 10 }).pied("r", -0.22, -0.26, { angle: 24, pointe: 26 }).tourne("spine_01", 1, 0, 0, 14).tourne("spine_02", 1, 0, 0, 16).tourne("head", 1, 0, 0, -18); for (const [c, m] of [["l", 1], ["r", -1]]) p.vise(`upperarm_${c}`, m * 0.34, -0.6, 0.72).vise(`lowerarm_${c}`, m * 0.05, -0.75, 0.66).main(c, [0, -0.6, 0.8], [-m, 0.1, 0]).poing(c, c === "r" && fam !== "poing" ? 1 : 0.1, 0); return p; }), { }], [1.05, "tenir"], [1.35, "base"]],
    mange: () => [[0.2, fait("J7", (p) => garde(buste(jambes(p))).tourne("head", 1, 0, 0, 7).bras("l", [0.06, 1.50, 0.26], [0.9, -0.6, 0.1]).main("l", [-0.6, 0.55, -0.5], [0, 0.6, 0.8]).poing("l", 0.7, 0.6))], [0.34, fait("J8", (p) => garde(buste(jambes(p))).tourne("head", 1, 0, 0, -3).bras("l", [0.06, 1.55, 0.23], [0.9, -0.6, 0.1]).main("l", [-0.6, 0.55, -0.5], [0, 0.6, 0.8]).poing("l", 0.7, 0.6))], [0.48, fait("J7", null)], [0.60, fait("J8", null)], [0.95, "base"]],
    atterrit: () => [[0.07, fait("J9", (p) => { bas(p).bassin(0, -0.20, -0.03).pied("l", 0.20, 0.10, { angle: 14 }).pied("r", -0.20, -0.06, { angle: 20 }).tourne("spine_01", 1, 0, 0, 14).tourne("spine_02", 1, 0, 0, 10).tourne("head", 1, 0, 0, -14); return p.vise("upperarm_l", 0.66, -0.7, 0.1).vise("lowerarm_l", 0.3, -0.5, 0.8).main("l", [0.1, -0.5, 0.86], [-0.5, 0.7, 0.4]).poing("l", 0.3); })], [0.26, "base"]],
    // de très haut : un genou et un poing au sol, l'autre bras rejeté derrière
    impact: () => [[0.07, fait("J10", (p) => { garde(p).bassin(0, -0.44, -0.04).pied("l", 0.22, 0.24, { angle: 14 }).pied("r", -0.20, -0.34, { angle: 14, pointe: 52 }).tourne("spine_01", 1, 0, 0, 24).tourne("spine_02", 1, 0, 0, 16).tourne("spine_03", 0, 1, 0, -12).tourne("head", 1, 0, 0, -30).tourne("head", 0, 1, 0, 10); return p.bras("l", [0.10, 0.10, 0.42], [0.8, 0.3, -0.2]).main("l", [-0.1, -0.92, 0.35], [-0.95, 0.05, -0.1]).poing("l", 1).vise("upperarm_r", -0.74, 0.12, -0.66).vise("lowerarm_r", -0.50, 0.36, -0.79); })], [0.36, "tenir"], [0.70, "base"]],
  });
  // ---------- les gestes des gens de l'île : le métier qu'ils font, en boucle (la main droite serre l'outil, la gauche le guide)
  const deuxMains = (p, D, G, { penche = 6, tors = 0, baisse = 0.03 } = {}) => { const d = unite(moins(D, G)); return p.bassin(0, -baisse, 0).pied("l", 0.19, 0.12, { angle: 14 }).pied("r", -0.19, -0.10, { angle: 20 }).tourne("spine_01", 1, 0, 0, penche * 0.5).tourne("spine_02", 1, 0, 0, penche * 0.5).tourne("spine_02", 0, 1, 0, tors * 0.5).tourne("spine_03", 0, 1, 0, tors * 0.5).tourne("head", 1, 0, 0, -penche * 0.4).tourne("head", 0, 1, 0, -tors * 0.7).bras("r", D, [-1, -0.5, -0.3]).main("r", [0.35, -0.1, 0.9], d).poing("r", 0.92).bras("l", G, [1, -0.5, -0.3]).main("l", [-0.35, -0.1, 0.9], d).poing("l", 0.92).range("r").range("l"); };
  Object.assign(GESTES, {
    peche: () => [[1.6, fait("X1", (p) => deuxMains(p, [-0.10, 1.00, 0.26], [0.02, 1.10, 0.50], { penche: 2 }))], [3.4, fait("X2", (p) => deuxMains(p, [-0.10, 1.02, 0.24], [0.02, 1.20, 0.46], { penche: -3 }))], [3.8, fait("X3", (p) => deuxMains(p, [-0.10, 1.03, 0.20], [0.02, 1.27, 0.38], { penche: -6 }))], [5.4, fait("X1", null)]],
    balaie: () => [[0.55, fait("X4", (p) => deuxMains(p, [-0.02, 1.34, 0.30], [0.26, 0.98, 0.44], { penche: 12, tors: 16 }))], [1.15, fait("X5", (p) => deuxMains(p, [0.02, 1.34, 0.30], [-0.06, 0.96, 0.52], { penche: 13, tors: -16 }))]],
    pioche: () => [[0.50, fait("X6", (p) => deuxMains(p, [-0.20, 1.52, 0.16], [0.02, 1.78, 0.32], { penche: -8, tors: -10 }))], [0.72, fait("X7", (p) => deuxMains(p, [-0.12, 0.92, 0.34], [0.04, 0.80, 0.68], { penche: 34, baisse: 0.10 }))], [1.05, "tenir"], [1.35, fait("X8", (p) => deuxMains(p, [-0.14, 1.00, 0.28], [0.04, 0.92, 0.60], { penche: 26, baisse: 0.08 }))]],
    touille: () => [0, 1, 2, 3].map((i) => [0.5 + i * 0.5, fait("X9" + i, (p) => { const a = i * 1.5708, x = Math.cos(a) * 0.10, z = Math.sin(a) * 0.09; return deuxMains(p, [-0.06 + x * 0.5, 1.24, 0.34 + z * 0.5], [0.06 + x, 1.00, 0.46 + z], { penche: 14, tors: x * 60 }); })]),
    martele: () => [[0.30, fait("Y1", (p) => jambes(p).tourne("spine_02", 1, 0, 0, 8).vise("upperarm_r", -0.62, 0.42, 0.10).vise("lowerarm_r", 0.05, 0.95, 0.30).main("r", [0.1, 0.8, 0.6], [0.2, 0.4, -0.9]).poing("r").bras("l", [0.12, 0.92, 0.46], [0.9, -0.4, -0.2]).main("l", [-0.5, -0.3, 0.8], [-0.2, 0.9, 0.3]).poing("l", 0.6).range("r").range("l"))], [0.42, fait("Y2", (p) => jambes(p).tourne("spine_02", 1, 0, 0, 17).tourne("spine_03", 0, 1, 0, 10).vise("upperarm_r", -0.22, -0.55, 0.80).vise("lowerarm_r", 0.12, -0.10, 1).main("r", [0.1, -0.3, 0.95], [0.1, 0.95, 0.3]).poing("r").bras("l", [0.12, 0.92, 0.46], [0.9, -0.4, -0.2]).main("l", [-0.5, -0.3, 0.8], [-0.2, 0.9, 0.3]).poing("l", 0.6).range("r").range("l"))], [0.56, "tenir"]],
    porte: () => [[0.35, fait("Y3", (p) => { buste(jambes(p), 0.4).tourne("spine_02", 1, 0, 0, -6); for (const [c, s] of [["l", 1], ["r", -1]]) p.bras(c, [s * 0.235, 0.99, 0.36], [s, -0.5, -0.4]).main(c, [-s * 0.35, 0.15, 0.93], [-s * 0.2, 0.95, -0.2]).poing(c, 0.45, 0.2); return p.range("r").range("l"); })], [1e7, "tenir"]],
    vend: () => [[0.6, fait("Y4", (p) => { buste(jambes(p), 0.6).tourne("head", 1, 0, 0, -6).vise("upperarm_l", 0.72, -0.45, 0.42).vise("lowerarm_l", 0.55, 0.25, 0.80).main("l", [0.5, 0.2, 0.85], [-0.4, 0.8, 0]).poing("l", 0.08, 0).vise("upperarm_r", -0.40, -0.80, 0.30).vise("lowerarm_r", 0.05, 0.55, 0.80).main("r", [0.2, 0.8, 0.5], [0.8, 0, -0.5]).poing("r", 0.15, 0); return p.range("r").range("l"); })], [1.5, "tenir"], [2.0, fait("Y5", (p) => { buste(jambes(p), 0.6).tourne("spine_03", 0, 1, 0, -10).vise("upperarm_r", -0.70, -0.30, 0.55).vise("lowerarm_r", -0.40, 0.35, 0.85).main("r", [-0.4, 0.3, 0.86], [0.4, 0.8, 0]).poing("r", 0.08, 0).vise("upperarm_l", 0.36, -0.90, 0.10).vise("lowerarm_l", 0.0, -0.35, 0.93).main("l", [-0.2, -0.2, 0.95], [-0.7, 0.6, 0]).poing("l", 0.3); return p.range("r").range("l"); })], [3.1, "tenir"], [3.7, fait("Y6", (p) => { buste(jambes(p), 0.3).tourne("head", 1, 0, 0, -10); for (const [c, s] of [["l", 1], ["r", -1]]) p.vise(`upperarm_${c}`, s * 0.78, -0.50, 0.30).vise(`lowerarm_${c}`, s * 0.45, 0.55, 0.70).main(c, [s * 0.3, 0.8, 0.5], [-s * 0.8, 0.2, -0.3]).poing(c, 0.05, 0); return p.range("r").range("l"); })], [4.4, "tenir"]],
    trinque: () => [[1.2, fait("Y7", (p) => garde(buste(jambes(p), 0.5)).range("r").range("l").bras("r", [-0.24, 1.08, 0.34], [-0.9, -0.6, 0]).main("r", [0.25, 0.05, 0.96], [0, 1, 0]).poing("r", 0.85))], [2.4, "tenir"], [2.8, fait("Y8", (p) => garde(buste(jambes(p), 0.5)).range("r").range("l").tourne("head", 1, 0, 0, -12).bras("r", [-0.10, 1.47, 0.27], [-0.9, -0.5, 0.1]).main("r", [0.55, 0.3, 0.6], [0.1, 0.8, -0.6]).poing("r", 0.85))], [3.6, "tenir"], [4.2, fait("Y7", null)]],
    guet: () => [[0.5, fait("Y9", (p) => garde(buste(jambes(p))).tourne("head", 1, 0, 0, -4).bras("l", [0.10, 1.66, 0.20], [0.9, 0.2, 0.3]).main("l", [-0.92, 0.12, 0.25], [0.1, 0.1, -1]).poing("l", 0.12, 0))], [1e7, "tenir"]],
    prie: () => [[0.8, fait("Z1", (p) => { p.bassin(0, -0.47, -0.10).tourne("spine_01", 1, 0, 0, 10).tourne("spine_02", 1, 0, 0, 8).tourne("head", 1, 0, 0, 16).pied("l", 0.16, 0.34, { angle: 8 }).pied("r", -0.16, 0.30, { angle: 8 }); for (const [c, s] of [["l", 1], ["r", -1]]) p.bras(c, [s * 0.045, 1.0, 0.36], [s, -0.7, 0]).main(c, [0, 0.95, 0.3], [-s * 0.1, 0.3, -0.95]).poing(c, 0.02, 0); return p.range("r").range("l"); })], [1e7, "tenir"]],
  });
  // dans les airs : on s'élance (un genou haut), on se ramasse, on retombe, et si c'est haut on s'étale ; on plane sous sa voile, on file ; et le corps qui se tourne vers où il va
  const AIRS = {
    elance: (m = "l") => fait("W1" + m, (p) => { const a = m, b = m === "l" ? "r" : "l", s = m === "l" ? 1 : -1; p.vise(`thigh_${a}`, s * 0.09, -0.08, 0.99).vise(`calf_${a}`, s * 0.02, -0.95, -0.30).vise(`thigh_${b}`, -s * 0.08, -0.90, -0.42).vise(`calf_${b}`, -s * 0.02, -0.74, -0.67).tourne(`foot_${b}`, 1, 0, 0, 26).tourne(`foot_${a}`, 1, 0, 0, 12).tourne("spine_01", 1, 0, 0, -5).tourne("spine_02", 1, 0, 0, -9).tourne("head", 1, 0, 0, -8); garde(p); return p.vise("upperarm_l", 0.42, 0.76, 0.50).vise("lowerarm_l", 0.10, 0.92, 0.38).main("l", [0.05, 0.95, 0.3], [-0.9, 0.05, 0.1]).poing("l", 0.6); }),
    groupe: () => fait("W2", (p) => { p.vise("thigh_l", 0.16, -0.26, 0.95).vise("calf_l", 0.05, -0.78, -0.62).vise("thigh_r", -0.17, -0.52, 0.84).vise("calf_r", -0.05, -0.84, -0.54).tourne("foot_l", 1, 0, 0, 20).tourne("foot_r", 1, 0, 0, 24).tourne("spine_01", 1, 0, 0, 9).tourne("spine_02", 1, 0, 0, 7).tourne("head", 1, 0, 0, -8); garde(p); return p.vise("upperarm_l", 0.90, -0.12, 0.26).vise("lowerarm_l", 0.58, 0.28, 0.76).main("l", [0.4, 0.3, 0.86], [-0.5, 0.8, -0.1]).poing("l", 0.3); }),
    // la grande enjambée d'un saut en pleine course : une jambe loin devant, l'autre loin derrière
    foulee: (m = "l") => fait("W6" + m, (p) => { const a = m, b = m === "l" ? "r" : "l", s = m === "l" ? 1 : -1; p.tourne("pelvis", 1, 0, 0, 9).vise(`thigh_${a}`, s * 0.10, -0.30, 0.95).vise(`calf_${a}`, s * 0.04, -0.90, 0.42).vise(`thigh_${b}`, -s * 0.10, -0.62, -0.78).vise(`calf_${b}`, -s * 0.03, -0.34, -0.94).tourne(`foot_${a}`, 1, 0, 0, -6).tourne(`foot_${b}`, 1, 0, 0, 34).tourne("spine_01", 1, 0, 0, 4).tourne("spine_02", 0, 1, 0, s * 9).tourne("head", 1, 0, 0, -10).tourne("head", 0, 1, 0, -s * 7); garde(p); return p.vise("upperarm_l", 0.72, 0.10, s > 0 ? -0.55 : 0.68).vise("lowerarm_l", 0.42, 0.30, s > 0 ? -0.10 : 0.88).main("l", [0.3, 0.3, 0.86], [-0.6, 0.75, 0]).poing("l", 0.35); }),
    descend: (m = "l") => fait("W3" + m, (p) => { const a = m, b = m === "l" ? "r" : "l", s = m === "l" ? 1 : -1; p.vise(`thigh_${a}`, s * 0.15, -0.78, 0.61).vise(`calf_${a}`, s * 0.05, -0.99, 0.02).vise(`thigh_${b}`, -s * 0.15, -0.95, -0.24).vise(`calf_${b}`, -s * 0.05, -0.74, -0.66).tourne(`foot_${a}`, 1, 0, 0, -10).tourne(`foot_${b}`, 1, 0, 0, 22).tourne("spine_01", 1, 0, 0, 4).tourne("spine_02", 1, 0, 0, -3).tourne("head", 1, 0, 0, 10); garde(p); return p.vise("upperarm_l", 0.82, 0.55, -0.10).vise("lowerarm_l", 0.46, 0.86, 0.22).main("l", [0.35, 0.9, 0.2], [-0.8, 0.4, 0]).poing("l", 0.15); }),
    tombe: () => fait("W4", (p) => { p.tourne("pelvis", 1, 0, 0, 30).vise("thigh_l", 0.36, -0.66, -0.48).vise("calf_l", 0.12, -0.52, -0.84).vise("thigh_r", -0.34, -0.86, -0.18).vise("calf_r", -0.14, -0.40, -0.90).tourne("spine_02", 1, 0, 0, -12).tourne("head", 1, 0, 0, -16); garde(p); return p.vise("upperarm_l", 0.93, 0.24, 0.22).vise("lowerarm_l", 0.52, 0.72, 0.44).main("l", [0.4, 0.8, 0.4], [-0.7, 0.4, 0.2]).poing("l", 0.05).vise("upperarm_r", -0.93, 0.16, 0.22).vise("lowerarm_r", -0.56, 0.62, 0.50); }),
    // en boule, le temps d'un tour complet
    boule: () => fait("W5", (p) => { p.vise("thigh_l", 0.13, 0.20, 0.97).vise("calf_l", 0.03, -0.80, -0.60).vise("thigh_r", -0.13, 0.12, 0.98).vise("calf_r", -0.03, -0.84, -0.54).tourne("foot_l", 1, 0, 0, 34).tourne("foot_r", 1, 0, 0, 34).tourne("spine_01", 1, 0, 0, 16).tourne("spine_02", 1, 0, 0, 16).tourne("spine_03", 1, 0, 0, 12).tourne("head", 1, 0, 0, 20); garde(p); return p.vise("upperarm_l", 0.40, -0.62, 0.67).vise("lowerarm_l", -0.46, -0.30, 0.84).main("l", [-0.8, -0.3, 0.5], [0, 0.8, 0.5]).poing("l", 0.5); }),
    plane: () => fait("V3", (p) => { p.tourne("pelvis", 1, 0, 0, 24).vise("thigh_l", 0.10, -0.83, -0.52).vise("calf_l", 0.03, -0.72, -0.70).vise("thigh_r", -0.10, -0.90, -0.40).vise("calf_r", -0.03, -0.62, -0.78).tourne("head", 1, 0, 0, -20); for (const [c, m] of [["l", 1], ["r", -1]]) p.vise(`upperarm_${c}`, m * 0.60, 0.78, 0.18).vise(`lowerarm_${c}`, m * 0.16, 0.98, 0.02).main(c, [-m * 0.7, 0.7, 0.1], [0, 0.1, -1]).poing(c); return p.range("r").range("l"); }),
    file: () => fait("V4", (p) => { p.tourne("pelvis", 1, 0, 0, 34).vise("thigh_l", 0.08, -0.62, 0.78).vise("calf_l", 0.02, -0.82, -0.56).vise("thigh_r", -0.08, -0.66, -0.75).vise("calf_r", -0.02, -0.42, -0.90).tourne("head", 1, 0, 0, -30); garde(p); return p.vise("upperarm_l", 0.46, -0.55, -0.7).vise("lowerarm_l", 0.25, -0.35, -0.9).main("l", [0.1, -0.3, -0.95], [-0.4, 0.8, -0.3]).poing("l", 0.7).vise("upperarm_r", -0.46, -0.55, -0.7).vise("lowerarm_r", -0.25, -0.35, -0.9); }),
  };
  // la brasse : on glisse les bras devant, on tire sur les côtés, on ramène, et les jambes poussent
  const nageur = (p, bras, avant, cuisse, mollet) => { for (const [c, m] of [["l", 1], ["r", -1]]) { p.vise(`thigh_${c}`, m * cuisse[0], cuisse[1], cuisse[2]).vise(`calf_${c}`, m * mollet[0], mollet[1], mollet[2]).vise(`upperarm_${c}`, m * bras[0], bras[1], bras[2]).vise(`lowerarm_${c}`, m * avant[0], avant[1], avant[2]).main(c, [m * avant[0], avant[1], avant[2]], [-m * 0.75, 0.1, 0.6]).poing(c, 0.08, 0); } return p.tourne("head", 1, 0, 0, -30).tourne("spine_03", 1, 0, 0, -8).range("r").range("l"); };
  Object.assign(AIRS, { n1: () => fait("N1", (p) => nageur(p, [0.26, 0.95, 0.20], [-0.06, 1, 0.06], [0.07, -1, -0.10], [0.03, -1, -0.14])), n2: () => fait("N2", (p) => nageur(p, [0.92, 0.22, 0.22], [0.42, 0.05, 0.62], [0.09, -1, -0.04], [0.04, -1, -0.20])), n3: () => fait("N3", (p) => nageur(p, [0.52, -0.62, 0.42], [-0.42, 0.55, 0.62], [0.50, -0.70, 0.46], [0.10, -0.52, -0.84])) });
  // la pagaie, debout dans une barque : on plonge loin devant, on tire en tournant le buste, on relève sur le côté ; c : le côté de l'eau
  const rameur = (p, c, bas, haut, penche, tors) => { const s = c === "l" ? 1 : -1, o = c === "l" ? "r" : "l"; p.bassin(0, -0.10, penche > 9 ? -0.06 : -0.01).pied("l", 0.21, 0.17, { angle: 12 }).pied("r", -0.21, -0.17, { angle: 20 }).tourne("spine_01", 1, 0, 0, penche * 0.45).tourne("spine_02", 1, 0, 0, penche * 0.35).tourne("spine_03", 1, 0, 0, penche * 0.20).tourne("spine_02", 0, 1, 0, -s * tors * 0.5).tourne("spine_03", 0, 1, 0, -s * tors * 0.5).tourne("head", 1, 0, 0, -penche * 0.8).tourne("head", 0, 1, 0, s * tors * 0.8);
    const d = unite([s * (bas[0] - haut[0]), bas[1] - haut[1], bas[2] - haut[2]]); return p.bras(c, [s * bas[0], bas[1], bas[2]], [s, -0.55, -0.35]).main(c, [-s * 0.45, -0.05, 0.9], [-d[0], -d[1], -d[2]]).poing(c, 0.95).bras(o, [s * haut[0], haut[1], haut[2]], [-s, -0.35, 0.05]).main(o, [s * 0.1, -0.25, 0.95], [s, 0.1, 0]).poing(o, 0.95).range("r").range("l"); };
  Object.assign(AIRS, { r1: (c) => fait("R1" + c, (p) => rameur(p, c, [0.54, 1.02, 0.50], [0.06, 1.46, 0.36], 17, 26)), r2: (c) => fait("R2" + c, (p) => rameur(p, c, [0.54, 0.95, 0.04], [0.08, 1.38, 0.38], 5, -20)), r3: (c) => fait("R3" + c, (p) => rameur(p, c, [0.60, 1.17, 0.30], [0.04, 1.42, 0.40], 4, 2)), r0: (c) => fait("R0" + c, (p) => rameur(p, c, [0.54, 1.03, 0.34], [0.06, 1.40, 0.38], 3, 4)) });
  const rame = (c, u, e) => { const [A, B, w] = u < 0.44 ? [AIRS.r1(c), AIRS.r2(c), u / 0.44] : u < 0.62 ? [AIRS.r2(c), AIRS.r3(c), (u - 0.44) / 0.18] : [AIRS.r3(c), AIRS.r1(c), (u - 0.62) / 0.38]; return melange(AIRS.r0(c), melange(A, B, lisse(w), tampon3), lisse(e * 1.6), tampon4[c]); };
  const jeu = { rame: 0, rameV: 0, rameU: 0, rameC: 1, rameS: 1, rameE: 0, nage: 0, nageV: 0, brasse: 0, elanN: 0, on: false, air: 0, airV: 0, vy: 0, plane: 0, planeV: 0, file: 0, fileV: 0, angle: 0, angleV: 0, arriere: 1, haut: 0, hautV: 0, penche: 0, pencheV: 0, roule: 0, rouleV: 0, vyL: 0, tour: 0, tourX: 1, tourZ: 0, tourY: false, angleM: 0, meneur: "l", foulee: 0 };
  // ---------- l'état
  const cour = { q: base.q.slice(), racine: base.racine.slice(), glisse: { r: base.glisse.r.slice(), l: base.glisse.l.slice() }, porte: { ...base.porte }, sol: 1, saut: 0 };
  const copie = () => ({ q: cour.q.slice(), racine: cour.racine.slice(), glisse: { r: cour.glisse.r.slice(), l: cour.glisse.l.slice() }, porte: { ...cour.porte }, sol: cour.sol, saut: 0 });
  let monde = null, effort = 0, souffle = 0, prochain = 0, derniere = ""; const bond = { on: false, air: false, t: 0, d: 1, h: 0, k: 0, y: 0 }, elan = [0, 0], bascule = { a: 0, b: 0, va: 0, vb: 0 }, poids = { t: 0, v: 0, k: 0 }, oeil_ = { t: 0, x: 0, y: 0, a: 0, b: 0, jusqua: -1, vx: 0, vy: 0 }; let g_ = 1; const alea = () => { g_ = (g_ * 16807) % 2147483647; return g_ / 2147483647; };
  let vit = 0, vitVoulue = 0, geste = null, temps = 0; const phase = ((J[0][0] * 1e4 + P.peau.charCodeAt(2) * 0.37 + P.cheveux.charCodeAt(3)) % TAU + TAU) % TAU; sq.marche.phase = phase / TAU;
  g_ = Math.floor(phase * 1e5) + 7; const graine = phase * 3.7 + arme.length, JAMBES = new Set(["l", "r"].flatMap((c) => ["thigh", "calf", "foot", "ball"].map((o) => ix[`${o}_${c}`])));
  const met = (i, q) => { for (let c = 0; c < 4; c++) cour.q[4 * i + c] = q[c]; }, lire = (A, i) => [A[4 * i], A[4 * i + 1], A[4 * i + 2], A[4 * i + 3]];
  const ajoute = (os, x, y, z, deg) => { if (Math.abs(deg) > 1e-3) { const i = ix[os]; met(i, mulQ(axe(x, y, z, deg), lire(cour.q, i))); } };
  function melange(A, B, k, sortie, filtre = null) { // de la pose A à la pose B
    for (let i = 0; i < n; i++) { const w = filtre ? k * filtre(i) : k, o = 4 * i; let d = 0; for (let c = 0; c < 4; c++) d += A.q[o + c] * B.q[o + c]; const s = d < 0 ? -1 : 1; let l = 0; for (let c = 0; c < 4; c++) { const v = A.q[o + c] * (1 - w) + B.q[o + c] * w * s; sortie.q[o + c] = v; l += v * v; } l = 1 / Math.sqrt(l || 1); for (let c = 0; c < 4; c++) sortie.q[o + c] *= l; }
    const j = filtre ? k * filtre(ix.thigh_l) : k; for (let c = 0; c < 3; c++) { sortie.racine[c] = A.racine[c] * (1 - j) + B.racine[c] * j; for (const m of ["r", "l"]) sortie.glisse[m][c] = A.glisse[m][c] * (1 - k) + B.glisse[m][c] * k; }
    for (const m of ["r", "l"]) sortie.porte[m] = A.porte[m] * (1 - k) + B.porte[m] * k;
    sortie.sol = (A.sol ?? 1) * (1 - k) + (B.sol ?? 1) * k; return sortie;
  }
  // le haut du corps quand il marche ou qu'il court (les jambes : js/pirate-pas.js). La phase : 0, le pied gauche se pose.
  const mar = sq.marche;
  function pas(k, r) { // k : la force de la marche, r : la part de course
    const p = mar.phase * TAU, am = 0.35 + 0.65 * mar.amp, sp = lisse((vit - 5) / 2.8), m = (a, b) => (a + (b - a) * r) * k * am, co = Math.cos(p - 0.25 * r), si = Math.sin(p), c2 = Math.cos(p - 0.45 * r), penche = m(3.2, 10) + 5 * sp * k;
    ajoute("pelvis", 0, 1, 0, -m(5.5, 7.5) * co); ajoute("pelvis", 0, 0, 1, m(3.0, 3.6) * si); ajoute("pelvis", 1, 0, 0, penche * 0.42); ajoute("spine_01", 1, 0, 0, penche * 0.34 + m(0.7, 1.5) * Math.cos(2 * p - 0.6)); ajoute("spine_02", 1, 0, 0, penche * 0.24);
    ajoute("spine_01", 0, 0, 1, -m(2.6, 3.0) * si); ajoute("spine_02", 0, 1, 0, m(5.5, 9) * co); ajoute("spine_03", 0, 1, 0, m(5, 9) * c2); ajoute("spine_03", 0, 0, 1, m(1.0, 1.6) * Math.sin(p - 0.5));
    // la tête reste tranquille : elle défait ce que le dos ajoute
    ajoute("neck_01", 0, 1, 0, -m(2.0, 4.4) * c2); ajoute("head", 0, 1, 0, -m(2.8, 6) * c2); ajoute("neck_01", 1, 0, 0, -penche * 0.30 + m(0.8, 1.4) * Math.cos(2 * p)); ajoute("head", 1, 0, 0, -penche * 0.52); ajoute("head", 0, 0, 1, -m(0.9, 1.2) * Math.sin(p - 0.5));
    const libre = fam === "poing" || nomBase === "croises" ? 1 : fam === "hampe" || fam === "long" ? 0.34 : 0.58 + 0.27 * r;
    for (const [c, s, l] of [["l", 1, 1], ["r", -1, libre]]) { // chaque bras part avec la jambe d'en face ; l'avant-bras suit avec un temps de retard, et se ferme devant
      const av = -s * Math.cos(p - 0.30 * r - 0.12), av2 = (1 - s * Math.cos(p - 0.75)) / 2; ajoute(`clavicle_${c}`, 0, 1, 0, -s * m(1.5, 5) * av * l); ajoute(`upperarm_${c}`, 1, 0, 0, l * (-m(17, 41) * av - 7 * sp * k + m(3, 8))); ajoute(`upperarm_${c}`, 0, 0, 1, -s * m(0, 7) * Math.max(0, av) * l); ajoute(`lowerarm_${c}`, 1, 0, 0, l * (m(-3, 13) - m(15, 34) * lisse(av2))); ajoute(`hand_${c}`, 1, 0, 0, l * m(5, 4) * Math.cos(p - 1.4) * s);
    }
    cour.racine[0] += m(0.021, 0.010) * si; cour.racine[1] += k * mar.h;
  }
  // les tissus et les cheveux : un ressort qui les ramène vers le bas, et le vent de la course
  const ressorts = [["pan_l", 44, 5.6, 1, 28, 4], ["pan_r", 44, 5.6, 1, 28, 4], ["dos_l", 38, 5.0, 1, 38, 7], ["dos_r", 38, 5.0, 1, 38, 7], ["pan2_l", 32, 4.4, 0.7, 26, 4], ["pan2_r", 32, 4.4, 0.7, 26, 4], ["dos2_l", 28, 4.0, 0.7, 34, 7], ["dos2_r", 28, 4.0, 0.7, 34, 7], ["cape", 26, 4.6, 0.7, 30, 8], ["cape2", 22, 3.8, 0.8, 34, 7], ["cape3", 20, 3.4, 0.8, 36, 7], ["barbe", 60, 7, 0.5, 14, 3], ["barbe2", 46, 5.4, 0.6, 18, 4], ["cheveux", 48, 6, 0.6, 16, 5], ["cheveux2", 36, 4.8, 0.7, 24, 6]].filter(([os]) => ix[os] !== undefined).map(([os, raideur, frein, poids, maxi, vent]) => ({ i: ix[os], os, raideur, frein, poids, maxi, prise: vent, pan: /^(pan|dos)_/.test(os) ? [`thigh_${os.slice(-1)}`, os.startsWith("pan") ? 1 : -1] : null, a: 0, b: 0, c: 0, va: 0, vb: 0, x: 0, z: 0, pret: false }));
  for (const [c, d] of [["cape2", "dos_"], ["cape3", "dos2_"]]) { const r = ressorts.find((x) => x.os === c); if (r && P.manteau === "long") r.dessus = ressorts.filter((x) => x.os.startsWith(d)); }
  function tissus(dt) {
    for (const r of ressorts) {
      const p = sq.parents[r.i], q = Array.from(sq.Q.subarray(4 * p, 4 * p + 4)), h = tourneQ(invQ(q), [0, -1, 0]), couche = cour.sol < 0.5 ? 0.15 : 1; // le bas, vu par l'os qui les porte
      const ba = Math.atan2(-h[2], -h[1]) / RAD * r.poids * couche * (r.pan ? 0.3 : 1), bb = Math.atan2(h[0], -h[1]) / RAD * r.poids * couche, P3 = sq.T, X = P3[3 * r.i], Z = P3[3 * r.i + 2];
      // la cuisse qui avance pousse le pan de devant ; celle qui recule, le pan de derrière
      let cuisse = 0, ecart = 0; if (r.pan) { const t = ix[r.pan[0]], d = tourneQ(invQ(q), tourneQ(Array.from(sq.Q.subarray(4 * t, 4 * t + 4)), [0, -1, 0])), a = Math.atan2(-d[2], -d[1]) / RAD; cuisse = a * (a * r.pan[1] < 0 ? 0.90 : 0.28); ecart = Math.atan2(d[0], -d[1]) / RAD * 0.8; }
      const vent = Math.min(3.9, vit * 0.47) * r.prise, brise = 1.3 * Math.sin(temps * 1.7 + r.i) + 0.8 * Math.sin(temps * 2.9 + r.i * 2.1); if (!r.pret) { r.x = X; r.z = Z; r.a = ba; r.b = bb; r.pret = true; }
      const ax = (X - r.x) / Math.max(dt, 1e-3), az = (Z - r.z) / Math.max(dt, 1e-3); r.x = X; r.z = Z;
      const ca = ba + vent + brise * 0.6 + Math.max(-14, Math.min(14, az * 7)) + Math.max(-16, Math.min(16, elan[1] * 1.1)), cb = bb + brise * 0.4 - Math.max(-14, Math.min(14, ax * 7)) - Math.max(-14, Math.min(14, elan[0] * 1.0)), /* (elan : il démarre, il freine, il tourne) */ pas_ = Math.min(dt, 0.05); for (let e = 0; e < 2; e++) { const d = pas_ / 2; r.va += ((ca - r.a) * r.raideur - r.va * r.frein * 2) * d; r.vb += ((cb - r.b) * r.raideur - r.vb * r.frein * 2) * d; r.a += r.va * d; r.b += r.vb * d; }
      const l = (v) => Math.max(-r.maxi, Math.min(r.maxi, v)); r.a = l(r.a); r.b = l(r.b); if (r.dessus) { let m = -9; for (const d of r.dessus) m = Math.max(m, d.a + d.c); if (r.a < m) { r.a = m; r.va = Math.max(r.va, 0); } } /* (la cape reste derrière les pans du manteau) */ r.c = cuisse; const w = mulQ(axe(1, 0, 0, r.a + cuisse), axe(0, 0, 1, r.b + ecart)); for (let c = 0; c < 4; c++) sq.q[4 * r.i + c] = w[c];
    }
  }
  const reste = { q: base.q.slice(), racine: [0, 0, 0], glisse: { r: [0, 0, 0], l: [0, 0, 0] }, porte: { r: 0, l: 0 }, sol: 1 };
  function animer(t, dt) {
    temps = t; vit = vers(vit, vitVoulue, 13, dt); if (vit < 0.02 && !vitVoulue) vit = 0; cour.saut = 0; const vx0 = mar.vx, vz0 = mar.vz, auSol = !(jeu.on && (jeu.airV || jeu.planeV || jeu.fileV || jeu.nageV)) && !bond.air;
    mar.avancer(dt, { v: vit, voulue: vitVoulue, angle: jeu.angleM, sol: auSol, vif: Boolean(geste) && !geste.boucle, monde, libre: jeu.rameV > 0 || (geste && (geste.entier || geste.nom === "assis" || geste.nom === "prie")) }); if (monde) monde = [0, 0, 0]; if (dt > 0) { const q = 1 - Math.exp(-10 * dt); elan[0] += ((mar.vx - vx0) / dt - elan[0]) * q; elan[1] += ((mar.vz - vz0) / dt - elan[1]) * q; }
    const k = lisse(mar.k), r = lisse((vit - 1.8) / 2.4);
    // 1. la pose, ou la marche
    melange(base, r > 0 ? melange(debout, course, r, reste) : debout, k, cour); if (k > 0) pas(k, r); mar.k0 = mar.k;
    { const h = Math.min(dt, 0.05), w = 11, A = Math.max(-19, Math.min(18, elan[1] * 0.44)) * (auSol ? 1 : 0.35), B = Math.max(-15, Math.min(15, -elan[0] * 0.38)) * (auSol ? 1 : 0.35); for (let e = 0; e < 2; e++) { const d = h / 2; bascule.va += ((A - bascule.a) * w * w - 1.15 * w * bascule.va) * d; bascule.vb += ((B - bascule.b) * w * w - 1.15 * w * bascule.vb) * d; bascule.a += bascule.va * d; bascule.b += bascule.vb * d; }
      const a = bascule.a, b = bascule.b; if (Math.abs(a) + Math.abs(b) > 0.15) { ajoute("pelvis", 1, 0, 0, a * 0.42); ajoute("spine_01", 1, 0, 0, a * 0.38); ajoute("spine_02", 1, 0, 0, a * 0.20); ajoute("pelvis", 0, 0, 1, b * 0.45); ajoute("spine_01", 0, 0, 1, b * 0.40); ajoute("neck_01", 1, 0, 0, -a * 0.30); ajoute("head", 1, 0, 0, -a * 0.38); ajoute("head", 0, 0, 1, -b * 0.65); cour.racine[2] -= a * 0.0022 * (1 - k * 0.5);
        const f = Math.max(0, -a - 4) / 12; if (f > 0) { ajoute("upperarm_l", 0, 0, 1, 26 * f); ajoute("upperarm_l", 1, 0, 0, -22 * f); ajoute("lowerarm_l", 1, 0, 0, -18 * f); if (fam !== "hampe" && fam !== "long") { ajoute("upperarm_r", 0, 0, 1, -16 * f); ajoute("upperarm_r", 1, 0, 0, -12 * f); } } } }
    // 2. la vie : le souffle, le poids du corps, le regard
    effort = Math.max(0, Math.min(1, effort + dt * (vit > 4.5 ? 0.10 : vit > 2.4 ? 0.02 : -0.085))); souffle += dt * (1.9 + 2.9 * effort); const s = Math.sin(souffle + graine) * (1 + 2.0 * effort), calme = 1 - k * 0.7; ajoute("spine_02", 1, 0, 0, -0.9 * s * calme); ajoute("spine_03", 1, 0, 0, -1.3 * s * calme); ajoute("clavicle_l", 0, 0, 1, 1.4 * s * calme); ajoute("clavicle_r", 0, 0, 1, -1.4 * s * calme); ajoute("neck_01", 1, 0, 0, 1.2 * s * calme); ajoute("upperarm_l", 0, 0, 1, 1.1 * Math.sin(t * 1.1 + graine) * calme); ajoute("lowerarm_r", 1, 0, 0, 1.2 * Math.sin(t * 1.3 + graine * 2) * calme * (fam === "hampe" || fam === "long" ? 0 : 1));
    // le poids passe d'une jambe sur l'autre : le bassin glisse et penche, les pieds restent plantés
    if (t > poids.t) { poids.t = t + 3.5 + 5.5 * alea(); poids.v = alea() < 0.3 ? 0 : (alea() < 0.5 ? -1 : 1) * (0.55 + 0.45 * alea()); } poids.k = vers(poids.k, geste || nomBase === "salut" ? 0 : poids.v, 1.5, dt); { const w = lisse(Math.abs(poids.k)) * Math.sign(poids.k) * (1 - k); if (Math.abs(w) > 1e-3) { cour.racine[0] += 0.030 * w; cour.racine[1] -= 0.007 * Math.abs(w); ajoute("pelvis", 0, 0, 1, 2.6 * w); ajoute("pelvis", 0, 1, 0, 2.2 * w); ajoute("spine_01", 0, 0, 1, -2.6 * w); ajoute("spine_02", 0, 0, 1, -1.2 * w); ajoute("spine_03", 0, 1, 0, -1.6 * w); ajoute("neck_01", 0, 0, 1, 0.8 * w); } }
    // le regard : les yeux sautent d'un point à l'autre, la tête suit, les épaules à peine
    if (t < oeil_.jusqua) { oeil_.x = oeil_.vx; oeil_.y = oeil_.vy; oeil_.t = t + 0.6; } else if (t > oeil_.t) { oeil_.t = t + 0.7 + 3.2 * alea() ** 1.6; const loin = alea() < 0.24, g = (alea() + alea() - 1) * (loin ? 46 : 15); oeil_.x = g * (jeu.on ? 0.45 : 1); oeil_.y = (alea() - 0.5) * (loin ? 14 : 7); }
    { const pl = 1 - 0.75 * k; oeil_.a = vers(oeil_.a, oeil_.x * 0.62 * pl, 4.2, dt); oeil_.b = vers(oeil_.b, oeil_.y * 0.55 * pl, 4.2, dt); ajoute("head", 0, 1, 0, oeil_.a * 0.66); ajoute("neck_01", 0, 1, 0, oeil_.a * 0.24); ajoute("spine_03", 0, 1, 0, oeil_.a * 0.10); ajoute("head", 1, 0, 0, -oeil_.b); const q = 1 - Math.exp(-38 * dt); sq.regard[0] += (Math.max(-26, Math.min(26, oeil_.x - oeil_.a)) - sq.regard[0]) * q; sq.regard[1] += (Math.max(-16, Math.min(16, oeil_.y - oeil_.b)) - sq.regard[1]) * q; }
    // de temps en temps, un petit geste à lui (jamais dans une partie)
    if (!jeu.on && !geste && k === 0) { if (!prochain) prochain = t + 6 + 6 * alea(); else if (t > prochain) { prochain = t + 11 + 11 * alea(); const l = MANIES.filter((g) => g !== derniere); derniere = l[Math.floor(alea() * l.length)]; if (derniere) lancer(derniere); } } else if (k > 0) prochain = 0;
    if (nomBase === "salut" && k < 1) { const w = Math.sin(t * 6.2) * 17 * (0.55 + 0.45 * Math.sin(t * 0.9)); ajoute("lowerarm_l", 0, 0, 1, w * (1 - k)); ajoute("hand_l", 0, 0, 1, w * 0.45 * (1 - k)); }
    // (dans le jeu : l'air, la voile, et les jambes qui vont où il court pendant que le buste vise)
    if (jeu.on) {
      const plage = (p, k) => { const P = { ...p, sol: 0 }; melange(cour, P, lisse(k), cour); };
      jeu.air = vers(jeu.air, jeu.airV, jeu.airV ? 16 : 20, dt); jeu.plane = vers(jeu.plane, jeu.planeV, 8, dt); jeu.file = vers(jeu.file, jeu.fileV, 18, dt); jeu.angle = vers(jeu.angle, jeu.angleV, 11, dt); jeu.haut = vers(jeu.haut, jeu.hautV, 14, dt); jeu.penche = vers(jeu.penche, jeu.pencheV, 7, dt); jeu.roule = vers(jeu.roule, jeu.rouleV, 7, dt);
      if (Math.abs(jeu.penche) + Math.abs(jeu.roule) > 0.2) { const c = 1 - jeu.plane, a = jeu.penche * c, b = jeu.roule * c; ajoute("spine_01", 1, 0, 0, a * 0.5); ajoute("pelvis", 1, 0, 0, a * 0.5); ajoute("pelvis", 0, 0, 1, b * 0.6); ajoute("spine_01", 0, 0, 1, b * 0.4); ajoute("head", 1, 0, 0, -a * 0.6); ajoute("head", 0, 0, 1, -b * 0.7); }
      if (jeu.air > 0.01) {
        jeu.vyL = vers(jeu.vyL, jeu.vy, 11, dt); const v = jeu.vyL, M_ = jeu.meneur, F_ = jeu.foulee, haut_ = F_ > 0.02 ? melange(AIRS.groupe(), AIRS.foulee(M_), F_, tampon5) : AIRS.groupe(), [A, B, w] = v > 2 ? [AIRS.elance(M_), haut_, (8 - v) / 6] : v > -6.5 ? [haut_, AIRS.descend(M_), (2 - v) / 8.5] : [AIRS.descend(M_), AIRS.tombe(), (-10 - v) / 8]; plage(melange(A, B, lisse(w), tampon2), jeu.air);
        // rien n'est jamais immobile : les jambes pédalent, le bras cherche l'équilibre, de plus en plus fort s'il tombe de haut
        const K = jeu.air * (1 - jeu.plane) * (1 - jeu.file), f = 0.55 + lisse((-v - 8) / 12) * 1.5, u = t * (5.2 + f * 2.2); ajoute("thigh_l", 1, 0, 0, 7 * f * K * Math.sin(u)); ajoute("thigh_r", 1, 0, 0, -7 * f * K * Math.sin(u)); ajoute("calf_l", 1, 0, 0, 8 * f * K * Math.sin(u - 1.1)); ajoute("calf_r", 1, 0, 0, -8 * f * K * Math.sin(u - 1.1)); ajoute("upperarm_l", 0, 0, 1, 10 * f * K * Math.sin(u * 0.8 + 0.6)); ajoute("upperarm_l", 1, 0, 0, 12 * f * K * Math.cos(u * 0.8 + 0.6)); ajoute("upperarm_r", 0, 0, 1, -5 * f * K * Math.sin(u * 0.8)); ajoute("spine_02", 0, 1, 0, 4 * f * K * Math.sin(u * 0.5));
      } else jeu.vyL = jeu.vy;
      // le saut périlleux : il se met en boule, et tout le corps fait un tour
      if (jeu.tour > 0) { const b = lisse(Math.min(jeu.tour / 0.22, (1 - jeu.tour) / 0.30)) * (jeu.tourY ? 0.35 : 0.95); plage(AIRS.boule(), b); const a = 360 * (jeu.tour < 1 ? jeu.tour - Math.sin(TAU * jeu.tour) / TAU * 0.55 : 0); if (jeu.tourY) ajoute("pelvis", 0, 1, 0, a); else met(ix.pelvis, mulQ(axe(jeu.tourX, 0, jeu.tourZ, a), lire(cour.q, ix.pelvis))); }
      if (jeu.plane > 0.01) plage(AIRS.plane(), jeu.plane); if (jeu.file > 0.01) plage(AIRS.file(), jeu.file);
      jeu.rame = vers(jeu.rame, jeu.rameV, 7, dt); if (jeu.rame > 0.01) { jeu.rameS = vers(jeu.rameS, jeu.rameC, 8, dt); const w = (jeu.rameS + 1) / 2, P = w > 0.985 ? rame("l", jeu.rameU, jeu.rameE) : w < 0.015 ? rame("r", jeu.rameU, jeu.rameE) : melange(rame("r", jeu.rameU, jeu.rameE), rame("l", jeu.rameU, jeu.rameE), lisse(w), tampon2); melange(cour, { ...P, sol: 1 }, lisse(jeu.rame), cour); }
      jeu.nage = vers(jeu.nage, jeu.nageV, 6, dt); if (jeu.nage > 0.01) { jeu.brasse = (jeu.brasse + dt * (0.55 + 0.50 * jeu.elanN)) % 1; const u = jeu.brasse, [A, B, w] = u < 0.32 ? [AIRS.n1(), AIRS.n2(), u / 0.32] : u < 0.55 ? [AIRS.n2(), AIRS.n3(), (u - 0.32) / 0.23] : u < 0.80 ? [AIRS.n3(), AIRS.n1(), (u - 0.55) / 0.25] : [AIRS.n1(), AIRS.n1(), 0]; plage(melange(A, B, lisse(w), tampon3), jeu.nage); }
      if (Math.abs(jeu.angle) > 0.5) { const a = jeu.angle * k * (1 - jeu.plane) * 0.72; ajoute("pelvis", 0, 1, 0, a); ajoute("spine_01", 0, 1, 0, -a * 0.36); ajoute("spine_02", 0, 1, 0, -a * 0.36); ajoute("spine_03", 0, 1, 0, -a * 0.26); }
      if (Math.abs(jeu.haut) > 0.5) { const h = -jeu.haut * (1 - jeu.plane) * (1 - jeu.file); ajoute("spine_02", 1, 0, 0, h * 0.22); ajoute("spine_03", 1, 0, 0, h * 0.22); ajoute("head", 1, 0, 0, h * 0.30); }
    }
    // un saut sans la physique du jeu : il se ramasse, il s'élance, il retombe
    if (bond.on) {
      bond.t += dt; const u = bond.t / bond.d, g = 11.5, v0 = Math.sqrt(2 * g * bond.h); if (bond.t < 0) { mar.ecraseV -= dt * 11; } else if (u < 1) { if (!bond.air) { bond.air = true; envol(); mar.ecraseV = 1.2; } const v = v0 - g * bond.t, y = v0 * bond.t - 0.5 * g * bond.t * bond.t; bond.k = vers(bond.k, 1, 17, dt); bond.y = y; const vj = v * 2.1, M_ = jeu.meneur, F_ = jeu.foulee, haut_ = F_ > 0.02 ? melange(AIRS.groupe(), AIRS.foulee(M_), F_, tampon5) : AIRS.groupe(), [A, B, w] = vj > 2 ? [AIRS.elance(M_), haut_, (8 - vj) / 6] : [haut_, AIRS.descend(M_), (2 - vj) / 8.5]; melange(cour, { ...melange(A, B, lisse(w), tampon2), sol: 0 }, lisse(bond.k), cour); cour.saut += y; }
      else { bond.on = bond.air = false; bond.y = 0; mar.atterrir(v0 * 1.7, jeu.meneur); }
    } else if (bond.k > 0.01) { bond.k = vers(bond.k, 0, 14, dt); melange(cour, { ...AIRS.descend(jeu.meneur), sol: 1 }, lisse(bond.k) * 0.8, cour); } else bond.k = 0;
    // 3. le geste
    if (geste) {
      geste.t += dt * geste.vite; const l = geste.cles; while (geste.i < l.length && geste.t >= l[geste.i][0]) { geste.de = geste.vers(geste.i); geste.i++; }
      if (geste.i >= l.length && geste.boucle) { geste.t %= l[l.length - 1][0]; geste.depart = geste.de = geste.vers(l.length - 1); geste.i = 0; }
      if (geste.i >= l.length) geste = null;
      else { const t0 = geste.i ? l[geste.i - 1][0] : 0, u = lisse((geste.t - t0) / Math.max(1e-3, l[geste.i][0] - t0)), A = geste.i ? geste.de : geste.depart, B = geste.vers(geste.i), bloque = geste.entier ? 1 : 1 - k, f = (i) => (JAMBES.has(i) || i === ix.pelvis ? bloque : 1); const M = melange(A === "base" ? cour : A, B === "base" ? cour : B, u, tampon); melange(cour, M, 1, cour, f); const s0 = geste.i ? l[geste.i - 1][2]?.saut || 0 : 0, s1 = l[geste.i][2]?.saut || 0; cour.saut += s0 + (s1 - s0) * Math.sin((u * PI) / 2); }
    }
    sq.q.set(cour.q); for (let c = 0; c < 3; c++) sq.racine[c] = cour.racine[c]; for (const m of ["r", "l"]) { sq.porte[m] = lisse(cour.porte[m]); for (let c = 0; c < 3; c++) sq.glisse[m][c] = cour.glisse[m][c]; } sq.sol = cour.sol * (1 - mar.k); sq.saut = cour.saut + mar.k * sq.semelle; sq.frais = true;
    // 4. les tissus suivent le corps tel qu'il est maintenant (les os d'un pas plus tôt suffisent)
    if (!dt) { sq.calculer(); sq.frais = true; sq.q.set(cour.q); for (const x of ressorts) x.pret = false; } tissus(dt);
  }
  const tampon5 = { q: base.q.slice(), racine: [0, 0, 0], glisse: { r: [0, 0, 0], l: [0, 0, 0] }, porte: { r: 0, l: 0 }, sol: 1 };
  const tampon4 = Object.fromEntries(["l", "r"].map((c) => [c, { q: base.q.slice(), racine: [0, 0, 0], glisse: { r: [0, 0, 0], l: [0, 0, 0] }, porte: { r: 0, l: 0 }, sol: 1 }]));
  const tampon3 = { q: base.q.slice(), racine: [0, 0, 0], glisse: { r: [0, 0, 0], l: [0, 0, 0] }, porte: { r: 0, l: 0 }, sol: 1 };
  const tampon2 = { q: base.q.slice(), racine: [0, 0, 0], glisse: { r: [0, 0, 0], l: [0, 0, 0] }, porte: { r: 0, l: 0 }, sol: 1 };
  const tampon = { q: base.q.slice(), racine: [0, 0, 0], glisse: { r: [0, 0, 0], l: [0, 0, 0] }, porte: { r: 0, l: 0 }, sol: 1 };
  function lancer(nom, { vite = 1, boucle = false } = {}) {
      const cles = (nom === "frappe" ? GESTES[fam] : GESTES[nom])?.(); if (!cles) return 0;
      const g = { nom, cles, t: 0, i: 0, vite, boucle, depart: copie(), entier: nom === "tombe" || nom === "releve" }; const bouts = cles.map(([, p, o]) => (typeof p === "string" ? p : { ...p, sol: o?.sol ?? 1 }));
      g.vers = (i) => { let j = i; while (bouts[j] === "tenir") j--; return bouts[j]; }; geste = g; const fin = cles[cles.length - 1][0]; return fin > 1e6 ? cles[cles.length - 2][0] / vite : fin / vite;
  }
  // il quitte le sol : la jambe qui était en l'air passe devant ; s'il court, il fait une grande enjambée
  function envol() { const gauche = mar.phase < mar.D; jeu.meneur = mar.k > 0.4 ? (gauche ? "r" : "l") : "l"; jeu.foulee = lisse((vit - 3.2) / 2.6); }
  return {
    famille: fam, animer, allure(v) { vitVoulue = Math.max(0, v); }, get vitesse() { return vit; }, get occupe() { return geste ? geste.nom : ""; },
    // ce que son corps a parcouru dans le monde depuis la dernière image (vu par lui, en mètres et en radians) : ses pieds restent plantés
    deplace(dx, dz, dc) { if (!monde) monde = [0, 0, 0]; monde[0] += dx; monde[1] += dz; monde[2] += dc; },
    // où il regarde, un moment (en degrés : x vers sa gauche, y vers le haut)
    regarder(x, y, duree = 1.6) { oeil_.vx = Math.max(-62, Math.min(62, x)); oeil_.vy = Math.max(-26, Math.min(26, y)); oeil_.jusqua = temps + duree; },
    pas: mar,
    // un geste : "frappe" (avec son arme), "touche" (il encaisse), "tombe" (il reste au sol), "releve", "fete" ; vite : sa vitesse
    jouer: (nom, o) => lancer(nom, o),
    arreter() { geste = null; },
    // un saut sur place ou en courant, sans la physique du jeu (l'éditeur) : hauteur en mètres, durée en secondes
    sauter(h = 0.62) { if (bond.on) return 0; bond.on = true; bond.t = -0.16; bond.h = h; bond.d = 2 * Math.sqrt((2 * h) / 11.5); return bond.d + 0.5; },
    // pour le jeu : air et plane (de 0 à 1), vy (il monte ou il tombe), angle (où vont ses jambes, en degrés), haut (où il regarde)
    bouger({ air = 0, plane = 0, file = 0, vy = 0, angle = 0, haut = 0, penche = 0, roule = 0, nage = 0, elanNage = 0, rame = 0, rameU = 0, rameC = 1, rameE = 0, tour = 0, tourX = 1, tourZ = 0, tourY = false } = {}) { let a = ((angle + 180) % 360 + 360) % 360 - 180; jeu.angleM = a; if (Math.abs(a) > 105) a -= Math.sign(a) * 180; if (air && !jeu.airV) envol(); else if (!air && jeu.airV && !plane && !file && !nage) mar.atterrir(Math.abs(jeu.vyL), jeu.meneur); Object.assign(jeu, { on: true, tour, tourX, tourZ, tourY, rameV: rame, rameU, rameC, rameE, nageV: nage, elanN: elanNage, airV: air, planeV: plane, fileV: file, vy, angleV: Math.max(-75, Math.min(75, a)), hautV: Math.max(-55, Math.min(55, haut)), pencheV: Math.max(-16, Math.min(20, penche)), rouleV: Math.max(-16, Math.min(16, roule)) }); },
  };
}
