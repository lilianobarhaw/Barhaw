// LA VRAIE PIERRE : les rochers et les falaises tels qu'on les voit. Un pas, une balle ou la caméra rencontrent leur forme exacte (le modèle
// léger, rangé dans un petit arbre de boîtes), et plus un cylindre à peu près de la même taille : on marche dessus, on s'y cogne, et
// personne ne se retrouve à moitié dans un rocher.
import { THREE } from "./outils.js";

const CASE = 6, clef = (i, k) => (i + 512) * 1024 + (k + 512), DEBOUT = 0.50; // DEBOUT : une surface où l'on tient (la hauteur de sa normale)
const S = new Int32Array(96); // la pile, pour descendre dans les arbres

// les triangles d'un modèle, rangés : chaque nœud a sa boîte ; une feuille a quelques triangles (un coin et deux côtés)
function ranger(g) {
  const P = g.attributes.position.array, I = g.index.array, n = I.length / 3, ordre = Uint32Array.from({ length: n }, (_, i) => i), C = new Float32Array(3 * n), B = [], N = [];
  for (let t = 0; t < n; t++) for (let k = 0; k < 3; k++) C[3 * t + k] = (P[3 * I[3 * t] + k] + P[3 * I[3 * t + 1] + k] + P[3 * I[3 * t + 2] + k]) / 3;
  const couper = (a, b) => {
    const q = N.length / 2, lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9], cl = [1e9, 1e9, 1e9], ch = [-1e9, -1e9, -1e9]; N.push(0, 0); B.push(0, 0, 0, 0, 0, 0);
    for (let i = a; i < b; i++) { const t = ordre[i]; for (let k = 0; k < 3; k++) { for (let v = 0; v < 3; v++) { const x = P[3 * I[3 * t + v] + k]; if (x < lo[k]) lo[k] = x; if (x > hi[k]) hi[k] = x; } const c = C[3 * t + k]; if (c < cl[k]) cl[k] = c; if (c > ch[k]) ch[k] = c; } }
    for (let k = 0; k < 3; k++) { B[6 * q + k] = lo[k]; B[6 * q + 3 + k] = hi[k]; } if (b - a <= 4) { N[2 * q] = -1 - a; N[2 * q + 1] = b - a; return q; }
    const e = [0, 1, 2].map((k) => ch[k] - cl[k]), k = e[0] > e[1] ? (e[0] > e[2] ? 0 : 2) : e[1] > e[2] ? 1 : 2, m = (a + b) >> 1; ordre.set(ordre.slice(a, b).sort((x, y) => C[3 * x + k] - C[3 * y + k]), a); const u = couper(a, m), v = couper(m, b); N[2 * q] = u; N[2 * q + 1] = v; return q;
  }; couper(0, n);
  const T = new Float32Array(9 * n); ordre.forEach((t, i) => { for (let k = 0; k < 3; k++) { const a = P[3 * I[3 * t] + k]; T[9 * i + k] = a; T[9 * i + 3 + k] = P[3 * I[3 * t + 1] + k] - a; T[9 * i + 6 + k] = P[3 * I[3 * t + 2] + k] - a; } }); return { B: Float32Array.from(B), N: Int32Array.from(N), T };
}

