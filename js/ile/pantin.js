// LE CORPS MOU : quand un pirate est soufflé ou tombe, ses articulations deviennent des points reliés par des tiges.
// La gravité, le sol, les murs et l'eau font le reste ; on relit ensuite les points pour tourner les os du squelette.
import { THREE, borne } from "./outils.js";

const hyp = Math.hypot, G = 21;
const moins = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], croix = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], unite = (a) => { const l = hyp(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const mulQ = (a, b) => [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] + a[1] * b[3] + a[2] * b[0] - a[0] * b[2], a[3] * b[2] + a[2] * b[3] + a[0] * b[1] - a[1] * b[0], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]], invQ = (a) => [-a[0], -a[1], -a[2], a[3]];
const tourneQ = (q, v) => { const [x, y, z, w] = q, a = 2 * (y * v[2] - z * v[1]), b = 2 * (z * v[0] - x * v[2]), c = 2 * (x * v[1] - y * v[0]); return [v[0] + w * a + y * c - z * b, v[1] + w * b + z * a - x * c, v[2] + w * c + x * b - y * a]; };
const normQ = (q) => { const l = hyp(q[0], q[1], q[2], q[3]) || 1; return [q[0] / l, q[1] / l, q[2] / l, q[3] / l]; }, melQ = (a, b, t) => { const s = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3] < 0 ? -t : t; return normQ([a[0] * (1 - t) + b[0] * s, a[1] * (1 - t) + b[1] * s, a[2] * (1 - t) + b[2] * s, a[3] * (1 - t) + b[3] * s]); };
const entre = (a, b) => { const d = dot(a, b); if (d < -0.9999) { const p = unite(croix(a, Math.abs(a[0]) < 0.8 ? [1, 0, 0] : [0, 1, 0])); return [p[0], p[1], p[2], 0]; } const c = croix(a, b); return normQ([c[0], c[1], c[2], 1 + d]); };
const M4 = new THREE.Matrix4(), QT = new THREE.Quaternion(), inverse = new THREE.Matrix4();
const cadre = (X, Y) => { const x = unite(X), z = unite(croix(x, Y)), y = croix(z, x); M4.set(x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, 0, 0, 0, 1); QT.setFromRotationMatrix(M4); return [QT.x, QT.y, QT.z, QT.w]; };

// les points : les articulations, plus le sommet du crâne
const PTS = ["pelvis", "spine_03", "head", "upperarm_l", "lowerarm_l", "hand_l", "upperarm_r", "lowerarm_r", "hand_r", "thigh_l", "calf_l", "foot_l", "thigh_r", "calf_r", "foot_r", "ball_l", "ball_r"], CRANE = 17, N = 18;
const RAYON = [0.15, 0.17, 0.12, 0.10, 0.06, 0.05, 0.10, 0.06, 0.05, 0.12, 0.075, 0.07, 0.12, 0.075, 0.07, 0.05, 0.05, 0.12], LEGER = [0.45, 0.45, 0.7, 0.6, 1, 1.3, 0.6, 1, 1.3, 0.55, 0.9, 1.1, 0.55, 0.9, 1.1, 1.3, 1.3, 0.8];
const TRONC = [0, 1, 3, 6, 9, 12];

