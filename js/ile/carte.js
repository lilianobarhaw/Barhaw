// LA CARTE DE L'ÎLE : les hauteurs, la nature du sol, les lieux. Aucun dessin ici : ces calculs servent aussi aux adversaires.
export class Carte {
  constructor(tampon) {
    const v = new DataView(tampon), t = v.getUint32(0, true), info = JSON.parse(new TextDecoder().decode(new Uint8Array(tampon, 4, t))), n = info.n, N = n * n; Object.assign(this, info);
    const o = new Uint8Array(tampon, 4 + t), h = new Float32Array(N), s = new Uint8Array(N * 4), k = (info.haut - info.bas) / 65535;
    for (let j = 0, p = 0, debut = 0; j < n; j++) { let a = debut; for (let i = 0; i < n; i++, p++) { a = (a + (o[p] | (o[p + N] << 8))) & 0xffff; if (i === 0) debut = a; h[p] = info.bas + a * k; } }
    for (let c = 0; c < 4; c++) for (let j = 0, p = 0; j < n; j++) { let a = 0; for (let i = 0; i < n; i++, p++) { a = (a + o[(2 + c) * N + p]) & 255; s[p * 4 + c] = a; } }
    this.h = h; this.sol = s; this.pas = info.cote / n;
  }
  // la hauteur du sol en un point (x vers l'est, z vers le sud)
  hauteur(x, z) {
    const n = this.n, u = Math.max(0, Math.min(n - 1.001, (x / this.cote + 0.5) * n - 0.5)), v = Math.max(0, Math.min(n - 1.001, (z / this.cote + 0.5) * n - 0.5)), i = u | 0, j = v | 0, a = u - i, b = v - j, p = j * n + i, h = this.h;
    return (h[p] * (1 - a) + h[p + 1] * a) * (1 - b) + (h[p + n] * (1 - a) + h[p + n + 1] * a) * b;
  }
  normale(x, z, o = {}, e = 0.6) { const a = this.hauteur(x - e, z) - this.hauteur(x + e, z), b = this.hauteur(x, z - e) - this.hauteur(x, z + e), l = Math.hypot(a, 2 * e, b); o.x = a / l; o.y = 2 * e / l; o.z = b / l; return o; }
  // 0 sentier, 1 ruissellement, 2 creux, 3 verdure (de 0 à 1)
  nature(x, z, c) { const n = this.n, i = Math.max(0, Math.min(n - 1, Math.floor((x / this.cote + 0.5) * n))), j = Math.max(0, Math.min(n - 1, Math.floor((z / this.cote + 0.5) * n))); return this.sol[(j * n + i) * 4 + c] / 255; }
  // où un rayon touche le sol (null s'il ne le touche pas)
  rayon(ox, oy, oz, dx, dy, dz, max = 300) {
    let t = 0, a = 0; for (let k = 0; k < 400 && t < max; k++) { const h = oy + dy * t - this.hauteur(ox + dx * t, oz + dz * t); if (h < 0.02) { let b = t; for (let q = 0; q < 8; q++) { const m = (a + b) / 2; if (oy + dy * m - this.hauteur(ox + dx * m, oz + dz * m) < 0) b = m; else a = m; } return b; } a = t; t += Math.max(0.12, Math.min(6, h * 0.55)); }
    return null;
  }
}
export async function chargerCarte(adresse = "modeles/ile/ile.binz") { const r = await fetch(adresse); if (!r.ok) throw new Error("carte introuvable"); return new Carte(await new Response(r.body.pipeThrough(new DecompressionStream("gzip"))).arrayBuffer()); }
