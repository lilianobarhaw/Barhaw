// LES CAPES : un vrai tissu. Chaque cape est une grille de points qui pèsent, se tiennent entre eux, prennent le vent, glissent sur
// le dos, les bras et les jambes, traînent par terre et se gorgent d'eau. La carte graphique tend ensuite l'étoffe entre ces points,
// avec ses plis, son galon, son col roulé et ses accrocs.
import { THREE, borne, lisse, mix } from "./outils.js";

const NX = 13, NY = 13, N = NX * NY, MAX = 16, LX = NX + 2, RANG = NY + 3, hyp = Math.hypot, G = 24; // (la même pesanteur que les pirates)
const LONG = 1.20, LA0 = 0.77, LA1 = 0.50, large = (v) => LA0 + LA1 * Math.pow(v, 0.75); // au repos, en mètres : la longueur, et la largeur en haut puis en bas
// ================================================================ ce qui relie les points
const LA = [], LB = [], LL = [], LK = [];
{ const id = (i, j) => j * NX + i, du = (j) => large(j / (NY - 1)) / (NX - 1), dv = LONG / (NY - 1), lien = (a, b, l, k) => { LA.push(a); LB.push(b); LL.push(l); LK.push(k); };
  for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) {
    if (j) lien(id(i, j - 1), id(i, j), hyp(dv, (du(j) - du(j - 1)) * (i - (NX - 1) / 2)), 1); if (i && j) lien(id(i - 1, j), id(i, j), du(j), 1);
    if (i && j) { const b = (du(j) + du(j - 1)) / 2; lien(id(i - 1, j - 1), id(i, j), hyp(b, dv), 0.42); lien(id(i, j - 1), id(i - 1, j), hyp(b, dv), 0.42); }
    if (j > 1) lien(id(i, j - 2), id(i, j), dv * 2, 0.16); if (i > 1 && j) lien(id(i - 2, j), id(i, j), du(j) * 2, 0.10); } }
const A = Uint16Array.from(LA), B = Uint16Array.from(LB), L0 = Float64Array.from(LL), K0 = Float64Array.from(LK), NL = A.length, PORTEE = Float64Array.from({ length: N }, (_, n) => Math.floor(n / NX) * LONG / (NY - 1) * 1.02);
// où la cape s'attache, au repos : d'une épaule à l'autre en passant derrière la nuque (x, y, z). Ces places et ces rayons sont pris sur le corps
// trapu de l'atelier ; les repères du squelette (sq.rep) les amènent sur le vrai corps.
const COL = [[0.196, 1.478, 0.052], [0.158, 1.512, -0.012], [0.110, 1.546, -0.080], [0, 1.553, -0.116]], attache = (s) => { const d = s < 0.5 ? 1 : -1, q = (s < 0.5 ? s : 1 - s) * 6, i = Math.min(2, Math.floor(q)), f = q - i, p = (k) => COL[borne(k, 0, 3)], c = (k) => { const a = i ? p(i - 1)[k] : 2 * p(0)[k] - p(1)[k], b = p(i)[k], e = p(i + 1)[k], g = i < 2 ? p(i + 2)[k] : k === 0 ? -p(2)[0] : p(2)[k]; return 0.5 * (2 * b + (e - a) * f + (2 * a - 5 * b + 4 * e - g) * f * f + (3 * b - a - 3 * e + g) * f * f * f); }; return [c(0) * d, c(1), c(2)]; };
// le corps, vu par le tissu : des œufs pour le tronc et la tête, des boudins pour les bras et les jambes
const OEUFS = [["pelvis", 0, 0.93, -0.004, 0.185, 0.21, 0.145], ["spine_02", 0, 1.15, 0, 0.180, 0.20, 0.140], ["spine_03", 0, 1.35, 0.004, 0.200, 0.20, 0.155], ["head", 0, 1.74, 0.02, 0.150, 0.21, 0.160]];
const BOUDINS = [["clavicle_l", "upperarm_l", 0.090], ["clavicle_r", "upperarm_r", 0.090], ["upperarm_l", "lowerarm_l", 0.094], ["upperarm_r", "lowerarm_r", 0.094], ["lowerarm_l", "hand_l", 0.064], ["lowerarm_r", "hand_r", 0.064], ["thigh_l", "calf_l", 0.108], ["thigh_r", "calf_r", 0.108], ["calf_l", "foot_l", 0.082], ["calf_r", "foot_r", 0.082]];
const NE = OEUFS.length, NB = BOUDINS.length + 1;

