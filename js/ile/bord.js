// À BORD : le bateau de Barhaw est à quai, au bout de la jetée, et l'on monte dessus. La passerelle suit la houle, un escalier mène à la
// dunette. Le pont, les rambardes, les caisses : des blocs qu'on ne voit pas, et qui bougent avec le bateau.
import { THREE, borne, lisse } from "./outils.js"; import { qmul, qrot, quat } from "./monde.js";

export const QUAI = [4.2, 139.8, 0.04]; // où il est amarré (x, z), et où pointe son nez
// le pont, de l'arrière vers l'avant : [le long, la hauteur des planches, la demi-largeur hors tout, celle du pont]
const PONT = [[-11.2, 4.0, 3.95, 3.7], [-9, 3.18, 4.55, 4.2], [-7, 2.79, 5.0, 4.6], [-5, 2.48, 5.35, 4.95], [-4, 2.37, 5.35, 5.0], [-3, 2.28, 5.40, 5.05], [-2, 2.21, 5.40, 5.07], [-1, 2.16, 5.40, 5.08], [0, 2.14, 5.40, 5.05], [1, 2.14, 5.35, 5.0], [2, 2.17, 5.25, 4.9], [3, 2.22, 5.10, 4.75], [4, 2.29, 4.90, 4.55], [5, 2.39, 4.65, 4.25], [6, 2.51, 4.30, 3.95], [7, 2.65, 3.90, 3.5], [8, 2.82, 3.40, 3.0], [9, 3.03, 2.85, 2.4], [10, 3.40, 2.05, 1.65], [10.7, 3.68, 1.2, 0.85]];
const RAMBARDE = 1.03, DUNETTE = 8.52;
// ce qui encombre le pont : [le long, de… à…, en travers, de… à…, du bas, au haut]
const CORPS = [[-11.2, -4.58, -4.02, 4.02, 0, DUNETTE], [-11.2, -5.1, -3.95, -3.55, 8.4, 9.8], [-11.2, -5.1, 3.55, 3.95, 8.4, 9.8], [-11.4, -10.95, -3.95, 3.95, 8.4, 9.8], [-10.9, -9.8, -0.22, 0.22, 8.5, 9.6], [-6.72, -5.98, -0.28, 0.28, 8.5, 10.2], [-6.1, -5.9, -1.5, 1.5, 9.0, 12.3],
  [-8.15, -7.31, -0.42, 0.42, 8.5, 17], [0.57, 1.41, -0.42, 0.42, 2, 24], [6.1, 6.95, -0.42, 0.42, 2.3, 22], [-3.95, -0.5, -1.33, 1.33, 2.0, 2.72], [-4.35, -3.1, 2.2, 3.5, 2.2, 4.55], [-4.29, -3.38, -3.16, -1.65, 2.2, 3.81], [-1.4, 1.4, -3.85, -2.05, 2, 3.57], [-0.65, 0.75, -3.5, -2.05, 3.5, 4.99], [1.75, 3.6, -3.1, -0.75, 2, 4.35], [3.5, 4.65, -2.4, -0.95, 2.1, 4.4], [3.95, 5.16, -0.6, 0.6, 2.2, 4.4], [2.55, 4.2, 1.6, 3.65, 2, 3.75], [1.5, 2.05, 1.9, 2.45, 2, 3.5], [5.75, 6.95, 1.4, 2.55, 2.4, 4.75], [7.75, 8.1, -3.3, 3.3, 2.5, 3.98], [9.5, 10.9, -0.35, 0.35, 3.2, 5.0]];
// l'escalier de la dunette : il longe la rambarde du large, et monte vers l'arrière ; la passerelle : où elle passe la rambarde
export const MARCHES = { c: 3.63, l: 0.40, n: 19, s0: 1.40, pas: 0.315, y0: 2.14 }, PASSE = { s: -3.2, l: 0.52, c: -5.22, L: 4.6 };

