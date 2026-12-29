// LA CARTE DE L'ÎLE : les hauteurs, la nature du sol, les lieux. Aucun dessin ici : ces calculs servent aussi aux adversaires.
export class Carte {
  constructor(tampon) {
    const v = new DataView(tampon), t = v.getUint32(0, true), info = JSON.parse(new TextDecoder().decode(new Uint8Array(tampon, 4, t))), n = info.n, N = n * n; Object.assign(this, info);
    const o = new Uint8Array(tampon, 4 + t), h = new Float32Array(N), s = new Uint8Array(N * 4), k = (info.haut - info.bas) / 65535;
    for (let j = 0, p = 0, debut = 0; j < n; j++) { let a = debut; for (let i = 0; i < n; i++, p++) { a = (a + (o[p] | (o[p + N] << 8))) & 0xffff; if (i === 0) debut = a; h[p] = info.bas + a * k; } }
    for (let c = 0; c < 4; c++) for (let j = 0, p = 0; j < n; j++) { let a = 0; for (let i = 0; i < n; i++, p++) { a = (a + o[(2 + c) * N + p]) & 255; s[p * 4 + c] = a; } }
    this.h = h; this.sol = s; this.pas = info.cote / n;
    // l'île d'avant la rivière : les plantes se sèment toujours sur elle, pour rester à leur place
    this.avant = null; if (info.avant && o.length >= 12 * N) { const h0 = new Float32Array(N), s0 = new Uint8Array(N * 4); for (let p = 0; p < N; p++) { let d = o[6 * N + p] | (o[7 * N + p] << 8); if (d > 32767) d -= 65536; h0[p] = h[p] + d * k; for (let c = 0; c < 4; c++) s0[p * 4 + c] = (s[p * 4 + c] + o[(8 + c) * N + p]) & 255; } this.avant = Object.assign(Object.create(Carte.prototype), { ...info, h: h0, sol: s0, pas: this.pas, avant: null }); }
  }
  // la hauteur du sol en un point (x vers l'est, z vers le sud)
  hauteur(x, z) {
    const n = this.n, u = Math.max(0, Math.min(n - 1.001, (x / this.cote + 0.5) * n - 0.5)), v = Math.max(0, Math.min(n - 1.001, (z / this.cote + 0.5) * n - 0.5)), i = u | 0, j = v | 0, a = u - i, b = v - j, p = j * n + i, h = this.h;
    return (h[p] * (1 - a) + h[p + 1] * a) * (1 - b) + (h[p + n] * (1 - a) + h[p + n + 1] * a) * b;
  }
  // l'eau douce : le niveau de la rivière, du ruisseau ou du bassin en ce point (-99 s'il n'y en a pas)
  douce(x, z) {
    const B = this.bassin; if (!B) return -99; if (x < -16 || x > 44 || z < -30 || z > 110) return -99; const qx = (x - B.x) / B.rx, qz = (z - B.z) / B.rz; if (qx * qx + qz * qz < 1.10) return B.y;
    const R = this.rangs ||= [this.ruisseau, this.riviere].map((P) => P.map((p, i) => { const q = P[i + 1] || P[i]; return [...p, q[0] - p[0], q[1] - p[1], q[2] - p[2], q[3] - p[3]]; })); let m = 9, y = -99; for (const P of R) for (const p of P) { const ex = x - p[0], ez = z - p[1]; if (ex * ex + ez * ez > 60) continue; const l = p[5] * p[5] + p[6] * p[6], t = l > 1e-6 ? Math.max(0, Math.min(1, (ex * p[5] + ez * p[6]) / l)) : 0, d = Math.hypot(ex - p[5] * t, ez - p[6] * t) - (p[3] + p[8] * t) * 1.12; if (d < m) { m = d; y = p[2] + p[7] * t; } } return m < 0 ? y : -99;
  }
  // à quelle distance est la rivière (pour l'entendre)
  presEau(x, y, z) { let m = 999; for (const P of [this.riviere, this.ruisseau]) if (P) for (let i = 0; i < P.length; i += 3) { const p = P[i], d = Math.hypot(p[0] - x, p[2] - y, p[1] - z); if (d < m) m = d; } return m; }
  // la même chose, lue dans une grille (on la demande plusieurs fois par image)
  eauDouce(x, z) { if (!this.bassin || x < -16 || x >= 44 || z < -30 || z >= 110) return -99; let g = this.grilleEau; if (!g) { g = this.grilleEau = new Float32Array(120 * 280); for (let j = 0; j < 280; j++) for (let i = 0; i < 120; i++) g[j * 120 + i] = this.douce(-15.75 + i * 0.5, -29.75 + j * 0.5); } return g[Math.floor((z + 30) * 2) * 120 + Math.floor((x + 16) * 2)]; }
  normale(x, z, o = {}, e = 0.6) { const a = this.hauteur(x - e, z) - this.hauteur(x + e, z), b = this.hauteur(x, z - e) - this.hauteur(x, z + e), l = Math.hypot(a, 2 * e, b); o.x = a / l; o.y = 2 * e / l; o.z = b / l; return o; }
  // 0 sentier, 1 ruissellement, 2 creux, 3 verdure (de 0 à 1)
  nature(x, z, c) { const n = this.n, i = Math.max(0, Math.min(n - 1, Math.floor((x / this.cote + 0.5) * n))), j = Math.max(0, Math.min(n - 1, Math.floor((z / this.cote + 0.5) * n))); return this.sol[(j * n + i) * 4 + c] / 255; }
  // de la terre battue, à la main : une place, un sillon (à faire avant de dessiner le terrain)
  terrer(x, z, r, k = 1) { const n = this.n, p = this.cote / n, i0 = Math.max(0, Math.floor((x - r) / p + n / 2)), i1 = Math.min(n - 1, Math.ceil((x + r) / p + n / 2)), j0 = Math.max(0, Math.floor((z - r) / p + n / 2)), j1 = Math.min(n - 1, Math.ceil((z + r) / p + n / 2)); for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const X = (i + 0.5) * p - this.cote / 2, Z = (j + 0.5) * p - this.cote / 2, d = Math.hypot(X - x, Z - z) / r + 0.09 * Math.sin(X * 2.1 + Z * 1.3) + 0.07 * Math.sin(X * 0.9 - Z * 2.7), f = Math.max(0, Math.min(1, (1 - d) * 4)) * k, q = (j * n + i) * 4; this.sol[q] = Math.max(this.sol[q], f * 255); this.sol[q + 3] *= 1 - f * 0.8; } }
  // où un rayon touche le sol (null s'il ne le touche pas)
  rayon(ox, oy, oz, dx, dy, dz, max = 300) {
    let t = 0, a = 0; for (let k = 0; k < 400 && t < max; k++) { const h = oy + dy * t - this.hauteur(ox + dx * t, oz + dz * t); if (h < 0.02) { let b = t; for (let q = 0; q < 8; q++) { const m = (a + b) / 2; if (oy + dy * m - this.hauteur(ox + dx * m, oz + dz * m) < 0) b = m; else a = m; } return b; } a = t; t += Math.max(0.12, Math.min(6, h * 0.55)); }
    return null;
  }
}
export async function chargerCarte(adresse = "modeles/ile/ile.binz") { const r = await fetch(adresse); if (!r.ok) throw new Error("carte introuvable"); return new Carte(await new Response(r.body.pipeThrough(new DecompressionStream("gzip"))).arrayBuffer()); }