// L : les rochers posés (falaises.js) ; finesse : quel modèle prendre ; sans : ceux qui ont déjà leurs propres formes
export function creerPierre(moules, L, { finesse = 2, sans = [] } = {}) {
  const arbres = moules.map((m) => (sans.includes(m.nom) ? null : ranger(m.lods[finesse]))), G = new Map(), R = [], mi = new THREE.Matrix4(); let vu = 0, tr = -1, PX = 0, PY = 0, PZ = 0, PD = 0, PA = 0; // (P : le point de pierre le plus proche, sa distance au carré, et à quel point sa face nous regarde)
  for (const e of L) {
    const A = arbres[e.k]; if (!A) continue; const m = e.m.elements, b = A.B, lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (let c = 0; c < 8; c++) { const x = b[c & 1 ? 3 : 0], y = b[c & 2 ? 4 : 1], z = b[c & 4 ? 5 : 2]; for (let k = 0; k < 3; k++) { const v = m[k] * x + m[4 + k] * y + m[8 + k] * z + m[12 + k]; if (v < lo[k]) lo[k] = v; if (v > hi[k]) hi[k] = v; } }
    const q = { A, m, i: Float64Array.from(mi.copy(e.m).invert().elements), lo, hi, vu: 0, e, pierre: true, geant: !!e.geant }; R.push(q); for (let i = Math.floor(lo[0] / CASE); i <= Math.floor(hi[0] / CASE); i++) for (let k = Math.floor(lo[2] / CASE); k <= Math.floor(hi[2] / CASE); k++) { const c = clef(i, k); let l = G.get(c); if (!l) G.set(c, l = []); l.push(q); }
  }
  const n = [0, 1, 0]; // la normale du dernier contact
  const normale = (q, t) => { const T = q.A.T, i = q.i, a = 9 * t, x = T[a + 4] * T[a + 8] - T[a + 5] * T[a + 7], y = T[a + 5] * T[a + 6] - T[a + 3] * T[a + 8], z = T[a + 3] * T[a + 7] - T[a + 4] * T[a + 6]; n[0] = i[0] * x + i[1] * y + i[2] * z; n[1] = i[4] * x + i[5] * y + i[6] * z; n[2] = i[8] * x + i[9] * y + i[10] * z; const l = Math.hypot(n[0], n[1], n[2]) || 1; n[0] /= l; n[1] /= l; n[2] /= l; };
  // un rayon contre un rocher ; dos : on veut aussi les faces vues de l'intérieur (alors `dedans` dit laquelle on a touchée)
  let dedans = false; const lancer = (q, ox, oy, oz, dx, dy, dz, max, dos) => {
    const i = q.i, x = i[0] * ox + i[4] * oy + i[8] * oz + i[12], y = i[1] * ox + i[5] * oy + i[9] * oz + i[13], z = i[2] * ox + i[6] * oy + i[10] * oz + i[14], u = i[0] * dx + i[4] * dy + i[8] * dz, v = i[1] * dx + i[5] * dy + i[9] * dz, w = i[2] * dx + i[6] * dy + i[10] * dz, U = 1 / (Math.abs(u) < 1e-9 ? 1e-9 : u), V = 1 / (Math.abs(v) < 1e-9 ? 1e-9 : v), W = 1 / (Math.abs(w) < 1e-9 ? 1e-9 : w), { B, N, T } = q.A; let p = 1, t = max; S[0] = 0; tr = -1;
    while (p) {
      const c = S[--p], b = 6 * c, a0 = (B[b] - x) * U, a1 = (B[b + 3] - x) * U, b0 = (B[b + 1] - y) * V, b1 = (B[b + 4] - y) * V, c0 = (B[b + 2] - z) * W, c1 = (B[b + 5] - z) * W, e = Math.max(Math.min(a0, a1), Math.min(b0, b1), Math.min(c0, c1), 0), s = Math.min(Math.max(a0, a1), Math.max(b0, b1), Math.max(c0, c1), t); if (e > s) continue; const g = N[2 * c]; if (g >= 0) { S[p++] = g; S[p++] = N[2 * c + 1]; continue; }
      for (let k = -1 - g, f = k + N[2 * c + 1]; k < f; k++) { const a = 9 * k, e1 = T[a + 3], e2 = T[a + 4], e3 = T[a + 5], f1 = T[a + 6], f2 = T[a + 7], f3 = T[a + 8], px = v * f3 - w * f2, py = w * f1 - u * f3, pz = u * f2 - v * f1, det = e1 * px + e2 * py + e3 * pz; if (dos ? Math.abs(det) < 1e-12 : det < 1e-12) continue; const h = 1 / det, sx = x - T[a], sy = y - T[a + 1], sz = z - T[a + 2], bu = (sx * px + sy * py + sz * pz) * h; if (bu < 0 || bu > 1) continue; const qx = sy * e3 - sz * e2, qy = sz * e1 - sx * e3, qz = sx * e2 - sy * e1, bv = (u * qx + v * qy + w * qz) * h; if (bv < 0 || bu + bv > 1) continue; const r = (f1 * qx + f2 * qy + f3 * qz) * h; if (r > 0 && r < t) { t = r; tr = k; dedans = det < 0; } }
    } return t;
  };
  return {
    R, n, get dedans() { return dedans; },
    // le premier rocher sur le trajet : sa distance, et sa normale dans `n` ; rien : null
    rayon(o, d, max, { dos = false, geants = true } = {}) {
      vu++; let t = max, quoi = null, tq = -1, dq = false, x = Math.floor(o.x / CASE), z = Math.floor(o.z / CASE), av = 0; const sx = Math.sign(d.x) || 1, sz = Math.sign(d.z) || 1, tx = Math.abs(CASE / (d.x || 1e-9)), tz = Math.abs(CASE / (d.z || 1e-9)); let ax = ((x + (sx > 0 ? 1 : 0)) * CASE - o.x) / (d.x || 1e-9), az = ((z + (sz > 0 ? 1 : 0)) * CASE - o.z) / (d.z || 1e-9); if (!(ax >= 0)) ax = 1e9; if (!(az >= 0)) az = 1e9;
      for (let g = 0; g < 140 && av < t; g++) {
        const l = G.get(clef(x, z)); if (l) for (const q of l) {
          if (q.vu === vu || (q.geant && !geants)) continue; q.vu = vu; const { lo, hi } = q; let a = 0, b = t; const X = 1 / (Math.abs(d.x) < 1e-9 ? 1e-9 : d.x), Y = 1 / (Math.abs(d.y) < 1e-9 ? 1e-9 : d.y), Z = 1 / (Math.abs(d.z) < 1e-9 ? 1e-9 : d.z), x0 = (lo[0] - o.x) * X, x1 = (hi[0] - o.x) * X, y0 = (lo[1] - o.y) * Y, y1 = (hi[1] - o.y) * Y, z0 = (lo[2] - o.z) * Z, z1 = (hi[2] - o.z) * Z; a = Math.max(a, Math.min(x0, x1), Math.min(y0, y1), Math.min(z0, z1)); b = Math.min(b, Math.max(x0, x1), Math.max(y0, y1), Math.max(z0, z1)); if (a > b) continue;
          const r = lancer(q, o.x, o.y, o.z, d.x, d.y, d.z, t, dos); if (r < t) { t = r; quoi = q; tq = tr; dq = dedans; }
        }
        if (ax < az) { av = ax; ax += tx; x += sx; } else { av = az; az += tz; z += sz; }
      } if (!quoi) return null; normale(quoi, tq); dedans = dq; return { t, quoi, n: [n[0], n[1], n[2]] };
    },
    // le dessus d'un rocher sous ce point, entre h (le terrain) et y + marche : sa hauteur, ou null
    sol(x, z, y, marche, h) {
      const l = G.get(clef(Math.floor(x / CASE), Math.floor(z / CASE))); if (!l) return null; const Y = y + marche; let b = null; for (const q of l) { if (q.geant || x < q.lo[0] || x > q.hi[0] || z < q.lo[2] || z > q.hi[2] || q.hi[1] < h || q.lo[1] > Y) continue; const t = lancer(q, x, Y, z, 0, -1, 0, Y - h, false); if (tr < 0) continue; normale(q, tr); if (n[1] < DEBOUT) continue; h = Y - t; b = q; } if (!b) return null; this.h = h; return b;
    },
    // une boule qui touche la pierre : on la repousse, au plus près ; mur : seulement sur les côtés
    repousser(p, r, mur = false) {
      const l = G.get(clef(Math.floor(p.x / CASE), Math.floor(p.z / CASE))), l2 = bords(p, r); let touche = null; const essayer = (q) => {
        if (q.geant || p.x < q.lo[0] - r || p.x > q.hi[0] + r || p.y < q.lo[1] - r || p.y > q.hi[1] + r || p.z < q.lo[2] - r || p.z > q.hi[2] + r) return; const c = proche(q, p.x, p.y, p.z, r); if (c < 0) return; normale(q, c); let nx, ny, nz, s; const cote = (p.x - PX) * n[0] + (p.y - PY) * n[1] + (p.z - PZ) * n[2]; if (cote >= 0) { const d = Math.sqrt(PD) || 1e-6; nx = (p.x - PX) / d; ny = (p.y - PY) / d; nz = (p.z - PZ) / d; s = r - d; if (d < 1e-4) { nx = n[0]; ny = n[1]; nz = n[2]; } } else { nx = n[0]; ny = n[1]; nz = n[2]; s = r + Math.sqrt(PD); }
        if (mur) { if (Math.abs(ny) > 0.75) return; const k = Math.hypot(nx, nz) || 1; nx /= k; nz /= k; ny = 0; } p.x += nx * s; p.y += ny * s; p.z += nz * s; touche = q; n[0] = nx; n[1] = ny; n[2] = nz; };
      if (l) for (const q of l) essayer(q); if (l2) for (const q of l2) essayer(q); return touche;
    },
    // au milieu d'un rocher ? (dans un rocher fermé, la première face qu'on voit est toujours vue de l'intérieur)
    interieur(x, y, z) { const l = G.get(clef(Math.floor(x / CASE), Math.floor(z / CASE))); if (l) for (const q of l) { if (q.geant || x < q.lo[0] || x > q.hi[0] || y < q.lo[1] || y > q.hi[1] || z < q.lo[2] || z > q.hi[2]) continue; lancer(q, x, y, z, 0.13, 0.98, 0.15, 60, true); if (tr >= 0 && dedans) return q; } return null; },
    // par où en sortir au plus court : huit côtés, ou par le dessus ; haut : la hauteur du terrain à cet endroit
    sortir(x, y, z, terrain, large = 6) {
      let m = null; for (let a = 0; a < 8; a++) { const c = Math.cos(a * 0.7854), s = Math.sin(a * 0.7854); for (let d = 0.4; d <= large; d += 0.4) { if (m && d >= m.d) break; const X = x + c * d, Z = z + s * d; if (this.interieur(X, y, Z)) continue; const h = terrain(X, Z); if (h > y + 0.2) break; m = { d, x: x + c * (d + 0.4), z: z + s * (d + 0.4), y: null }; break; } }
      for (let d = 0.4; d <= 4; d += 0.4) { if (m && d * 1.4 >= m.d) break; if (!this.interieur(x, y + d, z) && !this.interieur(x, y + d + 0.8, z)) { m = { d: d * 1.4, x, z, y: y + d }; break; } } return m;
    },
  };
  // la case d'à côté, quand la boule déborde
  function bords(p, r) { const i = Math.floor(p.x / CASE), k = Math.floor(p.z / CASE), a = Math.floor((p.x - r) / CASE) < i ? -1 : Math.floor((p.x + r) / CASE) > i ? 1 : 0, b = Math.floor((p.z - r) / CASE) < k ? -1 : Math.floor((p.z + r) / CASE) > k ? 1 : 0; if (!a && !b) return null; const ici = G.get(clef(i, k)), L_ = []; for (const [u, v] of [[a, 0], [0, b], [a, b]]) if (u || v) for (const q of G.get(clef(i + u, k + v)) || []) if (!L_.includes(q) && !(ici && ici.includes(q))) L_.push(q); return L_; }
  // le point de la pierre le plus proche d'un point (à moins de r) ; renvoie son triangle. Sur une arête, deux faces sont à égalité : on
  // garde celle qui nous regarde le plus, sinon on se croirait dans la pierre
  function proche(q, X, Y, Z, r) {
    const i = q.i, m = q.m, x = i[0] * X + i[4] * Y + i[8] * Z + i[12], y = i[1] * X + i[5] * Y + i[9] * Z + i[13], z = i[2] * X + i[6] * Y + i[10] * Z + i[14], rx = r * Math.hypot(i[0], i[4], i[8]), ry = r * Math.hypot(i[1], i[5], i[9]), rz = r * Math.hypot(i[2], i[6], i[10]), { B, N, T } = q.A; let p = 1, best = -1; PD = r * r; PA = -1; S[0] = 0;
    while (p) {
      const c = S[--p], b = 6 * c; if (B[b] > x + rx || B[b + 3] < x - rx || B[b + 1] > y + ry || B[b + 4] < y - ry || B[b + 2] > z + rz || B[b + 5] < z - rz) continue; const g = N[2 * c]; if (g >= 0) { S[p++] = g; S[p++] = N[2 * c + 1]; continue; }
      for (let k = -1 - g, f = k + N[2 * c + 1]; k < f; k++) {
        const a = 9 * k, t0 = T[a], t1 = T[a + 1], t2 = T[a + 2], ax = m[0] * t0 + m[4] * t1 + m[8] * t2 + m[12], ay = m[1] * t0 + m[5] * t1 + m[9] * t2 + m[13], az = m[2] * t0 + m[6] * t1 + m[10] * t2 + m[14], u0 = T[a + 3], u1 = T[a + 4], u2 = T[a + 5], ux = m[0] * u0 + m[4] * u1 + m[8] * u2, uy = m[1] * u0 + m[5] * u1 + m[9] * u2, uz = m[2] * u0 + m[6] * u1 + m[10] * u2, v0 = T[a + 6], v1 = T[a + 7], v2 = T[a + 8], vx = m[0] * v0 + m[4] * v1 + m[8] * v2, vy = m[1] * v0 + m[5] * v1 + m[9] * v2, vz = m[2] * v0 + m[6] * v1 + m[10] * v2;
        // le point du triangle le plus proche (Ericson)
        const wx = X - ax, wy = Y - ay, wz = Z - az, d1 = ux * wx + uy * wy + uz * wz, d2 = vx * wx + vy * wy + vz * wz; let s, t; if (d1 <= 0 && d2 <= 0) { s = 0; t = 0; } else { const bx = wx - ux, by = wy - uy, bz = wz - uz, d3 = ux * bx + uy * by + uz * bz, d4 = vx * bx + vy * by + vz * bz; if (d3 >= 0 && d4 <= d3) { s = 1; t = 0; } else { const vc = d1 * d4 - d3 * d2; if (vc <= 0 && d1 >= 0 && d3 <= 0) { s = d1 / (d1 - d3); t = 0; } else { const cx = wx - vx, cy = wy - vy, cz = wz - vz, d5 = ux * cx + uy * cy + uz * cz, d6 = vx * cx + vy * cy + vz * cz; if (d6 >= 0 && d5 <= d6) { s = 0; t = 1; } else { const vb = d5 * d2 - d1 * d6; if (vb <= 0 && d2 >= 0 && d6 <= 0) { s = 0; t = d2 / (d2 - d6); } else { const va = d3 * d6 - d5 * d4; if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) { t = (d4 - d3) / (d4 - d3 + (d5 - d6)); s = 1 - t; } else { const h = 1 / (va + vb + vc); s = vb * h; t = vc * h; } } } } } }
        const qx = ax + ux * s + vx * t, qy = ay + uy * s + vy * t, qz = az + uz * s + vz * t, D = (X - qx) ** 2 + (Y - qy) ** 2 + (Z - qz) ** 2; if (D > PD + 1e-7) continue; const mx = uy * vz - uz * vy, my = uz * vx - ux * vz, mz = ux * vy - uy * vx, A = Math.abs((X - qx) * mx + (Y - qy) * my + (Z - qz) * mz) / (Math.hypot(mx, my, mz) || 1); if (D < PD - 1e-7 || A > PA) { PD = Math.min(D, PD); PA = A; PX = qx; PY = qy; PZ = qz; best = k; }
      }
    } return best;
  }
}