export function creerBord(jeu, bateau) {
  const { monde, vie, lieux } = jeu, B = [], pose = (s, y, c, hs, hy, hc, q = [0, 0, 0, 1]) => { const b = { h: [hs, hy, hc], p: [s, y, c], q0: q, q: [0, 0, 0, 1], x: bateau.position.x, y: 0, z: bateau.position.z }; B.push(b); return b; };
  for (let i = 0; i < PONT.length - 1; i++) {
    const [s0, y0, W0, w0] = PONT[i], [s1, y1, W1, w1] = PONT[i + 1], ds = s1 - s0, dy = y1 - y0, L = Math.hypot(ds, dy), sm = (s0 + s1) / 2, ym = (y0 + y1) / 2; pose(sm + dy / L * 0.15, ym - ds / L * 0.15, 0, L / 2 + 0.02, 0.15, Math.max(W0, W1), quat(0, 0, 1, Math.atan2(dy, ds)));
    for (const k of [-1, 1]) { const a = (W0 + w0) / 2, b = (W1 + w1) / 2; pose(sm, ym + RAMBARDE / 2 - 0.1, k * (a + b) / 2, Math.hypot(ds, b - a) / 2 + 0.05, RAMBARDE / 2 + 0.1, 0.17, quat(0, 1, 0, -Math.atan2(k * (b - a), ds))); }
  }
  for (const [s0, s1, c0, c1, y0, y1] of CORPS) pose((s0 + s1) / 2, (y0 + y1) / 2, (c0 + c1) / 2, (s1 - s0) / 2, (y1 - y0) / 2, (c1 - c0) / 2);
  { const { c, l, n, s0, pas, y0 } = MARCHES, h = (DUNETTE - y0) / n; for (let i = 0; i < n; i++) pose(s0 - (i + 0.5) * pas, y0 + (i + 1) * h - 0.04, c, pas / 2 + 0.02, 0.04, l).marche = true; } // une marche porte, elle n'arrête pas
  for (const [y, c] of [[2.99, -4.83], [2.64, -4.42]]) pose(PASSE.s, y - 0.17, c, PASSE.l, 0.17, 0.21).marche = true; // les deux marches derrière la rambarde
  for (const b of B) monde.mobile(b); const passe = monde.mobile({ h: [PASSE.L / 2, 0.04, PASSE.l - 0.02], x: bateau.position.x + PASSE.s, y: 2, z: bateau.position.z - 7, q: [0, 0, 0, 1] }, 3.2);
  // ce qu'on voit : l'escalier et les marches (ils bougent avec le bateau), la passerelle (elle roule sur le quai)
  if (vie?.forme) for (const f of ["escalier", "descente"]) bateau.add(vie.forme(f)); const planche = vie?.forme ? vie.forme("passerelle") : null; if (planche) planche.matrixAutoUpdate = false;
  const M = new THREE.Matrix4(), X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3(), Q = new THREE.Quaternion(), q = [0, 0, 0, 1]; let leve = 0, foudre = 4;
  const point = ([s, y, c], o = {}) => { const v = qrot(q, [s, y, c]); o.x = bateau.position.x + v[0]; o.y = bateau.position.y + v[1]; o.z = bateau.position.z + v[2]; return o; }, hauteur = (s) => { let i = 1; while (i < PONT.length - 1 && PONT[i][0] < s) i++; const a = PONT[i - 1], b = PONT[i]; return a[1] + (b[1] - a[1]) * borne((s - a[0]) / (b[0] - a[0])); };
  const lire = () => { Q.setFromEuler(bateau.rotation); q[0] = Q.x; q[1] = Q.y; q[2] = Q.z; q[3] = Q.w; };
  // deux fruits l'attendent là-haut : l'un sur la dunette, l'autre tout à l'avant
  lire(); for (const p of [[-9.3, DUNETTE, 1.9], [8.9, hauteur(8.9), 0.9]]) lieux.fruits.push({ ...point(p), bord: p });
  const api = {
    blocs: B, passe, point, hauteur, q, DUNETTE, angle: bateau.rotation.y,
    // est-il à bord ? (dans le repère du bateau)
    aBord(p) { const dx = p.x - bateau.position.x, dz = p.z - bateau.position.z; if (dx * dx + dz * dz > 150) return false; const [s, y, c] = qrot([-q[0], -q[1], -q[2], q[3]], [dx, p.y - bateau.position.y, dz]); return s > -11.6 && s < 11 && Math.abs(c) < 5.5 && y > 1.6; },
    avancer(dt) {
      lire(); for (const b of B) { const v = qrot(q, b.p); b.x = bateau.position.x + v[0]; b.y = bateau.position.y + v[1]; b.z = bateau.position.z + v[2]; b.q = qmul(q, b.q0); monde.tourner(b); }
      { const U = jeu.Uo; if (U?.uCoque) { U.uCoque.value.set(bateau.position.x, bateau.position.z, Math.cos(bateau.rotation.y), Math.sin(bateau.rotation.y)); U.uCoqueY.value = bateau.position.y; } }
      // la passerelle : pendue à la rambarde, son autre bout roule sur les planches du quai ; quand la mer monte, on la relève
      const haut = point([PASSE.s, 3.34, PASSE.c]), mer = jeu.niveau > 0.75; leve += ((mer ? 1 : 0) - leve) * Math.min(1, dt * 1.4); const a = Math.asin(borne((haut.y - 1.27) / PASSE.L, -0.3, 0.8)), g = a + (-1.25 - a) * lisse(0, 1, leve); X.set(-q[1] * 2 * Math.cos(g), -Math.sin(g), -Math.cos(g)).normalize(); Z.set(1, 0, 0); Y.crossVectors(Z, X).normalize(); Z.crossVectors(X, Y); M.makeBasis(X, Y, Z); Q.setFromRotationMatrix(M);
      passe.x = haut.x + X.x * PASSE.L / 2; passe.y = haut.y + X.y * PASSE.L / 2 - 0.04; passe.z = haut.z + X.z * PASSE.L / 2; passe.q = [Q.x, Q.y, Q.z, Q.w]; monde.tourner(passe); passe.vie = leve < 0.25; if (planche) { planche.matrix.copy(M).setPosition(haut.x, haut.y, haut.z); planche.matrixWorldNeedsUpdate = true; }
      // en pleine tempête, le mât attire la foudre : on ne finit pas la partie à l'abri sur le bateau
      if (jeu.phase === "jeu" && jeu.tp > 285 && jeu.orage > 0.6) { foudre -= dt; if (foudre <= 0) { foudre = 4.5 + Math.random() * 2; const L = jeu.pirates.filter((p) => p.vivant && api.aBord(p)); if (L.length) { const m = point([1, 24.5, 0]), d = point([1, 2.2, 0]); jeu.effets.eclair([m.x + 14, m.y + 70, m.z - 9], [m.x, m.y, m.z], { l: 0.9, k: 7, branches: 7, vie: 0.35 }); jeu.effets.eclair([m.x, m.y, m.z], [d.x, d.y, d.z], { l: 0.35, k: 6, branches: 9, vie: 0.3 }); jeu.eclairCiel?.(m.x, m.z, 1.2); jeu.bruit?.("foudre2", { x: d.x, y: d.y, z: d.z }, 1.4); for (const p of L) { if (p.moi) jeu.ui?.mat?.(); if (jeu.autorite(p)) jeu.blesser(p, 24, null, { raison: "foudre" }); } } } }
    },
  }; api.avancer(0); return api;
}
