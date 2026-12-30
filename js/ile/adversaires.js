// LES ADVERSAIRES : des pirates joués par l'ordinateur. Ils cherchent un fruit, se battent, esquivent, et grimpent quand la mer monte.
import { borne, mix } from "./outils.js"; import { GRILLE, TERRE, CENTRE, GRANDE, auCratere } from "./etendue.js";

const al = (a, b) => a + Math.random() * (b - a), hyp = Math.hypot;
export const NOMS = ["Barbe-Plate", "La Moule", "Capitaine Crachin", "Jambe d'Allumette", "Œil-de-Thon", "Grand-Mât", "La Murène", "Tonton Cabillaud", "Dame Bigorneau", "Rhum-Raisin", "P'tit Tonneau", "Vent-Debout", "La Sardine", "Fil-à-Plomb", "Mal-de-Mer", "Cale-Sèche", "Marée-Basse", "Double-Nœud", "La Bernique", "Sel-Fin"];

// les chemins : une carte grossière de l'île où l'on calcule le trajet le moins pénible
export class Chemins {
  constructor(monde) {
    const n = this.n = GRILLE.n, L = this.L = GRILLE.L, c = this.c = L / n, X0 = this.X0 = GRILLE.x - L / 2, Z0 = this.Z0 = GRILLE.z - L / 2, h = this.h = new Float32Array(n * n), k = this.k = new Float32Array(n * n); this.monde = monde;
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) h[j * n + i] = monde.carte.hauteur((i + 0.5) * c + X0, (j + 0.5) * c + Z0); k.fill(1); for (const b of monde.blocs) if (!b.fantome && b.y + b.e[1] > monde.carte.hauteur(b.x, b.z) + 0.9 && b.y - b.e[1] < monde.carte.hauteur(b.x, b.z) + 1.6) { const p = this.case(b.x, b.z); if (p >= 0) k[p] = 5; }
    this.g = new Float32Array(n * n); this.p = new Int32Array(n * n); this.v = new Int32Array(n * n); this.t = 0;
  }
  case(x, z) { const i = Math.floor((x - this.X0) / this.c), j = Math.floor((z - this.Z0) / this.c); return i < 0 || j < 0 || i >= this.n || j >= this.n ? -1 : j * this.n + i; }
  trouver(x0, z0, x1, z1) {
    const n = this.n, a = this.case(x0, z0), b = this.case(x1, z1); if (a < 0 || b < 0) return null; const { g, p, v, h, k, c } = this, t = ++this.t, eau = this.monde.niveau, bi = b % n, bj = (b / n) | 0, T = [[0, a]]; g[a] = 0; p[a] = -1; v[a] = t; let tours = 0; const mont = (x) => { let i = T.length; T.push(x); while (i > 0) { const q = (i - 1) >> 1; if (T[q][0] <= x[0]) break; T[i] = T[q]; i = q; } T[i] = x; }, des = () => { const r = T[0], x = T.pop(); if (T.length) { let i = 0; for (;;) { let q = i * 2 + 1; if (q >= T.length) break; if (q + 1 < T.length && T[q + 1][0] < T[q][0]) q++; if (T[q][0] >= x[0]) break; T[i] = T[q]; i = q; } T[i] = x; } return r; };
    while (T.length && tours++ < 14000) { const [, q] = des(); if (q === b) break; const i = q % n, j = (q / n) | 0, d0 = g[q]; for (let y = -1; y <= 1; y++) for (let x = -1; x <= 1; x++) { if (!x && !y) continue; const I = i + x, J = j + y; if (I < 1 || J < 1 || I > n - 2 || J > n - 2) continue; const r = J * n + I, l = hyp(x, y) * c, m = (h[r] - h[q]) / l; if (m > 1.25) continue; const d = d0 + l * (1 + (m > 0 ? 3.2 * m * m : 0.4 * m * m)) * k[r] * (h[r] < eau - 0.9 ? 7 : 1); if (v[r] !== t || d < g[r] - 1e-4) { v[r] = t; g[r] = d; p[r] = q; mont([d + hyp(I - bi, J - bj) * c, r]); } } }
    if (v[b] !== t) return null; const L = []; for (let q = b; q >= 0 && L.length < 400; q = p[q]) L.push([(q % n + 0.5) * c + this.X0, (((q / n) | 0) + 0.5) * c + this.Z0]); L.reverse(); return L;
  }
}

