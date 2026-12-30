// LES PAS des pirates : la marche, le trot, la course et le sprint, tels qu'un corps les fait. Un pied qui se pose reste planté là
// où il est, dans le monde, jusqu'à ce qu'il pousse : il roule du talon à la pointe, puis la jambe se replie, passe devant et se
// tend. Le bassin monte et descend avec l'appui. À l'arrêt, les deux pieds sont plantés aussi : s'il tourne sur lui-même ou s'il
// s'arrête mal placé, il fait un petit pas pour se remettre d'aplomb.
//   const m = new Marche(sq) ; m.avancer(dt, {...}) à chaque image ; sq.calculer() appelle m.poser(), qui plie les jambes.
const RAD = Math.PI / 180, TAU = Math.PI * 2, borne = (x, a, b) => (x < a ? a : x > b ? b : x), lisse = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x)), mix = (a, b, t) => a + (b - a) * t;
// Quatre allures (en mètres, pour une jambe de 0,93 m) : la vitesse ; la part du cycle au sol ; le chemin du pied sous le corps ;
// où il se pose devant ; combien le bassin descend, et combien il oscille ; l'écart des pieds.
const V = [1.4, 3.0, 5.2, 7.8], SOL = [0.62, 0.36, 0.27, 0.205], COURSE = [0.82, 0.76, 0.92, 0.97], DEVANT = [0.31, 0.22, 0.28, 0.31], BAS = [-0.040, -0.062, -0.080, -0.095], OSC = [-0.019, 0.030, 0.035, 0.031], ECART = [0.066, 0.050, 0.038, 0.026];
// le pied qui roule sur le sol (de la pose à la poussée, l'angle du pied : négatif, la pointe en l'air ; positif, le talon levé)
const ROULE = [[-20, -5, 0, 0, 0, 3, 11, 26, 50], [-8, 0, 0, 0, 2, 8, 19, 34, 52], [-6, 0, 0, 1, 5, 13, 26, 41, 56], [2, 2, 2, 4, 9, 18, 31, 45, 60]];
// la jambe en l'air : la hanche, le genou, la cheville (les deux bouts viennent de l'appui)
const HANCHE = [[-3, 7, 16, 23, 28, 30, 30], [-8, 4, 18, 30, 37, 39, 35], [-15, 1, 19, 36, 47, 50, 44], [-19, 1, 25, 46, 59, 61, 52]];
const GENOU = [[46, 60, 61, 51, 34, 17, 6], [58, 82, 90, 82, 62, 40, 23], [64, 96, 109, 102, 80, 52, 29], [70, 108, 124, 117, 92, 60, 33]];
const CHEVILLE = [[-14, -7, -1, 2, 3, 3, 2], [-20, -12, -5, 0, 3, 4, 3], [-24, -15, -7, -1, 3, 4, 3], [-24, -14, -6, 0, 3, 4, 3]];
// une courbe douce qui passe par des valeurs régulièrement espacées
function courbe(T, x) { const n = T.length - 1, p = borne(x, 0, 1) * n, i = Math.min(n - 1, Math.floor(p)), t = p - i, b = T[i], c = T[i + 1], a = i ? T[i - 1] : 2 * b - c, d = i < n - 1 ? T[i + 2] : 2 * c - b; return 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t); }
// les rotations, sans rien allouer
const fois = (o, a, b) => { const [ax, ay, az, aw] = a, [bx, by, bz, bw] = b; o[0] = aw * bx + ax * bw + ay * bz - az * by; o[1] = aw * by + ay * bw + az * bx - ax * bz; o[2] = aw * bz + az * bw + ax * by - ay * bx; o[3] = aw * bw - ax * bx - ay * by - az * bz; return o; };
const inverse = (o, a) => { o[0] = -a[0]; o[1] = -a[1]; o[2] = -a[2]; o[3] = a[3]; return o; };
const tourner = (o, q, x, y, z) => { const a = 2 * (q[1] * z - q[2] * y), b = 2 * (q[2] * x - q[0] * z), c = 2 * (q[0] * y - q[1] * x); o[0] = x + q[3] * a + q[1] * c - q[2] * b; o[1] = y + q[3] * b + q[2] * a - q[0] * c; o[2] = z + q[3] * c + q[0] * b - q[1] * a; return o; };
const entre = (o, ax, ay, az, bx, by, bz) => { const w = 1 + ax * bx + ay * by + az * bz; if (w < 1e-5) { o[0] = 1; o[1] = o[2] = o[3] = 0; return o; } const x = ay * bz - az * by, y = az * bx - ax * bz, z = ax * by - ay * bx, l = 1 / Math.sqrt(x * x + y * y + z * z + w * w); o[0] = x * l; o[1] = y * l; o[2] = z * l; o[3] = w * l; return o; };
const melanger = (o, a, b, k) => { const s = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3] < 0 ? -k : k, j = 1 - k; let l = 0; for (let c = 0; c < 4; c++) { o[c] = a[c] * j + b[c] * s; l += o[c] * o[c]; } l = 1 / Math.sqrt(l || 1); for (let c = 0; c < 4; c++) o[c] *= l; return o; };
const N4 = () => [0, 0, 0, 1], N3 = () => [0, 0, 0];