const lin = (v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4), srgb = (h) => { const n = parseInt(String(h).slice(1), 16); return { r: lin((n >> 16) / 255), g: lin(((n >> 8) & 255) / 255), b: lin((n & 255) / 255) }; }; // (à la main : ailleurs sur le site, three.js ne convertit pas les couleurs)
class Cape {
  constructor(p, choix, place) {
    Object.assign(this, { p, place, x: new Float64Array(N * 3), a: new Float64Array(N * 3), ep: new Float64Array(NX * 3), em: new Float64Array(NX * 3), oeufs: new Float64Array(NE * 12), boudins: new Float64Array(NB * 7), nb: NB - 1, h: 1 / 120, r: null, eau: 0, graine: Math.random() * 40, neuf: true, saute: 0 });
    const c = srgb(choix.cape), l = c.r * 0.3 + c.g * 0.59 + c.b * 0.11; this.couleur = c; this.galon = srgb(l > 0.4 ? "#8a2433" : "#d8a441"); this.usure = 0.25 + 0.75 * (Math.abs(Math.sin(this.graine * 91.7)) % 1); this.mesurer(p, choix);
  }
  // prendre ses mesures : les vêtements changent l'épaisseur du dos et la hauteur des épaules
  mesurer(p, choix) {
    const sq = p.u.squelette, { ix, J } = sq; let m = null; p.fig.traverse((o) => { if (o.isSkinnedMesh) m = o; }); const g = m?.geometry.attributes; this.dos = [0, 0, 0]; this.cote = [0, 0, 0]; const H = new Float64Array(NX), R = sq.rep, T = Array.from({ length: NX }, (_, i) => R.vers(attache(i / (NX - 1)))), OE = OEUFS.map(([n, x, y, z, a, b, c]) => { const k = n === "head" ? R.tete : R.large; return [n, ...R.vers([x, y, z]), a * k, n === "head" ? b * k : (R.Y(y + b) - R.Y(y - b)) / 2, c * k]; }), y0 = R.Y(1.36), y1 = R.Y(1.62), LB = BOUDINS.map(() => []), membre = (a) => { const c = a.slice(-2); return new Set((/upperarm/.test(a) ? ["upperarm", "bras", "epaule"] : /lowerarm/.test(a) ? ["lowerarm", "avbras", "coude"] : /thigh/.test(a) ? ["thigh", "hanche"] : /calf/.test(a) ? ["calf", "genou"] : []).map((n) => ix[n + c]).filter((i) => i !== undefined)); }, MB = BOUDINS.map(([a]) => membre(a));
    if (g) { const P = g.position.array, S = g.skinIndex.array, W = g.skinWeight.array, tronc = new Set(["pelvis", "spine_01", "spine_02", "spine_03", "neck_01", "clavicle_l", "clavicle_r"].map((n) => ix[n]));
      const MA = g.mat?.array, poil = (i) => MA && (MA[4 * i + 2] === 8 || MA[4 * i + 2] === 15); // (ses cheveux passent par-dessus la cape : ils ne comptent pas)
      for (let i = 0, n = P.length / 3; i < n; i++) { if (poil(i)) continue; let k = 4 * i; for (let q = 1; q < 4; q++) if (W[4 * i + q] > W[k]) k = 4 * i + q; const x = P[3 * i], y = P[3 * i + 1], z = P[3 * i + 2], ax = Math.abs(x); if (!tronc.has(S[k])) { for (let b = 0; b < MB.length; b++) if (MB[b].has(S[k])) { const p0 = J[ix[BOUDINS[b][0]]], p1 = J[ix[BOUDINS[b][1]]], ux = p1[0] - p0[0], uy = p1[1] - p0[1], uz = p1[2] - p0[2], t = ((x - p0[0]) * ux + (y - p0[1]) * uy + (z - p0[2]) * uz) / (ux * ux + uy * uy + uz * uz); if (t > 0.05 && t < 0.95) LB[b].push(hyp(x - p0[0] - ux * t, y - p0[1] - uy * t, z - p0[2] - uz * t)); } continue; }
        for (let e = 0; e < 3; e++) { const o = OE[e]; if (Math.abs(y - o[2]) < 0.10) { if (ax < 0.11) this.dos[e] = Math.max(this.dos[e], -z); if (Math.abs(z) < 0.10 && ax < 0.30) this.cote[e] = Math.max(this.cote[e], ax); } }
        if (y > y0 && y < y1) for (let c = 0; c < NX; c++) if (hyp(x - T[c][0], z - T[c][2]) < 0.034 && y > H[c]) H[c] = y; }
      // sous la cape, les vêtements se tassent un peu : rien ne dépasse aux épaules ni dans le dos
      const tete = ix.head; for (let i = 0, n = P.length / 3; i < n; i++) { if (poil(i)) continue; let k = 4 * i; for (let q = 1; q < 4; q++) if (W[4 * i + q] > W[k]) k = 4 * i + q; if (S[k] === tete) continue; const o = 3 * i, a_ = R.depuis([P[o], P[o + 1], P[o + 2]]), x = Math.abs(a_[0]), y = a_[1], z = a_[2], w = lisse(0.085, 0.02, z) * lisse(0.33, 0.25, x) * lisse(1.02, 1.30, y) * (y > 1.50 ? lisse(0.06, 0.11, x) : 1); if (w <= 0 || y > 1.6) continue; const e = 0.024 * w, gx = a_[0] / 0.068, gy = (y - 1.22) / 0.09, gz = (z - 0.02) / 0.0225, gl = hyp(gx, gy, gz) || 1; P[o] -= gx / gl * e; P[o + 1] -= gy / gl * e; P[o + 2] -= gz / gl * e; /* (vers le milieu du corps, pas selon chaque face : les deux côtés d'un col rentrent ensemble) */ } g.position.needsUpdate = true; }
    const f = (c) => { let s = 0, w = 0; for (let d = -1; d <= 1; d++) { const h = H[borne(c + d, 0, NX - 1)]; if (h) { s += h; w++; } } return w ? s / w : 0; };
    this.pins = T.map(([x, y, z], c) => { { const l = hyp(x, z - 0.02) || 1, q = c % 2 && c < NX - 1 ? 0.013 : -0.002; x += x / l * q; z += (z - 0.02) / l * q; } const h = f(c), Y = h ? borne(h + 0.016, y - 0.03, y + 0.05) : y, t = borne((Math.abs(x) - 0.05) / 0.12), o = x > 0 ? "clavicle_l" : "clavicle_r"; return { a: ix.spine_03, b: ix[o], t: t * 0.8, pa: [x - J[ix.spine_03][0], Y - J[ix.spine_03][1], z - J[ix.spine_03][2]], pb: [x - J[ix[o]][0], Y - J[ix[o]][1], z - J[ix[o]][2]] }; });
    const long = choix.manteau === "long"; this.oe = OE.map(([n, x, y, z, a, b, c], e) => ({ i: ix[n], c: [x - J[ix[n]][0], y - J[ix[n]][1], z - J[ix[n]][2]], r: [e < 3 ? borne(this.cote[e] + 0.014, a, a + 0.07) : a + 0.03, b, e < 3 ? borne(this.dos[e] + z + 0.022, c, c + 0.10) : c + 0.03] })); this.bo = BOUDINS.map(([a, b, r], i) => { const l = LB[i].sort((u, v) => u - v), m = l.length > 20 ? l[Math.floor(l.length * 0.88)] : 0, r1 = r * R.large + (/thigh/.test(a) ? (long ? 0.04 : 0.012) : /arm/.test(a) && choix.manteau !== "aucun" ? 0.012 : 0.004); return { a: ix[a], b: ix[b], r: m ? borne(m + 0.006, r1 * 0.62, r1 * 1.35) + (long && /thigh/.test(a) ? 0.03 : 0) : r1 }; }); // (l'épaisseur des bras et des jambes habillés, mesurée sur lui)
  }
  // où sont ses os maintenant, dans le monde
  corps() {
    const { p } = this, sq = p.u.squelette, { T, Q } = sq, le = sq.leve || 0, k = p.k; p.fig.updateMatrixWorld(true); const m = p.fig.children[0].matrixWorld.elements, M = (x, y, z, o, i) => { o[i] = m[0] * x + m[4] * y + m[8] * z + m[12]; o[i + 1] = m[1] * x + m[5] * y + m[9] * z + m[13]; o[i + 2] = m[2] * x + m[6] * y + m[10] * z + m[14]; };
    const V = [0, 0, 0], tour = (i, v) => { const q = 4 * i, x = Q[q], y = Q[q + 1], z = Q[q + 2], w = Q[q + 3], a = 2 * (y * v[2] - z * v[1]), b = 2 * (z * v[0] - x * v[2]), c = 2 * (x * v[1] - y * v[0]); V[0] = v[0] + w * a + y * c - z * b; V[1] = v[1] + w * b + z * a - x * c; V[2] = v[2] + w * c + x * b - y * a; return V; };
    for (let c = 0; c < NX; c++) { const o = this.pins[c], a = tour(o.a, o.pa), ax = a[0] + T[3 * o.a], ay = a[1] + T[3 * o.a + 1], az = a[2] + T[3 * o.a + 2], b = tour(o.b, o.pb), t = o.t; M(mix(ax, b[0] + T[3 * o.b], t), mix(ay, b[1] + T[3 * o.b + 1], t) + le, mix(az, b[2] + T[3 * o.b + 2], t), this.em, 3 * c); }
    this.oe.forEach((e, n) => { const c = tour(e.i, e.c), o = 12 * n, E = this.oeufs; M(c[0] + T[3 * e.i], c[1] + T[3 * e.i + 1] + le, c[2] + T[3 * e.i + 2], E, o); for (let a = 0; a < 3; a++) { const u = tour(e.i, a === 0 ? [1, 0, 0] : a === 1 ? [0, 1, 0] : [0, 0, 1]), x = m[0] * u[0] + m[4] * u[1] + m[8] * u[2], y = m[1] * u[0] + m[5] * u[1] + m[9] * u[2], z = m[2] * u[0] + m[6] * u[1] + m[10] * u[2], s = 1 / (k * k * e.r[a]); E[o + 3 + 3 * a] = x * s; E[o + 4 + 3 * a] = y * s; E[o + 5 + 3 * a] = z * s; } }); // (chaque ligne : l'axe de l'œuf, divisé par son rayon)
    this.bo.forEach((b, n) => { const o = 7 * n, C = this.boudins; M(T[3 * b.a], T[3 * b.a + 1] + le, T[3 * b.a + 2], C, o); M(T[3 * b.b], T[3 * b.b + 1] + le, T[3 * b.b + 2], C, o + 3); C[o + 6] = b.r * k; }); const s = p.assise; this.nb = NB - 1; if (s) { this.boudins.set([s.x0, s.y, s.z0, s.x1, s.y, s.z1, s.r], 7 * (NB - 1)); this.nb = NB; }
  }
  // poser la cape sur lui, bien droite
  draper() {
    const { x, a, em, p } = this, s = Math.sin(p.cap), c = Math.cos(p.cap), k = p.k, dv = LONG / (NY - 1) * k; for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) { const o = 3 * (j * NX + i), v = j / (NY - 1), l = (0.5 - i / (NX - 1)) * large(v) * k * mix(0.75, 0.9, v), r = -(0.15 + 0.12 * v + (i % 2 ? 0.035 : -0.035) * Math.min(1, v * 3)) * k, t = Math.min(1, j / 2); x[o] = mix(em[3 * i], p.visX + l * c + r * s, t); x[o + 1] = em[3 * i + 1] - dv * j * 0.98; x[o + 2] = mix(em[3 * i + 2], p.visZ - l * s + r * c, t); } a.set(x); this.ep.set(em); this.r = [p.visX, p.visY, p.visZ];
  }
  decaler(dx, dy, dz) { const { x, a } = this; for (let o = 0; o < N * 3; o += 3) { x[o] += dx; a[o] += dx; x[o + 1] += dy; a[o + 1] += dy; x[o + 2] += dz; a[o + 2] += dz; } }
  avancer(dt, t, jeu, vent, loin) {
    const { p, x, a, ep, em } = this, r = this.r; this.corps(); if (this.neuf) { this.draper(); this.neuf = false; for (let i = 0; i < 26; i++) this.pas(1 / 90, t, jeu, [0, 0, 0], 1, 1, 3, 0, 0, 0, 0.9); return; }
    const dx = p.visX - r[0], dy = p.visY - r[1], dz = p.visZ - r[2], d = hyp(dx, dy, dz); r[0] = p.visX; r[1] = p.visY; r[2] = p.visZ;
    if (d > 1.6 || p.gele > 0) { this.decaler(dx, dy, dz); ep.set(em); if (p.gele > 0) return; } // (il s'est téléporté, ou il est pris dans la glace)
    const eau = p.eau > 0.25 ? jeu.eauEn(p.visX, p.visZ) : -99; this.eau = borne(this.eau + (p.eau > 0.5 ? dt * 2.5 : -dt / 26)); const n = loin > 1 ? 1 : 2, q = d > 1.6 ? 0 : 1; for (let s = 1; s <= n; s++) this.pas(Math.min(dt, 1 / 24) / n, t + dt * s / n, jeu, vent, s / n, n, loin > 1 ? 2 : loin ? 3 : 4, dx / n * q, dy / n * q, dz / n * q, 0, eau, loin);
  }
  // un pas de calcul ; f : où en est l'image (0 à 1), n : en combien de pas, dx dy dz : ce que le corps a avancé pendant ce pas
  pas(h, t, jeu, vent, f, n_, tours, dx, dy, dz, frein, eau = -99, loin = 0) {
    const { x, a, ep, em, p, oeufs: E, boudins: C, nb } = this, k = p.k, rh = h / this.h, vx = dx / h, vy = dy / h, vz = dz / h, mouille = this.eau, S = jeu.veg.U.uSouffles.value; this.h = h; const reste = (1 - f) * n_, rx = dx * reste, ry = dy * reste, rz = dz * reste; // (le corps n'est pas encore arrivé au bout de son image)
    // 1. le poids, l'air, l'élan (une explosion née sur lui ne lui retourne pas la cape sur la tête)
    for (let q = 0; q < 4; q++) { const s = S[q], d = hyp(s.x - p.x, s.y - p.y - 1, s.z - p.z); PRES[q] = 0.12 + 0.88 * Math.min(1, Math.max(0, (d - 1) / 1.8)); }
    const vit = hyp(vx, vy, vz), am = Math.exp(-h * (1.1 + frein * 30)), om = 5 + vit * 1.9, amp = 0.20 * vit + 0.55;
    for (let j = 1; j < NY; j++) for (let i = 0; i < NX; i++) {
      const o = 3 * (j * NX + i), ha = i ? o - 3 : o, hb = i < NX - 1 ? o + 3 : o, va = o - 3 * NX, vb = j < NY - 1 ? o + 3 * NX : o, ux = x[hb] - x[ha], uy = x[hb + 1] - x[ha + 1], uz = x[hb + 2] - x[ha + 2], wx = x[vb] - x[va], wy = x[vb + 1] - x[va + 1], wz = x[vb + 2] - x[va + 2]; let nx = wy * uz - wz * uy, ny = wz * ux - wx * uz, nz = wx * uy - wy * ux; const l = hyp(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
      let px = (x[o] - a[o]) * rh * am, py = (x[o + 1] - a[o + 1]) * rh * am, pz = (x[o + 2] - a[o + 2]) * rh * am; const noye = eau - x[o + 1]; let ax = 0, ay = -G, az = 0;
      if (noye > 0) { const e = Math.exp(-h * 5.5); px *= e; py *= e; pz *= e; ay = 1.6 + 1.2 * Math.sin(t * 1.3 + i * 0.7 + j * 0.5); ax = 1.4 * Math.sin(t * 0.9 + j * 0.6); az = 1.4 * Math.cos(t * 1.1 + i * 0.5); }
      else {
        const onde = Math.sin(om * t - j * 0.62 + this.graine + Math.sin(i * 0.9 + this.graine) * 1.1), onde2 = Math.sin(om * 1.73 * t - j * 0.95 + i * 0.8 + this.graine * 2), rvx = vent[0] - px / h, rvy = (vent[1] - py / h) * 0.38 /* en tombant, elle se gonfle sans se retourner */, rvz = vent[2] - pz / h, rn = rvx * nx + rvy * ny + rvz * nz + amp * (0.65 * onde + 0.45 * onde2) * (0.35 + 0.65 * j / (NY - 1)), c1 = 3.7 * (1 - 0.55 * mouille), c2 = 0.42; ax += nx * rn * c1 + (rvx - nx * rn) * c2; ay += ny * rn * c1 + (rvy - ny * rn) * c2; az += nz * rn * c1 + (rvz - nz * rn) * c2;
        for (let q = 0; q < 4; q++) { const s = S[q]; if (s.w <= 0.02) continue; const ex = x[o] - s.x, ey = x[o + 1] - s.y, ez = x[o + 2] - s.z, e = hyp(ex, ey, ez), R = 3 + s.w * 4; if (e < R) { const u = s.w * 46 * PRES[q] * (1 - e / R) / (e + 0.3); ax += ex * u; ay += ey * u + 4 * s.w * PRES[q]; az += ez * u; } }
      }
      a[o] = x[o]; a[o + 1] = x[o + 1]; a[o + 2] = x[o + 2]; x[o] += px + ax * h * h; x[o + 1] += py + ay * h * h; x[o + 2] += pz + az * h * h;
    }
    for (let c = 0; c < NX * 3; c++) { a[c] = x[c]; x[c] = ep[c] + (em[c] - ep[c]) * f; } if (f >= 1) ep.set(em);
    // 2. les points se tiennent ; le corps les repousse
    const terre = p.y - 0.4 < jeu.carte.hauteur(p.visX, p.visZ), bas = p.visY + 0.05;
    for (let q = 0; q < tours; q++) {
      for (let c = 0; c < NL; c++) { const i = A[c] * 3, j = B[c] * 3, ex = x[j] - x[i], ey = x[j + 1] - x[i + 1], ez = x[j + 2] - x[i + 2], d = Math.sqrt(ex * ex + ey * ey + ez * ez) || 1e-6, r = L0[c] * k, s = (d - r) / d * (d < r && K0[c] === 1 ? 0.22 : K0[c]) /* un tissu qu'on serre se plisse : il résiste surtout quand on le tend */, fixe = i < NX * 3; if (fixe) { x[j] -= ex * s; x[j + 1] -= ey * s; x[j + 2] -= ez * s; } else { const m = s * 0.5; x[i] += ex * m; x[i + 1] += ey * m; x[i + 2] += ez * m; x[j] -= ex * m; x[j + 1] -= ey * m; x[j + 2] -= ez * m; } }
      const dernier = q === tours - 1;
      for (let n = NX; n < N; n++) {
        const o = 3 * n, c = 3 * (n % NX), j = (n / NX) | 0; let X = x[o], Y = x[o + 1], Z = x[o + 2]; { const ex = X - x[c], ey = Y - x[c + 1], ez = Z - x[c + 2], d = Math.sqrt(ex * ex + ey * ey + ez * ez), m = PORTEE[n] * k; if (d > m) { const s = m / d; X = x[c] + ex * s; Y = x[c + 1] + ey * s; Z = x[c + 2] + ez * s; } }
        { const zx = E[33], zy = E[34], zz = E[35], w = zx * (X - E[24] + rx) + zy * (Y - E[25] + ry) + zz * (Z - E[26] + rz); if (w > 0.55) { const r = this.oe[2].r[2] * k, s = (w - 0.55) * r * r * 0.22; X -= zx * s; Y -= zy * s; Z -= zz * s; } } // passée devant lui, elle revient dans son dos
        let touche = 0; for (let e = 0; e < NE; e++) { const z = 12 * e, qx = X - E[z] + rx, qy = Y - E[z + 1] + ry, qz = Z - E[z + 2] + rz, u = E[z + 3] * qx + E[z + 4] * qy + E[z + 5] * qz, v = E[z + 6] * qx + E[z + 7] * qy + E[z + 8] * qz; let w = E[z + 9] * qx + E[z + 10] * qy + E[z + 11] * qz; const d2 = u * u + v * v + w * w; if (d2 >= 1) continue; if (w > -0.15) w = Math.min(w, 0.25) - 0.35; const d = Math.sqrt(u * u + v * v + w * w) || 1e-6, s = 1 / d, U = u * s, V = v * s, W = w * s, r = this.oe[e].r, i0 = r[0] * r[0] * k * k, i1 = r[1] * r[1] * k * k, i2 = r[2] * r[2] * k * k; /* (par le dos : la cape ne passe jamais devant) */ X = E[z] - rx + E[z + 3] * i0 * U + E[z + 6] * i1 * V + E[z + 9] * i2 * W; Y = E[z + 1] - ry + E[z + 4] * i0 * U + E[z + 7] * i1 * V + E[z + 10] * i2 * W; Z = E[z + 2] - rz + E[z + 5] * i0 * U + E[z + 8] * i1 * V + E[z + 11] * i2 * W; touche = 1; }
        if (loin < 2) for (let b = 0; b < nb; b++) { const z = 7 * b, siege = b === NB - 1, sx = siege ? 0 : rx, sy = siege ? 0 : ry, sz = siege ? 0 : rz, bx = C[z + 3] - C[z], by = C[z + 4] - C[z + 1], bz = C[z + 5] - C[z + 2], qx = X - C[z] + sx, qy = Y - C[z + 1] + sy, qz = Z - C[z + 2] + sz, u = Math.max(0, Math.min(1, (qx * bx + qy * by + qz * bz) / (bx * bx + by * by + bz * bz || 1))), ex = qx - bx * u, ey = qy - by * u, ez = qz - bz * u, d = Math.sqrt(ex * ex + ey * ey + ez * ez), r = C[z + 6]; if (d >= r || d < 1e-5) continue; const s = (r - d) / d; X += ex * s; Y += ey * s; Z += ez * s; touche = 1; }
        if (Y < bas + 0.5 && dernier) { const s = (terre ? jeu.carte.hauteur(X, Z) : p.sol ? p.visY : -99) + 0.018; if (Y < s) { Y = s; touche = 2; } }
        x[o] = X; x[o + 1] = Y; x[o + 2] = Z; if (dernier && touche) { const g = touche === 2 ? 0.7 : 0.22, bx = touche === 2 ? 0 : dx, by = touche === 2 ? 0 : dy, bz = touche === 2 ? 0 : dz; a[o] += (X - a[o] - bx) * g; a[o + 1] += (Y - a[o + 1] - by) * g; a[o + 2] += (Z - a[o + 2] - bz) * g; }
      }
    }
    // 3. rien ne s'emballe
    const vm = (26 + vit) * h; for (let o = NX * 3; o < N * 3; o += 3) { const ex = x[o] - a[o], ey = x[o + 1] - a[o + 1], ez = x[o + 2] - a[o + 2], d = hyp(ex, ey, ez); if (d > vm) { const s = 1 - vm / d; a[o] += ex * s; a[o + 1] += ey * s; a[o + 2] += ez * s; } if (!(d < 50)) { this.neuf = true; return; } }
  }
  // les points pour la carte graphique, avec un rang de plus tout autour (les bords restent lisses)
  ecrire(D, visible) {
    const { x, p } = this, b = this.place * RANG * LX * 4, lit = (i, j, c) => x[3 * (j * NX + i) + c]; for (let j = -1; j <= NY; j++) for (let i = -1; i <= NX; i++) { const o = b + ((j + 1) * LX + i + 1) * 4, i0 = borne(i, 0, NX - 1), j0 = borne(j, 0, NY - 1), i1 = i < 0 ? 1 : i >= NX ? NX - 2 : i0, j1 = j < 0 ? 1 : j >= NY ? NY - 2 : j0, bord = i0 !== i || j0 !== j; for (let c = 0; c < 3; c++) D[o + c] = bord ? 2 * lit(i0, j0, c) - lit(i1, j1, c) : lit(i, j, c); }
    const o = b + (NY + 2) * LX * 4, c = this.couleur, g = this.galon; D[o] = c.r; D[o + 1] = c.g; D[o + 2] = c.b; D[o + 3] = visible ? 1 : 0; D[o + 4] = g.r; D[o + 5] = g.g; D[o + 6] = g.b; D[o + 7] = p.k; D[o + 8] = p.ident.value; D[o + 9] = this.graine; D[o + 10] = this.usure; D[o + 11] = this.eau;
  }
}

