// LE MONDE SOLIDE : ce sur quoi on marche, ce qui arrête, ce qui casse. Chaque bâtiment est fait de blocs qui se tiennent entre
// eux : un bloc cassé, et ce qui ne repose plus sur rien s'écroule.
import { THREE } from "./outils.js";

const MAILLE = 4, clef = (i, k) => (i + 512) * 1024 + (k + 512);
export const MATS = { bois: { l: 7, pv: 30, poids: 0.6, eclats: "bois", brule: 1 }, pierre: { l: 8, pv: 95, poids: 1.6, eclats: "pierre" }, enduit: { l: 9, pv: 55, poids: 1.1, eclats: "platre" }, tuile: { l: 10, pv: 18, poids: 0.8, eclats: "tuile" }, chaume: { l: 11, pv: 14, poids: 0.3, eclats: "paille", brule: 2 }, pave: { l: 12, pv: 160, poids: 1.8, eclats: "pierre" }, roche: { l: 3, pv: 220, poids: 2, eclats: "pierre" }, fer: { l: 8, pv: 80, poids: 2, eclats: "metal" }, toile: { l: 9, pv: 8, poids: 0.15, eclats: "toile", brule: 2 } };

export class Monde {
  constructor(carte) { this.carte = carte; this.blocs = []; this.ronds = []; this.G = new Map(); this.R = new Map(); this.groupes = []; this.niveau = 0; this.o = { x: 0, y: 1, z: 0 }; }
  // ---------- ranger par petits carrés, pour ne regarder que ce qui est près
  _cases(b, f) { const r = b.rayon, i0 = Math.floor((b.x - r) / MAILLE), i1 = Math.floor((b.x + r) / MAILLE), k0 = Math.floor((b.z - r) / MAILLE), k1 = Math.floor((b.z + r) / MAILLE); for (let i = i0; i <= i1; i++) for (let k = k0; k <= k1; k++) f(clef(i, k)); }
  // un bloc : son centre, ses demi-tailles, sa rotation (quaternion)
  tourner(b) { // sa rotation, et la boîte droite qui l'entoure
    const [x, y, z, w] = b.q; b.m = [1 - 2 * (y * y + z * z), 2 * (x * y + w * z), 2 * (x * z - w * y), 2 * (x * y - w * z), 1 - 2 * (x * x + z * z), 2 * (y * z + w * x), 2 * (x * z + w * y), 2 * (y * z - w * x), 1 - 2 * (x * x + y * y)];
    const [hx, hy, hz] = b.h, m = b.m, ex = Math.abs(m[0]) * hx + Math.abs(m[3]) * hy + Math.abs(m[6]) * hz, ey = Math.abs(m[1]) * hx + Math.abs(m[4]) * hy + Math.abs(m[7]) * hz, ez = Math.abs(m[2]) * hx + Math.abs(m[5]) * hy + Math.abs(m[8]) * hz; b.e = [ex, ey, ez]; return b;
  }
  bloc(b) {
    b.q ||= [0, 0, 0, 1]; this.tourner(b); const [hx, hy, hz] = b.h; b.rayon = Math.max(b.e[0], b.e[2]); b.pv0 = b.pv ??= (MATS[b.mat]?.pv || 40) * Math.min(3, Math.max(0.35, hx * hy * hz * 14)); b.vie = true; b.i = this.blocs.length; this.blocs.push(b);
    this._cases(b, (c) => { let l = this.G.get(c); if (!l) this.G.set(c, l = []); l.push(b); }); return b;
  }
  // un bloc qu'on ne dessine pas, qui ne casse pas, et qui bouge un peu (le pont du bateau) : on le range large, puis on le replace à chaque image
  mobile(b, marge = 1.1) { this.tourner(b); Object.assign(b, { mat: b.mat || "bois", pv: 1e9, pv0: 1e9, vie: true, solide: true, cache: true, mobile: true, i: -1, v: [], rayon: Math.max(b.e[0], b.e[2]) + marge }); this._cases(b, (c) => { let l = this.G.get(c); if (!l) this.G.set(c, l = []); l.push(b); }); return b; }
  rond(r) { r.rayon = r.r; r.vie = true; this.ronds.push(r); this._cases(r, (c) => { let l = this.R.get(c); if (!l) this.R.set(c, l = []); l.push(r); }); return r; } // un tronc, un rocher : un cylindre debout
  // un ensemble de blocs qui se tiennent : qui touche qui, qui touche le sol
  lier(blocs, nom = "") { const g = { nom, blocs, casse: false }; for (const b of blocs) { b.g = g; b.v = []; b.ancre = b.ancre ?? (b.y - b.e[1] < this.carte.hauteur(b.x, b.z) + 0.35); } const J = 0.07; for (let i = 0; i < blocs.length; i++) { const a = blocs[i]; for (let j = i + 1; j < blocs.length; j++) { const b = blocs[j]; if (Math.abs(a.x - b.x) < a.e[0] + b.e[0] + J && Math.abs(a.y - b.y) < a.e[1] + b.e[1] + J && Math.abs(a.z - b.z) < a.e[2] + b.e[2] + J) { a.v.push(b); b.v.push(a); } } } this.groupes.push(g); return g; }
  // ---------- le sol sous un point : le terrain, ou le dessus d'un bloc
  sol(x, z, y, marche = 0.5) {
    let h = this.carte.hauteur(x, z), b0 = null; const l = this.G.get(clef(Math.floor(x / MAILLE), Math.floor(z / MAILLE))); if (l) for (const b of l) { if (!b.vie || b.fantome || Math.abs(x - b.x) > b.e[0] || Math.abs(z - b.z) > b.e[2] || b.y - b.e[1] > y + marche || b.y + b.e[1] < h) continue; const t = this._haut(b, x, z); if (t !== null && t <= y + marche && t > h) { h = t; b0 = b; } }
    const c = this.R.get(clef(Math.floor(x / MAILLE), Math.floor(z / MAILLE))); if (c) for (const r of c) if (r.vie && r.dessus) { const d = Math.hypot(x - r.x, z - r.z); if (d < r.r * 0.86) { const t = r.y + r.h * Math.sqrt(Math.max(0, 1 - (d / r.r) ** 2 * 0.72)); if (t <= y + marche && t > h) { h = t; b0 = r; } } }
    if (this.pierre) { const q = this.pierre.sol(x, z, y, marche, h); if (q) { h = this.pierre.h; b0 = q; } } this.dessous = b0; return h; // (this.pierre : la vraie forme des rochers, pierre.js)
  }
  _haut(b, x, z) { // à quelle hauteur une verticale sort du bloc, par le haut
    const m = b.m, dx = x - b.x, dz = z - b.z, o = [m[0] * dx + m[2] * dz, m[3] * dx + m[5] * dz, m[6] * dx + m[8] * dz], d = [m[1], m[4], m[7]]; let a = -1e9, c = 1e9; for (let i = 0; i < 3; i++) { if (Math.abs(d[i]) < 1e-5) { if (Math.abs(o[i]) > b.h[i]) return null; continue; } let t0 = (-b.h[i] - o[i]) / d[i], t1 = (b.h[i] - o[i]) / d[i]; if (t0 > t1) [t0, t1] = [t1, t0]; a = Math.max(a, t0); c = Math.min(c, t1); } return a > c ? null : b.y + c;
  }
  // ---------- repousser une boule hors de tout ; renvoie ce qu'on a touché
  repousser(p, r, { mur = false } = {}) {
    let touche = null; const i0 = Math.floor((p.x - r) / MAILLE), i1 = Math.floor((p.x + r) / MAILLE), k0 = Math.floor((p.z - r) / MAILLE), k1 = Math.floor((p.z + r) / MAILLE); for (let i = i0; i <= i1; i++) for (let k = k0; k <= k1; k++) {
      const l = this.G.get(clef(i, k)); if (l) for (const b of l) { if (!b.vie || b.fantome || (mur && b.marche) || Math.abs(p.x - b.x) > b.e[0] + r || Math.abs(p.y - b.y) > b.e[1] + r || Math.abs(p.z - b.z) > b.e[2] + r) continue; const m = b.m, dx = p.x - b.x, dy = p.y - b.y, dz = p.z - b.z, u = m[0] * dx + m[1] * dy + m[2] * dz, v = m[3] * dx + m[4] * dy + m[5] * dz, w = m[6] * dx + m[7] * dy + m[8] * dz, [hx, hy, hz] = b.h; let cu = Math.max(-hx, Math.min(hx, u)), cv = Math.max(-hy, Math.min(hy, v)), cw = Math.max(-hz, Math.min(hz, w)), nu = u - cu, nv = v - cv, nw = w - cw, d = Math.hypot(nu, nv, nw), s;
        if (d > r) continue; if (d < 1e-5) { const a = hx - Math.abs(u), c = hy - Math.abs(v), e = hz - Math.abs(w); nu = nv = nw = 0; if (a <= c && a <= e) { nu = Math.sign(u) || 1; s = a + r; } else if (c <= e) { nv = Math.sign(v) || 1; s = c + r; } else { nw = Math.sign(w) || 1; s = e + r; } d = 1; } else s = r - d; nu /= d; nv /= d; nw /= d; let nx = m[0] * nu + m[3] * nv + m[6] * nw, ny = m[1] * nu + m[4] * nv + m[7] * nw, nz = m[2] * nu + m[5] * nv + m[8] * nw; if (mur) { if (Math.abs(ny) > 0.75) continue; const q = Math.hypot(nx, nz) || 1; nx /= q; nz /= q; ny = 0; } p.x += nx * s; p.y += ny * s; p.z += nz * s; touche = b; this.n = [nx, ny, nz]; }
      const c = this.R.get(clef(i, k)); if (c) for (const q of c) { if (!q.vie) continue; const dx = p.x - q.x, dz = p.z - q.z, d = Math.hypot(dx, dz), R = q.dessus ? q.r * Math.sqrt(Math.max(0, 1 - ((p.y - q.y) / (q.h * 1.02)) ** 2)) : q.r; if (p.y > q.y + q.h + r * 0.5 || p.y < q.y - 1.2 || d > R + r || R < 0.05) continue; const s = R + r - d, nx = d > 1e-4 ? dx / d : 1, nz = d > 1e-4 ? dz / d : 0; p.x += nx * s; p.z += nz * s; touche = q; this.n = [nx, 0, nz]; }
    } if (this.pierre) { const q = this.pierre.repousser(p, r, mur); if (q) { touche = q; this.n = [...this.pierre.n]; } } return touche;
  }
  // ---------- un rayon : le premier obstacle (terrain, bloc, tronc), sa distance et sa normale
  rayon(o, d, max = 200, { terrain = true, blocs = true } = {}) {
    let t = max, quoi = null, n = [0, 1, 0]; if (terrain) { const a = this.carte.rayon(o.x, o.y, o.z, d.x, d.y, d.z, max); if (a !== null && a < t) { t = a; quoi = "sol"; const q = this.carte.normale(o.x + d.x * a, o.z + d.z * a, {}); n = [q.x, q.y, q.z]; } }
    if (!blocs) return quoi ? { t, quoi, n } : null; if (this.pierre) { const q = this.pierre.rayon(o, d, t); if (q) { t = q.t; quoi = q.quoi; n = q.n; } } let x = Math.floor(o.x / MAILLE), z = Math.floor(o.z / MAILLE); const sx = Math.sign(d.x) || 1, sz = Math.sign(d.z) || 1, tx = Math.abs(MAILLE / (d.x || 1e-9)), tz = Math.abs(MAILLE / (d.z || 1e-9)); let ax = ((x + (sx > 0 ? 1 : 0)) * MAILLE - o.x) / (d.x || 1e-9), az = ((z + (sz > 0 ? 1 : 0)) * MAILLE - o.z) / (d.z || 1e-9), av = 0; if (ax < 0) ax = 1e9; if (az < 0) az = 1e9; const vu = this.vu = (this.vu || 0) + 1;
    for (let g = 0; g < 140 && av < t; g++) {
      const c = clef(x, z), l = this.G.get(c); if (l) for (const b of l) { if (!b.vie || b.vu === vu) continue; b.vu = vu; const m = b.m, px = o.x - b.x, py = o.y - b.y, pz = o.z - b.z; let a = -1e9, e = 1e9, ia = 0, sa = 1; for (let i = 0; i < 3; i++) { const q = m[i * 3] * px + m[i * 3 + 1] * py + m[i * 3 + 2] * pz, w = m[i * 3] * d.x + m[i * 3 + 1] * d.y + m[i * 3 + 2] * d.z; if (Math.abs(w) < 1e-7) { if (Math.abs(q) > b.h[i]) { a = 1e9; break; } continue; } let t0 = (-b.h[i] - q) / w, t1 = (b.h[i] - q) / w, s = -1; if (t0 > t1) { [t0, t1] = [t1, t0]; s = 1; } if (t0 > a) { a = t0; ia = i; sa = s; } e = Math.min(e, t1); } if (a <= e && a > 0 && a < t) { t = a; quoi = b; n = [m[ia * 3] * sa, m[ia * 3 + 1] * sa, m[ia * 3 + 2] * sa]; } }
      const k = this.R.get(c); if (k) for (const r of k) { if (!r.vie || r.vu === vu) continue; r.vu = vu; const px = o.x - r.x, pz = o.z - r.z, A = d.x * d.x + d.z * d.z, B = px * d.x + pz * d.z, D = B * B - A * (px * px + pz * pz - r.r * r.r); if (D < 0 || A < 1e-9) continue; const a = (-B - Math.sqrt(D)) / A, y = o.y + d.y * a; if (a > 0 && a < t && y > r.y - 0.5 && y < r.y + r.h) { t = a; quoi = r; const i = 1 / r.r; n = [(px + d.x * a) * i, 0, (pz + d.z * a) * i]; } }
      if (ax < az) { av = ax; ax += tx; x += sx; } else { av = az; az += tz; z += sz; }
    } return quoi ? { t, quoi, n } : null;
  }
  // ---------- casser : une force en un point ; renvoie les blocs détruits, puis ceux qui s'écroulent
  frapper(x, y, z, R, force, { brule = 0 } = {}) {
    const casse = [], tombe = [], G = new Set(), vu = this.vu = (this.vu || 0) + 1, i0 = Math.floor((x - R) / MAILLE), i1 = Math.floor((x + R) / MAILLE), k0 = Math.floor((z - R) / MAILLE), k1 = Math.floor((z + R) / MAILLE); for (let i = i0; i <= i1; i++) for (let k = k0; k <= k1; k++) { const l = this.G.get(clef(i, k)); if (l) for (const b of l) { if (!b.vie || b.vu === vu || b.solide) continue; b.vu = vu; const dx = Math.max(0, Math.abs(b.x - x) - b.e[0]), dy = Math.max(0, Math.abs(b.y - y) - b.e[1]), dz = Math.max(0, Math.abs(b.z - z) - b.e[2]), d = Math.hypot(dx, dy, dz); if (d > R) continue; b.pv -= force * (1 - (d / R) ** 2 * 0.75); if (brule && MATS[b.mat]?.brule) b.feu = Math.max(b.feu || 0, brule); if (b.pv <= 0) { this.oter(b); casse.push(b); if (b.g) G.add(b.g); } } }
    for (const g of G) tombe.push(...this.ecrouler(g)); return { casse, tombe };
  }
  oter(b) { b.vie = false; if (b.g) b.g.casse = true; }
  ecrouler(g) { const vu = this.vu = (this.vu || 0) + 1, P = []; for (const b of g.blocs) if (b.vie && b.ancre) { b.vu = vu; P.push(b); } while (P.length) for (const v of P.pop().v) if (v.vie && v.vu !== vu) { v.vu = vu; P.push(v); } const t = []; for (const b of g.blocs) if (b.vie && b.vu !== vu) { this.oter(b); t.push(b); } return t; }
  // un cylindre qui change de place (une barque qu'on échoue ailleurs)
  bougerRond(r, x, y, z) { this._cases(r, (c) => { const l = this.R.get(c), i = l ? l.indexOf(r) : -1; if (i >= 0) l.splice(i, 1); }); r.x = x; r.y = y; r.z = z; this._cases(r, (c) => { let l = this.R.get(c); if (!l) this.R.set(c, l = []); l.push(r); }); }
  ronds_(x, z, R) { const l = [], vu = this.vu = (this.vu || 0) + 1; for (let i = Math.floor((x - R) / MAILLE); i <= Math.floor((x + R) / MAILLE); i++) for (let k = Math.floor((z - R) / MAILLE); k <= Math.floor((z + R) / MAILLE); k++) for (const r of this.R.get(clef(i, k)) || []) if (r.vie && r.vu !== vu) { r.vu = vu; if (Math.hypot(r.x - x, r.z - z) < R + r.r) l.push(r); } return l; }
  reparer() { for (const b of this.blocs) { b.vie = true; b.pv = b.pv0; b.feu = 0; } for (const r of this.ronds) { r.vie = true; r.pv = r.pv0; } for (const g of this.groupes) g.casse = false; }
}
export const quat = (ax, ay, az, a) => { const s = Math.sin(a / 2), l = Math.hypot(ax, ay, az) || 1; return [ax / l * s, ay / l * s, az / l * s, Math.cos(a / 2)]; };
export const qmul = (a, b) => [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0], a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]];
export const qrot = (q, v) => { const [x, y, z, w] = q, a = 2 * (y * v[2] - z * v[1]), b = 2 * (z * v[0] - x * v[2]), c = 2 * (x * v[1] - y * v[0]); return [v[0] + w * a + y * c - z * b, v[1] + w * b + z * a - x * c, v[2] + w * c + x * b - y * a]; };