export class Marche {
  constructor(sq) {
    const J = sq.J, ix = sq.ix, d = (a, b) => Math.hypot(J[ix[a]][0] - J[ix[b]][0], J[ix[a]][1] - J[ix[b]][1], J[ix[a]][2] - J[ix[b]][2]); this.sq = sq; this.l1 = d("thigh_l", "calf_l"); this.l2 = d("calf_l", "foot_l"); this.L = this.l1 + this.l2; this.e = this.L / 0.93;
    this.hanche = J[ix.thigh_l][1]; this.cheville = J[ix.foot_l][1]; this.avant = J[ix.ball_l][2] - J[ix.foot_l][2]; this.talon = -0.045; this.sol = -sq.semelle; // (le sol, sous la semelle)
    this.phase = 0; this.k = 0; this.v = 0; this.angle = 0; this.force = 1; this.actif = false; this.i = 0; this.w = 0; this.amp = 1; this.D = SOL[0]; this.S = COURSE[0]; this.haut = 0; this.ecrase = 0; this.ecraseV = 0; this.dx = this.dz = this.dc = 0; this.vx = this.vz = 0; this.lance = false; this.coup = null; // (coup : le pied qui vient de toucher le sol ; le jeu y met le bruit et la poussière)
    this.pieds = {}; for (const c of ["l", "r"]) this.pieds[c] = { c, s: c === "l" ? 1 : -1, t: ix[`thigh_${c}`], g: ix[`calf_${c}`], f: ix[`foot_${c}`], b: ix[`ball_${c}`], o: [0, 0], lacet: 0, pose: true, p: [0, 0], cap: 0, neuf: true, o0: [0, 0], l0: 0, pas: null, A: N3(), P: [0, 0], C: 0, y: 0, tang: 0, u: -1 };
    // les deux bouts de la jambe en l'air : la fin et le début de l'appui, pour chaque allure
    this.H = []; this.G = []; this.C = []; for (let a = 0; a < 4; a++) { const f = this.appui(a, 1), t = this.appui(a, 0); this.H.push([f[0], ...HANCHE[a], t[0]]); this.G.push([f[1], ...GENOU[a], t[1]]); this.C.push([f[2], ...CHEVILLE[a], t[2]]); }
  }
  // la hauteur du bassin dans le cycle (0 : le pied gauche se pose)
  hauteur(a, p) { return (BAS[a] + OSC[a] * Math.cos(2 * TAU * (p - (SOL[a] + 0.5) / 2))) * this.e; }
  // la hanche, le genou et la cheville (en degrés) à un moment de l'appui
  appui(a, s) {
    const z0 = (DEVANT[a] - COURSE[a] * s) * this.e, r = ROULE[a][s ? 8 : 0] * RAD, H = this.hanche + this.hauteur(a, SOL[a] * s), pz = r > 0 ? this.avant : this.talon, h = this.cheville - this.sol, dy = h * Math.cos(r) + pz * Math.sin(r), dz = h * Math.sin(r) - pz * Math.cos(r); // la cheville tourne autour de la pointe (ou du talon)
    const y = this.sol + dy - H, z = z0 + pz + dz, l = Math.min(this.L * 0.985, Math.hypot(y, z)), an = Math.atan2(z, -y), k = Math.acos(borne((l * l - this.l1 ** 2 - this.l2 ** 2) / (2 * this.l1 * this.l2), -1, 1)), b = Math.asin(borne((this.l2 * Math.sin(k)) / l, -1, 1)); const hanche = (an + b) / RAD, genou = k / RAD; return [hanche, genou, -hanche + genou - ROULE[a][s ? 8 : 0]];
  }
  // la vitesse règle tout : entre quelles allures on est, le temps au sol, la longueur des pas, la cadence
  regler(v) {
    let i = 0; while (i < 2 && v > V[i + 1]) i++; const w = borne((v - V[i]) / (V[i + 1] - V[i]), 0, 1.25), m = (T) => T[i] + (T[i + 1] - T[i]) * w; this.i = i; this.w = w; this.amp = v < V[0] ? 0.42 + 0.58 * (v / V[0]) : 1; this.D = borne(m(SOL), 0.17, 0.62); this.S = m(COURSE) * this.amp * this.e; this.Z = m(DEVANT) * this.amp * this.e; this.ecart = m(ECART); this.f = v < 0.05 ? 0 : (v * this.D) / this.S;
    const H = (p) => (m(BAS) * (0.35 + 0.65 * this.amp) + m(OSC) * this.amp * Math.cos(2 * TAU * (p - (this.D + 0.5) / 2))) * this.e; this.h = H(this.phase);
  }
  // le départ : le pied resté derrière part le premier
  partir(sens) { const { l, r } = this.pieds, a = l.p[1] * sens <= r.p[1] * sens, d = this.v > 2.4 ? 0.02 : this.D - 0.5; this.phase = (((a ? d + 0.5 : d) % 1) + 1) % 1; } // (a : le gauche est derrière)
  // on vient d'atterrir : la jambe de devant reprend la course
  atterrir(choc, devant = "l") { this.ecraseV -= Math.min(3.4, choc * 0.21); this.phase = devant === "l" ? 0.02 : 0.52; for (const c of ["l", "r"]) { const p = this.pieds[c]; p.pose = false; p.pas = null; } }
  // v : sa vitesse (m/s) ; voulue : celle qu'il veut ; angle : où il va, par rapport à où il regarde (degrés) ; sol : ses pieds touchent terre ;
  // vif : un geste rapide (il fait ses pas plus vite) ; monde : [dx, dz, dcap], ce que le corps a parcouru depuis la dernière image (null : il court sur place)
  avancer(dt, { v = 0, voulue = 0, angle = 0, sol = true, vif = false, monde = null, libre = false } = {}) {
    const veut = sol && voulue > 0.12, k0 = this.k; let a = angle, sens = 1; if (Math.abs(a) > 105) { sens = -1; a -= Math.sign(a) * 180; } this.sens = sens; this.v = v; this.auSol = sol; this.regler(Math.max(v, veut ? 0.35 : 0));
    if (veut && !this.lance) { this.lance = true; if (k0 < 0.25) this.partir(sens * (Math.abs(a) < 80 ? 1 : 0.2)); } if (!veut && this.lance) this.lance = false;
    const cible = veut ? 1 : 0, vit_ = veut ? 7.5 + v * 1.5 : sol ? 7.5 : 17; this.k += (cible - this.k) * (1 - Math.exp(-vit_ * dt)); if (this.k < 0.004 && !cible) this.k = 0; if (this.k > 0.996 && cible) this.k = 1; this.angle = borne(a, -75, 75);
    this.phase = (((this.phase + dt * this.f * sens * (veut || v > 0.2 ? 1 : 0)) % 1) + 1) % 1; this.regler(Math.max(v, veut ? 0.35 : 0));
    // ce que le sol a fait sous lui
    const al = this.angle * RAD, dir = [Math.sin(al) * sens, Math.cos(al) * sens]; if (monde) { const [dx, dz, dc] = monde; if (Math.hypot(dx, dz) > 1.2) { for (const c of ["l", "r"]) this.pieds[c].neuf = true; this.dx = this.dz = this.dc = 0; } else { this.dx = dx; this.dz = dz; this.dc = dc; } } else { const b = angle * RAD; this.dx = Math.sin(b) * v * dt * (sol ? 1 : 0); this.dz = Math.cos(b) * v * dt * (sol ? 1 : 0); this.dc = 0; }
    if (dt > 0) { const q = 1 - Math.exp(-22 * dt); this.vx += (this.dx / dt - this.vx) * q; this.vz += (this.dz / dt - this.vz) * q; } const cc = Math.cos(this.dc), sc = Math.sin(this.dc);
    // le ressort du bassin quand il retombe
    { const w = 15; for (let e = 0; e < 2; e++) { const h = Math.min(0.05, dt) / 2; this.ecraseV += (-w * w * this.ecrase - 1.15 * w * this.ecraseV) * h; this.ecrase += this.ecraseV * h; } this.ecrase = borne(this.ecrase, -0.34, 0.06); }
    // où se pose le prochain pied : au milieu du chemin qu'il fera sous le corps, même s'il va plus de côté que ses jambes
    const Ts = this.f > 0 ? this.D / this.f : 0, ex = -0.5 * Ts * (dir[0] * v - this.vx), ez = -0.5 * Ts * (dir[1] * v - this.vz), ax = borne(ex, -0.30, 0.30), az = borne(ez, -0.30, 0.30);
    for (const c of ["l", "r"]) {
      const q = this.pieds[c], p = (this.phase + (c === "l" ? 0 : 0.5)) % 1; q.phase = p; q.aTerre = p < this.D; q.u = q.aTerre ? -1 : (p - this.D) / (1 - this.D);
      if (!sol || libre) { q.pose = false; q.pas = null; const z = Math.exp(-14 * dt); q.o[0] *= z; q.o[1] *= z; q.lacet *= z; q.y *= z; q.neuf = false; q.suit = true; continue; }
      q.suit = false; // le point du sol où il est, vu par le corps qui a bougé
      const x = q.p[0] - this.dx, z = q.p[1] - this.dz; q.mx = x * cc - z * sc; q.mz = x * sc + z * cc; q.mc = q.cap - this.dc;
      if (veut) {
        q.pas = null; q.y *= Math.exp(-20 * dt); if (q.aTerre) { if (!q.pose) { q.pose = true; q.colle = 1; this.coup = c; } continue; } if (q.pose) { q.pose = false; q.o0[0] = q.o[0]; q.o0[1] = q.o[1]; q.l0 = q.lacet; }
        const u = sens > 0 ? q.u : 1 - q.u, e = lisse(u / 0.92); q.o[0] = mix(q.o0[0], ax, e); q.o[1] = mix(q.o0[1], az, e); q.lacet = q.l0 * (1 - e); continue;
      }
      // à l'arrêt : planté, ou un petit pas pour se replacer
      if (q.pas) { const g = q.pas; g.t += dt / g.T; const e = lisse(Math.min(1, g.t)); q.o[0] = g.x * (1 - e); q.o[1] = g.z * (1 - e); q.lacet = g.l * (1 - e); q.y = g.h * Math.sin(Math.PI * Math.min(1, g.t)); if (g.t >= 1) { q.pas = null; q.pose = true; q.o[0] = q.o[1] = q.lacet = q.y = 0; q.colle = 1; } continue; }
      if (!q.pose) { const z2 = Math.exp(-13 * dt); q.o[0] *= z2; q.o[1] *= z2; q.lacet *= z2; q.y *= z2; if (this.k < 0.14) { q.pose = true; q.colle = 1; } }
    }
    if (sol && !libre && !veut) { // lequel doit bouger ? Le plus mal placé, un seul à la fois (les deux s'il est pressé)
      const { l, r } = this.pieds, mal = (q) => (q.pose && !q.pas ? Math.max(Math.hypot(q.o[0], q.o[1]) / (vif ? 0.05 : this.k > 0.3 ? 0.5 : 0.115), Math.abs(q.lacet) / (36 * RAD)) : 0), ml = mal(l), mr = mal(r), q = ml >= mr ? l : r, m = Math.max(ml, mr), autre = q === l ? r : l; if (m > 1 && (!autre.pas || vif || autre.pas.t > 0.72)) { const d = Math.hypot(q.o[0], q.o[1]); q.pas = { t: 0, T: vif ? 0.13 : borne(0.24 + d * 0.22, 0.24, 0.36), x: q.o[0], z: q.o[1], l: q.lacet, h: (vif ? 0.03 : 0.035) + Math.min(0.10, d * 0.16) + Math.abs(q.lacet) * 0.03 }; q.pose = false; }
    }
  }
  // un pied du cycle : la cheville (par rapport au milieu du corps), le point d'appui sous la pointe, l'angle du pied et des orteils
  cycle(q, o) {
    const { i, w, e } = this, m = (T, x) => mix(courbe(T[i], x), courbe(T[i + 1], x), w); let y, z, pz, r, or; const X = q.s * (this.ecart + (q.aTerre ? 0 : 0.022 * Math.sin(Math.PI * q.u)));
    if (q.aTerre) { const s = q.phase / this.D; r = m(ROULE, s) * (0.4 + 0.6 * this.amp) * RAD; const z0 = this.Z - this.S * s, bz = r > 0 ? this.avant : this.talon, h = this.cheville - this.sol; y = this.sol + h * Math.cos(r) + bz * Math.sin(r); z = z0 + bz + h * Math.sin(r) - bz * Math.cos(r); pz = z0 + this.avant; or = r > 0 ? r * 0.10 : r; }
    else { const u = q.u, a = m(this.H, u) * this.amp, g = m(this.G, u) * (0.45 + 0.55 * this.amp), c = m(this.C, u) * this.amp, A = a * RAD, B = (a - g) * RAD, H = this.hanche + this.h; y = H - this.l1 * Math.cos(A) - this.l2 * Math.cos(B); z = this.l1 * Math.sin(A) + this.l2 * Math.sin(B); r = (-a + g - c) * RAD; pz = z + this.avant; or = r * (1 - 0.28 * lisse(1 - u * 3)); }
    const al = this.angle * RAD, sa = Math.sin(al), ca = Math.cos(al), lac = al * 0.86 + q.s * 7 * RAD; o.x = X * ca + z * sa; o.y = y; o.z = -X * sa + z * ca; o.r = r; o.or = or; o.lac = lac; const zz = q.aTerre ? pz - this.avant : z; o.px = X * ca + zz * sa + Math.sin(lac) * this.avant; o.pz = -X * sa + zz * ca + Math.cos(lac) * this.avant; return o;
  }
  // plier les jambes : appelé par le squelette juste avant de calculer les os
  poser() {
    const { sq, k } = this, F = this.force; if (F <= 0.001) return; const { q: Q, D, J, ix, racine } = sq, T0 = this.T0 ||= { a: N4(), b: N4(), c: N4(), d: N4(), e: N4(), f: N4(), g: N4(), i: N4(), H: N3(), K: N3(), A: N3(), B: N3(), v: N3(), w: N3(), o: {} }, lire = (o, i) => { o[0] = Q[4 * i]; o[1] = Q[4 * i + 1]; o[2] = Q[4 * i + 2]; o[3] = Q[4 * i + 3]; return o; }, met = (i, q) => { const s = q[3] < 0 ? -1 : 1; Q[4 * i] = q[0] * s; Q[4 * i + 1] = q[1] * s; Q[4 * i + 2] = q[2] * s; Q[4 * i + 3] = q[3] * s; };
    const ip = ix.pelvis, qp = lire(T0.a, ip), pied = sq.pieds, pw = pied ? pied.k ?? 1 : 0, basT = pied ? Math.min(pied.l, pied.r, 0) * pw : 0; const py = J[ip][1] + racine[1] + basT, px = J[ip][0] + racine[0], pz = J[ip][2] + racine[2]; let manque = 0;
    for (const c of ["l", "r"]) {
      const p = this.pieds[c], H = tourner(T0.H, qp, D[3 * p.t], D[3 * p.t + 1], D[3 * p.t + 2]); p.H = [H[0] + px, H[1] + py, H[2] + pz]; const qt = fois(p.qt ||= N4(), qp, lire(T0.b, p.t)), K = tourner(T0.K, qt, D[3 * p.g], D[3 * p.g + 1], D[3 * p.g + 2]); p.K = [K[0] + p.H[0], K[1] + p.H[1], K[2] + p.H[2]]; const qg = fois(p.qg ||= N4(), qt, lire(T0.b, p.g)), A = tourner(T0.A, qg, D[3 * p.f], D[3 * p.f + 1], D[3 * p.f + 2]); const ax = A[0] + p.K[0], ay = A[1] + p.K[1] - basT, az = A[2] + p.K[2]; const qf = fois(p.qf ||= N4(), qg, lire(T0.b, p.f)), qb = fois(p.qb ||= N4(), qf, lire(T0.b, p.b)), B = tourner(T0.B, qf, D[3 * p.b], D[3 * p.b + 1], D[3 * p.b + 2]);
      // la pose (à l'arrêt, un geste, en l'air), et le cycle de la marche : entre les deux
      const av = tourner(T0.v, qf, 0, 0, 1), cap = Math.atan2(av[0], av[2]), o = this.cycle(p, T0.o); let x = mix(ax, o.x, k), y = mix(ay, o.y, k), z = mix(az, o.z, k), X = mix(ax + B[0], o.px, k), Z = mix(az + B[2], o.pz, k), dl = o.lac - cap; dl = Math.atan2(Math.sin(dl), Math.cos(dl)); let lac = cap + dl * k; if (k > 0) { const s = Math.sin(o.lac / 2), t = Math.cos(o.lac / 2), a = Math.sin(o.r / 2), b = Math.cos(o.r / 2), a2 = Math.sin(o.or / 2), b2 = Math.cos(o.or / 2), n1 = T0.c, n2 = T0.d; n1[0] = t * a; n1[1] = s * b; n1[2] = -s * a; n1[3] = t * b; n2[0] = t * a2; n2[1] = s * b2; n2[2] = -s * a2; n2[3] = t * b2; melanger(qf, qf, n1, k); melanger(qb, qb, n2, k); }
      // planté : le point sous la pointe du pied ne bouge plus dans le monde
      if (p.neuf) { p.neuf = false; p.o[0] = p.o[1] = p.lacet = p.y = 0; } else if (p.colle) p.colle = 0; /* (il vient de se poser : exactement où il était) */ else if (p.pose && !p.suit) { p.o[0] = borne(p.mx - X, -0.75, 0.75); p.o[1] = borne(p.mz - Z, -0.75, 0.75); let l = p.mc - lac; l = Math.atan2(Math.sin(l), Math.cos(l)); p.lacet = borne(l, -1.2, 1.2); }
      const ox = p.o[0] * F, oz = p.o[1] * F, la = p.lacet * F; p.p[0] = X + p.o[0]; p.p[1] = Z + p.o[1]; p.cap = lac + p.lacet; p.mx = p.p[0]; p.mz = p.p[1]; p.mc = p.cap; // (si on recalcule la même image, rien ne glisse)
      const sl = Math.sin(la), cl = Math.cos(la), rx = x - X, rz = z - Z; x = X + ox + rx * cl + rz * sl; z = Z + oz - rx * sl + rz * cl; y += p.y * F + (pied ? pied[c] * pw : 0); if (Math.abs(la) > 1e-4) { const n = T0.c; n[0] = n[2] = 0; n[1] = Math.sin(la / 2); n[3] = Math.cos(la / 2); fois(T0.d, n, qf); for (let e = 0; e < 4; e++) qf[e] = T0.d[e]; fois(T0.d, n, qb); for (let e = 0; e < 4; e++) qb[e] = T0.d[e]; }
      const nn = pied?.[`n${c}`]; if (nn && pw > 0.3 && this.auSol !== false) { const n = entre(T0.c, 0, 1, 0, nn[0] * pw, 1 - (1 - nn[1]) * pw, nn[2] * pw), colle = 1 - k * (p.aTerre ? 0 : lisse(Math.min(p.u, 1 - p.u) * 5)); if (colle > 0.02) { melanger(n, ID4, n, colle); fois(T0.d, n, qf); for (let e = 0; e < 4; e++) qf[e] = T0.d[e]; fois(T0.d, n, qb); for (let e = 0; e < 4; e++) qb[e] = T0.d[e]; } }
      p.A[0] = x; p.A[1] = y; p.A[2] = z; p.la = la; const d = Math.hypot(x - p.H[0], z - p.H[2]), Lm = this.L * 0.985, vy = p.H[1] - y, maxi = Math.sqrt(Math.max(0.05, Lm * Lm - d * d)); if (this.auSol !== false && (p.pose || k < 0.5) && vy > maxi) manque = Math.max(manque, vy - maxi);
    }
    // une jambe trop courte pour rester plantée : le bassin descend
    const besoin = Math.min(manque, 0.17) * F; this.haut += (besoin - this.haut) * (besoin > this.haut ? 0.55 : 0.18); const desc = this.haut - this.ecrase * F; sq.baisse = basT - desc;
    for (const c of ["l", "r"]) {
      const p = this.pieds[c], hx = p.H[0], hy = p.H[1] - desc, hz = p.H[2], { l1, l2, L } = this; let dx = p.A[0] - hx, dy = p.A[1] - hy, dz = p.A[2] - hz, d = Math.hypot(dx, dy, dz) || 1e-4; dx /= d; dy /= d; dz /= d; const s0 = 0.955 * L, s1 = 0.040 * L; if (d > s0) d = s0 + s1 * (1 - Math.exp(-(d - s0) / s1)); d = Math.max(d, 0.18 * L); // (le genou ne claque pas : il s'approche tout doucement du bout)
      // le genou : devant, un peu ouvert, dans le sens du pied
      const kx0 = p.K[0] - p.H[0], ky0 = p.K[1] - p.H[1], kz0 = p.K[2] - p.H[2]; let gx = mix(kx0 - dx * (kx0 * dx + ky0 * dy + kz0 * dz), 0, 0), gy = ky0 - dy * (kx0 * dx + ky0 * dy + kz0 * dz), gz = kz0 - dz * (kx0 * dx + ky0 * dy + kz0 * dz); const gl = Math.hypot(gx, gy, gz), an = this.angle * RAD + p.s * 5 * RAD + p.la * 0.5, bx = Math.sin(an), bz = Math.cos(an), kb = Math.max(k, gl < 0.02 ? 1 : 0); const pf = Math.min(1, gl / 0.05); gx = mix(gl > 1e-4 ? (gx / gl) * pf : 0, bx, kb) + bx * (1 - pf) * (1 - kb); gy = mix(gl > 1e-4 ? (gy / gl) * pf : 0, 0.12, kb); gz = mix(gl > 1e-4 ? (gz / gl) * pf : 0, bz, kb) + bz * (1 - pf) * (1 - kb); let pr = gx * dx + gy * dy + gz * dz; gx -= dx * pr; gy -= dy * pr; gz -= dz * pr; const g2 = Math.hypot(gx, gy, gz) || 1; gx /= g2; gy /= g2; gz /= g2;
      const a = (l1 * l1 - l2 * l2 + d * d) / (2 * d), h = Math.sqrt(Math.max(0, l1 * l1 - a * a)), ex = dx * a + gx * h, ey = dy * a + gy * h, ez = dz * a + gz * h, fx = dx * d - ex, fy = dy * d - ey, fz = dz * d - ez;
      // les cuisses et les mollets : la plus petite rotation depuis la pose (ils gardent leur torsion)
      const k1 = Math.hypot(kx0, ky0, kz0) || 1, q1 = entre(T0.c, kx0 / k1, ky0 / k1, kz0 / k1, ex / l1, ey / l1, ez / l1), qt = fois(T0.d, q1, p.qt); if (F < 1) melanger(qt, p.qt, qt, F);
      const m0 = tourner(T0.v, fois(T0.e, qt, lire(T0.f, p.g)), D[3 * p.f], D[3 * p.f + 1], D[3 * p.f + 2]), ml = Math.hypot(...m0) || 1, fl = Math.hypot(fx, fy, fz) || 1, qg = fois(T0.g, entre(T0.c, m0[0] / ml, m0[1] / ml, m0[2] / ml, fx / fl, fy / fl, fz / fl), T0.e); if (F < 1) melanger(qg, p.qg, qg, F);
      met(p.t, fois(T0.i, inverse(T0.f, qp), qt)); met(p.g, fois(T0.i, inverse(T0.f, qt), qg)); met(p.f, fois(T0.i, inverse(T0.f, qg), p.qf)); met(p.b, fois(T0.i, inverse(T0.f, p.qf), p.qb));
    }
  }
}
const ID4 = [0, 0, 0, 1];