export class Pantin {
  // p : le pirate ; pousse : ce qui l'a soufflé ; vivant : il se reprendra en touchant le sol
  constructor(p, { pousse = [0, 0, 0], vivant = false } = {}) {
    const sq = p.u.squelette, corps = p.fig.children[0]; Object.assign(this, { p, sq, corps, vivant, age: 0, w: vivant ? 0 : 0.6, calme: 0, dort: false, pose_: 0 }); p.fig.updateMatrixWorld(true); const k = this.k = p.k, m = corps.matrixWorld.elements, le = sq.leve || 0;
    this.ref = PTS.map((n) => { const i = 3 * sq.ix[n]; return [sq.T[i], sq.T[i + 1] + le, sq.T[i + 2]]; }); const ih = sq.ix.head, qh = [0, 1, 2, 3].map((c) => sq.Q[4 * ih + c]), haut = tourneQ(qh, [0, 0.24, 0.02]); this.ref.push([0, 1, 2].map((c) => this.ref[2][c] + haut[c])); this.Q0 = Float32Array.from(sq.Q);
    this.x = new Float64Array(N * 3); this.a = new Float64Array(N * 3); const f = hyp(...pousse), dir = f > 0.1 ? pousse.map((v) => v / f) : [0, 0, 0], h = 1 / 120, tour = Math.min(vivant ? 5.5 : 9, f * (vivant ? 0.32 : 0.42)), al = () => Math.random() - 0.5, vrille = al() * tour;
    for (let i = 0; i < N; i++) { const [x, y, z] = this.ref[i], X = m[0] * x + m[4] * y + m[8] * z + m[12], Y = m[1] * x + m[5] * y + m[9] * z + m[13], Z = m[2] * x + m[6] * y + m[10] * z + m[14], b = (y - 0.95) * 1.1, vx = p.vx + dir[0] * tour * b + z * vrille + al() * 1.6, vy = p.vy + al() * 1.2, vz = p.vz + dir[2] * tour * b - x * vrille + al() * 1.6; this.x.set([X, Y, Z], i * 3); this.a.set([X - vx * h, Y - vy * h, Z - vz * h], i * 3); } this.h = h;
    const d = (i, j) => hyp(this.x[3 * i] - this.x[3 * j], this.x[3 * i + 1] - this.x[3 * j + 1], this.x[3 * i + 2] - this.x[3 * j + 2]); this.L = [];
    for (let a = 0; a < TRONC.length; a++) for (let b = a + 1; b < TRONC.length; b++) this.L.push([TRONC[a], TRONC[b], d(TRONC[a], TRONC[b]), 1, 0]);
    for (const [i, j] of [[1, 2], [2, CRANE], [3, 4], [4, 5], [6, 7], [7, 8], [9, 10], [10, 11], [12, 13], [13, 14], [11, 15], [14, 16]]) this.L.push([i, j, d(i, j), 1, 0]); for (const [i, j] of [[2, 3], [2, 6], [10, 15], [13, 16]]) this.L.push([i, j, d(i, j), 0.35, 0]);
    // ce qui ne doit pas se replier
    const r = (i, j, l) => hyp(...moins(this.ref[i], this.ref[j])) * k * l; for (const [i, j, l] of [[CRANE, 1, r(CRANE, 1, 0.80)], [CRANE, 3, r(CRANE, 3, 0.62)], [CRANE, 6, r(CRANE, 6, 0.62)], [3, 5, 0.20 * k], [6, 8, 0.20 * k], [9, 11, 0.36 * k], [12, 14, 0.36 * k], [10, 13, 0.14 * k], [11, 14, 0.13 * k], [4, 1, 0.21 * k], [7, 1, 0.21 * k], [5, 0, 0.17 * k], [8, 0, 0.17 * k], [10, 1, 0.34 * k], [13, 1, 0.34 * k]]) this.L.push([i, j, l, 1, 1]);
    this.bassin = this.x[1] - p.visY; this.pt = { x: 0, y: 0, z: 0 };
  }
  get centre() { return [this.x[0], this.x[1], this.x[2]]; }
  pas(h, eau, cible) {
    const { x, a, L, p, k } = this, M = p.jeu.monde, C = M.carte, r2 = (h / this.h); this.h = h; let vite = 0;
    for (let i = 0; i < N; i++) { const o = 3 * i, noye = eau - x[o + 1], d = noye > 0 ? Math.exp(-h * 3.4) : Math.exp(-h * 0.12), ay = noye > 0 ? -G + G * 1.12 * Math.min(1, noye / 0.22) : -G; for (let c = 0; c < 3; c++) { const v = (x[o + c] - a[o + c]) * r2 * d; a[o + c] = x[o + c]; x[o + c] += v + (c === 1 ? ay * h * h : 0); } }
    if (cible) { // vivant : le bassin suit le corps que le jeu déplace, et le dos cherche à se redresser
      const R = this.redresse || 0, f = Math.min(1, h * (4 + 26 * R * R)); for (let c = 0; c < 3; c++) { const dv = cible[c] - x[c]; for (const i of TRONC) { x[3 * i + c] += dv; a[3 * i + c] += dv * 0.6; } } x[3] += (x[0] - x[3]) * f; x[5] += (x[2] - x[5]) * f; x[4] += h * (1.0 + 5 * R); if (R > 0) { const e = Math.min(1, h * 22 * R); for (const [i, s] of [[11, 9], [14, 12]]) { x[3 * i] += (x[3 * s] - x[3 * i]) * e; x[3 * i + 2] += (x[3 * s + 2] - x[3 * i + 2]) * e; x[3 * i + 1] += (x[3 * s + 1] - 0.84 * k - x[3 * i + 1]) * e; } x[3 * CRANE] += (x[0] - x[3 * CRANE]) * e * 0.5; x[3 * CRANE + 2] += (x[2] - x[3 * CRANE + 2]) * e * 0.5; x[3 * CRANE + 1] += h * 6 * R; } }
    for (let t = 0; t < 6; t++) {
      for (const [i, j, l, f, mini] of L) { const o = 3 * i, q = 3 * j, dx = x[q] - x[o], dy = x[q + 1] - x[o + 1], dz = x[q + 2] - x[o + 2], d = hyp(dx, dy, dz) || 1e-6; if (mini && d >= l) continue; const wi = LEGER[i], wj = LEGER[j], s = (d - l) / d * f / (wi + wj); x[o] += dx * s * wi; x[o + 1] += dy * s * wi; x[o + 2] += dz * s * wi; x[q] -= dx * s * wj; x[q + 1] -= dy * s * wj; x[q + 2] -= dz * s * wj; }
      // genoux et coudes : ils ne plient que d'un côté
      const X = [x[27] - x[36], x[28] - x[37], x[29] - x[38]], Y = [x[3] - x[0], x[4] - x[1], x[5] - x[2]], F = unite(croix(X, Y)); for (const [h0, g, b, s] of [[9, 10, 11, 1], [12, 13, 14, 1], [3, 4, 5, -1], [6, 7, 8, -1]]) { let d = 0; for (let c = 0; c < 3; c++) d += (x[3 * g + c] - (x[3 * h0 + c] + x[3 * b + c]) * 0.5) * F[c]; d *= s; if (d < 0.012) { const e = (0.012 - d) * 0.5 * s; for (let c = 0; c < 3; c++) { x[3 * g + c] += F[c] * e; x[3 * h0 + c] -= F[c] * e * 0.3; x[3 * b + c] -= F[c] * e * 0.7; } } }
      // le sol
      for (let i = 0; i < N; i++) { const o = 3 * i, r = RAYON[i] * k, s = C.hauteur(x[o], x[o + 2]) + r; if (x[o + 1] < s) { x[o + 1] = s; const f = t === 5 ? 0.42 : 0; a[o] += (x[o] - a[o]) * f; a[o + 2] += (x[o + 2] - a[o + 2]) * f; if (a[o + 1] > s) a[o + 1] = s; else if (t === 5) a[o + 1] += (x[o + 1] - a[o + 1]) * 0.65; } }
    }
    // les murs, les troncs, les caisses
    const pt = this.pt; for (let i = 0; i < N; i++) { const o = 3 * i; pt.x = x[o]; pt.y = x[o + 1]; pt.z = x[o + 2]; if (M.repousser(pt, RAYON[i] * k)) { const n = M.n, f = 0.35; let vn = 0; x[o] = pt.x; x[o + 1] = pt.y; x[o + 2] = pt.z; for (let c = 0; c < 3; c++) vn += (x[o + c] - a[o + c]) * n[c]; if (vn < 0) for (let c = 0; c < 3; c++) a[o + c] += n[c] * vn; for (let c = 0; c < 3; c++) a[o + c] += (x[o + c] - a[o + c]) * f; } vite = Math.max(vite, hyp(x[o] - a[o], x[o + 1] - a[o + 1], x[o + 2] - a[o + 2]) / h); }
    this.vite = vite;
  }
  avancer(dt, eau) {
    if (dt <= 0) return; const p = this.p; this.age += dt; if (this.vivant) { const fini = (p.sol || p.eau > 0.8 || p.plane || p.elan > 0 || p.gele > 0) && this.age > 0.22 || this.age > 2.2; this.w = borne(this.w + (fini ? -dt / 0.34 : dt / 0.07)); if (this.w <= 0) return false; const H = Math.max(0, p.y - p.jeu.monde.sol(p.x, p.z, p.y, 0.3)), tb = p.sol ? 0 : (p.vy + Math.sqrt(p.vy * p.vy + 47 * H)) / 23.5; this.redresse = borne(1 - tb / 0.46); } else this.w = Math.min(1, this.w + dt / 0.05);
    if (this.dort) return true; const n = Math.max(1, Math.min(6, Math.round(dt * 120))), h = Math.min(dt / n, 1 / 60), c0 = this.vivant ? (this.c0 || [p.visX, p.visY + this.bassin, p.visZ]) : null, c1 = this.vivant ? [p.visX, p.visY + this.bassin, p.visZ] : null; for (let i = 1; i <= n; i++) this.pas(h, eau, c0 && c0.map((v, c) => v + (c1[c] - v) * i / n)); this.c0 = c1;
    this.calme = this.vite < 0.22 && this.age > 1 ? this.calme + dt : 0; if (!this.vivant && this.calme > 0.5) this.dort = true; return true;
  }
  // tourner les os pour qu'ils passent par les points
  poser() {
    const { sq, x, ref, Q0, corps, w } = this, { ix, parents, ordre, q, J } = sq; this.p.fig.updateMatrixWorld(true); const m = inverse.copy(corps.matrixWorld).invert().elements, P = []; for (let i = 0; i < N; i++) { const a = x[3 * i], b = x[3 * i + 1], c = x[3 * i + 2]; P.push([m[0] * a + m[4] * b + m[8] * c + m[12], m[1] * a + m[5] * b + m[9] * c + m[13], m[2] * a + m[6] * b + m[10] * c + m[14]]); }
    const D = new Map(), v = (A, i, j) => moins(A[j], A[i]), B = mulQ(cadre(v(P, 12, 9), v(P, 0, 1)), invQ(cadre(v(ref, 12, 9), v(ref, 0, 1)))), T = mulQ(cadre(v(P, 6, 3), v(P, 0, 1)), invQ(cadre(v(ref, 6, 3), v(ref, 0, 1)))), suit = (d, i, j) => mulQ(entre(unite(tourneQ(d, v(ref, i, j))), unite(v(P, i, j))), d), met = (n, d) => { if (ix[n] !== undefined) D.set(ix[n], d); };
    met("pelvis", B); met("spine_01", melQ(B, T, 0.35)); met("spine_02", melQ(B, T, 0.7)); met("spine_03", T); const te = suit(T, 2, CRANE); met("neck_01", melQ(T, te, 0.5)); met("head", te);
    for (const [c, e, k, h] of [["l", 3, 4, 5], ["r", 6, 7, 8]]) { const a = suit(T, e, k), b = suit(a, k, h); met(`clavicle_${c}`, T); met(`upperarm_${c}`, a); met(`lowerarm_${c}`, b); } for (const [c, h, g, f, o] of [["l", 9, 10, 11, 15], ["r", 12, 13, 14, 16]]) { const a = suit(B, h, g), b = suit(a, g, f), d = suit(b, f, o); met(`thigh_${c}`, a); met(`calf_${c}`, b); met(`foot_${c}`, d); }
    const Q = this.Qt ||= Array.from({ length: sq.n }, () => [0, 0, 0, 1]); for (const i of ordre) { const p = parents[i], d = D.get(i), o = 4 * i, anim = [q[o], q[o + 1], q[o + 2], q[o + 3]]; let loc = anim; if (d) { const g = mulQ(d, [Q0[o], Q0[o + 1], Q0[o + 2], Q0[o + 3]]); loc = p < 0 ? g : mulQ(invQ(Q[p]), g); if (w < 1) loc = melQ(anim, loc, w); loc = normQ(loc); for (let c = 0; c < 4; c++) q[o + c] = loc[c]; } Q[i] = p < 0 ? loc : mulQ(Q[p], loc); }
    const j = J[ix.pelvis]; for (let c = 0; c < 3; c++) sq.racine[c] += (P[0][c] - j[c] - sq.racine[c]) * w; sq.sol = (sq.sol ?? 1) * (1 - w); sq.saut *= 1 - w; sq.baisse *= 1 - w; if (w > 0.4) sq.pieds = null; sq.calculer();
  }
}
