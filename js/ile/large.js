// LE LARGE : des voiliers de pêche qui font le tour de l'île, au loin. Quand l'orage arrive, ils rentrent au port, loin d'ici.
import { CENTRE } from "./etendue.js";
export function creerLarge(jeu) {
  if (!jeu.carte.grande) return null; const { vie } = jeu, F = [["rouge", "creme", 392, 0.4, 1.5], ["bleu", "or", 428, 1.9, -1.2], ["vert", "creme", 470, 3.3, 1.3], ["violet", "rose", 410, 4.6, 1.1], ["orange", "creme", 520, 5.7, -1.6]].slice(0, jeu.Q.nom === "légère" ? 3 : 5);
  const L = F.map(([c, v, R, a, w]) => { const g = vie.forme("voilier", { c, v }); g.traverse((o) => { if (o.isMesh) { o.castShadow = false; o.frustumCulled = true; } }); g.rotation.order = "YXZ"; return { g, R, a0: a, a, w, y: 0, tg: 0, rl: 0 }; });
  return {
    L, remettre() { for (const o of L) o.a = o.a0 + Math.random() * 0.6; },
    avancer(dt, t) {
      for (const o of L) { const R = o.R + jeu.orage * 160; o.a += o.w * (1 + jeu.orage) / R * dt; const x = CENTRE[0] + Math.cos(o.a) * R, z = CENTRE[1] + Math.sin(o.a) * R, cap = o.a + (o.w > 0 ? Math.PI / 2 : -Math.PI / 2), dx = Math.cos(cap), dz = Math.sin(cap), e = (s) => jeu.eauEn(x + dx * s, z + dz * s), av = e(3.4), ar = e(-3.4), y = (av + ar) / 2, k = Math.min(1, dt * 2.2); o.y += (y - o.y) * (o.pret ? k : 1); o.tg += (Math.atan2(av - ar, 6.8) - o.tg) * k; o.rl += (0.12 * Math.sign(o.w) + 0.05 * Math.sin(t * 0.8 + o.a0 * 7) - o.rl) * k; o.pret = true; o.g.position.set(x, o.y - 0.25, z); o.g.rotation.set(o.rl, -cap, o.tg); }
    },
  };
}