export class Cerveau {
  constructor(jeu, p, talent) { Object.assign(this, { jeu, p, talent, t: al(0, 0.5), but: null, chemin: null, ic: 0, cible: null, cote: Math.random() < 0.5 ? 1 : -1, tc: 0, saut: 0, bloque: 0, bx: 0, bz: 0, tb: 0, tir: al(0.3, 1), vue: 0, err: 0, erh: 0, c: { mx: 0, mz: 0, saut: false, tenu: false, elan: false }, atter: null, patience: 0, evite: new Map(), erre: 0 }); }
  // vers où aller, quand la mer monte ou quand il n'y a personne
  haut() { const { jeu } = this, V = jeu.carte.refuge; if (V) { const a = al(0, 6.283), q = al(V.r0 + 1.6, V.r1 - 1.2); return { x: V.x + Math.cos(a) * q, z: V.z + Math.sin(a) * q }; } const S = jeu.carte.lieux.sommet; return { x: S.x + al(-7, 7), z: S.z + al(-7, 7) }; }
  vers(x, z, force = false) { if (!force && this.chemin && this.but && hyp(this.but.x - x, this.but.z - z) < 5) return; this.but = { x, z }; const d = hyp(x - this.p.x, z - this.p.z); if (d < 9) { this.chemin = [[x, z]]; this.ic = 0; return; } if (this.jeu.quotaChemins <= 0) return; this.jeu.quotaChemins--; const c = this.jeu.chemins.trouver(this.p.x, this.p.z, x, z); this.chemin = c && c.length > 1 ? c : [[x, z]]; this.ic = Math.min(1, this.chemin.length - 1); }
  penser(dt) {
    const { jeu, p, c } = this; c.saut = c.elan = false; c.tenu = false; if (!p.vivant) { c.mx = c.mz = 0; return c; } this.t -= dt; this.tc -= dt; this.tir -= dt;
    if (p.barque) return this.ramer(dt);
    if (this.t <= 0) { this.t = al(0.28, 0.5); this.decider(); }
    // suivre le chemin
    let mx = 0, mz = 0; if (this.chemin) { while (this.ic < this.chemin.length - 1 && hyp(this.chemin[this.ic][0] - p.x, this.chemin[this.ic][1] - p.z) < 2.6) this.ic++; const [x, z] = this.chemin[this.ic], d = hyp(x - p.x, z - p.z); if (d > 0.7) { mx = (x - p.x) / d; mz = (z - p.z) / d; } else if (this.ic >= this.chemin.length - 1) this.chemin = null; }
    // il piétine depuis quatre secondes ? il laisse tomber ce qu'il voulait, et part ailleurs un instant
    this.tp4 = (this.tp4 || 0) + dt; if (this.tp4 > 3.6) { const d = hyp(p.x - (this.px4 ?? 1e9), p.z - (this.pz4 ?? 1e9)); this.tp4 = 0; this.px4 = p.x; this.pz4 = p.z; if ((mx || mz) && d < 3.2 && !this.voit && p.gele <= 0) { if (this.vise_) this.evite.set(this.vise_, jeu.t + 26); this.erre = al(1.1, 1.9); this.ea = al(0, 6.283); this.chemin = this.but = null; } }
    const e = this.cible; if (e && e.vivant && this.voit) { // le combat : garder la bonne distance, tourner autour, ne pas rester droit
      const dx = e.x - p.x, dz = e.z - p.z, d = hyp(dx, dz) || 1, P = jeu.pouvoirs.F[p.fruit || "rien"].portee * 0.62; if (this.tc <= 0) { this.tc = al(0.7, 1.9); this.cote = Math.random() < 0.5 ? -this.cote : this.cote; if (Math.random() < 0.40 * this.talent) c.saut = true; if (Math.random() < 0.22 && d < 18) c.elan = true; } const a = borne((d - P) / 7, -1, 1), fuite = p.vie < 28 && e.vie > 40 ? -0.9 : 0, av = borne(a + fuite, -1, 1); if (!this.presse) { mx = dx / d * av - dz / d * this.cote * 0.85; mz = dz / d * av + dx / d * this.cote * 0.85; const l = hyp(mx, mz) || 1; mx /= l; mz /= l; } this.viser(dt, e, d);
    } else { if (mx || mz) { const v = Math.atan2(mx, mz), k = ((v - p.vise + Math.PI) % 6.283185 + 6.283185) % 6.283185 - Math.PI; p.vise += k * Math.min(1, dt * 6); } p.haut *= 1 - Math.min(1, dt * 4); }
    // éviter l'eau et les murs
    // quand son chemin passe par l'eau (d'un îlot à la grande terre), il se jette à la nage au lieu de tourner sur la plage
    const W = this.chemin?.[Math.min(this.ic + 1, this.chemin.length - 1)], nage = p.eau > 0.6 || Boolean(W && jeu.niveau - jeu.carte.hauteur(W[0], W[1]) > 0.6); if (this.erre > 0) { this.erre -= dt; mx = Math.sin(this.ea); mz = Math.cos(this.ea); if (p.sol && Math.random() < dt * 4) c.saut = true; }
    if (mx || mz) { const h0 = p.y, L = jeu.niveau, eval_ = (ax, az) => { const x = p.x + ax * 2.6, z = p.z + az * 2.6, h = jeu.monde.sol(x, z, p.y + 1.6, 0.2), prof = L - h, brule = auCratere(x, z); return (brule ? -4 : prof > 0.9 ? (nage ? -0.15 : -3) : 0) - (h - h0 > 2.4 ? 3 : h - h0 > 1.0 ? 0.35 : 0) - (h0 - h > 9 ? 0.6 : 0); }; let b = eval_(mx, mz), bx = mx, bz = mz; if (b < -0.5) for (const a of [0.6, -0.6, 1.2, -1.2, 1.9, -1.9]) { const x = mx * Math.cos(a) - mz * Math.sin(a), z = mz * Math.cos(a) + mx * Math.sin(a), s = eval_(x, z) - Math.abs(a) * 0.4; if (s > b) { b = s; bx = x; bz = z; } } mx = bx; mz = bz; }
    // coincé ? il saute, puis il cherche un autre passage
    this.tb += dt; if (this.tb > 0.5) { const d = hyp(p.x - this.bx, p.z - this.bz); this.bx = p.x; this.bz = p.z; this.tb = 0; if ((mx || mz) && d < 0.9 && p.gele <= 0) { this.bloque++; c.saut = true; if (this.bloque > 3) { this.bloque = 0; if (this.but) this.vers(this.but.x + al(-6, 6), this.but.z + al(-6, 6), true); this.cote = -this.cote; } } else this.bloque = 0; } if (p.mur && p.sol && Math.random() < dt * 7) c.saut = true; if (!p.sol && p.sauts === 1 && p.vy < 0.5 && this.bloque > 0) c.saut = true; if (p.eau > 0.9 && Math.random() < dt * 5) c.saut = true; for (const T of jeu.trous) { const dx = p.x - T.x, dz = p.z - T.z, d = hyp(dx, dz); if (d < T.R) { mx = dx / d; mz = dz / d; if (p.elanCd <= 0) c.elan = true; if (p.sol) c.saut = Math.random() < dt * 5; } }
    if (!p.sol && p.vy < -7 && p.y - jeu.monde.carte.hauteur(p.x, p.z) > 5) c.tenu = true; c.mx = mx; c.mz = mz; return c;
  }
  // dans sa barque : il rame vers une plage de son côté, et il contourne ce qui dépasse de l'eau
  ramer(dt) {
    const { jeu, p, c } = this, A = this.atter ||= jeu.barques.plagePour(p), dx = A.x - p.x, dz = A.z - p.z, d = hyp(dx, dz) || 1, a0 = Math.atan2(dx, dz), H = jeu.carte, L = jeu.niveau; let a = a0; this.ram = (this.ram || 0) + dt;
    if (d > 24) for (const e of [0, 0.4, -0.4, 0.8, -0.8, 1.3, -1.3, 1.8, -1.8]) { const x = Math.sin(a0 + e), z = Math.cos(a0 + e); if ([6, 12, 19].some((r) => H.hauteur(p.x + x * r, p.z + z * r) > L - 0.5 || jeu.ecueils?.some((e) => (p.x + x * r - e.x) ** 2 + (p.z + z * r - e.z) ** 2 < (e.r + 2.2) ** 2))) continue; a = a0 + e; break; }
    c.mx = Math.sin(a); c.mz = Math.cos(a); p.vise = p.barque.cap; p.haut = 0; if (this.ram > 40 && Math.random() < dt) c.saut = true; return c;
  }
  decider() {
    const { jeu, p } = this, S = jeu.carte.lieux.sommet; this.presse = false; const sol = jeu.carte.hauteur(p.x, p.z), menace = jeu.niveauVoulu(jeu.tp + 16) + 1.4;
    // qui est là ?
    let m = null, ms = 1e9; for (const e of jeu.pirates) { if (e === p || !e.vivant || e.largue) continue; const d = hyp(e.x - p.x, (e.y - p.y) * 1.3, e.z - p.z); if (d > 62) continue; const s = d - (e === p.dernier && jeu.t - p.dernierT < 5 ? 22 : 0) - (e === this.cible ? 7 : 0) - (100 - e.vie) * 0.12 + (e.moi ? jeu.clemence : 0); if (s < ms) { ms = s; m = e; } } this.cible = m; this.voit = false;
    if (m) { const o = { x: p.x, y: p.y + 1.5, z: p.z }, dx = m.x - p.x, dy = m.y + 1.1 - o.y, dz = m.z - p.z, d = hyp(dx, dy, dz) || 1, h = jeu.monde.rayon(o, { x: dx / d, y: dy / d, z: dz / d }, d); this.voit = !h || h.t > d - 1.2; this.dist = d; if (p.aveugle > 0) this.voit = false; }
    // le volcan crache : on s'écarte du cratère, tant que la mer le permet
    if (jeu.lave?.fureur > 0 && jeu.niveau < 30) { const V = jeu.carte.refuge, dx = p.x - V.x, dz = p.z - V.z, d = hyp(dx, dz) || 1; if (d < 40) { this.presse = true; this.vers(V.x + dx / d * 56, V.z + dz / d * 56, true); return; } }
    if (sol < menace || jeu.niveau > sol - 0.5) { this.presse = true; const h = this.haut(); if (!this.but || jeu.carte.hauteur(this.but.x, this.but.z) < menace) this.vers(h.x, h.z); else if (!this.chemin) this.vers(this.but.x, this.but.z, true); return; }
    if (!p.fruit) { let f = null, fd = 1e9; for (const x of jeu.fruits) { if (x.pris || x.bord || x.y < jeu.niveau || this.evite.get(x) > jeu.t) continue; const d = hyp(x.x - p.x, x.z - p.z) + Math.abs(x.y - p.y) * 1.5; if (d < fd) { fd = d; f = x; } } if (f && fd < 90 && (!this.voit || fd < 24 || this.dist > 20)) { if (this.voit && this.dist < 14) { /* il se défend d'abord */ } else { this.presse = fd < 30; this.vise_ = f; this.vers(f.x, f.z); return; } } }
    if (this.voit) return; if (m && ms < 46) { this.vers(m.x + al(-3, 3), m.z + al(-3, 3)); return; } if (!this.chemin) { this.patience = 0; const k = al(0, 6.283), h = Math.max(jeu.niveau + 3, 4), V = jeu.carte.refuge, u = borne(jeu.niveau / (GRANDE ? 34 : 20)); for (let i = 0; i < 8; i++) { const R = GRANDE ? mix(165, 23, borne(jeu.niveau / 40)) : mix(95, 14, borne(jeu.niveau / 30)), cx = V ? mix(CENTRE[0], V.x, u) : S.x * u, cz = V ? mix(CENTRE[1], V.z, u) : S.z * u, x = cx + Math.cos(k + i) * R * al(0.3, 1), z = cz + Math.sin(k + i) * R * al(0.3, 1); if (auCratere(x, z)) continue; if (jeu.carte.hauteur(x, z) > h) { this.vers(x, z); break; } } }
  }
  viser(dt, e, d) {
    const { jeu, p } = this, F = jeu.pouvoirs.F[p.fruit || "rien"], vit = { feu: 37, tenebres: 28, glace: 46, magma: 25, sable: 33 }[p.fruit] || 400, t = d / vit; if (this.vue <= 0) { this.vue = al(0.35, 0.8); const s = mix(0.115, 0.030, this.talent) * (1 + hyp(e.vx, e.vz) * 0.045); this.err = al(-s, s); this.erh = al(-s, s) * 0.6; } this.vue -= dt;
    const x = e.x + e.vx * t * 0.85, z = e.z + e.vz * t * 0.85, y = e.y + 1.05 + (e.sol ? 0 : e.vy * t * 0.4) + (p.fruit === "magma" ? d * 0.035 : 0), a = Math.atan2(x - p.x, z - p.z) + this.err, h = Math.atan2(y - p.y - 1.45, d) + this.erh, k = ((a - p.vise + Math.PI) % 6.283185 + 6.283185) % 6.283185 - Math.PI; p.vise += k * Math.min(1, dt * mix(5, 11, this.talent)); p.haut += (h - p.haut) * Math.min(1, dt * 9); if (Math.abs(k) > 0.22 || this.tir > 0 || p.aveugle > 0) return;
    const v = jeu.viseeDe(p, e); if (p.ulti >= 1 && d < 44 && Math.random() < 0.5) { if (p.fruit === "seisme" && d > 20) { /* trop loin */ } else if (jeu.pouvoirs.lancer(p, 2, v)) { this.tir = al(0.9, 1.6); return; } } if (p.fruit && p.cd[1] <= 0 && Math.random() < 0.5 && d < ({ feu: 16, foudre: 17, tenebres: 20, glace: 13, seisme: 18, lumiere: 22, magma: 26, sable: 26 }[p.fruit] || 15)) { if (jeu.pouvoirs.lancer(p, 1, v)) { this.tir = al(0.5, 1); return; } } if (!p.fruit && d < 3 && p.cd[1] <= 0) { jeu.pouvoirs.lancer(p, 1, v); this.tir = 0.5; return; } if (d < F.portee * 1.25 && jeu.pouvoirs.lancer(p, 0, v)) this.tir = F.cd[0] * al(0.9, 1.6) + mix(0.42, 0.06, this.talent); else this.tir = 0.1;
  }
}