const SOMMET = /* glsl */`
uniform highp sampler2D tCapes; attribute vec4 fil; attribute vec3 boule; varying vec2 vFil; varying vec3 vPlace, vPli; varying vec4 vTeinte, vGalon, vPlus; varying float vPart;
vec4 lireCape(int i, int j) { return texelFetch(tCapes, ivec2(i, gl_InstanceID * ${RANG} + j), 0); }
void etoffe(vec2 uv, out vec3 P, out vec3 U, out vec3 V) { vec2 q = uv * vec2(${(NX - 1).toFixed(1)}, ${(NY - 1).toFixed(1)}); ivec2 c = ivec2(min(floor(q), vec2(${(NX - 2).toFixed(1)}, ${(NY - 2).toFixed(1)}))); vec2 t = q - vec2(c), t2 = t * t, t3 = t2 * t; P = U = V = vec3(0.0);
  // entre deux courbes : celle qui passe par les points, et une plus douce
  mat4 w; for (int e = 0; e < 2; e++) { float a = t[e], b = t2[e], d = t3[e]; vec4 cr = vec4(-0.5 * a + b - 0.5 * d, 1.0 - 2.5 * b + 1.5 * d, 0.5 * a + 2.0 * b - 1.5 * d, -0.5 * b + 0.5 * d), bs = vec4(1.0 - 3.0 * a + 3.0 * b - d, 4.0 - 6.0 * b + 3.0 * d, 1.0 + 3.0 * a + 3.0 * b - 3.0 * d, d) / 6.0, dc = vec4(-0.5 + 2.0 * a - 1.5 * b, -5.0 * a + 4.5 * b, 0.5 + 4.0 * a - 4.5 * b, -a + 1.5 * b), db = vec4(-3.0 + 6.0 * a - 3.0 * b, -12.0 * a + 9.0 * b, 3.0 + 6.0 * a - 9.0 * b, 3.0 * b) / 6.0; float m = e == 1 ? 0.55 * smoothstep(0.0, 0.12, uv.y) : 0.55; w[e] = mix(cr, bs, m); w[e + 2] = mix(dc, db, m); }
  for (int b = 0; b < 4; b++) for (int a = 0; a < 4; a++) { vec3 x = lireCape(c.x + a, c.y + b).xyz; P += x * w[0][a] * w[1][b]; U += x * w[2][a] * w[1][b]; V += x * w[0][a] * w[3][b]; } }
void cape(out vec3 P, out vec3 Nn) { vec4 A = lireCape(0, ${NY + 2}), B = lireCape(1, ${NY + 2}); vec3 U, V; etoffe(fil.xy, P, U, V); Nn = normalize(cross(V, U) + 1e-7); vTeinte = A; vGalon = B; vPlus = lireCape(2, ${NY + 2}); vFil = fil.xy; vPart = fil.z; vPlace = boule; float repos = (${LA0.toFixed(2)} + ${LA1.toFixed(2)} * pow(max(fil.y, 1e-4), 0.75)) / ${(NX - 1).toFixed(1)} * B.a; vPli = vec3(clamp(1.0 - length(U) / repos, 0.0, 0.7)); vec3 u = normalize(U + 1e-7), v = normalize(V + 1e-7); vTang = u;
  if (fil.z > 1.5) { P += Nn * 0.010 * B.a + (u * boule.x + v * boule.y) * 0.027 * B.a + Nn * boule.z * 0.012 * B.a; Nn = normalize(u * boule.x + v * boule.y + Nn * boule.z * 2.2); }
  else if (fil.z > 0.5) { float a = fil.w * 6.2831853, r = (0.0155 + 0.0030 * sin(fil.x * 74.0)) * B.a; vec3 e = cos(a) * Nn - sin(a) * v; P += e * r - v * 0.004 * B.a; Nn = normalize(e + u * 0.25 * cos(fil.x * 74.0)); }
  if (A.a < 0.5) P = vec3(0.0, -900.0, 0.0); }`;

const PRES = [1, 1, 1, 1];
export function creerCapes(jeu) {
  const donnees = new Float32Array(LX * RANG * MAX * 4), tex = new THREE.DataTexture(donnees, LX, RANG * MAX, THREE.RGBAFormat, THREE.FloatType); tex.needsUpdate = true; const U = { tCapes: { value: tex } }, places = new Array(MAX).fill(null), g = new THREE.InstancedBufferGeometry();
  { // l'étoffe, le col roulé, et les deux broches
    const F = [], b = [], id = [], pt = (u, v, part, a, x = 0, y = 0, z = 0) => { F.push(u, v, part, a); b.push(x, y, z); return F.length / 4 - 1; }, grille = (nu, nv, f, envers) => { const s = F.length / 4; for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) f(i / nu, j / nv); for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = s + j * (nu + 1) + i, c = a + nu + 1; envers ? id.push(a, a + 1, c, a + 1, c + 1, c) : id.push(a, c, a + 1, a + 1, c, c + 1); } };
    grille((NX - 1) * 4, (NY - 1) * 3, (u, v) => pt(u, v, 0, 0)); grille((NX - 1) * 4, 9, (u, v) => pt(u, 0, 1, v), true); for (const s of [0, 1]) grille(16, 7, (u, v) => { const a = u * 6.2831853, r = v * 1.5708; pt(s, 0, 2, 0, Math.cos(a) * Math.sin(r), Math.sin(a) * Math.sin(r), Math.cos(r)); }, true);
    g.setAttribute("position", new THREE.Float32BufferAttribute(new Float32Array(F.length / 4 * 3), 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(new Float32Array(F.length / 4 * 3).map((_, i) => (i % 3 === 1 ? 1 : 0)), 3)); g.setAttribute("fil", new THREE.Float32BufferAttribute(F, 4)); g.setAttribute("boule", new THREE.Float32BufferAttribute(b, 3)); g.setIndex(id); g.instanceCount = 0; }
  const m = new THREE.MeshStandardMaterial({ roughness: 0.86, metalness: 0, side: THREE.DoubleSide }); m.defines = { FEUILLAGE: 1, STANDARD: "" };
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, U); s.vertexShader = s.vertexShader.replace("#include <common>", `#include <common>\nvarying vec3 vTang;\n${SOMMET}`).replace("#include <beginnormal_vertex>", "vec3 P_, N_; cape(P_, N_); vTang = normalize((viewMatrix * vec4(vTang, 0.0)).xyz); vec3 objectNormal = N_;").replace("#include <begin_vertex>", "vec3 transformed = P_;");
    s.fragmentShader = s.fragmentShader.replace("#include <common>", /* glsl */`#include <common>
      varying vec2 vFil; varying vec3 vPlace, vPli, vTang; varying vec4 vTeinte, vGalon, vPlus; varying float vPart; vec3 translucide = vec3(0.0); float gOr = 0.0, gFil = 0.0;
      float h1(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); } float br(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h1(i), h1(i + vec2(1, 0)), f.x), mix(h1(i + vec2(0, 1)), h1(i + vec2(1, 1)), f.x), f.y); }`)
      .replace("#include <map_fragment>", /* glsl */`
      { float g = vPlus.y, us = vPlus.z, W = ${LA0.toFixed(2)} + ${LA1.toFixed(2)} * pow(max(vFil.y, 1e-4), 0.75), bas = (1.0 - vFil.y) * ${LONG.toFixed(2)}, cote = min(vFil.x, 1.0 - vFil.x) * W; vec2 m = vec2((vFil.x - 0.5) * W, vFil.y * ${LONG.toFixed(2)}); vec3 c = vTeinte.rgb;
        if (vPart < 0.5) { // le bas s'effiloche, quelques accrocs
          float e = (br(vec2(m.x * 11.0, g)) * 0.6 + br(vec2(m.x * 43.0, g + 7.0)) * 0.4) * 0.020 * us, fe = 9.0; for (int k = 0; k < 4; k++) { float q = float(k), x0 = (h1(vec2(q, g)) - 0.5) * W * 0.9, H = (0.04 + 0.16 * h1(vec2(q + 3.0, g))) * us; fe = min(fe, abs(m.x - x0 - 0.012 * sin(bas * 34.0 + q)) - 0.0075 * (1.0 - bas / H) * step(bas, H)); } if (bas < e || fe < 0.0) discard;
          float bo = min(bas, cote), ga = smoothstep(0.012, 0.015, bo) * smoothstep(0.041, 0.038, bo), ga2 = smoothstep(0.049, 0.0505, bo) * smoothstep(0.0555, 0.054, bo); gOr = max(ga * (0.72 + 0.28 * step(0.5, fract((bas < cote ? m.x : m.y) * 62.0 + bo * 40.0))), ga2 * 0.9); if (!gl_FrontFacing) { c *= vec3(0.50, 0.46, 0.52); gOr *= 0.25; }
          float vieux = br(m * 3.1 + g) * 0.6 + br(m * 9.0 + g) * 0.4, boue = smoothstep(0.34, 0.0, bas + 0.10 * br(m * 14.0)) * (0.25 + 0.5 * us); c *= 0.80 + 0.38 * vieux; c = mix(c, vec3(0.115, 0.083, 0.055), boue * 0.55);
          vec2 t = m * vec2(820.0, 760.0); float loin = smoothstep(1.6, 0.4, max(fwidth(t.x), fwidth(t.y))); gFil = sin(t.x) * sin(t.y) * loin; c *= 1.0 + 0.16 * gFil; }
        else if (vPart < 1.5) { c *= gl_FrontFacing ? 1.12 : 0.6; }
        else { float r = length(vPlace.xy); gOr = 1.0; c = vGalon.rgb; if (r < 0.52) { gOr = 0.0; c = vec3(0.16, 0.012, 0.02); } else c *= 0.7 + 0.5 * smoothstep(0.52, 0.62, r) * (0.7 + 0.3 * sin(atan(vPlace.y, vPlace.x) * 14.0)); }
        c = mix(c, vGalon.rgb * 0.85, vPart < 1.5 ? gOr : 0.0); c *= 1.0 - 0.45 * vPlus.w; diffuseColor.rgb = c; translucide = vPart < 0.5 ? c * 0.30 * (1.0 - 0.8 * gOr) : vec3(0.0); }`)
      .replace("#include <roughnessmap_fragment>", "float roughnessFactor = mix(mix(0.88, 0.44, gOr), 0.36, vPlus.w * 0.75); if (vPart > 1.5) roughnessFactor = gOr > 0.5 ? 0.30 : 0.12;").replace("#include <metalnessmap_fragment>", "float metalnessFactor = gOr * (vPart > 1.5 ? 0.95 : 0.55);")
      .replace("#include <normal_fragment_maps>", /* glsl */`if (vPart < 0.5) { float a = vFil.x * ${((NX - 1) * 1.5 * 6.2831853).toFixed(3)} + 1.7 * sin(vFil.y * 5.0 + vPlus.y), pl = vPli.x * (0.85 * cos(a) + 0.4 * cos(a * 2.3 + 1.0)); vec2 fr = vec2(vFil.x * 27.0 + vPlus.y, vFil.y * 3.4), fq = vec2(vFil.x * 61.0 + vPlus.y, vFil.y * 9.0); float fi = (br(fr + vec2(0.4, 0.0)) - br(fr)) * 0.62 + (br(fq + vec2(0.4, 0.0)) - br(fq)) * 0.26; normal = normalize(normal + faceDirection * normalize(vTang) * (pl * 1.05 + fi + 0.10 * gFil)); }`)
      .replace("#include <dithering_fragment>", "#include <dithering_fragment>\n\tgl_FragColor.a = vPlus.x;");
  }; m.customProgramCacheKey = () => "cape"; jeu.lumiere.habiller(m);
  const mo = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide }); mo.onBeforeCompile = (s) => { Object.assign(s.uniforms, U); s.vertexShader = s.vertexShader.replace("#include <common>", `#include <common>\nvarying vec3 vTang;\n${SOMMET}`).replace("#include <begin_vertex>", "vec3 P_, N_; cape(P_, N_); vec3 transformed = P_;"); }; mo.customProgramCacheKey = () => "cape-ombre";
  const maille = new THREE.Mesh(g, m); Object.assign(maille, { frustumCulled: false, castShadow: true, receiveShadow: true, customDepthMaterial: mo, name: "les capes", visible: false }); jeu.scene.add(maille); const vent = [0, 0, 0]; let passe = 0;
  return {
    maille, places,
    mettre(p, choix) { const i = places.indexOf(null); if (i < 0 || !choix?.cape) return null; const c = new Cape(p, choix, i); places[i] = c; return c; },
    retirer(p) { const i = places.findIndex((c) => c?.p === p); if (i >= 0) places[i] = null; },
    // une image de plus : on calcule finement les capes proches, plus simplement les autres
    avancer(dt, t, oeil) {
      let n = 0; passe++; const V = jeu.veg.U.uVentD.value, F = (1.1 + 2.6 * (jeu.orage || 0)) * (0.75 + 0.35 * Math.sin(t * 0.61) + 0.25 * Math.sin(t * 1.37 + 1)); vent[0] = V.x * F; vent[2] = V.y * F;
      for (let i = 0; i < MAX; i++) { const c = places[i]; if (!c) { donnees[(i * RANG + NY + 2) * LX * 4 + 3] = 0; continue; } n = i + 1; const p = c.p, vu = p.fig.visible && !!p.fig.parent; if (vu && dt > 0) { const d = hyp(p.visX - oeil.x, p.visY - oeil.y, p.visZ - oeil.z), loin = d > 60 ? 3 : d > 24 ? 2 : d > 10 || jeu.Q.ombre < 2000 ? 1 : 0; c.reste = (c.reste || 0) + dt; if (loin < 3 || (passe + i) % 3 === 0 || c.neuf) { c.avancer(Math.min(c.reste, 0.066), t, jeu, vent, loin); c.reste = 0; } else { const r = c.r, ax = p.visX - r[0], ay = p.visY - r[1], az = p.visZ - r[2]; c.decaler(ax, ay, az); r[0] += ax; r[1] += ay; r[2] += az; for (let q = 0; q < NX * 3; q += 3) { c.ep[q] += ax; c.ep[q + 1] += ay; c.ep[q + 2] += az; } } } c.ecrire(donnees, vu); }
      g.instanceCount = n; maille.visible = n > 0; if (n) tex.needsUpdate = true;
    },
    neuves() { for (const c of places) if (c) c.neuf = true; },
  };
}
